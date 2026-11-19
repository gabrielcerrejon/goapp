import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isOrderRefunded, getOrderStatusKey } from '@/components/admin/OrderTable';

describe('Blindaje e Inmutabilidad de Pedidos Reembolsados', () => {
  it('isOrderRefunded identifica como reembolsado cualquier pedido con status refunded, isLocked o locked', () => {
    expect(isOrderRefunded({ status: 'refunded' })).toBe(true);
    expect(isOrderRefunded({ status: 'reembolsado' })).toBe(true);
    expect(isOrderRefunded({ paymentStatus: 'refunded' })).toBe(true);
    expect(isOrderRefunded({ stripePaymentStatus: 'refunded' })).toBe(true);
    expect(isOrderRefunded({ isLocked: true })).toBe(true);
    expect(isOrderRefunded({ locked: true })).toBe(true);
    expect(isOrderRefunded({ cannotBeModified: true })).toBe(true);
    expect(isOrderRefunded({ status: 'processing', refundAmount: 50 })).toBe(true);
  });

  it('getOrderStatusKey devuelve "refunded" para pedidos bloqueados tras devolución', () => {
    const lockedOrder = {
      id: 'ord_123',
      status: 'refunded',
      isLocked: true,
      locked: true,
      cannotBeModified: true,
    };
    expect(getOrderStatusKey(lockedOrder)).toBe('refunded');
  });

  it('pedidos normales no bloqueados ni cancelados no devuelven refunded', () => {
    const normalOrder = {
      id: 'ord_456',
      status: 'processing',
      paymentStatus: 'paid',
    };
    expect(isOrderRefunded(normalOrder)).toBe(false);
    expect(getOrderStatusKey(normalOrder)).toBe('processing');
  });
});
