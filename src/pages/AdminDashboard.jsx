import React, { useState, useEffect } from 'react';
import { useProducts } from '../context/ProductContextCore';
import { useSettings } from '../context/SettingsContextCore';
import { Plus, Edit2, Trash2, Archive, RotateCcw, Eye, EyeOff, Lock, MessageCircle, Save, X as XIcon, LogOut, BarChart2, Download } from 'lucide-react';
import ProductForm from '../components/ProductForm';
import PhotoMigration from '../components/PhotoMigration';
import OrderForm from '../components/OrderForm';
import OrderTools, { OrderStatusSelect } from '../components/OrderTools';
import { filterAdminOrders, reportOrderStatus } from '../utils/adminOrders';
import './AdminDashboard.css';
import { customerReportHtml } from '../utils/customerReport';
import { receivedDateKey, filterOrdersByReceivedDate } from '../utils/orderReport';
import { orderPriceWarnings } from '../utils/orderPriceCheck';
import { PRINT_SCRIPT } from '../utils/printScript';
import { useAuth } from '../context/AuthContext';
import {
    subscribeToPageViews,
    subscribeToOrders,
    updateOrderStatusFirebase,
    setOrderArchivedFirebase,
    saveOrderFirebase
} from '../services/firebaseService';

const AdminDashboard = () => {
    const { products, addProduct, updateProduct, removeProduct, toggleStatus, discountStock } = useProducts();
    const { whatsappNumber, bankDetails, updateWhatsAppNumber, updateBankDetails } = useSettings();
    const { logout } = useAuth();
    const [editingProduct, setEditingProduct] = useState(null);
    const [productSearch, setProductSearch] = useState('');
    const visibleProducts = React.useMemo(() => {
        const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
        const term = normalize(productSearch).trim();
        return term ? products.filter(product => normalize(product.name).includes(term)) : products;
    }, [products, productSearch]);
    const [pageViews, setPageViews] = useState(0);
    const [allOrders, setAllOrders] = useState([]);
    const [orderSync, setOrderSync] = useState({ fromCache: null, error: null });
    const [orderSearch, setOrderSearch] = useState('');
    const [orderStatusFilter, setOrderStatusFilter] = useState('');
    const [deliveryFilter, setDeliveryFilter] = useState('');
    const [showArchived, setShowArchived] = useState(false);
    const [newOrderCount, setNewOrderCount] = useState(0);
    const [busyOrderId, setBusyOrderId] = useState(null);
    const orderBaseline = React.useRef(null);
    const orders = React.useMemo(() => allOrders.filter(order => !order.archived), [allOrders]);
    const visibleOrders = React.useMemo(() => filterAdminOrders(allOrders, { search: orderSearch, status: orderStatusFilter, deliveryDate: deliveryFilter, showArchived }), [allOrders, orderSearch, orderStatusFilter, deliveryFilter, showArchived]);
    const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).get('vista') === 'pedidos' ? 'orders' : 'products'); // 'products' or 'orders'

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isOrderFormOpen, setIsOrderFormOpen] = useState(false);
    const [showReport, setShowReport] = useState(false);
    
    const [reportType, setReportType] = useState('monthly'); // 'monthly' | 'daily'

    // Usar la fecha de Chile para el período y para contar los pedidos recibidos.
    const [selectedMonth, setSelectedMonth] = useState(() => receivedDateKey(new Date()).slice(0, 7));
    const [selectedDay, setSelectedDay] = useState(() => receivedDateKey(new Date()));
    const filteredOrders = React.useMemo(() => filterOrdersByReceivedDate(
        orders, reportType, reportType === 'daily' ? selectedDay : selectedMonth
    ), [orders, reportType, selectedMonth, selectedDay]);

    // Format period for display in titles
    const formattedPeriod = React.useMemo(() => {
        if (reportType === 'daily') {
            if (!selectedDay) return 'el Día';
            const [year, month, day] = selectedDay.split('-').map(Number);
            const date = new Date(year, month - 1, day);
            const formattedDateStr = date.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
            return 'del ' + formattedDateStr;
        } else {
            if (!selectedMonth) return 'el Mes';
            const [year, month] = selectedMonth.split('-').map(Number);
            const date = new Date(year, month - 1);
            const name = date.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
            return 'de ' + name.charAt(0).toUpperCase() + name.slice(1);
        }
    }, [reportType, selectedMonth, selectedDay]);

    const periodLabel = React.useMemo(() => {
        if (reportType === 'daily') {
            if (!selectedDay) return 'Todos los días';
            const [year, month, day] = selectedDay.split('-');
            return `${day}/${month}/${year}`;
        } else {
            return selectedMonth ? selectedMonth : 'Todos los meses';
        }
    }, [reportType, selectedMonth, selectedDay]);

    const reportData = React.useMemo(() => {
        const groups = {};
        const uniqueProducts = new Set();

        filteredOrders.forEach(order => {
            if (!order.items) return;
            order.items.forEach(item => {
                // Eliminar la cantidad al final (ej: " x2")
                const productName = item.name.replace(/\s*[xX]\s*\d+$/, '').trim();
                uniqueProducts.add(productName);
                if (!groups[productName]) {
                    groups[productName] = [];
                }
                groups[productName].push({
                    ...order,
                    _reportItemName: item.name,
                    _reportItemQuantity: item.quantity
                });
            });
        });

        const sortedProducts = Array.from(uniqueProducts).sort((a, b) => a.localeCompare(b));

        // Ordenar pedidos por fecha y hora de entrega dentro de cada producto
        sortedProducts.forEach(prod => {
            groups[prod].sort((a, b) => {
                const dateA = new Date(`${a.deliveryDate}T${a.deliveryTime}`);
                const dateB = new Date(`${b.deliveryDate}T${b.deliveryTime}`);
                return dateA - dateB;
            });
        });

        return {
            productsList: sortedProducts,
            groups: groups
        };
    }, [filteredOrders]);

    // Cada línea del reporte representa un producto de una compra.
    const reportLineCount = reportData.productsList.reduce((total, product) => total + reportData.groups[product].length, 0);

    const colorsHeader = ["#7C3AED", "#DB2777", "#D97706", "#0891B2", "#059669", "#DC2626"];
    const colorsRow = ["#F5F3FF", "#FDF2F8", "#FFFBEB", "#E0F2FE", "#D1FAE5", "#FEE2E2"];

    // Subscribe to page views
    useEffect(() => {
        const unsubscribe = subscribeToPageViews((views) => {
            setPageViews(views);
        });
        return () => unsubscribe();
    }, []);

    // Subscribe to orders
    useEffect(() => {
        const unsubscribe = subscribeToOrders((newOrders, metadata) => {
            if (!metadata.fromCache) {
                const currentIds = new Set(newOrders.map(order => order.id));
                if (orderBaseline.current) {
                    const added = newOrders.filter(order => !orderBaseline.current.has(order.id) && !order.archived).length;
                    if (added) setNewOrderCount(count => count + added);
                }
                orderBaseline.current = currentIds;
            }
            setAllOrders(newOrders);
        }, setOrderSync);
        return () => unsubscribe();
    }, []);


    const handleOrderStatus = async (order, status) => {
        if (status === 'cancelado' && !window.confirm('Marcar como cancelado no devuelve el stock automáticamente. ¿Continuar?')) return;
        if (!navigator.onLine) { window.alert('No hay conexión. Reintenta cuando vuelva Internet.'); return; }
        setBusyOrderId(order.id);
        try { await updateOrderStatusFirebase(order.id, status); }
        catch (error) { console.error(error); window.alert('No se pudo actualizar el estado. Reintenta.'); }
        finally { setBusyOrderId(null); }
    };

    const handleArchiveOrder = async order => {
        const next = !order.archived;
        if (next && !window.confirm('¿Archivar este pedido? Podrás recuperarlo en Ver archivados. Se excluirá de los reportes mientras esté archivado.')) return;
        if (!navigator.onLine) { window.alert('No hay conexión. Reintenta cuando vuelva Internet.'); return; }
        setBusyOrderId(order.id);
        try { await setOrderArchivedFirebase(order.id, next); }
        catch (error) { console.error(error); window.alert('No se pudo actualizar el historial. Reintenta.'); }
        finally { setBusyOrderId(null); }
    };

    // Montly Sales and Average Order stats
    const stats = React.useMemo(() => {
        const totalSales = filteredOrders.reduce((sum, order) => sum + (order.total || 0), 0);
        const avgOrder = filteredOrders.length > 0 ? Math.round(totalSales / filteredOrders.length) : 0;

        return {
            totalSales,
            avgOrder,
            count: reportLineCount
        };
    }, [filteredOrders, reportLineCount]);

    // Local state for editing (so we don't save every keystroke to Firebase)
    const [localWsp, setLocalWsp] = useState(whatsappNumber);
    const [localBank, setLocalBank] = useState(bankDetails);

    // Update local state when context changes (e.g. on mount/sync)
    useEffect(() => {
        setLocalWsp(whatsappNumber);
    }, [whatsappNumber]);

    useEffect(() => {
        setLocalBank(bankDetails);
    }, [bankDetails]);

    const [isWspEditing, setIsWspEditing] = useState(false);
    const [isBankEditing, setIsBankEditing] = useState(false);

    const handleSaveWsp = async () => {
        try {
            await updateWhatsAppNumber(localWsp);
            setIsWspEditing(false);
        } catch {
            alert("Error al guardar el número");
        }
    };

    const handleSaveBank = async () => {
        try {
            await updateBankDetails(localBank);
            setIsBankEditing(false);
        } catch {
            alert("Error al guardar los datos bancarios");
        }
    };

    const handleBankChange = (e) => {
        setLocalBank({ ...localBank, [e.target.name]: e.target.value });
    };



    const handleAdd = () => {
        setEditingProduct(null);
        setIsFormOpen(true);
    };

    const handleEdit = (product) => {
        setEditingProduct(product);
        setIsFormOpen(true);
    };

    const handleSave = async (product) => {
        try {
            if (product.id) {
                await updateProduct(product);
            } else {
                await addProduct(product);
            }
            setIsFormOpen(false);
        } catch (error) {
            console.error("Error al guardar:", error);
            alert(error.message || "Ocurrió un error al guardar el producto.");
        }
    };

    const handleAddOrder = () => setIsOrderFormOpen(true);

    const handleSaveOrder = async (orderData) => {
        try {
            await saveOrderFirebase(orderData);
            
            // Descontar stock (igual que en CheckoutModal)
            const itemsToDiscount = orderData.items.map(item => ({
                id: item.productId || item.id,
                packId: item.selectedPack?.id || null,
                quantity: item.quantity
            }));
            await discountStock(itemsToDiscount);
            
            setIsOrderFormOpen(false);
            alert("Pedido manual agregado exitosamente.");
        } catch (error) {
            console.error("Error al guardar pedido manual:", error);
            alert("Hubo un error al guardar el pedido.");
        }
    };

    const generatePDFAutoTable = () => {
        if (!filteredOrders || filteredOrders.length === 0) {
            alert(`No hay pedidos para descargar en este período (${reportType === 'daily' ? 'Día' : 'Mes'}).`);
            return;
        }

        const doc = new window.jspdf.jsPDF();
        let yPos = 20;

        const pdfSubtitle = reportType === 'daily' 
            ? "Reporte Oficial de Pedidos — Ventas Diarias Por Producto" 
            : "Reporte Oficial de Pedidos — Ventas Mensuales Por Producto";

        // Header
        doc.setFont("helvetica", "bold");
        doc.setFontSize(22);
        doc.text("Tu Punto Dulce", 14, yPos);
        
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(100);
        doc.text(pdfSubtitle, 14, yPos + 6);
        
        const dateStr = `${new Date().toLocaleDateString('es-CL')} ${new Date().toLocaleTimeString('es-CL')}`;
        doc.setFontSize(8);
        doc.text("FECHA DE EMISIÓN", 196, yPos, { align: "right" });
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text(dateStr, 196, yPos + 6, { align: "right" });

        // Divider
        yPos += 12;
        doc.setDrawColor(58, 175, 169); // #3AAFA9
        doc.setLineWidth(1);
        doc.line(14, yPos, 196, yPos);
        yPos += 8;

        // Banner
        doc.setFillColor(232, 248, 247); // #E8F8F7
        doc.setDrawColor(58, 175, 169); // #3AAFA9
        doc.setLineWidth(0.5);
        doc.roundedRect(14, yPos, 182, 22, 2, 2, "FD");

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text("RECEPCIÓN", 20, yPos + 8);
        doc.text("POR PRODUCTO", 60, yPos + 8);
        doc.text("ORDENADO POR", 100, yPos + 8);
        doc.text("SECCIONES", 150, yPos + 8);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(51); // #333
        doc.text(periodLabel, 20, yPos + 14);
        doc.text(reportLineCount.toString(), 60, yPos + 14);
        doc.text("Fecha de entrega", 100, yPos + 14);
        
        const sectionsStr = reportData.productsList.length > 0 ? reportData.productsList.join(' · ') : 'Ninguna';
        const truncatedSections = doc.splitTextToSize(sectionsStr, 40);
        doc.text(truncatedSections[0] + (truncatedSections.length > 1 ? '...' : ''), 150, yPos + 14);

        yPos += 27;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(80);
        doc.text(`Por producto: ${reportLineCount}; compras: ${filteredOrders.length}. Incluye cancelados; excluye archivados.`, 14, yPos);
        yPos += 8;

        // Iterar sobre secciones de producto
        reportData.productsList.forEach((productName, idx) => {
            const productOrders = reportData.groups[productName];
            if (!productOrders || productOrders.length === 0) return;

            const headerColorHex = colorsHeader[idx % colorsHeader.length];
            const rowColorHex = colorsRow[idx % colorsRow.length];
            
            // Helper to parse hex to rgb
            const hexToRgb = (hex) => {
                const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                return result ? [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)] : [0,0,0];
            };

            const rgbHeader = hexToRgb(headerColorHex);
            const rgbRow = hexToRgb(rowColorHex);

            // Título de la sección
            doc.setFillColor(rgbHeader[0], rgbHeader[1], rgbHeader[2]);
            doc.rect(14, yPos, 182, 10, "F");
            
            doc.setTextColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.text(productName, 18, yPos + 7);
            
            doc.setFontSize(10);
            const count = productOrders.length;
            const qtyText = `${count} ${count === 1 ? 'pedido' : 'pedidos'}`;
            doc.text(qtyText, 192, yPos + 7, { align: "right" });

            yPos += 10;

            const tableData = productOrders.map((order, oIdx) => {
                const dateObj = new Date(order.createdAt);
                const dateOrder = `${dateObj.toLocaleDateString('es-CL')} ${dateObj.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;
                const client = `${order.customerName}\n${order.customerPhone}`;
                const delivery = `${order.deliveryDate}\n${order.deliveryTime}`;
                let details = `${order._reportItemName} x${order._reportItemQuantity}`;
                details += `\n[ESTADO: ${reportOrderStatus(order.status).label}]`;
                if (order.comments) {
                    details += `\nNotas: ${order.comments}`;
                }
                return [
                    oIdx + 1,
                    dateOrder,
                    client,
                    delivery,
                    details
                ];
            });

            doc.autoTable({
                startY: yPos,
                head: [['#', 'Pedido', 'Cliente', 'Entrega', 'Detalle Productos']],
                body: tableData,
                theme: 'plain',
                headStyles: {
                    fillColor: [255, 255, 255],
                    textColor: [85, 85, 85],
                    fontStyle: 'bold',
                    lineWidth: { bottom: 0.5 },
                    lineColor: rgbHeader
                },
                bodyStyles: {
                    textColor: [51, 51, 51],
                },
                alternateRowStyles: {
                    fillColor: rgbRow
                },
                margin: { left: 14, right: 14 },
                styles: {
                    fontSize: 9,
                    cellPadding: 4,
                },
                columnStyles: {
                    0: { cellWidth: 10, halign: 'center' },
                    1: { cellWidth: 25 },
                    2: { cellWidth: 40 },
                    3: { cellWidth: 30, fontStyle: 'bold', textColor: rgbHeader },
                    4: { cellWidth: 'auto', fontStyle: 'bold' }
                }
            });

            yPos = doc.lastAutoTable.finalY + 15;
            
            // Check if we need a page break
            if (yPos > 270 && idx < reportData.productsList.length - 1) {
                doc.addPage();
                yPos = 20;
            }
        });

        doc.save(`reporte_pedidos_por_producto_${reportType === 'daily' ? (selectedDay || 'todos') : (selectedMonth || 'todos')}.pdf`);
    };

    const loadScriptsAndGeneratePDF = () => {
        if (!window.jspdf) {
            const script1 = document.createElement("script");
            script1.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
            script1.onload = () => {
                const script2 = document.createElement("script");
                script2.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js";
                script2.onload = () => generatePDFAutoTable();
                document.body.appendChild(script2);
            };
            document.body.appendChild(script1);
        } else {
            generatePDFAutoTable();
        }
    };
    
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));

    const bindReportBackButton = (reportWindow) => {
        reportWindow.document.getElementById('volver-pedidos')?.addEventListener('click', () => {
            reportWindow.close();
            if (!reportWindow.closed) {
                reportWindow.location.href = `${window.location.origin}/admin-panel?vista=pedidos`;
            }
        });
    };

    const printCustomerReport = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            window.alert('Permite las ventanas emergentes para imprimir el reporte.');
            return;
        }
        printWindow.document.open();
        printWindow.document.write(customerReportHtml(filteredOrders, periodLabel));
        printWindow.document.close();
        bindReportBackButton(printWindow);
        printWindow.focus();
        printWindow.print();
    };

    const imprimirDesdeHTML = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            alert("Por favor, permite las ventanas emergentes (pop-ups) para imprimir el reporte.");
            return;
        }
        
        let htmlContent = '';
        reportData.productsList.forEach((productName, idx) => {
            const headerColorHex = colorsHeader[idx % colorsHeader.length];
            const rowColorHex = colorsRow[idx % colorsRow.length];
            const productOrders = reportData.groups[productName];
            
            let filas = productOrders.map((order, oIdx) => {
                const dateObj = new Date(order.createdAt);
                const dateOrder = `${dateObj.toLocaleDateString('es-CL')}<br>${dateObj.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;
                const client = `<strong>${escapeHtml(order.customerName)}</strong><br><span style="color:#777">${escapeHtml(order.customerPhone)}</span>`;
                const delivery = `${escapeHtml(order.deliveryDate)}<br><strong style="color:${headerColorHex}">${escapeHtml(order.deliveryTime)}</strong>`;
                let details = `<strong>${escapeHtml(order._reportItemName)} x${order._reportItemQuantity}</strong>`;
                const orderStatus = reportOrderStatus(order.status);
                details += `<div class="order-status" style="color:${orderStatus.color};border-color:${orderStatus.color}">ESTADO: ${escapeHtml(orderStatus.label)}</div>`;
                if (order.comments) {
                    details += `<div style="margin-top:5px;font-size:0.85em;color:#666;font-style:italic">Notas: ${escapeHtml(order.comments)}</div>`;
                }
                const rowBg = oIdx % 2 !== 0 ? rowColorHex : '#ffffff';
                
                return `
                    <tr style="background-color: ${rowBg}; border-bottom: 1px solid #eee;">
                        <td style="padding: 10px; text-align: center; vertical-align: top;">${oIdx + 1}</td>
                        <td style="padding: 10px; vertical-align: top; color: #777; font-size: 0.85em;">${dateOrder}</td>
                        <td style="padding: 10px; vertical-align: top;">${client}</td>
                        <td style="padding: 10px; vertical-align: top;">${delivery}</td>
                        <td style="padding: 10px; vertical-align: top;">${details}</td>
                    </tr>
                `;
            }).join('');
            
            htmlContent += `
                <div style="margin-bottom: 40px; page-break-inside: avoid;">
                    <div style="background-color: ${headerColorHex}; color: white; padding: 12px 15px; border-radius: 6px 6px 0 0; display: flex; justify-content: space-between; align-items: center;">
                        <h3 style="margin: 0; font-size: 16px;">${escapeHtml(productName)}</h3>
                        <span style="font-size: 14px; font-weight: bold;">${productOrders.length} ${productOrders.length === 1 ? 'pedido' : 'pedidos'}</span>
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                        <thead>
                            <tr>
                                <th style="padding: 10px; text-align: center; border-bottom: 2px solid ${headerColorHex}; color: #555;">#</th>
                                <th style="padding: 10px; text-align: left; border-bottom: 2px solid ${headerColorHex}; color: #555;">Pedido</th>
                                <th style="padding: 10px; text-align: left; border-bottom: 2px solid ${headerColorHex}; color: #555;">Cliente</th>
                                <th style="padding: 10px; text-align: left; border-bottom: 2px solid ${headerColorHex}; color: #555;">Entrega</th>
                                <th style="padding: 10px; text-align: left; border-bottom: 2px solid ${headerColorHex}; color: #555;">Detalle Productos</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filas}
                        </tbody>
                    </table>
                </div>
            `;
        });

        const seccionesStr = reportData.productsList.length > 0 ? reportData.productsList.join(' · ') : 'Ninguna';

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>Reporte Tu Punto Dulce</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <style>
                        body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; color: #333; margin: 40px; }
                        .report-back { border: 0; border-radius: 8px; background: #3AAFA9; color: white; font-weight: 600; padding: 12px 16px; margin-bottom: 20px; cursor: pointer; }
                        .order-status { display: inline-block; margin-top: 4px; padding: 2px 5px; border: 1px solid; border-radius: 3px; font-size: 10px; font-weight: bold; }
                        @media print {
                            body { margin: 0; padding: 20px; }
                            .no-print { display: none; }
                            @page { margin: 1cm; size: portrait; }
                            * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                        }
                    </style>
                </head>
                <body>
                    <button type="button" id="volver-pedidos" class="no-print report-back">← Volver a pedidos</button>
                    <div style="border-bottom: 3px solid #3AAFA9; padding-bottom: 15px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: flex-end;">
                        <div>
                            <h1 style="margin: 0; font-size: 28px; color: #111; font-weight: bold;">Tu Punto Dulce</h1>
                            <p style="margin: 5px 0 0 0; color: #666; font-size: 14px;">Reporte Oficial de Pedidos — Por Producto</p>
                        </div>
                        <div style="text-align: right;">
                            <p style="margin: 0; font-size: 12px; color: #999;">FECHA DE EMISIÓN</p>
                            <p style="margin: 2px 0 0 0; font-weight: bold; color: #666; font-size: 14px;">
                                ${new Date().toLocaleDateString('es-CL')} ${new Date().toLocaleTimeString('es-CL')}
                            </p>
                        </div>
                    </div>

                    <div style="background-color: #E8F8F7; border: 1px solid #3AAFA9; border-radius: 8px; padding: 15px; margin-bottom: 30px; display: flex; flex-wrap: wrap; gap: 20px;">
                        <div style="flex: 1 1 120px;">
                            <p style="margin: 0; font-size: 11px; color: #666; text-transform: uppercase;">Período de recepción</p>
                            <p style="margin: 4px 0 0 0; font-weight: 600; font-size: 15px; color: #333;">${periodLabel}</p>
                        </div>
                        <div style="flex: 1 1 120px;">
                            <p style="margin: 0; font-size: 11px; color: #666; text-transform: uppercase;">Pedidos por producto</p>
                            <p style="margin: 4px 0 0 0; font-weight: 600; font-size: 15px; color: #333;">${reportLineCount}</p>
                        </div>
                        <div style="flex: 1 1 200px;">
                            <p style="margin: 0; font-size: 11px; color: #666; text-transform: uppercase;">Ordenado por</p>
                            <p style="margin: 4px 0 0 0; font-weight: 600; font-size: 15px; color: #333;">Fecha y hora de entrega</p>
                        </div>
                        <div style="flex: 1 1 100%;">
                            <p style="margin: 0; font-size: 11px; color: #666; text-transform: uppercase;">Secciones</p>
                            <p style="margin: 4px 0 0 0; font-weight: 600; font-size: 14px; color: #333;">${escapeHtml(seccionesStr)}</p>
                        </div>
                    </div>
                    
                    <p>Pedidos por producto: ${reportLineCount} líneas de ${filteredOrders.length} compras registradas. Incluye cancelados; excluye archivados.</p>
                    ${htmlContent}
                    
                    ${reportData.productsList.length === 0 ? '<div style="padding: 40px; text-align: center; color: #999;">No hay pedidos en este período.</div>' : ''}
                    
                    <script>${PRINT_SCRIPT}</script>
                </body>
            </html>
        `);
        printWindow.document.close();
        bindReportBackButton(printWindow);
    };

    const handlePrintBrowser = () => {
        const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        if (isMobile) {
            imprimirDesdeHTML();
        } else {
            // Comportamiento de escritorio
            if (!showReport) {
                setShowReport(true);
                setTimeout(() => {
                    window.print();
                }, 300);
            } else {
                window.print();
            }
        }
    };



    return (
        <div className="container admin-shell" style={{ padding: '40px 20px', fontFamily: 'var(--font-body)' }}>
            <header className="no-print admin-header">
                <div className="admin-brand"><div className="admin-brand-icon" aria-hidden="true">✦</div><div><span className="admin-brand-name">Tu Punto Dulce</span><h1>Panel de administración</h1></div></div>
                <div className="admin-header-actions">
                    <button onClick={logout} className="btn btn-secondary admin-logout"><LogOut size={18} /> Cerrar sesión</button>
                    {activeTab === 'orders' && <button onClick={() => setShowReport(true)} className="btn btn-primary"><BarChart2 size={18} /> Reportes</button>}
                </div>
            </header>

            <div className="no-print admin-navigation">
                <nav className="admin-tabs" aria-label="Secciones del panel">
                    <button type="button" className={activeTab === 'orders' ? 'active' : ''} onClick={() => { setActiveTab('orders'); setShowReport(false); }} aria-current={activeTab === 'orders' ? 'page' : undefined}>Pedidos</button>
                    <button type="button" className={activeTab === 'products' ? 'active' : ''} onClick={() => setActiveTab('products')} aria-current={activeTab === 'products' ? 'page' : undefined}>Productos</button>
                    <button type="button" className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')} aria-current={activeTab === 'settings' ? 'page' : undefined}>Configuración</button>
                </nav>
                {activeTab === 'orders' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px', paddingBottom: '10px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: 'var(--radius-sm)' }}>
                            <button
                                onClick={() => setReportType('monthly')}
                                style={{
                                    padding: '6px 14px',
                                    border: 'none',
                                    borderRadius: 'var(--radius-sm)',
                                    backgroundColor: reportType === 'monthly' ? 'white' : 'transparent',
                                    color: reportType === 'monthly' ? 'var(--color-primary)' : '#64748b',
                                    fontWeight: reportType === 'monthly' ? 'bold' : '500',
                                    boxShadow: reportType === 'monthly' ? 'var(--shadow-sm)' : 'none',
                                    cursor: 'pointer',
                                    fontSize: '0.85rem'
                                }}
                            >
                                Reporte Mensual
                            </button>
                            <button
                                onClick={() => setReportType('daily')}
                                style={{
                                    padding: '6px 14px',
                                    border: 'none',
                                    borderRadius: 'var(--radius-sm)',
                                    backgroundColor: reportType === 'daily' ? 'white' : 'transparent',
                                    color: reportType === 'daily' ? 'var(--color-primary)' : '#64748b',
                                    fontWeight: reportType === 'daily' ? 'bold' : '500',
                                    boxShadow: reportType === 'daily' ? 'var(--shadow-sm)' : 'none',
                                    cursor: 'pointer',
                                    fontSize: '0.85rem'
                                }}
                            >
                                Reporte Diario
                            </button>
                        </div>

                        {reportType === 'monthly' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.85rem', color: '#666', fontWeight: '500' }}>Seleccionar Mes:</span>
                                <input 
                                    type="month"
                                    value={selectedMonth}
                                    onChange={(e) => setSelectedMonth(e.target.value)}
                                    style={{
                                        padding: '6px 12px',
                                        borderRadius: 'var(--radius-sm)',
                                        border: '1px solid #ddd',
                                        fontSize: '0.85rem',
                                        color: '#333'
                                    }}
                                />
                            </div>
                        ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.85rem', color: '#666', fontWeight: '500' }}>Seleccionar Día:</span>
                                <input 
                                    type="date"
                                    value={selectedDay}
                                    onChange={(e) => setSelectedDay(e.target.value)}
                                    style={{
                                        padding: '6px 12px',
                                        borderRadius: 'var(--radius-sm)',
                                        border: '1px solid #ddd',
                                        fontSize: '0.85rem',
                                        color: '#333'
                                    }}
                                />
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Top Stats Section */}
            {activeTab !== 'settings' && <div className="no-print admin-metrics" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '20px',
                marginBottom: '30px'
            }}>
                <div style={{
                    backgroundColor: 'white',
                    padding: '20px',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-sm)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '15px'
                }}>
                    <div style={{
                        backgroundColor: '#eff6ff',
                        padding: '16px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                    }}>
                        <BarChart2 size={32} color="#3b82f6" />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem', fontWeight: '500', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeTab === 'products' ? 'Visitas Totales' : `Ventas ${formattedPeriod}`}</p>
                        <h2 style={{ margin: 0, fontSize: '1.75rem', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {activeTab === 'products' ? pageViews : `$${stats.totalSales.toLocaleString('es-CL')}`}
                        </h2>
                    </div>
                </div>

                {activeTab === 'orders' && (
                    <>
                        <div style={{
                            backgroundColor: 'white',
                            padding: '20px',
                            borderRadius: 'var(--radius-md)',
                            boxShadow: 'var(--shadow-sm)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '15px'
                        }}>
                            <div style={{
                                backgroundColor: '#f0fdf4',
                                padding: '16px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <Save size={32} color="#22c55e" />
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem', fontWeight: '500', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Pedido Promedio</p>
                                <h2 style={{ margin: 0, fontSize: '1.75rem', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>${stats.avgOrder.toLocaleString('es-CL')}</h2>
                            </div>
                        </div>
                        <div style={{
                            backgroundColor: 'white',
                            padding: '20px',
                            borderRadius: 'var(--radius-md)',
                            boxShadow: 'var(--shadow-sm)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '15px'
                        }}>
                            <div style={{
                                backgroundColor: '#fef2f2',
                                padding: '16px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <MessageCircle size={32} color="#ef4444" />
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem', fontWeight: '500', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Pedidos por producto {formattedPeriod}</p>
                                <h2 style={{ margin: 0, fontSize: '1.75rem', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stats.count}</h2>
                                <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>{filteredOrders.length} compras registradas</p>
                            </div>
                        </div>
                    </>
                )}
            </div>}

            {activeTab !== 'orders' ? (
                <>
                    {activeTab === 'settings' && <><h2 className="admin-section-title">Configuración</h2><PhotoMigration />
                    {/* Configuration Section (WhatsApp & Bank) */}
                    <div className="no-print seccion-configuracion" style={{
                        backgroundColor: 'white',
                        padding: '20px',
                        borderRadius: 'var(--radius-md)',
                        boxShadow: 'var(--shadow-sm)',
                        marginBottom: '30px'
                    }}>
                        {/* WhatsApp Config */}
                        <div style={{ borderRight: '1px solid #eee', paddingRight: '20px' }}>
                            <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-body)' }}>
                                <MessageCircle size={18} color="var(--color-wsp)" />
                                Configuración WhatsApp
                            </h3>
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                backgroundColor: '#f0fdf4',
                                padding: '12px',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid #dcfce7'
                            }}>
                                {isWspEditing ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                                        <input
                                            type="text"
                                            value={localWsp}
                                            onChange={(e) => setLocalWsp(e.target.value)}
                                            placeholder="569..."
                                            style={{
                                                padding: '6px 10px',
                                                borderRadius: '4px',
                                                border: '1px solid #ccc',
                                                flex: 1,
                                                fontSize: '0.9rem'
                                            }}
                                        />
                                        <button onClick={handleSaveWsp} style={{ background: 'none', color: 'var(--color-success)', cursor: 'pointer' }} title="Guardar">
                                            <Save size={20} />
                                        </button>
                                        <button onClick={() => setIsWspEditing(false)} style={{ background: 'none', color: '#666', cursor: 'pointer' }} title="Cancelar">
                                            <XIcon size={20} />
                                        </button>
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', justifyContent: 'space-between' }}>
                                        <span style={{ fontSize: '0.95rem', color: '#166534', fontWeight: '500' }}>
                                            {localWsp}
                                        </span>
                                        <button onClick={() => setIsWspEditing(true)} style={{ background: 'none', color: '#166534', cursor: 'pointer', opacity: 0.7 }} title="Editar Número">
                                            <Edit2 size={16} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Bank Config */}
                        <div>
                            <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-body)' }}>
                                <Lock size={18} color="var(--color-secondary)" />
                                Datos de Transferencia
                            </h3>

                            {isBankEditing ? (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                    <input name="bank" value={localBank.bank} onChange={handleBankChange} placeholder="Banco" style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    <input name="type" value={localBank.type} onChange={handleBankChange} placeholder="Tipo de Cuenta" style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    <input name="number" value={localBank.number} onChange={handleBankChange} placeholder="Número de Cuenta" style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    <input name="rut" value={localBank.rut} onChange={handleBankChange} placeholder="RUT" style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    <input name="name" value={localBank.name} onChange={handleBankChange} placeholder="Nombre Titular" style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    <input name="email" value={localBank.email} onChange={handleBankChange} placeholder="Correo" style={{ padding: '8px', fontSize: '0.9rem' }} />
                                    <div style={{ gridColumn: 'span 2', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                                        <button onClick={() => setIsBankEditing(false)} className="btn btn-secondary" style={{ padding: '6px 15px' }}>Cancelar</button>
                                        <button onClick={handleSaveBank} className="btn btn-primary" style={{ padding: '6px 15px', display: 'flex', gap: '5px' }}><Save size={16} /> Guardar</button>
                                    </div>
                                </div>
                            ) : (
                                <div style={{
                                    backgroundColor: '#f8fafc',
                                    padding: '15px',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid #e2e8f0',
                                    position: 'relative'
                                }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.85rem' }}>
                                        <div><strong>Banco:</strong> {localBank.bank}</div>
                                        <div><strong>Tipo:</strong> {localBank.type}</div>
                                        <div><strong>Número:</strong> {localBank.number || 'No asignado'}</div>
                                        <div><strong>RUT:</strong> {localBank.rut || 'No asignado'}</div>
                                        <div><strong>Nombre:</strong> {localBank.name}</div>
                                        <div><strong>Email:</strong> {localBank.email || 'No asignado'}</div>
                                    </div>
                                    <button
                                        onClick={() => setIsBankEditing(true)}
                                        style={{ position: 'absolute', top: '10px', right: '10px', background: 'none', color: '#64748b', cursor: 'pointer' }}
                                        title="Editar Datos Bancarios"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div></>}

                    {activeTab === 'products' && <><div className="admin-section-heading"><div><p className="admin-kicker">CATÁLOGO</p><h2 className="admin-section-title">Productos</h2><p>Administra precios, stock y disponibilidad.</p></div><button type="button" onClick={handleAdd} className="btn btn-primary"><Plus size={18} /> Nuevo producto</button></div>
                    <div className="admin-product-search"><label htmlFor="buscar-producto">Buscar producto</label><input id="buscar-producto" type="search" placeholder="Buscar producto por nombre" value={productSearch} onChange={e => setProductSearch(e.target.value)} /></div>
                    <div className="admin-products-surface" style={{
                        backgroundColor: 'white',
                        borderRadius: 'var(--radius-md)',
                        boxShadow: 'var(--shadow-sm)',
                        overflow: 'hidden'
                    }}>
                        <table className="tabla-productos" style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead style={{ backgroundColor: '#f9f9f9', borderBottom: '1px solid #eee' }}>
                                <tr>
                                    <th style={{ padding: '15px', textAlign: 'left' }}>Producto</th>
                                    <th style={{ padding: '15px', textAlign: 'left' }}>Precio</th>
                                    <th style={{ padding: '15px', textAlign: 'center' }}>Stock</th>
                                    <th style={{ padding: '15px', textAlign: 'center' }}>Estado</th>
                                    <th style={{ padding: '15px', textAlign: 'right' }}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleProducts.map(product => (
                                    <tr key={product.id} style={{ borderBottom: '1px solid #eee' }}>
                                        <td style={{ padding: '15px', display: 'flex', alignItems: 'center', gap: '15px' }}>
                                            <img
                                                src={product.image}
                                                alt={product.name}
                                                style={{
                                                    width: '50px',
                                                    height: '50px',
                                                    objectFit: 'cover',
                                                    borderRadius: '8px',
                                                    opacity: product.active ? 1 : 0.5
                                                }}
                                            />
                                            <div>
                                                <div style={{ fontWeight: '600' }}>{product.name}</div>
                                                <div style={{ fontSize: '0.85rem', color: '#888' }}>ID: {product.id}</div>
                                            </div>
                                        </td>
                                        <td style={{ padding: '15px' }}>
                                            ${product.price.toLocaleString('es-CL')}
                                        </td>
                                        <td style={{ padding: '15px', textAlign: 'center', fontWeight: 'bold', color: (!product.stock || product.stock > 0) ? 'inherit' : '#e74c3c' }}>
                                            {product.stock !== undefined ? product.stock : '-'}
                                        </td>
                                        <td style={{ padding: '15px', textAlign: 'center' }}>
                                            <button
                                                onClick={() => toggleStatus(product.id)}
                                                style={{
                                                    background: 'none',
                                                    color: product.active ? 'var(--color-wsp)' : '#999',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    margin: '0 auto'
                                                }}
                                                title={product.active ? "Desactivar" : "Activar"}
                                            >
                                                {product.active ? <Eye size={20} /> : <EyeOff size={20} />}
                                            </button>
                                        </td>
                                        <td style={{ padding: '15px', textAlign: 'right' }}>
                                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                                <button
                                                    onClick={() => handleEdit(product)}
                                                    style={{ background: 'none', color: 'var(--color-secondary)' }}
                                                    title="Editar"
                                                >
                                                    <Edit2 size={18} />
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        if (window.confirm('¿Estás seguro de eliminar este producto?')) {
                                                            removeProduct(product.id);
                                                        }
                                                    }}
                                                    style={{ background: 'none', color: '#ff6b6b' }}
                                                    title="Eliminar"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        <div className="productos-cards">
                            {visibleProducts.map(product => (
                                <div key={product.id} className="admin-product-card">
                                    <div className="top-row">
                                        <img src={product.image} alt={product.name} style={{ opacity: product.active ? 1 : 0.5 }} />
                                        <div>
                                            <div style={{ fontWeight: '600' }}>{product.name}</div>
                                            <div style={{ fontSize: '0.85rem', color: '#888' }}>ID: {product.id}</div>
                                        </div>
                                    </div>
                                    
                                    <div className="meta-row">
                                        <div><strong>Precio:</strong> ${product.price.toLocaleString('es-CL')}</div>
                                        <div style={{ color: (!product.stock || product.stock > 0) ? 'inherit' : '#e74c3c' }}>
                                            <strong>Stock:</strong> {product.stock !== undefined ? product.stock : '-'}
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                            <strong>Estado:</strong>
                                            <button
                                                onClick={() => toggleStatus(product.id)}
                                                style={{
                                                    background: 'none', padding: 0,
                                                    color: product.active ? 'var(--color-wsp)' : '#999',
                                                    display: 'flex', alignItems: 'center'
                                                }}
                                                title={product.active ? "Desactivar" : "Activar"}
                                            >
                                                {product.active ? <Eye size={18} /> : <EyeOff size={18} />}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="actions">
                                        <button onClick={() => handleEdit(product)} className="btn btn-secondary" style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: '5px', padding: '8px' }}>
                                            <Edit2 size={16} /> Editar
                                        </button>
                                        <button onClick={() => { if (window.confirm('¿Estás seguro de eliminar este producto?')) removeProduct(product.id); }} className="btn btn-secondary" style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: '5px', padding: '8px', color: '#ff6b6b' }}>
                                            <Trash2 size={16} /> Eliminar
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {visibleProducts.length === 0 && (
                            <div style={{ padding: '40px', textAlign: 'center', color: '#999' }}>
                                {productSearch ? 'No encontramos productos con ese nombre.' : 'No hay productos registrados.'}
                            </div>
                        )}
                    </div></>}
                </>
            ) : (
                <div className="admin-orders-surface" style={{
                    backgroundColor: 'white',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-sm)',
                    overflow: 'hidden',
                    position: 'relative'
                }}>
                    <div className="no-print button-group admin-order-actions" style={{ padding: '15px', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '10px', borderBottom: '1px solid #eee' }}>
                        <button
                            onClick={handleAddOrder}
                            className="btn btn-primary btn-mobile-full"
                            style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                        >
                            <Plus size={18} />
                            Ingresar Pedido Manual
                        </button>
                        <button
                            onClick={() => setShowReport(!showReport)}
                            className="btn btn-secondary btn-mobile-full"
                            style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                        >
                            {showReport ? <EyeOff size={18} /> : <Eye size={18} />}
                            {showReport ? 'Ocultar Reporte' : 'Ver Reporte'}
                        </button>
                        <button
                            onClick={printCustomerReport}
                            className="btn btn-secondary btn-mobile-full"
                            style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                        >
                            <BarChart2 size={18} />
                            Imprimir por cliente
                        </button>
                        <button
                            onClick={handlePrintBrowser}
                            className="btn btn-secondary btn-mobile-full print-btn"
                            style={{ 
                                display: 'flex', gap: '8px', alignItems: 'center'
                            }}
                        >
                            <BarChart2 size={18} />
                            Imprimir
                        </button>
                        <button
                            onClick={loadScriptsAndGeneratePDF}
                            className="btn btn-secondary btn-mobile-full export-btn"
                            style={{ 
                                display: 'flex', gap: '8px', alignItems: 'center'
                            }}
                        >
                            <Download size={18} />
                            Descargar PDF
                        </button>
                    </div>

                    {!showReport && <OrderTools allOrders={allOrders} products={products} sync={orderSync} search={orderSearch} setSearch={setOrderSearch} status={orderStatusFilter} setStatus={setOrderStatusFilter} deliveryDate={deliveryFilter} setDeliveryDate={setDeliveryFilter} showArchived={showArchived} setShowArchived={setShowArchived} newCount={newOrderCount} dismissNew={() => setNewOrderCount(0)} openProducts={() => setActiveTab('products')} />}

                    {showReport ? (
                        <div className="report-area" style={{ padding: '40px', backgroundColor: 'white' }}>
                            <button type="button" className="btn btn-secondary no-print" onClick={() => setShowReport(false)} style={{ marginBottom: '20px' }}>← Volver a pedidos</button>
                            <div style={{ borderBottom: '3px solid #3AAFA9', paddingBottom: '15px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                                <div>
                                    <h1 style={{ margin: 0, fontSize: '28px', color: '#111', fontWeight: 'bold' }}>Tu Punto Dulce</h1>
                                    <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
                                        Reporte Oficial de Pedidos — {reportType === 'daily' ? 'Ventas Diarias Por Producto' : 'Ventas Mensuales Por Producto'}
                                    </p>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <p style={{ margin: 0, fontSize: '12px', color: '#999' }}>FECHA DE EMISIÓN</p>
                                    <p style={{ margin: '2px 0 0 0', fontWeight: 'bold', color: '#666', fontSize: '14px' }}>
                                        {new Date().toLocaleDateString('es-CL')} {new Date().toLocaleTimeString('es-CL')}
                                    </p>
                                </div>
                            </div>

                            <div style={{ backgroundColor: '#E8F8F7', border: '1px solid #3AAFA9', borderRadius: '8px', padding: '15px', marginBottom: '30px', display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
                                <div style={{ flex: '1 1 120px' }}>
                                    <p style={{ margin: 0, fontSize: '11px', color: '#666', textTransform: 'uppercase' }}>Período de recepción</p>
                                    <p style={{ margin: '4px 0 0 0', fontWeight: '600', fontSize: '15px', color: '#333' }}>{periodLabel}</p>
                                </div>
                                <div style={{ flex: '1 1 120px' }}>
                                    <p style={{ margin: 0, fontSize: '11px', color: '#666', textTransform: 'uppercase' }}>Pedidos por producto</p>
                                    <p style={{ margin: '4px 0 0 0', fontWeight: '600', fontSize: '15px', color: '#333' }}>{reportLineCount}</p>
                                </div>
                                <div style={{ flex: '1 1 200px' }}>
                                    <p style={{ margin: 0, fontSize: '11px', color: '#666', textTransform: 'uppercase' }}>Ordenado por</p>
                                    <p style={{ margin: '4px 0 0 0', fontWeight: '600', fontSize: '15px', color: '#333' }}>Fecha y hora de entrega</p>
                                </div>
                                <div style={{ flex: '1 1 100%' }}>
                                    <p style={{ margin: 0, fontSize: '11px', color: '#666', textTransform: 'uppercase' }}>Secciones</p>
                                    <p style={{ margin: '4px 0 0 0', fontWeight: '600', fontSize: '14px', color: '#333' }}>
                                        {reportData.productsList.length > 0 ? reportData.productsList.join(' · ') : 'Ninguna'}
                                    </p>
                                </div>
                            </div>

                            <p style={{ color: '#555', fontSize: '0.9rem' }}>Pedidos por producto: {reportLineCount} líneas de {filteredOrders.length} compras registradas. Incluye cancelados; excluye archivados.</p>
                            {reportData.productsList.map((productName, idx) => {
                                const headerColor = colorsHeader[idx % colorsHeader.length];
                                const rowColor = colorsRow[idx % colorsRow.length];
                                const productOrders = reportData.groups[productName];

                                return (
                                    <div key={productName} style={{ marginBottom: '40px', pageBreakInside: 'avoid' }}>
                                        <div style={{ backgroundColor: headerColor, color: 'white', padding: '12px 15px', borderRadius: '6px 6px 0 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <h3 style={{ margin: 0, fontSize: '16px' }}>{productName}</h3>
                                            <span style={{ fontSize: '14px', fontWeight: 'bold' }}>{productOrders.length} {productOrders.length === 1 ? 'pedido' : 'pedidos'}</span>
                                        </div>
                                        <div className="tabla-wrapper">
                                            <table className="tabla-reporte" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                                <thead>
                                                    <tr>
                                                        <th style={{ padding: '10px', textAlign: 'center', borderBottom: `2px solid ${headerColor}`, color: '#555', backgroundColor: 'transparent' }}>#</th>
                                                        <th style={{ padding: '10px', textAlign: 'left', borderBottom: `2px solid ${headerColor}`, color: '#555', backgroundColor: 'transparent' }}>Pedido</th>
                                                        <th style={{ padding: '10px', textAlign: 'left', borderBottom: `2px solid ${headerColor}`, color: '#555', backgroundColor: 'transparent' }}>Cliente</th>
                                                        <th style={{ padding: '10px', textAlign: 'left', borderBottom: `2px solid ${headerColor}`, color: '#555', backgroundColor: 'transparent' }}>Entrega</th>
                                                        <th style={{ padding: '10px', textAlign: 'left', borderBottom: `2px solid ${headerColor}`, color: '#555', backgroundColor: 'transparent' }}>Detalle Productos</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {productOrders.map((order, oIdx) => (
                                                        <tr key={order.id} style={{ backgroundColor: oIdx % 2 !== 0 ? rowColor : 'white', borderBottom: '1px solid #eee' }}>
                                                            <td style={{ padding: '12px', textAlign: 'center', verticalAlign: 'top', border: 'none' }}>{oIdx + 1}</td>
                                                            <td style={{ padding: '12px', verticalAlign: 'top', color: '#777', fontSize: '0.85em', border: 'none' }}>
                                                                {new Date(order.createdAt).toLocaleDateString('es-CL')}<br/>
                                                                {new Date(order.createdAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}
                                                            </td>
                                                            <td style={{ padding: '12px', verticalAlign: 'top', border: 'none' }}>
                                                                <strong style={{ color: '#333' }}>{order.customerName}</strong><br/>
                                                                <span style={{ fontSize: '0.85em', color: '#777' }}>{order.customerPhone}</span>
                                                            </td>
                                                            <td style={{ padding: '12px', verticalAlign: 'top', border: 'none' }}>
                                                                {order.deliveryDate}<br/>
                                                                <strong style={{ color: headerColor }}>{order.deliveryTime}</strong>
                                                            </td>
                                                            <td style={{ padding: '12px', verticalAlign: 'top', border: 'none' }}>
                                                                <strong>{order._reportItemName} x{order._reportItemQuantity}</strong>
                                                                <div className="report-order-status" style={{ color: reportOrderStatus(order.status).color, borderColor: reportOrderStatus(order.status).color }}>ESTADO: {reportOrderStatus(order.status).label}</div>
                                                                {order.comments && (
                                                                    <div style={{ marginTop: '5px', fontSize: '0.85em', color: '#666', fontStyle: 'italic' }}>
                                                                        Notas: {order.comments}
                                                                    </div>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        <div className="cards-reporte">
                                            {productOrders.map((order, oIdx) => (
                                                <div key={order.id} className="card-pedido">
                                                    <div className="card-pedido-header" style={{ backgroundColor: headerColor }}>
                                                        <span>#{oIdx + 1}</span>
                                                        <span>📅 {new Date(order.createdAt).toLocaleDateString('es-CL')} 🕒 {new Date(order.createdAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}</span>
                                                    </div>
                                                    <div className="card-pedido-body">
                                                        <div><span className="label">Cliente:</span> <strong>{order.customerName}</strong></div>
                                                        <div><span className="label">Teléfono:</span> {order.customerPhone}</div>
                                                        <div><span className="label">Entrega:</span> {order.deliveryDate} a las <strong style={{ color: headerColor }}>{order.deliveryTime}</strong></div>
                                                        <div><span className="label">Producto:</span> <strong>{order._reportItemName} x{order._reportItemQuantity}</strong></div>
                                                        <div className="report-order-status" style={{ color: reportOrderStatus(order.status).color, borderColor: reportOrderStatus(order.status).color }}>ESTADO: {reportOrderStatus(order.status).label}</div>
                                                        {order.comments && (
                                                            <div><span className="label">Notas:</span> <span style={{ fontStyle: 'italic' }}>{order.comments}</span></div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                            
                            {reportData.productsList.length === 0 && (
                                <div style={{ padding: '40px', textAlign: 'center', color: '#999' }}>
                                    No hay pedidos en este período.
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                            <table className="orders-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead style={{ backgroundColor: '#f9f9f9', borderBottom: '1px solid #eee' }}>
                                    <tr>
                                        <th style={{ padding: '15px', textAlign: 'left' }}>Fecha</th>
                                        <th style={{ padding: '15px', textAlign: 'left' }}>Cliente</th>
                                        <th style={{ padding: '15px', textAlign: 'left' }}>Entrega</th>
                                        <th style={{ padding: '15px', textAlign: 'left' }}>Detalle Productos</th>
                                        <th style={{ padding: '15px', textAlign: 'right' }}>Total</th>
                                        <th className="no-print" style={{ padding: '15px', textAlign: 'right' }}>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibleOrders.map(order => (
                                        <tr key={order.id} style={{ borderBottom: '1px solid #eee' }}>
                                            <td style={{ padding: '15px', verticalAlign: 'top', fontSize: '0.9rem' }}>
                                                {new Date(order.createdAt).toLocaleDateString('es-CL')}<br/>
                                                <span style={{ fontSize: '0.85em', color: '#666' }}>{new Date(order.createdAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}</span>
                                            </td>
                                            <td style={{ padding: '15px', verticalAlign: 'top' }}>
                                                <div style={{ fontWeight: '600' }}>{order.customerName}</div>
                                                <div style={{ fontSize: '0.85rem', color: '#666' }}>{order.customerPhone}</div>
                                                <OrderStatusSelect order={order} onChange={handleOrderStatus} busy={busyOrderId === order.id} />
                                            </td>
                                            <td style={{ padding: '15px', verticalAlign: 'top' }}>
                                                <div>{order.deliveryDate}</div>
                                                <div style={{ fontSize: '0.85rem', color: '#666' }}>{order.deliveryTime}</div>
                                            </td>
                                            <td style={{ padding: '15px', verticalAlign: 'top' }}>
                                                <ul style={{ margin: 0, paddingLeft: '15px', fontSize: '0.85rem' }}>
                                                    {order.items.map((item, idx) => (
                                                        <li key={idx}>
                                                            {item.name} x{item.quantity}
                                                        </li>
                                                    ))}
                                                </ul>
                                                {order.comments && (
                                                    <div style={{ marginTop: '5px', fontSize: '0.8rem', color: '#666', fontStyle: 'italic' }}>
                                                        "{order.comments}"
                                                    </div>
                                                )}
                                            </td>
                                            <td style={{ padding: '15px', textAlign: 'right', fontWeight: 'bold' }}>
                                                ${order.total.toLocaleString('es-CL')}
                                                {orderPriceWarnings(order, products).map(warning => <div key={warning} role="note" style={{ color: '#a13c2b', fontSize: '0.8rem', fontWeight: 600 }}>⚠ {warning}</div>)}
                                            </td>
                                            <td className="no-print" style={{ padding: '15px', textAlign: 'right' }}>
                                                <button
                                                    onClick={() => handleArchiveOrder(order)}
                                                    disabled={busyOrderId === order.id}
                                                    style={{ background: 'none', color: '#475569' }}
                                                    title={order.archived ? 'Restaurar pedido' : 'Archivar pedido'}
                                                    aria-label={order.archived ? 'Restaurar pedido' : 'Archivar pedido'}
                                                >
                                                    {order.archived ? <RotateCcw size={18} /> : <Archive size={18} />} {order.archived ? 'Restaurar' : 'Archivar'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                    <div className="orders-mobile print-only-hide">
                        {visibleOrders.map(order => (
                            <div key={order.id} className="mobile-order-card">
                                <div className="moc-header">
                                    <span className="moc-date">{new Date(order.createdAt).toLocaleDateString('es-CL')} {new Date(order.createdAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}</span>
                                    <button
                                        onClick={() => handleArchiveOrder(order)}
                                        disabled={busyOrderId === order.id}
                                        className="moc-delete"
                                        title={order.archived ? 'Restaurar pedido' : 'Archivar pedido'}
                                        aria-label={order.archived ? 'Restaurar pedido' : 'Archivar pedido'}
                                    >
                                        {order.archived ? <RotateCcw size={16} /> : <Archive size={16} />} {order.archived ? 'Restaurar' : 'Archivar'}
                                    </button>
                                </div>
                                <div className="moc-customer">
                                    <strong>{order.customerName}</strong>
                                    <span>{order.customerPhone}</span>
                                    <OrderStatusSelect order={order} onChange={handleOrderStatus} busy={busyOrderId === order.id} />
                                </div>
                                <div className="moc-delivery">
                                    <span>Entrega: {order.deliveryDate}</span>
                                    <span className="moc-time">{order.deliveryTime}</span>
                                </div>
                                <div className="moc-products">
                                    <ul>
                                        {order.items.map((item, idx) => (
                                            <li key={idx}>
                                                {item.name} x{item.quantity}
                                            </li>
                                        ))}
                                    </ul>
                                    {order.comments && (
                                        <div className="moc-comments">"{order.comments}"</div>
                                    )}
                                </div>
                                <div className="moc-total">
                                    Total: ${order.total.toLocaleString('es-CL')}
                                    {orderPriceWarnings(order, products).map(warning => <div key={warning} role="note" style={{ color: '#a13c2b', fontSize: '0.8rem', fontWeight: 600 }}>⚠ {warning}</div>)}
                                </div>
                            </div>
                        ))}
                    </div>
                    </>
                    )}

                    {visibleOrders.length === 0 && !showReport && (
                        <div style={{ padding: '40px', textAlign: 'center', color: '#999' }}>
                            No hay pedidos que coincidan con los filtros.
                        </div>
                    )}
                </div>
            )}

            {isFormOpen && (
                <ProductForm
                    product={editingProduct}
                    onSave={handleSave}
                    onCancel={() => setIsFormOpen(false)}
                />
            )}

            {isOrderFormOpen && (
                <OrderForm
                    products={products}
                    onSave={handleSaveOrder}
                    onCancel={() => setIsOrderFormOpen(false)}
                />
            )}

            <style>{`
                /* CONFIGURATION SECTION CSS */
                .seccion-configuracion {
                    display: flex;
                    flex-direction: row;
                    gap: 12px;
                    width: 100%;
                    box-sizing: border-box;
                    overflow: hidden;
                }
                .seccion-configuracion > * {
                    flex: 1 1 0;
                    min-width: 0;
                    box-sizing: border-box;
                    overflow: hidden;
                    word-break: break-word;
                }

                /* PRINT BUTTON iOS FIX */
                .btn-imprimir-fix {
                    touch-action: manipulation;
                    -webkit-tap-highlight-color: transparent;
                    cursor: pointer;
                }

                /* PRODUCT CARDS CSS */
                .admin-product-card {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    padding: 14px;
                    border-bottom: 1px solid #e5e5e5;
                }
                .admin-product-card .top-row {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }
                .admin-product-card .top-row img {
                    width: 48px;
                    height: 48px;
                    border-radius: 8px;
                    object-fit: cover;
                    flex-shrink: 0;
                }
                .admin-product-card .meta-row {
                    display: flex;
                    gap: 16px;
                    font-size: 14px;
                    flex-wrap: wrap;
                    align-items: center;
                }
                .admin-product-card .actions {
                    display: flex;
                    gap: 12px;
                    margin-top: 4px;
                }

                @media (max-width: 767px) {
                    /* ocultar tabla */
                    .tabla-productos { display: none !important; }
                    /* mostrar cards */
                    .productos-cards { display: block; }
                }
                @media (min-width: 768px) {
                    .tabla-productos { display: table; }
                    .productos-cards { display: none; }
                }

                /* MOBILE STYLES */
                .orders-mobile { display: none; }

                @media (max-width: 767px) {
                    /* Container override */
                    .container { width: 100% !important; padding: 16px 14px !important; box-sizing: border-box !important; }
                    
                    /* Buttons inside Admin Dashboard */
                    .btn-mobile-full { width: 100% !important; min-height: 44px !important; justify-content: center !important; }
                    .button-group { flex-direction: column !important; }

                    /* Metric cards into 100% or 2 columns */
                    div[style*="grid-template-columns: repeat(auto-fit, minmax(240px, 1fr))"] {
                        grid-template-columns: 1fr 1fr !important;
                        gap: 12px !important;
                    }
                    /* Overriding specifically the stat cards */
                    div[style*="minmax(240px, 1fr)"] > div {
                        padding: 12px !important;
                        flex-direction: column !important;
                        align-items: flex-start !important;
                        gap: 8px !important;
                        box-sizing: border-box;
                    }
                    div[style*="minmax(240px, 1fr)"] > div > div:first-child {
                        padding: 10px !important;
                    }
                    div[style*="minmax(240px, 1fr)"] > div h2 {
                        font-size: 1.25rem !important;
                    }
                    div[style*="minmax(240px, 1fr)"] > div p {
                        font-size: 0.8rem !important;
                    }

                    /* Orders Table to Cards */
                    .orders-table { display: none !important; }
                    .orders-mobile { 
                        display: flex !important; 
                        flex-direction: column;
                        gap: 16px;
                        padding: 16px 0;
                    }
                    .print-only-hide { display: block; }

                    .mobile-order-card {
                        background: white;
                        border: 1px solid #e2e8f0;
                        border-radius: 8px;
                        padding: 16px;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                        box-sizing: border-box;
                    }
                    .moc-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                    }
                    .moc-date {
                        font-size: 0.8rem;
                        color: #64748b;
                        background: #f1f5f9;
                        padding: 4px 8px;
                        border-radius: 4px;
                        font-weight: 500;
                    }
                    .moc-delete {
                        background: none;
                        color: #ef4444;
                        padding: 6px;
                        cursor: pointer;
                        border: none;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        border-radius: 4px;
                    }
                    .moc-customer {
                        display: flex;
                        flex-direction: column;
                        font-size: 1.05rem;
                        color: #0f172a;
                    }
                    .moc-customer span {
                        font-size: 0.85rem;
                        color: #64748b;
                        font-weight: normal;
                        margin-top: 2px;
                    }
                    .moc-delivery {
                        background: #f0fdf4;
                        padding: 10px;
                        border-radius: 6px;
                        font-size: 0.85rem;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        border: 1px solid #dcfce7;
                        color: #166534;
                    }
                    .moc-time {
                        font-weight: 700;
                        font-size: 0.9rem;
                    }
                    .moc-products {
                        font-size: 0.9rem;
                        border-top: 1px dashed #e2e8f0;
                        padding-top: 10px;
                        color: #334155;
                    }
                    .moc-products ul {
                        margin: 0;
                        padding-left: 20px;
                    }
                    .moc-products li {
                        margin-bottom: 4px;
                    }
                    .moc-comments {
                        font-size: 0.85rem;
                        color: #64748b;
                        font-style: italic;
                        margin-top: 8px;
                        padding: 8px;
                        background: #f8fafc;
                        border-radius: 4px;
                    }
                    .moc-total {
                        font-weight: 700;
                        font-size: 1.15rem;
                        color: #0f172a;
                        text-align: right;
                        border-top: 1px solid #e2e8f0;
                        padding-top: 10px;
                    }
                }

                /* ESTILOS REPORTE RESPONSIVE */
                .report-order-status { display: inline-block; margin-top: 4px; padding: 2px 5px; border: 1px solid; border-radius: 3px; font-size: 10px; font-weight: bold; }
                .tabla-wrapper {
                    overflow-x: auto;
                    -webkit-overflow-scrolling: touch;
                }
                
                .card-pedido {
                    border-radius: 10px;
                    border: 1px solid #E5E7EB;
                    overflow: hidden;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.08);
                }
                .card-pedido-header {
                    padding: 8px 12px;
                    color: white;
                    font-weight: bold;
                    font-size: 13px;
                    display: flex;
                    justify-content: space-between;
                }
                .card-pedido-body {
                    padding: 10px 12px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    font-size: 13px;
                    background-color: white;
                    color: #1A1A2E;
                }
                .card-pedido-body span.label {
                    color: #6B7280;
                    font-size: 11px;
                }

                @media (max-width: 640px) and (orientation: portrait) {
                    .tabla-reporte { display: none; }
                    .cards-reporte { display: flex; flex-direction: column; gap: 12px; }
                }

                @media (min-width: 641px), (orientation: landscape) {
                    .tabla-reporte { display: table; }
                    .cards-reporte { display: none; }
                }

                /* MOBILE LANDSCAPE STYLES */
                @media (max-height: 500px) and (orientation: landscape) {
                    .container { padding: 12px 16px !important; box-sizing: border-box !important; }
                    .mobile-order-card { padding: 12px !important; }
                    /* Overriding specifically the stat cards */
                    div[style*="minmax(240px, 1fr)"] > div {
                        flex-direction: row !important;
                        align-items: center !important;
                        padding: 12px !important;
                    }
                }

                @media print {
                    @page { margin: 1cm; size: portrait; }
                    body { background: white !important; color: black !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .no-print { display: none !important; }
                    .print-only { display: block !important; }
                    .container { padding: 0 !important; width: 100% !important; max-width: none !important; margin: 0 !important; box-shadow: none !important; }
                    
                    /* Si estamos mostrando el reporte por producto, respetamos sus colores */
                    .report-area h1, .report-area p, .report-area strong { color: inherit !important; }
                    .report-area table { border: none !important; width: 100% !important; border-collapse: collapse !important; font-size: 10pt !important; }
                    .report-area th, .report-area td { border: none !important; color: inherit !important; padding: 6px !important; text-align: left !important; }
                    .report-area td { border-bottom: 1px solid #eee !important; }
                    .report-area tr { page-break-inside: avoid !important; }
                    
                    /* Ocultar tabla de pedidos antigua al imprimir si estuviera visible */
                    .orders-table, .orders-mobile { display: none !important; }

                    /* Asegurar que las tarjetas móviles no se impriman, solo la tabla */
                    .cards-reporte { display: none !important; }
                    .tabla-reporte { display: table !important; }

                    /* Hide interactive actions during print */
                    .no-print, button { display: none !important; }
                    
                    tr { page-break-inside: avoid !important; }
                }
            `}</style>
        </div>
    );
};

export default AdminDashboard;
