import React from 'react';
import { ORDER_STATUSES, upcomingDeliveries, lowStockItems } from '../utils/adminOrders';
import { receivedDateKey } from '../utils/orderReport';

const input = { padding: '9px 10px', border: '1px solid #cbd5e1', borderRadius: '7px', fontSize: '14px', minWidth: 0 };
export function OrderStatusSelect({ order, onChange, busy }) {
    return <label className="order-status-control" style={{ display: 'inline-flex', flexDirection: 'column', gap: 3, fontSize: '12px', color: '#475569' }}>Estado
        <select className={`order-status status-${order.status || 'pendiente'}`} aria-label={`Estado de pedido de ${order.customerName || 'cliente'}`} style={input} value={ORDER_STATUSES.some(([value]) => value === order.status) ? order.status : 'pendiente'} onChange={e => onChange(order, e.target.value)} disabled={busy || order.archived}>
            {ORDER_STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
    </label>;
}

export default function OrderTools({ allOrders, products, sync, search, setSearch, status, setStatus, deliveryDate, setDeliveryDate, showArchived, setShowArchived, newCount, dismissNew, openProducts }) {
    const today = receivedDateKey(new Date());
    const upcoming = upcomingDeliveries(allOrders, today);
    const lowStock = lowStockItems(products);
    const pending = allOrders.filter(order => !order.archived && (!order.status || order.status === 'pendiente')).length;
    return <div className="no-print admin-order-tools" style={{ padding: '15px', display: 'grid', gap: 12, background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
        <div className="admin-live-status" role="status" style={{ fontSize: 14, color: sync.error ? '#b91c1c' : sync.fromCache ? '#a16207' : '#047857' }}>
            {sync.error ? 'No se pudieron actualizar los pedidos. Revisa tu conexión.' : sync.fromCache === null ? 'Conectando pedidos…' : sync.fromCache ? 'Sin datos actualizados del servidor: la información puede estar desactualizada.' : 'Pedidos actualizados desde el servidor.'}
        </div>
        {newCount > 0 && <div role="status" style={{ background: '#e8f8f7', borderRadius: 8, padding: 10 }}>{newCount} {newCount === 1 ? 'pedido nuevo recibido' : 'pedidos nuevos recibidos'} mientras el panel estaba abierto. <button className="btn btn-secondary" onClick={dismissNew}>Entendido</button></div>}
        <div className="admin-overview" aria-label="Resumen de pedidos"><div><span>Pendientes</span><strong>{pending}</strong><small>Incluye historial</small></div><div><span>Entregas próximas</span><strong>{upcoming.length}</strong></div><div><span>Stock bajo o agotado</span><strong>{lowStock.length}</strong></div></div>
        <details className="admin-disclosure admin-deliveries"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Próximas entregas <span>{upcoming.length}</span></summary>
            <p style={{ color: '#64748b', fontSize: 13 }}>Ordenadas por fecha y hora; no incluye pedidos entregados, cancelados ni archivados.</p>
            {upcoming.length ? <ul style={{ paddingLeft: 20, marginBottom: 0 }}>{upcoming.slice(0, 20).map(order => <li key={order.id} style={{ marginBottom: 8 }}><strong>{order.deliveryDate} {order.deliveryTime || ''} — {order.customerName}</strong>: {(order.items || []).map(item => `${item.name} x${item.quantity}`).join(', ')}{order.comments ? ` · Nota: ${order.comments}` : ''} <em>({ORDER_STATUSES.find(([value]) => value === (order.status || 'pendiente'))?.[1] || order.status})</em></li>)}</ul> : <p>No hay entregas próximas.</p>}
            {upcoming.length > 20 && <p>Se muestran las primeras 20 de {upcoming.length} entregas.</p>}
        </details>
        <details className="admin-disclosure"><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Stock bajo o agotado <span>{lowStock.length}</span></summary>
            <p style={{ color: '#64748b', fontSize: 13 }}>Productos activos con 3 unidades o menos. Puedes actualizar sus cantidades en Productos.</p><button type="button" className="btn btn-secondary" onClick={openProducts}>Ir a Productos</button>
            {lowStock.length ? <ul style={{ paddingLeft: 20 }}>{lowStock.map(item => <li key={item.key}>{item.name}: <strong>{item.stock === 0 ? 'Agotado' : `${item.stock} disponibles`}</strong></li>)}</ul> : <p>No hay productos activos bajo el límite.</p>}
        </details>
        <div className="admin-order-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
            <label style={{ display: 'grid', gap: 4, flex: '1 1 200px', fontSize: 13 }}>Buscar cliente, teléfono o producto<input style={input} value={search} onChange={e => setSearch(e.target.value)} placeholder="Escribe para buscar" /></label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>Estado<select style={input} value={status} onChange={e => setStatus(e.target.value)}><option value="">Todos</option>{ORDER_STATUSES.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label style={{ display: 'grid', gap: 4, fontSize: 13 }}>Fecha de entrega<input style={input} type="date" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} /></label>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', paddingBottom: 9, fontSize: 13 }}><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /> Ver archivados</label>
        </div>
        <p style={{ color: '#64748b', fontSize: 12, margin: 0 }}>Estos filtros afectan el historial. Los reportes usan la fecha de recepción seleccionada arriba, incluyen cancelados y excluyen archivados.</p>
    </div>;
}
