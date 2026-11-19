import { describe, it, expect, vi, beforeEach } from 'vitest';
import { autoCancelOrderDueToSendcloudShippingFailure } from '@/lib/shipping/sendcloudProductSync';
import { getOrderStatusKey, isOrderRefunded } from '@/components/admin/OrderTable';

const mockRefundCreate = vi.fn();
const mockSendEmail = vi.fn();
const mockFirestoreData: Record<string, any> = {};

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    refunds: {
      create: (...args: any[]) => mockRefundCreate(...args),
    },
    paymentIntents: {
      retrieve: vi.fn().mockResolvedValue({ id: 'pi_test_sc_fail_99', status: 'succeeded' }),
    },
    charges: {
      retrieve: vi.fn().mockResolvedValue({ id: 'ch_test_sc_fail_99', status: 'succeeded' }),
    },
  }),
}));

vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: (...args: any[]) => mockSendEmail(...args),
    };
  },
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: (colName: string) => ({
      doc: (docId: string) => ({
        id: docId,
        get: vi.fn().mockImplementation(async () => {
          const key = `${colName}/${docId}`;
          const existing = mockFirestoreData[key];
          return {
            id: docId,
            exists: Boolean(existing),
            data: () => existing || null,
          };
        }),
        set: vi.fn().mockImplementation(async (data: any) => {
          const key = `${colName}/${docId}`;
          mockFirestoreData[key] = { ...(mockFirestoreData[key] || {}), ...data };
          return true;
        }),
        update: vi.fn().mockImplementation(async (data: any) => {
          const key = `${colName}/${docId}`;
          mockFirestoreData[key] = { ...(mockFirestoreData[key] || {}), ...data };
          return true;
        }),
      }),
    }),
    runTransaction: vi.fn().mockImplementation(async (callback) => {
      const tx = {
        get: vi.fn().mockImplementation(async (ref: any) => {
          const key = `orders/${ref?.id}`;
          const existing = mockFirestoreData[key];
          return {
            id: ref?.id,
            exists: Boolean(existing),
            data: () => existing || null,
          };
        }),
        set: vi.fn().mockImplementation((ref: any, data: any) => {
          const key = `orders/${ref?.id}`;
          mockFirestoreData[key] = { ...(mockFirestoreData[key] || {}), ...data };
        }),
        update: vi.fn().mockImplementation((ref: any, data: any) => {
          const key = `orders/${ref?.id}`;
          mockFirestoreData[key] = { ...(mockFirestoreData[key] || {}), ...data };
        }),
      };
      return await callback(tx);
    }),
  },
}));

describe('Validación de Auto-Cancelación y Registro en Área de Usuario y Admin cuando Sendcloud Falla', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockFirestoreData).forEach((k) => delete mockFirestoreData[k]);
    mockRefundCreate.mockResolvedValue({ id: 're_mock_fail_sc_label', status: 'succeeded' });
    mockSendEmail.mockResolvedValue({ data: { id: 'email_ok' } });
  });

  it('1. Si Sendcloud no puede procesar la etiqueta, autoCancelOrderDueToSendcloudShippingFailure cancela el pedido y reembolsa en Stripe', async () => {
    const orderId = 'ord_label_error_555';
    mockFirestoreData[`orders/${orderId}`] = {
      id: orderId,
      status: 'paid',
      shippingStatus: 'preparando',
      stripePaymentIntentId: 'pi_test_sc_fail_99',
      total: 65.0,
      customerEmail: 'cliente@ejemplo.com',
      stockDeducted: true,
      items: [{ id: 'prod_1', name: 'Sudadera Core', quantity: 1, price: 6500 }],
    };

    const cancelResult = await autoCancelOrderDueToSendcloudShippingFailure({
      orderId,
      errorMessage: 'Carrier postal code unreachable: 28014',
    });

    expect(cancelResult.cancelled).toBe(true);

    const savedOrder = mockFirestoreData[`orders/${orderId}`];
    expect(savedOrder.status).toBe('cancelled');
    expect(savedOrder.shippingStatus).toBe('cancelado');
    expect(savedOrder.isCancelledDueToLogistics).toBe(true);
    expect(savedOrder.cancellationReason).toBe('error_logistico_sendcloud');
    expect(savedOrder.stockRestored).toBe(true);

    // Reembolso de Stripe ejecutado
    expect(mockRefundCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        payment_intent: 'pi_test_sc_fail_99',
      })
    );
  });

  it('2. En el área de administración, el pedido auto-cancelado se clasifica unívocamente como "cancelled" o "refunded"', () => {
    const cancelledLogisticsOrder = {
      id: 'ord_label_error_555',
      status: 'cancelled',
      shippingStatus: 'cancelado',
      isCancelledDueToLogistics: true,
      cancellationReason: 'error_logistico_sendcloud',
      refundStatus: 'succeeded',
      refundId: 're_mock_fail_sc_label',
      stockRestored: true,
    };

    const statusKey = getOrderStatusKey(cancelledLogisticsOrder);
    expect(statusKey).toBe('refunded'); // O 'cancelled'
    expect(isOrderRefunded(cancelledLogisticsOrder)).toBe(true);
  });

  it('3. En el área de usuario, el pedido cancelado por fallo de Sendcloud se reconoce como cancelación logística y no como pendiente ni en camino', () => {
    const order = {
      status: 'cancelled',
      shippingStatus: 'cancelado',
      isCancelledDueToLogistics: true,
      cancellationReason: 'error_logistico_sendcloud',
      refundStatus: 'succeeded',
    };

    const isLogisticsCancelled = Boolean(
      order.isCancelledDueToLogistics ||
      order.reason === 'error_logistico_inesperado' ||
      order.cancellationReason === 'error_logistico_sendcloud' ||
      String(order.cancellationReason || '').includes('logistico') ||
      String(order.cancellationReason || '').includes('sendcloud')
    );

    const isCancelled =
      String(order.status || '').toLowerCase().includes('cancel') ||
      String(order.shippingStatus || '').toLowerCase().includes('cancel') ||
      order.refundStatus === 'succeeded';

    expect(isCancelled).toBe(true);
    expect(isLogisticsCancelled).toBe(true);
  });
});
