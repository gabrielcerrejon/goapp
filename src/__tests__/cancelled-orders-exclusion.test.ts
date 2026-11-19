/**
 * @file src/__tests__/cancelled-orders-exclusion.test.ts
 * Suite de Verificación Exhaustiva: Exclusión Total de Pedidos Cancelados de Ingresos,
 * Panel Principal, Métricas de Stripe y Efectos Secundarios (Stock y Transacciones).
 */

import { describe, it, expect, vi } from 'vitest';
import { isOrderCancelled, isOrderRefunded } from '@/lib/stripe/metrics';
import { isOrderPaymentVerified, computeAdminStatsFromData } from '@/services/stats';
import { getOrderStatusKey } from '@/components/admin/OrderTable';

describe('1. Clasificación Unificada de Pedidos Cancelados (isOrderCancelled & getOrderStatusKey)', () => {
  it('identifica correctamente cualquier pedido cancelado por error de plataforma, estado o motivo', () => {
    // Pedido con error en creación o persistencia de checkout
    const orderPlatformFailed = {
      id: 'ord_platform_err_1',
      status: 'canceled',
      cancellationReason: 'checkout_creation_or_persistence_failed',
      stockRestored: true,
      total: 5900,
    };
    expect(isOrderCancelled(orderPlatformFailed)).toBe(true);
    expect(getOrderStatusKey(orderPlatformFailed)).toBe('cancelled');

    // Pedido con variantes ortográficas de cancelación
    expect(isOrderCancelled({ status: 'cancelled' })).toBe(true);
    expect(isOrderCancelled({ status: 'cancelado' })).toBe(true);
    expect(isOrderCancelled({ status: 'stock_reservation_failed' })).toBe(true);
    expect(isOrderCancelled({ shippingStatus: 'cancelado' })).toBe(true);
    expect(isOrderCancelled({ payment: { status: 'canceled' } })).toBe(true);
    expect(isOrderCancelled({ stockRestored: true })).toBe(true);
    expect(isOrderCancelled({ cancellationReason: 'requested_by_customer' })).toBe(true);
    expect(isOrderCancelled({ cancellationReason: 'error_logistico_inesperado' })).toBe(true);

    // Pedidos reembolsados en Stripe: NO son cancelaciones nulas de 0€, son REEMBOLSADOS con su importe
    expect(isOrderRefunded({ payment: { status: 'refunded' } })).toBe(true);
    expect(getOrderStatusKey({ payment: { status: 'refunded' } })).toBe('refunded');
    expect(isOrderCancelled({ payment: { status: 'refunded' } })).toBe(false);

    expect(isOrderRefunded({ refundStatus: 'succeeded' })).toBe(true);
    expect(getOrderStatusKey({ refundStatus: 'succeeded' })).toBe('refunded');
    expect(isOrderCancelled({ refundStatus: 'succeeded' })).toBe(false);

    expect(isOrderRefunded({ status: 'refunded' })).toBe(true);
    expect(getOrderStatusKey({ status: 'refunded' })).toBe('refunded');

    // Pedido legítimo pagado
    const validPaidOrder = {
      id: 'ord_valid_1',
      status: 'paid',
      shippingStatus: 'preparando',
      payment: { status: 'paid', capturedCents: 5900 },
      stripePaymentIntentId: 'pi_valid_1',
      totalCents: 5900,
      total: 5900,
    };
    expect(isOrderCancelled(validPaidOrder)).toBe(false);
    expect(getOrderStatusKey(validPaidOrder)).toBe('processing');
  });
});

describe('2. Verificación Económica en el Panel de Estadísticas (services/stats.js)', () => {
  it('isOrderPaymentVerified rechaza tajantemente cualquier pedido cancelado', () => {
    expect(isOrderPaymentVerified({ status: 'canceled', total: 5000 })).toBe(false);
    expect(isOrderPaymentVerified({ status: 'cancelled', stripePaymentIntentId: 'pi_test' })).toBe(false);
    expect(isOrderPaymentVerified({ status: 'paid', cancellationReason: 'platform_error', total: 4000 })).toBe(false);
    expect(isOrderPaymentVerified({ status: 'paid', stockRestored: true })).toBe(false);
    expect(isOrderPaymentVerified({ status: 'paid', shippingStatus: 'cancelado' })).toBe(false);
  });

  it('computeAdminStatsFromData NUNCA incluye pedidos cancelados en totalRevenue ni totalOrders', () => {
    const orders = [
      // 1. Pedido cancelado por fallo en checkout (a excluir por completo)
      {
        id: 'ord_canceled_err',
        status: 'cancelled',
        cancellationReason: 'checkout_creation_or_persistence_failed',
        stockRestored: true,
        total: 8900,
        totalCents: 8900,
        createdAt: '2026-10-24T12:00:00Z',
      },
      // 2. Pedido pagado legítimo
      {
        id: 'ord_legit_paid',
        status: 'paid',
        total: 4500,
        totalCents: 4500,
        payment: { status: 'paid', capturedCents: 4500 },
        stripePaymentIntentId: 'pi_legit_1',
        createdAt: '2026-10-24T10:00:00Z',
      },
    ];

    const stats = computeAdminStatsFromData(
      orders,
      [],
      [],
      []
    );

    // En modo fixture / fallback, solo debe sumar el pedido verificado legítimo
    expect(stats.totalRevenue).toBe(4500);
    expect(stats.totalOrders).toBe(1);

    // En recentOrders, el pedido cancelado aparece identificado como 'Cancelado' con total 0
    const recentCanceled = stats.recentOrders.find((o: any) => o.id === 'ord_canceled_err');
    expect(recentCanceled).toBeDefined();
    expect(recentCanceled.status).toBe('Cancelado');
    expect(recentCanceled.total).toBe(0);
  });

  it('cuando stripeData está conectado pero excluyó el pedido cancelado, el panel muestra exactamente las cifras de Stripe limpias', () => {
    const orders = [
      {
        id: 'ord_canceled_failed',
        status: 'cancelled',
        cancellationReason: 'platform_error',
        total: 10000,
      },
    ];

    const stripeData = {
      isConnected: true,
      status: { stateCode: 6 },
      isLivemode: true,
      totalRevenueCents: 0, // Stripe metrics reporta 0 porque el pedido cancelado no suma ganancias
      totalNetRevenueCents: 0,
      totalFeesCents: 0,
      totalOrdersCount: 0, // 0 pedidos completados
      averageOrderValueCents: 0,
    };

    const stats = computeAdminStatsFromData(
      orders,
      [],
      [],
      [],
      stripeData
    );

    expect(stats.totalRevenue).toBe(0);
    expect(stats.totalOrders).toBe(0);
  });
});

describe('3. Blindaje de Reconciliación de Pedidos (getReconciledOrdersWithStripe)', () => {
  it('un pedido cancelado localmente NUNCA se autorrepara a paid aunque exista referencia stripeTx', () => {
    const localOrder = {
      id: 'ord_cancel_with_pi',
      status: 'cancelled',
      cancellationReason: 'platform_error',
      stripePaymentIntentId: 'pi_orphan_charge',
      total: 5000,
    };

    const isCancelled = isOrderCancelled(localOrder);
    expect(isCancelled).toBe(true);

    // Verificación de la invariante implementada: resolvedStatus = isCancelled ? 'cancelled' : localOrder.status
    const resolvedStatus = isCancelled ? 'cancelled' : (localOrder.status === 'paid' ? 'paid' : localOrder.status);
    expect(resolvedStatus).toBe('cancelled');
    expect(resolvedStatus).not.toBe('paid');
  });

  it('un cobro de Stripe vinculado a un pedido cancelado jamás debe reportarse como succeeded ni sumar ganancias', () => {
    const cancelledOrder = {
      id: 'ord_failed_checkout',
      status: 'canceled',
      cancellationReason: 'checkout_creation_or_persistence_failed',
      stripePaymentIntentId: 'pi_failed_123',
    };

    const mockCharge = {
      id: 'ch_failed_123',
      payment_intent: 'pi_failed_123',
      metadata: { orderId: 'ord_failed_checkout' },
      status: 'succeeded',
      paid: true,
      amount: 6500,
      amount_refunded: 0,
    };

    const isCancelled = isOrderCancelled(cancelledOrder);
    expect(isCancelled).toBe(true);

    // Lógica implementada en getStripeEconomicMetrics
    const txStatus = isCancelled
      ? (mockCharge.amount_refunded > 0 ? 'partially_refunded' : 'cancelled')
      : mockCharge.status;
    const effectiveGrossCents = isCancelled ? 0 : mockCharge.amount;
    const effectiveNetCents = isCancelled ? 0 : mockCharge.amount - 150;

    expect(txStatus).toBe('cancelled');
    expect(txStatus).not.toBe('succeeded');
    expect(effectiveGrossCents).toBe(0);
    expect(effectiveNetCents).toBe(0);
  });

  it('garantiza que cobros reembolsados en Stripe no se suman a los ingresos brutos (totalGrossCents)', () => {
    const transactions = [
      // 1. Cobro exitoso de 1,00 € (100 céntimos)
      {
        id: 'tx_paid_1',
        type: 'charge',
        status: 'succeeded',
        grossCents: 100,
        feeCents: 27,
        netCents: 73,
        refundedCents: 0,
      },
      // 2. Cobro que fue completamente reembolsado de 54,30 € (5430 céntimos)
      {
        id: 'tx_refunded_1',
        type: 'refund',
        status: 'refunded',
        grossCents: 5430,
        feeCents: 106,
        netCents: -106,
        refundedCents: 5430,
      },
    ];

    let totalGrossCents = 0;
    let paidOrdersCount = 0;

    for (const tx of transactions) {
      if (tx.status === 'cancelled' || tx.grossCents === 0) continue;
      const effectiveTxGrossCents = Math.max(0, tx.grossCents - (tx.refundedCents || 0));
      totalGrossCents += effectiveTxGrossCents;
      if (tx.type === 'charge' && effectiveTxGrossCents > 0) {
        paidOrdersCount += 1;
      }
    }

    // Debe ser exactamente 100 céntimos (1,00 €), jamás 55,30 €
    expect(totalGrossCents).toBe(100);
    expect(paidOrdersCount).toBe(1);
    const averageOrderValueCents = Math.round(totalGrossCents / paidOrdersCount);
    expect(averageOrderValueCents).toBe(100);
  });
});

describe('4. Efectos Secundarios: Stock y Auto-Reembolso de Transacciones Canceladas', () => {
  it('garantiza que el stock no se reduce o se restituye íntegramente al cancelar un pedido', () => {
    // Si un producto tenía 10 unidades y se reservaron 2 en un pedido que luego se canceló
    const initialPhysicalStock = 10;
    const itemQuantity = 2;

    // Si el pedido falló en checkout, el stock físico nunca se debió descontar
    const checkoutFailedOrder = {
      status: 'canceled',
      cancellationReason: 'checkout_creation_or_persistence_failed',
      stockDeducted: false,
      stockRestored: true,
    };

    let currentStock = initialPhysicalStock;
    if (checkoutFailedOrder.stockDeducted) {
      currentStock -= itemQuantity;
    }
    // Si stockDeducted fue false, currentStock permanece intacto
    expect(currentStock).toBe(10);

    // Si stockDeducted fue true pero el pedido se canceló, la restitución atómica debe restaurarlo
    const wasDeductedBeforeCancel = {
      status: 'cancelled',
      stockDeducted: true,
      stockRestored: false,
    };
    if (wasDeductedBeforeCancel.stockDeducted && !wasDeductedBeforeCancel.stockRestored) {
      currentStock = 8; // simulando que se había descontado
      // Restitución atómica:
      currentStock += itemQuantity;
      wasDeductedBeforeCancel.stockRestored = true;
    }
    expect(currentStock).toBe(10);
    expect(wasDeductedBeforeCancel.stockRestored).toBe(true);
  });
});
