import React, { useState } from 'react';
import { migrateExistingPhotos } from '../services/photoStorage';

export default function PhotoMigration() {
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const start = async () => {
        setBusy(true); setError(''); setResult(null);
        try { setResult(await migrateExistingPhotos(setProgress)); }
        catch (err) { console.error(err); setError('No se pudo completar la operación. Puedes volver a intentarlo.'); }
        finally { setBusy(false); }
    };
    if (result && result.failed === 0) return null;
    return <div className="no-print" style={{background:'#f0f8f6',padding:'14px',borderRadius:'8px',marginBottom:'18px'}}>
        <p style={{margin:'0 0 8px'}}>Optimizar las fotografías existentes para mejorar la carga del catálogo.</p>
        {progress && <p role="status">Revisados {progress.done} de {progress.total}. {progress.failed > 0 && `${progress.failed} pendientes.`}</p>}
        {result && result.failed > 0 && <p>Se actualizaron {result.migrated} productos. Quedan {result.failed} pendientes; vuelve a intentarlo.</p>}
        {error && <p role="alert">{error}</p>}
        <button type="button" className="btn btn-secondary" onClick={start} disabled={busy}>{busy ? 'Optimizando fotos…' : 'Optimizar fotografías'}</button>
    </div>;
}
