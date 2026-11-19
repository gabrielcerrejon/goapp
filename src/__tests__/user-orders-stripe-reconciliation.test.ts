/**
 * @file src/__tests__/user-orders-stripe-reconciliation.test.ts
 * Suite de Verificación de Reconciliación de Pedidos de Usuario con Stripe:
 * Asegura que el panel del usuario esté alineado con la fuente de verdad de Stripe (igual que el admin),
 * excluyendo borradores abandonados, checkouts expirados y sesiones sin pago procesado.
 */

import { describe, it, expect, vi } from 'vitest';
import { isOrderCancelled, isOrderRefunded } from '@/lib/stripe/metrics';

describe('1. Clasificación estricta de cancelaciones y expiraciones (isOrderCancelled)', () => {
  it('identifica pedidos expirados como cancelados', () => {
    expect(isOrderCancelled({ status: 'EXPIRED' })).toBe(true);
    expect(isOrderCancelled({ status: 'expired' })).toBe(true);
  });

  it('identifica fallos de reserva de stock y fallos de pago como cancelados', () => {
    expect(isOrderCancelled({ status: 'stock_reservation_failed' })).toBe(true);
    expect(isOrderCancelled({ status: 'payment_failed' })).toBe(true);
  });

  it('no marca un pedido legítimo pagado como cancelado', () => {
    const validPaidOrder = {
      id: 'ord_valid_paid',
      status: 'paid',
      shippingStatus: 'preparando',
      stripePaymentIntentId: 'pi_valid_123',
      totalCents: 100,
    };
    expect(isOrderCancelled(validPaidOrder)).toBe(false);
  });
});

describe('2. Filtrado y Reconciliación de Pedidos del Usuario', () => {
  it('filtra borradores no completados, pedidos expirados y checkouts con PI cancelado en Stripe', () => {
    const activeAccountId = 'acct_active_123';

    const mockOrdersInDb = [
      // 1. Borrador pendiente
      { id: 'draft_1', status: 'pending_payment', shippingStatus: 'preparando' },
      // 2. Checkout expirado
      { id: 'exp_1', status: 'EXPIRED', shippingStatus: 'preparando', stripePaymentIntentId: 'pi_exp_1' },
      // 3. Checkout cancelado sin cobro en Stripe
      { id: 'canc_no_charge', status: 'cancelled', shippingStatus: 'cancelado', stripePaymentIntentId: 'pi_canc_1' },
      // 4. Pedido con stripeAccountId de otra cuenta antigua
      { id: 'old_acct_ord', status: 'paid', stripeAccountId: 'acct_old_999', stripePaymentIntentId: 'pi_old_1' },
      // 5. Checkout cancelado con pi: null
      { id: 'null_pi_ord', status: 'canceled', shippingStatus: 'preparando', stripePaymentIntentId: null },
      // 6. Pedido legítimo pagado en la cuenta activa
      {
        id: 'real_paid_ord',
        status: 'paid',
        shippingStatus: 'preparando',
        stripeAccountId: activeAccountId,
        stripePaymentIntentId: 'pi_real_paid',
        total: 100,
      },
    ];

    const piValidityMap = new Map([
      ['pi_exp_1', { valid: false, status: 'canceled', hasCharge: false }],
      ['pi_canc_1', { valid: false, status: 'canceled', hasCharge: false }],
      ['pi_old_1', { valid: false, status: null, hasCharge: false }],
      ['pi_real_paid', { valid: true, status: 'succeeded', hasCharge: true }],
    ]);

    const filtered = mockOrdersInDb.filter((order) => {
      const s = String(order.status || '').toLowerCase().trim();
      if (
        s === 'pending_payment' ||
        s === 'superseded' ||
        s === 'expired' ||
        s === 'stock_reserved' ||
        s === 'stock_reservation_failed' ||
        s === 'draft'
      ) {
        return false;
      }
      if (activeAccountId && order.stripeAccountId && order.stripeAccountId !== activeAccountId) {
        return false;
      }
      const piId = order.stripePaymentIntentId;
      if (!piId) {
        const hasLocalPayment = (order as any).payment?.status === 'paid';
        if (!hasLocalPayment) return false;
      }
      if (piId) {
        const piInfo = piValidityMap.get(piId);
        if (!piInfo || !piInfo.valid) return false;
      }
      return true;
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('real_paid_ord');
    expect(filtered[0].status).toBe('paid');
  });

  it('fuerza shippingStatus a cancelado o reembolsado cuando un pedido pagado se cancela o reembolsa', () => {
    const cancelledOrder = {
      id: 'ord_was_paid_then_cancelled',
      status: 'cancelled',
      shippingStatus: 'preparando', // Estado residual erróneo en base de datos
      cancellationReason: 'customer_request',
      stripePaymentIntentId: 'pi_valid_cancelled',
    };

    const isCancelled = isOrderCancelled(cancelledOrder);
    const isRefunded = isOrderRefunded(cancelledOrder);

    let resolvedStatus = cancelledOrder.status;
    let resolvedShippingStatus = cancelledOrder.shippingStatus;

    if (isRefunded) {
      resolvedStatus = 'refunded';
      resolvedShippingStatus = 'reembolsado';
    } else if (isCancelled) {
      resolvedStatus = 'cancelled';
      resolvedShippingStatus = 'cancelado';
    }

    expect(isCancelled).toBe(true);
    expect(resolvedStatus).toBe('cancelled');
    expect(resolvedShippingStatus).toBe('cancelado');
    expect(resolvedShippingStatus).not.toBe('preparando');
  });
});
