import { db, auth } from '@/lib/firebase/client';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  where,
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export const DEFAULT_CATEGORIES = [
  {
    id: 'cat_ropa',
    name: 'Ropa',
    slug: 'ropa',
    description: 'Colección textil oficial Puro Reset: camisetas, hoodies y pantalones urbanos.',
    image:
      'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1000&q=85',
    active: true,
    order: 1,
  },
  {
    id: 'cat_calzado',
    name: 'Calzado',
    slug: 'calzado',
    description: 'Zapatillas y calzado urbano de edición selecta.',
    image:
      'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=1000&q=85',
    active: true,
    order: 2,
  },
  {
    id: 'cat_accesorios',
    name: 'Accesorios',
    slug: 'accesorios',
    description: 'Gorras, bolsos y complementos esenciales Puro Reset.',
    image:
      'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1000&q=85',
    active: true,
    order: 3,
  },
];

let sharedCategoriesCache = null;
let sharedCategoriesTimestamp = 0;
let sharedCategoriesInFlight = null;
const CATEGORIES_TTL_MS = 60 * 60 * 1000; // 1 hora en memoria de cliente
const categoriesSubscribers = new Set();

function notifyCategoriesSubscribers(list) {
  categoriesSubscribers.forEach((cb) => {
    try {
      cb(list);
    } catch {}
  });
}

async function fetchSharedCategories(forceRefresh = false) {
  const now = Date.now();
  if (
    !forceRefresh &&
    Array.isArray(sharedCategoriesCache) &&
    now - sharedCategoriesTimestamp < CATEGORIES_TTL_MS
  ) {
    return sharedCategoriesCache;
  }

  if (!forceRefresh && sharedCategoriesInFlight) {
    return sharedCategoriesInFlight;
  }

  sharedCategoriesInFlight = (async () => {
    try {
      if (typeof window !== 'undefined') {
        const url = forceRefresh ? `/api/categories?t=${Date.now()}` : '/api/categories';
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.categories)) {
            const active = data.categories.filter((c) => c.active !== false);
            sharedCategoriesCache = active;
            sharedCategoriesTimestamp = Date.now();
            notifyCategoriesSubscribers(active);
            return active;
          }
        }
      }
    } catch {
      // Fallback silencioso
    } finally {
      sharedCategoriesInFlight = null;
    }
    return sharedCategoriesCache || DEFAULT_CATEGORIES.filter((c) => c.active !== false);
  })();

  return sharedCategoriesInFlight;
}

if (typeof window !== 'undefined') {
  window.addEventListener('categories_updated', () => {
    sharedCategoriesTimestamp = 0;
    fetchSharedCategories(true).catch(() => {});
  });
}

export async function getCategories() {
  if (isDevMode()) {
    const items = devAdapter
      .getCollectionArray('categories')
      .filter((c) => c.active !== false)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    return items.length > 0 ? items : DEFAULT_CATEGORIES.filter((c) => c.active !== false);
  }
  return fetchSharedCategories(false);
}

export async function getCategoryBySlug(slug) {
  if (isDevMode()) {
    const items = devAdapter.getCollectionArray('categories');
    return items.find((c) => c.slug === slug) || null;
  }
  const list = await fetchSharedCategories(false);
  const found = (list || []).find((c) => c.slug === slug || c.id === slug);
  if (found) return found;

  if (!db) return null;
  const q = query(collection(db, 'categories'), where('slug', '==', slug), limit(1));
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
}

export async function getCategoryById(id) {
  if (isDevMode()) {
    return devAdapter.getDoc('categories', id);
  }
  const list = await fetchSharedCategories(false);
  const found = (list || []).find((c) => c.id === id);
  if (found) return found;

  if (!db) return null;
  const docRef = doc(db, 'categories', id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) return null;
  return { id: docSnap.id, ...docSnap.data() };
}

export function getCategoriesRealtime(callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const items = devAdapter
        .getCollectionArray('categories')
        .filter((c) => c.active !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      callback(items || []);
    };
    fetchAndCall();
    return devAdapter.subscribe('categories', fetchAndCall);
  }

  categoriesSubscribers.add(callback);

  if (Array.isArray(sharedCategoriesCache)) {
    callback(sharedCategoriesCache);
  }

  fetchSharedCategories(false)
    .then((list) => {
      if (categoriesSubscribers.has(callback)) {
        callback(list);
      }
    })
    .catch((err) => {
      if (typeof onError === 'function') onError(err);
    });

  return () => {
    categoriesSubscribers.delete(callback);
  };
}

let cachedAdminCategories = null;
let lastCategoriesFetchTime = 0;

export async function getAdminCategories(user, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedAdminCategories && now - lastCategoriesFetchTime < 30000) {
    return cachedAdminCategories;
  }

  if (isDevMode(user)) {
    cachedAdminCategories = devAdapter
      .getCollectionArray('categories')
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    lastCategoriesFetchTime = now;
    return cachedAdminCategories;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/categories', {
        headers: { Authorization: 'Bearer ' + token },
      });
      if (res.ok) {
        const data = await res.json();
        cachedAdminCategories = data.categories || [];
        lastCategoriesFetchTime = now;
        return cachedAdminCategories;
      }
    } catch (e) {
      console.warn('API getAdminCategories error, falling back to public endpoint:', e.message);
    }
  }
  try {
    const res = await fetch('/api/categories');
    if (res.ok) {
      const data = await res.json();
      cachedAdminCategories = data.categories || [];
      lastCategoriesFetchTime = now;
      return cachedAdminCategories;
    }
  } catch {}
  return cachedAdminCategories || [];
}

function triggerCategoriesRefresh() {
  cachedAdminCategories = null;
  sharedCategoriesTimestamp = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('categories_updated'));
  }
}

export async function createAdminCategory(data, user) {
  if (isDevMode(user)) {
    const res = devAdapter.addDoc('categories', { ...data, createdAt: Date.now() });
    triggerCategoriesRefresh();
    return res;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Failed to create category');
  }
  const json = await res.json();
  triggerCategoriesRefresh();
  return json.category || json;
}

export async function updateAdminCategory(id, data, user) {
  if (isDevMode(user)) {
    const res = devAdapter.setDoc('categories', id, { ...data, updatedAt: Date.now() });
    triggerCategoriesRefresh();
    return res;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/categories', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ id, ...data }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Failed to update category');
  }
  const json = await res.json();
  triggerCategoriesRefresh();
  return json.category || json;
}

export async function deleteAdminCategory(id, user) {
  if (isDevMode(user)) {
    const res = devAdapter.deleteDoc('categories', id);
    triggerCategoriesRefresh();
    return res;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/categories', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Failed to delete category');
  }
  triggerCategoriesRefresh();
}

export async function reorderAdminCategories(orderedCategories, user) {
  if (isDevMode(user)) {
    orderedCategories.forEach((cat, index) => {
      const id = typeof cat === 'string' ? cat : cat.id;
      if (id) {
        const existing = devAdapter.getDoc('categories', id) || {};
        devAdapter.setDoc('categories', id, { ...existing, order: index, updatedAt: Date.now() });
      }
    });
    triggerCategoriesRefresh();
    return true;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const items = orderedCategories.map((cat, idx) => ({
    id: typeof cat === 'string' ? cat : cat.id,
    order: idx,
  }));
  const res = await fetch('/api/admin/categories', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ items }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Failed to reorder categories');
  }
  triggerCategoriesRefresh();
  return true;
}
