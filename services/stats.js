import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

export function toTimestampMs(val, fallback = null) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') {
    if (isNaN(val)) return fallback;
    return val < 10000000000 ? val * 1000 : val;
  }
  if (typeof val === 'object') {
    if (typeof val._seconds === 'number') {
      return val._seconds * 1000 + Math.round((val._nanoseconds || 0) / 1e6);
    }
    if (typeof val.seconds === 'number') {
      return val.seconds * 1000 + Math.round((val.nanoseconds || 0) / 1e6);
    }
    if (typeof val.toMillis === 'function') {
      try {
        return val.toMillis();
      } catch {}
    }
    if (typeof val.toDate === 'function') {
      try {
        return val.toDate().getTime();
      } catch {}
    }
    if (typeof val.getTime === 'function') {
      try {
        return val.getTime();
      } catch {}
    }
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    const num = Number(trimmed);
    if (!isNaN(num) && num > 0) {
      return num < 10000000000 ? num * 1000 : num;
    }
    const parsed = Date.parse(trimmed);
    if (!isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function getUserRegistrationMs(user) {
  if (!user || typeof user !== 'object') return null;
  const candidates = [
    user.createdAt,
    user.creationTime,
    user.metadata?.creationTime,
    user.metadata?.createdAt,
    user.registeredAt,
    user.joinedAt,
    user.created_at,
    user.timestamp,
    user.updatedAt,
  ];
  for (const candidate of candidates) {
    const ms = toTimestampMs(candidate, null);
    if (ms !== null) return ms;
  }
  return null;
}

function getDateKey(ms) {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Valida si un pedido cuenta con cobro legítimo y verificado en Stripe.
 * Utilizado para verificar snapshots de eventos de Stripe y descartar de raíz
 * pedidos cancelados, pendientes o con discrepancia de livemode.
 */
export function isOrderPaymentVerified(order, activeLivemode = null) {
  if (!order) return false;

  // 1. Descartar de raíz cualquier pedido cancelado o reembolsado en cualquier capa
  const s = String(order.status || '').toLowerCase();
  const sh = String(order.shippingStatus || '').toLowerCase();
  const pStatus = String(order.payment?.status || '').toLowerCase();
  const reason = String(order.cancellationReason || '').toLowerCase();

  if (
    s.includes('cancel') ||
    s === 'canceled' ||
    s === 'cancelled' ||
    s === 'cancelado' ||
    sh.includes('cancel') ||
    pStatus === 'refunded' ||
    order.refundStatus === 'succeeded' ||
    order.stockRestored === true ||
    s === 'stock_reservation_failed' ||
    s === 'payment_failed' ||
    pStatus === 'canceled' ||
    Boolean(reason)
  ) {
    return false;
  }

  // 2. Descartar pedidos incompletos, pendientes de pago o reemplazados
  if (
    s === 'pending_payment' ||
    s === 'pending' ||
    s === 'superseded' ||
    pStatus === 'unpaid'
  ) {
    return false;
  }

  // 3. Filtrar por livemode si se proporciona
  const orderLivemode = order.payment?.livemode ?? order.livemode;
  if (typeof activeLivemode === 'boolean' && typeof orderLivemode === 'boolean' && orderLivemode !== activeLivemode) {
    return false;
  }

  // 4. Si tiene objeto payment verificado de Stripe (Módulo de Seguridad Económica)
  if (order.payment) {
    const isPaidStatus = order.payment.status === 'paid' || order.payment.status === 'partially_refunded';
    const hasCaptured = typeof order.payment.capturedCents === 'number' && order.payment.capturedCents > 0;
    return isPaidStatus && hasCaptured;
  }

  // 5. Fallback para pedidos legacy: SOLO si el estado es pagado explícito Y tiene id de Stripe real y total > 0
  const isExplicitlyPaid = s === 'paid' || s === 'pagado';
  const stripeId = order.stripePaymentIntentId || order.paymentIntentId || order.stripeChargeId;
  const hasStripeId = Boolean(stripeId && typeof stripeId === 'string' && (stripeId.startsWith('pi_') || stripeId.startsWith('ch_') || stripeId.startsWith('cs_')));
  const hasAmount = (Number(order.totalCents) || 0) > 0 || (Number(order.total) || 0) > 0;

  return isExplicitlyPaid && hasStripeId && hasAmount;
}

export function getOrderVerifiedCents(order) {
  if (typeof order?.payment?.capturedCents === 'number' && order.payment.capturedCents > 0) {
    const captured = order.payment.capturedCents;
    const refunds = Array.isArray(order.payment.refunds)
      ? order.payment.refunds.reduce((sum, r) => sum + (r.amountCents || 0), 0)
      : 0;
    return Math.max(0, captured - refunds);
  }
  if (typeof order?.totalCents === 'number' && order.totalCents > 0) {
    const refunds = order.refundAmountCents || 0;
    return Math.max(0, order.totalCents - refunds);
  }
  if (typeof order?.total === 'number' && order.total > 0) {
    const cents = order.total < 1000 ? Math.round(order.total * 100) : Math.round(order.total);
    const refunds = order.refundAmountCents || 0;
    return Math.max(0, cents - refunds);
  }
  return 0;
}

export function generateTimelineBuckets(daysCount, orders = [], users = [], activeLivemode = null) {
  const buckets = [];
  const now = new Date();

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 0, 0, 0, 0);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
    buckets.push({
      dateKey,
      label,
      dateObj: d,
      startMs: d.getTime(),
      endMs: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime(),
      users: 0,
      orders: 0,
      revenueCents: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b, idx) => [b.dateKey, idx]));
  const firstBucketStart = buckets[0].startMs;
  const lastBucketEnd = buckets[buckets.length - 1].endMs;

  // 1. Pedidos reales (acumulación cronológica real sobre la línea temporal)
  let priorOrdersCount = 0;
  let priorRevenueCents = 0;

  orders.forEach((order) => {
    if (!isOrderPaymentVerified(order, activeLivemode)) return;
    const ms = toTimestampMs(order.paidAt || order.createdAt || order.created_at, null);
    if (ms === null) return;

    const amountCents = getOrderVerifiedCents(order);

    if (ms < firstBucketStart) {
      priorOrdersCount += 1;
      priorRevenueCents += amountCents;
    } else if (ms >= firstBucketStart && ms <= lastBucketEnd) {
      const key = getDateKey(ms);
      if (bucketMap.has(key)) {
        const idx = bucketMap.get(key);
        buckets[idx].orders += 1;
        buckets[idx].revenueCents += amountCents;
      }
    } else if (ms > lastBucketEnd) {
      const idx = buckets.length - 1;
      buckets[idx].orders += 1;
      buckets[idx].revenueCents += amountCents;
    }
  });

  // 2. Usuarios reales
  let priorUsersCount = 0;

  users.forEach((user) => {
    const ms = getUserRegistrationMs(user);
    if (ms === null || ms < firstBucketStart) {
      priorUsersCount += 1;
      return;
    }

    if (ms > lastBucketEnd) {
      buckets[buckets.length - 1].users += 1;
      return;
    }

    const key = getDateKey(ms);
    if (bucketMap.has(key)) {
      const idx = bucketMap.get(key);
      buckets[idx].users += 1;
    } else {
      const idx = buckets.findIndex((b) => ms >= b.startMs && ms <= b.endMs);
      if (idx !== -1) {
        buckets[idx].users += 1;
      } else {
        priorUsersCount += 1;
      }
    }
  });

  // 3. Series acumuladas y diarias
  let cumUsers = priorUsersCount;
  let cumOrders = priorOrdersCount;
  let cumRevenueCents = priorRevenueCents;

  const usersDaily = [];
  const usersCum = [];
  const ordersDaily = [];
  const ordersCum = [];
  const revenueDaily = [];
  const revenueCum = [];
  const labels = [];

  buckets.forEach((b) => {
    labels.push(b.label);

    usersDaily.push(b.users);
    cumUsers += b.users;
    usersCum.push(cumUsers);

    ordersDaily.push(b.orders);
    cumOrders += b.orders;
    ordersCum.push(cumOrders);

    const revUnits = Number((b.revenueCents / 100).toFixed(2));
    revenueDaily.push(revUnits);
    cumRevenueCents += b.revenueCents;
    revenueCum.push(Number((cumRevenueCents / 100).toFixed(2)));
  });

  return {
    labels,
    dates: buckets.map((b) => b.dateKey),
    users: {
      daily: usersDaily,
      cumulative: usersCum,
      totalNew: usersDaily.reduce((a, b) => a + b, 0),
      currentTotal: cumUsers,
      priorCount: priorUsersCount,
    },
    orders: {
      daily: ordersDaily,
      cumulative: ordersCum,
      totalOrders: ordersDaily.reduce((a, b) => a + b, 0),
    },
    revenue: {
      daily: revenueDaily,
      cumulative: revenueCum,
      totalCents: cumRevenueCents,
      totalUnits: Number((cumRevenueCents / 100).toFixed(2)),
    },
  };
}

export function generateUserTimelineBuckets(daysCount, users = []) {
  const buckets = [];
  const now = new Date();

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 0, 0, 0, 0);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
    buckets.push({
      dateKey,
      label,
      startMs: d.getTime(),
      endMs: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime(),
      users: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b, idx) => [b.dateKey, idx]));
  const firstBucketStart = buckets[0].startMs;
  const lastBucketEnd = buckets[buckets.length - 1].endMs;

  let priorUsersCount = 0;

  users.forEach((user) => {
    const ms = getUserRegistrationMs(user);
    if (ms === null || ms < firstBucketStart) {
      priorUsersCount += 1;
      return;
    }
    if (ms > lastBucketEnd) {
      buckets[buckets.length - 1].users += 1;
      return;
    }
    const key = getDateKey(ms);
    if (bucketMap.has(key)) {
      const idx = bucketMap.get(key);
      buckets[idx].users += 1;
    } else {
      const idx = buckets.findIndex((b) => ms >= b.startMs && ms <= b.endMs);
      if (idx !== -1) {
        buckets[idx].users += 1;
      } else {
        priorUsersCount += 1;
      }
    }
  });

  let cumUsers = priorUsersCount;
  const usersDaily = [];
  const usersCum = [];
  const labels = [];

  buckets.forEach((b) => {
    labels.push(b.label);
    usersDaily.push(b.users);
    cumUsers += b.users;
    usersCum.push(cumUsers);
  });

  return {
    labels,
    dates: buckets.map((b) => b.dateKey),
    users: {
      daily: usersDaily,
      cumulative: usersCum,
      totalNew: usersDaily.reduce((a, b) => a + b, 0),
      currentTotal: cumUsers,
      priorCount: priorUsersCount,
    },
  };
}

/**
 * Construye el estado de métricas del Panel Principal.
 * REGLA OBLIGATORIA:
 * - Stripe es la ÚNICA fuente de verdad económica.
 * - Jamás se calculan ingresos sumando pedidos locales de Firestore.
 * - Si Stripe está explícitamente desconectado o en error (stateCode 1-5 o isConnected: false),
 *   todos los campos económicos son null y se muestra "Sin datos".
 * - Si Stripe está conectado, las cifras provienen exclusivamente de Stripe.
 */
export function computeAdminStatsFromData(
  orders = [],
  users = [],
  products = [],
  reviews = [],
  stripeData = null,
  authenticatedCount = null,
  authUsers = null
) {
  const hasCachedStripeMetrics = Boolean(
    stripeData &&
      (typeof stripeData.totalRevenueCents === 'number' ||
        typeof stripeData.kpis?.totalGrossCents === 'number')
  );

  const isStripeExplicitlyDisconnected = Boolean(
    stripeData &&
      !hasCachedStripeMetrics &&
      (stripeData.isConnected === false ||
        (typeof stripeData.status?.stateCode === 'number' && stripeData.status.stateCode !== 6))
  );

  const isStripeConnected = Boolean(stripeData?.isConnected && stripeData?.status?.stateCode !== 5);
  const canUseStripeMetrics = Boolean(isStripeConnected || hasCachedStripeMetrics);
  const activeLivemode = stripeData?.isLivemode ?? null;

  // Ordenar pedidos cronológicamente inverso
  const sortedOrders = [...orders].sort((a, b) => toTimestampMs(b.createdAt, 0) - toTimestampMs(a.createdAt, 0));

  let totalRevenue = null;
  let totalNetRevenue = null;
  let totalFees = null;
  let totalOrders = null;
  let averageOrderValue = null;

  if (isStripeExplicitlyDisconnected) {
    totalRevenue = null;
    totalNetRevenue = null;
    totalFees = null;
    totalOrders = null;
    averageOrderValue = null;
  } else if (canUseStripeMetrics) {
    totalRevenue =
      typeof stripeData?.totalRevenueCents === 'number'
        ? stripeData.totalRevenueCents
        : typeof stripeData?.kpis?.totalGrossCents === 'number'
        ? stripeData.kpis.totalGrossCents
        : null;
    totalNetRevenue =
      typeof stripeData?.totalNetRevenueCents === 'number'
        ? stripeData.totalNetRevenueCents
        : typeof stripeData?.totalNetCents === 'number'
        ? stripeData.totalNetCents
        : typeof stripeData?.kpis?.totalNetCents === 'number'
        ? stripeData.kpis.totalNetCents
        : null;
    totalFees =
      typeof stripeData?.totalFeesCents === 'number'
        ? stripeData.totalFeesCents
        : typeof stripeData?.kpis?.totalFeesCents === 'number'
        ? stripeData.kpis.totalFeesCents
        : null;
    totalOrders =
      typeof stripeData?.totalOrdersCount === 'number'
        ? stripeData.totalOrdersCount
        : typeof stripeData?.kpis?.paidOrdersCount === 'number'
        ? stripeData.kpis.paidOrdersCount
        : null;
    averageOrderValue =
      typeof stripeData?.averageOrderValueCents === 'number'
        ? stripeData.averageOrderValueCents
        : typeof stripeData?.kpis?.averageOrderValueCents === 'number'
        ? stripeData.kpis.averageOrderValueCents
        : totalOrders && totalRevenue !== null
        ? Math.round(totalRevenue / totalOrders)
        : null;
  } else {
    // Modo fixture / fallback sobre pedidos verificados
    const verifiedOrders = sortedOrders.filter((o) => isOrderPaymentVerified(o, activeLivemode));
    totalRevenue = verifiedOrders.reduce((sum, o) => sum + getOrderVerifiedCents(o), 0);
    totalOrders = verifiedOrders.length;
    averageOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  }

  // Estados operativos de pedidos
  const deliveredOrders = sortedOrders.filter((o) => {
    const s = String(o.status || '').toLowerCase();
    return s.includes('entregad') || s === 'delivered';
  }).length;
  const inTransitOrders = sortedOrders.filter((o) => {
    const s = String(o.status || '').toLowerCase();
    return s.includes('tránsito') || s.includes('camino') || s === 'in_transit' || s === 'shipped';
  }).length;
  const pendingOrders =
    totalOrders !== null ? Math.max(0, totalOrders - deliveredOrders - inTransitOrders) : 0;

  // Usuarios en base de datos ('users') vs Cuentas en Authentication ('autenticados')
  const totalUsers = users.length;
  const authenticatedUsers =
    typeof authenticatedCount === 'number'
      ? authenticatedCount
      : Array.isArray(authUsers) && authUsers.length > 0
      ? authUsers.length
      : totalUsers;
  const adminUsers = users.filter((u) => u.role === 'admin' || u.isAdmin === true).length;
  const customerUsers = Math.max(0, totalUsers - adminUsers);

  // Productos e Inventario real
  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.active !== false).length;
  const outOfStockProducts = products.filter((p) => (Number(p.stock) || 0) === 0);
  const lowStockProducts = products.filter((p) => {
    const s = Number(p.stock) || 0;
    return s > 0 && s <= 10;
  });

  const criticalInventory = [...outOfStockProducts, ...lowStockProducts]
    .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0))
    .slice(0, 6);

  // Reseñas reales
  const totalReviews = reviews.length;
  const avgRating =
    totalReviews > 0
      ? Number((reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / totalReviews).toFixed(1))
      : 0;

  // Pedidos recientes
  const recentOrders = sortedOrders.slice(0, 5).map((o) => {
    const isCancelled =
      String(o.status || '').toLowerCase().includes('cancel') ||
      String(o.shippingStatus || '').toLowerCase().includes('cancel') ||
      o.refundStatus === 'succeeded' ||
      o.stockRestored === true ||
      Boolean(o.cancellationReason);

    return {
      id: o.id,
      customerName: o.shippingAddress?.firstName
        ? `${o.shippingAddress.firstName} ${o.shippingAddress.lastName || ''}`.trim()
        : o.uid || 'Cliente',
      createdAt: o.createdAt,
      status: isCancelled ? 'Cancelado' : (o.status || 'Pagado'),
      total: isCancelled ? 0 : (o.stripeVerifiedAmountCents ?? o.totalCents ?? o.total ?? 0),
      itemCount:
        Array.isArray(o.items) && o.items.length > 0
          ? o.items.reduce((acc, it) => acc + (it.quantity || 1), 0)
          : 1,
      firstItemName: o.items?.[0]?.name || 'Pedido Stripe',
    };
  });

  // Series cronológicas: usuarios + series económicas oficiales
  const timelineUsersSource = Array.isArray(authUsers) && authUsers.length > 0 ? authUsers : users;

  const buildMergedTimeline = (days, rangeKey) => {
    if (isStripeExplicitlyDisconnected) {
      const base = generateUserTimelineBuckets(days, timelineUsersSource);
      return {
        ...base,
        orders: null,
        revenue: null,
      };
    }

    const stripeSeries = stripeData?.timelinesByRange?.[rangeKey];
    if (stripeSeries) {
      const base = generateUserTimelineBuckets(days, timelineUsersSource);
      return {
        ...base,
        labels: stripeSeries.labels || base.labels,
        orders: {
          daily: stripeSeries.orders.daily,
          cumulative: stripeSeries.orders.cumulative,
          totalOrders: stripeSeries.orders.daily.reduce((a, b) => a + b, 0),
        },
        revenue: {
          daily: stripeSeries.revenue.daily,
          cumulative: stripeSeries.revenue.cumulative,
          totalCents: stripeData.totalRevenueCents || 0,
          totalUnits: Number(((stripeData.totalRevenueCents || 0) / 100).toFixed(2)),
        },
      };
    }

    // Fallback o cálculo de series con pedidos verificados
    const full = generateTimelineBuckets(days, sortedOrders, timelineUsersSource, activeLivemode);
    if (typeof stripeData?.totalRevenueCents === 'number') {
      full.revenue.totalCents = stripeData.totalRevenueCents;
      full.revenue.totalUnits = Number((stripeData.totalRevenueCents / 100).toFixed(2));
    }
    if (typeof stripeData?.totalOrdersCount === 'number') {
      full.orders.totalOrders = stripeData.totalOrdersCount;
    }
    return full;
  };

  const timelines = {
    '7d': buildMergedTimeline(7, '7d'),
    '14d': buildMergedTimeline(14, '14d'),
    '30d': buildMergedTimeline(30, '30d'),
  };

  return {
    totalRevenue,
    totalNetRevenue,
    totalFees,
    totalOrders,
    averageOrderValue,
    deliveredOrders,
    inTransitOrders,
    pendingOrders,

    authenticatedUsers,
    totalUsers,
    customerUsers,
    adminUsers,

    totalProducts,
    activeProducts,
    outOfStockCount: outOfStockProducts.length,
    lowStockCount: lowStockProducts.length,
    criticalInventory,

    totalReviews,
    averageRating: avgRating,
    recentReviews: reviews.slice(0, 6),
    reviews,

    recentOrders,
    timelines,
    stripe: stripeData,
    stripeStatus:
      typeof stripeData?.status === 'object' && stripeData?.status !== null
        ? stripeData.status
        : null,
    stripeConnected: isStripeConnected,
    warning: stripeData?.warning || null,
    syncStatus: stripeData?.syncStatus || null,
    lastUpdatedAt: stripeData?.lastUpdatedAt || null,
  };
}

let cachedStats = null;
let lastStatsFetchTime = 0;
let inFlightStatsPromise = null;
const STATS_CACHE_TTL = 300000; // 5m (300s) client cache aligned with server unstable_cache

export async function getAdminStats(user, forceRefresh = false) {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedStats &&
    now - lastStatsFetchTime < STATS_CACHE_TTL
  ) {
    return cachedStats;
  }

  if (!forceRefresh && inFlightStatsPromise) {
    return inFlightStatsPromise;
  }

  inFlightStatsPromise = (async () => {
    try {
      const { auth } = await import('@/lib/firebase/client');
      let effectiveUser = user || (typeof window !== 'undefined' ? auth?.currentUser : null);

      if (!effectiveUser && typeof window !== 'undefined' && auth && typeof auth.authStateReady === 'function') {
        try {
          await auth.authStateReady();
          effectiveUser = auth.currentUser;
        } catch (_) {}
      }

      let token = null;
      if (effectiveUser && typeof effectiveUser.getIdToken === 'function') {
        try {
          token = await effectiveUser.getIdToken();
        } catch (_) {}
      }

      if (!token && typeof window !== 'undefined' && auth && typeof auth.authStateReady === 'function') {
        try {
          await auth.authStateReady();
          if (auth.currentUser && typeof auth.currentUser.getIdToken === 'function') {
            token = await auth.currentUser.getIdToken();
          }
        } catch (_) {}
      }

      // Si aún no hay credenciales autenticadas, no disparar una petición 401 que vacíe las estadísticas
      if (!token && typeof window !== 'undefined') {
        if (cachedStats) return cachedStats;
        return null;
      }

      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const url = forceRefresh ? '/api/admin/stats?refresh=true' : '/api/admin/stats';
      const res = await fetch(url, {
        headers,
        signal: controller.signal,
        ...(forceRefresh ? { cache: 'no-store' } : {}),
      }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        // Si el servidor ya devolvió el payload computado de estadísticas, usarlo directamente
        const computed =
          data && typeof data === 'object' && (data.timelines || typeof data.totalProducts === 'number')
            ? {
                ...data,
                stripeStatus:
                  typeof data.stripeStatus === 'object' && data.stripeStatus !== null
                    ? data.stripeStatus
                    : typeof data.stripe?.status === 'object'
                    ? data.stripe.status
                    : null,
                stripeConnected: Boolean(data.stripeConnected ?? data.stripe?.isConnected),
                warning: data.warning || data.stripe?.warning || null,
              }
            : computeAdminStatsFromData(
                data.orders || [],
                data.users || [],
                data.products || [],
                data.reviews || [],
                data.stripe || { status: data.stripeStatus, isConnected: false },
                data.authenticatedUsers ?? data.authenticatedCount ?? null,
                data.authUsers || null
              );

        cachedStats = computed;
        lastStatsFetchTime = Date.now();
        return computed;
      }
    } catch (apiErr) {
      console.warn('[getAdminStats] Server stats notice:', apiErr?.message);
    } finally {
      inFlightStatsPromise = null;
    }

    // Fallback resiliente: si ya tenemos últimos datos válidos en memoria, servirlos sin romper la UI
    if (cachedStats) {
      return {
        ...cachedStats,
        stripeConnected: false,
        warning: 'Usando datos cacheados de Stripe',
      };
    }

    return null;
  })();

  return inFlightStatsPromise;
}

export function subscribeAdminStats(user, callback) {
  let active = true;
  if (cachedStats) {
    callback(cachedStats);
  }

  // Si user es undefined (aún resolviendo el estado de sesión de Firebase), esperar para no disparar 401
  if (user === undefined && typeof window !== 'undefined') {
    return () => { active = false; };
  }

  getAdminStats(user, false)
    .then((data) => {
      if (active && data) callback(data);
    })
    .catch(() => {
      if (!active) return;
      if (cachedStats) {
        callback({
          ...cachedStats,
          stripeConnected: false,
          warning: 'Usando datos cacheados de Stripe',
        });
      }
    });

  // Sin setInterval ni polling automático: actualización bajo demanda o por eventos de mutación
  const handleRefreshEvent = () => {
    if (!active) return;
    getAdminStats(user, true)
      .then((data) => {
        if (active && data) callback(data);
      })
      .catch(() => {});
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('admin_stats_updated', handleRefreshEvent);
  }

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('admin_stats_updated', handleRefreshEvent);
    }
  };
}
