import { CheckoutError, prepareOrder } from './checkout-core.mjs';

const project = 'tu-punto-dulce-web';
const root = `projects/${project}/databases/(default)/documents`;
const api = `https://firestore.googleapis.com/v1/${root}`;
const origin = 'https://tupuntodulce.netlify.app';
const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
const val = value => {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (Number.isSafeInteger(value)) return { integerValue: String(value) };
  if (typeof value === 'number' && Number.isFinite(value)) return { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(val) } };
  if (value && typeof value === 'object') return { mapValue: { fields: fields(value) } };
  throw new Error('Tipo de datos no admitido');
};
const fields = obj => Object.fromEntries(Object.entries(obj).map(([k,v]) => [k,val(v)]));
const unval = value => {
  if ('nullValue' in value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(unval);
  if ('mapValue' in value) return unfields(value.mapValue.fields || {});
  if ('timestampValue' in value) return value.timestampValue;
  return undefined;
};
const unfields = object => Object.fromEntries(Object.entries(object || {}).map(([k,v]) => [k,unval(v)]));

async function rpc(binding, name, payload) {
  const response = await binding.fetch(`${api}:${name}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = new Error('Firestore request failed'); error.firestoreStatus = data?.error?.status; throw error;
  }
  return response.json();
}

export async function processOrder(binding, requestId, input) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(requestId) || !Array.isArray(input?.items) || input.items.length < 1 || input.items.length > 100) throw new CheckoutError('invalid','Revisa los datos del pedido.');
  const ids = [...new Set(input.items.map(line => line?.productId))];
  if (ids.length > 100 || ids.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id))) throw new CheckoutError('invalid','Revisa los productos del pedido.');
  const orderName = `${root}/pedidos/${requestId}`;
  // A stable id is reused for retries; the canonical input is kept private in the order.
  const requestData = JSON.stringify({customerName:input.customerName, customerPhone:input.customerPhone, deliveryDate:input.deliveryDate, deliveryTime:input.deliveryTime, comments:input.comments || '', total:input.total, items:input.items.map(x=>({productId:x.productId,quantity:x.quantity,packId:x.selectedPack?.id || null}))});
  for (let attempt=0; attempt<3; attempt++) {
    const transaction = (await rpc(binding,'beginTransaction',{})).transaction;
    try {
      const documents = [orderName,...ids.map(id=>`${root}/productos/${id}`)];
      const data = await rpc(binding,'batchGet',{documents,transaction});
      const found = new Map(data.filter(x=>x.found).map(x=>[x.found.name,unfields(x.found.fields)]));
      const previous = found.get(orderName);
      if (previous) {
        if (previous.solicitudOriginal !== requestData) throw new CheckoutError('conflict','Este pedido ya existe con datos diferentes.');
        return {id:requestId,items:previous.items,total:previous.total};
      }
      const products = new Map(ids.map(id=>[id,found.get(`${root}/productos/${id}`)]));
      const {order,updates} = prepareOrder(input,products);
      const writes = [...updates].map(([id,product])=>{
        const field = product.hasPacks ? 'packs' : 'stock';
        return {update:{name:`${root}/productos/${id}`,fields:fields({[field]:product[field]})},updateMask:{fieldPaths:[field]}};
      });
      writes.push({update:{name:orderName,fields:fields({...order,solicitudOriginal:requestData})},currentDocument:{exists:false},updateTransforms:[{fieldPath:'creadoEn',setToServerValue:'REQUEST_TIME'}]});
      await rpc(binding,'commit',{writes,transaction});
      return {id:requestId,items:order.items,total:order.total};
    } catch (error) {
      // Never retry an uncertain commit blindly: next attempt reads the order id first.
      await rpc(binding,'rollback',{transaction}).catch(()=>{});
      if (error.firestoreStatus === 'ABORTED' && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error('Transaction retries exhausted');
}

export default { async fetch(request,env) {
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/pedido' || request.headers.get('Origin') !== origin) return json({error:'Solicitud no autorizada'},403);
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json({error:'Formato inválido'},415);
  try {
    if (Number(request.headers.get('Content-Length') || 0) > 32768) return json({error:'Pedido demasiado grande'},413);
    const reader = request.body?.getReader();
    if (!reader) return json({error:'Pedido vacío'},400);
    const chunks=[]; let size=0;
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 32768) { await reader.cancel(); return json({error:'Pedido demasiado grande'},413); }
      chunks.push(value);
    }
    const bytes=new Uint8Array(size); let offset=0;
    for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
    const text = new TextDecoder().decode(bytes);
    const {requestId,order} = JSON.parse(text);
    return json(await processOrder(env.FIRESTORE,requestId,order));
  } catch(error) {
    if (error instanceof CheckoutError) return json({error:error.message,code:error.code},['stock','price','conflict'].includes(error.code) ? 409 : 400);
    console.error('checkout_error',error.firestoreStatus || error.name);
    return json({error:'No se pudo confirmar el pedido. Inténtalo nuevamente.'},503);
  }
}};
