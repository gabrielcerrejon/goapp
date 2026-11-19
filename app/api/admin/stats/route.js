import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB, adminAuth } from '@/lib/firebase/admin';
import { computeAdminStatsFromData } from '@/services/stats';
import {
  getStripeEconomicMetrics,
  getReconciledOrdersWithStripe,
  withStripeTimeout,
  STRIPE_API_TIMEOUT_MS,
} from '@/lib/stripe/metrics';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

let lastValidDashboardPayload = null;

/**
 * Consulta optimizada de Firestore y Stripe para estadísticas del panel de administración:
 * - Envuelve las llamadas a Stripe en un try/catch defensivo con AbortController de 4 segundos.
 * - Usa agregaciones nativas `.count()` y proyecciones `.select(...)` en Firestore Admin SDK.
 * - Se persiste en el Data Cache compartido de Vercel mediante `unstable_cache` (300s / 5 min) con tag `'admin-stats'`.
 */
async function computeDashboardStatsPayload(forceRefresh = false) {
  let stripeMetrics = null;
  let stripeFailed = false;

  try {
    stripeMetrics = await withStripeTimeout(
      () => getStripeEconomicMetrics('30d', { forceRefresh }),
      STRIPE_API_TIMEOUT_MS
    );
    if (!stripeMetrics || !stripeMetrics.connected || stripeMetrics.stripeStatus?.stateCode !== 6) {
      stripeFailed = true;
    }
  } catch (err) {
    stripeFailed = true;
    const errMsg = err instanceof Error ? err.message : 'Timeout al contactar con Stripe (4s)';
    stripeMetrics = {
      connected: false,
      stripeConnected: false,
      warning: 'Usando datos cacheados de Stripe',
      fromCache: true,
      lastUpdatedAt: new Date().toISOString(),
      stripeStatus: {
        stateCode: 5,
        status: 'API_ERROR',
        isConnected: false,
        isLivemode: null,
        mode: null,
        message: 'Usando datos cacheados de Stripe',
        messages: {
          'es-ES': 'Usando datos cacheados de Stripe',
          'en-US': 'Using cached Stripe data',
          'fr-FR': 'Utilisation des données Stripe en cache',
        },
        webhookHealth: null,
        errorDetail: errMsg,
        checkedAt: new Date().toISOString(),
        warning: 'Usando datos cacheados de Stripe',
      },
      kpis: lastValidDashboardPayload?.stripe?.kpis || null,
      timelinesByRange: lastValidDashboardPayload?.stripe?.timelinesByRange || null,
      timeline: lastValidDashboardPayload?.stripe?.timeline || null,
      transactions: lastValidDashboardPayload?.stripe?.transactions || null,
      syncStatus: lastValidDashboardPayload?.syncStatus || null,
    };
  }

  const [
    reconciledOrdersResult,
    fallbackOrdersSnap,
    usersCountSnap,
    usersSnap,
    productsCountSnap,
    productsSnap,
    reviewsGroupSnap,
    authListResult,
  ] = await Promise.all([
    withStripeTimeout(
      () =>
        getReconciledOrdersWithStripe({
          forceRefresh: false,
          precomputedMetrics: stripeMetrics,
        }),
      STRIPE_API_TIMEOUT_MS
    ).catch(() => ({ orders: [] })),
    stripeFailed && adminDB
      ? adminDB
          .collection('orders')
          .select(
            'orderNumber',
            'uid',
            'status',
            'shippingStatus',
            'total',
            'totalCents',
            'payment',
            'stripePaymentIntentId',
            'stripeChargeId',
            'createdAt',
            'customerEmail',
            'shippingAddress',
            'syncBadge',
            'stripePaymentStatus',
            'items',
            'refundStatus',
            'stockRestored',
            'cancellationReason'
          )
          .limit(50)
          .get()
          .catch(() => ({ docs: [] }))
      : Promise.resolve({ docs: [] }),
    adminDB
      .collection('users')
      .count()
      .get()
      .catch(() => null),
    adminDB
      .collection('users')
      .select('role', 'isAdmin', 'createdAt', 'updatedAt', 'avatarUrl', 'photoURL')
      .limit(100)
      .get()
      .catch(() => ({ docs: [] })),
    adminDB
      .collection('products')
      .count()
      .get()
      .catch(() => null),
    adminDB
      .collection('products')
      .select('name', 'slug', 'stock', 'active', 'price', 'images', 'category', 'categoryId')
      .limit(100)
      .get()
      .catch(() => ({ docs: [] })),
    adminDB
      .collectionGroup('reviews')
      .limit(50)
      .get()
      .catch(() => ({ docs: [] })),
    adminAuth
      ? adminAuth.listUsers(200).catch(() => ({ users: [] }))
      : Promise.resolve({ users: [] }),
  ]);

  const rawUsers = (usersSnap?.docs || []).map((doc) => ({ id: doc.id, ...doc.data() }));

  // Identificar cuentas de administrador y clientes de forma exacta
  const adminUids = new Set();
  (authListResult?.users || []).forEach((u) => {
    if (u.customClaims?.admin === true) {
      adminUids.add(u.uid);
    }
  });
  rawUsers.forEach((u) => {
    if (u.role === 'admin' || u.isAdmin === true) {
      adminUids.add(u.id);
    }
  });

  const users = rawUsers.map((u) => ({
    id: u.id,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    role: adminUids.has(u.id) ? 'admin' : (u.role || 'user'),
    isAdmin: adminUids.has(u.id) || u.role === 'admin' || u.isAdmin === true,
  }));

  const firestoreTotalCount = usersCountSnap?.data?.()?.count ?? users.length;
  const authenticatedUsersCount = firestoreTotalCount;

  const products = (productsSnap?.docs || []).map((doc) => {
    const p = doc.data();
    return {
      id: doc.id,
      name: p.name,
      slug: p.slug,
      stock: p.stock,
      active: p.active,
      price: p.price,
      images: p.images?.[0] ? [p.images[0]] : [],
    };
  });

  const prodMap = new Map();
  products.forEach((p) => {
    prodMap.set(p.id, p);
  });

  const userAvatarMap = new Map();
  rawUsers.forEach((u) => {
    userAvatarMap.set(u.id, u.avatarUrl || u.photoURL || null);
  });

  // Sin bucle N+1 por producto: solo collectionGroup o colección raíz con límite estricto
  let rawReviewDocs = reviewsGroupSnap?.docs || [];
  if (rawReviewDocs.length === 0) {
    try {
      const topReviewsSnap = await adminDB.collection('reviews').limit(50).get();
      rawReviewDocs = topReviewsSnap.docs || [];
    } catch {
      rawReviewDocs = [];
    }
  }

  const reviews = rawReviewDocs.map((doc) => {
    const data = doc.data();
    const parentProdId = doc.ref.parent?.parent?.id;
    const productId = data.productId || parentProdId || '';
    const prod = prodMap.get(productId);
    const uAvatar = data.userId ? userAvatarMap.get(data.userId) : null;

    let createdAtMs = Date.now();
    if (data.createdAt?.toMillis) {
      createdAtMs = data.createdAt.toMillis();
    } else if (data.createdAt?._seconds) {
      createdAtMs = data.createdAt._seconds * 1000;
    } else if (typeof data.createdAt === 'number') {
      createdAtMs = data.createdAt;
    } else if (data.createdAt) {
      createdAtMs = new Date(data.createdAt).getTime() || Date.now();
    }

    return {
      id: doc.id,
      productId,
      userId: data.userId || null,
      authorPhoto: data.authorPhoto || data.avatarUrl || uAvatar || null,
      productName: prod?.name || data.productName || 'Prenda Puro Reset',
      productSlug: prod?.slug || data.productSlug || '',
      productImage: prod?.images?.[0] || data.productImage || '',
      categoryId: prod?.categoryId || data.categoryId || '',
      categoryName: prod?.category || data.categoryName || 'Catálogo',
      authorName: data.authorName || 'Cliente',
      rating: Number(data.rating) || 5,
      comment: data.comment || '',
      verifiedPurchase: Boolean(data.verifiedPurchase),
      deliveryExperience: data.deliveryExperience || '',
      adminReply: data.adminReply || null,
      adminAuthor: data.adminAuthor || null,
      createdAt: createdAtMs,
    };
  });

  const rawOrdersList =
    Array.isArray(reconciledOrdersResult?.orders) && reconciledOrdersResult.orders.length > 0
      ? reconciledOrdersResult.orders
      : (fallbackOrdersSnap?.docs || []).map((doc) => ({ id: doc.id, ...doc.data() }));

  const orders = rawOrdersList.slice(0, 50).map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    shippingStatus: o.shippingStatus,
    total: o.total,
    totalCents: o.totalCents,
    payment: o.payment,
    stripePaymentIntentId: o.stripePaymentIntentId,
    stripeChargeId: o.stripeChargeId,
    refundStatus: o.refundStatus,
    stockRestored: o.stockRestored,
    cancellationReason: o.cancellationReason,
    createdAt: o.createdAt,
    customerEmail: o.customerEmail,
    shippingAddress: o.shippingAddress
      ? {
          firstName: o.shippingAddress.firstName,
          lastName: o.shippingAddress.lastName,
          city: o.shippingAddress.city,
        }
      : null,
    syncBadge: o.syncBadge,
    stripePaymentStatus: o.stripePaymentStatus,
    items: (o.items || []).map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.name,
      quantity: i.quantity,
      price: i.price,
      image: typeof i.image === 'string' && !i.image.startsWith('data:image/') ? i.image : '',
    })),
  }));

  const isStripeConnected = Boolean(
    stripeMetrics?.connected && stripeMetrics?.stripeStatus?.stateCode === 6
  );
  const hasKpis = Boolean(stripeMetrics?.kpis);

  const stripePayloadForStats = hasKpis
    ? {
        isConnected: isStripeConnected,
        fromCache: !isStripeConnected || Boolean(stripeMetrics?.fromCache),
        warning: isStripeConnected ? null : 'Usando datos cacheados de Stripe',
        stateCode: stripeMetrics.stripeStatus?.stateCode ?? 6,
        status: stripeMetrics.stripeStatus,
        isLivemode: stripeMetrics.stripeStatus?.isLivemode ?? stripeMetrics.kpis?.isLivemode ?? null,
        mode: stripeMetrics.stripeStatus?.mode ?? stripeMetrics.kpis?.mode ?? null,
        kpis: stripeMetrics.kpis,
        totalRevenueCents: stripeMetrics.kpis?.totalGrossCents ?? 0,
        totalGrossCents: stripeMetrics.kpis?.totalGrossCents ?? 0,
        totalNetRevenueCents: stripeMetrics.kpis?.totalNetCents ?? 0,
        totalNetCents: stripeMetrics.kpis?.totalNetCents ?? 0,
        totalFeesCents: stripeMetrics.kpis?.totalFeesCents ?? 0,
        totalRefundsCents: stripeMetrics.kpis?.totalRefundsCents ?? 0,
        totalOrdersCount:
          stripeMetrics.kpis?.paidOrdersCount ?? stripeMetrics.kpis?.chargesCount ?? 0,
        averageOrderValueCents: stripeMetrics.kpis?.averageOrderValueCents ?? 0,
        averageTicketCents: stripeMetrics.kpis?.averageOrderValueCents ?? 0,
        availableBalanceCents: stripeMetrics.kpis?.availableBalanceCents ?? 0,
        pendingBalanceCents: stripeMetrics.kpis?.pendingBalanceCents ?? 0,
        currency: 'EUR',
        timelinesByRange: stripeMetrics.timelinesByRange,
        timeline: stripeMetrics.timeline,
        transactions: (stripeMetrics.transactions || []).slice(0, 50),
        syncStatus: stripeMetrics.syncStatus,
      }
    : null;

  const stats = computeAdminStatsFromData(
    orders,
    users,
    products,
    reviews,
    stripePayloadForStats,
    authenticatedUsersCount
  );

  if (productsCountSnap?.data?.()?.count !== undefined) {
    stats.totalProductsCount = productsCountSnap.data().count;
    stats.totalProducts = productsCountSnap.data().count;
  }

  if (usersCountSnap?.data?.()?.count !== undefined) {
    stats.totalUsers = usersCountSnap.data().count;
    stats.customerUsers = Math.max(0, stats.totalUsers - adminUids.size);
    stats.adminUsers = adminUids.size;
    stats.authenticatedUsers = usersCountSnap.data().count;
  }

  const finalPayload = {
    ...stats,
    orders,
    users,
    products,
    stripe: stripePayloadForStats || {
      isConnected: false,
      fromCache: true,
      warning: 'Usando datos cacheados de Stripe',
      status: stripeMetrics?.stripeStatus || null,
    },
    stripeStatus: stripeMetrics?.stripeStatus || null,
    stripeConnected: isStripeConnected,
    ...(isStripeConnected ? {} : { warning: 'Usando datos cacheados de Stripe' }),
    syncStatus: stripeMetrics?.syncStatus || null,
    lastUpdatedAt: stripeMetrics?.lastUpdatedAt || new Date().toISOString(),
  };

  if (isStripeConnected || finalPayload.totalRevenue !== null) {
    lastValidDashboardPayload = finalPayload;
  }

  return finalPayload;
}

const getCachedDashboardStats = unstable_cache(
  async () => computeDashboardStatsPayload(false),
  ['admin-dashboard-stats-v3'],
  {
    tags: [
      'admin-stats',
      CACHE_TAGS.ADMIN_STATS,
      CACHE_TAGS.STATS,
      CACHE_TAGS.ORDERS,
      CACHE_TAGS.PRODUCTS,
      CACHE_TAGS.USERS,
      CACHE_TAGS.REVIEWS,
    ],
    revalidate: 300,
  }
);

export async function GET(request) {
  try {
    await verifyAdmin(request);

    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === 'true';

    if (forceRefresh) {
      try {
        revalidateTag('admin-stats');
        revalidateTag(CACHE_TAGS.STATS);
        revalidateTag(CACHE_TAGS.ORDERS);
      } catch {}
      invalidateCacheTags([CACHE_TAGS.ADMIN_STATS, CACHE_TAGS.STATS, CACHE_TAGS.ORDERS]);
      const freshData = await computeDashboardStatsPayload(true);
      return NextResponse.json(freshData);
    }

    try {
      const cachedData = await getCachedDashboardStats();
      return NextResponse.json(cachedData);
    } catch {
      if (lastValidDashboardPayload) {
        return NextResponse.json({
          ...lastValidDashboardPayload,
          stripeConnected: false,
          warning: 'Usando datos cacheados de Stripe',
        });
      }
      const fallbackData = await computeDashboardStatsPayload(false);
      return NextResponse.json(fallbackData);
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in GET /api/admin/stats:', error);
    if (lastValidDashboardPayload) {
      return NextResponse.json({
        ...lastValidDashboardPayload,
        stripeConnected: false,
        warning: 'Usando datos cacheados de Stripe',
      });
    }
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
