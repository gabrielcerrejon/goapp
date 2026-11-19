import { db, auth } from '@/lib/firebase/client';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import storeConfig, { sanitizeLegacyFiscalData } from '@/config/store.config';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

// Limpiar residuo de caché en localStorage si existía (conexión directa sin caché)
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('cached_store_config');
  } catch (e) {}
}

const settingsCacheByScope = {};
const settingsInFlightByScope = {};
const SETTINGS_CLIENT_TTL_MS = 60_000;

/**
 * Filtra la configuración según el ámbito ('public' vs 'legal' | 'admin').
 * En el ámbito público general se omiten NIF/CIF, domicilio fiscal y dirección de devoluciones.
 */
export function filterStoreConfigByScope(cfg, scope = 'public') {
  const sanitized = sanitizeLegacyFiscalData(cfg);
  if (scope === 'legal' || scope === 'admin') {
    return sanitized;
  }
  const clean = { ...sanitized };
  delete clean.cif;
  delete clean.fiscalAddress;
  delete clean.returnAddress;
  if (clean.returnsPolicy && typeof clean.returnsPolicy === 'object') {
    clean.returnsPolicy = { ...clean.returnsPolicy };
    delete clean.returnsPolicy.returnAddress;
  }
  return clean;
}

/**
 * Obtiene la configuración actual en memoria (conexión directa sin caché de disco)
 */
export function getAdminSettings() {
  if (typeof window !== 'undefined' && isDevMode()) {
    try {
      const saved = devAdapter.getDoc('settings', 'store_config');
      if (saved) return sanitizeLegacyFiscalData({ ...storeConfig, ...saved });
    } catch (e) {}
  }
  return sanitizeLegacyFiscalData(storeConfig);
}

/**
 * Carga directa de la configuración de la tienda desde API / Firebase Firestore según ámbito ('public' | 'legal' | 'admin')
 */
export async function fetchStoreSettings(options = {}) {
  const scope = options?.scope || 'public';
  const user = options?.user;
  const forceRefresh = Boolean(options?.forceRefresh);

  if (isDevMode()) {
    const saved = devAdapter.getDoc('settings', 'store_config');
    const res = sanitizeLegacyFiscalData(saved ? { ...storeConfig, ...saved } : storeConfig);
    applyInMemory(res);
    return filterStoreConfigByScope(res, scope);
  }

  const now = Date.now();
  const cachedEntry = settingsCacheByScope[scope];
  if (
    !forceRefresh &&
    scope !== 'admin' &&
    cachedEntry?.data &&
    now - cachedEntry.ts < SETTINGS_CLIENT_TTL_MS
  ) {
    return cachedEntry.data;
  }

  if (!forceRefresh && scope !== 'admin' && settingsInFlightByScope[scope]) {
    return settingsInFlightByScope[scope];
  }

  const runner = (async () => {
    // 1. Si el ámbito es 'admin', intentar consultar el endpoint de administración autenticado
    if (scope === 'admin') {
      const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
      if (authUser && typeof authUser.getIdToken === 'function') {
        try {
          const token = await authUser.getIdToken();
          const res = await fetch('/api/admin/settings', {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          if (res.ok) {
            const json = await res.json();
            if (json?.config) {
              const merged = sanitizeLegacyFiscalData({ ...storeConfig, ...json.config });
              applyInMemory(merged);
              return filterStoreConfigByScope(merged, 'admin');
            }
          }
        } catch (err) {
          console.warn('[Settings Service] Admin API fetch error, falling back to legal endpoint:', err.message);
        }
      }
    }

    // 2. Lectura vía API respetando separación de ámbito público vs legal/admin (respaldada por unstable_cache en servidor)
    try {
      const endpoint = scope === 'legal' || scope === 'admin' ? '/api/settings?scope=legal' : '/api/settings';
      const res = await fetch(endpoint);
      if (res.ok) {
        const json = await res.json();
        if (json?.config) {
          const merged = sanitizeLegacyFiscalData({ ...storeConfig, ...json.config });
          applyInMemory(merged);
          const filtered = filterStoreConfigByScope(merged, scope);
          settingsCacheByScope[scope] = { data: filtered, ts: Date.now() };
          return filtered;
        }
      }
    } catch (err) {
      console.warn('[Settings Service] API fetch error, falling back to Firestore:', err.message);
    }

    // 3. Fallback a lectura desde Firestore filtrada por ámbito (solo para admins si las reglas restringen settings)
    if (db && scope === 'admin') {
      try {
        const snap = await getDoc(doc(db, 'settings', 'store_config'));
        if (snap.exists()) {
          const data = snap.data();
          const merged = sanitizeLegacyFiscalData({ ...storeConfig, ...data });
          applyInMemory(merged);
          return filterStoreConfigByScope(merged, scope);
        }
      } catch (err) {
        console.warn('[Settings Service] Direct Firestore fetch error:', err.message);
      }
    }

    return filterStoreConfigByScope(storeConfig, scope);
  })().finally(() => {
    delete settingsInFlightByScope[scope];
  });

  if (scope !== 'admin') {
    settingsInFlightByScope[scope] = runner;
  }

  return runner;
}

/**
 * Carga directa con ámbito administrativo ('admin') para el panel de administración
 */
export async function fetchAdminSettings(user) {
  return fetchStoreSettings({ scope: 'admin', user });
}

/**
 * Suscripción a la configuración de la tienda (respetando ámbito 'public' | 'legal')
 * Usa la caché compartida respaldada por /api/settings sin abrir listeners directos de Firestore en clientes públicos.
 */
export function subscribeStoreSettings(callback, options = {}) {
  if (typeof callback !== 'function') return () => {};
  const scope = options?.scope || 'public';

  // Llamar inmediatamente con los valores iniciales filtrados por ámbito
  callback(filterStoreConfigByScope(storeConfig, scope));

  const handleCustomEvent = (e) => {
    if (e.detail) {
      const updated = filterStoreConfigByScope({ ...storeConfig, ...e.detail }, scope);
      settingsCacheByScope[scope] = { data: updated, ts: Date.now() };
      callback(updated);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('store_settings_updated', handleCustomEvent);
  }

  // Modo desarrollo
  if (isDevMode()) {
    const fetchAndCall = () => {
      const saved = devAdapter.getDoc('settings', 'store_config');
      const merged = sanitizeLegacyFiscalData(saved ? { ...storeConfig, ...saved } : storeConfig);
      applyInMemory(merged);
      callback(filterStoreConfigByScope(merged, scope));
    };
    const unsubDev = devAdapter.subscribe('settings', fetchAndCall);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('store_settings_updated', handleCustomEvent);
      if (unsubDev) unsubDev();
    };
  }

  let active = true;
  fetchStoreSettings({ scope, user: options?.user }).then((cfg) => {
    if (active && cfg) callback(filterStoreConfigByScope(cfg, scope));
  });

  return () => {
    active = false;
    if (typeof window !== 'undefined') window.removeEventListener('store_settings_updated', handleCustomEvent);
  };
}

/**
 * Aplica la configuración en memoria
 */
function applyInMemory(config) {
  if (!config) return;
  if (config.storeName) storeConfig.storeName = config.storeName;
  if (config.legalName !== undefined) storeConfig.legalName = config.legalName;
  if (config.cif !== undefined) storeConfig.cif = config.cif;
  if (config.fiscalAddress !== undefined) storeConfig.fiscalAddress = config.fiscalAddress;
  if (config.legalEmail) {
    storeConfig.legalEmail = config.legalEmail;
    storeConfig.contactEmail = config.legalEmail;
  }
  if (config.contactEmail) {
    storeConfig.contactEmail = config.contactEmail;
    if (!storeConfig.legalEmail) storeConfig.legalEmail = config.contactEmail;
  }
  if (config.contactPhone !== undefined) storeConfig.contactPhone = config.contactPhone;
  if (config.useAlternativeWhatsApp !== undefined) storeConfig.useAlternativeWhatsApp = Boolean(config.useAlternativeWhatsApp);
  if (config.alternativeWhatsApp !== undefined) storeConfig.alternativeWhatsApp = config.alternativeWhatsApp;
  if (config.logoUrl !== undefined) storeConfig.logoUrl = config.logoUrl;
  if (config.registryData !== undefined) storeConfig.registryData = config.registryData;
  if (config.returnAddress !== undefined) storeConfig.returnAddress = config.returnAddress;
  if (config.freeShippingThreshold !== undefined) storeConfig.freeShippingThreshold = config.freeShippingThreshold;
  if (config.deliveryTimeframe !== undefined) storeConfig.deliveryTimeframe = config.deliveryTimeframe;
  if (config.returnCostPolicy) storeConfig.returnCostPolicy = config.returnCostPolicy;
  if (config.withdrawalDays !== undefined) storeConfig.withdrawalDays = Number(config.withdrawalDays);
  if (config.itemConditions !== undefined) storeConfig.itemConditions = config.itemConditions;
  if (config.refundTimeframeDays !== undefined) storeConfig.refundTimeframeDays = Number(config.refundTimeframeDays);
  if (config.refundMethod !== undefined) storeConfig.refundMethod = config.refundMethod;
  if (config.customOrdersExcluded !== undefined) storeConfig.customOrdersExcluded = Boolean(config.customOrdersExcluded);
  if (config.returnsRequestProcess !== undefined) storeConfig.returnsRequestProcess = config.returnsRequestProcess;
  if (config.returnsPolicy) {
    storeConfig.returnsPolicy = {
      ...(storeConfig.returnsPolicy || {}),
      ...config.returnsPolicy,
    };
  }
  if (config.footerLocationText !== undefined) storeConfig.footerLocationText = config.footerLocationText;
  if (config.socialMedia !== undefined) {
    storeConfig.socialMedia = {
      ...(storeConfig.socialMedia || {}),
      ...config.socialMedia,
    };
  }
  if (config.legalUpdatedAt) storeConfig.legalUpdatedAt = config.legalUpdatedAt;
  if (config.currency) storeConfig.currency = config.currency;
  if (config.locale) storeConfig.locale = config.locale;
  if (config.defaultTheme) storeConfig.defaultTheme = config.defaultTheme;
  if (config.mainBgColor) storeConfig.mainBgColor = config.mainBgColor;
  if (config.themeLightTone) storeConfig.themeLightTone = config.themeLightTone;
  if (config.themeDarkTone) storeConfig.themeDarkTone = config.themeDarkTone;
  if (config.showParentProjectFootprint !== undefined) {
    storeConfig.showParentProjectFootprint = Boolean(config.showParentProjectFootprint);
  }
  if (config.botName !== undefined) {
    storeConfig.botName = config.botName;
  }
  if (config.aiAssistant !== undefined) {
    storeConfig.aiAssistant = config.aiAssistant;
  }
}

/**
 * Actualiza la configuración de la tienda directamente en Firestore
 */
export async function updateAdminSettings(config, user) {
  applyInMemory(config);

  delete settingsCacheByScope.public;
  delete settingsCacheByScope.legal;
  delete settingsCacheByScope.admin;

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('store_settings_updated', { detail: config }));
  }

  if (isDevMode(user)) {
    devAdapter.setDoc('settings', 'store_config', config);
    return;
  }

  let savedToServer = false;

  // 1. Guardar vía Admin API (con validación estricta en servidor)
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    let validationError = null;
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ config }),
      });
      if (res.ok) {
        savedToServer = true;
      } else if (res.status === 400) {
        const errData = await res.json().catch(() => ({}));
        validationError = new Error(errData.error || 'Error de validación en los datos configurados');
      }
    } catch (apiErr) {
      console.warn('[Settings Service] PUT /api/admin/settings error:', apiErr);
    }
    if (validationError) {
      throw validationError;
    }
  }

  // 2. Direct Firestore fallback si el cliente tiene permisos
  if (!savedToServer && db) {
    try {
      await setDoc(
        doc(db, 'settings', 'store_config'),
        {
          ...config,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      savedToServer = true;
    } catch (fsErr) {
      console.warn('[Settings Service] Direct Firestore write error:', fsErr);
    }
  }

  if (!savedToServer) {
    throw new Error('Failed to persist store settings to server');
  }
}
