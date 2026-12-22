import { reportOrderStatus } from './adminOrders.js';

const colors = ['#7C3AED', '#DB2777', '#D97706', '#0891B2', '#059669', '#DC2626'];
const text = value => String(value ?? '');
const escapeHtml = value => text(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const normalizedName = name => text(name).trim().replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
const normalizedPhone = phone => {
    const digits = text(phone).replace(/\D/g, '');
    return digits.length === 11 && digits.startsWith('56') ? digits.slice(2) : digits;
};

export function groupCustomerOrders(orders) {
    const customers = new Map();
    orders.forEach(order => {
        const name = text(order.customerName).trim() || 'Cliente sin nombre';
        const phone = text(order.customerPhone).trim();
        // Missing names must not merge unrelated customers.
        const key = name === 'Cliente sin nombre' ? `sin-nombre:${order.id}` : `${normalizedName(name)}|${normalizedPhone(phone)}`;
        if (!customers.has(key)) customers.set(key, { name, phone, groups: new Map(), orders: [] });
        const customer = customers.get(key);
        customer.orders.push(order);
        for (const item of Array.isArray(order.items) ? order.items : []) {
            const itemName = text(item.name) || 'Producto sin nombre';
            const product = itemName.replace(/\s*[xX]\s*\d+$/, '').trim();
            if (!customer.groups.has(product)) customer.groups.set(product, []);
            customer.groups.get(product).push({ order, item });
        }
    });
    return [...customers.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function customerReportHtml(orders, period) {
    const customers = groupCustomerOrders(orders);
    const productNames = [...new Set(customers.flatMap(c => [...c.groups.keys()]))].sort((a, b) => a.localeCompare(b, 'es'));
    const sections = customers.map(customer => {
        const products = [...customer.groups.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
        const productHtml = products.map(([name, entries]) => {
            const color = colors[productNames.indexOf(name) % colors.length];
            const rows = entries.map(({ order, item }) => {
                const status = reportOrderStatus(order.status);
                return `<tr><td>${escapeHtml(order.deliveryDate)}<br>${escapeHtml(order.deliveryTime)}</td><td><strong>${escapeHtml(item.name)} x${escapeHtml(item.quantity)}</strong><div class="order-status" style="color:${status.color};border-color:${status.color}">ESTADO: ${escapeHtml(status.label)}</div>${order.comments ? `<div class="notes">Notas: ${escapeHtml(order.comments)}</div>` : ''}</td><td>${escapeHtml(new Date(order.createdAt).toLocaleString('es-CL', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }))}</td></tr>`;
            }).join('');
            return `<section><h3 style="background:${color}">${escapeHtml(name)}</h3><table><thead><tr><th>Entrega</th><th>Detalle productos</th><th>Pedido recibido</th></tr></thead><tbody>${rows}</tbody></table></section>`;
        }).join('');
        return `<article><div class="customer"><h2>${escapeHtml(customer.name)}</h2><span>${escapeHtml(customer.phone)}</span><span>${customer.orders.length} ${customer.orders.length === 1 ? 'pedido' : 'pedidos'}</span></div>${productHtml || '<p>Este cliente tiene pedidos sin detalle de productos.</p>'}</article>`;
    }).join('');
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Pedidos por cliente</title><style>body{font:14px Arial,sans-serif;color:#333;margin:32px}.report-back{border:0;border-radius:8px;background:#3AAFA9;color:white;font-weight:600;padding:12px 16px;margin-bottom:20px;cursor:pointer}header{border-bottom:3px solid #3AAFA9;margin-bottom:20px}h1{font-size:26px;margin-bottom:4px}.customer{background:#e8f8f7;border:1px solid #3aafa9;padding:12px;margin:20px 0 12px;display:flex;flex-wrap:wrap;gap:12px;align-items:baseline}.customer h2{font-size:19px;margin:0 auto 0 0}section{margin-bottom:18px;break-inside:avoid}h3{color:white;padding:10px;margin:0;border-radius:5px 5px 0 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #ddd}th{font-size:12px;color:#555}.order-status{display:inline-block;margin-top:4px;padding:2px 5px;border:1px solid;border-radius:3px;font-size:10px;font-weight:bold;letter-spacing:.02em}.notes{font-size:12px;color:#666;margin-top:5px}@media print{.no-print{display:none}@page{margin:10mm}body{margin:0;font-size:10pt}header{margin-bottom:8px}header h1{font-size:18pt}header p{margin:4px 0 8px}.customer{padding:6px 8px;margin:12px 0 6px;gap:8px;break-after:avoid;page-break-after:avoid}.customer h2{font-size:13pt}section{margin-bottom:8px;break-inside:auto;page-break-inside:auto}section h3{padding:5px 8px;break-after:avoid;page-break-after:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th,td{padding:4px 6px}th,.notes{font-size:9pt}.notes{margin-top:2px}}</style></head><body><button type="button" id="volver-pedidos" class="no-print report-back">← Volver a pedidos</button><header><h1>Tu Punto Dulce</h1><p>Reporte de pedidos por cliente · Recibidos: ${escapeHtml(period)}</p></header>${sections || '<p>No hay pedidos en este período.</p>'}</body></html>`;
}
