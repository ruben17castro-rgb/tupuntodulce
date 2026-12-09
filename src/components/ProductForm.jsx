import React, { useState, useEffect } from 'react';
import { X, Save, Upload } from 'lucide-react';
import { optimizeImage } from '../utils/imageOptimizer';
import { uploadProductPhoto } from '../services/photoStorage';

const ProductForm = ({ product, onSave, onCancel }) => {
    const [formData, setFormData] = useState({
        name: '',
        price: '',
        description: '',
        image: '',
        images: [],
        stock: 0,
        active: true,
        hasPacks: false,
        packs: []
    });

    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (product) {
            setFormData({
                ...product,
                images: Array.isArray(product.images) && product.images.length ? product.images : (product.image ? [product.image] : []),
                stock: product.stock !== undefined ? product.stock : 0,
                hasPacks: Boolean(product.hasPacks),
                packs: Array.isArray(product.packs) ? product.packs : []
            });
        }
    }, [product]);

    const handleChange = (e) => {
        const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        setFormData({ ...formData, [e.target.name]: value });
    };

    const handleAddPack = () => {
        setFormData(prev => ({
            ...prev,
            packs: [
                ...prev.packs,
                { id: `pack_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`, name: '', price: '', stock: '' }
            ]
        }));
    };

    const handlePackChange = (index, field, value) => {
        setFormData(prev => {
            const newPacks = [...prev.packs];
            newPacks[index] = { ...newPacks[index], [field]: value };
            return { ...prev, packs: newPacks };
        });
    };

    const handleRemovePack = (index) => {
        setFormData(prev => ({
            ...prev,
            packs: prev.packs.filter((_, idx) => idx !== index)
        }));
    };

    const handleImageUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (files.length) {
            if (formData.images.length + files.length > 5) {
                alert('Puedes agregar hasta 5 fotos por producto.');
                return;
            }
            try {
                setUploading(true);
                const images = [];
                for (const file of files) {
                    let image = await optimizeImage(file, 900, 0.7);
                    if (image.length > 110000) image = await optimizeImage(file, 750, 0.5);
                    if (image.length > 110000) image = await optimizeImage(file, 600, 0.4);
                    if (image.length > 150000) throw new Error('No se pudo reducir una de las fotos. Prueba con otra imagen.');
                    try {
                        images.push(await uploadProductPhoto(image));
                    } catch (error) {
                        console.warn('Almacenamiento temporalmente no disponible; se conserva la imagen en Firebase.', error);
                        images.push(image);
                    }
                }
                const nextImages = [...formData.images, ...images];
                if (nextImages.reduce((sum, image) => sum + image.length, 0) > 850000) {
                    throw new Error('Las fotos ocupan demasiado espacio. Elimina una foto o vuelve a subir la principal para optimizarla.');
                }
                setFormData(prev => ({ ...prev, images: nextImages, image: nextImages[0] || '' }));
            } catch (error) {
                console.error("Error optimizing image:", error);
                alert(error.message || 'Error al procesar las imágenes.');
            } finally {
                setUploading(false);
            }
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        try {
            if (formData.images.reduce((sum, image) => sum + image.length, 0) > 850000) {
                alert('Las fotos ocupan demasiado espacio. Elimina una foto o vuelve a subir la principal para optimizarla.');
                return;
            }
            const cleanPacks = formData.hasPacks
                ? (formData.packs || [])
                    .filter(p => p && p.name && p.name.trim() !== '')
                    .map(p => ({
                        id: p.id || `pack_${Date.now()}`,
                        name: p.name.trim(),
                        price: Number(p.price) || 0,
                        stock: Number(p.stock) || 0
                    }))
                : [];
            const finalHasPacks = Boolean(formData.hasPacks) && cleanPacks.length > 0;

            onSave({
                ...formData,
                image: formData.images[0] || '',
                price: finalHasPacks ? 0 : Number(formData.price),
                stock: finalHasPacks ? 0 : Number(formData.stock),
                hasPacks: finalHasPacks,
                packs: cleanPacks,
                id: product ? product.id : undefined // Keep ID if editing
            });
        } catch (error) {
            console.error("Error in onSave:", error);
            alert("Error al guardar: " + error.message);
        }
    };

    return (
        <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            zIndex: 3000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
        }}>
            <div style={{
                backgroundColor: 'white',
                borderRadius: 'var(--radius-lg)',
                width: '100%',
                maxWidth: '500px',
                maxHeight: '90vh',
                overflowY: 'auto',
                boxShadow: 'var(--shadow-lg)'
            }}>
                <div style={{
                    padding: '20px',
                    borderBottom: '1px solid #eee',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                }}>
                    <h2 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-heading)' }}>
                        {product ? 'Editar Producto' : 'Nuevo Producto'}
                    </h2>
                    <button onClick={onCancel} style={{ background: 'none' }}><X size={24} /></button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: '20px' }}>
                    <div style={{ marginBottom: '15px' }}>
                        <label style={{ display: 'block', marginBottom: '5px', fontWeight: '500' }}>Nombre</label>
                        <input
                            type="text"
                            name="name"
                            required
                            value={formData.name}
                            onChange={handleChange}
                        />
                    </div>

                    {!formData.hasPacks && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '5px', fontWeight: '500' }}>Precio (CLP)</label>
                                <input
                                    type="number"
                                    name="price"
                                    required
                                    value={formData.price}
                                    onChange={handleChange}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '5px', fontWeight: '500' }}>Stock</label>
                                <input
                                    type="number"
                                    name="stock"
                                    required
                                    min="0"
                                    value={formData.stock}
                                    onChange={handleChange}
                                />
                            </div>
                        </div>
                    )}

                    {/* Venta por Packs / Formatos */}
                    <div style={{
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: 'var(--radius-sm)',
                        padding: '15px',
                        marginBottom: '15px'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: formData.hasPacks ? '12px' : '0' }}>
                            <input
                                type="checkbox"
                                name="hasPacks"
                                id="hasPacks"
                                checked={formData.hasPacks}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setFormData(prev => ({
                                        ...prev,
                                        hasPacks: checked,
                                        packs: checked && prev.packs.length === 0
                                            ? [
                                                { id: `pack_${Date.now()}_1`, name: 'Pack x6', price: '', stock: '' },
                                                { id: `pack_${Date.now()}_2`, name: 'Pack x12', price: '', stock: '' }
                                              ]
                                            : prev.packs
                                    }));
                                }}
                                style={{ width: 'auto' }}
                            />
                            <label htmlFor="hasPacks" style={{ fontWeight: '600', fontSize: '0.95rem', cursor: 'pointer' }}>
                                Activar Venta por Packs / Formatos (ej: Pack x6, Pack x12)
                            </label>
                        </div>

                        {formData.hasPacks && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 5px 0' }}>
                                    Configura los packs disponibles y el precio automático para cada uno:
                                </p>
                                {formData.packs.map((pack, idx) => (
                                    <div key={pack.id || idx} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                        <input
                                            type="text"
                                            placeholder="ej: Pack x6 galletas"
                                            value={pack.name}
                                            onChange={(e) => handlePackChange(idx, 'name', e.target.value)}
                                            style={{ flex: 2, padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                                        />
                                        <input
                                            type="number"
                                            placeholder="Precio (CLP)"
                                            value={pack.price}
                                            onChange={(e) => handlePackChange(idx, 'price', e.target.value)}
                                            style={{ flex: 1, padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                                        />
                                        <input
                                            type="number"
                                            placeholder="Stock"
                                            value={pack.stock}
                                            onChange={(e) => handlePackChange(idx, 'stock', e.target.value)}
                                            style={{ flex: 1, padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleRemovePack(idx)}
                                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '5px' }}
                                            title="Eliminar pack"
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>
                                ))}

                                <button
                                    type="button"
                                    onClick={handleAddPack}
                                    className="btn btn-secondary"
                                    style={{ fontSize: '0.85rem', padding: '6px 12px', marginTop: '5px', alignSelf: 'flex-start' }}
                                >
                                    + Agregar otro Pack
                                </button>
                            </div>
                        )}
                    </div>

                    <div style={{ marginBottom: '15px' }}>
                        <label style={{ display: 'block', marginBottom: '5px', fontWeight: '500' }}>Fotos del producto</label>
                        <p style={{ color: '#666', fontSize: '0.85rem', marginBottom: '10px' }}>Agrega hasta 5 fotos. La primera será la portada del catálogo.</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                            {formData.images.map((image, index) => (
                                <div key={index} style={{ border: '1px solid #eee', borderRadius: '8px', overflow: 'hidden', padding: '5px' }}>
                                    <img src={image} alt={`Foto ${index + 1} del producto`} style={{ width: '100%', height: '100px', objectFit: 'cover', borderRadius: '5px' }} />
                                    {index === 0 ? <p style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>Portada</p> : (
                                        <button type="button" disabled={uploading} onClick={() => setFormData(prev => {
                                            const images = [...prev.images];
                                            const [selected] = images.splice(index, 1);
                                            images.unshift(selected);
                                            return { ...prev, images, image: images[0] };
                                        })} style={{ fontSize: '0.8rem', background: 'none', border: 0, color: '#267d75', cursor: 'pointer' }}>Usar de portada</button>
                                    )}
                                    <button type="button" disabled={uploading} aria-label={`Eliminar foto ${index + 1}`} onClick={() => setFormData(prev => {
                                        const images = prev.images.filter((_, i) => i !== index);
                                        return { ...prev, images, image: images[0] || '' };
                                    })} style={{ display: 'block', fontSize: '0.8rem', background: 'none', border: 0, color: '#c33', cursor: 'pointer' }}>Eliminar</button>
                                </div>
                            ))}
                        </div>
                        <label style={{ display: 'block', border: '2px dashed #ddd', borderRadius: '8px', padding: '20px', textAlign: 'center', cursor: uploading ? 'wait' : 'pointer', backgroundColor: '#fafafa' }}>
                            <Upload size={24} color="#999" style={{ marginBottom: '5px' }} />
                            <span style={{ display: 'block', color: '#666', fontSize: '0.9rem' }}>{uploading ? 'Procesando fotos...' : 'Seleccionar una o varias fotos'}</span>
                            <input type="file" accept="image/*" multiple onChange={handleImageUpload} disabled={uploading} style={{ position: 'absolute', width: '1px', height: '1px', opacity: 0 }} />
                        </label>
                    </div>

                    <div style={{ marginBottom: '15px' }}>
                        <label style={{ display: 'block', marginBottom: '5px', fontWeight: '500' }}>Descripción</label>
                        <textarea
                            name="description"
                            rows="3"
                            value={formData.description}
                            onChange={handleChange}
                        ></textarea>
                    </div>

                    <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                            type="checkbox"
                            name="active"
                            id="active"
                            checked={formData.active}
                            onChange={handleChange}
                            style={{ width: 'auto' }}
                        />
                        <label htmlFor="active">Producto Activo (Visible en catálogo)</label>
                    </div>

                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                        <button type="button" onClick={onCancel} className="btn btn-secondary">
                            Cancelar
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={uploading} style={{ display: 'flex', gap: '5px', opacity: uploading ? 0.6 : 1, cursor: uploading ? 'not-allowed' : 'pointer' }}>
                            <Save size={18} />
                            {uploading ? 'Procesando...' : 'Guardar'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ProductForm;
