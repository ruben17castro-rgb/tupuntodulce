import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAdminOrders, upcomingDeliveries, lowStockItems, nextOrderStatus } from '../src/utils/adminOrders.js';
const data = [
 { id:'a', customerName:'María Pérez', customerPhone:'+56912345678', status:'pendiente', deliveryDate:'2026-12-21', deliveryTime:'10:00', items:[{name:'Galletas'}] },
 { id:'b', customerName:'Ana', customerPhone:'2', status:'cancelado', deliveryDate:'2026-12-20', deliveryTime:'12:00', items:[{name:'Casita'}] },
 { id:'c', customerName:'Luis', customerPhone:'3', status:'confirmado', archived:true, deliveryDate:'2026-12-22', items:[{name:'Galletas'}] },
 { id:'d', customerName:'Juan', customerPhone:'4', status:'confirmado', deliveryDate:'2026-12-21', deliveryTime:'09:00', items:[{name:'Casita'}] }
];
test('filtra por nombre sin tildes, teléfono, producto, estado y fecha sin incluir archivados', () => {
 assert.deepEqual(filterAdminOrders(data,{search:'maria'}).map(x=>x.id), ['a']);
 assert.deepEqual(filterAdminOrders(data,{search:'12345678'}).map(x=>x.id), ['a']);
 assert.deepEqual(filterAdminOrders(data,{search:'casita',status:'confirmado',deliveryDate:'2026-12-21'}).map(x=>x.id), ['d']);
 assert.deepEqual(filterAdminOrders(data,{showArchived:true}).map(x=>x.id), ['c']);
});
test('ordena las entregas futuras y excluye archivados y cancelados', () => {
 assert.deepEqual(upcomingDeliveries(data,'2026-12-20').map(x=>x.id), ['d','a']);
});
test('avisa stock bajo y packs agotados solo de productos activos', () => {
 const products=[{id:'a',name:'Box',active:true,stock:2},{id:'b',name:'Pack',active:true,hasPacks:true,packs:[{id:'x',name:'Grande',stock:0},{id:'y',name:'Chico',stock:4}]},{id:'c',name:'Inactivo',active:false,stock:0}];
 assert.deepEqual(lowStockItems(products).map(x=>[x.name,x.stock]), [['Pack — Grande',0],['Box',2]]);
});
test('avanza por los estados normales y se detiene en entregado o cancelado', () => {
 assert.equal(nextOrderStatus(undefined),'confirmado');
 assert.equal(nextOrderStatus('pendiente'),'confirmado');
 assert.equal(nextOrderStatus('confirmado'),'preparacion');
 assert.equal(nextOrderStatus('preparacion'),'listo');
 assert.equal(nextOrderStatus('listo'),'entregado');
 assert.equal(nextOrderStatus('entregado'),null);
 assert.equal(nextOrderStatus('cancelado'),null);
 assert.equal(nextOrderStatus('desconocido'),null);
});
