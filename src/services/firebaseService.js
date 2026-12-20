import {
    collection,
    onSnapshot,
    doc,
    updateDoc,
    addDoc,
    deleteDoc,
    getDoc,
    setDoc,
    query,
    orderBy,
    increment,
    runTransaction,
    serverTimestamp
} from "firebase/firestore";
import { db, firebaseConfig } from "../firebase/config";
import { readProductImages, additionalProductImages } from '../utils/productImages';
import { planStockUpdates, StockError } from './checkoutStock';

const PRODUCTS_COLLECTION = "productos";
const ORDERS_COLLECTION = "pedidos";

// Una primera consulta pequeña permite mostrar el catálogo antes de recibir
// las imágenes completas en la suscripción en tiempo real.
const decodeFirestoreValue = value => {
    if ('stringValue' in value) return value.stringValue;
    if ('integerValue' in value) return Number(value.integerValue);
    if ('doubleValue' in value) return value.doubleValue;
    if ('booleanValue' in value) return value.booleanValue;
    if ('nullValue' in value) return null;
    if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeFirestoreValue);
    if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, field]) => [key, decodeFirestoreValue(field)]));
    return undefined;
};

export const getProductSummaries = async (signal) => {
    const fields = ['nombre', 'descripcion', 'precio', 'stock', 'activo', 'hasPacks', 'packs'];
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ structuredQuery: {
            from: [{ collectionId: PRODUCTS_COLLECTION }],
            select: { fields: fields.map(fieldPath => ({ fieldPath })) },
            orderBy: [{ field: { fieldPath: 'nombre' }, direction: 'ASCENDING' }]
        } })
    });
    if (!response.ok) throw new Error(`No se pudo cargar el catálogo (${response.status})`);
    const results = await response.json();
    return results.filter(row => row.document).map(({ document }) => {
        const data = Object.fromEntries(Object.entries(document.fields || {}).map(([key, value]) => [key, decodeFirestoreValue(value)]));
        const product = mapFromFirestore({ id: document.name.split('/').pop(), data: () => data });
        return { ...product, imageLoading: true, partialData: true };
    });
};

// Respaldo para obtener solo las fotos de un producto visible si la conexión
// en tiempo real tarda demasiado. No actualiza precios ni stock.
export const getProductPhotos = async (id, signal) => {
    const base = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${PRODUCTS_COLLECTION}/${encodeURIComponent(id)}`;
    const params = new URLSearchParams({ key: firebaseConfig.apiKey });
    params.append('mask.fieldPaths', 'imagen');
    params.append('mask.fieldPaths', 'imagenesAdicionales');
    const response = await fetch(`${base}?${params}`, { signal });
    if (!response.ok) throw new Error(`No se pudieron cargar las fotos (${response.status})`);
    const document = await response.json();
    const fields = document.fields || {};
    const primary = fields.imagen ? decodeFirestoreValue(fields.imagen) : '';
    const additional = fields.imagenesAdicionales ? decodeFirestoreValue(fields.imagenesAdicionales) : [];
    return { image: primary || '', images: readProductImages(primary, additional) };
};

/**
 * Mapeo de campos Firestore (Español) -> App (Inglés)
 */
const mapFromFirestore = (doc) => {
    const data = doc.data();
    return {
        id: doc.id,
        name: data.nombre || '',
        description: data.descripcion || '',
        price: Number(data.precio) || 0,
        image: data.imagen || '',
        images: readProductImages(data.imagen, data.imagenesAdicionales),
        stock: Number(data.stock) || 0,
        active: data.activo ?? true,
        hasPacks: Boolean(data.hasPacks),
        packs: Array.isArray(data.packs)
            ? data.packs.map(p => ({
                id: p.id,
                name: p.name || '',
                price: Number(p.price) || 0,
                stock: Number(p.stock) || 0
            }))
            : []
    };
};

/**
 * Mapeo de campos App (Inglés) -> Firestore (Español)
 */
const mapToFirestore = (data) => {
    return {
        nombre: data.name || '',
        descripcion: data.description || '',
        precio: Number(data.price) || 0,
        imagen: data.image || '',
        imagenesAdicionales: additionalProductImages(data.images),
        stock: Number(data.stock) || 0,
        activo: data.active ?? true,
        hasPacks: Boolean(data.hasPacks),
        packs: Array.isArray(data.packs)
            ? data.packs.map(p => ({
                id: p.id,
                name: p.name || '',
                price: Number(p.price) || 0,
                stock: Number(p.stock) || 0
            }))
            : []
    };
};

/**
 * Escucha cambios en los productos en tiempo real
 */
export const subscribeToProducts = (callback, onError) => {
    // Ordenamos por el nombre real en Firestore
    const q = query(collection(db, PRODUCTS_COLLECTION), orderBy("nombre", "asc"));
    return onSnapshot(q, (snapshot) => {
        const products = snapshot.docs.map(doc => mapFromFirestore(doc));
        callback(products);
    }, (error) => {
        console.error("Error subscribing to products:", error);
        if (onError) onError(error);
    });
};

/**
 * Descuenta el stock de varios productos de forma atómica (Checkout).
 * Usa increment(-cantidad) para evitar condiciones de carrera (sobreventa)
 * entre pedidos simultáneos.
 * Si el item trae packId, descuenta el stock de ese pack específico
 * (dentro del array `packs`) usando una transacción, ya que Firestore
 * no soporta increment() sobre un elemento de un array.
 */
export const discountStockFirebase = async (items) => {
    try {
        const packItems = items.filter((item) => item.packId);
        const plainItems = items.filter((item) => !item.packId);

        const plainUpdates = plainItems.map((item) => {
            const productRef = doc(db, PRODUCTS_COLLECTION, item.id);
            const qty = Math.max(0, Number(item.quantity) || 0);
            return updateDoc(productRef, {
                stock: increment(-qty)
            });
        });

        const packUpdates = packItems.map((item) => {
            const productRef = doc(db, PRODUCTS_COLLECTION, item.id);
            const qty = Math.max(0, Number(item.quantity) || 0);
            return runTransaction(db, async (transaction) => {
                const snap = await transaction.get(productRef);
                if (!snap.exists()) return;
                const packs = Array.isArray(snap.data().packs) ? snap.data().packs : [];
                const updatedPacks = packs.map((p) =>
                    String(p.id) === String(item.packId)
                        ? { ...p, stock: Math.max(0, (Number(p.stock) || 0) - qty) }
                        : p
                );
                transaction.update(productRef, { packs: updatedPacks });
            });
        });

        await Promise.all([...plainUpdates, ...packUpdates]);
    } catch (error) {
        console.error("Error updating stock in Firebase:", error);
        throw error;
    }
};

/**
 * Actualiza un producto individual (Admin)
 */
export const updateProductFirebase = async (id, data) => {
    try {
        const productRef = doc(db, PRODUCTS_COLLECTION, id);
        const firestoreData = mapToFirestore(data);
        await updateDoc(productRef, firestoreData);
    } catch (error) {
        console.error("Error updating product in Firebase:", error);
        throw error;
    }
};

/**
 * Agrega un nuevo producto (Admin)
 */
export const addProductFirebase = async (data) => {
    try {
        const firestoreData = mapToFirestore(data);
        const docRef = await addDoc(collection(db, PRODUCTS_COLLECTION), firestoreData);
        return docRef.id;
    } catch (error) {
        console.error("Error adding product to Firebase:", error);
        throw error;
    }
};

/**
 * Elimina un producto (Admin)
 */
export const deleteProductFirebase = async (id) => {
    try {
        await deleteDoc(doc(db, PRODUCTS_COLLECTION, id));
    } catch (error) {
        console.error("Error deleting product in Firebase:", error);
        throw error;
    }
};

const CONFIG_COLLECTION = "config";
const SETTINGS_DOC = "settings";

/**
 * Obtiene la configuración global (WhatsApp, Banco)
 */
export const getSettingsFirebase = async () => {
    try {
        const docRef = doc(db, CONFIG_COLLECTION, SETTINGS_DOC);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return docSnap.data();
        }
        return null;
    } catch (error) {
        console.error("Error getting settings from Firebase:", error);
        return null;
    }
};

/**
 * Suscripción a la configuración global
 */
export const subscribeToSettings = (callback, onError) => {
    return onSnapshot(doc(db, CONFIG_COLLECTION, SETTINGS_DOC), (docSnap) => {
        if (docSnap.exists()) {
            callback(docSnap.data());
        } else {
            callback(null);
        }
    }, (error) => {
        console.error("Error subscribing to settings:", error);
        if (onError) onError(error);
    });
};

/**
 * Guarda la configuración global
 */
export const saveSettingsFirebase = async (data) => {
    try {
        const docRef = doc(db, CONFIG_COLLECTION, SETTINGS_DOC);
        await setDoc(docRef, data, { merge: true });
    } catch (error) {
        console.error("Error updating settings in Firebase:", error);
        throw error;
    }
};

/**
 * ==========================================
 * ESTADÍSTICAS Y VISITAS
 * ==========================================
 */

const STATS_COLLECTION = "stats";
const VISITS_DOC = "visits_counter";

/**
 * Incrementa el contador de visitas en 1
 */
export const incrementPageViewsFirebase = async () => {
    try {
        const docRef = doc(db, STATS_COLLECTION, VISITS_DOC);
        await setDoc(docRef, { totalViews: increment(1) }, { merge: true });
    } catch (error) {
        console.error("Error incrementing page views in Firebase:", error);
    }
};

/**
 * Suscripción al contador de visitas en tiempo real para el Admin Dashboard
 */
export const subscribeToPageViews = (callback) => {
    return onSnapshot(doc(db, STATS_COLLECTION, VISITS_DOC), (docSnap) => {
        if (docSnap.exists()) {
            callback(docSnap.data().totalViews || 0);
        } else {
            callback(0);
        }
    });
};

/**
 * ==========================================
 * GESTIÓN DE PEDIDOS (ORDENES)
 * ==========================================
 */

/**
 * Guarda un nuevo pedido en Firestore
 */
export const createOrderId = () => doc(collection(db, ORDERS_COLLECTION)).id;

export const submitOrderWithStockFirebase = async (orderData, orderId) => {
    if (!orderId || !Array.isArray(orderData.items) || !orderData.items.length) throw new StockError('Tu carrito está vacío.');
    const ids = [...new Set(orderData.items.map(item => String(item.productId || '')))];
    if (ids.some(id => !id)) throw new StockError('Revisa tu carrito.');
    const orderRef = doc(db, ORDERS_COLLECTION, orderId);
    return runTransaction(db, async transaction => {
        const refs = ids.map(id => doc(db, PRODUCTS_COLLECTION, id));
        const snapshots = await Promise.all(refs.map(ref => transaction.get(ref)));
        const products = new Map(snapshots.map((snapshot, index) => [ids[index], snapshot.exists() ? snapshot.data() : null]));
        const updates = planStockUpdates(orderData.items, products);
        for (let i = 0; i < refs.length; i++) transaction.update(refs[i], updates.get(ids[i]));
        transaction.set(orderRef, {
            clienteNombre: orderData.customerName || '',
            clienteTelefono: orderData.customerPhone || '',
            fechaEntrega: orderData.deliveryDate || '',
            horaEntrega: orderData.deliveryTime || '',
            comentarios: orderData.comments || '',
            items: orderData.items,
            total: Number(orderData.total) || 0,
            creadoEn: serverTimestamp(),
            estado: 'pendiente'
        });
        return orderId;
    });
};

export const saveOrderFirebase = async (orderData, orderId) => {
    try {
        const docData = {
            clienteNombre: orderData.customerName || '',
            clienteTelefono: orderData.customerPhone || '',
            fechaEntrega: orderData.deliveryDate || '',
            horaEntrega: orderData.deliveryTime || '',
            comentarios: orderData.comments || '',
            items: orderData.items || [],
            total: Number(orderData.total) || 0,
            creadoEn: serverTimestamp(),
            estado: 'pendiente'
        };
        const docRef = orderId ? doc(db, ORDERS_COLLECTION, orderId) : doc(collection(db, ORDERS_COLLECTION));
        await setDoc(docRef, docData);
        return docRef.id;
    } catch (error) {
        console.error("Error saving order in Firebase:", error);
        throw error;
    }
};

/**
 * Suscripción a los pedidos en tiempo real
 */
export const subscribeToOrders = (callback, onStatus = () => {}) => {
    const q = query(collection(db, ORDERS_COLLECTION), orderBy("creadoEn", "desc"));
    return onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
        onStatus({ fromCache: snapshot.metadata.fromCache, error: null });
        const orders = snapshot.docs.map(doc => {
            const data = doc.data();
            // Handle timestamp safely
            let createdAt = new Date();
            if (data.creadoEn && typeof data.creadoEn.toDate === 'function') {
                createdAt = data.creadoEn.toDate();
            }

            return {
                id: doc.id,
                customerName: data.clienteNombre,
                customerPhone: data.clienteTelefono,
                deliveryDate: data.fechaEntrega,
                deliveryTime: data.horaEntrega,
                comments: data.comentarios,
                items: data.items,
                total: data.total,
                createdAt: createdAt,
                status: data.estado,
                archived: data.archivado === true
            };
        });
        callback(orders, snapshot.metadata);
    }, (error) => {
        console.error("Error subscribing to orders:", error);
        onStatus({ fromCache: true, error });
    });
};

export const updateOrderStatusFirebase = (id, status) => updateDoc(doc(db, ORDERS_COLLECTION, id), { estado: status });
export const setOrderArchivedFirebase = (id, archived) => updateDoc(doc(db, ORDERS_COLLECTION, id), { archivado: archived });

/**
 * Elimina un pedido (Admin)
 */
export const deleteOrderFirebase = async (id) => {
    try {
        await deleteDoc(doc(db, ORDERS_COLLECTION, id));
    } catch (error) {
        console.error("Error deleting order in Firebase:", error);
        throw error;
    }
};
