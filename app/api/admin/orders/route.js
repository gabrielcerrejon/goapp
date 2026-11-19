import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { getReconciledOrdersWithStripe } from '@/lib/stripe/metrics';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';
import { isOrderConfirmedWithLabel } from '@/services/orders';

export const dynamic = 'force-dynamic';

const getCachedReconciledOrders = unstable_cache(
  async () => getReconciledOrdersWithStripe({ forceRefresh: false }),
  ['admin-reconciled-orders-v2'],
  {
    tags: [CACHE_TAGS.ORDERS, CACHE_TAGS.STATS],
    revalidate: 120,
  }
);

export async function GET(request) {
  try {
    await verifyAdmin(request);

    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === 'true';

    let reconciled;
    if (forceRefresh) {
      try {
        revalidateTag(CACHE_TAGS.ORDERS);
        revalidateTag(CACHE_TAGS.STATS);
      } catch {}
      invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS]);
      reconciled = await getReconciledOrdersWithStripe({ forceRefresh: true });
    } else {
      try {
        reconciled = await getCachedReconciledOrders();
      } catch {
        reconciled = await getReconciledOrdersWithStripe({ forceRefresh: false });
      }
    }

    const confirmedOrdersWithLabel = (reconciled.orders || []).filter(isOrderConfirmedWithLabel);

    return NextResponse.json({
      orders: confirmedOrdersWithLabel,
      stripeStatus: reconciled.stripeStatus,
      connected: reconciled.connected,
      syncStatus: reconciled.syncStatus,
      lastUpdatedAt: reconciled.lastUpdatedAt,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in GET /api/admin/orders:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
