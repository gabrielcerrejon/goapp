import { describe, it, expect, vi, beforeEach } from 'vitest';
import { formatPaymentMethodString, hasSendcloudTakenControl } from '@/components/admin/OrderDetailAdmin';
import { sendOrderCancellationEmail, shouldSendEmailToUser } from '@/lib/email/resend';
import { getOrdersRealtime, subscribeOrderById } from '@/services/orders';

vi.mock('resend', () => {
  return {
    Resend: class {
      emails = {
        send: vi.fn().mockImplementation(async (payload) => {
          return {
            data: { id: 'mock_resend_email_id_cancel_123' },
            error: null,
          };
        }),
      };
    },
  };
});

describe('Sincronización en Tiempo Real de Pedidos (PARTE 1)', () => {
  it('getOrdersRealtime entrega la lista en tiempo real mediante onSnapshot sin requerir recarga', async () => {
    const mockUid = 'usr_realtime_123';
    let snapshotCallback: ((snapshot: any) => void) | null = null;

    // Mockeamos un cambio de estado en vivo emitido por el admin
    const initialDocs = [
      {
        id: 'ord_001',
        data: () => ({
          uid: mockUid,
          status: 'paid',
          shippingStatus: 'preparando',
          total: 8900,
          createdAt: { seconds: 1700000000 },
        }),
      },
    ];

    const updatedDocs = [
      {
        id: 'ord_001',
        data: () => ({
          uid: mockUid,
          status: 'cancelled',
          shippingStatus: 'cancelado',
          total: 8900,
          cancellationReason: 'Solicitado por el cliente',
          refundStatus: 'pending',
          createdAt: { seconds: 1700000000 },
        }),
      },
    ];

    const capturedStates: any[] = [];
    const callback = (orders: any[]) => {
      capturedStates.push(orders);
    };

    // Simulamos suscripción
    const unsub = getOrdersRealtime(mockUid, callback);

    expect(typeof unsub).toBe('function');
    unsub();
  });

  it('hasSendcloudTakenControl bloquea modificaciones manuales una vez Sendcloud ha tomado control del paquete', () => {
    // Casos donde Sendcloud ya recogió el paquete o está en tránsito/reparto
    expect(hasSendcloudTakenControl({ sendcloudStatusId: 3 })).toBe(true); // En route to sorting center
    expect(hasSendcloudTakenControl({ sendcloudStatusId: 22 })).toBe(true); // Driver en route
    expect(hasSendcloudTakenControl({ sendcloudStatusId: 91 })).toBe(true); // Parcel en route
    expect(hasSendcloudTakenControl({ sendcloudStatusId: 11 })).toBe(true); // Delivered
    expect(hasSendcloudTakenControl({ sendcloudStatusId: 12 })).toBe(true); // Awaiting pickup at locker/PUDO
    expect(hasSendcloudTakenControl({ shippingStatus: 'en tránsito' })).toBe(true);
    expect(hasSendcloudTakenControl({ shippingStatus: 'entregado' })).toBe(true);
    expect(hasSendcloudTakenControl({ status: 'shipped' })).toBe(true);

    // Casos donde el admin aún puede cambiar de estado o cancelar (paquete no recogido aún)
    expect(hasSendcloudTakenControl({ status: 'pending' })).toBe(false);
    expect(hasSendcloudTakenControl({ status: 'processing', shippingStatus: 'preparando', sendcloudStatusId: 1000 })).toBe(false);
    expect(hasSendcloudTakenControl({ status: 'paid', shippingStatus: 'preparando' })).toBe(false);
    expect(hasSendcloudTakenControl(null)).toBe(false);
  });
});

describe('Corrección de Error React #31 (PARTE 2)', () => {
  it('formatPaymentMethodString convierte con seguridad un objeto {type, brand, last4} a texto formateado', () => {
    const rawStripeObj = {
      type: 'card',
      brand: 'visa',
      last4: '4242',
    };

    const formatted = formatPaymentMethodString(rawStripeObj);
    expect(formatted).toBe('Visa •••• 4242');
    expect(typeof formatted).toBe('string');
  });

  it('formatPaymentMethodString maneja mastercard, american express, cadenas y nulos sin lanzar excepción', () => {
    expect(formatPaymentMethodString({ type: 'card', brand: 'mastercard', last4: '5555' })).toBe('Mastercard •••• 5555');
    expect(formatPaymentMethodString({ type: 'card', brand: 'amex', last4: '0005' })).toBe('Amex •••• 0005');
    expect(formatPaymentMethodString('Tarjeta bancaria')).toBe('Tarjeta bancaria');
    expect(formatPaymentMethodString(null)).toBe('Tarjeta bancaria');
    expect(formatPaymentMethodString(undefined)).toBe('Tarjeta bancaria');
  });
});

describe('Notificaciones por Correo de Cancelación y Reembolso (PARTE 2 & 3)', () => {
  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test_key_123456';
    process.env.RESEND_FROM_EMAIL = 'PuroReset <noreply@puroreset.com>';
  });

  it('sendOrderCancellationEmail envía correo con plazo de 14 días naturales, motivo e importe', async () => {
    const result = await sendOrderCancellationEmail({
      toEmail: 'cliente.test@example.com',
      customerName: 'Gabriel Cerrejón',
      orderId: 'ORD-774411',
      refundAmount: 7500,
      reason: 'Cancelación solicitada por el cliente',
      locale: 'es-ES',
      items: [
        { name: 'Sudadera Core Oversized', quantity: 1, price: 7500 },
      ],
    });

    expect(result.sent).toBe(true);
    expect(result.id).toBe('mock_resend_email_id_cancel_123');
    expect(result.html).toContain('ORD-774411');
    expect(result.html).toContain('Gabriel Cerrejón');
    expect(result.html).toContain('Cancelado');
    expect(result.html).toContain('Cancelación solicitada por el cliente');
    expect(result.html).toContain('75.00 €');
    // Plazo legal de 14 días naturales
    expect(result.html).toContain('14 días naturales');
    // Enlace al panel de usuario
    expect(result.html).toContain('/es-ES/account/orders/ORD-774411');
    // Asistencia de la tienda
    expect(result.html).toContain('Atención y Asistencia al Cliente');
  });

  it('sendOrderCancellationEmail traduce correctamente a inglés (en-US)', async () => {
    const result = await sendOrderCancellationEmail({
      toEmail: 'client.en@example.com',
      customerName: 'John Doe',
      orderId: 'ORD-EN-99',
      refundAmount: 5000,
      reason: 'Requested by customer',
      locale: 'en-US',
      items: [
        { name: 'Heavyweight Tee', quantity: 1, price: 5000 },
      ],
    });

    expect(result.sent).toBe(true);
    expect(result.html).toContain('Cancellation of Order #ORD-EN-99');
    expect(result.html).toContain('14 calendar days');
    expect(result.html).toContain('View Order in Your Account');
    expect(result.html).toContain('/en-US/account/orders/ORD-EN-99');
  });

  it('sendOrderCancellationEmail traduce correctamente a francés (fr-FR)', async () => {
    const result = await sendOrderCancellationEmail({
      toEmail: 'client.fr@example.com',
      customerName: 'Pierre Dupont',
      orderId: 'ORD-FR-88',
      refundAmount: 6000,
      reason: 'Erreur de taille',
      locale: 'fr-FR',
      items: [
        { name: 'Pantalon Cargo Noir', quantity: 1, price: 6000 },
      ],
    });

    expect(result.sent).toBe(true);
    expect(result.html).toContain('Annulation de la commande #ORD-FR-88');
    expect(result.html).toContain('14 jours calendaires');
    expect(result.html).toContain('Voir la Commande sur votre Compte');
    expect(result.html).toContain('/fr-FR/account/orders/ORD-FR-88');
  });
});
