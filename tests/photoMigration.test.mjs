import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateOneProduct, samePhotos} from '../src/services/photoMigrationCore.js';
test('backs up original and migrates every photo of an inactive product in order',async()=>{
 const events=[];const data={activo:false,imagen:'data:image/jpeg;base64,YQ==',imagenesAdicionales:['https://example.com/existing','data:image/jpeg;base64,Yg=='],stock:9};
 const changed=await migrateOneProduct('p1',data,{backup:async x=>events.push(['backup',x]),upload:async x=>{events.push(['upload',x]);return 'https://cdn/'+x.slice(-4)},commit:async(a,b)=>events.push(['commit',a,b])});
 assert.equal(changed,true);assert.equal(events[0][0],'backup');assert.equal(events.at(-1)[0],'commit');assert.equal(events.at(-1)[2].additional[0],'https://example.com/existing');assert.equal(events.filter(x=>x[0]==='upload').length,2);assert.equal(data.stock,9);
});
test('does not commit after backup or upload failures',async()=>{for(const which of ['backup','upload']){let committed=false;await assert.rejects(migrateOneProduct('p',{imagen:'data:image/jpeg;base64,YQ=='},{backup:async()=>{if(which==='backup')throw Error('failed')},upload:async()=>{if(which==='upload')throw Error('failed')},commit:async()=>{committed=true}}));assert.equal(committed,false)}});
test('recognizes concurrent edits and skips already migrated products',async()=>{assert.equal(samePhotos({imagen:'new',imagenesAdicionales:[]},{primary:'old',additional:[]}),false);assert.equal(samePhotos({imagen:'old',imagenesAdicionales:[],stock:3},{primary:'old',additional:[]}),true);let called=false;assert.equal(await migrateOneProduct('p',{imagen:'https://example.com/a'},{backup:()=>{called=true}}),false);assert.equal(called,false)});
