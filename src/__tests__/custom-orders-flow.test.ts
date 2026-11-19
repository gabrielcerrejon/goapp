/**
 * @file src/__tests__/custom-orders-flow.test.ts
 * Suite Completa de Pruebas: Ciclo de Vida de Encargos, Tallas sin Stock, Cobro en Stripe y Envíos.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  validateCustomOrderInput,
  validateCustomOrderStatusTransition,
  CUSTOM_ORDER_STATUSES,
  CUSTOM_ORDER_TYPES,
} from '@/lib/validations/customOrders';
import {
  extractCustomOrderIdFromEvent,
  processCustomOrderPaymentWebhook,
} from '@/lib/stripe/customOrderFulfillment';
import {
  sendCustomOrderReceivedEmail,
  sendCustomOrderQuoteEmail,
  sendCustomOrderPaidEmail,
} from '@/lib/email/customOrderEmails';
import * as resendModule from '@/lib/email/resend';

vi.mock('@/lib/email/customOrderEmails', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/email/customOrderEmails')>();
  return {
    ...actual,
    sendCustomOrderPaidEmail: vi.fn().mockResolvedValue({ sent: true, id: 'mock_msg_paid' }),
  };
});

// Mocks en memoria para Firestore
const mockCustomOrders = new Map<string, any>();
const mockProcessedEvents = new Map<string, any>();
const mockOrders = new Map<string, any>();
const mockUsers = new Map<string, any>();

vi.mock('@/lib/firebase/admin', () => {
  const getDocSnap = (coll: string, id: string) => {
    let data: any = null;
    if (coll === 'custom_orders') data = mockCustomOrders.get(id);
    else if (coll === 'processed_stripe_events') data = mockProcessedEvents.get(id);
    else if (coll === 'orders') data = mockOrders.get(id);
    else if (coll === 'users') data = mockUsers.get(id);
    return {
      id,
      exists: Boolean(data),
      data: () => (data ? { ...data } : null),
    };
  };

  return {
    adminDB: {
      collection: (coll: string) => ({
        doc: (id: string) => ({
          id,
          get: vi.fn(async () => getDocSnap(coll, id)),
          set: vi.fn(async (d: any) => {
            if (coll === 'custom_orders') mockCustomOrders.set(id, d);
            else if (coll === 'processed_stripe_events') mockProcessedEvents.set(id, d);
            else if (coll === 'orders') mockOrders.set(id, d);
            else if (coll === 'users') mockUsers.set(id, d);
          }),
          update: vi.fn(async (d: any) => {
            const current = mockCustomOrders.get(id) || {};
            mockCustomOrders.set(id, { ...current, ...d });
          }),
        }),
        where: vi.fn((field: string, op: string, val: any) => ({
          limit: vi.fn((num: number) => ({
            get: vi.fn(async () => {
              const matched: any[] = [];
              if (coll === 'users' && field === 'email') {
                for (const [uid, u] of mockUsers.entries()) {
                  if (u.email === val) matched.push({ id: uid, data: () => u });
                }
              }
              return { empty: matched.length === 0, docs: matched };
            }),
          })),
        })),
      }),
      runTransaction: vi.fn(async (callback: any) => {
        const tx = {
          get: vi.fn(async (ref: any) => {
            const pathParts = ref?.id ? ref.id : 'unknown';
            // Detect collection
            if (mockCustomOrders.has(pathParts)) {
              return { exists: true, data: () => mockCustomOrders.get(pathParts) };
            }
            if (mockProcessedEvents.has(pathParts)) {
              return { exists: true, data: () => mockProcessedEvents.get(pathParts) };
            }
            return { exists: false, data: () => null };
          }),
          set: vi.fn((ref: any, data: any) => {
            const id = ref?.id || 'unknown';
            if (id.startsWith('CO-')) mockCustomOrders.set(id, data);
            else if (id.startsWith('ORD-')) mockOrders.set(id, data);
            else if (id.startsWith('evt_')) mockProcessedEvents.set(id, data);
          }),
          update: vi.fn((ref: any, data: any) => {
            const id = ref?.id || 'unknown';
            const cur = mockCustomOrders.get(id) || {};
            mockCustomOrders.set(id, { ...cur, ...data });
          }),
        };
        return await callback(tx);
      }),
    },
  };
});

describe('1. Validaciones y Aspectos Legales de Encargos (Art. 103.c TRLGDCU)', () => {
  it('valida correctamente un encargo a medida (custom_tailored) con aceptación de desistimiento', () => {
    const input = {
      type: 'custom_tailored',
      userId: 'usr_abc123',
      customerName: 'Elena Garcerán',
      customerEmail: 'elena@example.com',
      productTitle: 'Abrigo Sastrería Lana Virgen',
      size: 'EU 38',
      consentPrivacy: true,
      consentDesistimiento: true,
      formStartedAt: Date.now() - 3000,
    };

    const res = validateCustomOrderInput(input);
    expect(res.valid).toBe(true);
    expect(res.sanitized.userId).toBe('usr_abc123');
    expect(res.sanitized.type).toBe('custom_tailored');
    expect(res.sanitized.consentDesistimiento).toBe(true);
  });

  it('rechaza un encargo a medida si el usuario NO acepta la cláusula de exclusión de desistimiento', () => {
    const input = {
      type: 'custom_tailored',
      customerName: 'Elena Garcerán',
      customerEmail: 'elena@example.com',
      productTitle: 'Abrigo Sastrería',
      size: 'EU 38',
      consentPrivacy: true,
      consentDesistimiento: false, // NO ACEPTADO
      formStartedAt: Date.now() - 3000,
    };

    const res = validateCustomOrderInput(input);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('derecho de desistimiento'))).toBe(true);
  });

  it('permite una solicitud de talla estándar (size_request) sin exigir exclusión de desistimiento', () => {
    const input = {
      type: 'size_request',
      userId: 'usr_xyz789',
      customerName: 'Carlos M.',
      customerEmail: 'carlos@example.com',
      productTitle: 'Camiseta Básica Algodón Orgánico',
      size: 'XL',
      consentPrivacy: true,
      consentDesistimiento: false, // Permitido en talla estándar
      formStartedAt: Date.now() - 3000,
    };

    const res = validateCustomOrderInput(input);
    expect(res.valid).toBe(true);
    expect(res.sanitized.type).toBe('size_request');
  });

  it('bloquea envíos de bots que activan la trampa honeypot', () => {
    const input = {
      type: 'custom_tailored',
      customerName: 'Spam Bot',
      customerEmail: 'bot@spam.com',
      productTitle: 'Fake Product',
      size: 'M',
      consentPrivacy: true,
      website: 'http://spam-link.ru', // Trampa honeypot
    };

    const res = validateCustomOrderInput(input);
    expect(res.valid).toBe(false);
    expect(res.errors[0]).toContain('honeypot');
  });

  it('bloquea envíos instantáneos automáticos (< 1200 ms)', () => {
    const input = {
      type: 'size_request',
      customerName: 'Fast Bot',
      customerEmail: 'bot@fast.com',
      productTitle: 'Camisa',
      size: 'M',
      consentPrivacy: true,
      formStartedAt: Date.now() - 200, // Demasiado rápido
    };

    const res = validateCustomOrderInput(input);
    expect(res.valid).toBe(false);
    expect(res.errors[0]).toContain('rápido');
  });
});

describe('2. Máquina de Estados de Encargos', () => {
  it('permite transiciones válidas en el ciclo de vida', () => {
    expect(validateCustomOrderStatusTransition('nueva', 'en_revision').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('en_revision', 'presupuestada').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('presupuestada', 'pagada').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('pagada', 'en_produccion').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('en_produccion', 'enviada').allowed).toBe(true);
  });

  it('bloquea regresar a fase previa una vez que el encargo ya está pagado', () => {
    const res = validateCustomOrderStatusTransition('pagada', 'nueva');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('cobro confirmado');
  });

  it('bloquea cancelar un encargo que ya fue enviado', () => {
    const res = validateCustomOrderStatusTransition('enviada', 'cancelada');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('ya ha sido expedido');
  });
});

describe('3. Detección y Procesamiento del Webhook de Pago en Stripe', () => {
  beforeEach(() => {
    mockCustomOrders.clear();
    mockProcessedEvents.clear();
    mockOrders.clear();
    mockUsers.clear();
  });

  it('extrae correctamente el ID del encargo desde metadatos o client_reference_id', () => {
    const eventWithMeta: any = {
      data: {
        object: {
          metadata: { customOrderId: 'CO-TEST-1234' },
        },
      },
    };
    expect(extractCustomOrderIdFromEvent(eventWithMeta)).toBe('CO-TEST-1234');

    const eventWithRef: any = {
      data: {
        object: {
          client_reference_id: 'CO-REF-5678',
        },
      },
    };
    expect(extractCustomOrderIdFromEvent(eventWithRef)).toBe('CO-REF-5678');
  });

  it('procesa el pago atómicamente, asigna el userId, almacena la dirección y traslada a orders sin descontar stock', async () => {
    const customOrderId = 'CO-MOCK-999';

    // Estado inicial en custom_orders
    mockCustomOrders.set(customOrderId, {
      id: customOrderId,
      type: 'custom_tailored',
      userId: 'usr_premium_77',
      uid: 'usr_premium_77',
      customerName: 'Isabel V.',
      customerEmail: 'isabel@example.com',
      customerPhone: '+34600112233',
      productTitle: 'Blazer Corte Italiano',
      size: 'EU 40',
      status: 'presupuestada',
      quoteAmount: 240,
    });

    const stripeEvent: any = {
      id: 'evt_stripe_paid_001',
      type: 'checkout.session.completed',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: 'cs_test_session_999',
          payment_intent: 'pi_test_intent_999',
          amount_total: 24000,
          currency: 'eur',
          shipping_details: {
            name: 'Isabel V.',
            phone: '+34600112233',
            address: {
              line1: 'Calle Serrano 45',
              line2: '3º B',
              city: 'Madrid',
              postal_code: '28001',
              state: 'Madrid',
              country: 'ES',
            },
          },
          metadata: {
            customOrderId,
            userId: 'usr_premium_77',
          },
        },
      },
    };

    const result = await processCustomOrderPaymentWebhook(stripeEvent, customOrderId);
    expect(result.handled).toBe(true);
    expect(result.outcome).toBe('CUSTOM_ORDER_PAID_SUCCESS');
    expect(result.orderId).toBe('ORD-CO-MOCK-999');

    // Comprobar que custom_orders pasó a 'pagada' y tiene el relatedOrderId
    const updatedCustom = mockCustomOrders.get(customOrderId);
    expect(updatedCustom.status).toBe('pagada');
    expect(updatedCustom.relatedOrderId).toBe('ORD-CO-MOCK-999');
    expect(updatedCustom.userId).toBe('usr_premium_77');

    // Comprobar que el pedido formal fue creado en orders con todos los requisitos
    const createdOrder = mockOrders.get('ORD-CO-MOCK-999');
    expect(createdOrder).toBeDefined();
    expect(createdOrder.status).toBe('PAID_VERIFIED');
    expect(createdOrder.userId).toBe('usr_premium_77');
    expect(createdOrder.uid).toBe('usr_premium_77');
    expect(createdOrder.isCustomOrder).toBe(true);
    expect(createdOrder.total).toBe(240);
    // REGLA ESTRICTA DE INVENTARIO: No se resta stock
    expect(createdOrder.stockReserved).toBe(false);
    expect(createdOrder.stockDeducted).toBe(false);

    // Dirección de envío presente para Sendcloud
    expect(createdOrder.shippingAddress).toBeDefined();
  });

  it('garantiza idempotencia estricta rechazando eventos duplicados ya completados', async () => {
    const customOrderId = 'CO-MOCK-DUP';
    const eventId = 'evt_duplicate_002';

    mockCustomOrders.set(customOrderId, {
      id: customOrderId,
      status: 'pagada',
    });

    mockProcessedEvents.set(eventId, {
      eventId,
      status: 'COMPLETED',
      orderId: 'ORD-CO-MOCK-DUP',
    });

    const stripeEvent: any = {
      id: eventId,
      type: 'checkout.session.completed',
      created: 1234567,
      data: { object: {} },
    };

    const result = await processCustomOrderPaymentWebhook(stripeEvent, customOrderId);
    expect(result.outcome).toBe('ALREADY_COMPLETED');
    expect(result.orderId).toBe('ORD-CO-MOCK-DUP');
  });
});

describe('4. Plantillas de Correo con Resend y Notificaciones', () => {
  it('respeta las preferencias del usuario evitando envíos si notifications=false', async () => {
    const spyCheck = vi.spyOn(resendModule, 'shouldSendEmailToUser').mockResolvedValue(false);

    const emailRes = await sendCustomOrderReceivedEmail({
      toEmail: 'optout@example.com',
      customerName: 'Opted Out User',
      customOrder: { id: 'CO-OPT-1', productTitle: 'Test' },
    });

    expect(emailRes.sent).toBe(false);
    expect(emailRes.reason).toBe('user_disabled_notifications');

    spyCheck.mockRestore();
  });

  it('el correo de presupuesto confirmado genera los enlaces hacia el panel de usuario y hacia Stripe', async () => {
    const spyCheck = vi.spyOn(resendModule, 'shouldSendEmailToUser').mockResolvedValue(true);
    const spySend = vi.fn().mockResolvedValue({ data: { id: 'msg_resend_123' }, error: null });

    vi.spyOn(resendModule, 'getResendClient').mockReturnValue({
      resend: { emails: { send: spySend } } as any,
      fromEmail: 'atelier@puroreset.com',
    });

    await sendCustomOrderQuoteEmail({
      toEmail: 'cliente@example.com',
      customerName: 'Marcos P.',
      customOrder: {
        id: 'CO-QUOTE-001',
        productTitle: 'Pantalón Tiro Alto Personalizado',
        size: 'EU 42',
        type: 'custom_tailored',
      },
      quoteAmount: 180,
      quoteTimeframe: '10 días laborables',
      paymentUrl: 'https://checkout.stripe.com/pay/cs_test_mock',
      accountCustomOrdersUrl: 'https://puroreset.com/es-ES/account/custom-orders',
      locale: 'es-ES',
    });

    expect(spySend).toHaveBeenCalledTimes(1);
    const sentPayload = spySend.mock.calls[0][0];
    expect(sentPayload.subject).toContain('Hemos confirmado tu encargo #CO-QUOTE-001');
    expect(sentPayload.html).toContain('https://puroreset.com/es-ES/account/custom-orders');
    expect(sentPayload.html).toContain('https://checkout.stripe.com/pay/cs_test_mock');

    spyCheck.mockRestore();
  });
});
