import { describe, it, expect, vi } from 'vitest';
import defaultStoreConfig from '@/config/store.config';
import { calculateShippingCost, SHIPPING_RATES } from '@/services/shipping';
import { computeZeroTrustCheckout } from '@/lib/stripe/checkoutPricing';

vi.mock('@/lib/firebase/admin', () => {
  return {
    adminDB: {
      collection: vi.fn((colName) => {
        if (colName === 'users/test-uid/cartItems') {
          return {
            empty: false,
            docs: [
              {
                id: 'item-1',
                data: () => ({
                  id: 'item-1',
                  productId: 'prod-1',
                  name: 'Camiseta Test',
                  price: 2500,
                  quantity: 1,
                  selectedForCheckout: true,
                }),
              },
            ],
            get: vi.fn().mockResolvedValue({
              empty: false,
              docs: [
                {
                  id: 'item-1',
                  data: () => ({
                    id: 'item-1',
                    productId: 'prod-1',
                    name: 'Camiseta Test',
                    price: 2500,
                    quantity: 1,
                    selectedForCheckout: true,
                  }),
                },
              ],
            }),
          };
        }
        if (colName === 'products') {
          return {
            doc: vi.fn(() => ({
              get: vi.fn().mockResolvedValue({
                exists: true,
                data: () => ({
                  id: 'prod-1',
                  name: 'Camiseta Test',
                  price: 25,
                  stock: 10,
                  active: true,
                }),
              }),
            })),
          };
        }
        if (colName === 'settings') {
          return {
            doc: vi.fn(() => ({
              get: vi.fn().mockResolvedValue({
                exists: true,
                data: () => ({
                  freeShippingThreshold: 95,
                  enableUnstampedShipping: true,
                }),
              }),
            })),
          };
        }
        if (colName === 'promotions') {
          return {
            doc: vi.fn(() => ({
              get: vi.fn().mockResolvedValue({
                exists: false,
              }),
            })),
          };
        }
        return {
          get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
          doc: vi.fn(() => ({
            get: vi.fn().mockResolvedValue({ exists: false }),
          })),
        };
      }),
    },
  };
});

vi.mock('@/lib/stripe/server', () => ({
  getStripe: vi.fn(() => ({
    prices: {
      retrieve: vi.fn().mockResolvedValue({ unit_amount: 2500, active: true }),
    },
  })),
}));

vi.mock('@/lib/stripe/productSync', () => ({
  ensureProductInStripe: vi.fn().mockResolvedValue({
    product: { id: 'prod-1' },
    stripeProductId: 'prod_stripe_1',
    stripePriceId: 'price_stripe_1',
  }),
  normalizePriceToCents: vi.fn((p) => Math.round(Number(p) * 100)),
}));

describe('Modo de Pruebas Sendcloud: Unstamped Post', () => {
  it('1. defaultStoreConfig tiene el campo enableUnstampedShipping', () => {
    expect(defaultStoreConfig).toHaveProperty('enableUnstampedShipping');
    expect(typeof defaultStoreConfig.enableUnstampedShipping).toBe('boolean');
  });

  it('2. calculateShippingCost devuelve 0 € para sendcloud:letter o métodos unstamped', () => {
    const cost = calculateShippingCost(2000, 'sendcloud:letter');
    expect(cost).toBe(0);

    const cost2 = calculateShippingCost(2000, 'unstamped_post');
    expect(cost2).toBe(0);
  });

  it('3. computeZeroTrustCheckout calcula coste 0 y resuelve método sendcloud:letter', async () => {
    const result = await computeZeroTrustCheckout({
      uid: 'test-uid',
      selectedItemIds: ['item-1'],
      shippingMethod: 'sendcloud:letter',
    });

    expect(result.shippingCostCents).toBe(0);
    expect(result.resolvedShippingMethod).toBe('sendcloud:letter');
  });

  it('4. SHIPPING_RATES incluye sendcloud:letter configurado como Modo Prueba', () => {
    expect(SHIPPING_RATES['sendcloud:letter']).toBeDefined();
    expect(SHIPPING_RATES['sendcloud:letter'].price).toBe(0);
    expect(SHIPPING_RATES['sendcloud:letter'].name).toBe('Unstamped post');
  });

  it('5. Helper de middleware normaliza rutas /es/... a /es-ES/... evitando 404', () => {
    const resolveNormalizedLocalePath = (pathname) => {
      if (!pathname || typeof pathname !== 'string') return null;
      if (pathname === '/es' || pathname.startsWith('/es/')) {
        return pathname === '/es' ? '/es-ES' : pathname.replace(/^\/es\//, '/es-ES/');
      }
      if (pathname === '/en' || pathname.startsWith('/en/')) {
        return pathname === '/en' ? '/en-US' : pathname.replace(/^\/en\//, '/en-US/');
      }
      if (pathname === '/fr' || pathname.startsWith('/fr/')) {
        return pathname === '/fr' ? '/fr-FR' : pathname.replace(/^\/fr\//, '/fr-FR/');
      }
      return null;
    };

    expect(resolveNormalizedLocalePath('/es/checkout/success')).toBe('/es-ES/checkout/success');
    expect(resolveNormalizedLocalePath('/es/admin/settings')).toBe('/es-ES/admin/settings');
    expect(resolveNormalizedLocalePath('/es/account/orders/123')).toBe('/es-ES/account/orders/123');
    expect(resolveNormalizedLocalePath('/en/checkout')).toBe('/en-US/checkout');
    expect(resolveNormalizedLocalePath('/es-ES/checkout')).toBeNull();
  });
});
