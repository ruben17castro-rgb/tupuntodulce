const API_KEY = 'AIzaSyDjbIKnCVWDzjtNFFRTCpqzVIj5RuJGx_Q';
const ALLOWED_ORIGIN = 'https://tupuntodulce.netlify.app';
const MAX_BYTES = 2 * 1024 * 1024;
const cors = {'Access-Control-Allow-Origin': ALLOWED_ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Vary': 'Origin'};
const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers:{...cors, 'Content-Type':'application/json', 'Cache-Control':'no-store'}});

async function authorized(req) {
  const match = /^Bearer (\S+)$/.exec(req.headers.get('Authorization') || '');
  if (!match) return false;
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({idToken:match[1]})});
  if (!response.ok) return false;
  const body = await response.json();
  return Array.isArray(body.users) && body.users.length === 1 && body.users[0].localId === 'b0wQzyieSKSBIhKj9dzbpd8Oi7n1';
}

export default {async fetch(request, env) {
  try {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:cors});
    const match = /^\/images\/([a-f0-9-]{36})$/.exec(url.pathname);
    if (request.method === 'GET' && match) {
      const object = await env.PHOTOS.get(`images/${match[1]}`);
      if (!object) return json({error:'No encontrada'},404);
      const headers = new Headers(cors); object.writeHttpMetadata(headers);
      headers.set('Cache-Control','public, max-age=31536000, immutable');
      headers.set('X-Content-Type-Options','nosniff'); headers.set('ETag',object.httpEtag);
      return new Response(object.body,{headers});
    }
    if (request.method !== 'POST' || !['/upload','/backup'].includes(url.pathname)) return json({error:'No encontrado'},404);
    if (request.headers.get('Origin') !== ALLOWED_ORIGIN || !await authorized(request)) return json({error:'No autorizado'},401);
    const length=Number(request.headers.get('Content-Length') || 0);
    if (length > MAX_BYTES) return json({error:'Archivo demasiado grande'},413);
    const data = await request.arrayBuffer();
    if (!data.byteLength || data.byteLength > MAX_BYTES) return json({error:'Archivo demasiado grande o vacío'},413);
    const id=crypto.randomUUID();
    if (url.pathname === '/backup') {
      if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json({error:'Formato inválido'},415);
      JSON.parse(new TextDecoder().decode(data));
      await env.PHOTOS.put(`backups/${id}.json`, data, {httpMetadata:{contentType:'application/json'}});
      const saved=await env.PHOTOS.get(`backups/${id}.json`);
      if (!saved || !equalBytes(data, await saved.arrayBuffer())) throw new Error('No se pudo verificar el respaldo');
      return json({id});
    }
    const mime=(request.headers.get('Content-Type')||'').split(';')[0];
    if (!['image/jpeg','image/png','image/webp','image/gif'].includes(mime)) return json({error:'Formato de imagen no admitido'},415);
    const key=`images/${id}`;
    await env.PHOTOS.put(key,data,{httpMetadata:{contentType:mime}});
    const saved=await env.PHOTOS.get(key);
    if (!saved || !equalBytes(data,await saved.arrayBuffer())) throw new Error('No se pudo verificar la imagen');
    return json({url:`${url.origin}/images/${id}`});
  } catch(error) { console.error('image_service_failed',error.message); return json({error:'No se pudo completar la operación'},500); }
}};
function equalBytes(a,b){const x=new Uint8Array(a),y=new Uint8Array(b);if(x.length!==y.length)return false;return x.every((v,i)=>v===y[i]);}
