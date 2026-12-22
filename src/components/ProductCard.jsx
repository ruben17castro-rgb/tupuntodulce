import React from 'react';
import { Plus } from 'lucide-react';
import { useCart } from '../context/CartContextCore';
import { useProducts } from '../context/ProductContextCore';

const ProductCard = ({ product, onSelect }) => {
    const { addToCart } = useCart();
    const { syncError } = useProducts();
    const hasPacks = Boolean(product?.hasPacks) && Array.isArray(product?.packs) && product.packs.length > 0;
    const stock = hasPacks ? product.packs.reduce((sum, p) => sum + (Number(p.stock) || 0), 0) : (product?.stock !== undefined ? Number(product.stock) : 0);
    const isOutOfStock = stock <= 0;
    const price = hasPacks ? Math.min(...product.packs.map(p => Number(p.price) || Number(product.price))) : product.price;
    const formattedPrice = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(Number(price) || 0);

    return <article className="store-product-card" onClick={onSelect}>
        <button className="store-product-photo" aria-label={`Ver detalles de ${product.name}`}>
            {product.imageLoading || product.imageError || !product.image ? <span className="store-photo-placeholder">{product.imageError || !product.image && !product.imageLoading ? 'Foto no disponible' : 'Cargando foto...'}</span> : <img src={product.image} loading="lazy" decoding="async" alt={product.name} />}
            {isOutOfStock && <span className="store-stock-badge is-out">Agotado</span>}
            {!isOutOfStock && stock <= 3 && !syncError && <span className="store-stock-badge">Últimas unidades</span>}
        </button>
        <div className="store-product-body">
            <button className="store-product-title">{product.name}</button>
            {product.description && <p className="store-product-description">{product.description}</p>}
            <p className="store-product-stock">{hasPacks ? `Stock: ${stock}` : (product.stock !== undefined ? `Stock: ${product.stock}` : 'Stock: Ilimitado')}</p>
            <div className="store-product-bottom">
                <div><strong className="store-product-price">{hasPacks && 'Desde '}{formattedPrice}</strong>{hasPacks && <span className="store-pack-count">{product.packs.length} {product.packs.length === 1 ? 'pack disponible' : 'packs disponibles'}</span>}</div>
                <button className="store-add-button" disabled={isOutOfStock || syncError} onClick={(event) => {
                    event.stopPropagation();
                    if (hasPacks) onSelect();
                    else addToCart(product);
                }}>
                    {!isOutOfStock && !syncError && !hasPacks && <Plus size={16} aria-hidden="true" />}
                    {syncError ? 'Sin conexión' : isOutOfStock ? 'Agotado' : hasPacks ? 'Ver packs' : 'Agregar'}
                </button>
            </div>
        </div>
    </article>;
};
export default ProductCard;
