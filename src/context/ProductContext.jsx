import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
    subscribeToProducts,
    getProductSummaries,
    getProductPhotos,
    addProductFirebase,
    updateProductFirebase,
    deleteProductFirebase,
    discountStockFirebase
} from '../services/firebaseService';
import { ProductContext } from './ProductContextCore';

/**
 * Product Provider Component
 */
export const ProductProvider = ({ children }) => {
    const { pathname } = useLocation();
    const isAdmin = pathname === '/admin' || pathname.startsWith('/admin-panel');
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [syncError, setSyncError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const retryProducts = useCallback(() => {
        setLoadError(false);
        setSyncError(false);
        setLoading(true);
        setAttempt(value => value + 1);
    }, []);

    useEffect(() => {
        // El resumen se carga en paralelo: nunca reemplaza datos en tiempo real.
        const controller = new AbortController();
        let receivedSnapshot = false;
        let receivedSummary = false;
        let connectionDelayed = false;
        let mounted = true;
        if (!isAdmin) getProductSummaries(controller.signal).then(data => {
            if (mounted && !receivedSnapshot) {
                receivedSummary = true;
                setProducts(data);
                setLoading(false);
                setLoadError(false);
                setSyncError(connectionDelayed);
                const queue = data.filter(product => product.active && product.imageLoading);
                const loadPhotos = async () => {
                    while (queue.length && mounted && !receivedSnapshot) {
                        const product = queue.shift();
                        try {
                            const photos = await getProductPhotos(product.id, controller.signal);
                            if (mounted && !receivedSnapshot) setProducts(current => current.map(item => item.id === product.id ? { ...item, ...photos, imageLoading: false } : item));
                        } catch (error) {
                            if (error.name !== 'AbortError' && mounted && !receivedSnapshot) setProducts(current => current.map(item => item.id === product.id ? { ...item, imageLoading: false, imageError: true } : item));
                        }
                    }
                };
                for (let i = 0; i < Math.min(queue.length, 3); i++) void loadPhotos();
            }
        }).catch(error => {
            if (error.name !== 'AbortError') console.warn('No se pudo cargar el resumen:', error);
        });
        const timer = setTimeout(() => {
            connectionDelayed = true;
            if (receivedSummary) setSyncError(true);
            else setLoadError(true);
        }, 15000);
        const subscribeForTest = isAdmin ? subscribeToProducts : () => () => {};\n        const unsubscribe = subscribeForTest((data) => {
            receivedSnapshot = true;
            controller.abort();
            clearTimeout(timer);
            setProducts(data);
            setLoadError(false);
            setSyncError(false);
            setLoading(false);
        }, () => {
            connectionDelayed = true;
            clearTimeout(timer);
            setLoading(false);
            if (receivedSummary) setSyncError(true);
            else setLoadError(true);
        });

        return () => {
            mounted = false;
            controller.abort();
            clearTimeout(timer);
            if (unsubscribe) unsubscribe();
        };
    }, [attempt, isAdmin]);

    const addProduct = useCallback(async (product) => {
        try {
            await addProductFirebase(product);
        } catch (err) {
            console.error("Error adding product:", err);
            throw err;
        }
    }, []);

    const updateProduct = useCallback(async (product) => {
        try {
            const { id, ...data } = product;
            await updateProductFirebase(id, data);
        } catch (err) {
            console.error("Error updating product:", err);
            throw err;
        }
    }, []);

    const removeProduct = useCallback(async (id) => {
        try {
            await deleteProductFirebase(id);
        } catch (err) {
            console.error("Error deleting product:", err);
            throw err;
        }
    }, []);

    const toggleStatus = useCallback(async (id) => {
        const product = products.find(p => p.id === id);
        if (product) {
            try {
                // Pass the full product object to updateProduct to avoid data loss in mapToFirestore
                await updateProduct({ ...product, active: !product.active });
            } catch (err) {
                console.error("Error toggling status:", err);
            }
        }
    }, [products, updateProduct]);

    const discountStock = useCallback(async (cartItems) => {
        try {
            // Descuento atómico: pasamos la cantidad y Firestore aplica increment(-qty)
            const itemsToUpdate = cartItems.map(item => ({
                id: item.id,
                packId: item.packId || null,
                quantity: Number(item.quantity) || 0
            }));
            await discountStockFirebase(itemsToUpdate);
        } catch (err) {
            console.error("Error discounting stock:", err);
            throw err;
        }
    }, []);

    const contextValue = useMemo(() => ({
        products: isAdmin ? products.filter(product => !product.partialData) : products,
        loading: loading || (isAdmin && products.some(product => product.partialData)),
        loadError,
        syncError,
        retryProducts,
        addProduct,
        updateProduct,
        removeProduct,
        toggleStatus,
        discountStock
    }), [products, loading, isAdmin, loadError, syncError, retryProducts, addProduct, updateProduct, removeProduct, toggleStatus, discountStock]);

    return (
        <ProductContext.Provider value={contextValue}>
            {children}
        </ProductContext.Provider>
    );
};

