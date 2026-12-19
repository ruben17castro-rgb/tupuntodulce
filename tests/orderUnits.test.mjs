import test from 'node:test';
import assert from 'node:assert/strict';
import { countOrderedUnits, countProductUnits } from '../src/utils/orderReport.js';

test('suma cantidades de todos los productos, incluyendo productos repetidos', () => {
    const orders = [
        { items: [{ name: 'Galletas', quantity: 4 }, { name: 'Casita', quantity: 2 }] },
        { items: [{ name: 'Galletas', quantity: '3' }, { name: 'Galletas', quantity: 1 }] },
    ];
    assert.equal(countOrderedUnits(orders), 10);
    assert.equal(countProductUnits(orders.flatMap(order => order.items).filter(item => item.name === 'Galletas')), 8);
});

test('omite cantidades inválidas y pedidos sin productos', () => {
    assert.equal(countOrderedUnits([{ items: [{ quantity: null }, { quantity: -2 }, { quantity: 'abc' }, { quantity: 2 }] }, {}, { items: null }]), 2);
    assert.equal(countOrderedUnits([]), 0);
});
