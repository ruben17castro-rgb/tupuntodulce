import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useProducts } from '../context/ProductContextCore';
import ProductCard from '../components/ProductCard';
import { incrementPageViewsFirebase } from '../services/firebaseService';
import cookiePhoto from '../assets/galletas 4.webp';
import rollPhoto from '../assets/rollitos.webp';
import alfajorPhoto from '../assets/alfajor.webp';
import './Storefront.css';
const ProductDetailModal = lazy(() => import('../components/ProductDetailModal'));
const heroPhotos = [cookiePhoto, rollPhoto, alfajorPhoto];

const Home = () => {
    const { products, loading, loadError, syncError, retryProducts } = useProducts();
    const [selectedId, setSelectedId] = useState(null);
    const [heroImage, setHeroImage] = useState({ current: 0, previous: null });
    const currentHeroIndex = heroImage.current;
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

    useEffect(() => {
        let active = true;
        const timer = window.setInterval(() => {
            if (document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const offset = 1 + Math.floor(Math.random() * (heroPhotos.length - 1));
            const next = (currentHeroIndex + offset) % heroPhotos.length;
            const image = new Image();
            image.onload = () => {
                if (active) setHeroImage({ current: next, previous: currentHeroIndex });
            };
            image.src = heroPhotos[next];
        }, 8000);
        return () => { active = false; window.clearInterval(timer); };
    }, [currentHeroIndex]);

    return (
        <div className="storefront">
            <section className="store-hero">
                <div className="store-hero-copy">
                    <span className="store-eyebrow">Hecho con cariño para ti</span>
                    <h1>Momentos dulces<br />para compartir</h1>
                    <p>Descubre nuestras creaciones y elige tus favoritas.</p>
                    <a href="#catalog" className="store-primary-link">Ver productos <ArrowRight size={18} aria-hidden="true" /></a>
                </div>
                <div className="store-hero-photo" aria-hidden="true">
                    {heroImage.previous !== null && <img key={heroImage.previous} src={heroPhotos[heroImage.previous]} alt="" />}
                    <img key={heroImage.current} className={heroImage.previous !== null ? 'store-hero-image-new' : ''} src={heroPhotos[heroImage.current]} alt="" fetchPriority="high" />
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
            {selectedProduct && <Suspense fallback={null}><ProductDetailModal key={selectedProduct.id} product={selectedProduct} onClose={() => setSelectedId(null)} /></Suspense>}
        </div>
    );
};
export default Home;
