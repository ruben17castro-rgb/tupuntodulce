import test from 'node:test';
import assert from 'node:assert/strict';
import { groupCustomerOrders, customerReportHtml } from '../src/utils/customerReport.js';

const base = { createdAt: new Date('2026-12-17T16:00:00Z'), deliveryDate: '2026-12-24', deliveryTime: '14:00', comments: '', items: [{name:'Casita navideña', quantity:2}] };
test('reúne pedidos de un cliente y conserva productos y cantidades', () => {
  const a={...base,id:'1',customerName:'María Pérez',customerPhone:'+56 9 1234 5678'};
  const b={...base,id:'2',customerName:'maria perez',customerPhone:'912345678',items:[{name:'Galletas',quantity:3}]};
  const customers=groupCustomerOrders([a,b]);
  assert.equal(customers.length,1); assert.equal(customers[0].orders.length,2); assert.equal(customers[0].groups.get('Galletas')[0].item.quantity,3);
  const html=customerReportHtml([a,b],'12/2026');
  assert.match(html,/Casita navideña x2/); assert.match(html,/Galletas x3/); assert.match(html,/2 pedidos/);
});
test('no mezcla personas diferentes con teléfono compartido y protege el contenido impreso', () => {
  const orders=[{...base,id:'1',customerName:'Ana <img>',customerPhone:'123'}, {...base,id:'2',customerName:'Luis',customerPhone:'123'}];
  assert.equal(groupCustomerOrders(orders).length,2);
  const html=customerReportHtml(orders,'2026-12'); assert.ok(html.includes('Ana &lt;img&gt;')); assert.ok(!html.includes('Ana <img>'));
});
test('muestra todos los estados sin alterar productos ni cantidades', () => {
  const statuses=['pendiente','confirmado','preparacion','listo','entregado','cancelado'];
  const orders=statuses.map((status,id)=>({...base,id:String(id),customerName:`Cliente ${id}`,status}));
  const html=customerReportHtml(orders,'2026-12');
  for (const label of ['PENDIENTE','CONFIRMADO','EN PREPARACIÓN','LISTO','ENTREGADO','CANCELADO']) assert.match(html,new RegExp(`ESTADO: ${label}`));
  assert.equal((html.match(/Casita navideña x2/g) || []).length,6);
});
test('los pedidos antiguos sin estado se muestran pendientes y se escapan estados desconocidos', () => {
  const html=customerReportHtml([{...base,id:'1',customerName:'Ana'}, {...base,id:'2',customerName:'Luis',status:'<img>'}],'2026-12');
  assert.match(html,/ESTADO: PENDIENTE/);
  assert.match(html,/ESTADO: &lt;IMG&gt;/);
  assert.ok(!html.includes('ESTADO: <IMG>'));
});
