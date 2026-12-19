import test from 'node:test';
import assert from 'node:assert/strict';
import { receivedDateKey, filterOrdersByReceivedDate, buildOrderReport } from '../src/utils/orderReport.js';

test('Chile date is used around midnight and the filter follows received date', () => {
  assert.equal(receivedDateKey('2026-12-18T02:30:00Z'), '2026-12-17');
  assert.equal(receivedDateKey('2026-12-18T03:30:00Z'), '2026-12-18');
  const orders = [{id:'a',createdAt:'2026-12-18T02:30:00Z',deliveryDate:'2026-12-24'},{id:'b',createdAt:'2026-12-18T03:30:00Z'}];
  assert.deepEqual(filterOrdersByReceivedDate(orders,'daily','2026-12-17').map(o=>o.id),['a']);
  assert.equal(filterOrdersByReceivedDate(orders,'monthly','2026-12').length,2);
  assert.equal(filterOrdersByReceivedDate(orders,'monthly','2027-01').length,0);
});
test('one order with multiple products is counted once in the total and once in each relevant section', () => {
  const orders=[{id:'a',items:[{name:'Alfajor',quantity:2},{name:'Galleta',quantity:3}]},{id:'b',items:[{name:'Alfajor',quantity:1}]}];
  const report=buildOrderReport(orders);
  assert.equal(orders.length,2); assert.equal(report.detailLines,3);
  assert.equal(report.groups.Alfajor.length,2); assert.equal(report.groups.Galleta.length,1);
});
test('repeated product within one order is merged and totals units', () => {
  const report=buildOrderReport([{id:'a',items:[{name:'Alfajor',quantity:2},{name:'Alfajor',quantity:3}]}]);
  assert.equal(report.groups.Alfajor.length,1); assert.equal(report.groups.Alfajor[0]._reportItemQuantity,5);
});
test('orders without product detail remain visible in the summary', () => {
  const report=buildOrderReport([{id:'a',items:[]},{id:'b'}]);
  assert.equal(report.ordersWithoutItems,2); assert.equal(report.detailLines,0);
});

test('keeps distinct pack names separate', () => {
  const report=buildOrderReport([{id:'a',items:[{name:'Galletas x6',quantity:1},{name:'Galletas x12',quantity:1}]}]);
  assert.deepEqual(report.productsList,['Galletas x12','Galletas x6']);
});
