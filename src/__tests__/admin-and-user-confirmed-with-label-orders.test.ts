import { describe, it, expect } from 'vitest';
import { isOrderStripeConfirmed, hasAssociatedShippingLabel, isOrderConfirmedWithLabel } from '@/services/orders';

describe('Filtrado estricto: Pedidos Confirmados y con Etiqueta Asociada', () => {
  it('identifica y valida el pedido pagado con etiqueta asociada (ej. pedido camiseta amarilla #7hiaIodGZj6EZVR9qQww)', () => {
    const validPaidOrder = {
      id: '7hiaIodGZj6EZVR9qQww',
      status: 'paid',
      shippingStatus: 'preparando',
      payment: {
        status: 'paid',
        capturedCents: 1490,
      },
      stripePaymentIntentId: 'pi_3QO1234567890',
      sendcloud_parcel_id: 987654,
      parcelId: '987654',
      shippingLabelUrl: 'https://panel.sendcloud.sc/api/v2/labels/label_printer/987654',
      createdAt: '2026-11-02T10:33:41.436Z',
      total: 1490,
    };

    expect(isOrderStripeConfirmed(validPaidOrder)).toBe(true);
    expect(hasAssociatedShippingLabel(validPaidOrder)).toBe(true);
    expect(isOrderConfirmedWithLabel(validPaidOrder)).toBe(true);
  });

  it('excluye tajantemente borradores no pagados y sin cobro en Stripe (ej. #78pWt9, #4GoPO, #1p8km)', () => {
    const unpaidDraft1 = {
      id: '78pWt9nfU2tRGJNSN',
      status: 'pending_payment',
      payment: { status: 'unpaid' },
      syncBadge: 'LOCAL_WITHOUT_STRIPE',
      stripePaymentIntentId: 'pi_draft_1',
      total: 1490,
    };

    const unpaidDraft2 = {
      id: '4GoPOuU81u1UB53nf',
      status: 'pending',
      payment: { status: 'unpaid' },
      syncBadge: 'LOCAL_WITHOUT_STRIPE',
      stripePaymentIntentId: 'pi_draft_2',
      total: 1889,
    };

    const unpaidDraft3 = {
      id: '1p8kmXkxX3HiJ1dw19',
      status: 'pending_payment',
      payment: { status: 'unpaid' },
      syncBadge: 'LOCAL_WITHOUT_STRIPE',
      total: 2889,
    };

    expect(isOrderStripeConfirmed(unpaidDraft1)).toBe(false);
    expect(hasAssociatedShippingLabel(unpaidDraft1)).toBe(false);
    expect(isOrderConfirmedWithLabel(unpaidDraft1)).toBe(false);

    expect(isOrderStripeConfirmed(unpaidDraft2)).toBe(false);
    expect(hasAssociatedShippingLabel(unpaidDraft2)).toBe(false);
    expect(isOrderConfirmedWithLabel(unpaidDraft2)).toBe(false);

    expect(isOrderStripeConfirmed(unpaidDraft3)).toBe(false);
    expect(hasAssociatedShippingLabel(unpaidDraft3)).toBe(false);
    expect(isOrderConfirmedWithLabel(unpaidDraft3)).toBe(false);
  });

  it('excluye pedidos que no cuenten con etiqueta asociada de Sendcloud', () => {
    const paidWithoutLabel = {
      id: 'ord_paid_without_label',
      status: 'paid',
      payment: { status: 'paid' },
      stripePaymentIntentId: 'pi_paid_no_label',
      total: 5000,
    };

    expect(isOrderStripeConfirmed(paidWithoutLabel)).toBe(true);
    expect(hasAssociatedShippingLabel(paidWithoutLabel)).toBe(false);
    expect(isOrderConfirmedWithLabel(paidWithoutLabel)).toBe(false);
  });

  it('filtra una lista mixta dejando únicamente el pedido confirmado con etiqueta', () => {
    const list = [
      {
        id: '7hiaIodGZj6EZVR9qQww',
        status: 'paid',
        payment: { status: 'paid' },
        sendcloud_parcel_id: 987654,
        total: 1490,
      },
      {
        id: '78pWt9nfU2tRGJNSN',
        status: 'pending_payment',
        payment: { status: 'unpaid' },
        syncBadge: 'LOCAL_WITHOUT_STRIPE',
        total: 1490,
      },
      {
        id: '4GoPOuU81u1UB53nf',
        status: 'pending',
        syncBadge: 'LOCAL_WITHOUT_STRIPE',
        total: 1889,
      },
      {
        id: '1p8kmXkxX3HiJ1dw19',
        status: 'pending_payment',
        syncBadge: 'LOCAL_WITHOUT_STRIPE',
        total: 2889,
      },
    ];

    const filtered = list.filter(isOrderConfirmedWithLabel);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('7hiaIodGZj6EZVR9qQww');
  });
});
