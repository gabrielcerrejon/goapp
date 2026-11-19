import { db, auth } from '@/lib/firebase/client';
import { 
  collection, 
  addDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  serverTimestamp, 
  getDocs, 
  getDoc, 
  query, 
  where, 
  limit,
  collectionGroup,
  updateDoc 
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { DEFAULT_PRODUCTS } from '@/services/products';
import { isDevMode } from '@/lib/dev/isDevMode';
import defaultStoreConfig from '@/config/store.config';

export { isDevMode };

function getDevRevCol(productId) {
  return 'reviews_' + productId;
}

function getTrackedProducts() {
  if (isDevMode()) {
    const stored = devAdapter.getCollectionArray('products');
    if (stored && stored.length > 0) return stored;
  }
  return [];
}

/**
 * Verifica si un usuario ha realizado un pedido en la base de datos
 * que contenga el UID del producto específico.
 * 
 * Funciona de forma 100% intrínseca con Cloud Firestore usando solo las credenciales
 * de .env.local, garantizando total portabilidad entre proyectos.
 * 
 * @param {string|Object} userOrUid - Objeto de usuario o UID de Firebase Auth
 * @param {string} productId - ID / UID del producto en Firestore
 * @param {string} [orderId] - ID opcional de pedido específico
 * @returns {Promise<boolean>}
 */
export async function checkUserHasPurchasedProduct(userOrUid, productId, orderId = null) {
  if (!productId) return false;

  const targetUid = typeof userOrUid === 'string' 
    ? userOrUid 
    : userOrUid?.uid || (typeof window !== 'undefined' ? auth?.currentUser?.uid : null);

  const targetEmail = typeof userOrUid === 'object' 
    ? userOrUid?.email || (typeof window !== 'undefined' ? auth?.currentUser?.email : null)
    : (typeof window !== 'undefined' ? auth?.currentUser?.email : null);

  if (!targetUid && !targetEmail) return false;

  // 1. Si estamos en modo de desarrollo local simulado
  if (isDevMode()) {
    const orders = devAdapter.getCollectionArray('orders') || [];
    return orders.some(o => {
      if (orderId && o.id !== orderId) return false;
      const matchesUser = (targetUid && o.uid === targetUid) || 
                          (targetEmail && (
                            o.shippingAddress?.email?.toLowerCase() === targetEmail.toLowerCase() || 
                            o.customer?.email?.toLowerCase() === targetEmail.toLowerCase()
                          ));
      if (!matchesUser) return false;
      if (o.status === 'cancelled') return false;
      return Array.isArray(o.items) && o.items.some(item => 
        item.productId === productId || item.id === productId
      );
    });
  }

  // 2. Si se proporciona un orderId específico, verificar ese pedido primero en Firestore
  if (orderId && db) {
    try {
      const orderRef = doc(db, 'orders', orderId);
      const orderSnap = await getDoc(orderRef);
      if (orderSnap.exists()) {
        const o = orderSnap.data();
        const matchesUser = (targetUid && o.uid === targetUid) || 
                            (targetEmail && (
                              o.shippingAddress?.email?.toLowerCase() === targetEmail.toLowerCase() || 
                              o.customer?.email?.toLowerCase() === targetEmail.toLowerCase()
                            ));
        if (matchesUser && o.status !== 'cancelled') {
          const hasProduct = Array.isArray(o.items) && o.items.some(item => 
            item.productId === productId || item.id === productId
          );
          if (hasProduct) return true;
        }
      }
    } catch (e) {
      console.warn('[checkUserHasPurchasedProduct] Error al verificar pedido específico:', e.message);
    }
  }

  // 3. Consulta de pedidos del usuario en Cloud Firestore por UID
  if (db && targetUid) {
    try {
      const q = query(
        collection(db, 'orders'),
        where('uid', '==', targetUid),
        limit(10)
      );
      const snapshot = await getDocs(q);
      const hasPurchased = snapshot.docs.some(docSnap => {
        const order = docSnap.data();
        if (order.status === 'cancelled') return false;
        return Array.isArray(order.items) && order.items.some(item => 
          item.productId === productId || item.id === productId
        );
      });
      if (hasPurchased) return true;
    } catch (err) {
      console.warn('[checkUserHasPurchasedProduct] Error en consulta client Firestore de pedidos:', err.message);
    }
  }

  // 4. Fallback o verificación mediante Endpoint Servidor si el cliente no pudo resolverlo
  // (útil para pedidos realizados por email o si la regla cliente está restringida)
  try {
    const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
    let token = null;
    if (currentUser && typeof currentUser.getIdToken === 'function') {
      token = await currentUser.getIdToken();
    }
    const params = new URLSearchParams({ productId });
    if (orderId) params.append('orderId', orderId);

    const res = await fetch(`/api/user/orders/verify-purchase?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) {
      const data = await res.json();
      return Boolean(data.hasPurchased);
    }
  } catch (apiErr) {
    // Silencioso
  }

  return false;
}

/**
 * Escucha en tiempo real las reseñas auténticas asociadas a una prenda.
 * Inicia vacía ([]) sin reseñas inventadas.
 */
export function getReviewsRealtime(productId, callback, onError) {
  if (isDevMode()) {
    const col = getDevRevCol(productId);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      // Orden cronológico inverso (más recientes primero)
      const sorted = [...items].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      callback(sorted);
    };
    fetchAndCall();
    return devAdapter.subscribe(col, fetchAndCall);
  }

  let active = true;

  // 1. Cargar inmediatamente desde la API pública /api/reviews para renderizado instantáneo
  fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!active) return;
      if (data && Array.isArray(data.reviews)) {
        callback(data.reviews);
      }
    })
    .catch((fetchErr) => {
      console.warn('[getReviewsRealtime] API fetch notice:', fetchErr.message);
    });

  if (!db) {
    return () => {
      active = false;
    };
  }

  // 2. Suscribirse a cambios en tiempo real vía Firestore onSnapshot
  let unsubFirestore = null;
  try {
    const q = query(collection(db, 'products', productId, 'reviews'), limit(50));
    unsubFirestore = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const reviews = snapshot.docs.map((doc) => {
          const data = doc.data();
          let createdAtMs = Date.now();
          const cVal = data.createdAt;
          if (cVal?.toMillis) createdAtMs = cVal.toMillis();
          else if (cVal?._seconds) createdAtMs = cVal._seconds * 1000;
          else if (typeof cVal === 'number') createdAtMs = cVal;

          let repliedAtMs = null;
          const rVal = data.repliedAt;
          if (rVal?.toMillis) repliedAtMs = rVal.toMillis();
          else if (rVal?._seconds) repliedAtMs = rVal._seconds * 1000;
          else if (typeof rVal === 'number') repliedAtMs = rVal;

          return {
            id: doc.id,
            ...data,
            productId: data.productId || productId,
            createdAt: createdAtMs,
            repliedAt: repliedAtMs,
            authorPhoto: data.authorPhoto || data.avatarUrl || null,
          };
        });
        reviews.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (reviews.length > 0) {
          callback(reviews);
        }
      },
      (error) => {
        if (active && typeof onError === 'function') onError(error);
      }
    );
  } catch (err) {
    if (active && typeof onError === 'function') onError(err);
  }

  return () => {
    active = false;
    if (typeof unsubFirestore === 'function') unsubFirestore();
  };
}

/**
 * Añade una reseña de cliente real y actualiza de inmediato
 * la media de estrellas y el contador de reseñas en el producto.
 * 
 * verifiedPurchase nunca se marca automáticamente: se verifica contra los pedidos
 * existentes en la base de datos que contengan el UID del producto.
 */
export async function addReview(productId, reviewData, user = null) {
  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);

  // 1. Intentar persistir mediante el endpoint de servidor /api/reviews (soporta invitados, compradores y no compradores)
  try {
    let token = null;
    if (effectiveUser && typeof effectiveUser.getIdToken === 'function') {
      token = await effectiveUser.getIdToken();
    }
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        productId,
        ...reviewData,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.review) {
        return data.review;
      }
    }
  } catch (apiErr) {
    console.warn('[addReview] Server API notice:', apiErr.message);
  }

  // 2. Fallback a cliente Firestore
  const isVerifiedPurchase = await checkUserHasPurchasedProduct(
    effectiveUser,
    productId,
    reviewData?.orderId || null
  );

  let authorPhoto = reviewData.authorPhoto || reviewData.avatarUrl || effectiveUser?.photoURL || null;
  if (!authorPhoto && effectiveUser?.uid && db) {
    try {
      const uSnap = await getDoc(doc(db, 'users', effectiveUser.uid));
      if (uSnap.exists()) {
        authorPhoto = uSnap.data().avatarUrl || uSnap.data().photoURL || null;
      }
    } catch (e) {
      // ignore
    }
  }

  const newReview = {
    ...reviewData,
    productId,
    userId: effectiveUser?.uid || null,
    authorPhoto: authorPhoto || null,
    rating: Math.min(5, Math.max(1, Math.round(Number(reviewData.rating) || 5))),
    authorName: (reviewData.authorName || effectiveUser?.displayName || 'Cliente').trim().substring(0, 50),
    comment: (reviewData.comment || '').trim().substring(0, 500),
    deliveryExperience: reviewData.deliveryExperience || '',
    verifiedPurchase: Boolean(isVerifiedPurchase),
    createdAt: Date.now(),
    adminReply: null,
    repliedAt: null,
    adminAuthor: null,
  };

  if (isDevMode()) {
    const col = getDevRevCol(productId);
    const id = 'rev-' + Math.random().toString(36).substr(2, 9);
    const createdDoc = devAdapter.setDoc(col, id, { ...newReview, id });

    // Recalcular métricas en el producto correspondiente
    const all = devAdapter.getCollectionArray(col);
    const totalCount = all.length;
    const avgRating = totalCount > 0 
      ? Number((all.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / totalCount).toFixed(1))
      : 0;

    const prod = devAdapter.getDoc('products', productId);
    if (prod) {
      devAdapter.setDoc('products', productId, {
        ...prod,
        rating: avgRating,
        reviewCount: totalCount,
      });
    }

    return createdDoc;
  }

  if (!db) return newReview;

  try {
    const colRef = collection(db, 'products', productId, 'reviews');
    const res = await addDoc(colRef, {
      ...newReview,
      createdAt: serverTimestamp()
    });

    try {
      const snapshot = await getDocs(colRef);
      const reviews = snapshot.docs.map(d => d.data());
      const totalCount = reviews.length;
      const avgRating = totalCount > 0
        ? Number((reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / totalCount).toFixed(1))
        : 0;

      const prodRef = doc(db, 'products', productId);
      await updateDoc(prodRef, {
        rating: avgRating,
        reviewCount: totalCount,
      });
    } catch (err) {
      console.warn('[addReview] Error al recalcular rating en producto:', err);
    }

    return { ...newReview, id: res.id };
  } catch (clientErr) {
    console.warn('[addReview] Client Firestore fallback error:', clientErr.message);
    return newReview;
  }
}

/**
 * El administrador de la tienda responde a una reseña de una prenda.
 */
export async function replyToReview(productId, reviewId, replyText, adminAuthor = '') {
  const cleanReply = (replyText || '').trim();
  if (!cleanReply) return null;

  const defaultAuthor = defaultStoreConfig?.storeName || 'Puro Reset';
  const effectiveAuthor = (adminAuthor || defaultAuthor).trim();

  if (isDevMode()) {
    const col = getDevRevCol(productId);
    const rev = devAdapter.getDoc(col, reviewId);
    if (rev) {
      const updated = {
        ...rev,
        adminReply: cleanReply,
        repliedAt: Date.now(),
        adminAuthor: effectiveAuthor,
      };
      devAdapter.setDoc(col, reviewId, updated);
      return updated;
    }
    return null;
  }

  // 1. Intentar persistir mediante endpoint administrativo de servidor
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch('/api/admin/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        action: 'reply',
        productId,
        reviewId,
        replyText: cleanReply,
        adminAuthor: effectiveAuthor,
      }),
    });
    if (res.ok) {
      return { id: reviewId, adminReply: cleanReply, adminAuthor: effectiveAuthor };
    }
  } catch (apiErr) {
    console.warn('[replyToReview] Server endpoint notice:', apiErr.message);
  }

  // 2. Fallback a cliente Firestore
  if (!db) return null;
  const docRef = doc(db, 'products', productId, 'reviews', reviewId);
  await updateDoc(docRef, {
    adminReply: cleanReply,
    repliedAt: serverTimestamp(),
    adminAuthor: effectiveAuthor,
  });
  return { id: reviewId, adminReply: cleanReply, adminAuthor: effectiveAuthor };
}

/**
 * Elimina la respuesta del administrador en una reseña.
 */
export async function deleteAdminReply(productId, reviewId) {
  if (isDevMode()) {
    const col = getDevRevCol(productId);
    const rev = devAdapter.getDoc(col, reviewId);
    if (rev) {
      const updated = { ...rev };
      delete updated.adminReply;
      delete updated.repliedAt;
      delete updated.adminAuthor;
      devAdapter.setDoc(col, reviewId, updated);
      return updated;
    }
    return null;
  }

  // 1. Intentar endpoint de servidor
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch('/api/admin/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        action: 'delete-reply',
        productId,
        reviewId,
      }),
    });
    if (res.ok) return true;
  } catch (apiErr) {
    console.warn('[deleteAdminReply] Server endpoint notice:', apiErr.message);
  }

  // 2. Fallback a cliente Firestore
  if (!db) return null;
  const { deleteField } = await import('firebase/firestore');
  const docRef = doc(db, 'products', productId, 'reviews', reviewId);
  await updateDoc(docRef, {
    adminReply: deleteField(),
    repliedAt: deleteField(),
    adminAuthor: deleteField(),
  });
  return true;
}

/**
 * Elimina una reseña y recalcula el rating del producto si aún existe.
 */
export async function deleteReview(productId, reviewId) {
  if (isDevMode()) {
    let col = productId ? getDevRevCol(productId) : null;
    if (col) {
      devAdapter.deleteDoc(col, reviewId);
    }

    // Limpiar también en cualquier otra colección de reseñas huérfanas en dev_db
    const store = devAdapter.getStore();
    if (store) {
      Object.keys(store).forEach(k => {
        if (k.startsWith('reviews_') || k === 'reviews') {
          if (store[k] && (store[k][reviewId] || Object.values(store[k]).some(item => item?.id === reviewId))) {
            devAdapter.deleteDoc(k, reviewId);
          }
        }
      });
    }

    // Recalcular métricas si el producto aún existe en catálogo
    if (productId) {
      const col = getDevRevCol(productId);
      const remaining = devAdapter.getCollectionArray(col);
      const totalCount = remaining.length;
      const avgRating = totalCount > 0
        ? Number((remaining.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / totalCount).toFixed(1))
        : 0;

      const prod = devAdapter.getDoc('products', productId);
      if (prod) {
        devAdapter.setDoc('products', productId, {
          ...prod,
          rating: avgRating,
          reviewCount: totalCount,
        });
      }
    }
    return true;
  }

  // 1. Intentar endpoint de servidor con privilegios admin
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch('/api/admin/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        action: 'delete-review',
        productId,
        reviewId,
      }),
    });
    if (res.ok) return true;
  } catch (apiErr) {
    console.warn('[deleteReview] Server endpoint notice:', apiErr.message);
  }

  // 2. Fallback a cliente Firestore
  if (!db) return true;
  if (productId) {
    try {
      const docRef = doc(db, 'products', productId, 'reviews', reviewId);
      await deleteDoc(docRef);
    } catch (delErr) {
      console.warn('[deleteReview] Client delete doc notice:', delErr.message);
    }

    try {
      const colRef = collection(db, 'products', productId, 'reviews');
      const snapshot = await getDocs(colRef);
      const remaining = snapshot.docs.map(d => d.data());
      const totalCount = remaining.length;
      const avgRating = totalCount > 0
        ? Number((remaining.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / totalCount).toFixed(1))
        : 0;

      const prodRef = doc(db, 'products', productId);
      const prodSnap = await getDoc(prodRef);
      if (prodSnap.exists()) {
        await updateDoc(prodRef, {
          rating: avgRating,
          reviewCount: totalCount,
        });
      }
    } catch (err) {
      console.warn('[deleteReview] Error recalculating rating (product might not exist):', err.message);
    }
  }
  return true;
}

/**
 * Obtiene las reseñas de un producto dado.
 */
export async function getReviewsByProductId(productId) {
  if (isDevMode()) {
    return devAdapter.getCollectionArray(getDevRevCol(productId));
  }
  if (!db) return [];
  const q = query(collection(db, 'products', productId, 'reviews'), limit(50));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

/**
 * Asocia las reseñas reales con los datos actuales del producto y su categoría.
 */
export function enrichReviewsWithProducts(reviews, prods) {
  const prodMap = new Map((prods || []).map(p => [p.id, p]));
  return reviews.map(rev => {
    const prod = prodMap.get(rev.productId);
    return {
      ...rev,
      productName: prod?.name || rev.productName || 'Producto no disponible',
      productSlug: prod?.slug || rev.productSlug || '',
      productImage: prod?.images?.[0] || rev.productImage || '',
      productPrice: typeof prod?.price === 'number' ? prod.price : (rev.productPrice || 0),
      categoryId: prod?.categoryId || rev.categoryId || '',
      categoryName: prod?.category || rev.categoryName || 'Catálogo',
    };
  });
}

/**
 * Obtiene todas las reseñas reales emitidas en la tienda.
 */
export async function getAllReviews() {
  if (isDevMode()) {
    const prods = getTrackedProducts();
    const store = devAdapter.getStore();
    const reviewCols = new Set(prods.map(p => getDevRevCol(p.id)));
    if (store) {
      Object.keys(store).forEach(k => {
        if (k.startsWith('reviews_') || k === 'reviews') {
          reviewCols.add(k);
        }
      });
    }

    let all = [];
    reviewCols.forEach(col => {
      const revs = devAdapter.getCollectionArray(col);
      if (Array.isArray(revs)) {
        const pidFromCol = col.startsWith('reviews_') ? col.replace('reviews_', '') : '';
        all = all.concat(revs.map(r => ({
          ...r,
          productId: r.productId || pidFromCol
        })));
      }
    });
    const enriched = enrichReviewsWithProducts(all, prods);
    return enriched.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  // 1. Intentar endpoint público /api/reviews
  try {
    const res = await fetch('/api/reviews');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.reviews) && data.reviews.length > 0) {
        return data.reviews;
      }
    }
  } catch (apiErr) {
    console.warn('[getAllReviews] Public API notice:', apiErr.message);
  }

  // 2. Intentar endpoint de administración del servidor
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch('/api/admin/reviews', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.reviews)) {
        return data.reviews;
      }
    }
  } catch (apiErr) {
    console.warn('[getAllReviews] Server API fallback:', apiErr.message);
  }

  // 3. Fallback a collectionGroup en Firestore Client
  if (!db) return [];
  try {
    const q = query(collectionGroup(db, 'reviews'), limit(100));
    const snapshot = await getDocs(q);
    const raw = snapshot.docs.map(d => {
      const parentProdId = d.ref.parent?.parent?.id;
      return { id: d.id, ...d.data(), productId: d.data().productId || parentProdId || '' };
    });
    return raw.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch (e) {
    return [];
  }
}

/**
 * Suscripción reactiva en tiempo real a todas las reseñas reales de la tienda.
 * Para el panel de administración (/admin/reviews) y escaparate de reviews (/reviews).
 */
export function getAllReviewsRealtime(callback, user = null) {
  if (isDevMode()) {
    const prods = getTrackedProducts();
    const getCols = () => {
      const set = new Set(prods.map(p => getDevRevCol(p.id)));
      const store = devAdapter.getStore();
      if (store) {
        Object.keys(store).forEach(k => {
          if (k.startsWith('reviews_') || k === 'reviews') {
            set.add(k);
          }
        });
      }
      return Array.from(set);
    };

    const fetchAll = () => {
      let all = [];
      const cols = getCols();
      cols.forEach(col => {
        const revs = devAdapter.getCollectionArray(col);
        if (Array.isArray(revs)) {
          const pidFromCol = col.startsWith('reviews_') ? col.replace('reviews_', '') : '';
          all = all.concat(revs.map(r => ({
            ...r,
            productId: r.productId || pidFromCol
          })));
        }
      });
      const enriched = enrichReviewsWithProducts(all, prods);
      callback(enriched.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    };

    fetchAll();
    const cols = getCols();
    const unsubs = cols.map(col => devAdapter.subscribe(col, fetchAll));
    return () => unsubs.forEach(u => u());
  }

  let isUnsubscribed = false;
  let firestoreUnsub = null;
  let hasServerLoaded = false;

  // Cargar inmediatamente desde API (soporta storefront público y panel de administración)
  const loadFromServer = async () => {
    try {
      const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
      const token = effectiveUser && typeof effectiveUser.getIdToken === 'function' ? await effectiveUser.getIdToken() : null;

      // 1. Intentar primero con la API de administración si hay usuario autenticado
      if (token) {
        try {
          const adminRes = await fetch('/api/admin/reviews', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (adminRes.ok && !isUnsubscribed) {
            const data = await adminRes.json();
            if (Array.isArray(data.reviews)) {
              hasServerLoaded = true;
              callback(data.reviews);
              return;
            }
          }
        } catch {}
      }

      // 2. Cargar desde la API pública /api/reviews
      const pubRes = await fetch('/api/reviews');
      if (pubRes.ok && !isUnsubscribed) {
        const pubData = await pubRes.json();
        if (Array.isArray(pubData.reviews)) {
          hasServerLoaded = true;
          callback(pubData.reviews);
        }
      }
    } catch (err) {
      console.warn('[getAllReviewsRealtime] Server fetch notice:', err.message);
    }
  };

  loadFromServer();

  if (!db) {
    return () => { isUnsubscribed = true; };
  }

  // Suscribirse a cambios en tiempo real vía collectionGroup o colección reviews
  try {
    const q = query(collectionGroup(db, 'reviews'), limit(100));
    firestoreUnsub = onSnapshot(q, (snapshot) => {
      if (isUnsubscribed) return;
      const raw = snapshot.docs.map(d => {
        const parentProdId = d.ref.parent?.parent?.id;
        const pid = d.data().productId || parentProdId || '';

        let createdAtMs = Date.now();
        const cVal = d.data().createdAt;
        if (cVal?.toMillis) createdAtMs = cVal.toMillis();
        else if (cVal?._seconds) createdAtMs = cVal._seconds * 1000;
        else if (typeof cVal === 'number') createdAtMs = cVal;

        let repliedAtMs = null;
        const rVal = d.data().repliedAt;
        if (rVal?.toMillis) repliedAtMs = rVal.toMillis();
        else if (rVal?._seconds) repliedAtMs = rVal._seconds * 1000;
        else if (typeof rVal === 'number') repliedAtMs = rVal;

        return { 
          id: d.id, 
          ...d.data(), 
          productId: pid,
          createdAt: createdAtMs,
          repliedAt: repliedAtMs,
        };
      });

      if (raw.length > 0) {
        callback(raw.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
      } else if (!hasServerLoaded) {
        loadFromServer();
      }
    }, (err) => {
      console.warn('[getAllReviewsRealtime] Firestore listener notice:', err.message);
      if (!hasServerLoaded) {
        loadFromServer();
      }
    });
  } catch (err) {
    console.warn('[getAllReviewsRealtime] Init error:', err.message);
    if (!hasServerLoaded) {
      loadFromServer();
    }
  }

  return () => {
    isUnsubscribed = true;
    if (typeof firestoreUnsub === 'function') firestoreUnsub();
  };
}

/**
 * Permite purgar las reseñas reales para mantenimiento o reseteo limpio.
 */
export function clearAllStoreReviews() {
  if (isDevMode()) {
    devAdapter.clearAllReviews();
  }
}
