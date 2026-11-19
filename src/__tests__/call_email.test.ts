import { describe, it, expect, vi, beforeEach } from 'vitest';
import { call_email, buildEmailLayoutHtml } from '@/lib/email/resend';

vi.mock('resend', () => {
  return {
    Resend: class {
      emails = {
        send: vi.fn().mockResolvedValue({
          data: { id: 'mock_resend_email_id_123' },
          error: null,
        }),
      };
    },
  };
});

describe('Master Dispatcher call_email', () => {
  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test_key_123456';
    process.env.RESEND_FROM_EMAIL = 'PuroReset <noreply@puroreset.com>';
  });

  it('buildEmailLayoutHtml renders official Puro Reset logo and dynamic support info', () => {
    const contactInfo = {
      storeName: 'Puro Reset',
      contactEmail: 'soporte@puroreset.com',
      contactPhone: '+34 912 345 678',
      siteUrl: 'https://puroreset-ty.vercel.app',
    };

    const html = buildEmailLayoutHtml({
      badge: 'NUEVA ALTA // CUENTA ACTIVADA',
      title: '¡Te damos la bienvenida a Puro Reset!',
      contentHtml: '<p>Contenido de prueba</p>',
      contactInfo,
    });

    expect(html).toContain('puro-reset-emblem.webp');
    expect(html).toContain('CURATED STREETWEAR · BY NOXA');
    expect(html).toContain('soporte@puroreset.com');
    expect(html).toContain('+34 912 345 678');
    expect(html).toContain('La asistencia se puede hacer por teléfono al');
    expect(html).toContain('noreply');
  });

  it('call_email sends welcome email on user_registered event', async () => {
    const result = await call_email({
      event: 'user_registered',
      toEmail: 'nuevo.usuario@example.com',
      data: {
        customerName: 'Gabriel Cerrejón',
      },
    });

    expect(result.sent).toBe(true);
    expect(result.id).toBe('mock_resend_email_id_123');
    expect(result.html).toContain('Gabriel Cerrejón');
    expect(result.html).toContain('NUEVA ALTA // CUENTA ACTIVADA');
    expect(result.html).toContain('Explorar el Catálogo');
    expect(result.html).toContain('La asistencia se puede hacer por teléfono al');
  });

  it('call_email sends order confirmation email on order_placed event with order status link', async () => {
    const result = await call_email('order_placed', {
      toEmail: 'comprador@example.com',
      customerName: 'Cliente VIP',
      orderId: 'ORD-9841',
      items: [
        { name: 'Sudadera Boxy Acid Wash', quantity: 1, price: 65, size: 'L' },
        { name: 'Gorra Racing Performance', quantity: 2, price: 30 },
      ],
      subtotal: 125,
      shippingCost: 0,
      discount: 15,
      total: 110,
    });

    expect(result.sent).toBe(true);
    expect(result.id).toBe('mock_resend_email_id_123');
    expect(result.html).toContain('#ORD-9841');
    expect(result.html).toContain('Sudadera Boxy Acid Wash');
    expect(result.html).toContain('Talla: <strong>L</strong>');
    expect(result.html).toContain('Ver Estado de Mi Pedido');
    expect(result.html).toContain('orders?orderId=ORD-9841');
    expect(result.html).toContain('La asistencia se puede hacer por teléfono al');
  });

  it('call_email sends admin notification on admin_new_order event', async () => {
    const result = await call_email('admin_new_order', {
      toEmail: 'admin@puroreset.com',
      orderId: 'PR-2026-8941',
      customerName: 'Comprador Exclusivo',
      customerEmail: 'comprador@example.com',
      customerPhone: '+34 600 111 222',
      items: [
        { name: 'Pantalón Cargo Táctico', quantity: 1, price: 95, size: 'M', sku: 'PR-CARGO-01' },
      ],
      subtotal: 95,
      shippingCost: 0,
      total: 95,
      stripePaymentId: 'ch_test_12345678',
    });

    expect(result.sent).toBe(true);
    expect(result.id).toBe('mock_resend_email_id_123');
    expect(result.html).toContain('PR-2026-8941');
    expect(result.html).toContain('Comprador Exclusivo');
    expect(result.html).toContain('Pantalón Cargo Táctico');
    expect(result.html).toContain('PR-CARGO-01');
    expect(result.html).toContain('NOTIFICACIÓN INTERNA');
    expect(result.html).toContain('admin/orders?orderId=PR-2026-8941');
  });

  it('call_email sends review request on review_request event', async () => {
    const result = await call_email('review_request', {
      toEmail: 'cliente@example.com',
      customerName: 'Cliente Reseña',
      orderId: 'PR-2026-8941',
      carrier: 'InPost',
      items: [
        { name: 'Chaqueta Bomber Archive', quantity: 1, size: 'XL' },
      ],
      rewardCode: 'RESET-VIP-15',
    });

    expect(result.sent).toBe(true);
    expect(result.id).toBe('mock_resend_email_id_123');
    expect(result.html).toContain('PR-2026-8941');
    expect(result.html).toContain('Cliente Reseña');
    expect(result.html).toContain('Chaqueta Bomber Archive');
    expect(result.html).toContain('RESET-VIP-15');
    expect(result.html).toContain('reviews/new?orderId=PR-2026-8941');
    expect(result.html).toContain('rating=5');
  });

  it('call_email sends review template on shipping_status delivered', async () => {
    const result = await call_email('shipping_status', {
      toEmail: 'cliente@example.com',
      customerName: 'Cliente Entregado',
      orderId: 'ORD-777',
      shippingStatus: 'entregado',
      carrier: 'Correos Express',
      items: [
        { name: 'Sudadera Boxy Acid Wash', quantity: 1, size: 'L' },
      ],
    });

    expect(result.sent).toBe(true);
    expect(result.html).toContain('ORD-777');
    expect(result.html).toContain('Cliente Entregado');
    expect(result.html).toContain('reviews/new?orderId=ORD-777');
  });

  it('call_email rejects unknown events', async () => {
    await expect(
      call_email({
        event: 'evento_invalido',
        toEmail: 'test@example.com',
      })
    ).rejects.toThrow('Suceso desconocido o no implementado');
  });

  it('resolveGoogleImageUrl transforms Google Drive links and handles fallbacks properly', async () => {
    const { resolveGoogleImageUrl } = await import('@/lib/email/resend');

    // Google Drive share link
    const driveLink = 'https://drive.google.com/file/d/1A2B3C4D5E6F/view?usp=sharing';
    expect(resolveGoogleImageUrl(driveLink)).toBe('https://lh3.googleusercontent.com/d/1A2B3C4D5E6F');

    // Google Drive open?id= link
    const openIdLink = 'https://drive.google.com/open?id=XYZ987654';
    expect(resolveGoogleImageUrl(openIdLink)).toBe('https://lh3.googleusercontent.com/d/XYZ987654');

    // Relative path
    expect(resolveGoogleImageUrl('/brand/puro-reset-logo.png')).toBe(
      'https://puroreset-ty.vercel.app/brand/puro-reset-logo.png'
    );

    // Empty / null with custom fallback
    expect(resolveGoogleImageUrl(null, 'https://custom.com/fallback.png')).toBe(
      'https://custom.com/fallback.png'
    );
  });
});
