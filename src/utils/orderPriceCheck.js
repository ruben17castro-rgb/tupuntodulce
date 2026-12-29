// El total lo calcula el navegador del cliente, así que podría venir alterado.
// Solo revisa pedidos pendientes: después, un cambio de precios daría avisos falsos.
export function orderPriceWarnings(order, products) {
    if (order.archived || (order.status && order.status !== 'pendiente')) return [];
    const warnings = [];
    const sum = order.items.reduce((total, item) => total + item.price * item.quantity, 0);
    if (Math.abs(sum - order.total) > 1) warnings.push('El total no coincide con la suma de los productos');
    for (const item of order.items) {
        const product = products.find(candidate => String(candidate.id) === item.productId);
        if (!product) continue;
        const pack = item.selectedPack ? (product.packs || []).find(candidate => String(candidate.id) === item.selectedPack.id) : null;
        if (item.selectedPack && !pack) continue;
        const current = Number((pack || product).price);
        if (current !== item.price) warnings.push(`${item.name}: precio distinto al catálogo ($${current.toLocaleString('es-CL')})`);
        else if (!item.name.startsWith(product.name)) warnings.push(`${item.name}: en el catálogo figura como "${product.name}"`);
    }
    return [...new Set(warnings)];
}
