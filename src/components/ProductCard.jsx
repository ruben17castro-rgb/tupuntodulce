import React from 'react';
import { useCart } from '../context/CartContextCore';
import { useProducts } from '../context/ProductContextCore';
import { Plus } from 'lucide-react';

const ProductCard = ({ product, onSelect }) => {
    const { addToCart } = useCart();
    const { syncError } = useProducts();

    const formatPrice = (price) => {
        const val = Number(price) || 0;
        return new Intl.NumberFormat('es-CL', {
            style: 'currency',
            currency: 'CLP'
        }).format(val);
    };

    const hasPacks = Boolean(product?.hasPacks) && Array.isArray(product?.packs) && product.packs.length > 0;
    const packsStock = hasPacks ? product.packs.reduce((sum, p) => sum + (Number(p.stock) || 0), 0) : 0;
    const stock = hasPacks ? packsStock : (product?.stock !== undefined ? Number(product.stock) : 0);
    const isOutOfStock = stock <= 0;
    const productId = String(product?.id || 'unknown');

    return (
        <div
            key={`card-${productId}`}
            className="product-card"
            onClick={onSelect}
            style={{
                backgroundColor: 'rgba(255, 255, 255, 0.85)',
                backdropFilter: 'blur(10px)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
                boxShadow: 'var(--shadow-sm)',
                transition: 'var(--transition)',
                border: '1px solid rgba(255, 255, 255, 0.5)',
                display: 'flex',
                flexDirection: 'column',
                cursor: 'pointer'
            }}
        >
            <div key={`img-container-${productId}`} style={{
                position: 'relative',
                paddingTop: '100%',
                overflow: 'hidden'
            }}>
                {product.imageLoading || product.imageError ? <div role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: '#f4eee7', color: '#766b63', fontSize: '0.85rem' }}>{product.imageError ? 'Foto no disponible' : 'Cargando foto...'}</div> : <img
                    key={`img-${productId}`}
                    src={product.image}
                    loading="lazy"
                    decoding="async"
                    alt={product.name}
                    className="product-image"
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                    }}
                />}
                {isOutOfStock && (
                    <div key={`badge-container-${productId}`} style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(255,255,255,0.7)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 10
                    }}>
                        <span key={`badge-${productId}`} style={{
                            backgroundColor: '#e74c3c',
                            color: 'white',
                            padding: '5px 10px',
                            borderRadius: '4px',
                            fontWeight: 'bold',
                            transform: 'rotate(-10deg)',
                            border: '2px solid white',
                            boxShadow: '0 2px 5px rgba(0,0,0,0.2)'
                        }}>
                            AGOTADO
                        </span>
                    </div>
                )}
            </div>

            <div
                key={`body-${productId}`}
                className="product-card-body"
                style={{ padding: 'var(--spacing-md)', display: 'flex', flexDirection: 'column', flex: 1 }}
            >
                <h3
                    key={`title-${productId}`}
                    className="product-card-title"
                    style={{
                        fontSize: '1.2rem',
                        marginBottom: 'var(--spacing-xs)',
                        fontFamily: 'var(--font-body)',
                        fontWeight: 600
                    }}
                >
                    {product.name}
                </h3>

                <p key={`desc-${productId}`} style={{
                    fontSize: '0.9rem',
                    color: '#666',
                    marginBottom: 'var(--spacing-md)',
                    lineHeight: '1.4',
                    height: '2.8em',
                    overflow: 'hidden',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical'
                }}>
                    {product.description}
                </p>

                <div key={`stock-${productId}`} style={{ marginBottom: '10px', fontSize: '0.8rem', color: '#888', marginTop: 'auto' }}>
                    {hasPacks
                        ? `Stock: ${packsStock}`
                        : (product.stock !== undefined ? `Stock: ${product.stock}` : 'Stock: Ilimitado')}
                </div>

                <div key={`footer-${productId}`} style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px'
                }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                        {product.hasPacks && Array.isArray(product.packs) && product.packs.length > 0 ? (
                            <>
                                <span
                                    key={`price-${productId}`}
                                    className="product-card-price"
                                    style={{
                                        fontSize: '1.1rem',
                                        fontWeight: 'bold',
                                        color: 'var(--color-primary)'
                                    }}
                                >
                                    Desde {formatPrice(Math.min(...product.packs.map(p => Number(p.price) || Number(product.price))))}
                                </span>
                                <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '500' }}>
                                    {product.packs.length} {product.packs.length === 1 ? 'pack disponible' : 'packs disponibles'}
                                </span>
                            </>
                        ) : (
                            <span
                                key={`price-${productId}`}
                                className="product-card-price"
                                style={{
                                    fontSize: '1.1rem',
                                    fontWeight: 'bold',
                                    color: 'var(--color-primary)'
                                }}
                            >
                                {formatPrice(product.price)}
                            </span>
                        )}
                    </div>

                    <button
                        key={`btn-${productId}`}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (product.hasPacks && Array.isArray(product.packs) && product.packs.length > 0) {
                                onSelect();
                            } else {
                                addToCart(product);
                            }
                        }}
                        className="btn btn-primary"
                        disabled={isOutOfStock || syncError}
                        style={{
                            padding: '10px 16px',
                            fontSize: '0.9rem',
                            display: 'flex',
                            gap: '6px',
                            alignItems: 'center',
                            backgroundColor: isOutOfStock ? '#ccc' : 'var(--color-primary)',
                            cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                            border: 'none',
                            color: 'white',
                            borderRadius: 'var(--radius-full)',
                            boxShadow: isOutOfStock ? 'none' : '0 4px 6px rgba(212, 163, 115, 0.3)'
                        }}
                    >
                        {syncError ? 'Sin conexión' : isOutOfStock ? (
                            <span key={`label-out-${productId}`}>Agotado</span>
                        ) : (product.hasPacks && Array.isArray(product.packs) && product.packs.length > 0) ? (
                            <span key={`label-opt-${productId}`}>Ver Packs</span>
                        ) : (
                            <>
                                <div
                                    style={{ display: 'flex' }}
                                >
                                    <Plus size={16} />
                                </div>
                                <span key={`label-add-${productId}`}>
                                    Agregar
                                </span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};



export default ProductCard;
