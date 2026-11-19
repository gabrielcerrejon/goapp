import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockDeleteDoc = vi.fn().mockResolvedValue(true);
const mockSetDoc = vi.fn().mockResolvedValue(true);
const mockCancelPaymentIntent = vi.fn().mockResolvedValue({ status: 'canceled' });
const mockRetrievePaymentIntent = vi.fn().mockResolvedValue({ status: 'requires_payment_method' });

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: vi.fn(() => ({
      doc: vi.fn((id) => ({
        id,
        delete: mockDeleteDoc,
        set: mockSetDoc,
        get: vi.fn().mockResolvedValue({ exists: true, data: () => ({ id }) }),
      })),
      where: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => ({
            get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
          })),
        })),
      })),
    })),
  },
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripe: vi.fn(() => ({
    paymentIntents: {
      retrieve: mockRetrievePaymentIntent,
      cancel: mockCancelPaymentIntent,
    },
  })),
}));

import { consolidateDuplicateOrders } from '@/lib/orders/deduplication';

describe('Order Deduplication & Single-Charge Guarantee', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('devuelve array vacío si se le pasa vacío o no válido', async () => {
    expect(await consolidateDuplicateOrders([])).toEqual([]);
    expect(await consolidateDuplicateOrders(null)).toEqual([]);
  });

  it('mantiene órdenes separadas si son de distintos usuarios o distintos importes', async () => {
    const orders = [
      {
        id: 'ord_1',
        uid: 'user_A',
        total: 3500,
        status: 'paid',
        customerEmail: 'a@test.com',
        createdAt: 1000000,
      },
      {
        id: 'ord_2',
        uid: 'user_B',
        total: 3500,
        status: 'paid',
        customerEmail: 'b@test.com',
        createdAt: 1000000,
      },
      {
        id: 'ord_3',
        uid: 'user_A',
        total: 5000,
        status: 'paid',
        customerEmail: 'a@test.com',
        createdAt: 1000000,
      },
    ];

    const result = await consolidateDuplicateOrders(orders);
    expect(result).toHaveLength(3);
    expect(mockDeleteDoc).not.toHaveBeenCalled();
    expect(mockCancelPaymentIntent).not.toHaveBeenCalled();
  });

  it('fusiona 2 pedidos idénticos: conserva el pagado con etiqueta Sendcloud, cancela en Stripe y purga el borrador', async () => {
    const orders = [
      {
        id: 'duplicate_draft',
        uid: 'user_dup',
        total: 3553,
        status: 'pending_payment',
        customerEmail: 'vaxurmadrid@gmail.com',
        stripePaymentIntentId: 'pi_orphan_123',
        createdAt: 1792353000000,
      },
      {
        id: 'real_paid_order',
        uid: 'user_dup',
        total: 3553,
        status: 'paid',
        parcelId: '729040708',
        sendcloud_parcel_id: '729040708',
        shippingLabelUrl: '/api/sendcloud/label/729040708',
        customerEmail: 'vaxurmadrid@gmail.com',
        stripePaymentIntentId: 'pi_succeeded_456',
        createdAt: 1792353013000, // 13ms después
      },
    ];

    const result = await consolidateDuplicateOrders(orders);

    // Debe quedar exactamente 1 pedido
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('real_paid_order');
    expect(result[0].status).toBe('paid');
    expect(result[0].parcelId).toBe('729040708');
    expect(result[0].total).toBe(3553);

    // Debe haber purgado el borrador de Firestore
    expect(mockDeleteDoc).toHaveBeenCalled();

    // Debe haber cancelado el PaymentIntent huérfano en Stripe para evitar dobles cobros
    expect(mockCancelPaymentIntent).toHaveBeenCalledWith('pi_orphan_123');
  });

  it('fusiona pedidos que comparten el mismo stripePaymentIntentId o stripeCheckoutSessionId', async () => {
    const orders = [
      {
        id: 'ord_session_1',
        uid: 'user_sess',
        total: 2000,
        status: 'pending_payment',
        stripeCheckoutSessionId: 'cs_test_123',
        createdAt: 1000,
      },
      {
        id: 'ord_session_2',
        uid: 'user_sess',
        total: 2000,
        status: 'paid',
        stripeCheckoutSessionId: 'cs_test_123',
        createdAt: 1050,
      },
    ];

    const result = await consolidateDuplicateOrders(orders);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('ord_session_2');
    expect(result[0].status).toBe('paid');
    expect(mockDeleteDoc).toHaveBeenCalled();
  });
});
