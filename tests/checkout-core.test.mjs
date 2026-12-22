import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrder } from '../cloudflare/checkout-core.mjs';
const info = {customerName:'Cliente',customerPhone:'+56912345678',deliveryDate:'2026-12-22',deliveryTime:'14:00',total:6000,items:[]};
const product = {nombre:'Galletas',precio:3000,stock:3,activo:true};
test('uses stored price and product name instead of client values', () => {
  const result=prepareOrder({...info,items:[{productId:'a',quantity:2,name:'Otro',price:1}]},new Map([['a',product]]));
  assert.equal(result.order.total,6000); assert.equal(result.order.items[0].name,'Galletas'); assert.equal(result.updates.get('a').stock,1); assert.equal(product.stock,3);
});
test('combines repeated lines, rejects insufficient stock, and leaves originals unchanged', () => {
  assert.throws(()=>prepareOrder({...info,items:[{productId:'a',quantity:2},{productId:'a',quantity:2}]},new Map([['a',product]])),/stock/); assert.equal(product.stock,3);
});
test('validates pack stock and reads the price from the stored pack', () => {
  const packs={nombre:'Caja',activo:true,hasPacks:true,packs:[{id:'x',name:'6 unidades',price:4000,stock:2}]};
  const result=prepareOrder({...info,total:8000,items:[{productId:'p',quantity:2,selectedPack:{id:'x',price:1}}]},new Map([['p',packs]]));
  assert.equal(result.order.total,8000); assert.equal(result.updates.get('p').packs[0].stock,0);
});
test('rejects a stale or manipulated total before committing', () => {
  assert.throws(()=>prepareOrder({...info,total:1,items:[{productId:'a',quantity:1}]},new Map([['a',product]])),/precios cambiaron/i);
});
test('rejects inactive, malformed and out-of-stock items', () => {
  for(const [line,p] of [[{productId:'a',quantity:1},{...product,activo:false}],[{productId:'a',quantity:0},product],[{productId:'a',quantity:1},{...product,stock:0}]]) assert.throws(()=>prepareOrder({...info,items:[line]},new Map([['a',p]])));
});
