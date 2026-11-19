import { db, auth } from '@/lib/firebase/client';
import { collection, query, limit, doc, getDoc, getDocs, onSnapshot } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

function getDevVarCol(productId) {
  return 'variants_' + productId;
}

export function getVariantsRealtime(productId, callback) {
  if (isDevMode()) {
    const col = getDevVarCol(productId);
    const fetchAndCall = () => callback(devAdapter.getCollectionArray(col));
    fetchAndCall();
    return devAdapter.subscribe(col, fetchAndCall);
  }
  if (!db || !productId) { if (typeof callback === 'function') callback([]); return () => {}; }
  let active = true;
  getVariantsByProductId(productId)
    .then((vars) => {
      if (active) callback(vars);
    })
    .catch(() => {
      if (active) callback([]);
    });
  return () => {
    active = false;
  };
}

export async function getVariantById(productId, variantId) {
  if (isDevMode()) {
    return devAdapter.getDoc(getDevVarCol(productId), variantId);
  }
  const docRef = doc(db, 'products', productId, 'variants', variantId);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) return null;
  return { id: docSnap.id, ...docSnap.data() };
}

export async function getVariantsByProductId(productId) {
  if (isDevMode()) {
    return devAdapter.getCollectionArray(getDevVarCol(productId));
  }
  if (!db || !productId) return [];
  try {
    const snapshot = await getDocs(query(collection(db, 'products', productId, 'variants'), limit(50)));
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (err) {
    console.warn('Variants subcollection read notice:', err.message);
    return [];
  }
}

export async function saveVariant(productId, variantId, data, user) {
  if (isDevMode(user)) {
    const col = getDevVarCol(productId);
    const saved = variantId ? devAdapter.setDoc(col, variantId, data) : devAdapter.addDoc(col, data);
    
    // Ensure parent product has hasVariants: true
    const prod = devAdapter.getDoc('products', productId);
    if (prod && !prod.hasVariants) {
      devAdapter.setDoc('products', productId, { ...prod, hasVariants: true });
    }
    return saved;
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const method = variantId ? 'PUT' : 'POST';
  
  const res = await fetch('/api/admin/variants', {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ productId, variantId, ...data })
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to save variant');
  }
  const json = await res.json();
  return json.variant || json;
}

export async function deleteVariant(productId, variantId, user) {
  if (isDevMode(user)) {
    return devAdapter.deleteDoc(getDevVarCol(productId), variantId);
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/variants', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ productId, variantId })
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to delete variant');
  }
  return true;
}
