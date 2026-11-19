import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/firebase/admin', () => {
  return {
    adminDB: {
      collection: vi.fn((colName) => {
        if (colName.includes('cartItems')) {
          return {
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
        if (colName === 'promotions') {
          return {
            get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
            doc: vi.fn(() => ({ get: vi.fn().mockResolvedValue({ exists: false }) })),
          };
        }
        if (colName === 'settings') {
          return {
            doc: vi.fn(() => ({
              get: vi.fn().mockResolvedValue({
                exists: true,
                data: () => ({ freeShippingThreshold: 95 }),
              }),
            })),
          };
        }
        return {
          doc: vi.fn(() => ({
            get: vi.fn().mockResolvedValue({
              exists: true,
              data: () => ({ stock: 10, price: 2500, status: 'active' }),
            }),
          })),
          get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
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

import { createSendcloudShipment } from '@/lib/shipping/sendcloud';
import { createShipment } from '@/services/shipping.server';
import { computeZeroTrustCheckout } from '@/lib/stripe/checkoutPricing';

describe('Sendcloud Carrier Defaults - Correos Estándar (Casa) e InPost (Puntos de Recogida)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.SENDCLOUD_PUBLIC_KEY = 'test_pub_key';
    process.env.SENDCLOUD_SECRET_KEY = 'test_sec_key';
  });

  it('1. Para envíos a casa, SIEMPRE selecciona Correos Estándar (correos:standard) ignorando Correos Express u otros', async () => {
    let capturedShipmentPayload: any = null;

    const mockFetch = vi.fn().mockImplementation((url: string, options: any) => {
      if (url.includes('/user/addresses/sender') || url.includes('/sender-addresses')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            sender_addresses: [{ id: 101, postal_code: '28001', country: 'ES', city: 'Madrid' }],
          }),
        });
      }
      if (url.includes('/shipping-options')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 1,
                code: 'correos_express:paq24',
                name: 'Correos Express Paq 24',
                carrier: { code: 'correos_express', name: 'Correos Express' },
                quotes: [{ price: { total: { value: '3.50' } } }],
              },
              {
                id: 2,
                code: 'correos:standard',
                name: 'Correos Estándar Domicilio',
                carrier: { code: 'correos', name: 'Correos' },
                quotes: [{ price: { total: { value: '3.99' } } }],
              },
              {
                id: 3,
                code: 'seur:classic',
                name: 'SEUR Classic',
                carrier: { code: 'seur', name: 'SEUR' },
                quotes: [{ price: { total: { value: '4.20' } } }],
              },
            ],
          }),
        });
      }
      if (url.includes('/shipments')) {
        capturedShipmentPayload = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              id: 'sc_shipment_correos_standard',
              carrier: { name: 'Correos' },
              parcels: [
                {
                  id: 12345,
                  tracking_number: 'PQ4F6P0245678901234567A',
                  tracking_url: 'https://www.correos.es/es/es/herramientas/localizador/envios?numero=PQ4F6P0245678901234567A',
                },
              ],
            },
          }),
        });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    vi.stubGlobal('fetch', mockFetch);

    // Caso A: Se solicita home_delivery genérico
    const resultHome = await createSendcloudShipment({
      orderId: 'ORD-HOME-001',
      customer: { name: 'Laura Martinez', email: 'laura@example.com', phone: '+34600111222' },
      shippingAddress: { address: 'Calle Alcalá 45', postalCode: '28014', city: 'Madrid', country: 'ES' },
      shippingMethod: 'home_delivery',
    });

    expect(capturedShipmentPayload.ship_with.properties.shipping_option_code).toBe('correos:standard');
    expect(resultHome.carrier).toBe('Correos');
    expect(resultHome.trackingUrl).toContain('correos.es');

    // Caso B: Se solicita correos_express:paq24 explícitamente -> la regla de negocio lo redirige a correos:standard
    const resultExpress = await createSendcloudShipment({
      orderId: 'ORD-HOME-002',
      customer: { name: 'Laura Martinez', email: 'laura@example.com', phone: '+34600111222' },
      shippingAddress: { address: 'Calle Alcalá 45', postalCode: '28014', city: 'Madrid', country: 'ES' },
      shippingMethod: 'correos_express:paq24',
    });

    expect(capturedShipmentPayload.ship_with.properties.shipping_option_code).toBe('correos:standard');
    expect(resultExpress.carrier).toBe('Correos');
  });

  it('2. Para puntos de recogida, SIEMPRE selecciona InPost ignorando Correos Express o CityPaq', async () => {
    let capturedShipmentPayload: any = null;

    const mockFetch = vi.fn().mockImplementation((url: string, options: any) => {
      if (url.includes('/user/addresses/sender') || url.includes('/sender-addresses')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            sender_addresses: [{ id: 101, postal_code: '28001', country: 'ES', city: 'Madrid' }],
          }),
        });
      }
      if (url.includes('/shipping-options')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 1,
                code: 'correos_express:citypaq',
                name: 'Correos Express CityPaq Taquilla',
                carrier: { code: 'correos_express', name: 'Correos Express' },
                functionalities: { last_mile: 'locker' },
                quotes: [{ price: { total: { value: '2.90' } } }],
              },
              {
                id: 2,
                code: 'inpost_es:service_point,national_c2c',
                name: 'InPost Punto Pack / Locker',
                carrier: { code: 'inpost', name: 'InPost' },
                functionalities: { last_mile: 'service_point' },
                quotes: [{ price: { total: { value: '3.89' } } }],
              },
            ],
          }),
        });
      }
      if (url.includes('/shipments')) {
        capturedShipmentPayload = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              id: 'sc_shipment_inpost',
              carrier: { name: 'InPost' },
              parcels: [
                {
                  id: 67890,
                  tracking_number: 'INP9988776655',
                  tracking_url: 'https://inpost.es/seguir-envio?tracking=INP9988776655',
                },
              ],
            },
          }),
        });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    vi.stubGlobal('fetch', mockFetch);

    const resultPickup = await createSendcloudShipment({
      orderId: 'ORD-PICKUP-001',
      customer: { name: 'Mario Gomez', email: 'mario@example.com', phone: '+34622334455' },
      pickupPoint: {
        pointId: 9944,
        code: 'POP12345',
        pointName: 'Locker InPost Gasolinera Repsol',
        pointAddress: 'Av. Diagonal 200',
        pointPostalCode: '08018',
        pointCity: 'Barcelona',
      },
      shippingAddress: { postalCode: '08018', city: 'Barcelona', country: 'ES' },
      shippingMethod: 'inpost_pudo',
    });

    expect(capturedShipmentPayload.ship_with.properties.shipping_option_code).toBe('inpost_es:service_point,national_c2c');
    expect(resultPickup.carrier).toBe('InPost');
    expect(resultPickup.trackingUrl).toContain('inpost.es');
  });

  it('3. createShipment (servidor) asigna los métodos por defecto oficiales cuando no se especifican', async () => {
    let capturedShipmentPayload: any = null;

    const mockFetch = vi.fn().mockImplementation((url: string, options: any) => {
      if (url.includes('/user/addresses/sender') || url.includes('/sender-addresses')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            sender_addresses: [{ id: 101, postal_code: '28001', country: 'ES', city: 'Madrid' }],
          }),
        });
      }
      if (url.includes('/shipping-options')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 1,
                code: 'correos:standard',
                name: 'Correos Estándar',
                carrier: { code: 'correos', name: 'Correos' },
                quotes: [{ price: { total: { value: '3.99' } } }],
              },
            ],
          }),
        });
      }
      if (url.includes('/shipments')) {
        capturedShipmentPayload = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              id: 'sc_shipment_default',
              carrier: { name: 'Correos' },
              parcels: [{ id: 111, tracking_number: 'CORREOS123', tracking_url: 'https://correos.es' }],
            },
          }),
        });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    vi.stubGlobal('fetch', mockFetch);

    // Sin especificar shippingMethod para entrega a domicilio
    await createShipment({
      orderId: 'ORD-DEF-001',
      customer: { name: 'Elena Rios', email: 'elena@example.com', phone: '+34655443322' },
      shippingAddress: { address: 'Paseo de Gracia 10', postalCode: '08007', city: 'Barcelona', country: 'ES' },
    });

    expect(capturedShipmentPayload.ship_with.properties.shipping_option_code).toBe('correos:standard');
  });

  it('4. computeZeroTrustCheckout resuelve siempre correos:standard para envíos a casa independientemente del total', async () => {
    // Pedido pequeño (< 100€, no cumple umbral de envío gratis)
    const resultPaid = await computeZeroTrustCheckout({
      uid: 'user_test_1',
      selectedItemIds: [],
      shippingMethod: 'home_delivery',
      customerEmail: 'test@example.com',
    });

    expect(resultPaid.resolvedShippingMethod).toBe('correos:standard');

    // Pedido a taquilla
    const resultPickup = await computeZeroTrustCheckout({
      uid: 'user_test_2',
      selectedItemIds: [],
      shippingMethod: 'inpost_pudo',
      customerEmail: 'test@example.com',
    });

    expect(resultPickup.resolvedShippingMethod).toBe('inpost_es:service_point,national_c2c');
  });

  it('5. Respeta la empresa de envío personalizada configurada en el panel de Administración (Sendcloud Plan Básico)', async () => {
    let capturedShipmentPayload: any = null;

    const mockFetch = vi.fn().mockImplementation((url: string, options: any) => {
      if (url.includes('/user/addresses/sender') || url.includes('/sender-addresses')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            sender_addresses: [{ id: 101, postal_code: '28001', country: 'ES', city: 'Madrid' }],
          }),
        });
      }
      if (url.includes('/shipping-options')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 1,
                code: 'correos_express:paq24',
                name: 'Correos Express Paq24',
                carrier: { code: 'correos_express', name: 'Correos Express' },
                functionalities: { last_mile: 'home_delivery' },
                quotes: [{ price: { total: { value: '3.50' } } }],
              },
              {
                id: 2,
                code: 'correos:standard',
                name: 'Correos Estándar Domicilio',
                carrier: { code: 'correos', name: 'Correos' },
                functionalities: { last_mile: 'home_delivery' },
                quotes: [{ price: { total: { value: '3.99' } } }],
              },
              {
                id: 3,
                code: 'correos:standard/service_point',
                name: 'Correos Estandar Pudo Delivery',
                carrier: { code: 'correos', name: 'Correos' },
                functionalities: { last_mile: 'service_point' },
                quotes: [{ price: { total: { value: '3.40' } } }],
              },
            ],
          }),
        });
      }
      if (url.includes('/shipments')) {
        capturedShipmentPayload = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              id: 'sc_shipment_custom_cfg',
              carrier: { name: 'Correos Express' },
              parcels: [
                {
                  id: 55555,
                  tracking_number: '3230001122334455',
                  tracking_url: 'https://s.correosexpress.com/c?n=3230001122334455',
                },
              ],
            },
          }),
        });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    vi.stubGlobal('fetch', mockFetch);

    // El admin selecciona Correos Express Paq24 para domicilio y Correos Oficina/Citypaq para punto de recogida
    const customStoreConfig = {
      defaultHomeShippingMethod: 'correos_express:paq24',
      defaultPickupShippingMethod: 'correos:standard/service_point',
    };

    await createSendcloudShipment({
      orderId: 'ORD-CUSTOM-HOME',
      customer: { name: 'Juana Arriaga', email: 'juana@example.com', phone: '+34663350321' },
      shippingAddress: { address: 'Plaza de la Fuente 3', postalCode: '28890', city: 'Loeches', country: 'ES' },
      shippingMethod: 'home_delivery',
      storeConfig: customStoreConfig,
    });

    expect(capturedShipmentPayload.ship_with.properties.shipping_option_code).toBe('correos_express:paq24');

    await createSendcloudShipment({
      orderId: 'ORD-CUSTOM-PICKUP',
      customer: { name: 'Juana Arriaga', email: 'juana@example.com', phone: '+34663350321' },
      pickupPoint: {
        pointId: 8811,
        code: 'OF28890',
        pointName: 'Oficina Correos Loeches',
        pointAddress: 'Calle Mayor 1',
        pointPostalCode: '28890',
        pointCity: 'Loeches',
      },
      shippingAddress: { postalCode: '28890', city: 'Loeches', country: 'ES' },
      shippingMethod: 'inpost_pudo',
      storeConfig: customStoreConfig,
    });

    expect(capturedShipmentPayload.ship_with.properties.shipping_option_code).toBe('correos:standard/service_point');
  });
});
