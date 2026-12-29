export class StockError extends Error {
    constructor(message) { super(message); this.name = 'StockError'; }
}

// All changes are prepared before the transaction writes any document.
export function planStockUpdates(items, productData) {
    if (!Array.isArray(items) || items.length === 0) throw new StockError('Tu carrito está vacío.');
    const grouped = new Map();
    for (const item of items) {
        const id = String(item.productId || '');
        const quantity = Number(item.quantity);
        if (!id || !Number.isSafeInteger(quantity) || quantity < 1) throw new StockError('Revisa las cantidades de tu carrito.');
        if (!grouped.has(id)) grouped.set(id, []);
        grouped.get(id).push({ quantity, packId: item.selectedPack?.id ?? null });
    }
    const updates = new Map();
    for (const [id, entries] of grouped) {
        const product = productData.get(id);
        if (!product || product.activo === false) throw new StockError('Uno de los productos ya no está disponible. Revisa tu carrito.');
        if (product.hasPacks) {
            if (!Array.isArray(product.packs) || entries.some(entry => entry.packId == null)) throw new StockError('Uno de los formatos ya no está disponible. Revisa tu carrito.');
            const packs = product.packs.map(pack => ({ ...pack }));
            for (const entry of entries) {
                const index = packs.findIndex(pack => String(pack.id) === String(entry.packId));
                if (index < 0 || !Number.isSafeInteger(packs[index].stock) || packs[index].stock < entry.quantity) throw new StockError('Uno de los formatos no tiene stock suficiente. Revisa tu carrito.');
                packs[index].stock -= entry.quantity;
            }
            updates.set(id, { packs });
        } else {
            if (entries.some(entry => entry.packId != null)) throw new StockError('Uno de los formatos ya no está disponible. Revisa tu carrito.');
            const quantity = entries.reduce((sum, entry) => sum + entry.quantity, 0);
            if (!Number.isSafeInteger(product.stock) || product.stock < quantity) throw new StockError('Uno de los productos no tiene stock suficiente. Revisa tu carrito.');
            updates.set(id, { stock: product.stock - quantity });
        }
    }
    return updates;
}

// Cantidades por producto que respaldan el descuento de stock. Las reglas de
// Firestore exigen que coincidan con lo que baja cada producto o pack.
export function buildReservations(items) {
    const reservations = {};
    for (const item of items) {
        const product = (reservations[String(item.productId)] ||= {});
        const key = item.selectedPack?.id != null ? String(item.selectedPack.id) : 'unidad';
        product[key] = (product[key] || 0) + Number(item.quantity);
    }
    return reservations;
}
