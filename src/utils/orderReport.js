const chileDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' });

export function receivedDateKey(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const parts = Object.fromEntries(chileDate.formatToParts(date).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
}

export function filterOrdersByReceivedDate(orders, type, period) {
    return orders.filter(order => {
        const date = receivedDateKey(order.createdAt);
        return !!date && (!period || (type === 'daily' ? date === period : date.slice(0, 7) === period));
    });
}

export function buildOrderReport(orders) {
    const groups = Object.create(null);
    let ordersWithoutItems = 0;
    for (const order of orders) {
        const items = Array.isArray(order.items) ? order.items : [];
        if (!items.length) { ordersWithoutItems++; continue; }
        const perOrder = new Map();
        for (const item of items) {
            const name = String(item?.name || 'Producto sin nombre').trim() || 'Producto sin nombre';
            const quantity = Number(item?.quantity);
            const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
            perOrder.set(name, (perOrder.get(name) || 0) + safeQuantity);
        }
        for (const [name, quantity] of perOrder) {
            (groups[name] ||= []).push({ ...order, _reportItemName: name, _reportItemQuantity: quantity });
        }
    }
    const productsList = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'es'));
    for (const product of productsList) groups[product].sort((a, b) => `${a.deliveryDate || '9999'}T${a.deliveryTime || '99:99'}`.localeCompare(`${b.deliveryDate || '9999'}T${b.deliveryTime || '99:99'}`));
    return { groups, productsList, ordersWithoutItems, detailLines: productsList.reduce((sum, product) => sum + groups[product].length, 0) };
}

// Cada cantidad corresponde a una línea del pedido, incluso si el producto se repite.
export function countProductUnits(items) {
    return items.reduce((sum, item) => {
        const quantity = Number(item?.quantity);
        return sum + (Number.isFinite(quantity) && quantity > 0 ? quantity : 0);
    }, 0);
}

export function countOrderedUnits(orders) {
    return orders.reduce((sum, order) => sum + countProductUnits(Array.isArray(order.items) ? order.items : []), 0);
}
