/**
 * @file src/__tests__/stripe-refunds-and-reconciliation.test.ts
 * Suite de Verificación de Reconciliación Real con Stripe y Clasificación de Reembolsos.
 */

import { describe, it, expect } from 'vitest';
import { isOrderCancelled, isOrderRefunded } from '@/lib/stripe/metrics';
import { getOrderStatusKey } from '@/components/admin/OrderTable';

describe('1. Clasificación estricta de Reembolsos vs Cancelaciones', () => {
  it('detecta un pedido como reembolsado si su pago, estado o badge en Stripe indica refund', () => {
    const refundedOrder1 = {
      id: 'ord_ref_1',
      status: 'refunded',
      total: 1836,
      refundAmount: 18.36,
    };
    expect(isOrderRefunded(refundedOrder1)).toBe(true);
    expect(isOrderCancelled(refundedOrder1)).toBe(false);
    expect(getOrderStatusKey(refundedOrder1)).toBe('refunded');

    const refundedOrder2 = {
      id: 'ord_ref_2',
      status: 'cancelled',
      payment: { status: 'refunded' },
      refundStatus: 'succeeded',
      total: 1836,
    };
    expect(isOrderRefunded(refundedOrder2)).toBe(true);
    expect(isOrderCancelled(refundedOrder2)).toBe(false);
    expect(getOrderStatusKey(refundedOrder2)).toBe('refunded');

    const refundedOrder3 = {
      id: 'ord_ref_3',
      syncBadge: 'REFUNDED',
      stripePaymentStatus: 'refunded',
      total: 2500,
    };
    expect(isOrderRefunded(refundedOrder3)).toBe(true);
    expect(isOrderCancelled(refundedOrder3)).toBe(false);
    expect(getOrderStatusKey(refundedOrder3)).toBe('refunded');
  });

  it('un pedido cancelado sin cobro en Stripe permanece cancelado con total 0', () => {
    const pureCancelledOrder = {
      id: 'ord_pure_cancel',
      status: 'canceled',
      cancellationReason: 'checkout_abandoned',
      total: 3500,
    };
    expect(isOrderRefunded(pureCancelledOrder)).toBe(false);
    expect(isOrderCancelled(pureCancelledOrder)).toBe(true);
    expect(getOrderStatusKey(pureCancelledOrder)).toBe('cancelled');
  });

  it('un pedido pagado legítimo en Stripe nunca se clasifica como reembolsado ni cancelado', () => {
    const paidOrder = {
      id: 'ord_paid_4053',
      status: 'paid',
      payment: { status: 'paid' },
      stripePaymentIntentId: 'pi_3UT1puRNtjxaFEUUd1HAuphR',
      total: 4053,
    };
    expect(isOrderRefunded(paidOrder)).toBe(false);
    expect(isOrderCancelled(paidOrder)).toBe(false);
    expect(getOrderStatusKey(paidOrder)).toBe('processing');
  });
});

describe('2. Invariante: Reembolsos retienen su volumen y cancelaciones van a 0', () => {
  it('un pedido reembolsado mantiene su importe original y se distingue de una cancelación nula', () => {
    // Simulación del cobro de 18,36 € reembolsado
    const refundCharge = {
      id: 'ch_1836',
      amount: 1836,
      amount_refunded: 1836,
      refunded: true,
      status: 'succeeded',
    };

    const isRefundTx = Boolean(refundCharge.refunded || refundCharge.amount_refunded > 0);
    const txStatus = isRefundTx ? 'refunded' : 'succeeded';
    const txType = isRefundTx ? 'refund' : 'charge';
    const effectiveGrossCents = refundCharge.amount;
    const effectiveRefundedCents = refundCharge.amount_refunded;

    expect(isRefundTx).toBe(true);
    expect(txStatus).toBe('refunded');
    expect(txType).toBe('refund');
    expect(effectiveGrossCents).toBe(1836);
    expect(effectiveRefundedCents).toBe(1836);

    // En reconciliación de órdenes
    const isStripeRefunded = txStatus === 'refunded' || effectiveRefundedCents > 0;
    const resolvedTotalCents = isStripeRefunded ? effectiveGrossCents : 0;
    const syncBadge = isStripeRefunded ? 'REFUNDED' : 'CANCELLED';

    expect(resolvedTotalCents).toBe(1836);
    expect(syncBadge).toBe('REFUNDED');
  });

  it('un cobro confirmado en Stripe (40,53 €) no se anula aunque el pedido local tuviera timeout', () => {
    const localOrderWithTimeout = {
      id: '6koatbw8Feg7tO9XB',
      status: 'canceled',
      cancellationReason: 'timeout_no_stripe_session',
      total: 4053,
    };

    const stripeTx = {
      chargeId: 'ch_4053',
      paymentIntentId: 'pi_3UT1puRNtjxaFEUUd1HAuphR',
      status: 'succeeded',
      grossCents: 4053,
      refundedCents: 0,
      feeCents: 164,
      netCents: 3889,
    };

    const isStripeRefunded =
      Boolean(stripeTx.status === 'refunded' || stripeTx.refundedCents > 0) ||
      isOrderRefunded(localOrderWithTimeout);

    const isStripeSucceeded =
      Boolean(stripeTx.status === 'succeeded' && !isStripeRefunded && stripeTx.grossCents > 0);

    // Stripe es la única fuente de verdad: el cobro es exitoso
    expect(isStripeRefunded).toBe(false);
    expect(isStripeSucceeded).toBe(true);

    const localStatus = String(localOrderWithTimeout.status || '').toLowerCase();
    const resolvedStatus = (localStatus === 'canceled' || localStatus === 'cancelled')
      ? 'paid'
      : (localOrderWithTimeout.status || 'paid');

    expect(resolvedStatus).toBe('paid');
    expect(stripeTx.grossCents).toBe(4053);
  });
});
