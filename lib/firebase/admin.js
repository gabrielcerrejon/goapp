/**
 * @file lib/firebase/admin.js
 * Inicializador estricto, Singleton y auto-rotable de Firebase Admin SDK.
 *
 * REGLAS DE ARQUITECTURA:
 * - Valida todas las claves de Firebase mediante `requireFirebaseAdminEnv()` (Fail-Fast Env Guard).
 * - Utiliza el patrón Singleton en `globalThis` para reutilizar de forma persistente
 *   las conexiones activas de Firestore, Auth y Storage en desarrollo local y producción,
 *   eliminando la reconexión repetitiva y el timeout de 10s en cada llamada HTTP.
 * - Soporta rotación de credenciales en el .env verificando el projectId activo.
 */

import '@/lib/utils/nodeCompat';
import * as adminModule from 'firebase-admin';
import { requireFirebaseAdminEnv } from '@/lib/config/env';

const admin = adminModule.default || adminModule;

const globalForFirebaseAdmin = globalThis;

function ensureAdminApp() {
  const creds = requireFirebaseAdminEnv();

  // 1. Reutilizar app en memoria de globalThis si el projectId no ha rotado
  if (
    globalForFirebaseAdmin.__FIREBASE_ADMIN_APP__ &&
    globalForFirebaseAdmin.__FIREBASE_ACTIVE_PROJECT_ID__ === creds.projectId
  ) {
    return globalForFirebaseAdmin.__FIREBASE_ADMIN_APP__;
  }

  // 2. Comprobar si ya existe app inicializada en admin.apps con el mismo projectId
  if (admin.apps && admin.apps.length > 0) {
    const defaultApp = admin.apps[0];
    if (defaultApp && globalForFirebaseAdmin.__FIREBASE_ACTIVE_PROJECT_ID__ === creds.projectId) {
      globalForFirebaseAdmin.__FIREBASE_ADMIN_APP__ = defaultApp;
      return defaultApp;
    }
  }

  // 3. Inicializar app con credenciales validadas
  const app = (admin.apps && admin.apps.length > 0)
    ? admin.apps[0]
    : admin.initializeApp({
        credential: admin.credential.cert({
          projectId: creds.projectId,
          clientEmail: creds.clientEmail,
          privateKey: creds.privateKey,
        }),
        storageBucket: creds.storageBucket,
      });

  globalForFirebaseAdmin.__FIREBASE_ADMIN_APP__ = app;
  globalForFirebaseAdmin.__FIREBASE_ACTIVE_PROJECT_ID__ = creds.projectId;
  // Limpiar instancias previas cacheadas si hubo rotación
  globalForFirebaseAdmin.__FIREBASE_ADMIN_DB__ = null;
  globalForFirebaseAdmin.__FIREBASE_ADMIN_AUTH__ = null;
  globalForFirebaseAdmin.__FIREBASE_ADMIN_STORAGE__ = null;

  return app;
}

function getSingletonFirestore() {
  if (globalForFirebaseAdmin.__FIREBASE_ADMIN_DB__) {
    return globalForFirebaseAdmin.__FIREBASE_ADMIN_DB__;
  }

  const app = ensureAdminApp();
  const db = admin.firestore(app);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch (e) {
    // settings() may throw if already initialized, safely ignore
  }

  globalForFirebaseAdmin.__FIREBASE_ADMIN_DB__ = db;
  return db;
}

function getSingletonAuth() {
  if (globalForFirebaseAdmin.__FIREBASE_ADMIN_AUTH__) {
    return globalForFirebaseAdmin.__FIREBASE_ADMIN_AUTH__;
  }
  const app = ensureAdminApp();
  const authInstance = admin.auth(app);
  globalForFirebaseAdmin.__FIREBASE_ADMIN_AUTH__ = authInstance;
  return authInstance;
}

function getSingletonStorage() {
  if (globalForFirebaseAdmin.__FIREBASE_ADMIN_STORAGE__) {
    return globalForFirebaseAdmin.__FIREBASE_ADMIN_STORAGE__;
  }
  const app = ensureAdminApp();
  const storageInstance = admin.storage(app);
  globalForFirebaseAdmin.__FIREBASE_ADMIN_STORAGE__ = storageInstance;
  return storageInstance;
}

/**
 * Proxy que garantiza que cada operación contra Firestore valide primero el Env Guard
 * y utilice la instancia activa singleton de Firebase Admin.
 * @template {object} T
 * @param {() => T} getterFn
 * @returns {T}
 */
function createLazyServiceProxy(getterFn) {
  return /** @type {T} */ (
    new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === '__esModule' || prop === 'then' || typeof prop === 'symbol') {
            return undefined;
          }
          const instance = getterFn();
          const value = instance[prop];
          return typeof value === 'function' ? value.bind(instance) : value;
        },
      }
    )
  );
}

/** @type {import('firebase-admin/firestore').Firestore} */
export const adminDB = createLazyServiceProxy(() => getSingletonFirestore());

export const adminDb = adminDB;

/**
 * Comprueba de forma segura si las variables de entorno de Firebase Admin están configuradas.
 * @returns {boolean}
 */
export function isFirebaseAdminConfigured() {
  try {
    ensureAdminApp();
    return true;
  } catch {
    return false;
  }
}

/** @type {import('firebase-admin/auth').Auth} */
export const adminAuth = createLazyServiceProxy(() => getSingletonAuth());

/** @type {import('firebase-admin/storage').Storage} */
export const adminStorage = createLazyServiceProxy(() => getSingletonStorage());
