import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOrder } from '../src/utils/normalizeOrder.js';
import { orderPriceWarnings } from '../src/utils/orderPriceCheck.js';
import { buildReservations, planStockUpdates } from '../src/services/checkoutStock.js';

const products = [
    { id: 'a', name: 'Torta', price: 1000, packs: [] },
    { id: 'b', name: 'Alfajor', price: 0, packs: [{ id: 'x6', name: 'Pack x6', price: 6500 }] }
];
const order = (items, total, extra = {}) => normalizeOrder('1', { items, total, estado: 'pendiente', ...extra }, new Date());
const torta = { productId: 'a', name: 'Torta', price: 1000, quantity: 2 };
const alfajor = { productId: 'b', name: 'Alfajor (Pack x6)', price: 6500, quantity: 1, selectedPack: { id: 'x6', name: 'Pack x6' } };

test('un pedido mal formado queda con tipos seguros', () => {
    const bad = normalizeOrder('1', { clienteNombre: { a: 1 }, items: [null, 'x', { name: { b: 2 }, quantity: {}, price: 'NaN' }], total: 'abc', estado: ['x'] }, new Date());
    assert.equal(bad.customerName, '');
    assert.equal(bad.total, 0);
    assert.equal(bad.status, '');
    assert.deepEqual(bad.items.map(i => [i.name, i.quantity, i.price]), [['Producto sin nombre', 1, 0]]);
    assert.deepEqual(normalizeOrder('1', {}, new Date()).items, []);
});
test('no avisa cuando precios y total coinciden', () => assert.deepEqual(orderPriceWarnings(order([torta, alfajor], 8500), products), []));
test('avisa de total, precio o nombre alterados', () => {
    assert.equal(orderPriceWarnings(order([torta], 1), products).length, 1);
    assert.equal(orderPriceWarnings(order([{ ...torta, price: 1 }], 2), products).length, 1);
    assert.equal(orderPriceWarnings(order([{ ...torta, name: 'Torta de novios'.replace('Torta', 'Pastel') }], 2000), products).length, 1);
});
test('no avisa en pedidos ya confirmados', () => assert.deepEqual(orderPriceWarnings(order([torta], 1, { estado: 'confirmado' }), products), []));
test('las reservas equivalen a lo que baja el stock', () => {
    const items = [{ productId: 'a', quantity: 1 }, { productId: 'a', quantity: 2 }, { productId: 'b', quantity: 4, selectedPack: { id: 'x6' } }];
    const reservas = buildReservations(items);
    assert.deepEqual(reservas, { a: { unidad: 3 }, b: { x6: 4 } });
    const updates = planStockUpdates(items, new Map([['a', { stock: 5 }], ['b', { hasPacks: true, packs: [{ id: 'x6', stock: 9 }, { id: 'x12', stock: 2 }] }]]));
    assert.equal(updates.get('a').stock, 5 - reservas.a.unidad);
    assert.deepEqual(updates.get('b').packs.map(p => p.stock), [9 - reservas.b.x6, 2]);
});
