import { db, auth } from '@/lib/firebase/client';
import { collection, query, where, limit, onSnapshot, getDoc, getDocs, doc, updateDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { calculateEstimatedDeliveryDate } from './shipping';
import { isDevMode } from '@/lib/dev/isDevMode';

export { calculateEstimatedDeliveryDate, isDevMode };

/**
 * Determina de forma estricta si un pedido ha sido confirmado con Stripe.
 * Descarta borradores de checkout, sesiones abandonadas, reservas pendientes o no pagadas.
 */
export function isOrderStripeConfirmed(order) {
  if (!order || typeof order !== 'object') return false;

  const status = String(order.status || '').toLowerCase().trim();
  const paymentStatus = String(order.payment?.status || order.stripePaymentStatus || '').toLowerCase().trim();

  // 1. Descartar explícitamente estados pendientes de pago o abandonados
  if (
    status === 'pending' ||
    status === 'pending_payment' ||
    status === 'unpaid' ||
    status === 'draft' ||
    status === 'superseded' ||
    status === 'stock_reserved' ||
    status === 'stock_reservation_failed' ||
    status === 'expired'
  ) {
    return false;
  }

  // 2. Si el pago está explícitamente sin pagar, descartar
  if (paymentStatus === 'unpaid') {
    return false;
  }

  // 3. Confirmación afirmativa por estado operativo pagado/preparado/enviado/entregado/reembolsado
  const isPaidStatus = [
    'paid',
    'paid_verified',
    'processing',
    'preparando',
    'shipped',
    'enviado',
    'delivered',
    'entregado',
    'completed',
    'refunded',
    'reembolsado',
    'en proceso de devolución',
    'en proceso de devolucion'
  ].includes(status);

  // 4. Prueba de cobro confirmado en Stripe
  const hasPaymentProof =
    paymentStatus === 'paid' ||
    paymentStatus === 'succeeded' ||
    paymentStatus === 'captured' ||
    paymentStatus === 'refunded' ||
    Boolean(order.paidAt) ||
    Boolean(order.payment?.paidAt) ||
    (typeof order.payment?.capturedCents === 'number' && order.payment.capturedCents > 0) ||
    Boolean(order.stripePaymentIntentId && String(order.stripePaymentIntentId).startsWith('pi_'));

  return isPaidStatus || hasPaymentProof;
}

export async function getUserOrderCount(userOrUid) {
  const uid = typeof userOrUid === 'object' && userOrUid !== null ? userOrUid.uid : userOrUid;
  if (!uid || uid === 'guest') return 0;
  if (isDevMode()) {
    const list = devAdapter
      .getCollectionArray('orders')
      .filter((o) => o.uid === uid && isOrderStripeConfirmed(o) && o.status !== 'cancelled' && o.status !== 'cancelado');
    return list.length;
  }

  try {
    let token = null;
    if (typeof userOrUid === 'object' && userOrUid !== null && typeof userOrUid.getIdToken === 'function') {
      token = await userOrUid.getIdToken();
    } else {
      const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
      if (currentUser && typeof currentUser.getIdToken === 'function') {
        token = await currentUser.getIdToken();
      }
    }

    if (token) {
      const res = await fetch('/api/user/orders', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.orders)) {
          const validOrders = data.orders.filter(
            (o) => isOrderStripeConfirmed(o) && o.status !== 'cancelled' && o.status !== 'cancelado'
          );
          return validOrders.length;
        }
      }
    }
  } catch (apiErr) {
    console.warn('[getUserOrderCount] Error querying server orders count:', apiErr?.message);
  }

  return 0;
}

export function hasAssociatedShippingLabel(order) {
  if (!order || typeof order !== 'object') return false;
  return Boolean(
    order.sendcloud_parcel_id ||
    order.parcelId ||
    order.parcel_id ||
    order.shippingLabelUrl ||
    order.labelUrl ||
    order.trackingNumber ||
    order.trackingUrl
  );
}

export function isOrderConfirmedWithLabel(order) {
  return isOrderStripeConfirmed(order) && hasAssociatedShippingLabel(order);
}

export function getOrderTimestampMs(createdAt) {
  if (!createdAt) return 0;
  if (typeof createdAt.toMillis === 'function') return createdAt.toMillis();
  if (typeof createdAt.toDate === 'function') return createdAt.toDate().getTime();
  if (typeof createdAt._seconds === 'number') return createdAt._seconds * 1000 + (createdAt._nanoseconds || 0) / 1000000;
  if (typeof createdAt.seconds === 'number') return createdAt.seconds * 1000 + (createdAt.nanoseconds || 0) / 1000000;
  if (typeof createdAt === 'number') return createdAt;
  const parsed = new Date(createdAt).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

export function assignUserOrderNumbers(orders) {
  if (!Array.isArray(orders) || orders.length === 0) return orders || [];
  const confirmedOnly = orders.filter(isOrderStripeConfirmed);
  if (confirmedOnly.length === 0) return [];

  const chronological = [...confirmedOnly].sort((a, b) => {
    const aTime = getOrderTimestampMs(a.createdAt);
    const bTime = getOrderTimestampMs(b.createdAt);
    return aTime - bTime;
  });

  chronological.forEach((order, index) => {
    order.userOrderNumber = index + 1;
  });

  return chronological.sort((a, b) => {
    const aTime = getOrderTimestampMs(a.createdAt);
    const bTime = getOrderTimestampMs(b.createdAt);
    return bTime - aTime;
  });
}

export async function createOrder(uid, items, shippingAddress, total, details = {}) {
  // Validar estrictamente el stock de cada artículo antes de crear el pedido
  if (Array.isArray(items)) {
    for (const item of items) {
      const pId = item.productId || item.id;
      const optVal = item.reservedOptionValue || item.options?.[0]?.value || null;
      const requestedQty = Math.max(1, parseInt(item.quantity, 10) || 1);

      const maxDirect = typeof item.maxStock === 'number'
        ? item.maxStock
        : typeof item.availableStock === 'number'
        ? item.availableStock
        : typeof item.stock === 'number'
        ? item.stock
        : null;

      if (maxDirect !== null && requestedQty > maxDirect) {
        throw new Error(`Stock insuficiente para "${item.name || pId}". Disponible: ${maxDirect}`);
      }

      if (isDevMode()) {
        const prod = devAdapter.getDoc('products', pId);
        if (prod) {
          if (Array.isArray(prod.options) && prod.options.length > 0 && optVal) {
            const opt = prod.options.find((o) => o.value === optVal);
            const totalStock = (Number(opt?.stock) || 0) + (Number(opt?.reservedStock) || 0);
            if (totalStock < requestedQty) {
              throw new Error(`Stock insuficiente para "${item.name || prod.name}" (Talla: ${optVal}). Disponible: ${totalStock}`);
            }
          } else if (typeof prod.stock === 'number') {
            const totalStock = (Number(prod.stock) || 0) + (Number(prod.reservedStock) || 0);
            if (totalStock < requestedQty) {
              throw new Error(`Stock insuficiente para "${item.name || prod.name}". Disponible: ${totalStock}`);
            }
          }
        }
      } else if (db) {
        try {
          const { getDoc, doc } = await import('firebase/firestore');
          const snap = await getDoc(doc(db, 'products', pId));
          if (snap && snap.exists()) {
            const prod = snap.data();
            if (Array.isArray(prod.options) && prod.options.length > 0 && optVal) {
              const opt = prod.options.find((o) => o.value === optVal);
              const totalStock = (Number(opt?.stock) || 0) + (Number(opt?.reservedStock) || 0);
              if (totalStock < requestedQty) {
                throw new Error(`Stock insuficiente para "${item.name || prod.name}" (Talla: ${optVal}). Disponible: ${totalStock}`);
              }
            } else if (typeof prod.stock === 'number') {
              const totalStock = (Number(prod.stock) || 0) + (Number(prod.reservedStock) || 0);
              if (totalStock < requestedQty) {
                throw new Error(`Stock insuficiente para "${item.name || prod.name}". Disponible: ${totalStock}`);
              }
            }
          }
        } catch (e) {
          if (e.message && e.message.includes('Stock insuficiente')) throw e;
        }
      }
    }
  }

  const sanitizedItems = Array.isArray(items)
    ? items.map((item) => {
        if (!item || typeof item !== 'object') return item;
        const cleanItem = { ...item };
        const primaryImg =
          cleanItem.image ||
          (Array.isArray(cleanItem.images) && cleanItem.images.length > 0 ? cleanItem.images[0] : '');
        delete cleanItem.images;
        delete cleanItem.description;
        delete cleanItem.longDescription;
        if (typeof primaryImg === 'string' && primaryImg.startsWith('data:image/') && primaryImg.length > 15000) {
          cleanItem.image = '';
        } else if (primaryImg) {
          cleanItem.image = primaryImg;
        }
        return cleanItem;
      })
    : items;

  if (isDevMode()) {
    const orderId = `dev_ord_${Date.now()}`;
    const orderData = {
      id: orderId,
      orderNumber: orderId,
      uid: uid || 'guest',
      items: sanitizedItems,
      shippingAddress,
      total,
      status: details.status || 'pending_payment',
      shippingStatus: details.shippingStatus || 'pending',
      createdAt: Date.now(),
      ...details,
    };
    devAdapter.setDoc('orders', orderId, orderData);
    return orderId;
  }

  const orderId = `ord_${Date.now()}`;
  if (db) {
    try {
      const { setDoc, doc } = await import('firebase/firestore');
      await setDoc(doc(db, 'orders', orderId), {
        id: orderId,
        orderNumber: orderId,
        uid: uid || 'guest',
        items: sanitizedItems,
        shippingAddress,
        total,
        status: details.status || 'pending_payment',
        shippingStatus: details.shippingStatus || 'pending',
        createdAt: new Date(),
        ...details,
      });
    } catch (_) {}
  }

  // Notificar confirmación de pedido vía call_email solo cuando el pedido esté realmente pagado
  const customerEmail = shippingAddress?.email || details?.customer?.email || details?.email;
  if (customerEmail && typeof window !== 'undefined' && details.status === 'paid') {
    fetch('/api/email/call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'order_placed',
        toEmail: customerEmail,
        data: {
          customerName:
            shippingAddress?.name ||
            [shippingAddress?.firstName, shippingAddress?.lastName].filter(Boolean).join(' ') ||
            details?.customer?.name ||
            '',
          orderId,
          items,
          subtotal: details?.subtotal || total,
          shippingCost: details?.shippingCost || 0,
          discount: details?.discount || 0,
          total,
        },
      }),
    }).catch(() => {});
  }

  return orderId;
}

export function getOrdersRealtime(uid, callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const raw = devAdapter.getCollectionArray('orders').filter((o) => o.uid === uid);
      const items = assignUserOrderNumbers(raw);
      callback(items);
    };
    fetchAndCall();
    return devAdapter.subscribe('orders', fetchAndCall);
  }

  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  let isUnsubscribed = false;

  // 1. Carga bajo demanda desde /api/user/orders (con .limit(10) estricto y reconciliación de Stripe)
  const fetchServerOrders = async () => {
    try {
      const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
      if (!currentUser) return;
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/user/orders', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (!isUnsubscribed && Array.isArray(data.orders)) {
          const confirmedOrders = data.orders.filter(isOrderStripeConfirmed);
          callback(assignUserOrderNumbers(confirmedOrders));
        }
      }
    } catch (err) {
      if (!isUnsubscribed && typeof onError === 'function') {
        onError(err);
      }
    }
  };

  fetchServerOrders();

  const handleOrdersUpdated = () => {
    if (!isUnsubscribed) fetchServerOrders();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('user_orders_updated', handleOrdersUpdated);
  }

  return () => {
    isUnsubscribed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('user_orders_updated', handleOrdersUpdated);
    }
  };
}

export function subscribeOrderById(orderId, callback, onError) {
  if (!orderId) return () => {};

  if (isDevMode()) {
    const fetchAndCall = () => {
      const o = devAdapter.getDoc('orders', orderId);
      callback(o);
    };
    fetchAndCall();
    return devAdapter.subscribe('orders', fetchAndCall);
  }

  let isUnsubscribed = false;

  // Carga inicial descifrada desde API
  getOrderById(orderId)
    .then((data) => {
      if (!isUnsubscribed && data) callback(data);
    })
    .catch(() => {});

  // Listener en tiempo real al documento puntual
  let unsubscribeDoc = null;
  if (db) {
    try {
      const docRef = doc(db, 'orders', String(orderId));
      unsubscribeDoc = onSnapshot(
        docRef,
        async (snap) => {
          if (isUnsubscribed) return;
          if (snap.exists()) {
            const rawData = { id: snap.id, ...snap.data() };
            const isEncrypted =
              String(rawData.shippingAddress?.address || '').startsWith('enc:v1:') ||
              String(rawData.shippingAddress?.phone || '').startsWith('enc:v1:');
            if (isEncrypted) {
              const decrypted = await getOrderById(orderId).catch(() => null);
              if (!isUnsubscribed && decrypted) {
                callback(decrypted);
                return;
              }
            }
            callback(rawData);
          }
        },
        (err) => {
          console.warn('[subscribeOrderById] onSnapshot warning:', err?.message);
          if (!isUnsubscribed && typeof onError === 'function') onError(err);
        }
      );
    } catch (e) {
      console.warn('[subscribeOrderById] Listener setup error:', e?.message);
    }
  }

  return () => {
    isUnsubscribed = true;
    if (unsubscribeDoc) {
      try {
        unsubscribeDoc();
      } catch {}
    }
  };
}

export async function getOrderById(orderId) {
  let orderData = null;

  if (isDevMode()) {
    orderData = devAdapter.getDoc('orders', orderId);
  } else {
    // Prioridad 1: Obtener desde el backend API para recibir los campos PII descifrados en memoria (AES-256-GCM)
    try {
      const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
      if (currentUser && typeof currentUser.getIdToken === 'function') {
        const token = await currentUser.getIdToken();
        let res = await fetch(`/api/user/orders/${orderId}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (res.ok) {
          orderData = await res.json();
        } else {
          res = await fetch(`/api/admin/orders/${orderId}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          if (res.ok) {
            orderData = await res.json();
          }
        }
      }
    } catch {
      // Fallback
    }
  }

  if (!orderData && db && !isDevMode()) {
    try {
      const docRef = doc(db, 'orders', orderId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        orderData = { id: docSnap.id, ...docSnap.data() };
      }
    } catch {
      // Ignorar si no tiene permisos
    }
  }

  if (!orderData) {
    if (isDevMode()) {
      const cancelled = devAdapter.getDoc('order_cancellations', orderId);
      if (cancelled) {
        return { ...cancelled, isCancelledDueToLogistics: true, status: 'cancelled' };
      }
    } else if (db) {
      try {
        const cRef = doc(db, 'order_cancellations', orderId);
        const cSnap = await getDoc(cRef);
        if (cSnap.exists()) {
          return { id: cSnap.id, ...cSnap.data(), isCancelledDueToLogistics: true, status: 'cancelled' };
        }
      } catch {
        // Ignorar
      }
    }
    return null;
  }

  if (!orderData.estimatedDeliveryDate) {
    orderData.estimatedDeliveryDate = calculateEstimatedDeliveryDate(
      orderData.createdAt,
      orderData.shippingMethod || 'home_delivery'
    );
  }

  if (!orderData.shippingStatus) {
    const statusMap = {
      delivered: 'entregado',
      entregado: 'entregado',
      shipped: 'en tránsito',
      en_camino: 'en tránsito',
      processing: 'preparando',
      pending: 'preparando',
    };
    orderData.shippingStatus = statusMap[orderData.status] || 'preparando';
  }

  return orderData;
}

export function enrichOrdersWithUserNumbers(orders) {
  if (!Array.isArray(orders)) return orders || [];
  const byUser = {};
  orders.forEach((o) => {
    const u = o.uid || 'guest';
    if (!byUser[u]) byUser[u] = [];
    byUser[u].push(o);
  });
  Object.values(byUser).forEach((userOrders) => {
    userOrders.sort((a, b) => {
      const aTime = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : a.createdAt || 0;
      const bTime = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : b.createdAt || 0;
      return aTime - bTime;
    });
    userOrders.forEach((o, idx) => {
      if (!o.userOrderNumber) {
        o.userOrderNumber = idx + 1;
      }
    });
  });
  return orders;
}

let cachedAdminOrders = null;
let lastAdminOrdersFetchTime = 0;
let inFlightAdminOrdersPromise = null;
const ADMIN_ORDERS_CLIENT_TTL_MS = 60_000;

export function getAllOrdersRealtime(callback, onError, user) {
  if (isDevMode(user)) {
    const fetchAndCall = () => {
      const items = devAdapter
        .getCollectionArray('orders')
        .filter(isOrderConfirmedWithLabel)
        .sort((a, b) => b.createdAt - a.createdAt);
      const enriched = enrichOrdersWithUserNumbers(items);
      callback(enriched);
    };
    fetchAndCall();
    return devAdapter.subscribe('orders', fetchAndCall);
  }

  // Si ya tenemos pedidos en memoria de una pestaña anterior, devolverlos de inmediato (0ms)
  if (cachedAdminOrders && Array.isArray(cachedAdminOrders)) {
    callback(cachedAdminOrders);
  }

  let isUnsubscribed = false;

  const fetchServerOrders = async (force = false) => {
    if (typeof document !== 'undefined' && document.hidden) return false;
    const now = Date.now();
    if (
      !force &&
      cachedAdminOrders &&
      lastAdminOrdersFetchTime > 0 &&
      now - lastAdminOrdersFetchTime < ADMIN_ORDERS_CLIENT_TTL_MS
    ) {
      if (!isUnsubscribed) callback(cachedAdminOrders);
      return true;
    }

    if (!force && inFlightAdminOrdersPromise) {
      try {
        const shared = await inFlightAdminOrdersPromise;
        if (!isUnsubscribed && Array.isArray(shared)) {
          callback(shared);
          return true;
        }
      } catch {}
      return false;
    }

    inFlightAdminOrdersPromise = (async () => {
      try {
        const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
        if (!effectiveUser || typeof effectiveUser.getIdToken !== 'function') {
          return null;
        }
        const token = await effectiveUser.getIdToken();
        const url = force ? '/api/admin/orders?refresh=true' : '/api/admin/orders';
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.orders)) {
            const confirmedOnly = data.orders.filter(isOrderConfirmedWithLabel);
            const enriched = enrichOrdersWithUserNumbers(confirmedOnly);
            cachedAdminOrders = enriched;
            lastAdminOrdersFetchTime = Date.now();
            return enriched;
          }
        } else {
          const errData = await res.json().catch(() => ({}));
          const errMsg = errData?.error || `Error ${res.status} al cargar pedidos`;
          console.warn('[getAllOrdersRealtime] Error en respuesta:', errMsg);
          if (!isUnsubscribed && typeof onError === 'function') {
            onError(new Error(errMsg));
          }
        }
      } catch (err) {
        if (!isUnsubscribed && typeof onError === 'function') {
          onError(err);
        }
      } finally {
        inFlightAdminOrdersPromise = null;
      }
      return null;
    })();

    const result = await inFlightAdminOrdersPromise;
    if (!isUnsubscribed) {
      if (Array.isArray(result)) {
        callback(result);
        return true;
      } else {
        // Garantizar que la UI nunca se quede bloqueada en pantalla en blanco
        callback(cachedAdminOrders || []);
      }
    }
    return false;
  };

  fetchServerOrders(false);

  // Sin setInterval ni polling automático: actualización por eventos de mutación o recarga manual
  const handleAdminOrdersRefresh = () => {
    if (!isUnsubscribed) {
      fetchServerOrders(true);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('admin_orders_updated', handleAdminOrdersRefresh);
  }

  return () => {
    isUnsubscribed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('admin_orders_updated', handleAdminOrdersRefresh);
    }
  };
}

export async function getAdminOrder(orderId, user) {
  if (isDevMode(user)) return getOrderById(orderId);

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (effectiveUser && typeof effectiveUser.getIdToken === 'function') {
    try {
      const token = await effectiveUser.getIdToken();
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Fallback
    }
  }

  return getOrderById(orderId);
}

export async function updateAdminOrderStatus(orderId, status, user, extra = {}) {
  const statusMap = {
    por_enviar: 'processing',
    processing: 'processing',
    paid: 'paid',
    enviado: 'shipped',
    enviados: 'shipped',
    shipped: 'shipped',
    en_transito: 'in_transit',
    in_transit: 'in_transit',
    en_camino: 'in_transit',
    entregado: 'delivered',
    entregados: 'delivered',
    delivered: 'delivered',
    cancelado: 'cancelled',
    cancelled: 'cancelled',
  };

  const normalizedStatus = statusMap[String(status || '').toLowerCase()] || status;

  const shippingStatusMap = {
    processing: 'preparando',
    paid: 'preparando',
    shipped: 'enviado',
    in_transit: 'en tránsito',
    delivered: 'entregado',
    cancelled: 'cancelado',
  };
  const shippingStatus = extra.shippingStatus || shippingStatusMap[normalizedStatus] || 'preparando';

  if (isDevMode(user)) {
    const o = devAdapter.getDoc('orders', orderId);
    if (o) {
      devAdapter.setDoc('orders', orderId, { ...o, status: normalizedStatus, shippingStatus, ...(extra || {}) });
    }
    return;
  }

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (!effectiveUser || typeof effectiveUser.getIdToken !== 'function') {
    throw new Error('Se requiere autenticación de administrador para actualizar el pedido.');
  }

  const token = await effectiveUser.getIdToken();
  const res = await fetch(`/api/admin/orders/${orderId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status: normalizedStatus, shippingStatus, ...(extra || {}) }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'No se pudo actualizar el estado del pedido en el servidor.');
  }

  lastAdminOrdersFetchTime = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('admin_orders_updated'));
    window.dispatchEvent(new CustomEvent('admin_stats_updated'));
  }
}

export async function deleteAdminOrder(orderId, user, extra = {}) {
  // Los pedidos no se pueden eliminar por motivos de auditoría fiscal y trazabilidad.
  // Se canaliza automáticamente hacia la cancelación y reembolso oficial en Stripe.
  return updateAdminOrderStatus(orderId, 'cancelled', user, {
    reason: extra.reason || 'requested_by_customer',
    justification: extra.justification || 'Cancelación y reembolso tramitados desde panel de administración',
    ...(extra || {}),
  });
}

export function subscribeUserCancellationAlerts(uid, callback) {
  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  if (isDevMode()) {
    const fetchDev = () => {
      const all = devAdapter.getCollectionArray(`cancellation_alerts_${uid}`);
      const unack = all.filter((a) => !a.acknowledged);
      callback(unack);
    };
    fetchDev();
    return devAdapter.subscribe(`cancellation_alerts_${uid}`, fetchDev);
  }

  if (db) {
    try {
      const q = query(
        collection(db, 'users', uid, 'cancellationAlerts'),
        where('acknowledged', '==', false),
        limit(5)
      );
      let isCancelled = false;
      getDocs(q)
        .then((snapshot) => {
          if (isCancelled) return;
          const alerts = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
          callback(alerts);
        })
        .catch(() => {
          if (!isCancelled) callback([]);
        });
      return () => {
        isCancelled = true;
      };
    } catch {
      callback([]);
    }
  }

  return () => {};
}

export async function acknowledgeCancellationAlert(uid, orderId) {
  if (!orderId) return;

  if (isDevMode()) {
    if (uid) {
      const alert = devAdapter.getDoc(`cancellation_alerts_${uid}`, orderId);
      if (alert) {
        devAdapter.setDoc(`cancellation_alerts_${uid}`, orderId, { ...alert, acknowledged: true });
      }
    }
    return;
  }

  if (db && uid && uid !== 'guest') {
    try {
      const alertRef = doc(db, 'users', uid, 'cancellationAlerts', orderId);
      await updateDoc(alertRef, { acknowledged: true });
    } catch (e) {
      console.warn('[acknowledgeCancellationAlert] Error updating user alert:', e);
    }
  }
}

export async function cancelUserOrder(orderId, { reason, justification } = {}, user) {
  if (!orderId) throw new Error('Identificador de pedido requerido');

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (!effectiveUser) {
    throw new Error('Debes iniciar sesión para cancelar este pedido');
  }

  const token = await effectiveUser.getIdToken();
  const res = await fetch(`/api/user/orders/${orderId}/cancel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      reason: reason || 'requested_by_customer',
      justification: justification || '',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo cancelar el pedido');
  }

  return data;
}

export async function requestUserOrderWithdrawal(orderId, { reason, items, images } = {}, user) {
  return requestOrderReturn(orderId, { reason, items, images }, user);
}

export async function requestOrderReturn(orderId, { reason, items, images, locale = 'es-ES' } = {}, user) {
  if (!orderId) throw new Error('Identificador de pedido requerido');

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (!effectiveUser) {
    throw new Error('Debes iniciar sesión para tramitar la devolución');
  }

  const token = await effectiveUser.getIdToken();
  const res = await fetch(`/api/user/orders/${orderId}/returns`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      reason: reason || '',
      items: items || [],
      images: images || [],
      locale,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo tramitar la solicitud de devolución');
  }

  return data;
}

export async function getOrderReturn(orderId, user) {
  if (!orderId) return { hasReturn: false, returnRequest: null };

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (!effectiveUser) return { hasReturn: false, returnRequest: null };

  const token = await effectiveUser.getIdToken();
  const res = await fetch(`/api/user/orders/${orderId}/returns`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });

  if (!res.ok) return { hasReturn: false, returnRequest: null };
  return await res.json().catch(() => ({ hasReturn: false, returnRequest: null }));
}

export async function createReturnCheckoutSession(orderId, locale = 'es-ES', user) {
  if (!orderId) throw new Error('Identificador de pedido requerido');

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (!effectiveUser) throw new Error('Debes iniciar sesión');

  const token = await effectiveUser.getIdToken();
  const res = await fetch(`/api/user/orders/${orderId}/returns/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ locale }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo generar la sesión de pago para la etiqueta');
  }

  return data;
}

export async function cancelOrderReturn(orderId, user) {
  if (!orderId) throw new Error('Identificador de pedido requerido');

  const effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
  if (!effectiveUser) throw new Error('Debes iniciar sesión para cancelar la devolución');

  const token = await effectiveUser.getIdToken();
  const res = await fetch(`/api/user/orders/${orderId}/returns/cancel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo cancelar la devolución');
  }

  return data;
}

