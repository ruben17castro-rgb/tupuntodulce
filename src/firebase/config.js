import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";

export const firebaseConfig = {
    apiKey: "AIzaSyDjbIKnCVWDzjtNFFRTCpqzVIj5RuJGx_Q",
    authDomain: "tu-punto-dulce-web.firebaseapp.com",
    projectId: "tu-punto-dulce-web",
    storageBucket: "tu-punto-dulce-web.firebasestorage.app",
    messagingSenderId: "908972948764",
    appId: "1:908972948764:web:8db90f91e7e084c893ced9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// App Check confirma que las solicitudes vienen de esta web. Queda inactivo
// hasta definir la clave de sitio de reCAPTCHA Enterprise en Netlify.
const appCheckSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
const appCheck = appCheckSiteKey
    ? initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true
    })
    : null;

// Las consultas REST del catálogo no pasan por el SDK y deben adjuntar el token.
// Si reCAPTCHA no responde (red lenta o bloqueador), se sigue sin él para no
// dejar el catálogo esperando.
const APP_CHECK_TIMEOUT_MS = 4000;
export const appCheckHeaders = async () => {
    if (!appCheck) return {};
    try {
        const { token } = await Promise.race([
            getToken(appCheck),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Tiempo de espera agotado')), APP_CHECK_TIMEOUT_MS))
        ]);
        return { 'X-Firebase-AppCheck': token };
    } catch (error) {
        console.warn('No se pudo obtener el token de App Check:', error);
        return {};
    }
};

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);

// Initialize Firebase Authentication and get a reference to the service
export const auth = getAuth(app);

