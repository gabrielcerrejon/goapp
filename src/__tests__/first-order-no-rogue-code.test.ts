import { describe, it, expect, vi, beforeEach } from 'vitest';

let mockFirestoreData: { exists: boolean; data?: any } = { exists: false };
let mockPromotionsList: any[] = [];

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: vi.fn((colName: string) => {
      if (colName === 'promotions') {
        return {
          doc: vi.fn(() => ({
            get: vi.fn().mockImplementation(() =>
              Promise.resolve({
                exists: mockFirestoreData.exists,
                data: () => mockFirestoreData.data || {},
              })
            ),
          })),
          get: vi.fn().mockImplementation(() =>
            Promise.resolve({
              empty: mockPromotionsList.length === 0,
              docs: mockPromotionsList.map((p, idx) => ({
                id: p.id || `promo_${idx}`,
                data: () => p,
              })),
            })
          ),
        };
      }
      return {
        get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
        doc: vi.fn(() => ({ get: vi.fn().mockResolvedValue({ exists: false }) })),
      };
    }),
  },
}));

import { DEFAULT_FIRST_ORDER_DISCOUNT } from '@/services/promotions';
import { GET } from '@/app/api/promotions/first-order/route';

describe('Protección contra sugerencias de cupones no conectados a Stripe en el primer pedido', () => {
  beforeEach(() => {
    mockFirestoreData = { exists: false };
    mockPromotionsList = [];
  });

  it('1. DEFAULT_FIRST_ORDER_DISCOUNT no contiene códigos hardcodeados por defecto y está deshabilitado', () => {
    expect(DEFAULT_FIRST_ORDER_DISCOUNT.enabled).toBe(false);
    expect(DEFAULT_FIRST_ORDER_DISCOUNT.code).toBe('');
    expect(DEFAULT_FIRST_ORDER_DISCOUNT.connectedToStripe).toBe(false);
    expect(DEFAULT_FIRST_ORDER_DISCOUNT.stripePromotionCodeId).toBeNull();
    expect(DEFAULT_FIRST_ORDER_DISCOUNT.stripeCouponId).toBeNull();
  });

  it('2. /api/promotions/first-order bloquea y retorna enabled: false si la promoción no está conectada a Stripe', async () => {
    // El documento existe con enabled: true pero sin IDs de Stripe
    mockFirestoreData = {
      exists: true,
      data: {
        enabled: true,
        code: 'FAKE10',
        percentage: 10,
        // Sin stripePromotionCodeId ni stripeCouponId
      },
    };

    const response = await GET();
    const data = await response.json();

    expect(data.enabled).toBe(false);
    expect(data.code).toBe('');
    expect(data.connectedToStripe).toBe(false);
  });

  it('3. /api/promotions/first-order retorna enabled: true SOLO si está activa Y conectada a Stripe', async () => {
    mockFirestoreData = {
      exists: true,
      data: {
        enabled: true,
        active: true,
        code: 'BIENVENIDA15',
        percentage: 15,
        stripePromotionCodeId: 'promo_real_stripe_123',
        stripeCouponId: 'coupon_real_stripe_123',
      },
    };

    const response = await GET();
    const data = await response.json();

    expect(data.enabled).toBe(true);
    expect(data.code).toBe('BIENVENIDA15');
    expect(data.percentage).toBe(15);
    expect(data.connectedToStripe).toBe(true);
    expect(data.stripePromotionCodeId).toBe('promo_real_stripe_123');
  });

  it('4. Si no hay promoción de primer pedido en Firestore, retorna disabledConfig sin sugerir nada', async () => {
    mockFirestoreData = { exists: false };

    const response = await GET();
    const data = await response.json();

    expect(data.enabled).toBe(false);
    expect(data.code).toBe('');
    expect(data.connectedToStripe).toBe(false);
  });
});
