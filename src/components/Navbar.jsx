import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContextCore';
import { Link, useLocation } from 'react-router-dom';

const Navbar = () => {
    const { toggleCart, cartCount } = useCart();
    const location = useLocation();
    if (location.pathname.startsWith('/admin')) return null;

    return (
        <nav className="store-nav" aria-label="Navegación principal">
            <div className="store-nav-inner">
                <Link to="/" className="store-brand" aria-label="Tu Punto Dulce, ir al inicio">
                    <img src="/logo.png" alt="" width="64" height="64" />
                    <span>Tu Punto Dulce</span>
                </Link>
                {location.pathname === '/' && <a className="store-nav-link" href="#catalog">Productos</a>}
                <button className="store-cart-button" onClick={toggleCart} aria-label={`Abrir pedido, ${cartCount} productos`}>
                    <ShoppingBag size={23} aria-hidden="true" />
                    <span className="store-cart-label">Mi pedido</span>
                    {cartCount > 0 && <span className="store-cart-count">{cartCount}</span>}
                </button>
            </div>
        </nav>
    );
};

export default Navbar;
