import { db, auth } from '@/lib/firebase/client';
import { collection, query, where, orderBy, limit, getDoc, getDocs, doc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

// Identificadores de documentos del sistema dentro de 'promotions'
export const SYSTEM_PROMOTION_DOCS = ['first_order_discount', 'shipping_free'];

// ============================================================================
// 1. CONFIGURACIÓN DE ENVÍO GRATIS (VARIABLE EDITABLE)
// ============================================================================

export const DEFAULT_FREE_SHIPPING_CONFIG = {
  id: 'shipping_free',
  enabled: false,
  minAmount: 0,
  minAmountCents: 0,
  title: '',
  description: '',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_FIRST_ORDER_DISCOUNT = {
  enabled: false,
  percentage: 0,
  code: '',
  title: '',
  description: '',
  stripePromotionCodeId: null,
  stripeCouponId: null,
  connectedToStripe: false,
  updatedAt: new Date().toISOString(),
};

// Limpieza inmediata de cualquier residuo previo en localStorage (conexión directa sin caché)
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('cached_free_shipping_config');
    localStorage.removeItem('cached_first_order_discount');
  } catch (e) {}
}

let inMemoryFreeShipping = { ...DEFAULT_FREE_SHIPPING_CONFIG };
let inMemoryFirstOrder = { ...DEFAULT_FIRST_ORDER_DISCOUNT };
let freeShippingFetchedAt = 0;
let freeShippingInFlight = null;
let firstOrderFetchedAt = 0;
let firstOrderInFlight = null;
const PROMO_CLIENT_TTL_MS = 60_000;

export const FREE_SHIPPING_CACHE_KEY = 'cached_free_shipping_config';

export function getCachedFreeShippingConfig() {
  return inMemoryFreeShipping;
}

export async function getFreeShippingConfig(forceRefresh = false) {
  if (isDevMode()) {
    const saved = devAdapter.getDoc('promotions', 'shipping_free');
    const minAmount = typeof saved?.minAmount === 'number' ? saved.minAmount : DEFAULT_FREE_SHIPPING_CONFIG.minAmount;
    const res = saved
      ? {
          ...DEFAULT_FREE_SHIPPING_CONFIG,
          ...saved,
          minAmount,
          minAmountCents: saved.minAmountCents ?? Math.round(minAmount * 100),
        }
      : DEFAULT_FREE_SHIPPING_CONFIG;

    inMemoryFreeShipping = res;
    return res;
  }

  const now = Date.now();
  if (!forceRefresh && freeShippingFetchedAt > 0 && now - freeShippingFetchedAt < PROMO_CLIENT_TTL_MS) {
    return inMemoryFreeShipping;
  }

  if (!forceRefresh && freeShippingInFlight) {
    return freeShippingInFlight;
  }

  freeShippingInFlight = (async () => {
    try {
      const res = await fetch('/api/promotions/shipping');
      if (res.ok) {
        const payload = await res.json();
        const data = payload?.config || payload || {};
        const minAmount = typeof data.minAmount === 'number' ? data.minAmount : DEFAULT_FREE_SHIPPING_CONFIG.minAmount;
        const config = {
          ...DEFAULT_FREE_SHIPPING_CONFIG,
          ...data,
          id: 'shipping_free',
          minAmount,
          minAmountCents: data.minAmountCents ?? Math.round(minAmount * 100),
        };
        inMemoryFreeShipping = config;
        freeShippingFetchedAt = Date.now();
        return config;
      }
    } catch (err) {
      console.warn('[getFreeShippingConfig] Fetch error:', err.message);
    } finally {
      freeShippingInFlight = null;
    }
    return inMemoryFreeShipping;
  })();

  return freeShippingInFlight;
}

export function subscribeFreeShippingConfig(callback) {
  if (typeof callback !== 'function') return () => {};

  // Llamada inmediata con el estado en memoria para render inicial sin flash
  callback(inMemoryFreeShipping);

  const handleCustomEvent = (e) => {
    if (e.detail) {
      const merged = { ...DEFAULT_FREE_SHIPPING_CONFIG, ...e.detail };
      inMemoryFreeShipping = merged;
      freeShippingFetchedAt = Date.now();
      callback(merged);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('free_shipping_config_updated', handleCustomEvent);
  }

  if (isDevMode()) {
    const fetchAndCall = () => {
      const saved = devAdapter.getDoc('promotions', 'shipping_free');
      const minAmount = typeof saved?.minAmount === 'number' ? saved.minAmount : DEFAULT_FREE_SHIPPING_CONFIG.minAmount;
      const merged = saved
        ? {
            ...DEFAULT_FREE_SHIPPING_CONFIG,
            ...saved,
            minAmount,
            minAmountCents: saved.minAmountCents ?? Math.round(minAmount * 100),
          }
        : DEFAULT_FREE_SHIPPING_CONFIG;

      inMemoryFreeShipping = merged;
      callback(merged);
    };

    fetchAndCall();
    const unsub = devAdapter.subscribe('promotions', fetchAndCall);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('free_shipping_config_updated', handleCustomEvent);
      if (unsub) unsub();
    };
  }

  let active = true;
  getFreeShippingConfig().then((cfg) => {
    if (active && cfg) {
      inMemoryFreeShipping = cfg;
      callback(cfg);
    }
  });

  return () => {
    active = false;
    if (typeof window !== 'undefined') window.removeEventListener('free_shipping_config_updated', handleCustomEvent);
  };
}

export async function saveFreeShippingConfig(data, user) {
  const minAmount = Math.max(0, Number(data?.minAmount ?? 100));
  const minAmountCents = Math.round(minAmount * 100);

  const merged = {
    ...DEFAULT_FREE_SHIPPING_CONFIG,
    ...data,
    id: 'shipping_free',
    minAmount,
    minAmountCents,
    updatedAt: new Date().toISOString(),
  };

  inMemoryFreeShipping = merged;
  freeShippingFetchedAt = Date.now();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('free_shipping_config_updated', { detail: merged }));
  }

  if (isDevMode(user)) {
    devAdapter.setDoc('promotions', 'shipping_free', merged);
    return merged;
  }

  return saveAdminPromotion(merged, 'shipping_free', user);
}

// ============================================================================
// 2. DESCUENTO DE PRIMER PEDIDO (BIENVENIDA EXCLUSIVA)
// ============================================================================

export const FIRST_ORDER_CACHE_KEY = 'cached_first_order_discount';

export function getCachedFirstOrderDiscount() {
  return inMemoryFirstOrder;
}

export async function getFirstOrderDiscountConfig(forceRefresh = false) {
  if (isDevMode()) {
    const saved = devAdapter.getDoc('promotions', 'first_order_discount');
    const res = saved ? { ...DEFAULT_FIRST_ORDER_DISCOUNT, ...saved } : DEFAULT_FIRST_ORDER_DISCOUNT;
    inMemoryFirstOrder = res;
    return res;
  }

  const now = Date.now();
  if (!forceRefresh && firstOrderFetchedAt > 0 && now - firstOrderFetchedAt < PROMO_CLIENT_TTL_MS) {
    return inMemoryFirstOrder;
  }

  if (!forceRefresh && firstOrderInFlight) {
    return firstOrderInFlight;
  }

  firstOrderInFlight = (async () => {
    try {
      const res = await fetch('/api/promotions/first-order');
      if (res.ok) {
        const payload = await res.json();
        const data = payload?.config || payload || {};
        const config = { ...DEFAULT_FIRST_ORDER_DISCOUNT, ...data };
        inMemoryFirstOrder = config;
        firstOrderFetchedAt = Date.now();
        return config;
      }
    } catch (err) {
      console.warn('[getFirstOrderDiscountConfig] Fetch error:', err.message);
    } finally {
      firstOrderInFlight = null;
    }
    return inMemoryFirstOrder;
  })();

  return firstOrderInFlight;
}

export function subscribeFirstOrderDiscount(callback) {
  if (typeof callback !== 'function') return () => {};

  callback(inMemoryFirstOrder);

  const handleCustomEvent = (e) => {
    if (e.detail) {
      const merged = { ...DEFAULT_FIRST_ORDER_DISCOUNT, ...e.detail };
      inMemoryFirstOrder = merged;
      firstOrderFetchedAt = Date.now();
      callback(merged);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('first_order_discount_updated', handleCustomEvent);
  }

  if (isDevMode()) {
    const fetchAndCall = () => {
      const saved = devAdapter.getDoc('promotions', 'first_order_discount');
      const merged = saved ? { ...DEFAULT_FIRST_ORDER_DISCOUNT, ...saved } : DEFAULT_FIRST_ORDER_DISCOUNT;
      inMemoryFirstOrder = merged;
      callback(merged);
    };
    fetchAndCall();
    const unsub = devAdapter.subscribe('promotions', fetchAndCall);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('first_order_discount_updated', handleCustomEvent);
      if (unsub) unsub();
    };
  }

  let active = true;
  getFirstOrderDiscountConfig().then((cfg) => {
    if (active && cfg) {
      inMemoryFirstOrder = cfg;
      callback(cfg);
    }
  });

  return () => {
    active = false;
    if (typeof window !== 'undefined') window.removeEventListener('first_order_discount_updated', handleCustomEvent);
  };
}

export async function saveFirstOrderDiscountConfig(data, user) {
  const merged = {
    ...DEFAULT_FIRST_ORDER_DISCOUNT,
    ...data,
    id: 'first_order_discount',
    updatedAt: new Date().toISOString(),
  };

  inMemoryFirstOrder = merged;

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('first_order_discount_updated', { detail: merged }));
  }

  if (isDevMode(user)) {
    devAdapter.setDoc('promotions', 'first_order_discount', merged);
    return merged;
  }

  return saveAdminPromotion(merged, 'first_order_discount', user);
}

// ============================================================================
// 3. CONSULTAS Y GESTIÓN EN TIEMPO REAL DE PROMOCIONES Y CUPONES
// ============================================================================

export function getActivePromotionsRealtime(callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray('promotions')
        .filter(p => !SYSTEM_PROMOTION_DOCS.includes(p.id) && p.active !== false)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      callback(items);
    };
    fetchAndCall();
    return devAdapter.subscribe('promotions', fetchAndCall);
  }
  if (!db) { if (typeof callback === 'function') callback([]); return () => {}; }
  let active = true;
  const colRef = query(collection(db, 'promotions'), limit(50));
  getDocs(colRef)
    .then((snapshot) => {
      if (!active) return;
      const list = snapshot.docs
        .filter(doc => !SYSTEM_PROMOTION_DOCS.includes(doc.id))
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(p => p.active !== false)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      callback(list);
    })
    .catch((error) => {
      console.warn('Promotions fetch notice:', error);
      if (active && typeof onError === 'function') onError(error);
    });

  return () => {
    active = false;
  };
}

export function getAllPromotionsRealtime(callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray('promotions')
        .filter(p => !SYSTEM_PROMOTION_DOCS.includes(p.id))
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      callback(items);
    };
    fetchAndCall();
    return devAdapter.subscribe('promotions', fetchAndCall);
  }
  if (!db) { if (typeof callback === 'function') callback([]); return () => {}; }
  let active = true;
  const q = query(collection(db, 'promotions'), limit(50));
  getDocs(q)
    .then((snapshot) => {
      if (!active) return;
      const list = snapshot.docs
        .filter(doc => !SYSTEM_PROMOTION_DOCS.includes(doc.id))
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      callback(list);
    })
    .catch((error) => {
      if (active && typeof onError === 'function') onError(error);
    });

  return () => {
    active = false;
  };
}

export async function getPromotionById(id) {
  if (isDevMode()) {
    return devAdapter.getDoc('promotions', id) || null;
  }
  if (!db) return null;
  const docRef = doc(db, 'promotions', id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists()) return null;
  return { id: docSnap.id, ...docSnap.data() };
}

export async function getAdminPromotions(user) {
  if (isDevMode(user)) {
    return devAdapter.getCollectionArray('promotions')
      .filter(p => !SYSTEM_PROMOTION_DOCS.includes(p.id))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/promotions', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        return (data.promotions || []).filter(p => !SYSTEM_PROMOTION_DOCS.includes(p.id));
      }
    } catch (e) {
      console.warn('API getAdminPromotions error:', e.message);
    }
  }
  return [];
}

export async function deleteAdminPromotion(id, user) {
  if (isDevMode(user)) return devAdapter.deleteDoc('promotions', id);
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch(`/api/admin/promotions/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to delete promotion');
  }
}

export async function saveAdminPromotion(data, id, user) {
  const normalizedData = {
    ...data,
    ...(data.code !== undefined ? { code: String(data.code).trim().toUpperCase() } : {}),
    ...(data.minSpend !== undefined
      ? {
          minSpend: Math.max(0, Number(data.minSpend) || 0),
          minSpendCents: Math.round(Math.max(0, Number(data.minSpend) || 0) * 100),
        }
      : {}),
    ...(data.value !== undefined ? { value: Number(data.value) || 0 } : {}),
    ...(data.active !== undefined ? { active: data.active !== false } : {}),
    updatedAt: new Date().toISOString(),
  };

  if (isDevMode(user)) {
    if (id) {
      return devAdapter.setDoc('promotions', id, normalizedData);
    } else {
      return devAdapter.addDoc('promotions', { ...normalizedData, createdAt: new Date().toISOString() });
    }
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const url = id ? `/api/admin/promotions/${id}` : '/api/admin/promotions';
  const method = id ? 'PUT' : 'POST';
  const payload = id ? { id, ...normalizedData } : normalizedData;

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to save promotion');
  }
  const json = await res.json();
  return json.promotion || json;
}

export async function togglePromotionActive(id, currentActive, user) {
  return saveAdminPromotion({ active: !currentActive }, id, user);
}

// ============================================================================
// 4. MOTOR UNIFICADO DE VALIDACIÓN DE CUPONES (CHECKOUT Y CESTA)
// ============================================================================

/**
 * Valida un cupón de forma unificada contra el servidor (Zero-Trust) considerando todas las reglas del admin:
 * - Descuento de primer pedido exclusivo (#1)
 * - Importe mínimo de compra (minSpend / minSpendCents)
 * - Fecha de caducidad (expiryDate / endDate / expiresAt)
 * - Límite máximo de usos (usageLimit)
 * - Estado activo/inactivo
 * - Descuento porcentual, importe fijo o envío gratis
 */
export async function validateCoupon(rawCode, { subtotalCents = 0, userOrderCount = null, uid = null, email = null } = {}) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, error: 'Por favor, introduce un código de descuento.' };
  }

  const currentUid = uid || (typeof window !== 'undefined' && auth?.currentUser?.uid) || null;
  const currentEmail = email || (typeof window !== 'undefined' && auth?.currentUser?.email) || null;

  // 1. Validación prioritaria contra el backend oficial (/api/promotions/validate)
  if (!isDevMode()) {
    try {
      const res = await fetch('/api/promotions/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalCents, userOrderCount, uid: currentUid, email: currentEmail }),
        cache: 'no-store',
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[validateCoupon] Fallback a validación local:', e.message);
    }
  }

  // 2. Fallback local (devMode o sin red)
  const firstOrderConfig = await getFirstOrderDiscountConfig();
  const targetFirstOrderCode = String(firstOrderConfig?.code || '').trim().toUpperCase();

  if (code === targetFirstOrderCode) {
    if (firstOrderConfig.enabled === false) {
      return { valid: false, error: 'Esta promoción no está activa actualmente.' };
    }

    if (userOrderCount !== null && userOrderCount > 0) {
      return {
        valid: false,
        error: `Este código (${code}) es exclusivo para nuevos clientes en su primer pedido.`
      };
    }

    const percentage = Math.min(100, Math.max(0, Number(firstOrderConfig.percentage ?? 0)));
    const discountAmount = Math.round((subtotalCents * percentage) / 100);

    return {
      valid: true,
      coupon: {
        id: 'first_order_discount',
        code,
        type: 'percentage',
        value: percentage,
        percentage,
        minSpend: 0,
        minSpendCents: 0,
        title: firstOrderConfig.title || 'Descuento de Primer Pedido',
        description: firstOrderConfig.description || '',
        firstOrderOnly: true,
        isFirstOrderOnly: true,
        discountAmount,
        freeShipping: false,
      },
      message: `¡Cupón ${code} aplicado! -${percentage}% de descuento exclusivo en tu primer pedido.`
    };
  }

  const allPromotions = isDevMode() ? devAdapter.getCollectionArray('promotions') : [];
  const promo = allPromotions.find(
    p => String(p.code || '').trim().toUpperCase() === code && !SYSTEM_PROMOTION_DOCS.includes(p.id)
  );

  if (!promo) {
    return { valid: false, error: `El código promocional "${code}" no es válido o no existe.` };
  }

  if (promo.active === false || promo.enabled === false) {
    return { valid: false, error: 'Este código promocional está desactivado actualmente.' };
  }

  if (promo.startDate) {
    const start = new Date(promo.startDate);
    if (!isNaN(start.getTime()) && start.getTime() > Date.now()) {
      return { valid: false, error: `Este cupón aún no está activo (válido a partir del ${start.toLocaleDateString('es-ES')}).` };
    }
  }

  if (promo.customerEmail && currentEmail) {
    if (String(currentEmail).trim().toLowerCase() !== String(promo.customerEmail).trim().toLowerCase()) {
      return { valid: false, error: `Este cupón está asignado exclusivamente al email ${promo.customerEmail}.` };
    }
  }

  const isFirstOrderRestricted = Boolean(promo.firstOrderOnly || promo.isFirstOrderOnly);
  if (isFirstOrderRestricted && userOrderCount !== null && userOrderCount > 0) {
    return {
      valid: false,
      error: 'Este cupón solo puede utilizarse en el primer pedido (#1) del cliente.'
    };
  }

  const minSpendCents = promo.minSpendCents ?? (Number(promo.minSpend || 0) * 100);
  if (minSpendCents > 0 && subtotalCents < minSpendCents) {
    const minAmountFormatted = (minSpendCents / 100).toFixed(2);
    return {
      valid: false,
      error: `Este cupón requiere una compra mínima de ${minAmountFormatted} € (subtotal actual: ${(subtotalCents / 100).toFixed(2)} €).`
    };
  }

  const rawExpiry = promo.expiryDate || promo.endDate || promo.expiresAt;
  if (rawExpiry) {
    const expiry = new Date(rawExpiry);
    if (!isNaN(expiry.getTime())) {
      if (expiry.getUTCHours() === 0 && expiry.getUTCMinutes() === 0) {
        expiry.setUTCHours(23, 59, 59, 999);
      }
      if (expiry < new Date()) {
        return { valid: false, error: 'Este cupón promocional ha expirado.' };
      }
    }
  }

  if (typeof promo.usageLimit === 'number' && promo.usageLimit > 0) {
    if ((promo.usageCount || 0) >= promo.usageLimit) {
      return { valid: false, error: 'Este cupón ha alcanzado el límite máximo de usos permitidos.' };
    }
  }

  const promoType = promo.type || 'percentage';
  let discountAmount = 0;
  let freeShipping = false;

  if (promoType === 'percentage') {
    const pct = Math.min(100, Math.max(0, Number(promo.value || promo.percentage || 0)));
    discountAmount = Math.round((subtotalCents * pct) / 100);
  } else if (promoType === 'fixed_amount') {
    const fixedCents = Number(promo.valueCents ?? (Number(promo.value || 0) * 100));
    discountAmount = Math.min(subtotalCents, fixedCents);
  } else if (promoType === 'free_shipping') {
    discountAmount = 0;
    freeShipping = true;
  }

  return {
    valid: true,
    coupon: {
      id: promo.id,
      code,
      type: promoType,
      value: promo.value || promo.percentage || 0,
      minSpend: minSpendCents / 100,
      minSpendCents,
      title: promo.title || `Cupón ${code}`,
      description: promo.description || '',
      firstOrderOnly: isFirstOrderRestricted,
      isFirstOrderOnly: isFirstOrderRestricted,
      discountAmount,
      freeShipping,
    },
    message: promoType === 'free_shipping'
      ? `¡Cupón ${code} aplicado! Envío gratuito concedido en tu compra.`
      : promoType === 'percentage'
      ? `¡Cupón ${code} aplicado! -${promo.value || promo.percentage}% de descuento.`
      : `¡Cupón ${code} aplicado! -${promo.value} € de descuento.`
  };
}
