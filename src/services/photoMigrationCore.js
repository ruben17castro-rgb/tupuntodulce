export async function migrateOneProduct(id, data, { backup, upload, commit }) {
    const primary = data.imagen || '';
    const additional = Array.isArray(data.imagenesAdicionales) ? data.imagenesAdicionales : [];
    const images = [primary, ...additional];
    if (!images.some(value => typeof value === 'string' && value.startsWith('data:'))) return false;
    await backup({productId:id, imagen:primary, imagenesAdicionales:additional, savedAt:new Date().toISOString()});
    const replacements = [];
    for (const image of images) replacements.push(typeof image === 'string' && image.startsWith('data:') ? await upload(image) : image);
    await commit({primary, additional}, {primary:replacements[0], additional:replacements.slice(1)});
    return true;
}
export function samePhotos(current, original) {
    return (current.imagen || '') === original.primary && JSON.stringify(Array.isArray(current.imagenesAdicionales) ? current.imagenesAdicionales : []) === JSON.stringify(original.additional);
}
