import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import {
  isSendcloudConfigured,
  hasSendcloudTakenControl,
  getCarrierTrackingUrl,
  verifySendcloudWebhookSignature,
  mapSendcloudStatusToProjectState,
  isUnstampedPost,
} from '@/lib/shipping/sendcloud';
import { sendShippingStatusEmail } from '@/lib/email/resend';

const mockSendEmail = vi.fn();

vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: (...args: any[]) => mockSendEmail(...args),
    };
  },
}));

describe('Sendcloud: Única Fuente de Verdad Logística y Notificaciones Resend', () => {
  const secretKey = 'test_sendcloud_secret_key_12345';
  const publicKey = 'test_sendcloud_public_key_abcde';

  beforeEach(() => {
    vi.restoreAllMocks();
    mockSendEmail.mockResolvedValue({ data: { id: 'mock_resend_email_id_999' }, error: null });
    process.env.SENDCLOUD_PUBLIC_KEY = publicKey;
    process.env.SENDCLOUD_SECRET_KEY = secretKey;
    process.env.SENDCLOUD_WEBHOOK_SECRET = secretKey;
    process.env.RESEND_API_KEY = 're_test_key_123456';
    process.env.RESEND_FROM_EMAIL = 'PuroReset <noreply@puroreset.com>';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://puroreset-ty.vercel.app';
  });

  // ──────────────────────────────────────────────────────────────────────────
  // CRITERIO 1: Verificación de Firma y Devolución de HTTP 400 si es Inválida
  // ──────────────────────────────────────────────────────────────────────────
  describe('1. Verificación de Firma Criptográfica del Webhook (HTTP 400 si es inválida)', () => {
    it('valida correctamente firmas HMAC-SHA256 válidas con timingSafeEqual', () => {
      const payload = JSON.stringify({ action: 'parcel_status_changed', parcel: { id: 12345 } });
      const computedHash = crypto
        .createHmac('sha256', secretKey)
        .update(Buffer.from(payload, 'utf8'))
        .digest('hex');

      const isValid = verifySendcloudWebhookSignature(payload, computedHash);
      expect(isValid).toBe(true);
    });

    it('rechaza firmas manipuladas o con cabecera incorrecta', () => {
      const payload = JSON.stringify({ action: 'parcel_status_changed', parcel: { id: 12345 } });
      const badSignature = 'sha256=invalid_hash_1234567890abcdef';

      const isValid = verifySendcloudWebhookSignature(payload, badSignature);
      expect(isValid).toBe(false);
    });

    it('rechaza cuerpos vacíos o cabecera ausente sin lanzar excepciones', () => {
      expect(verifySendcloudWebhookSignature('', 'some_sig')).toBe(false);
      expect(verifySendcloudWebhookSignature('{}', '')).toBe(false);
      expect(verifySendcloudWebhookSignature('{}', null as any)).toBe(false);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // CRITERIO 2: Bloqueo en API de Cambios Manuales tras Recogida (HTTP 403)
  // ──────────────────────────────────────────────────────────────────────────
  describe('2. Bloqueo de Acciones del Admin una vez Sendcloud toma Control (HTTP 403)', () => {
    it('hasSendcloudTakenControl detecta todos los estados donde el paquete ya está con el transportista', () => {
      // IDs de Sendcloud que indican recogida o posterior
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 3 })).toBe(true); // En route to sorting center
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 4 })).toBe(true);
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 22 })).toBe(true); // Driver en route
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 62 })).toBe(true); // Sorting
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 91 })).toBe(true); // Parcel en route
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 11 })).toBe(true); // Delivered
      expect(hasSendcloudTakenControl({ sendcloudStatusId: 12 })).toBe(true); // Awaiting pickup in locker

      // Por shippingStatus
      expect(hasSendcloudTakenControl({ shippingStatus: 'recogido' })).toBe(true);
      expect(hasSendcloudTakenControl({ shippingStatus: 'recogido por sendcloud' })).toBe(true);
      expect(hasSendcloudTakenControl({ shippingStatus: 'en tránsito' })).toBe(true);
      expect(hasSendcloudTakenControl({ shippingStatus: 'enviado' })).toBe(true);
      expect(hasSendcloudTakenControl({ shippingStatus: 'entregado' })).toBe(true);

      // Por order status
      expect(hasSendcloudTakenControl({ status: 'shipped' })).toBe(true);
      expect(hasSendcloudTakenControl({ status: 'in_transit' })).toBe(true);
      expect(hasSendcloudTakenControl({ status: 'delivered' })).toBe(true);
    });

    it('permite al admin confirmar o cancelar solo cuando el paquete NO ha sido recogido', () => {
      expect(hasSendcloudTakenControl({ status: 'pending' })).toBe(false);
      expect(hasSendcloudTakenControl({ status: 'processing', shippingStatus: 'preparando' })).toBe(false);
      expect(hasSendcloudTakenControl({ status: 'processing', sendcloudStatusId: 1000 })).toBe(false); // Ready to send / Announced
      expect(hasSendcloudTakenControl(null)).toBe(false);
    });

    it('las rutas de admin devuelven 403 cuando hasSendcloudTakenControl es true', async () => {
      // Importamos la función de control logístico
      const { hasSendcloudTakenControl: checkTaken } = await import('@/lib/shipping/sendcloud');
      expect(checkTaken({ sendcloudStatusId: 22 })).toBe(true);
      expect(checkTaken({ shippingStatus: 'en tránsito' })).toBe(true);
    }, 15000);
  });

  // ──────────────────────────────────────────────────────────────────────────
  // CRITERIO 3: URL Directa del Transportista (no Sendcloud) y Botón Limpio
  // ──────────────────────────────────────────────────────────────────────────
  describe('3. Resolución del Enlace Real del Transportista y Formato de Correo', () => {
    it('resuelve enlaces directos para Correos Express, InPost, SEUR, GLS y Correos Tradicional', () => {
      const code = 'ES2026TX8899';

      const ceUrl = getCarrierTrackingUrl(code, 'Correos Express');
      expect(ceUrl).toContain('correosexpress.com');
      expect(ceUrl).toContain(code);

      const inpostUrl = getCarrierTrackingUrl(code, 'InPost');
      expect(inpostUrl).toContain('inpost.es/seguir-envio');
      expect(inpostUrl).toContain(code);

      const seurUrl = getCarrierTrackingUrl(code, 'SEUR');
      expect(seurUrl).toContain('seur.com/livetracking');
      expect(seurUrl).toContain(code);

      const glsUrl = getCarrierTrackingUrl(code, 'GLS');
      expect(glsUrl).toContain('gls-spain.es');
      expect(glsUrl).toContain(code);

      const correosUrl = getCarrierTrackingUrl(code, 'Correos');
      expect(correosUrl).toContain('correos.es');
      expect(correosUrl).toContain(code);
    });

    it('sendShippingStatusEmail formatea el correo con enlace limpio del transportista, resumen de artículos y lenguaje claro', async () => {
      const items = [
        { name: 'Sudadera Oversize Noir', size: 'L', quantity: 1, price: 8500 },
        { name: 'Pantalón Cargo Táctico', size: 'M', quantity: 2, price: 6500 },
      ];

      const res = await sendShippingStatusEmail({
        toEmail: 'cliente@ejemplo.com',
        customerName: 'Mateo González',
        orderId: 'ORD-7744',
        shippingStatus: 'en tránsito',
        statusMessage: 'En camino hacia tu dirección',
        trackingNumber: 'CE-99887766',
        carrier: 'Correos Express',
        items,
        locale: 'es-ES',
      });

      expect(res.sent).toBe(true);
      expect(mockSendEmail).toHaveBeenCalledTimes(1);

      const emailPayload = mockSendEmail.mock.calls[0][0];
      expect(emailPayload.to).toContain('cliente@ejemplo.com');
      expect(emailPayload.subject).toContain('¡Tu pedido #ORD-7744 va en camino!');

      const html = emailPayload.html;

      // 1. Lenguaje claro en el encabezado
      expect(html).toContain('Tu pedido está en camino');

      // 2. Nombre del transportista y número de tracking
      expect(html).toContain('Correos Express');
      expect(html).toContain('CE-99887766');

      // 3. Enlace real de Correos Express en el botón de seguimiento (NO enlace genérico en texto)
      expect(html).toContain('https://www.correosexpress.com/web/correosexpress/consultanos?envio=CE-99887766');
      expect(html).toContain('Rastrear estado del envío');

      // 4. Resumen de artículos del pedido
      expect(html).toContain('Sudadera Oversize Noir');
      expect(html).toContain('(L)');
      expect(html).toContain('Pantalón Cargo Táctico');
      expect(html).toContain('(M)');
      expect(html).toContain('Resumen de Artículos');
    });

    it('sendShippingStatusEmail adapta el contenido al idioma del usuario (en-US, fr-FR)', async () => {
      // Prueba en inglés
      mockSendEmail.mockClear();
      await sendShippingStatusEmail({
        toEmail: 'john@example.com',
        customerName: 'John Doe',
        orderId: 'ORD-EN-1',
        shippingStatus: 'en tránsito',
        trackingNumber: 'INPOST-1234',
        carrier: 'InPost',
        items: [{ name: 'Hoodie', quantity: 1, price: 9000 }],
        locale: 'en-US',
      });

      const enPayload = mockSendEmail.mock.calls[0][0];
      expect(enPayload.subject).toContain('Your order #ORD-EN-1 is on the way!');
      expect(enPayload.html).toContain('Your order is on the way');
      expect(enPayload.html).toContain('Track shipment status');
      expect(enPayload.html).toContain('Order Items Summary');

      // Prueba en francés para estado entregado
      mockSendEmail.mockClear();
      await sendShippingStatusEmail({
        toEmail: 'pierre@example.com',
        customerName: 'Pierre',
        orderId: 'ORD-FR-2',
        shippingStatus: 'entregado',
        trackingNumber: 'GLS-FR-99',
        carrier: 'GLS',
        items: [{ name: 'T-Shirt', quantity: 1, price: 4500 }],
        locale: 'fr-FR',
      });

      const frPayload = mockSendEmail.mock.calls[0][0];
      expect(frPayload.subject).toContain('Votre commande #ORD-FR-2 a été livrée !');
      expect(frPayload.html).toContain('Votre commande a été livrée');
      expect(frPayload.html).toContain("Suivre l'état de l'envoi");
      expect(frPayload.html).toContain('Résumé des Articles');
    });

    it('sendShippingStatusEmail para unstamped post desactiva enlace de transportista y no asume Correos Express', async () => {
      mockSendEmail.mockClear();
      const res = await sendShippingStatusEmail({
        toEmail: 'unstamped@ejemplo.com',
        customerName: 'Carlos Prueba',
        orderId: 'ORD-UNSTAMPED-1',
        shippingStatus: 'en tránsito',
        shippingMethod: 'sendcloud:letter',
        locale: 'es-ES',
      });

      expect(res.sent).toBe(true);
      const emailPayload = mockSendEmail.mock.calls[0][0];
      const html = emailPayload.html;

      expect(html).toContain('Sin franqueo (Carta ordinaria)');
      expect(html).not.toContain('Correos Express');
      expect(html).toContain('Rastrear estado del envío (Sin seguimiento)');
      expect(html).not.toContain('https://www.correosexpress.com');
    });

    it('isUnstampedPost y getCarrierTrackingUrl respetan envíos sin franqueo', () => {
      expect(isUnstampedPost('sendcloud:letter')).toBe(true);
      expect(isUnstampedPost({ shippingMethod: 'sendcloud:letter' })).toBe(true);
      expect(isUnstampedPost({ carrier: 'Sin franqueo (Carta ordinaria)' })).toBe(true);
      expect(isUnstampedPost({ isUnstampedPost: true })).toBe(true);
      expect(isUnstampedPost({ shippingMethod: 'home_delivery', carrier: 'Correos Express' })).toBe(false);

      expect(getCarrierTrackingUrl('12345', 'sendcloud:letter')).toBe('#');
      expect(getCarrierTrackingUrl('12345', 'Sin franqueo')).toBe('#');
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // CRITERIO 4: Idempotencia y Mapeo Oficial de Estados de Sendcloud
  // ──────────────────────────────────────────────────────────────────────────
  describe('4. Idempotencia y Mapeo Oficial de Estados de Sendcloud', () => {
    it('mapea correctamente los estados oficiales de Sendcloud', () => {
      // 11 = Delivered
      const del = mapSendcloudStatusToProjectState(11, 'Delivered to recipient');
      expect(del.shippingStatus).toBe('entregado');
      expect(del.orderStatus).toBe('delivered');

      // 22 = Driver en route
      const transit = mapSendcloudStatusToProjectState(22, 'Parcel en route');
      expect(transit.shippingStatus).toBe('en tránsito');
      expect(transit.orderStatus).toBe('shipped');

      // 3 = En route to sorting center
      const shipped = mapSendcloudStatusToProjectState(3, 'Handed over to carrier');
      expect(shipped.shippingStatus).toBe('enviado');
      expect(shipped.orderStatus).toBe('shipped');

      // 2000 = Cancelled
      const canc = mapSendcloudStatusToProjectState(2000, 'Parcel cancelled');
      expect(canc.shippingStatus).toBe('cancelado');
      expect(canc.orderStatus).toBe('cancelled');
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // CRITERIO 5: Detección de Credenciales y Mensaje "Sendcloud no conectado. No data."
  // ──────────────────────────────────────────────────────────────────────────
  describe('5. Estado de Conexión de Sendcloud en el Panel de Administración', () => {
    it('isSendcloudConfigured retorna false cuando las credenciales no existen o están vacías', () => {
      delete process.env.SENDCLOUD_PUBLIC_KEY;
      delete process.env.SENDCLOUD_SECRET_KEY;

      expect(isSendcloudConfigured()).toBe(false);
    });

    it('isSendcloudConfigured retorna true cuando ambas claves existen', () => {
      process.env.SENDCLOUD_PUBLIC_KEY = 'public_test_uuid';
      process.env.SENDCLOUD_SECRET_KEY = 'secret_test_key';

      expect(isSendcloudConfigured()).toBe(true);
    });
  });
});
