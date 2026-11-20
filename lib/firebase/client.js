import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

let app = null;
if (!getApps().length) {
  if (firebaseConfig.projectId && firebaseConfig.apiKey) {
    try {
      app = initializeApp(firebaseConfig);
    } catch (error) {
      console.warn("Firebase client initialization warning:", error.message);
    }
  } else {
    console.warn("Firebase configuration is missing or incomplete (missing projectId or apiKey). Initialization skipped.");
  }
} else {
  app = getApp();
}

export const analytics = typeof window !== 'undefined' && app
  ? import('firebase/analytics')
      .then(({ getAnalytics, isSupported }) =>
        isSupported()
          .then((yes) => (yes ? getAnalytics(app) : null))
          .catch(() => null)
      )
      .catch(() => null)
  : Promise.resolve(null);

/** @type {import('firebase/firestore').Firestore | null} */
let dbInstance = null;
/** @type {import('firebase/auth').Auth | null} */
let authInstance = null;
/** @type {import('firebase/storage').FirebaseStorage | null} */
let storageInstance = null;

if (app) {
  try {
    if (typeof window !== 'undefined') {
      // Caché persistente en IndexedDB compartida entre pestañas para servir documentos
      // localmente y descargar solo los deltas de Firestore tras recargas o cambios de ruta.
      try {
        dbInstance = initializeFirestore(app, {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        });
      } catch (multiTabErr) {
        try {
          dbInstance = initializeFirestore(app, {
            localCache: persistentLocalCache(),
          });
        } catch (persistErr) {
          dbInstance = initializeFirestore(app, {
            localCache: memoryLocalCache(),
          });
        }
      }
    } else {
      dbInstance = getFirestore(app);
    }
  } catch (e) {
    try {
      dbInstance = getFirestore(app);
    } catch (err) {
      console.warn("Firebase Firestore init failed:", err.message);
    }
  }
  try { authInstance = getAuth(app); } catch (e) { console.warn("Firebase Auth init failed:", e.message); }
  try { storageInstance = getStorage(app); } catch (e) { console.warn("Firebase Storage init failed:", e.message); }
}

export const db = dbInstance;
export const auth = authInstance;
export const storage = storageInstance;

/**
 * Comprueba si el SDK cliente de Firebase cuenta con inicialización válida (Auth + Firestore).
 * @returns {boolean}
 */
export function isFirebaseConfigured() {
  return Boolean(dbInstance && authInstance);
}

export const isFirebaseClientConfigured = isFirebaseConfigured;

/**
 * Comprueba si Firebase Storage está configurado y disponible en el cliente.
 * @returns {boolean}
 */
export function isFirebaseStorageConfigured() {
  return Boolean(storageInstance);
}
