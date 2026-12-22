import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ShoppingBag, ArrowRight } from 'lucide-react';
import { useProducts } from '../context/ProductContextCore';
import { useCart } from '../context/CartContextCore';
import ProductCard from '../components/ProductCard';
import { incrementPageViewsFirebase } from '../services/firebaseService';
import heroPhoto from '../assets/galletas 4.webp';
import './Storefront.css';
const ProductDetailModal = lazy(() => import('../components/ProductDetailModal'));

const Home = () => {
    const { products, loading, loadError, syncError, retryProducts } = useProducts();
    const { cartCount, cartTotal, toggleCart, isCartOpen, isCheckoutOpen } = useCart();
    const [selectedId, setSelectedId] = useState(null);
    const safeProducts = Array.isArray(products) ? products : [];
    const selectedProduct = safeProducts.find(product => product.id === selectedId) || null;
    const availableProducts = safeProducts.filter(p => p && p.id && p.active);

    useEffect(() => {
        const hasVisited = sessionStorage.getItem('hasVisitedTPD');
        if (!hasVisited) {
            incrementPageViewsFirebase();
            sessionStorage.setItem('hasVisitedTPD', 'true');
        }
    }, []);

    return (
        <div className={`storefront${cartCount > 0 ? ' has-mobile-cart' : ''}`}>
            <section className="store-hero">
                <div className="store-hero-copy">
                    <span className="store-eyebrow">Hecho con cariño para ti</span>
                    <h1>Momentos dulces<br />para compartir</h1>
                    <p>Descubre nuestras creaciones y elige tus favoritas.</p>
                    <a href="#catalog" className="store-primary-link">Ver productos <ArrowRight size={18} aria-hidden="true" /></a>
                </div>
                <div className="store-hero-photo">
                    <img src={heroPhoto} alt="Galletas decoradas de Tu Punto Dulce" fetchPriority="high" />
                </div>
            </section>

            <section id="catalog" className="store-catalog">
                <div className="store-catalog-heading">
                    <span className="store-eyebrow">Elige algo especial</span>
                    <h2>Nuestro catálogo</h2>
                    <p>Productos disponibles</p>
                </div>
                {syncError && !loadError && <div role="alert" className="store-message">
                    <p>No pudimos confirmar el stock actualizado. Puedes ver el catálogo mientras reintentamos la conexión.</p>
                    <button className="btn btn-secondary" onClick={retryProducts}>Reintentar conexión</button>
                </div>}
                {loadError ? <div role="alert" className="store-message">
                    <p>No pudimos cargar los productos. Revisa tu conexión y vuelve a intentarlo.</p>
                    <button className="btn btn-primary" onClick={retryProducts}>Reintentar</button>
                </div> : loading ? <p className="store-message" role="status">Cargando productos...</p> : availableProducts.length === 0 ? <p className="store-message">Por ahora no hay productos disponibles. Vuelve a visitarnos pronto.</p> : <div className="store-products-grid">
                    {availableProducts.map(product => <ProductCard key={String(product.id)} product={product} onSelect={() => setSelectedId(product.id)} />)}
                </div>}
            </section>
            {cartCount > 0 && !isCartOpen && !isCheckoutOpen && !selectedProduct && <button className="store-mobile-cart" onClick={toggleCart}>
                <span><ShoppingBag size={20} aria-hidden="true" /> Ver mi pedido <span className="store-mobile-count">{cartCount}</span></span>
                <strong>{new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(cartTotal)}</strong>
            </button>}
            {selectedProduct && <Suspense fallback={null}><ProductDetailModal key={selectedProduct.id} product={selectedProduct} onClose={() => setSelectedId(null)} /></Suspense>}
        </div>
    );
};
export default Home;
