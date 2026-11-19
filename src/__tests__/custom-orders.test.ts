/**
 * @file src/__tests__/custom-orders.test.ts
 * Suite Integral de Pruebas de Prendas por Encargo, Solicitud de Tallas y Blindaje de Stripe.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  validateCustomOrderInput,
  validateCustomOrderStatusTransition,
  CUSTOM_ORDER_STATUSES,
  CUSTOM_ORDER_TYPES,
  LEGAL_DESISTIMIENTO_NOTICE,
  LEGAL_SIZE_NOTICE,
  DATA_RETENTION_UNCONVERTED_MONTHS,
  DATA_RETENTION_PAID_YEARS,
} from '@/lib/validations/customOrders';
import {
  extractCustomOrderIdFromEvent,
  processCustomOrderPaymentWebhook,
} from '@/lib/stripe/customOrderFulfillment';

// Mock de Firebase Admin y Stripe
const mockCustomOrderDoc = {
  id: 'CO-TEST1234-ABCD',
  type: 'custom_tailored',
  customerName: 'Gabriel García',
  customerEmail: 'gabriel@example.com',
  customerPhone: '+34 600 000 000',
  productTitle: 'Pantalón Cargo Noxa Bespoke',
  size: '42',
  color: 'Negro Técnico',
  notes: 'Largo de pierna +3cm',
  status: 'presupuestada',
  quoteAmount: 145.0,
  quoteCurrency: 'EUR',
  quoteTimeframe: '10 días laborables',
  stripeSessionId: 'cs_test_mock_123',
};

const mockOrderCreated: Record<string, any> = {};
const mockCustomUpdated: Record<string, any> = {};

vi.mock('@/lib/firebase/admin', () => {
  return {
    adminDB: {
      collection: (colName: string) => ({
        doc: (docId: string) => ({
          get: vi.fn().mockResolvedValue({
            exists: colName === 'custom_orders' && docId === 'CO-TEST1234-ABCD',
            data: () => (colName === 'custom_orders' ? mockCustomOrderDoc : {}),
          }),
          set: vi.fn().mockImplementation((data) => {
            if (colName === 'orders') Object.assign(mockOrderCreated, data);
            return Promise.resolve();
          }),
          update: vi.fn().mockImplementation((data) => {
            if (colName === 'custom_orders') Object.assign(mockCustomUpdated, data);
            return Promise.resolve();
          }),
        }),
      }),
      runTransaction: vi.fn().mockImplementation(async (callback) => {
        const tx = {
          get: vi.fn().mockImplementation((ref) => {
            return Promise.resolve({
              exists: true,
              data: () => mockCustomOrderDoc,
            });
          }),
          set: vi.fn().mockImplementation((ref, data) => {
            if (data?.isCustomOrder) {
              Object.assign(mockOrderCreated, data);
            }
          }),
          update: vi.fn().mockImplementation((ref, data) => {
            Object.assign(mockCustomUpdated, data);
          }),
        };
        return await callback(tx);
      }),
    },
  };
});

vi.mock('@/lib/email/customOrderEmails', () => ({
  sendCustomOrderReceivedEmail: vi.fn().mockResolvedValue({ sent: true }),
  sendAdminNewCustomOrderEmail: vi.fn().mockResolvedValue({ sent: true }),
  sendCustomOrderQuoteEmail: vi.fn().mockResolvedValue({ sent: true }),
  sendCustomOrderPaidEmail: vi.fn().mockResolvedValue({ sent: true }),
  sendCustomOrderShippedEmail: vi.fn().mockResolvedValue({ sent: true }),
  sendCustomOrderCancelledEmail: vi.fn().mockResolvedValue({ sent: true }),
}));

describe('1. Validaciones y Blindaje Anti-Spam', () => {
  it('detecta y bloquea trampas honeypot anti-spam', () => {
    const result = validateCustomOrderInput({
      customerName: 'Bot User',
      customerEmail: 'bot@spam.com',
      productTitle: 'Sneaker',
      size: '42',
      consentPrivacy: true,
      website: 'http://spam-link.ru', // Honeypot activo
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('honeypot');
  });

  it('detecta envíos instantáneos automáticos de bots (< 1.2s)', () => {
    const result = validateCustomOrderInput({
      customerName: 'Bot Rápido',
      customerEmail: 'bot@spam.com',
      productTitle: 'Sneaker',
      size: '42',
      consentPrivacy: true,
      formStartedAt: Date.now() - 300, // solo 300ms
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('rápido');
  });

  it('valida campos obligatorios: nombre, email válido y talla', () => {
    const invalidResult = validateCustomOrderInput({
      customerName: '',
      customerEmail: 'no-es-un-email',
      productTitle: '',
      size: '',
      consentPrivacy: false,
    });

    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.errors.length).toBeGreaterThanOrEqual(4);
  });
});

describe('2. Aspectos Legales: Exclusión de Desistimiento (Art. 103.c TRLGDCU) vs Talla Estándar', () => {
  it('exige consentimiento expreso de exclusión de desistimiento para prendas a medida (custom_tailored)', () => {
    const withoutConsent = validateCustomOrderInput({
      type: 'custom_tailored',
      customerName: 'Cliente VIP',
      customerEmail: 'vip@example.com',
      productTitle: 'Abrigo a medida',
      size: 'L',
      consentPrivacy: true,
      consentDesistimiento: false, // Falta consentimiento de desistimiento
      formStartedAt: Date.now() - 3000,
    });

    expect(withoutConsent.valid).toBe(false);
    expect(withoutConsent.errors.some((e) => e.includes('desistimiento'))).toBe(true);

    const withConsent = validateCustomOrderInput({
      type: 'custom_tailored',
      customerName: 'Cliente VIP',
      customerEmail: 'vip@example.com',
      productTitle: 'Abrigo a medida',
      size: 'L',
      consentPrivacy: true,
      consentDesistimiento: true,
      formStartedAt: Date.now() - 3000,
    });

    expect(withConsent.valid).toBe(true);
    expect(withConsent.sanitized.consentDesistimiento).toBe(true);
  });

  it('permite solicitudes de reposición de talla de catálogo (size_request) sin exigir renuncia al desistimiento', () => {
    const sizeRequest = validateCustomOrderInput({
      type: 'size_request',
      customerName: 'Cliente Catálogo',
      customerEmail: 'catalogo@example.com',
      productTitle: 'Zapatilla Retro Runner',
      size: '43',
      consentPrivacy: true,
      consentDesistimiento: false, // NO se exige renuncia porque mantiene derecho de desistimiento de 14 días
      formStartedAt: Date.now() - 3000,
    });

    expect(sizeRequest.valid).toBe(true);
    expect(sizeRequest.sanitized.type).toBe('size_request');
  });

  it('define plazos de conservación transparentes (6 meses no convertidas, 5 años facturadas)', () => {
    expect(DATA_RETENTION_UNCONVERTED_MONTHS).toBe(6);
    expect(DATA_RETENTION_PAID_YEARS).toBe(5);
    expect(LEGAL_DESISTIMIENTO_NOTICE).toContain('103.c');
  });
});

describe('3. Máquina de Estados de Encargos', () => {
  it('permite transiciones legítimas del ciclo de vida del encargo', () => {
    expect(validateCustomOrderStatusTransition('nueva', 'en_revision').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('en_revision', 'presupuestada').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('presupuestada', 'pagada').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('pagada', 'en_produccion').allowed).toBe(true);
    expect(validateCustomOrderStatusTransition('en_produccion', 'enviada').allowed).toBe(true);
  });

  it('bloquea transiciones ilegítimas una vez confirmado el cobro o la expedición', () => {
    // No puede retroceder a nueva tras cobro
    expect(validateCustomOrderStatusTransition('pagada', 'nueva').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('en_produccion', 'presupuestada').allowed).toBe(false);
    // No puede cancelarse si ya está enviada
    expect(validateCustomOrderStatusTransition('enviada', 'cancelada').allowed).toBe(false);
  });

  it('bloquea taxativamente cualquier transición o modificación una vez que el encargo está cancelado (inmutable)', () => {
    expect(validateCustomOrderStatusTransition('cancelada', 'nueva').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'en_revision').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'presupuestada').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'pagada').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'en_produccion').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'enviada').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'cancelada').allowed).toBe(false);
    expect(validateCustomOrderStatusTransition('cancelada', 'en_revision').reason).toContain('inmutable');
  });
});

describe('4. Integración y Cumplimiento con Stripe (Sin Descuento de Stock)', () => {
  it('extrae el customOrderId desde metadata o client_reference_id', () => {
    const eventWithMetadata = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_123',
          metadata: { customOrderId: 'CO-9988-XYZ' },
        },
      },
    } as any;

    expect(extractCustomOrderIdFromEvent(eventWithMetadata)).toBe('CO-9988-XYZ');

    const eventWithClientRef = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_456',
          client_reference_id: 'CO-1122-ABC',
        },
      },
    } as any;

    expect(extractCustomOrderIdFromEvent(eventWithClientRef)).toBe('CO-1122-ABC');
  });

  it('procesa el pago, pasa el encargo a pagada y crea el pedido en orders sin restar stock', async () => {
    const mockStripeEvent = {
      id: 'evt_custom_paid_123',
      type: 'checkout.session.completed',
      created: 1700000000,
      data: {
        object: {
          id: 'cs_test_session_123',
          payment_intent: 'pi_test_custom_999',
          amount_total: 14500, // 145.00 EUR
          currency: 'eur',
          metadata: { customOrderId: 'CO-TEST1234-ABCD' },
        },
      },
    } as any;

    const mockStripe = {} as any;
    const result = await processCustomOrderPaymentWebhook(
      mockStripeEvent,
      'CO-TEST1234-ABCD',
      mockStripe
    );

    expect(result.isCustomOrder).toBe(true);
    expect(result.outcome).toBe('CUSTOM_ORDER_PAID_SUCCESS');
    expect(result.orderId).toBe('ORD-CO-TEST1234-ABCD');

    // Comprobación crítica: El pedido se crea con stockDeducted: false y stockReserved: false
    expect(mockOrderCreated).toMatchObject({
      isCustomOrder: true,
      customOrderId: 'CO-TEST1234-ABCD',
      status: 'PAID_VERIFIED',
      stockReserved: false,
      stockDeducted: false, // REGLA: la cantidad del producto no se resta del stock ya que es un encargo
      total: 145,
    });

    // Comprobación de actualización en custom_orders
    expect(mockCustomUpdated).toMatchObject({
      status: 'pagada',
      stripePaymentIntentId: 'pi_test_custom_999',
    });
  });

  it('el componente AdminCustomOrdersPage envía la cabecera Authorization con Bearer token', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const pageCode = fs.readFileSync(
      path.resolve(process.cwd(), 'app/[locale]/admin/custom-orders/page.jsx'),
      'utf-8'
    );

    // Debe contener el helper de obtención del token
    expect(pageCode).toContain('getAuthToken');
    expect(pageCode).toContain('Authorization: `Bearer ${token}`');
    // Debe esperar a que user !== undefined antes de disparar fetch
    expect(pageCode).toContain('if (user === undefined) return;');
    // Debe computar y mostrar las canceladas en las métricas
    expect(pageCode).toContain('cancelledCount');
    // Debe mostrar el bloqueo inmutable cuando el encargo está cancelado
    expect(pageCode).toContain('Encargo Cancelado — Expediente Inmutable');
    expect(pageCode).toContain('selectedOrder.status === "cancelada"');
  });
});
