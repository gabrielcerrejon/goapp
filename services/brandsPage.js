import { db, auth, isFirebaseConfigured } from '@/lib/firebase/client';
import { doc, onSnapshot, getDoc, setDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { getCachedBrandBackgrounds, saveCachedBrandBackgrounds } from '@/services/brandBackgrounds';

export { isDevMode };

export const DEFAULT_BRANDS_CONFIG = {
  id: 'brands',
  slug: '/marcas',
  title: "MARCAS DEPORTIVAS Y STREETWEAR",
  subtitle: "Las firmas más reconocibles y codiciadas a nivel mundial, ideales para entrenar y para el día a día. Selecciona una firma para explorar sus prendas curadas y piezas de archivo en PURO RESET.",
  badge: "MARCAS GLOBALES // PURO RESET",
  showMarquee: false,
  showSearch: true,
  showFilters: true,
  brandBackgrounds: {},
  updatedAt: new Date().toISOString(),
};

function ensureDevBrandsSeed() {
  if (isDevMode()) {
    let existing = devAdapter.getDoc('pages', 'brands');
    if (!existing) {
      const initialBgs = getCachedBrandBackgrounds() || {};
      const initialConfig = { ...DEFAULT_BRANDS_CONFIG, brandBackgrounds: initialBgs };
      devAdapter.setDoc('pages', 'brands', {
        id: 'brands',
        draft: initialConfig,
        published: initialConfig,
        updatedAt: new Date().toISOString(),
      });
      return initialConfig;
    }
    const target = existing.published || existing.draft || DEFAULT_BRANDS_CONFIG;
    return { ...DEFAULT_BRANDS_CONFIG, ...target };
  }
  return DEFAULT_BRANDS_CONFIG;
}

export async function getBrandsSettings(mode = 'published', user = null) {
  if (isDevMode(user)) {
    const data = devAdapter.getDoc('pages', 'brands');
    if (data) {
      let target = mode === 'published' ? (data.published || data.draft || data) : (data.draft || data.published || data);
      if (target && target.draft && !target.title) {
        target = target.draft;
      }
      const cachedBgs = getCachedBrandBackgrounds() || {};
      return {
        ...DEFAULT_BRANDS_CONFIG,
        ...(data || {}),
        ...(target || {}),
        brandBackgrounds: { ...cachedBgs, ...(data?.brandBackgrounds || {}), ...(target?.brandBackgrounds || {}) },
      };
    }
    return ensureDevBrandsSeed();
  }

  // 1. Intentar API con token si hay usuario o modo borrador
  if (typeof window !== 'undefined') {
    try {
      const authUser = user || auth?.currentUser;
      const headers = {};
      if (authUser && typeof authUser.getIdToken === 'function') {
        const token = await authUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`/api/admin/pages/brands?mode=${mode}`, { headers });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          const docData = json.data;
          let target = mode === 'published' ? (docData.published || docData.draft || docData) : (docData.draft || docData.published || docData);
          if (target && target.draft && !target.title) {
            target = target.draft;
          }
          return {
            ...DEFAULT_BRANDS_CONFIG,
            ...(docData || {}),
            ...(target || {}),
          };
        }
      } else if (mode === 'draft') {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Error ${res.status} al cargar Marcas`);
      }
    } catch (apiErr) {
      if (mode === 'draft') throw apiErr;
      console.warn('[brandsPage] API warning:', apiErr);
    }
  }

  // 2. Intentar Firestore cliente directo
  if (db && isFirebaseConfigured()) {
    try {
      const docRef = doc(db, 'pages', 'brands');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        let target = mode === 'published' ? (data.published || data.draft || data) : (data.draft || data.published || data);
        if (target && target.draft && !target.title) {
          target = target.draft;
        }
        const cachedBgs = getCachedBrandBackgrounds() || {};
        return {
          ...DEFAULT_BRANDS_CONFIG,
          ...(data || {}),
          ...(target || {}),
          brandBackgrounds: { ...cachedBgs, ...(data?.brandBackgrounds || {}), ...(target?.brandBackgrounds || {}) },
        };
      }
    } catch (err) {
      if (mode === 'draft') throw err;
      console.warn('[brandsPage] Error reading Firestore brands config:', err);
    }
  }

  if (mode === 'draft') {
    throw new Error('No hay conexión con Firebase Firestore para cargar la configuración de Marcas.');
  }

  return DEFAULT_BRANDS_CONFIG;
}

export async function saveBrandsDraft(config, user = null) {
  const payload = {
    ...DEFAULT_BRANDS_CONFIG,
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy: user?.email || 'admin',
  };

  if (payload.brandBackgrounds) {
    saveCachedBrandBackgrounds(payload.brandBackgrounds);
  }

  if (isDevMode()) {
    const existing = devAdapter.getDoc('pages', 'brands') || {};
    devAdapter.setDoc('pages', 'brands', {
      ...existing,
      id: 'brands',
      draft: payload,
      updatedAt: payload.updatedAt,
    });
    return payload;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn('[brandsPage] Warning getting auth token:', e);
    }
  }

  const res = await fetch('/api/admin/pages/brands', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'draft', draft: payload, ...payload, updatedAt: payload.updatedAt }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Error ${res.status} al guardar borrador de Marcas`);
  }

  return payload;
}

export async function publishBrandsConfig(config, user = null) {
  const payload = {
    ...DEFAULT_BRANDS_CONFIG,
    ...config,
    updatedAt: new Date().toISOString(),
    publishedAt: new Date().toISOString(),
    updatedBy: user?.email || 'admin',
  };

  if (payload.brandBackgrounds) {
    saveCachedBrandBackgrounds(payload.brandBackgrounds);
  }

  if (isDevMode()) {
    const existing = devAdapter.getDoc('pages', 'brands') || {};
    devAdapter.setDoc('pages', 'brands', {
      ...existing,
      id: 'brands',
      draft: payload,
      published: payload,
      updatedAt: payload.updatedAt,
      publishedAt: payload.publishedAt,
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('brands_page_published', { detail: payload }));
    }
    return payload;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn('[brandsPage] Warning getting auth token:', e);
    }
  }

  const res = await fetch('/api/admin/pages/brands', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'publish',
      draft: payload,
      published: payload,
      ...payload,
      updatedAt: payload.updatedAt,
      publishedAt: payload.publishedAt,
    }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Error ${res.status} al publicar Marcas`);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('brands_page_published', { detail: payload }));
  }

  return payload;
}
