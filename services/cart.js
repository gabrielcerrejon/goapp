import { db } from '@/lib/firebase/client';
import { doc, setDoc, updateDoc, deleteDoc, collection, query, limit, onSnapshot, getDocs, writeBatch, increment, getDoc, runTransaction } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

function getDevCartCol(uid) {
  return `cart_${uid}`;
}

// ─── Helpers para devMode (stock en options[] o variants_) ─────────────────────
function devGetProductStock(productId, optionValue) {
  const p = devAdapter.getDoc('products', productId);
  if (!p) return 99;
  if (p.options && p.options.length > 0 && optionValue) {
    const opt = p.options.find(o => o.value === optionValue);
    return opt ? (opt.stock ?? 99) : 99;
  }
  return p.stock ?? 99;
}

export function devReserveStock(productId, optionValue, qty) {
  const p = devAdapter.getDoc('products', productId);
  if (!p) return;
  if (p.options && p.options.length > 0 && optionValue) {
    const newOptions = p.options.map(opt => {
      if (opt.value === optionValue) {
        const physical = Math.max(0, typeof opt.totalStock === 'number' ? opt.totalStock : (typeof opt.stock === 'number' ? opt.stock : 99));
        const currentReserved = Math.max(0, opt.reservedStock || 0);
        const newReserved = Math.min(physical, currentReserved + qty);
        return {
          ...opt,
          stock: physical, // Stock real físico inmutable por la interacción con la cesta
          totalStock: physical,
          reservedStock: newReserved,
        };
      }
      return opt;
    });
    const totalPhysical = newOptions.reduce((s, o) => s + (o.stock || 0), 0);
    const newReserved = newOptions.reduce((s, o) => s + (o.reservedStock || 0), 0);
    devAdapter.setDoc('products', productId, {
      ...p,
      options: newOptions,
      stock: totalPhysical,
      reservedStock: newReserved,
      totalStock: totalPhysical,
    });
  } else {
    const physical = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 99));
    const currentReserved = Math.max(0, p.reservedStock || 0);
    const newReserved = Math.min(physical, currentReserved + qty);
    devAdapter.setDoc('products', productId, {
      ...p,
      stock: physical,
      totalStock: physical,
      reservedStock: newReserved,
    });
  }
}

export function devReleaseStock(productId, optionValue, qty) {
  const p = devAdapter.getDoc('products', productId);
  if (!p) return;
  if (p.options && p.options.length > 0 && optionValue) {
    const newOptions = p.options.map(opt => {
      if (opt.value === optionValue) {
        const physical = Math.max(0, typeof opt.totalStock === 'number' ? opt.totalStock : (typeof opt.stock === 'number' ? opt.stock : 0));
        const currentReserved = Math.max(0, opt.reservedStock || 0);
        const newReserved = Math.max(0, currentReserved - qty);
        return {
          ...opt,
          stock: physical, // Stock real físico inmutable
          totalStock: physical,
          reservedStock: newReserved,
        };
      }
      return opt;
    });
    const totalPhysical = newOptions.reduce((s, o) => s + (o.stock || 0), 0);
    const newReserved = newOptions.reduce((s, o) => s + (o.reservedStock || 0), 0);
    devAdapter.setDoc('products', productId, {
      ...p,
      options: newOptions,
      stock: totalPhysical,
      reservedStock: newReserved,
      totalStock: totalPhysical,
    });
  } else {
    const physical = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
    const currentReserved = Math.max(0, p.reservedStock || 0);
    const newReserved = Math.max(0, currentReserved - qty);
    devAdapter.setDoc('products', productId, {
      ...p,
      stock: physical,
      totalStock: physical,
      reservedStock: newReserved,
    });
  }
}
// ───────────────────────────────────────────────────────────────────────────────

// Helper para carrito de invitados (guest) en localStorage
const GUEST_CART_KEY = 'guest_cart';

function getGuestCart() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveGuestCart(items) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('guest_cart_updated', { detail: items }));
  } catch (e) {}
}

export function getCartItemsRealtime(uid, callback, onError) {
  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      callback(items);
    };
    fetchAndCall();
    return devAdapter.subscribe(col, fetchAndCall);
  }

  // Carrito de invitados en localStorage
  if (!uid || uid === 'guest') {
    const notifyGuest = () => {
      callback(getGuestCart());
    };
    notifyGuest();
    if (typeof window !== 'undefined') {
      const handler = () => notifyGuest();
      window.addEventListener('guest_cart_updated', handler);
      window.addEventListener('storage', handler);
      return () => {
        window.removeEventListener('guest_cart_updated', handler);
        window.removeEventListener('storage', handler);
      };
    }
    return () => {};
  }

  if (!db) { if (typeof callback === 'function') callback([]); return () => {}; }
  try {
    const q = query(collection(db, 'users', uid, 'cartItems'), limit(50));
    const rawUnsub = onSnapshot(q, (snapshot) => {
      callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      if (typeof onError === 'function') onError(error);
    });
    return () => {
      try {
        if (typeof rawUnsub === 'function') rawUnsub();
      } catch {}
    };
  } catch (err) {
    if (typeof onError === 'function') onError(err);
    return () => {};
  }
}

// Helper para reservar o liberar stock en el backend (Firestore Admin) con timeout ágil
async function requestStockChange(action, productId, optionValue, quantity, variantId) {
  if (typeof window === 'undefined') return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch('/api/cart/stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, productId, optionValue, quantity, variantId }),
      signal: controller.signal,
    }).catch((fetchErr) => {
      clearTimeout(timeoutId);
      console.warn('[requestStockChange] Notice/timeout:', fetchErr?.message);
      return null;
    });
    clearTimeout(timeoutId);

    if (!res) return null;
    const data = await res.json().catch(() => ({}));
    if (res.status === 429) {
      console.warn('[requestStockChange] Rate limit alcanzado (429):', data.error);
      return { rateLimited: true, error: data.error || 'Demasiadas solicitudes. Por favor intente más tarde.' };
    }
    if (!res.ok) {
      throw new Error(data.error || 'Error al actualizar el stock');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('products_updated'));
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') return null;
    console.error('Error en requestStockChange:', err);
    throw err;
  }
}

function sanitizeCartProductData(productData = {}) {
  if (!productData || typeof productData !== 'object') return {};
  const clean = { ...productData };
  // Evitar duplicar el array completo de galería (images[]) o descripciones extensas en cada documento del carrito/pedido
  const primaryImage =
    clean.image ||
    (Array.isArray(clean.images) && clean.images.length > 0 ? clean.images[0] : '');
  delete clean.images;
  delete clean.description;
  delete clean.longDescription;
  if (typeof primaryImage === 'string' && primaryImage.startsWith('data:image/') && primaryImage.length > 15000) {
    // Evitar arrastrar cadenas Base64 pesadas a cartItems / localStorage; el UI resuelve la imagen del catálogo por productId
    clean.image = '';
  } else if (primaryImage) {
    clean.image = primaryImage;
  }
  return clean;
}

export async function addToCart(uid, variantId, productId, quantity = 1, rawProductData = {}) {
  if (
    rawProductData.isCustomOrder || 
    rawProductData.isCustomOrder === 'true' ||
    rawProductData.orderType === 'custom' || 
    rawProductData.orderType === 'bajo_pedido' ||
    rawProductData.orderType === 'custom_order' ||
    rawProductData.bajoPedido === true ||
    rawProductData.bajoPedido === 'true' ||
    (typeof rawProductData.brand === 'string' && rawProductData.brand.trim().toUpperCase() === 'NOXA')
  ) {
    throw new Error('Las prendas bajo pedido deben tramitarse mediante solicitud de encargo.');
  }

  const productData = sanitizeCartProductData(rawProductData);
  // Extraer el valor de opción (talla, color, etc.) para saber qué stock validar y reservar
  const optionValue = productData.options?.[0]?.value || productData.reservedOptionValue || null;

  const now = Date.now();
  const RESERVATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 días de reserva
  const expiresAt = now + RESERVATION_MS;

  const maxAllowedStock = typeof productData.availableStock === 'number'
    ? productData.availableStock
    : typeof productData.stock === 'number'
    ? productData.stock
    : (typeof productData.options?.[0]?.stock === 'number' ? productData.options[0].stock : 99);

  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const existing = devAdapter.getDoc(col, variantId);
    const currentQtyInCart = existing ? (existing.quantity || 0) : 0;
    const finalQty = Math.max(1, Math.min(maxAllowedStock, currentQtyInCart + quantity));
    const diffToReserve = finalQty - currentQtyInCart;

    if (diffToReserve > 0) {
      devReserveStock(productId, optionValue, diffToReserve);
    }

    return devAdapter.setDoc(col, variantId, {
      ...productData,
      productId,
      variantId,
      quantity: finalQty,
      maxStock: maxAllowedStock,
      reservedOptionValue: optionValue,
      selectedForCheckout: existing?.selectedForCheckout !== undefined ? existing.selectedForCheckout : true,
      addedAt: existing?.addedAt || now,
      updatedAt: new Date(now).toISOString(),
      expiresAt: existing?.expiresAt || expiresAt,
    });
  }

  // 1. Si es usuario invitado, guardar en localStorage inmediatamente (0ms) y reservar stock en background
  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    const existingIndex = guestItems.findIndex(i => (i.variantId === variantId || i.id === variantId));
    const currentQty = existingIndex !== -1 ? (guestItems[existingIndex].quantity || 0) : 0;
    const finalQty = Math.max(1, Math.min(maxAllowedStock, currentQty + quantity));
    const diffToReserve = finalQty - currentQty;

    if (diffToReserve > 0) {
      requestStockChange('reserve', productId, optionValue, diffToReserve, variantId).catch(() => {});
    }

    let updated;
    if (existingIndex !== -1) {
      updated = [...guestItems];
      updated[existingIndex] = {
        ...updated[existingIndex],
        ...productData,
        productId,
        variantId,
        quantity: finalQty,
        maxStock: maxAllowedStock,
        reservedOptionValue: optionValue,
        selectedForCheckout: updated[existingIndex].selectedForCheckout !== undefined ? updated[existingIndex].selectedForCheckout : true,
        updatedAt: new Date(now).toISOString(),
      };
    } else {
      updated = [
        ...guestItems,
        {
          id: variantId,
          ...productData,
          productId,
          variantId,
          quantity: finalQty,
          maxStock: maxAllowedStock,
          reservedOptionValue: optionValue,
          selectedForCheckout: true,
          addedAt: now,
          updatedAt: new Date(now).toISOString(),
          expiresAt,
        }
      ];
    }
    saveGuestCart(updated);
    return;
  }

  if (!db) return;

  // 2. Para usuario autenticado: leer documento previo del carrito y reservar stock
  const cartRef = doc(db, 'users', uid, 'cartItems', variantId);
  let existingQty = 0;
  let existingData = null;

  try {
    const cartSnap = await getDoc(cartRef);
    if (cartSnap && cartSnap.exists()) {
      existingData = cartSnap.data();
      existingQty = existingData.quantity || 0;
    }
  } catch (e) {
    console.warn('[addToCart] Error leyendo carrito previo:', e?.message);
  }

  const finalQty = Math.max(1, Math.min(maxAllowedStock, existingQty + quantity));
  const diffToReserve = finalQty - existingQty;

  if (diffToReserve > 0) {
    await requestStockChange('reserve', productId, optionValue, diffToReserve, variantId).catch((err) => {
      if (err && err.message && (err.message.includes('stock') || err.message.includes('Agotado') || err.message.includes('stock útil'))) {
        throw err;
      }
      console.warn('[addToCart] Stock notice:', err?.message);
      return null;
    });
  }

  await setDoc(cartRef, {
    ...productData,
    productId,
    variantId,
    quantity: finalQty,
    maxStock: maxAllowedStock,
    reservedOptionValue: optionValue,
    selectedForCheckout: existingData?.selectedForCheckout !== undefined ? existingData.selectedForCheckout : true,
    addedAt: (existingData?.addedAt) || now,
    updatedAt: new Date(now).toISOString(),
    expiresAt,
  }, { merge: true });
}

export async function updateCartItemQuantity(uid, variantId, quantity) {
  const newQty = Math.max(1, parseInt(quantity, 10) || 1);

  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const existing = devAdapter.getDoc(col, variantId);
    if (existing) {
      const currentQty = existing.quantity || 1;
      const optVal = existing.reservedOptionValue || existing.options?.[0]?.value;
      if (newQty > currentQty) {
        devReserveStock(existing.productId, optVal, newQty - currentQty);
      } else if (newQty < currentQty) {
        devReleaseStock(existing.productId, optVal, currentQty - newQty);
      }
      return devAdapter.setDoc(col, variantId, { ...existing, quantity: newQty });
    }
    return;
  }

  // Obtener ítem previo para saber la diferencia a reservar o liberar
  let previousItem = null;
  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    previousItem = guestItems.find(i => (i.variantId === variantId || i.id === variantId));
  } else if (db) {
    const docRef = doc(db, 'users', uid, 'cartItems', variantId);
    const snap = await getDoc(docRef);
    if (snap.exists()) previousItem = snap.data();
  }

  if (previousItem) {
    const prevQty = previousItem.quantity || 1;
    const optVal = previousItem.reservedOptionValue || previousItem.options?.[0]?.value;
    const pId = previousItem.productId || variantId;

    try {
      if (newQty > prevQty) {
        const stockRes = await requestStockChange('reserve', pId, optVal, newQty - prevQty, variantId);
        if (stockRes?.rateLimited) {
          console.warn('[updateCartItemQuantity] Rate limited');
          return { rateLimited: true, error: stockRes.error };
        }
      } else if (newQty < prevQty) {
        await requestStockChange('release', pId, optVal, prevQty - newQty, variantId).catch(() => {});
      }
    } catch (stockErr) {
      console.warn('[updateCartItemQuantity] Error actualizando reserva de stock:', stockErr?.message);
      return { error: stockErr?.message || 'Error al actualizar stock' };
    }
  }

  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    const updated = guestItems.map(i =>
      (i.variantId === variantId || i.id === variantId) ? { ...i, quantity: newQty } : i
    );
    saveGuestCart(updated);
    return { success: true };
  }

  if (!db) return { success: true };
  const docRef = doc(db, 'users', uid, 'cartItems', variantId);
  await updateDoc(docRef, { quantity: newQty });
  return { success: true };
}

export async function removeFromCart(uid, variantId) {
  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const existing = devAdapter.getDoc(col, variantId);
    if (existing) {
      const optVal = existing.reservedOptionValue || existing.options?.[0]?.value;
      devReleaseStock(existing.productId, optVal, existing.quantity || 1);
    }
    return devAdapter.deleteDoc(col, variantId);
  }

  // Liberar el stock previamente reservado
  let itemToRemove = null;
  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    itemToRemove = guestItems.find(i => (i.variantId === variantId || i.id === variantId));
  } else if (db) {
    const cartRef = doc(db, 'users', uid, 'cartItems', variantId);
    const snap = await getDoc(cartRef);
    if (snap.exists()) itemToRemove = snap.data();
  }

  if (itemToRemove) {
    const optVal = itemToRemove.reservedOptionValue || itemToRemove.options?.[0]?.value;
    const pId = itemToRemove.productId || variantId;
    const qty = itemToRemove.quantity || 1;
    await requestStockChange('release', pId, optVal, qty, variantId).catch(err => {
      console.warn('Advertencia liberando stock:', err);
    });
  }

  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    const updated = guestItems.filter(i => !(i.variantId === variantId || i.id === variantId));
    saveGuestCart(updated);
    return;
  }

  if (!db) return;
  const cartRef = doc(db, 'users', uid, 'cartItems', variantId);
  await deleteDoc(cartRef);
}

export async function clearCart(uid) {
  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const items = devAdapter.getCollectionArray(col);
    items.forEach(item => {
      const optVal = item.reservedOptionValue || item.options?.[0]?.value;
      devReleaseStock(item.productId, optVal, item.quantity || 1);
      devAdapter.deleteDoc(col, item.id);
    });
    return;
  }

  let itemsToRelease = [];
  if (!uid || uid === 'guest') {
    itemsToRelease = getGuestCart();
    saveGuestCart([]);
  } else if (db) {
    const q = query(collection(db, 'users', uid, 'cartItems'), limit(50));
    const snapshot = await getDocs(q);
    const batch = writeBatch(db);
    snapshot.forEach((docSnap) => {
      itemsToRelease.push(docSnap.data());
      batch.delete(docSnap.ref);
    });
    await batch.commit();
  }

  // Liberar el stock de todos los ítems en el backend
  for (const item of itemsToRelease) {
    const optVal = item.reservedOptionValue || item.options?.[0]?.value;
    const pId = item.productId || item.variantId || item.id;
    const qty = item.quantity || 1;
    await requestStockChange('release', pId, optVal, qty, item.variantId).catch(console.warn);
  }
}

/**
 * Actualiza si un artículo está seleccionado para tramitar el pedido o se queda en la cesta.
 */
export async function updateCartItemSelection(uid, variantId, isSelected) {
  const selected = Boolean(isSelected);

  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const existing = devAdapter.getDoc(col, variantId);
    if (existing) {
      devAdapter.setDoc(col, variantId, { ...existing, selectedForCheckout: selected });
    }
    return;
  }

  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    const updated = guestItems.map(i =>
      (i.variantId === variantId || i.id === variantId) ? { ...i, selectedForCheckout: selected } : i
    );
    saveGuestCart(updated);
    return;
  }

  if (!db) return;
  try {
    const docRef = doc(db, 'users', uid, 'cartItems', variantId);
    await updateDoc(docRef, { selectedForCheckout: selected });
  } catch (err) {
    console.warn('[updateCartItemSelection] Error actualizando selección:', err);
  }
}

/**
 * Selecciona o deselecciona todos los artículos disponibles en la cesta a la vez.
 */
export async function selectAllCartItems(uid, isSelected) {
  const selected = Boolean(isSelected);

  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const items = devAdapter.getCollectionArray(col);
    items.forEach(item => {
      devAdapter.setDoc(col, item.id, { ...item, selectedForCheckout: selected });
    });
    return;
  }

  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    const updated = guestItems.map(i => ({ ...i, selectedForCheckout: selected }));
    saveGuestCart(updated);
    return;
  }

  if (!db) return;
  try {
    const q = query(collection(db, 'users', uid, 'cartItems'), limit(50));
    const snapshot = await getDocs(q);
    const batch = writeBatch(db);
    snapshot.forEach(docSnap => {
      batch.update(docSnap.ref, { selectedForCheckout: selected });
    });
    await batch.commit();
  } catch (err) {
    console.warn('[selectAllCartItems] Error seleccionando todos los ítems:', err);
  }
}

/**
 * Retira del carrito ÚNICAMENTE los artículos que han sido pagados en un pedido,
 * dejando intactos en la cesta todos los artículos que el usuario no seleccionó.
 */
export async function removePurchasedItems(uid, itemIds) {
  if (!Array.isArray(itemIds) || itemIds.length === 0) return;
  const idSet = new Set(itemIds);

  if (isDevMode()) {
    const col = getDevCartCol(uid);
    const items = devAdapter.getCollectionArray(col);
    items.forEach(item => {
      if (idSet.has(item.id) || idSet.has(item.variantId)) {
        devAdapter.deleteDoc(col, item.id);
      }
    });
    return;
  }

  if (!uid || uid === 'guest') {
    const guestItems = getGuestCart();
    const remaining = guestItems.filter(i => !(idSet.has(i.variantId) || idSet.has(i.id)));
    saveGuestCart(remaining);
    return;
  }

  if (!db) return;
  try {
    const batch = writeBatch(db);
    for (const id of itemIds) {
      const docRef = doc(db, 'users', uid, 'cartItems', id);
      batch.delete(docRef);
    }
    await batch.commit();
  } catch (err) {
    console.warn('[removePurchasedItems] Error eliminando artículos pagados:', err);
  }
}


