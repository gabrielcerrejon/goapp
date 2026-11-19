import { db, auth } from '@/lib/firebase/client';
import { collectionGroup, query, where, limit, onSnapshot } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

export function getInventoryRealtime(callback, onError) {
  if (isDevMode()) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  if (!db) { if (typeof callback === 'function') callback([]); return () => {}; }
  const q = query(collectionGroup(db, 'variants'), limit(100));
  return onSnapshot(q, (snapshot) => {
    callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), ref: doc.ref })));
  }, (error) => {
    if (typeof onError === 'function') onError(error);
  });
}

export function getLowStockVariants(threshold, callback, onError) {
  if (isDevMode()) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  if (!db) { if (typeof callback === 'function') callback([]); return () => {}; }
  const q = query(collectionGroup(db, 'variants'), where('stock', '<=', threshold), limit(50));
  return onSnapshot(q, (snapshot) => {
    callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), ref: doc.ref })));
  }, (error) => {
    if (typeof onError === 'function') onError(error);
  });
}

// ADMIN METHODS
export async function getAdminInventory(user) {
  if (isDevMode(user)) {
    const products = devAdapter.getCollectionArray('products');
    let inventory = [];
    for (const p of products) {
      const variants = devAdapter.getCollectionArray('variants_' + p.id);
      if (variants && variants.length > 0) {
        variants.forEach(v => {
          inventory.push({
            id: v.id,
            productId: p.id,
            productName: p.name,
            sku: v.sku || 'N/A',
            name: v.name || v.color || 'Variante',
            stock: typeof v.stock === 'number' ? v.stock : 0,
            price: v.price || p.price || 0,
            isVariant: true
          });
        });
      } else {
        inventory.push({
          id: p.id,
          productId: p.id,
          productName: p.name,
          sku: p.sku || 'N/A',
          name: 'Producto Principal',
          stock: typeof p.stock === 'number' ? p.stock : 0,
          price: p.price || 0,
          isVariant: false
        });
      }
    }
    return inventory;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/inventory', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        return data.inventory || [];
      }
    } catch (e) {
      console.warn('API getAdminInventory warning:', e.message);
    }
  }
  return [];
}

export async function updateAdminInventoryStock(user, productId, payload) {
  if (isDevMode(user)) {
    const p = devAdapter.getDoc('products', productId);
    if (p) {
      const updated = { ...p };
      if (Array.isArray(payload.options)) {
        updated.options = payload.options;
        updated.stock = payload.options.reduce((s, o) => s + (o.stock || 0), 0);
      } else if (payload.stock !== undefined) {
        updated.stock = parseInt(payload.stock, 10) || 0;
      }
      devAdapter.setDoc('products', productId, updated);
    }
    return;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/inventory', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ productId, ...payload })
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to update stock');
  }
}

export async function updateAdminStock(user, productId, variantId, newStock) {
  return updateAdminInventoryStock(user, productId, { variantId, stock: newStock });
}


