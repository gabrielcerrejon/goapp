import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  syncProductToSendcloud,
  verifyProductInSendcloud,
  validateOrderItemsInSendcloud,
  autoCancelOrderDueToSendcloudMismatch,
  normalizeSendcloudSku,
  normalizeHsCode,
} from '@/lib/shipping/sendcloudProductSync';
import { createSendcloudShipment } from '@/lib/shipping/sendcloud';

const mockSendEmail = vi.fn();
const mockRefundCreate = vi.fn();

vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: (...args: any[]) => mockSendEmail(...args),
    };
  },
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    refunds: {
      create: (...args: any[]) => mockRefundCreate(...args),
    },
    paymentIntents: {
      retrieve: vi.fn().mockResolvedValue({ id: 'pi_test_123', status: 'succeeded' }),
    },
    charges: {
      retrieve: vi.fn().mockResolvedValue({ id: 'ch_test_123', status: 'succeeded' }),
    },
    checkout: {
      sessions: {
        retrieve: vi.fn().mockResolvedValue({ id: 'cs_test_123', payment_intent: 'pi_test_123' }),
      },
    },
  }),
}));

const mockOrderUpdates: Record<string, any> = {};
const mockFirestoreData: Record<string, any> = {};

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: (colName: string) => ({
      doc: (docId: string) => ({
        id: docId,
        set: vi.fn().mockImplementation(async (data: any, options: any) => {
          mockFirestoreData[`${colName}/${docId}`] = {
            ...(mockFirestoreData[`${colName}/${docId}`] || {}),
            ...data,
          };
          return true;
        }),
        get: vi.fn().mockImplementation(async () => {
          const key = `${colName}/${docId}`;
          const existing = mockFirestoreData[key];
          return {
            id: docId,
            exists: Boolean(existing),
            data: () => existing || null,
          };
        }),
        update: vi.fn().mockImplementation(async (data: any) => {
          mockOrderUpdates[docId] = { ...(mockOrderUpdates[docId] || {}), ...data };
          const key = `${colName}/${docId}`;
          mockFirestoreData[key] = { ...(mockFirestoreData[key] || {}), ...data };
          return true;
        }),
      }),
      where: (field: string, op: string, val: any) => ({
        limit: () => ({
          get: vi.fn().mockImplementation(async () => {
            const matches = Object.entries(mockFirestoreData)
              .filter(([k, v]) => k.startsWith(`${colName}/`) && v && v[field] === val)
              .map(([k, v]) => ({ id: k.split('/')[1], data: () => v }));
            return {
              empty: matches.length === 0,
              docs: matches,
            };
          }),
        }),
      }),
      get: vi.fn().mockImplementation(async () => {
        const matches = Object.entries(mockFirestoreData)
          .filter(([k]) => k.startsWith(`${colName}/`))
          .map(([k, v]) => ({ id: k.split('/')[1], data: () => v }));
        return {
          empty: matches.length === 0,
          docs: matches,
        };
      }),
    }),
    batch: () => ({
      update: vi.fn().mockImplementation((ref: any, data: any) => {
        const id = ref?.id;
        if (id) {
          mockOrderUpdates[id] = { ...(mockOrderUpdates[id] || {}), ...data };
          mockFirestoreData[`products/${id}`] = { ...(mockFirestoreData[`products/${id}`] || {}), ...data };
        }
      }),
      commit: vi.fn().mockResolvedValue(true),
    }),
    runTransaction: vi.fn().mockImplementation(async (callback) => {
      const tx = {
        get: vi.fn().mockImplementation(async (ref) => {
          const id = ref?.id;
          const existing = mockFirestoreData[`orders/${id}`] || mockFirestoreData[`products/${id}`];
          return {
            id,
            exists: Boolean(existing),
            data: () => existing || null,
          };
        }),
        set: vi.fn().mockImplementation((ref, data) => {
          const id = ref?.id;
          if (id) {
            mockFirestoreData[`orders/${id}`] = { ...(mockFirestoreData[`orders/${id}`] || {}), ...data };
          }
        }),
        update: vi.fn().mockImplementation((ref, data) => {
          const id = ref?.id;
          if (id) {
            mockOrderUpdates[id] = { ...(mockOrderUpdates[id] || {}), ...data };
            mockFirestoreData[`orders/${id}`] = { ...(mockFirestoreData[`orders/${id}`] || {}), ...data };
          }
        }),
      };
      return await callback(tx);
    }),
  },
}));

describe('Sincronización Automática de Productos con Sendcloud y Blindaje Pre-Envío', () => {
  const secretKey = 'test_sendcloud_secret_key_12345';
  const publicKey = 'test_sendcloud_public_key_abcde';

  beforeEach(() => {
    vi.restoreAllMocks();
    mockSendEmail.mockResolvedValue({ data: { id: 'email_cancellation_123' }, error: null });
    mockRefundCreate.mockResolvedValue({ id: 're_mock_stripe_refund_999', status: 'succeeded' });

    process.env.SENDCLOUD_PUBLIC_KEY = publicKey;
    process.env.SENDCLOUD_SECRET_KEY = secretKey;
    process.env.SENDCLOUD_WEBHOOK_SECRET = secretKey;
    process.env.RESEND_API_KEY = 're_test_key_123456';
    process.env.STRIPE_SECRET_KEY = 'sk_test_12345';

    // Limpiar mocks
    for (const k of Object.keys(mockOrderUpdates)) delete mockOrderUpdates[k];
    for (const k of Object.keys(mockFirestoreData)) delete mockFirestoreData[k];
  });

  describe('1. Normalización y Sincronización de Productos con Sendcloud', () => {
    it('normaliza SKUs y códigos arancelarios HS Code por defecto para confección textil', () => {
      const sku = normalizeSendcloudSku('Camiseta Blanca / Especial!', 'prod-123');
      expect(sku).toBe('CAMISETA-BLANCA---ESPECIAL-');

      expect(normalizeHsCode('', 'Ropa de Hombre')).toBe('620520');
      expect(normalizeHsCode('', 'Calzado deportivo')).toBe('640399');
      expect(normalizeHsCode('61091000', 'General')).toBe('61091000');
    });

    it('syncProductToSendcloud genera atributos oficiales y los persiste en Firestore', async () => {
      const product = {
        id: 'prod-001',
        name: 'Camisa Oxford Blanca',
        sku: 'OXF-WHT-001',
        price: 4900,
        weight: 0.35,
        category: 'Camisas',
      };

      const result = await syncProductToSendcloud(product);

      expect(result.sendcloudSynced).toBe(true);
      expect(result.sendcloudSku).toBe('OXF-WHT-001');
      expect(result.sendcloudProductId).toBe('sc_prod_prod-001');
      expect(result.weightGrams).toBe(350);
      expect(result.hsCode).toBe('620520');
      expect(result.originCountry).toBe('ES');

      // Comprobar que se guardó en sendcloud_products
      const saved = mockFirestoreData['sendcloud_products/prod-001'];
      expect(saved).toBeDefined();
      expect(saved.sendcloudSku).toBe('OXF-WHT-001');
    });
  });

  describe('2. Verificación de Productos y Validación Pre-Envío', () => {
    it('verifyProductInSendcloud reconoce productos sincronizados y rechaza los no registrados', async () => {
      // 1. Producto sincronizado
      mockFirestoreData['sendcloud_products/prod-synced'] = {
        id: 'prod-synced',
        sendcloudSku: 'SYNC-001',
        sendcloudSynced: true,
      };

      const validCheck = await verifyProductInSendcloud('prod-synced');
      expect(validCheck.exists).toBe(true);

      // 2. Producto no existente en Sendcloud
      const invalidCheck = await verifyProductInSendcloud('prod-desconocido');
      expect(invalidCheck.exists).toBe(false);
    });

    it('validateOrderItemsInSendcloud valida cuando todos los artículos están sincronizados', async () => {
      mockFirestoreData['sendcloud_products/item-1'] = {
        id: 'item-1',
        sendcloudSku: 'SKU-1',
        sendcloudSynced: true,
      };
      mockFirestoreData['sendcloud_products/item-2'] = {
        id: 'item-2',
        sendcloudSku: 'SKU-2',
        sendcloudSynced: true,
      };

      const items = [
        { id: 'item-1', name: 'Pantalón Lino', quantity: 1, price: 6500 },
        { id: 'item-2', name: 'Camiseta Algodón', quantity: 2, price: 2900 },
      ];

      const validation = await validateOrderItemsInSendcloud(items);
      expect(validation.valid).toBe(true);
      expect(validation.missingItem).toBeNull();
    });

    it('validateOrderItemsInSendcloud detecta y reporta si algún artículo no está en Sendcloud', async () => {
      mockFirestoreData['sendcloud_products/item-1'] = {
        id: 'item-1',
        sendcloudSku: 'SKU-1',
        sendcloudSynced: true,
      };
      // item-fake no existe en Sendcloud

      const items = [
        { id: 'item-1', name: 'Pantalón Lino', quantity: 1, price: 6500 },
        { id: 'item-fake', name: 'Artículo Prototipo No Sincronizado', quantity: 1, price: 1000 },
      ];

      const validation = await validateOrderItemsInSendcloud(items);
      expect(validation.valid).toBe(false);
      expect(validation.missingItem?.id).toBe('item-fake');
      expect(validation.reason).toContain('no está asociado ni sincronizado');
    });
  });

  describe('3. Auto-Cancelación y Reembolso si un Producto no está en Sendcloud', () => {
    it('autoCancelOrderDueToSendcloudMismatch cancela el pedido, reembolsa en Stripe y notifica por Resend', async () => {
      const orderId = 'ord_mismatch_999';
      mockFirestoreData[`orders/${orderId}`] = {
        id: orderId,
        uid: 'usr_buyer_123',
        status: 'processing',
        shippingStatus: 'preparando',
        total: 7500,
        currency: 'EUR',
        stripePaymentIntentId: 'pi_test_123',
        customerEmail: 'cliente@example.com',
        customer: { name: 'Juan Pérez' },
        items: [{ id: 'fake_prod_unknown', name: 'Prenda No Sincronizada', quantity: 1, price: 7500 }],
      };

      const cancelRes = await autoCancelOrderDueToSendcloudMismatch({
        orderId,
        missingItem: { id: 'fake_prod_unknown', name: 'Prenda No Sincronizada' },
        reason: 'Producto no registrado en Sendcloud',
      });

      expect(cancelRes.cancelled).toBe(true);

      // Comprobar actualización en Firestore del pedido
      const updatedOrder = mockFirestoreData[`orders/${orderId}`];
      expect(updatedOrder.status).toBe('cancelled');
      expect(updatedOrder.shippingStatus).toBe('cancelado');
      expect(updatedOrder.cancellationReason).toBe('producto_no_registrado_en_sendcloud');

      // Historial de eventos debe contener la entrada descriptiva
      const lastEvent = updatedOrder.trackingEvents?.[updatedOrder.trackingEvents.length - 1];
      expect(lastEvent.code).toBe('sendcloud_product_mismatch');

      // Se ejecuta el reembolso de Stripe
      expect(mockRefundCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_intent: 'pi_test_123',
          reason: 'requested_by_customer',
        })
      );

      // Se envía el correo al cliente vía Resend
      expect(mockSendEmail).toHaveBeenCalled();
    });

    it('createSendcloudShipment auto-cancela el pedido y reembolsa en Stripe si Sendcloud no puede procesar la etiqueta', async () => {
      const orderId = 'ord_shipment_fail_888';
      mockFirestoreData[`orders/${orderId}`] = {
        id: orderId,
        status: 'processing',
        shippingStatus: 'preparando',
        total: 5000,
        stripePaymentIntentId: 'pi_test_123',
        customerEmail: 'test@example.com',
      };

      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        const u = String(url);
        if (u.includes('/user/addresses/sender') || u.includes('/sender-addresses')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              sender_addresses: [{ id: 101, postal_code: '28001', country: 'ES', city: 'Madrid' }],
            }),
          };
        }
        if (u.includes('/shipping-options')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [{ id: 1, code: 'correos_express:paq24', quotes: [{ price: { total: { value: '4.50' } } }] }],
            }),
          };
        }
        if (u.includes('/shipments')) {
          return {
            ok: false,
            status: 400,
            text: async () => JSON.stringify({ error: { message: 'Carrier rejected shipment details' } }),
          };
        }
        return { ok: false, status: 404, text: async () => 'Not found' };
      }) as any;

      try {
        await expect(
          createSendcloudShipment({
            orderId,
            customer: {
              name: 'Carlos Ruiz',
              email: 'carlos@example.com',
              phone: '+34600112233',
            },
            shippingAddress: {
              street: 'Calle Mayor 10',
              city: 'Madrid',
              postalCode: '28013',
              country: 'ES',
            },
            items: [{ id: 'item_sample', name: 'Sudadera Core', quantity: 1, price: 5000 }],
            orderData: mockFirestoreData[`orders/${orderId}`],
          })
        ).rejects.toThrow(/Sendcloud API Error/);

        // Verificar que el pedido fue cancelado automáticamente y marcado logísticamente
        const orderAfterFail = mockFirestoreData[`orders/${orderId}`];
        expect(orderAfterFail.status).toBe('cancelled');
        expect(orderAfterFail.shippingStatus).toBe('cancelado');
        expect(orderAfterFail.isCancelledDueToLogistics).toBe(true);

        // Se ordenó el reembolso en Stripe
        expect(mockRefundCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            payment_intent: 'pi_test_123',
          })
        );
      } finally {
        global.fetch = originalFetch;
      }
    });

    it('createSendcloudShipment incluye parcel_items cuando los productos son válidos', async () => {
      // 1. Sincronizar producto válido
      mockFirestoreData['sendcloud_products/valid_prod_1'] = {
        id: 'valid_prod_1',
        sendcloudSku: 'VAL-001',
        sendcloudSynced: true,
      };

      // Mock de fetch para simular respuesta exitosa de Sendcloud API
      const originalFetch = global.fetch;
      let capturedPayload: any = null;

      global.fetch = vi.fn().mockImplementation(async (url: string, options: any) => {
        const u = String(url);
        if (u.includes('/user/addresses/sender') || u.includes('/sender-addresses')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              sender_addresses: [{ id: 101, postal_code: '28001', country: 'ES', city: 'Madrid' }],
            }),
          };
        }
        if (u.includes('/shipping-options')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [
                {
                  id: 1,
                  code: 'correos_express:paq24',
                  quotes: [{ price: { total: { value: '4.50' } } }],
                },
              ],
            }),
          };
        }
        if (u.includes('/shipments')) {
          capturedPayload = JSON.parse(options.body);
          return {
            ok: true,
            status: 201,
            json: async () => ({
              data: {
                id: 'sc_shipment_777',
                carrier: { name: 'Correos Express' },
                parcels: [
                  {
                    id: 998877,
                    tracking_number: 'CE777888999ES',
                    tracking_url: 'https://tracking.sendcloud.sc/forward?code=CE777888999ES',
                  },
                ],
              },
            }),
          };
        }
        return { ok: false, status: 404, text: async () => 'Not found' };
      }) as any;

      try {
        const result = await createSendcloudShipment({
          orderId: 'ord_valid_shipment_100',
          customer: {
            name: 'Laura Gómez',
            email: 'laura@example.com',
            phone: '+34655443322',
          },
          shippingAddress: {
            street: 'Calle Alcalá 45',
            city: 'Madrid',
            postalCode: '28014',
            country: 'ES',
          },
          items: [
            {
              id: 'valid_prod_1',
              name: 'Blusa Seda',
              sku: 'BLU-SEDA-38',
              quantity: 2,
              price: 4900,
              weight: 0.25,
            },
          ],
        });

        expect(result.parcelId).toBe('998877');
        expect(result.trackingNumber).toBe('CE777888999ES');

        // Verificar que el payload a Sendcloud incluyó parcel_items
        expect(capturedPayload).toBeDefined();
        const parcel = capturedPayload.parcels[0];
        expect(parcel.parcel_items).toBeDefined();
        expect(parcel.parcel_items.length).toBe(1);
        expect(parcel.parcel_items[0].description).toBe('Blusa Seda');
        expect(parcel.parcel_items[0].quantity).toBe(2);
        expect(parcel.parcel_items[0].price.value).toBe('49.00');
        expect(parcel.parcel_items[0].price.currency).toBe('EUR');
      } finally {
        global.fetch = originalFetch;
      }
    });
  });
});
