import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import {
  getStripeEconomicMetrics,
  syncReferenceFromStripe,
  withStripeTimeout,
  STRIPE_API_TIMEOUT_MS,
} from '@/lib/stripe/metrics';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

let lastValidRevenueByRange = new Map();

const getCachedRevenueMetrics = unstable_cache(
  async (range) => getStripeEconomicMetrics(range, { forceRefresh: false }),
  ['admin-revenue-metrics-v3'],
  {
    tags: ['admin-stats', CACHE_TAGS.ADMIN_STATS, CACHE_TAGS.ORDERS, CACHE_TAGS.STATS],
    revalidate: 300,
  }
);

/**
 * GET /api/admin/revenue
 * Devuelve las métricas económicas oficiales y en tiempo real obtenidas de Stripe (cacheadas 300s con tag 'admin-stats').
 */
export async function GET(request) {
  try {
    await verifyAdmin(request);

    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range') || '30d';
    const forceRefresh =
      searchParams.get('refresh') === 'true' || searchParams.get('force') === 'true';

    let metrics;
    try {
      if (forceRefresh) {
        try {
          revalidateTag('admin-stats');
          revalidateTag(CACHE_TAGS.ORDERS);
          revalidateTag(CACHE_TAGS.STATS);
        } catch {}
        invalidateCacheTags([CACHE_TAGS.ADMIN_STATS, CACHE_TAGS.ORDERS, CACHE_TAGS.STATS]);
        metrics = await withStripeTimeout(
          () => getStripeEconomicMetrics(range, { forceRefresh: true }),
          STRIPE_API_TIMEOUT_MS
        );
      } else {
        try {
          metrics = await withStripeTimeout(
            () => getCachedRevenueMetrics(range),
            STRIPE_API_TIMEOUT_MS
          );
        } catch {
          metrics = await withStripeTimeout(
            () => getStripeEconomicMetrics(range, { forceRefresh: false }),
            STRIPE_API_TIMEOUT_MS
          );
        }
      }
    } catch (stripeErr) {
      const cached = lastValidRevenueByRange.get(range) || lastValidRevenueByRange.get('30d');
      if (cached) {
        return NextResponse.json({
          ...cached,
          connected: false,
          stripeConnected: false,
          fromCache: true,
          warning: 'Usando datos cacheados de Stripe',
        });
      }
      throw stripeErr;
    }

    if (metrics && (metrics.connected || metrics.kpis)) {
      lastValidRevenueByRange.set(range, metrics);
    }

    return NextResponse.json({
      ...metrics,
      stripeConnected: Boolean(metrics?.connected && metrics?.stripeStatus?.stateCode === 6),
      ...(metrics?.connected && metrics?.stripeStatus?.stateCode === 6
        ? {}
        : { warning: metrics?.warning || 'Usando datos cacheados de Stripe' }),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[GET /api/admin/revenue] Error:', error);
    const cached = lastValidRevenueByRange.get('30d');
    if (cached) {
      return NextResponse.json({
        ...cached,
        connected: false,
        stripeConnected: false,
        fromCache: true,
        warning: 'Usando datos cacheados de Stripe',
      });
    }
    return NextResponse.json(
      {
        connected: false,
        stripeConnected: false,
        warning: 'Usando datos cacheados de Stripe',
        error: error.message || 'Error interno consultando métricas de Stripe',
      },
      { status: 200 }
    );
  }
}

/**
 * POST /api/admin/revenue
 * Acción "Sincronizar desde Stripe" (Backfill / Reconciliación idempotente).
 */
export async function POST(request) {
  try {
    await verifyAdmin(request);

    const body = await request.json().catch(() => ({}));
    const { paymentIntentId, chargeId, localOrderId } = body;

    const result = await syncReferenceFromStripe({
      paymentIntentId: paymentIntentId || null,
      chargeId: chargeId || null,
      localOrderId: localOrderId || null,
    });

    try {
      revalidateTag('admin-stats');
      revalidateTag(CACHE_TAGS.ORDERS);
      revalidateTag(CACHE_TAGS.STATS);
    } catch {}
    invalidateCacheTags([CACHE_TAGS.ADMIN_STATS, CACHE_TAGS.ORDERS, CACHE_TAGS.STATS]);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[POST /api/admin/revenue] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Error al sincronizar referencia desde Stripe' },
      { status: 400 }
    );
  }
}
