export const ORDER_STATUSES = [
    ['pendiente', 'Pendiente'], ['confirmado', 'Confirmado'], ['preparacion', 'En preparación'],
    ['listo', 'Listo'], ['entregado', 'Entregado'], ['cancelado', 'Cancelado']
];

export function nextOrderStatus(status) {
    const sequence = ['pendiente', 'confirmado', 'preparacion', 'listo', 'entregado'];
    const current = status || 'pendiente';
    const index = sequence.indexOf(current);
    return index >= 0 && index < sequence.length - 1 ? sequence[index + 1] : null;
}

const STATUS_COLORS = { pendiente: '#805500', confirmado: '#24559a', preparacion: '#7541a2', listo: '#07666d', entregado: '#185d32', cancelado: '#9e2222' };
export function reportOrderStatus(status) {
    const key = typeof status === 'string' && status.trim() ? status.trim() : 'pendiente';
    return { label: (ORDER_STATUSES.find(([value]) => value === key)?.[1] || key).toLocaleUpperCase('es-CL'), color: Object.hasOwn(STATUS_COLORS, key) ? STATUS_COLORS[key] : '#374151' };
}

const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

export function filterAdminOrders(orders, { search = '', status = '', deliveryDate = '', showArchived = false } = {}) {
    const terms = normalize(search);
    return orders.filter(order => {
        if (Boolean(order.archived) !== showArchived) return false;
        if (status && (order.status || 'pendiente') !== status) return false;
        if (deliveryDate && order.deliveryDate !== deliveryDate) return false;
        const fields = [order.customerName, order.customerPhone, ...(Array.isArray(order.items) ? order.items.map(item => item.name) : [])];
        return !terms || fields.some(value => normalize(value).includes(terms));
    });
}

export function upcomingDeliveries(orders, today) {
    return orders.filter(order => !order.archived && !['entregado', 'cancelado'].includes(order.status) && /^\d{4}-\d{2}-\d{2}$/.test(order.deliveryDate || '') && order.deliveryDate >= today)
        .slice().sort((a, b) => `${a.deliveryDate}T${a.deliveryTime || '99:99'}`.localeCompare(`${b.deliveryDate}T${b.deliveryTime || '99:99'}`));
}

export function lowStockItems(products, threshold = 3) {
    const result = [];
    for (const product of products.filter(p => p.active)) {
        if (product.hasPacks && Array.isArray(product.packs) && product.packs.length) {
            for (const pack of product.packs) if (Number.isFinite(Number(pack.stock)) && Number(pack.stock) <= threshold) result.push({ key: `${product.id}:${pack.id}`, name: `${product.name} — ${pack.name}`, stock: Number(pack.stock) });
        } else if (Number.isFinite(Number(product.stock)) && Number(product.stock) <= threshold) result.push({ key: product.id, name: product.name, stock: Number(product.stock) });
    }
    return result.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'es'));
}
