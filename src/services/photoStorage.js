import { auth, db } from '../firebase/config';
import { collection, doc, getDocs, runTransaction } from 'firebase/firestore';
import { migrateOneProduct, samePhotos } from './photoMigrationCore';

export const PHOTO_SERVICE = 'https://tupuntodulce-fotos.stacker-check.workers.dev';

async function authorizedPost(path, body, type) {
    const user = auth.currentUser;
    if (!user) throw new Error('Inicia sesión nuevamente para guardar fotografías.');
    const token = await user.getIdToken();
    const response = await fetch(`${PHOTO_SERVICE}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': type }, body });
    if (!response.ok) throw new Error('No se pudo guardar la fotografía. Inténtalo nuevamente.');
    return response.json();
}

export async function uploadProductPhoto(dataUrl) {
    const original = await fetch(dataUrl);
    if (!original.ok) throw new Error('No se pudo procesar la imagen.');
    const blob = await original.blob();
    const { url } = await authorizedPost('/upload', blob, blob.type);
    const verified = await fetch(url, { cache: 'no-store' });
    if (!verified.ok) throw new Error('No se pudo verificar la fotografía guardada.');
    const [source, copy] = await Promise.all([blob.arrayBuffer(), verified.arrayBuffer()]);
    const a = new Uint8Array(source), b = new Uint8Array(copy);
    if (a.length !== b.length || !a.every((value, index) => value === b[index])) throw new Error('La fotografía guardada no coincide con la original.');
    return url;
}

export async function migrateExistingPhotos(onProgress = () => {}) {
    const all = await getDocs(collection(db, 'productos'));
    let migrated = 0, skipped = 0, failed = 0;
    for (const item of all.docs) {
        onProgress({done: migrated + skipped + failed, total: all.size, failed});
        try {
            const changed = await migrateOneProduct(item.id, item.data(), {
                backup: data => authorizedPost('/backup', JSON.stringify(data), 'application/json'),
                upload: uploadProductPhoto,
                commit: (original, replacement) => runTransaction(db, async transaction => {
                    const ref = doc(db, 'productos', item.id);
                    const current = await transaction.get(ref);
                    if (!current.exists() || !samePhotos(current.data(), original)) throw new Error('Las fotografías cambiaron durante la migración');
                    transaction.update(ref, { imagen: replacement.primary, imagenesAdicionales: replacement.additional });
                })
            });
            if (changed) migrated++; else skipped++;
        } catch (error) { failed++; console.error('No se migró un producto:', item.id, error); }
    }
    onProgress({done: all.size, total: all.size, failed});
    return { migrated, skipped, failed, total: all.size };
}
