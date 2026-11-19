import { db } from '@/lib/firebase/client';
import { collection, query, limit, doc, setDoc, deleteDoc, getDoc, getDocs, serverTimestamp } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

function getDevWishCol(uid) {
  return `wishlist_${uid}`;
}

export function getWishlistRealtime(uid, callback, onError) {
  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  if (isDevMode()) {
    const col = getDevWishCol(uid);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      callback(items);
    };
    fetchAndCall();
    return devAdapter.subscribe(col, fetchAndCall);
  }
  if (!db) { if (typeof callback === 'function') callback([]); return () => {}; }
  let active = true;
  const fetchWishlist = () => {
    const q = query(collection(db, 'users', uid, 'wishlist'), limit(50));
    getDocs(q)
      .then((snapshot) => {
        if (!active) return;
        callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      })
      .catch((error) => {
        if (active && typeof onError === 'function') onError(error);
      });
  };

  fetchWishlist();

  const handleUpdate = () => {
    if (active) fetchWishlist();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('wishlist_updated', handleUpdate);
  }

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('wishlist_updated', handleUpdate);
    }
  };
}

export async function addToWishlist(uid, productId) {
  if (!uid || uid === 'guest') return;
  if (isDevMode()) {
    const col = getDevWishCol(uid);
    return devAdapter.setDoc(col, productId, { productId, createdAt: Date.now() });
  }
  if (!db) return;
  const docRef = doc(db, 'users', uid, 'wishlist', productId);
  await setDoc(docRef, {
    createdAt: serverTimestamp()
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('wishlist_updated'));
  }
}

export async function removeFromWishlist(uid, productId) {
  if (!uid || uid === 'guest') return;
  if (isDevMode()) {
    const col = getDevWishCol(uid);
    return devAdapter.deleteDoc(col, productId);
  }
  if (!db) return;
  const docRef = doc(db, 'users', uid, 'wishlist', productId);
  await deleteDoc(docRef);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('wishlist_updated'));
  }
}

export async function isInWishlist(uid, productId) {
  if (!uid || uid === 'guest') return false;
  if (isDevMode()) {
    const col = getDevWishCol(uid);
    const doc = devAdapter.getDoc(col, productId);
    return !!doc;
  }
  if (!db) return false;
  const docRef = doc(db, 'users', uid, 'wishlist', productId);
  const docSnap = await getDoc(docRef);
  return docSnap.exists();
}
