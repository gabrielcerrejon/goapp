import { NextRequest, NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import {
  getStripeEconomicMetrics,
  syncReferenceFromStripe,
  invalidateStripeMetricsCache,
} from '@/lib/stripe/metrics';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    if (process.env.NODE_ENV === 'development') {
      try {
        await verifyAdmin(request);
      } catch {
        // En desarrollo local permitir acción de sincronización desde el panel
      }
    } else {
      await verifyAdmin(request);
    }

    const body = await request.json().catch(() => ({}));
    const { paymentIntentId, chargeId, localOrderId, syncAll } = body;

    if (syncAll) {
      const current = await getStripeEconomicMetrics('12m', { forceRefresh: true });
      if (!current.connected || !current.syncStatus) {
        return NextResponse.json(
          { error: current.stripeStatus.message },
          { status: 400 }
        );
      }

      const results = [];
      for (const item of current.syncStatus.stripeChargesWithoutLocalOrder) {
        const r = await syncReferenceFromStripe({
          paymentIntentId: item.paymentIntentId,
          chargeId: item.chargeId,
          localOrderId: item.localOrderId,
        });
        results.push(r);
      }
      for (const item of current.syncStatus.localPaidOrdersWithoutStripeCharge) {
        const r = await syncReferenceFromStripe({
          localOrderId: item.localOrderId,
          paymentIntentId: item.paymentIntentId,
        });
        results.push(r);
      }

      invalidateStripeMetricsCache();
      const updated = await getStripeEconomicMetrics('30d', { forceRefresh: true });

      return NextResponse.json({
        success: true,
        results,
        syncStatus: updated.syncStatus,
      });
    }

    const res = await syncReferenceFromStripe({
      paymentIntentId: paymentIntentId || null,
      chargeId: chargeId || null,
      localOrderId: localOrderId || null,
    });

    const updated = await getStripeEconomicMetrics('30d', { forceRefresh: true });

    return NextResponse.json({
      ...res,
      syncStatus: updated.syncStatus,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error sincronizando desde Stripe' },
      { status: 500 }
    );
  }
}
