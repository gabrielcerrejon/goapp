/**
 * @file src/__tests__/returns-and-labels.test.ts
 * Suite Completa de Pruebas: Proceso de Devoluciones, Cotización, Etiquetas de Retorno Sendcloud y Reembolsos Stripe.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  validateReturnEligibility,
  createReturnRequest,
  approveReturnRequest,
  rejectReturnRequest,
  handleReturnLabelPaid,
  handleReturnParcelPickedUp,
  receiveReturnAndRefund,
  handleReturnRefundCompleted,
} from '@/lib/returns/returnManager';
import {
  getSendcloudReturnShippingCost,
  createSendcloudReturnShipment,
} from '@/lib/shipping/sendcloudReturn';
import { extractReturnIdFromEvent } from '@/lib/stripe/returnFulfillment';

// Mock de Firestore
const mockReturnDocs = new Map();
const mockOrderDocs = new Map();
const mockSettingsDoc = {
  withdrawalDays: 14,
  returnCostPolicy: 'store',
  returnAddress: 'Almacén Central Puro Reset, Calle Real 1, 28890 Loeches, Madrid',
  customOrdersExcluded: true,
  refundTimeframeDays: 14,
};

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: (collName: string) => ({
      doc: (docId: string) => ({
        id: docId,
        get: vi.fn(async () => {
          if (collName === 'settings' && docId === 'store_config') {
            return { exists: true, data: () => mockSettingsDoc };
          }
          if (collName === 'returns') {
            const data = mockReturnDocs.get(docId);
            return { exists: Boolean(data), data: () => data };
          }
          if (collName === 'orders') {
            const data = mockOrderDocs.get(docId);
            return { exists: Boolean(data), data: () => data };
          }
          return { exists: false, data: () => null };
        }),
        set: vi.fn(async (data: any) => {
          if (collName === 'returns') mockReturnDocs.set(docId, data);
          if (collName === 'orders') mockOrderDocs.set(docId, data);
        }),
        update: vi.fn(async (updates: any) => {
          if (collName === 'returns') {
            const existing = mockReturnDocs.get(docId) || {};
            mockReturnDocs.set(docId, { ...existing, ...updates });
          }
          if (collName === 'orders') {
            const existing = mockOrderDocs.get(docId) || {};
            mockOrderDocs.set(docId, { ...existing, ...updates });
          }
        }),
      }),
      where: vi.fn((field: string, op: string, val: any) => ({
        limit: vi.fn(() => ({
          get: vi.fn(async () => {
            const results: any[] = [];
            const targetMap = collName === 'returns' ? mockReturnDocs : mockOrderDocs;
            targetMap.forEach((v, k) => {
              if (v[field] === val) {
                results.push({ id: k, ref: { id: k }, data: () => v });
              }
            });
            return {
              empty: results.length === 0,
              docs: results,
              forEach: (cb: any) => results.forEach(cb),
            };
          }),
        })),
        get: vi.fn(async () => {
          const results: any[] = [];
          const targetMap = collName === 'returns' ? mockReturnDocs : mockOrderDocs;
          targetMap.forEach((v, k) => {
            if (v[field] === val) {
              results.push({ id: k, ref: { id: k }, data: () => v });
            }
          });
          return {
            empty: results.length === 0,
            docs: results,
            forEach: (cb: any) => results.forEach(cb),
          };
        }),
      })),
      get: vi.fn(async () => {
        const results: any[] = [];
        const targetMap = collName === 'returns' ? mockReturnDocs : mockOrderDocs;
        targetMap.forEach((v, k) => {
          results.push({ id: k, data: () => v });
        });
        return {
          empty: results.length === 0,
          docs: results,
          forEach: (cb: any) => results.forEach(cb),
        };
      }),
    }),
    runTransaction: vi.fn(async (callback: any) => {
      const tx = {
        get: vi.fn(async (docRef: any) => ({
          exists: false,
          data: () => null,
        })),
        set: vi.fn(),
        update: vi.fn(),
      };
      return await callback(tx);
    }),
  },
}));

// Mock de Resend
const mockSentEmails: any[] = [];
vi.mock('@/lib/email/resend', () => ({
  call_email: vi.fn(async (event: string, payload: any) => {
    mockSentEmails.push({ event, payload });
    return { sent: true, id: `mock_email_${Date.now()}` };
  }),
}));

// Mock de Stripe
const mockCreatedRefunds: any[] = [];
const mockCheckoutSessions: any[] = [];
vi.mock('@/lib/stripe/server', () => ({
  getStripe: vi.fn(() => ({
    refunds: {
      create: vi.fn(async (params: any) => {
        mockCreatedRefunds.push(params);
        return {
          id: `re_${Date.now()}`,
          status: 'succeeded',
          amount: params.amount,
        };
      }),
    },
    checkout: {
      sessions: {
        create: vi.fn(async (params: any) => {
          mockCheckoutSessions.push(params);
          return {
            id: `cs_test_${Date.now()}`,
            url: `https://checkout.stripe.com/pay/cs_test_${Date.now()}`,
          };
        }),
      },
    },
  })),
}));

// Mock de Sendcloud Return
vi.mock('@/lib/shipping/sendcloudReturn', () => ({
  getSendcloudReturnShippingCost: vi.fn(async () => 4.95),
  createSendcloudReturnShipment: vi.fn(async ({ orderId }) => ({
    carrier: 'Correos Express',
    parcelId: `sc_parcel_${orderId}`,
    trackingNumber: `TRACK_RET_${orderId}`,
    trackingUrl: `https://tracking.sendcloud.sc/forward?code=TRACK_RET_${orderId}`,
    shippingLabelUrl: `/api/sendcloud/label/sc_parcel_${orderId}`,
    service: 'correos_express_return',
    createdAt: new Date().toISOString(),
  })),
}));

describe('Proceso Integral de Devoluciones y Etiquetas de Retorno', () => {
  beforeEach(() => {
    mockReturnDocs.clear();
    mockOrderDocs.clear();
    mockSentEmails.length = 0;
    mockCreatedRefunds.length = 0;
    mockCheckoutSessions.length = 0;
    mockSettingsDoc.returnCostPolicy = 'store';
    vi.clearAllMocks();
  });

  describe('1. Validación de Elegibilidad de Devolución', () => {
    it('rechaza la devolución si el pedido no está en estado "entregado"', async () => {
      const order = {
        id: 'ord_1',
        status: 'shipped',
        shippingStatus: 'en_transito',
        items: [{ id: 'prod_1', name: 'Sudadera Core' }],
      };

      const result = await validateReturnEligibility({ order });
      expect(result.eligible).toBe(false);
      expect(result.code).toBe('not_delivered');
    });

    it('rechaza la devolución si han transcurrido más de 14 días naturales desde la entrega', async () => {
      const twentyDaysAgo = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString();
      const order = {
        id: 'ord_2',
        status: 'delivered',
        deliveredAt: twentyDaysAgo,
        items: [{ id: 'prod_1', name: 'Sudadera Core' }],
      };

      const result = await validateReturnEligibility({ order });
      expect(result.eligible).toBe(false);
      expect(result.code).toBe('timeframe_expired');
    });

    it('rechaza prendas por encargo o a medida por exclusión legal (Art. 103.c TRLGDCU)', async () => {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const order = {
        id: 'ord_custom',
        status: 'delivered',
        deliveredAt: yesterday,
        isCustomOrder: true,
        items: [{ id: 'prod_c', name: 'Pantalón a Medida', isCustom: true }],
      };

      const result = await validateReturnEligibility({ order });
      expect(result.eligible).toBe(false);
      expect(result.code).toBe('custom_order_excluded');
      expect(result.error).toContain('Art. 103.c TRLGDCU');
    });

    it('permite la solicitud si el pedido está entregado y dentro de los 14 días', async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const order = {
        id: 'ord_valid',
        status: 'delivered',
        deliveredAt: twoDaysAgo,
        items: [{ id: 'prod_1', name: 'Camiseta Standard', price: 65, quantity: 1 }],
      };

      const result = await validateReturnEligibility({ order });
      expect(result.eligible).toBe(true);
    });
  });

  describe('2. Solicitud de Devolución por el Usuario (Panel de Usuario)', () => {
    it('crea la solicitud en "returns", actualiza el pedido y despacha email con Resend', async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const orderData = {
        id: 'ord_test_ret',
        userOrderNumber: 1045,
        uid: 'user_123',
        customerEmail: 'cliente@example.com',
        customerName: 'Laura Martínez',
        status: 'delivered',
        deliveredAt: twoDaysAgo,
        items: [{ id: 'item_1', name: 'Hoodie Noxa', price: 120, quantity: 1 }],
        total: 120,
      };
      mockOrderDocs.set('ord_test_ret', orderData);

      const res = await createReturnRequest({
        orderId: 'ord_test_ret',
        userId: 'user_123',
        items: orderData.items,
        reason: 'Talla no adecuada o ajuste no esperado',
        images: ['https://storage.googleapis.com/test/photo1.webp'],
        userAuth: { uid: 'user_123', email: 'cliente@example.com' },
      });

      expect(res.success).toBe(true);
      expect(res.status).toBe('label_generated');
      expect(res.shippingStatus).toBe('en proceso de devolución');
      expect(res.returnId).toBeDefined();
      expect(res.returnDeadline).toBeDefined();

      // Comprobar persistencia en mockReturnDocs
      const savedReturn = mockReturnDocs.get(res.returnId);
      expect(savedReturn).toBeDefined();
      expect(savedReturn.reason).toBe('Talla no adecuada o ajuste no esperado');
      expect(savedReturn.images).toHaveLength(1);
      expect(savedReturn.status).toBe('label_generated');

      // Comprobar actualización en mockOrderDocs
      const updatedOrder = mockOrderDocs.get('ord_test_ret');
      expect(updatedOrder.returnId).toBe(res.returnId);
      expect(updatedOrder.returnStatus).toBe('label_generated');
      expect(updatedOrder.shippingStatus).toBe('en proceso de devolución');

      // Comprobar emails transaccionales enviados (al cliente y al administrador)
      const userEmailCall = mockSentEmails.find((e) => e.event === 'return_label_ready');
      expect(userEmailCall).toBeDefined();
      expect(userEmailCall.payload.toEmail).toBe('cliente@example.com');

      const adminEmailCall = mockSentEmails.find((e) => e.event === 'return_created_admin');
      expect(adminEmailCall).toBeDefined();
    });

    it('bloquea la creación de devolución si no se selecciona ningún producto (items vacío)', async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const orderData = {
        id: 'ord_test_empty_items',
        userOrderNumber: 1046,
        uid: 'user_123',
        customerEmail: 'cliente@example.com',
        customerName: 'Laura Martínez',
        status: 'delivered',
        deliveredAt: twoDaysAgo,
        items: [{ id: 'item_1', name: 'Hoodie Noxa', price: 120, quantity: 1 }],
        total: 120,
      };
      mockOrderDocs.set('ord_test_empty_items', orderData);

      await expect(
        createReturnRequest({
          orderId: 'ord_test_empty_items',
          userId: 'user_123',
          items: [],
          reason: 'Talla no adecuada',
          userAuth: { uid: 'user_123', email: 'cliente@example.com' },
        })
      ).rejects.toThrow('Debes seleccionar al menos una prenda para tramitar la devolución');
    });
  });

  describe('3. Aprobación por Admin - CONFIGURACIÓN A: Tienda asume portes (Gratis)', () => {
    it('genera la etiqueta Sendcloud directa, la cobra a la cuenta Sendcloud de la tienda y notifica con Resend', async () => {
      mockSettingsDoc.returnCostPolicy = 'store';

      const orderData = {
        id: 'ord_store_pays',
        userOrderNumber: 2001,
        uid: 'user_store',
        customerEmail: 'user_store@example.com',
        customerName: 'Carlos Gómez',
        shippingAddress: {
          address: 'Calle Mayor 10',
          postalCode: '28013',
          city: 'Madrid',
          country: 'ES',
          phone: '+34600112233',
        },
      };
      mockOrderDocs.set('ord_store_pays', orderData);

      const returnData = {
        id: 'RET-ord_store_pays-1',
        orderId: 'ord_store_pays',
        userOrderNumber: 2001,
        uid: 'user_store',
        customerEmail: 'user_store@example.com',
        customerName: 'Carlos Gómez',
        status: 'pending',
        returnCostPolicy: 'store',
        items: [{ id: 'item_1', name: 'Pantalón Cargo', price: 90, quantity: 1 }],
      };
      mockReturnDocs.set('RET-ord_store_pays-1', returnData);

      const approval = await approveReturnRequest({
        returnId: 'RET-ord_store_pays-1',
        adminAuth: { uid: 'admin_1', email: 'admin@puroreset.com' },
      });

      expect(approval.success).toBe(true);
      expect(approval.status).toBe('label_generated');
      expect(approval.trackingNumber).toBe('TRACK_RET_ord_store_pays');
      expect(approval.labelUrl).toBe('/api/sendcloud/label/sc_parcel_ord_store_pays');

      // Estado actualizado
      const savedReturn = mockReturnDocs.get('RET-ord_store_pays-1');
      expect(savedReturn.labelPaid).toBe(true);
      expect(savedReturn.status).toBe('label_generated');

      // Notificación enviada con la etiqueta lista
      const labelEmail = mockSentEmails.find((e) => e.event === 'return_label_ready');
      expect(labelEmail).toBeDefined();
      expect(labelEmail.payload.labelUrl).toContain('sc_parcel_ord_store_pays');
    });
  });

  describe('4. Aprobación por Admin - CONFIGURACIÓN B: Cliente asume portes', () => {
    it('cotiza en Sendcloud, genera sesión de Stripe Checkout y notifica para abonar', async () => {
      mockSettingsDoc.returnCostPolicy = 'customer';

      const orderData = {
        id: 'ord_cust_pays',
        userOrderNumber: 2002,
        customerEmail: 'comprador@example.com',
        customerName: 'Ana Belén',
        shippingAddress: {
          address: 'Gran Vía 32',
          postalCode: '28004',
          city: 'Madrid',
          country: 'ES',
        },
      };
      mockOrderDocs.set('ord_cust_pays', orderData);

      const returnData = {
        id: 'RET-ord_cust_pays-1',
        orderId: 'ord_cust_pays',
        userOrderNumber: 2002,
        customerEmail: 'comprador@example.com',
        customerName: 'Ana Belén',
        status: 'pending',
        returnCostPolicy: 'customer',
        items: [{ id: 'item_1', name: 'Zapatillas Core', price: 140 }],
      };
      mockReturnDocs.set('RET-ord_cust_pays-1', returnData);

      const approval = await approveReturnRequest({
        returnId: 'RET-ord_cust_pays-1',
        adminAuth: { email: 'admin@puroreset.com' },
      });

      expect(approval.success).toBe(true);
      expect(approval.status).toBe('approved_pending_payment');
      expect(approval.labelCost).toBe(4.95);
      expect(approval.checkoutUrl).toBeDefined();

      // Sesión de Stripe creada con el importe exacto
      expect(mockCheckoutSessions).toHaveLength(1);
      expect(mockCheckoutSessions[0].line_items[0].price_data.unit_amount).toBe(495);

      // Email con botón de pago enviado
      const approvedEmail = mockSentEmails.find((e) => e.event === 'return_approved');
      expect(approvedEmail).toBeDefined();
      expect(approvedEmail.payload.paymentUrl).toBe(approval.checkoutUrl);
    });

    it('cuando Stripe confirma el pago de la etiqueta (webhook), genera y envía la etiqueta Sendcloud', async () => {
      const returnData = {
        id: 'RET-ord_cust_pays-1',
        orderId: 'ord_cust_pays',
        customerEmail: 'comprador@example.com',
        customerName: 'Ana Belén',
        status: 'approved_pending_payment',
        labelPaid: false,
      };
      mockReturnDocs.set('RET-ord_cust_pays-1', returnData);
      mockOrderDocs.set('ord_cust_pays', { id: 'ord_cust_pays' });

      const paidResult = await handleReturnLabelPaid({
        returnId: 'RET-ord_cust_pays-1',
        checkoutSessionId: 'cs_test_123',
        paymentIntentId: 'pi_test_123',
      });

      expect(paidResult?.success).toBe(true);
      const updatedReturn = mockReturnDocs.get('RET-ord_cust_pays-1');
      expect(updatedReturn.status).toBe('label_generated');
      expect(updatedReturn.labelPaid).toBe(true);

      const labelEmail = mockSentEmails.find((e) => e.event === 'return_label_ready');
      expect(labelEmail).toBeDefined();
    });
  });

  describe('5. Recogida del Paquete en Sendcloud y Reembolso en Stripe tras Recepción', () => {
    it('al detectar recogida por el transportista pasa a entregado al repartidor, y al marcar recibido el admin emite reembolso en Stripe', async () => {
      const orderData = {
        id: 'ord_full_refund',
        stripePaymentIntentId: 'pi_original_payment_456',
        total: 85,
      };
      mockOrderDocs.set('ord_full_refund', orderData);

      const returnData = {
        id: 'RET-ord_full_refund-1',
        orderId: 'ord_full_refund',
        customerEmail: 'laura@example.com',
        customerName: 'Laura',
        status: 'label_generated',
        estimatedRefundAmount: 85,
        carrier: 'Correos Express',
      };
      mockReturnDocs.set('RET-ord_full_refund-1', returnData);

      const pickupResult = await handleReturnParcelPickedUp({
        returnId: 'RET-ord_full_refund-1',
        parcelData: { carrier: 'Correos Express', tracking_number: 'TRACK_999' },
      });

      expect(pickupResult?.success).toBe(true);
      expect(pickupResult?.status).toBe('picked_up');
      expect(pickupResult?.shippingStatus).toBe('entregado al repartidor');

      // En esta fase NO se reembolsa aún automáticamente; espera a recepción física por el admin
      expect(mockCreatedRefunds).toHaveLength(0);

      // Email de recepción/tránsito enviado
      const receivedEmail = mockSentEmails.find((e) => e.event === 'return_received');
      expect(receivedEmail).toBeDefined();

      // El administrador pulsa "Recibido" en el panel de devoluciones
      const receiveResult = await receiveReturnAndRefund({
        returnId: 'RET-ord_full_refund-1',
        adminAuth: { email: 'admin@coruxstudio.com', admin: true },
      });

      expect(receiveResult?.success).toBe(true);
      expect(receiveResult?.status).toBe('refunded');

      // Reembolso en Stripe lanzado tras confirmación del admin
      expect(mockCreatedRefunds).toHaveLength(1);
      expect(mockCreatedRefunds[0].payment_intent).toBe('pi_original_payment_456');
      expect(mockCreatedRefunds[0].amount).toBe(8500);

      // Verificación de blindaje e inmutabilidad del pedido tras la devolución
      const updatedOrder = mockOrderDocs.get('ord_full_refund');
      expect(updatedOrder.status).toBe('refunded');
      expect(updatedOrder.isLocked).toBe(true);
      expect(updatedOrder.locked).toBe(true);
      expect(updatedOrder.cannotBeModified).toBe(true);
      expect(updatedOrder.stripePaymentStatus).toBe('refunded');
      expect(updatedOrder.paymentStatus).toBe('refunded');
    });

    it('al confirmar Stripe el webhook charge.refunded, actualiza a refunded y notifica al cliente', async () => {
      const returnData = {
        id: 'RET-ord_full_refund-1',
        orderId: 'ord_full_refund',
        customerEmail: 'laura@example.com',
        customerName: 'Laura',
        status: 'picked_up',
        estimatedRefundAmount: 85,
      };
      mockReturnDocs.set('RET-ord_full_refund-1', returnData);
      mockOrderDocs.set('ord_full_refund', { id: 'ord_full_refund' });

      const refundResult = await handleReturnRefundCompleted({
        returnId: 'RET-ord_full_refund-1',
        refundAmount: 85,
        refundId: 're_stripe_success_789',
      });

      expect(refundResult?.success).toBe(true);
      expect(refundResult?.status).toBe('refunded');

      const savedReturn = mockReturnDocs.get('RET-ord_full_refund-1');
      expect(savedReturn.status).toBe('refunded');
      expect(savedReturn.stripeRefundId).toBe('re_stripe_success_789');

      // Email final de reembolso procesado
      const refundedEmail = mockSentEmails.find((e) => e.event === 'return_refunded');
      expect(refundedEmail).toBeDefined();
      expect(refundedEmail.payload.refundAmount).toBe(85);
    });
  });

  describe('6. Rechazo por el Admin', () => {
    it('marca la solicitud como rechazada, registra el motivo y notifica al cliente', async () => {
      const returnData = {
        id: 'RET-reject-1',
        orderId: 'ord_reject',
        customerEmail: 'test@example.com',
        customerName: 'Juan',
        status: 'pending',
      };
      mockReturnDocs.set('RET-reject-1', returnData);
      mockOrderDocs.set('ord_reject', { id: 'ord_reject' });

      const rejectResult = await rejectReturnRequest({
        returnId: 'RET-reject-1',
        rejectionReason: 'Prenda con olor y signos evidentes de uso',
        adminAuth: { email: 'admin@puroreset.com' },
      });

      expect(rejectResult.success).toBe(true);
      expect(rejectResult.status).toBe('rejected');

      const saved = mockReturnDocs.get('RET-reject-1');
      expect(saved.status).toBe('rejected');
      expect(saved.rejectionReason).toBe('Prenda con olor y signos evidentes de uso');

      const rejectEmail = mockSentEmails.find((e) => e.event === 'return_rejected');
      expect(rejectEmail).toBeDefined();
      expect(rejectEmail.payload.reason).toBe('Prenda con olor y signos evidentes de uso');
    });
  });

  describe('7. Extracción de Eventos de Stripe para Devoluciones', () => {
    it('detecta returnId en sesiones de checkout con metadata type return_label', () => {
      const event: any = {
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_1',
            client_reference_id: 'RET-101-ABC',
            metadata: {
              type: 'return_label',
              returnId: 'RET-101-ABC',
            },
          },
        },
      };

      const extracted = extractReturnIdFromEvent(event);
      expect(extracted).toBe('RET-101-ABC');
    });
  });

  describe('8. Precisión Matemática de Reembolsos en Céntimos y Caso Unstamped Post', () => {
    it('para un pedido de 1.00 € (100 céntimos) con unstamped post (portes 0 €), calcula 1.00 € de base y reembolsa exactamente 100 céntimos en Stripe (NUNCA 100.00 €)', async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const orderData = {
        id: 'ord_unstamped_1eur',
        userOrderNumber: 2001,
        uid: 'user_unstamped',
        customerEmail: 'gabriel@example.com',
        customerName: 'Gabriel',
        status: 'delivered',
        shippingStatus: 'entregado',
        deliveredAt: twoDaysAgo,
        stripePaymentIntentId: 'pi_unstamped_100cents',
        stripeGrossAmountCents: 100,
        total: 100, // 100 céntimos = 1.00 €
        shippingCost: 0, // unstamped post
        items: [
          {
            id: 'item_test_1',
            productId: 'prod_test_1',
            name: 'Prenda Test 1 Euro',
            price: 100, // 100 céntimos
            quantity: 1,
          },
        ],
      };
      mockOrderDocs.set('ord_unstamped_1eur', orderData);

      // 1. Crear solicitud de devolución con política unstamped (labelCost = 0)
      const returnReq = await createReturnRequest({
        orderId: 'ord_unstamped_1eur',
        userId: 'user_unstamped',
        items: orderData.items,
        reason: 'Prueba de reembolso coherente',
        userAuth: { uid: 'user_unstamped', email: 'gabriel@example.com' },
      });

      expect(returnReq.success).toBe(true);
      const savedReturn = mockReturnDocs.get(returnReq.returnId);
      expect(savedReturn).toBeDefined();

      // El reembolso estimado debe ser 1.00 € (100 céntimos), NO 100.00 €
      expect(savedReturn.estimatedRefundAmount).toBe(1.00);
      expect(savedReturn.estimatedRefundAmountCents).toBe(100);
      expect(savedReturn.returnedProductsCents).toBe(100);
      expect(savedReturn.originalShippingCents).toBe(0);
      expect(savedReturn.isFullReturn).toBe(true);

      // Simular que para unstamped post el coste de la etiqueta de devolución es 0
      savedReturn.labelCost = 0;
      mockReturnDocs.set(returnReq.returnId, savedReturn);

      // 2. Administrador marca el paquete como recibido físicamente en el almacén
      const receiveResult = await receiveReturnAndRefund({
        returnId: returnReq.returnId,
        adminAuth: { email: 'admin@coruxstudio.com', admin: true },
      });

      expect(receiveResult.success).toBe(true);
      expect(receiveResult.status).toBe('refunded');
      expect(receiveResult.subtotal).toBe(1.00);
      expect(receiveResult.deduction).toBe(0.00);
      expect(receiveResult.finalRefund).toBe(1.00);

      // 3. Verificación CRÍTICA en Stripe: debe emitir refund de 100 céntimos (1.00 €), NUNCA 10,000 céntimos (100.00 €)
      expect(mockCreatedRefunds).toHaveLength(1);
      const stripeRefundCall = mockCreatedRefunds[0];
      expect(stripeRefundCall.payment_intent).toBe('pi_unstamped_100cents');
      expect(stripeRefundCall.amount).toBe(100); // 100 céntimos = exactamente 1.00 €
      expect(stripeRefundCall.amount).not.toBe(10000); // Asegura que no se multiplica dos veces por 100

      // 4. Verificación en documento de pedido actualizado
      const updatedOrder = mockOrderDocs.get('ord_unstamped_1eur');
      expect(updatedOrder.totalRefunded).toBe(1.00);
      expect(updatedOrder.refundedCents).toBe(100);
      expect(updatedOrder.status).toBe('refunded');
    });

    it('en devolución completa con portes originales (45 € productos + 3.95 € envío - 4.95 € etiqueta retorno), reembolsa 44.00 € (4400 céntimos)', async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const orderData = {
        id: 'ord_full_with_shipping',
        userOrderNumber: 2002,
        uid: 'user_full',
        customerEmail: 'laura@example.com',
        customerName: 'Laura',
        status: 'delivered',
        shippingStatus: 'entregado',
        deliveredAt: twoDaysAgo,
        stripePaymentIntentId: 'pi_full_with_shipping',
        stripeGrossAmountCents: 4895, // 4500 + 395
        total: 4895,
        shippingCost: 395, // 3.95 €
        items: [
          {
            id: 'item_hoodie',
            productId: 'prod_hoodie',
            name: 'Sudadera Core Black',
            price: 4500, // 45.00 €
            quantity: 1,
          },
        ],
      };
      mockOrderDocs.set('ord_full_with_shipping', orderData);

      const returnReq = await createReturnRequest({
        orderId: 'ord_full_with_shipping',
        userId: 'user_full',
        items: orderData.items,
        reason: 'Cambio de opinión',
        userAuth: { uid: 'user_full', email: 'laura@example.com' },
      });

      const savedReturn = mockReturnDocs.get(returnReq.returnId);
      // Coste etiqueta a cargo del cliente (4.95 € = 495 céntimos)
      savedReturn.returnCostPolicy = 'customer';
      savedReturn.labelCost = 4.95;
      mockReturnDocs.set(returnReq.returnId, savedReturn);

      // (4500 productos + 395 envío original) - 495 etiqueta retorno = 4400 céntimos (44.00 €)
      const receiveResult = await receiveReturnAndRefund({
        returnId: returnReq.returnId,
        adminAuth: { email: 'admin@coruxstudio.com', admin: true },
      });

      expect(receiveResult.finalRefund).toBe(44.00);
      expect(mockCreatedRefunds).toHaveLength(1);
      expect(mockCreatedRefunds[0].amount).toBe(4400); // 4400 céntimos = 44.00 €
    });

    it('en devolución parcial de pedido multi-artículo, NO reembolsa el envío original y descuenta etiqueta', async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const orderData = {
        id: 'ord_partial_return',
        userOrderNumber: 2003,
        uid: 'user_partial',
        customerEmail: 'mario@example.com',
        customerName: 'Mario',
        status: 'delivered',
        shippingStatus: 'entregado',
        deliveredAt: twoDaysAgo,
        stripePaymentIntentId: 'pi_partial_return',
        stripeGrossAmountCents: 4895, // 3000 + 1500 + 395
        total: 4895,
        shippingCost: 395,
        items: [
          { id: 'it_1', productId: 'p1', name: 'Pantalón', price: 3000, quantity: 1 },
          { id: 'it_2', productId: 'p2', name: 'Gorra', price: 1500, quantity: 1 },
        ],
      };
      mockOrderDocs.set('ord_partial_return', orderData);

      // El usuario solo devuelve el pantalón (30.00 € = 3000 céntimos)
      const returnReq = await createReturnRequest({
        orderId: 'ord_partial_return',
        userId: 'user_partial',
        items: [orderData.items[0]],
        reason: 'No me convence la talla',
        userAuth: { uid: 'user_partial', email: 'mario@example.com' },
      });

      const savedReturn = mockReturnDocs.get(returnReq.returnId);
      savedReturn.returnCostPolicy = 'customer';
      savedReturn.labelCost = 4.95;
      mockReturnDocs.set(returnReq.returnId, savedReturn);

      // Parcial: 3000 prendas devueltas - 495 etiqueta retorno = 2505 céntimos (25.05 €)
      const receiveResult = await receiveReturnAndRefund({
        returnId: returnReq.returnId,
        adminAuth: { email: 'admin@coruxstudio.com', admin: true },
      });

      expect(receiveResult.finalRefund).toBe(25.05);
      expect(mockCreatedRefunds).toHaveLength(1);
      expect(mockCreatedRefunds[0].amount).toBe(2505); // 2505 céntimos
    });
  });
});
