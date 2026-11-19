/**
 * @file src/__tests__/custom-order-checkout-and-quote-price.test.ts
 * Suite de Verificación Integral del Ciclo de Prendas por Encargo:
 * 1. El precio por defecto del encargo se toma automáticamente del producto a vender en catálogo.
 * 2. Se elimina el bloque manual de expedición/tracking del modal de administración.
 * 3. Al confirmar el encargo se genera el enlace oficial al checkout estándar (/checkout?customOrderId=...).
 * 4. El checkout reutiliza la pasarela y cálculos de la tienda (Sendcloud, Stripe, etc.) sin depender de la cesta.
 * 5. Al confirmarse el pago, el encargo pasa a estado 'pagada', se registra en 'orders' sin descontar stock físico del catálogo.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validateCustomOrderInput } from '@/lib/validations/customOrders';
import fs from 'fs';
import path from 'path';

// Mock dependencies for checkout pricing and fulfillment
const mockDocGet = vi.fn();
const mockDocUpdate = vi.fn().mockResolvedValue({});
const mockDocSet = vi.fn().mockResolvedValue({});
const mockTxGet = vi.fn();
const mockTxUpdate = vi.fn();
const mockTxSet = vi.fn();

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: vi.fn((colName) => ({
      doc: vi.fn((docId) => ({
        id: docId,
        get: mockDocGet,
        update: mockDocUpdate,
        set: mockDocSet,
        collection: vi.fn(() => ({
          get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
        })),
      })),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
    })),
    batch: vi.fn(() => ({
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue([]),
    })),
    runTransaction: vi.fn(async (callback) => {
      return await callback({
        get: mockTxGet,
        update: mockTxUpdate,
        set: mockTxSet,
      });
    }),
  },
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    paymentIntents: {
      retrieve: vi.fn().mockResolvedValue({
        id: 'pi_test_123',
        status: 'succeeded',
        amount: 3080,
        metadata: {},
      }),
    },
    checkout: {
      sessions: {
        retrieve: vi.fn().mockResolvedValue({
          id: 'cs_test_123',
          payment_status: 'paid',
        }),
      },
    },
  }),
}));

vi.mock('@/services/shipping.server', () => ({
  createShipment: vi.fn().mockResolvedValue({
    carrier: 'InPost',
    trackingNumber: 'INP-TEST-12345',
    trackingUrl: 'https://tracking.inpost.es/INP-TEST-12345',
  }),
}));

vi.mock('@/lib/email/resend', () => ({
  sendOrderConfirmationEmail: vi.fn().mockResolvedValue({ success: true }),
  sendAdminNewOrderEmail: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/lib/email/customOrderEmails', () => ({
  sendCustomOrderPaidEmail: vi.fn().mockResolvedValue({ sent: true }),
  sendCustomOrderQuoteEmail: vi.fn().mockResolvedValue({ sent: true }),
}));

vi.mock('@/lib/orders/deduplication', () => ({
  clearUserActiveCheckout: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/lib/cache/serverCache', () => ({
  CACHE_TAGS: { PRODUCTS: 'products', ORDERS: 'orders', STATS: 'stats' },
  invalidateCacheTags: vi.fn(),
}));

vi.mock('@/lib/stripe/metrics', () => ({
  invalidateStripeMetricsCache: vi.fn(),
}));

describe('1. Validación y Sanitización de Precio del Producto en Encargos', () => {
  it('preserva productPrice cuando se envía desde el formulario de solicitud', () => {
    const input = {
      productTitle: 'Camiseta Amy París',
      productId: 'prod_amy_paris_1',
      productPrice: 24.9,
      size: 'L',
      type: 'size_request',
      customerName: 'Gabriel Cerrejón',
      customerEmail: 'gabrielpromayo@gmail.com',
      consentPrivacy: true,
      termsAccepted: true,
    };

    const res = validateCustomOrderInput(input);
    expect(res.valid).toBe(true);
    expect(res.sanitized.productPrice).toBe(24.9);
    expect(res.sanitized.productTitle).toBe('Camiseta Amy París');
    expect(res.sanitized.size).toBe('L');
  });
});

describe('2. Interfaz de Administración de Encargos', () => {
  it('ha eliminado completamente el bloque manual de transporte y tracking del modal', () => {
    const adminPageContent = fs.readFileSync(
      path.join(process.cwd(), 'app/[locale]/admin/custom-orders/page.jsx'),
      'utf8'
    );

    expect(adminPageContent).not.toContain('Expedición y Entrega al Cliente');
    expect(adminPageContent).not.toContain('Marcar como Enviada y Enviar Tracking al Cliente');
    expect(adminPageContent).not.toContain('trackingCarrier');
    expect(adminPageContent).not.toContain('handleMarkShipped');
  });

  it('pre-rellena automáticamente el importe del presupuesto con el precio del producto', () => {
    const adminPageContent = fs.readFileSync(
      path.join(process.cwd(), 'app/[locale]/admin/custom-orders/page.jsx'),
      'utf8'
    );

    // Debe inicializar quoteAmount con productPrice si quoteAmount no está definido
    expect(adminPageContent).toContain('order.productPrice');
    expect(adminPageContent).toContain('setQuoteAmount(defaultAmount)');
  });

  it('incluye botón para copiar el enlace directo de checkout para el cliente', () => {
    const adminPageContent = fs.readFileSync(
      path.join(process.cwd(), 'app/[locale]/admin/custom-orders/page.jsx'),
      'utf8'
    );

    expect(adminPageContent).toContain('checkout?customOrderId=');
    expect(adminPageContent).toContain('Copiar Enlace de Checkout');
  });
});

describe('3. Cálculo Zero-Trust de Checkout con Prenda por Encargo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calcula los importes con el precio presupuestado del encargo y genera itemsSnapshot sin requerir cesta previa', async () => {
    const { computeZeroTrustCheckout } = await import('@/lib/stripe/checkoutPricing');

    // Mock doc del encargo
    mockDocGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        id: 'CO-TEST-8899',
        productTitle: 'Camiseta Amy París',
        productId: 'prod_amy_paris_1',
        quoteAmount: 24.9,
        size: 'L',
        status: 'presupuestada',
        type: 'size_request',
      }),
    });

    const result = await computeZeroTrustCheckout({
      uid: 'user_test_client_1',
      shippingMethod: 'inpost_pudo',
      customOrderId: 'CO-TEST-8899',
    });

    expect(result.subtotalCents).toBe(2490);
    expect(result.itemsSnapshot).toHaveLength(1);
    expect(result.itemsSnapshot[0].isCustomOrder).toBe(true);
    expect(result.itemsSnapshot[0].customOrderId).toBe('CO-TEST-8899');
    expect(result.itemsSnapshot[0].price).toBe(2490);
    expect(result.shippingCostCents).toBeGreaterThanOrEqual(0);
    expect(result.totalCents).toBe(result.subtotalCents + result.shippingCostCents);
  }, 15000);
});

describe('4. Cumplimiento de Pedido (Fulfillment) de Encargo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('actualiza el encargo a "pagada", crea el pedido sin restar stock del catálogo', async () => {
    const { fulfillOrder } = await import('@/lib/stripe/fulfillment');

    // Mock pedido existente
    mockDocGet.mockResolvedValue({
      exists: true,
      data: () => ({
        id: 'ORD-CO-TEST-8899',
        orderNumber: 'ORD-CO-TEST-8899',
        uid: 'user_test_client_1',
        status: 'pending_payment',
        isCustomOrder: true,
        customOrderId: 'CO-TEST-8899',
        items: [
          {
            productId: 'prod_amy_paris_1',
            name: 'Camiseta Amy París',
            quantity: 1,
            price: 2490,
            isCustomOrder: true,
          },
        ],
        subtotal: 2490,
        total: 2890,
      }),
    });

    mockTxGet.mockImplementation((ref) => {
      return Promise.resolve({
        exists: true,
        data: () => ({
          id: 'ORD-CO-TEST-8899',
          orderNumber: 'ORD-CO-TEST-8899',
          uid: 'user_test_client_1',
          status: 'pending_payment',
          isCustomOrder: true,
          customOrderId: 'CO-TEST-8899',
          items: [
            {
              productId: 'prod_amy_paris_1',
              name: 'Camiseta Amy París',
              quantity: 1,
              price: 2490,
              isCustomOrder: true,
            },
          ],
          subtotal: 2490,
          total: 2890,
        }),
      });
    });

    const result = await fulfillOrder({
      orderId: 'ORD-CO-TEST-8899',
      uid: 'user_test_client_1',
      metadata: {
        orderId: 'ORD-CO-TEST-8899',
        customOrderId: 'CO-TEST-8899',
        isCustomOrder: 'true',
      },
      paymentIntentId: 'pi_test_123',
    });

    expect(result).toBeDefined();
    expect(result.success).toBe(true);

    // Comprobar que en baseOrderUpdate: stockDeducted es false
    const updateCalls = mockTxUpdate.mock.calls;
    expect(updateCalls.length).toBeGreaterThanOrEqual(1);

    const orderUpdate = updateCalls.find((call) => call[1].status === 'paid');
    expect(orderUpdate).toBeDefined();
    expect(orderUpdate[1].stockDeducted).toBe(false);
    expect(orderUpdate[1].isCustomOrder).toBe(true);

    // Comprobar que el encargo custom_orders se actualizó a 'pagada'
    const customOrderUpdate = updateCalls.find((call) => call[1].status === 'pagada');
    expect(customOrderUpdate).toBeDefined();
    expect(customOrderUpdate[1].relatedOrderId).toBe('ORD-CO-TEST-8899');
  });
});

describe('5. Declaración de Props en Componentes de Pago', () => {
  it('declara customOrderId con valor por defecto null en StripeCheckoutForm y PaymentMethodSelector', () => {
    const scfContent = fs.readFileSync(
      path.join(process.cwd(), 'components/stripe/StripeCheckoutForm.jsx'),
      'utf8'
    );
    const pmsContent = fs.readFileSync(
      path.join(process.cwd(), 'components/checkout/PaymentMethodSelector.jsx'),
      'utf8'
    );

    expect(scfContent).toContain('customOrderId = null');
    expect(pmsContent).toContain('customOrderId = null');
  });
});

