import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    subscribeToProducts,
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
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const retryProducts = useCallback(() => {
        setLoadError(false);
        setLoading(true);
        setAttempt(value => value + 1);
    }, []);

    useEffect(() => {
        // Suscribirse a cambios en tiempo real desde Firebase
        const timer = setTimeout(() => setLoadError(true), 15000);
        const unsubscribe = subscribeToProducts((data) => {
            clearTimeout(timer);
            setProducts(data);
            setLoadError(false);
            setLoading(false);
        }, () => {
            clearTimeout(timer);
            setLoading(false);
            setLoadError(true);
        });

        return () => {
            clearTimeout(timer);
            if (unsubscribe) unsubscribe();
        };
    }, [attempt]);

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
        products,
        loading,
        loadError,
        retryProducts,
        addProduct,
        updateProduct,
        removeProduct,
        toggleStatus,
        discountStock
    }), [products, loading, loadError, retryProducts, addProduct, updateProduct, removeProduct, toggleStatus, discountStock]);

    return (
        <ProductContext.Provider value={contextValue}>
            {children}
        </ProductContext.Provider>
    );
};

