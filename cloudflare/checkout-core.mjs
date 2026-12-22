// Server-side preparation. The caller must execute reads and writes atomically.
export class CheckoutError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function prepareOrder(input, products) {
  if (!input || !Array.isArray(input.items) || input.items.length < 1 || input.items.length > 100) throw new CheckoutError('invalid', 'Revisa los productos del pedido.');
  const customerName = typeof input.customerName === 'string' ? input.customerName.trim() : '';
  const customerPhone = typeof input.customerPhone === 'string' ? input.customerPhone.trim() : '';
  const deliveryDate = typeof input.deliveryDate === 'string' ? input.deliveryDate : '';
  const deliveryTime = typeof input.deliveryTime === 'string' ? input.deliveryTime : '';
  const comments = typeof input.comments === 'string' ? input.comments.trim() : '';
  if (!customerName || customerName.length > 150 || !customerPhone || customerPhone.length > 40 || comments.length > 1000 || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime)) throw new CheckoutError('invalid', 'Revisa los datos de entrega.');
  const updates = new Map();
  const items = [];
  let total = 0;
  for (const line of input.items) {
    const id = typeof line?.productId === 'string' ? line.productId : '';
    const qty = line?.quantity;
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !Number.isSafeInteger(qty) || qty < 1 || qty > 1000) throw new CheckoutError('invalid', 'Revisa las cantidades del pedido.');
    const original = products.get(id);
    if (!original || original.activo === false) throw new CheckoutError('stock', 'Un producto ya no está disponible.');
    const product = updates.get(id) || structuredClone(original);
    let name = String(product.nombre || 'Producto');
    let price;
    let selectedPack = null;
    if (product.hasPacks) {
      const packId = line.selectedPack?.id;
      const pack = Array.isArray(product.packs) && product.packs.find(p => p.id === packId);
      if (!pack || !Number.isSafeInteger(pack.stock) || pack.stock < qty) throw new CheckoutError('stock', 'Un formato no tiene stock suficiente.');
      if (!Number.isSafeInteger(pack.price) || pack.price < 0) throw new CheckoutError('invalid', 'Un producto tiene un precio inválido.');
      pack.stock -= qty;
      name += ` (${pack.name})`;
      price = pack.price;
      selectedPack = { id: pack.id, name: pack.name, price: pack.price };
    } else {
      if (line.selectedPack || !Number.isSafeInteger(product.stock) || product.stock < qty) throw new CheckoutError('stock', 'Un producto no tiene stock suficiente.');
      if (!Number.isSafeInteger(product.precio) || product.precio < 0) throw new CheckoutError('invalid', 'Un producto tiene un precio inválido.');
      product.stock -= qty;
      price = product.precio;
    }
    total += price * qty;
    if (!Number.isSafeInteger(total)) throw new CheckoutError('invalid', 'El total del pedido no es válido.');
    items.push({ id: selectedPack ? `${id}_pack_${selectedPack.id}` : id, productId: id, name, price, quantity: qty, selectedPack });
    updates.set(id, product);
  }
  if (!Number.isSafeInteger(input.total) || input.total !== total) throw new CheckoutError('price', 'Los precios cambiaron. Actualiza la página y revisa tu pedido.');
  return { updates, order: { clienteNombre: customerName, clienteTelefono: customerPhone, fechaEntrega: deliveryDate, horaEntrega: deliveryTime, comentarios: comments, items, total, estado: 'pendiente' } };
}
