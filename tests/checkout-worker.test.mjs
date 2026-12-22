import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {processOrder} from '../cloudflare/checkout-worker.mjs';

const root='projects/tu-punto-dulce-web/databases/(default)/documents';
const product=`${root}/productos/p`;
const order=id=>`${root}/pedidos/${id}`;
const id='abcdefghijklmnopqrst';
const input={customerName:'Cliente',customerPhone:'+56912345678',deliveryDate:'2026-12-22',deliveryTime:'14:00',total:500,items:[{productId:'p',quantity:1}]};
const copy=x=>structuredClone(x);
function mockDatabase() {
  const docs=new Map([[product,{nombre:{stringValue:'Galleta'},precio:{integerValue:'500'},stock:{integerValue:'1'},activo:{booleanValue:true}}]]);
  const snapshots=new Map(); let version=0; let counter=0;
  return {docs, async fetch(url,request) {
    const action=url.split(':').pop(); const body=JSON.parse(request.body);
    if(action==='beginTransaction'){const tx=String(++counter);snapshots.set(tx,{version,docs:new Map([...docs].map(([k,v])=>[k,copy(v)]))});return Response.json({transaction:tx});}
    if(action==='batchGet'){const snap=snapshots.get(body.transaction);return Response.json(body.documents.map(name=>snap.docs.has(name)?{found:{name,fields:snap.docs.get(name)}}:{missing:name}));}
    if(action==='rollback') return Response.json({});
    if(action==='commit'){
      if(snapshots.get(body.transaction).version!==version)return Response.json({error:{status:'ABORTED'}},{status:409});
      for(const w of body.writes) if(w.currentDocument?.exists===false && docs.has(w.update.name)) return Response.json({error:{status:'ALREADY_EXISTS'}},{status:409});
      for(const w of body.writes) {const current=docs.get(w.update.name)||{};docs.set(w.update.name,{...current,...copy(w.update.fields)});}
      version++; return Response.json({writeResults:[]});
    }
    throw new Error(`unexpected ${action}`);
  }};
}
test('confirms stock and order together, prices from database, and repeated request is idempotent',async()=>{
  const db=mockDatabase();const first=await processOrder(db,id,input); assert.equal(first.total,500);assert.equal(db.docs.get(product).stock.integerValue,'0');assert.ok(db.docs.has(order(id)));
  const second=await processOrder(db,id,input);assert.equal(second.total,500);assert.equal(db.docs.get(product).stock.integerValue,'0');
});
test('simultaneous customers cannot reserve the last item twice',async()=>{
  const db=mockDatabase();const out=await Promise.allSettled([processOrder(db,id,input),processOrder(db,'zyxwvutsrqponmlkjihg',input)]);
  assert.equal(out.filter(x=>x.status==='fulfilled').length,1);assert.equal(db.docs.get(product).stock.integerValue,'0');assert.equal([...db.docs.keys()].filter(x=>x.includes('/pedidos/')).length,1);
});
test('rejects unauthorised origin without touching storage',async()=>{
  const db=mockDatabase();const r=await worker.fetch(new Request('https://worker.example/pedido',{method:'POST',headers:{Origin:'https://other.example','Content-Type':'application/json'},body:JSON.stringify({requestId:id,order:input})}),{FIRESTORE:db}); assert.equal(r.status,403);assert.equal(db.docs.size,1);
});
