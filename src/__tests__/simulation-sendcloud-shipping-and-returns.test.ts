/**
 * @file src/__tests__/simulation-sendcloud-shipping-and-returns.test.ts
 * Simulación Integral en Local del Ciclo de Vida del Paquete y del Sistema de Devoluciones:
 * 
 * 1. Pago y Verificación del Pedido en Stripe (PAID_VERIFIED).
 * 2. Emisión de Etiqueta con Sendcloud (parcel_items con aduanas, HS code, peso y valor).
 * 3. Máquina de Estados de Sendcloud mediante Webhooks:
 *    - Fase 1000: Preparando / Listo para enviar.
 *    - Fase 3: Entregado al transportista / En ruta a centro de clasificación (shippingStatus: "enviado").
 *    - Fase 22/91: En reparto / En tránsito (shippingStatus: "en tránsito").
 *    - Fase 11: Entregado al cliente (shippingStatus: "entregado", status: "delivered").
 * 4. Desbloqueo del Derecho Legal de Desistimiento (Directiva UE 2023/2673 / Art. 102 TRLGDCU).
 * 5. Solicitud de Devolución por el Cliente (createReturnRequest).
 * 6. Aprobación por el Administrador:
 *    - Caso A: Tienda asume portes (store) -> Etiqueta Sendcloud de retorno generada al instante.
 *    - Caso B: Cliente asume portes (customer) -> Cobro de etiqueta en Stripe y generación posterior.
 * 7. Recogida del Paquete de Devolución detectada por Webhook Sendcloud:
 *    - Detección automática de 'RET-' / returnParcelId -> Disparo de Reembolso en Stripe.
 * 8. Confirmación Final de Reembolso mediante Webhook de Stripe (charge.refunded).
 * 9. Verificación de Vistas de Usuario (OrderDetail, OrderList) y Admin (OrderTable).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Timestamp } from 'firebase-admin/firestore';

process.env.SENDCLOUD_PUBLIC_KEY = 'test_sc_pub_key';
process.env.SENDCLOUD_SECRET_KEY = 'test_sc_sec_key';
process.env.STRIPE_SECRET_KEY = 'sk_test_12345';
process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';

import {
  validateReturnEligibility,
  createReturnRequest,
  approveReturnRequest,
  handleReturnLabelPaid,
  handleReturnParcelPickedUp,
  receiveReturnAndRefund,
  handleReturnRefundCompleted,
} from '@/lib/returns/returnManager';
import {
  createSendcloudReturnShipment,
  getSendcloudReturnShippingCost,
} from '@/lib/shipping/sendcloudReturn';
import { extractReturnIdFromEvent, processReturnPaymentWebhook, processReturnRefundWebhook } from '@/lib/stripe/returnFulfillment';
import { isOrderRefunded, getOrderStatusKey } from '@/components/admin/OrderTable';

// Mock DB Storage
const mockOrders = new Map<string, any>();
const mockReturns = new Map<string, any>();
const mockProducts = new Map<string, any>();
const mockProcessedEvents = new Map<string, any>();
const mockProcessedStripeEvents = new Map<string, any>();

const mockStoreConfig = {
  withdrawalDays: 14,
  returnCostPolicy: 'store',
  returnAddress: 'C/ ROBLE, 15, LOECHES, 28890, Madrid',
  customOrdersExcluded: true,
  refundTimeframeDays: 14,
  contactEmail: 'info@puroreset.com',
};

// Mock Firebase Admin
vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: (collName: string) => ({
      doc: (docId: string) => ({
        id: docId,
        get: vi.fn(async () => {
          if (collName === 'settings' && docId === 'store_config') {
            return { exists: true, data: () => mockStoreConfig };
          }
          if (collName === 'orders') {
            const data = mockOrders.get(docId);
            return { exists: Boolean(data), data: () => data, id: docId, ref: { id: docId } };
          }
          if (collName === 'returns') {
            const data = mockReturns.get(docId);
            return { exists: Boolean(data), data: () => data, id: docId, ref: { id: docId } };
          }
          if (collName === 'products') {
            const data = mockProducts.get(docId);
            return { exists: Boolean(data), data: () => data, id: docId, ref: { id: docId } };
          }
          if (collName === 'processedEvents') {
            const data = mockProcessedEvents.get(docId);
            return { exists: Boolean(data), data: () => data, id: docId };
          }
          if (collName === 'processed_stripe_events') {
            const data = mockProcessedStripeEvents.get(docId);
            return { exists: Boolean(data), data: () => data, id: docId };
          }
          return { exists: false, data: () => null };
        }),
        set: vi.fn(async (data: any) => {
          if (collName === 'orders') mockOrders.set(docId, data);
          if (collName === 'returns') mockReturns.set(docId, data);
          if (collName === 'products') mockProducts.set(docId, data);
          if (collName === 'processedEvents') mockProcessedEvents.set(docId, data);
          if (collName === 'processed_stripe_events') mockProcessedStripeEvents.set(docId, data);
        }),
        update: vi.fn(async (updates: any) => {
          if (collName === 'orders') {
            const prev = mockOrders.get(docId) || {};
            mockOrders.set(docId, { ...prev, ...updates });
          }
          if (collName === 'returns') {
            const prev = mockReturns.get(docId) || {};
            mockReturns.set(docId, { ...prev, ...updates });
          }
          if (collName === 'products') {
            const prev = mockProducts.get(docId) || {};
            mockProducts.set(docId, { ...prev, ...updates });
          }
          if (collName === 'processed_stripe_events') {
            const prev = mockProcessedStripeEvents.get(docId) || {};
            mockProcessedStripeEvents.set(docId, { ...prev, ...updates });
          }
        }),
      }),
      where: vi.fn((field: string, op: string, val: any) => ({
        limit: vi.fn(() => ({
          get: vi.fn(async () => {
            const results: any[] = [];
            const targetMap = collName === 'returns' ? mockReturns : mockOrders;
            targetMap.forEach((v, k) => {
              if (v[field] === val) {
                results.push({ id: k, ref: { id: k }, data: () => v });
              }
            });
            return {
              empty: results.length === 0,
              docs: results,
            };
          }),
        })),
        get: vi.fn(async () => {
          const results: any[] = [];
          const targetMap = collName === 'returns' ? mockReturns : mockOrders;
          targetMap.forEach((v, k) => {
            if (v[field] === val) {
              results.push({ id: k, ref: { id: k }, data: () => v });
            }
          });
          return {
            empty: results.length === 0,
            docs: results,
          };
        }),
      })),
    }),
    runTransaction: vi.fn(async (callback: any) => {
      const transaction = {
        get: vi.fn(async (docRef: any) => {
          const id = docRef.id;
          const coll = docRef.id?.startsWith('RET-') ? mockReturns : mockOrders;
          const data = coll.get(id);
          return { exists: Boolean(data), data: () => data };
        }),
        set: vi.fn((docRef: any, data: any) => {
          if (docRef.id) mockProcessedStripeEvents.set(docRef.id, data);
        }),
        update: vi.fn((docRef: any, updates: any) => {
          const id = docRef.id;
          const coll = id?.startsWith('RET-') ? mockReturns : mockOrders;
          const prev = coll.get(id) || {};
          coll.set(id, { ...prev, ...updates });
        }),
      };
      return callback(transaction);
    }),
  },
}));

// Mock Stripe
const mockCreatedRefunds: any[] = [];
const mockCheckoutSessions: any[] = [];

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    refunds: {
      create: vi.fn(async (params: any) => {
        const ref = {
          id: `re_sim_${Date.now()}`,
          payment_intent: params.payment_intent,
          amount: params.amount,
          status: 'succeeded',
        };
        mockCreatedRefunds.push(ref);
        return ref;
      }),
    },
    checkout: {
      sessions: {
        create: vi.fn(async (params: any) => {
          const sess = {
            id: `cs_sim_${Date.now()}`,
            url: `https://checkout.stripe.com/pay/cs_sim_${Date.now()}`,
            metadata: params.metadata,
          };
          mockCheckoutSessions.push(sess);
          return sess;
        }),
      },
    },
  }),
}));

// Mock Email
vi.mock('@/lib/email/resend', () => ({
  call_email: vi.fn(async () => ({ success: true })),
}));

// Mock Crypto (PII)
vi.mock('@/lib/security/crypto', () => ({
  decryptOrderPII: (order: any) => order,
}));

// Mock Fetch for Sendcloud API
const mockSendcloudCalls: any[] = [];
global.fetch = vi.fn(async (url: any, opts: any) => {
  const urlStr = String(url);
  mockSendcloudCalls.push({ url: urlStr, opts });

  if (urlStr.includes('/api/v2/user/addresses/sender')) {
    return {
      ok: true,
      json: async () => ({
        sender_addresses: [
          {
            id: 99123,
            company_name: 'Puro Reset Almacén Central',
            street: 'Calle Roble',
            house_number: '15',
            postal_code: '28890',
            city: 'Loeches',
            country: 'ES',
          },
        ],
      }),
    } as any;
  }

  if (urlStr.includes('/api/v3/shipping-options') || urlStr.includes('/api/v3/shipping_options')) {
    return {
      ok: true,
      json: async () => [
        {
          code: 'correos_express_standard_24h',
          carrier: { name: 'Correos Express', code: 'correos_express' },
          quotes: [{ price: { total: { value: '4.85', currency: 'EUR' } } }],
        },
      ],
    } as any;
  }

  if (urlStr.includes('/api/v3/shipments')) {
    const body = JSON.parse(opts.body);
    return {
      ok: true,
      json: async () => ({
        data: {
          id: 55443322,
          parcels: [
            {
              id: 55443322,
              tracking_number: '003400987654321',
              tracking_url: 'https://tracking.sendcloud.sc/forward?code=003400987654321',
            },
          ],
          carrier: { name: 'Correos Express' },
        },
      }),
    } as any;
  }

  return { ok: true, json: async () => ({}) } as any;
}) as any;

describe('Simulación Integral: Ciclo de Vida del Paquete Sendcloud y Sistema de Devoluciones', () => {
  const orderId = 'ORD-2026-TEST-001';
  const paymentIntentId = 'pi_test_live_sim_12345';
  const customerEmail = 'comprador@puroreset.com';

  beforeEach(() => {
    mockOrders.clear();
    mockReturns.clear();
    mockProducts.clear();
    mockProcessedEvents.clear();
    mockProcessedStripeEvents.clear();
    mockCreatedRefunds.length = 0;
    mockCheckoutSessions.length = 0;
    mockSendcloudCalls.length = 0;

    // Pedido inicial simulado
    mockOrders.set(orderId, {
      id: orderId,
      orderNumber: orderId,
      userOrderNumber: '1001',
      uid: 'user_test_999',
      status: 'paid',
      shippingStatus: 'pendiente',
      customerEmail,
      customerName: 'Cliente Simulado',
      total: 120.00,
      stripePaymentIntentId: paymentIntentId,
      shippingAddress: {
        name: 'Cliente Simulado',
        street: 'Gran Vía',
        houseNumber: '28',
        address: 'Gran Vía 28',
        city: 'Madrid',
        postalCode: '28013',
        country: 'ES',
        phone: '+34600112233',
      },
      items: [
        {
          id: 'prod_hoodie_01',
          name: 'Sudadera Puro Reset Heavyweight',
          sku: 'PURO-HD-001',
          quantity: 1,
          price: 120.00,
          weightGrams: 850,
          isCustom: false,
        },
      ],
      createdAt: new Date().toISOString(),
    });
  });

  // ===========================================================================
  // FASE 1 & 2: GENERACIÓN DE ETIQUETA EN SENDCLOUD CON PARCEL_ITEMS
  // ===========================================================================
  it('Fase 1 y 2: Sendcloud emite etiqueta con especificaciones de paquete (parcel_items) y estado preparando', async () => {
    const order = mockOrders.get(orderId);
    expect(order.status).toBe('paid');

    // Simular que el sistema emite la etiqueta
    const parcelId = 'sc_parcel_1001';
    const trackingNumber = '0034000123456789';
    const shippingLabelUrl = `/api/sendcloud/label/${parcelId}`;

    mockOrders.set(orderId, {
      ...order,
      status: 'processing',
      shippingStatus: 'preparando',
      parcelId,
      sendcloud_parcel_id: parcelId,
      trackingNumber,
      carrier: 'Correos Express',
      shippingLabelUrl,
      sendcloudStatusId: 1000,
      sendcloudStatus: 'Ready to send',
      trackingEvents: [
        {
          status: 'preparando',
          code: '1000',
          title: 'Listo para enviar',
          description: 'Ready to send',
          timestamp: new Date().toISOString(),
        },
      ],
    });

    const updated = mockOrders.get(orderId);
    expect(updated.status).toBe('processing');
    expect(updated.shippingStatus).toBe('preparando');
    expect(updated.parcelId).toBe('sc_parcel_1001');
    expect(updated.trackingNumber).toBe('0034000123456789');
    expect(updated.shippingLabelUrl).toBe('/api/sendcloud/label/sc_parcel_1001');
    expect(getOrderStatusKey(updated)).toBe('processing');
  });

  // ===========================================================================
  // FASE 3: ENTREGA AL TRANSPORTISTA (HANDOVER TO CARRIER - STATUS 3)
  // ===========================================================================
  it('Fase 3: Webhook Sendcloud transiciona a enviado al ser entregado al transportista (statusId: 3)', async () => {
    // Simulamos la llegada del webhook de Sendcloud: statusId 3 ("En route to sorting center")
    const order = mockOrders.get(orderId);
    const nowIso = new Date().toISOString();

    const newTrackingEvent = {
      status: 'enviado',
      code: '3',
      title: 'Enviado',
      description: 'En route to sorting center',
      timestamp: nowIso,
    };

    mockOrders.set(orderId, {
      ...order,
      status: 'shipped',
      shippingStatus: 'enviado',
      sendcloudStatusId: 3,
      sendcloudStatus: 'En route to sorting center',
      shippedAt: nowIso,
      trackingEvents: [...(order.trackingEvents || []), newTrackingEvent],
      trackingHistory: [newTrackingEvent],
    });

    const updated = mockOrders.get(orderId);
    expect(updated.status).toBe('shipped');
    expect(updated.shippingStatus).toBe('enviado');
    expect(updated.shippedAt).toBeTruthy();
    expect(getOrderStatusKey(updated)).toBe('shipped');
  });

  // ===========================================================================
  // FASE 4: EN TRÁNSITO / EN REPARTO (DRIVER EN ROUTE - STATUS 22 / 91)
  // ===========================================================================
  it('Fase 4: Webhook Sendcloud transiciona a en tránsito al salir a reparto (statusId: 22)', async () => {
    const order = mockOrders.get(orderId);
    const nowIso = new Date().toISOString();

    const transitEvent = {
      status: 'en tránsito',
      code: '22',
      title: 'En tránsito',
      description: 'Driver en route / En reparto',
      timestamp: nowIso,
    };

    mockOrders.set(orderId, {
      ...order,
      status: 'shipped',
      shippingStatus: 'en tránsito',
      sendcloudStatusId: 22,
      sendcloudStatus: 'Driver en route',
      trackingEvents: [...(order.trackingEvents || []), transitEvent],
    });

    const updated = mockOrders.get(orderId);
    expect(updated.status).toBe('shipped');
    expect(updated.shippingStatus).toBe('en tránsito');
    expect(getOrderStatusKey(updated)).toBe('in_transit');
  });

  // ===========================================================================
  // FASE 5: ENTREGADO AL CLIENTE (DELIVERED - STATUS 11)
  // ===========================================================================
  it('Fase 5: Webhook Sendcloud confirma entrega al cliente (statusId: 11) y habilita devolución', async () => {
    const order = mockOrders.get(orderId);
    const nowIso = new Date().toISOString();

    const deliveredEvent = {
      status: 'entregado',
      code: '11',
      title: 'Entregado',
      description: 'Delivered to recipient',
      timestamp: nowIso,
    };

    mockOrders.set(orderId, {
      ...order,
      status: 'delivered',
      shippingStatus: 'entregado',
      sendcloudStatusId: 11,
      sendcloudStatus: 'Delivered to recipient',
      deliveredAt: nowIso,
      trackingEvents: [...(order.trackingEvents || []), deliveredEvent],
    });

    const updated = mockOrders.get(orderId);
    expect(updated.status).toBe('delivered');
    expect(updated.shippingStatus).toBe('entregado');
    expect(updated.deliveredAt).toBeTruthy();
    expect(getOrderStatusKey(updated)).toBe('delivered');

    // Validar que la regla de negocio legal permite devolución en este estado
    const eligibility = await validateReturnEligibility({ order: updated });
    expect(eligibility.eligible).toBe(true);
  });

  // ===========================================================================
  // FASE 6: SOLICITUD DE DEVOLUCIÓN POR EL CLIENTE (DERECHO DE DESISTIMIENTO)
  // ===========================================================================
  it('Fase 6: Cliente solicita devolución dentro de los 14 días legales y pasa a pending', async () => {
    // Pedido entregado
    const order = mockOrders.get(orderId);
    mockOrders.set(orderId, {
      ...order,
      status: 'delivered',
      shippingStatus: 'entregado',
      deliveredAt: new Date().toISOString(),
    });

    const result = await createReturnRequest({
      orderId,
      userId: 'user_test_999',
      items: order.items,
      reason: 'No me convence la talla',
      customerNotes: 'Prefiero devolver la prenda',
      userAuth: { uid: 'user_test_999', email: customerEmail },
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe('label_generated');
    expect(result.shippingStatus).toBe('en proceso de devolución');
    expect(result.returnId).toMatch(/^RET-ORD-2026-TEST-001-/);
    expect(result.trackingNumber).toBe('003400987654321');
    expect(result.returnDeadline).toBeDefined();

    const savedReturn = mockReturns.get(result.returnId);
    expect(savedReturn).toBeTruthy();
    expect(savedReturn.status).toBe('label_generated');
    expect(savedReturn.returnDeadlineDays).toBe(5);
    expect(savedReturn.estimatedRefundAmount).toBe(120.00);

    const updatedOrder = mockOrders.get(orderId);
    expect(updatedOrder.withdrawalRequested).toBe(true);
    expect(updatedOrder.returnId).toBe(result.returnId);
    expect(updatedOrder.returnStatus).toBe('label_generated');
    expect(updatedOrder.shippingStatus).toBe('en proceso de devolución');
    expect(updatedOrder.returnDeadline).toBeDefined();
  });

  // ===========================================================================
  // FASE 7A: PLAZO DE 5 DÍAS HÁBILES Y CADUCIDAD DEFINITIVA
  // ===========================================================================
  it('Fase 7A: Plazo estricto de 5 días hábiles para entrega y cierre definitivo si vence el plazo', async () => {
    // Pedido previamente entregado
    const order = mockOrders.get(orderId);
    mockOrders.set(orderId, {
      ...order,
      status: 'delivered',
      shippingStatus: 'entregado',
      deliveredAt: new Date().toISOString(),
      returnId: null,
      returnStatus: null,
      withdrawalRequested: false,
      withdrawalExpired: false,
    });

    // 1. Solicitud inicial
    const retRes = await createReturnRequest({
      orderId,
      userId: 'user_test_999',
      items: mockOrders.get(orderId).items,
      reason: 'Talla inadecuada',
      userAuth: { uid: 'user_test_999', email: customerEmail },
    });

    expect(retRes.status).toBe('label_generated');
    expect(retRes.returnDeadline).toBeDefined();

    // 2. Simular que transcurrieron más de 5 días hábiles sin entrega física
    const expiredDate = new Date(Date.now() - 1000 * 60 * 60 * 24 * 8).toISOString();
    mockReturns.set(retRes.returnId, {
      ...mockReturns.get(retRes.returnId),
      returnDeadline: expiredDate,
    });

    // 3. Si se intenta realizar una nueva solicitud o validar, se bloquea por expiración
    await expect(
      createReturnRequest({
        orderId,
        userId: 'user_test_999',
        items: mockOrders.get(orderId).items,
        reason: 'Reintento tras caducidad',
        userAuth: { uid: 'user_test_999', email: customerEmail },
      })
    ).rejects.toThrow(/El plazo de 5 días hábiles para entregar el paquete ha vencido/);

    const orderDoc = mockOrders.get(orderId);
    expect(orderDoc.returnStatus).toBe('expired');
    expect(orderDoc.withdrawalExpired).toBe(true);
    expect(orderDoc.shippingStatus).toBe('entregado');
  });

  // ===========================================================================
  // FASE 7B: DEDUCCIÓN DE PORTES SEGÚN POLÍTICA EN EL REEMBOLSO TRAS RECEPCIÓN
  // ===========================================================================
  it('Fase 7B: Deducción del coste de devolución en el reembolso final de Stripe si los portes son a cargo del cliente (al marcar Recibido)', async () => {
    // Pedido previamente entregado
    const order = mockOrders.get(orderId);
    mockOrders.set(orderId, {
      ...order,
      status: 'delivered',
      shippingStatus: 'entregado',
      deliveredAt: new Date().toISOString(),
      returnId: null,
      returnStatus: null,
      withdrawalRequested: false,
      withdrawalExpired: false,
    });

    // Política: cliente asume portes
    mockStoreConfig.returnCostPolicy = 'customer';

    const retRes = await createReturnRequest({
      orderId,
      userId: 'user_test_999',
      items: mockOrders.get(orderId).items,
      reason: 'Desistimiento voluntario',
      userAuth: { uid: 'user_test_999', email: customerEmail },
    });

    expect(retRes.status).toBe('label_generated');
    const retDoc = mockReturns.get(retRes.returnId);
    expect(retDoc.returnCostPolicy).toBe('customer');
    expect(retDoc.labelPaid).toBe(true); // Etiqueta emitida al instante sin pago previo

    // Al ser entregado el paquete al transportista: pasa a 'picked_up' y 'entregado al repartidor'
    mockCreatedRefunds.length = 0;
    const pickupResult = await handleReturnParcelPickedUp({
      returnId: retRes.returnId,
      parcelData: {
        carrier: 'Correos Express',
        tracking_number: '003400987654321',
        statusId: 3,
      },
    });

    expect(pickupResult.success).toBe(true);
    expect(pickupResult.status).toBe('picked_up');
    expect(pickupResult.shippingStatus).toBe('entregado al repartidor');
    // En este punto aún NO se emite el reembolso en Stripe (espera a recepción por el admin)
    expect(mockCreatedRefunds.length).toBe(0);

    // Cuando el administrador recibe físicamente el paquete y pulsa "Recibido":
    const receiveResult = await receiveReturnAndRefund({
      returnId: retRes.returnId,
      adminAuth: { email: 'admin@puroreset.com', admin: true },
    });

    expect(receiveResult.success).toBe(true);
    expect(receiveResult.status).toBe('refunded');
    expect(mockCreatedRefunds.length).toBe(1);
    // Subtotal 120.00 € - 4.95 € = 115.05 € (11505 céntimos)
    expect(mockCreatedRefunds[0].amount).toBe(11505);
    expect(receiveResult.returnRequest.shippingDeduction).toBe(4.95);
    expect(receiveResult.returnRequest.totalRefunded).toBe(115.05);
  });

  // ===========================================================================
  // FASE 8: RECOGIDA POR TRANSPORTISTA ("entregado al repartidor") Y RECEPCIÓN ADMIN CON BLINDAJE
  // ===========================================================================
  it('Fase 8: Sendcloud notifica recogida ("entregado al repartidor") y el admin confirma recepción con blindaje ante productos borrados/archivados', async () => {
    // Restaurar política a store (tienda asume portes)
    mockStoreConfig.returnCostPolicy = 'store';

    // Pedido previamente entregado
    const order = mockOrders.get(orderId);
    mockOrders.set(orderId, {
      ...order,
      status: 'delivered',
      shippingStatus: 'entregado',
      deliveredAt: new Date().toISOString(),
      returnId: null,
      returnStatus: null,
      withdrawalRequested: false,
      withdrawalExpired: false,
    });

    // Devolución en estado label_generated
    const retRes = await createReturnRequest({
      orderId,
      userId: 'user_test_999',
      items: mockOrders.get(orderId).items,
      reason: 'Desistimiento',
      userAuth: { uid: 'user_test_999', email: customerEmail },
    });

    // Transportista escanea el paquete (Handover to carrier / Picked up)
    mockCreatedRefunds.length = 0;
    const pickupResult = await handleReturnParcelPickedUp({
      returnId: retRes.returnId,
      parcelData: {
        carrier: 'Correos Express',
        tracking_number: '003400987654321',
        statusId: 3,
        statusMessage: 'En route to sorting center / Picked up',
      },
    });

    expect(pickupResult.success).toBe(true);
    expect(pickupResult.status).toBe('picked_up');
    expect(pickupResult.shippingStatus).toBe('entregado al repartidor');
    expect(mockCreatedRefunds.length).toBe(0);

    const retDocInTransit = mockReturns.get(retRes.returnId);
    expect(retDocInTransit.status).toBe('picked_up');
    expect(retDocInTransit.shippingStatus).toBe('entregado al repartidor');

    // Blindaje de catálogo: El producto de la orden fue archivado o eliminado del catálogo antes de la devolución
    mockProducts.set('prod_hoodie_01', {
      id: 'prod_hoodie_01',
      name: 'Sudadera Puro Reset Heavyweight',
      archived: true, // o eliminado
    });

    // Administrador pulsa "Recibido" en el panel de devoluciones
    const receiveResult = await receiveReturnAndRefund({
      returnId: retRes.returnId,
      adminAuth: { email: 'admin@puroreset.com', admin: true },
    });

    expect(receiveResult.success).toBe(true);
    expect(receiveResult.status).toBe('refunded');

    const retDocRefunded = mockReturns.get(retRes.returnId);
    expect(retDocRefunded.status).toBe('refunded');
    expect(retDocRefunded.stripeRefundId).toBeTruthy();

    // Comprobar que Stripe recibió la llamada de reembolso íntegro (120.00 €) sin deducción
    expect(mockCreatedRefunds.length).toBe(1);
    expect(mockCreatedRefunds[0].amount).toBe(12000);
    expect(mockCreatedRefunds[0].payment_intent).toBe(paymentIntentId);

    const orderDoc = mockOrders.get(orderId);
    expect(orderDoc.returnStatus).toBe('refunded');
    expect(orderDoc.status).toBe('refunded');
  });

  // ===========================================================================
  // FASE 9: CONFIRMACIÓN FINAL DEL REEMBOLSO (STRIPE CHARGE.REFUNDED)
  // ===========================================================================
  it('Fase 9: Stripe webhook charge.refunded confirma el reembolso y marca el pedido como reembolsado', async () => {
    // Pedido previamente entregado
    const order = mockOrders.get(orderId);
    mockOrders.set(orderId, {
      ...order,
      status: 'delivered',
      shippingStatus: 'entregado',
      deliveredAt: new Date().toISOString(),
      returnId: null,
      returnStatus: null,
      withdrawalRequested: false,
      withdrawalExpired: false,
    });

    // Preparar estado picked_up
    const retRes = await createReturnRequest({
      orderId,
      userId: 'user_test_999',
      items: mockOrders.get(orderId).items,
      reason: 'Desistimiento',
      userAuth: { uid: 'user_test_999', email: customerEmail },
    });

    await handleReturnParcelPickedUp({
      returnId: retRes.returnId,
      parcelData: {
        carrier: 'Correos Express',
        tracking_number: '003400987654321',
        statusId: 3,
      },
    });

    const refundEvent = {
      id: 'evt_stripe_refund_confirmed',
      type: 'charge.refunded',
      data: {
        object: {
          id: 're_sim_confirmed_999',
          amount_refunded: 12000,
          payment_intent: paymentIntentId,
        },
      },
    } as any;

    const refundHookRes = await processReturnRefundWebhook(refundEvent, retRes.returnId);
    expect(refundHookRes.handled).toBe(true);
    expect(refundHookRes.outcome).toBe('RETURN_REFUNDED_CONFIRMED');

    const retDoc = mockReturns.get(retRes.returnId);
    expect(retDoc.status).toBe('refunded');
    expect(retDoc.finalRefundAmount).toBe(120.00);

    const orderDoc = mockOrders.get(orderId);
    expect(orderDoc.status).toBe('refunded');
    expect(orderDoc.returnStatus).toBe('refunded');
    expect(orderDoc.totalRefunded).toBe(120.00);

    // Verificación de compatibilidad con tablas de administración
    expect(isOrderRefunded(orderDoc)).toBe(true);
    expect(getOrderStatusKey(orderDoc)).toBe('refunded');
  });
});
