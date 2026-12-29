// Los pedidos los escribe el público: se convierten a tipos seguros para que un
// pedido mal formado no pueda botar el panel de administración.
const text = value => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
const number = (value, fallback) => (Number.isFinite(Number(value)) && value !== null && typeof value !== 'object' ? Number(value) : fallback);

const normalizeItem = item => ({
    id: text(item.id),
    productId: text(item.productId),
    name: text(item.name) || 'Producto sin nombre',
    price: number(item.price, 0),
    quantity: number(item.quantity, 1),
    selectedPack: item.selectedPack && typeof item.selectedPack === 'object'
        ? { id: text(item.selectedPack.id), name: text(item.selectedPack.name) }
        : null
});

export function normalizeOrder(id, data, createdAt) {
    return {
        id,
        customerName: text(data.clienteNombre),
        customerPhone: text(data.clienteTelefono),
        deliveryDate: text(data.fechaEntrega),
        deliveryTime: text(data.horaEntrega),
        comments: text(data.comentarios),
        items: (Array.isArray(data.items) ? data.items : []).filter(item => item && typeof item === 'object').map(normalizeItem),
        total: number(data.total, 0),
        createdAt,
        status: text(data.estado),
        archived: data.archivado === true
    };
}
