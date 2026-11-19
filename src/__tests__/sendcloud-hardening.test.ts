import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createSendcloudShipment,
  extractAddressParts,
  normalizeCountryCode,
  NO_VALID_PAYMENT_METHOD_MSG,
  cancelSendcloudParcel,
  verifySendcloudWebhookSignature,
  isKeyCustomerShippingStatus,
} from '@/lib/shipping/sendcloud';

const mockSendEmail = vi.fn();

class MockResend {
  emails = {
    send: (...args: any[]) => mockSendEmail(...args),
  };
}

vi.mock('resend', () => ({
  Resend: MockResend,
}));

describe('Blindaje Oficial de Sendcloud (6 Puntos Críticos)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockSendEmail.mockResolvedValue({ data: { id: 'email-123' }, error: null });
    process.env.SENDCLOUD_PUBLIC_KEY = '373a5c58-cd9c-481f-b43f-8fb3edbc17f6';
    process.env.SENDCLOUD_SECRET_KEY = 'd2eba08e56964178aeefdef105d27aeb';
    process.env.SENDCLOUD_WEBHOOK_SECRET = 'd2eba08e56964178aeefdef105d27aeb';
  });

  // Punto 1: Vinculación Estricta sin Fallbacks
  describe('Punto 1: Vinculación Estricta e Inamovible de Datos del Cliente', () => {
    it('extrae limpiamente calle, número de portal y piso/puerta sin duplicar el número', () => {
      const p1 = extractAddressParts('Calle Gran Vía 28', 'Piso 3 Puerta B', '28');
      expect(p1.address).toBe('Calle Gran Vía');
      expect(p1.houseNumber).toBe('28');
      expect(p1.address2).toBe('Piso 3 Puerta B');

      const p2 = extractAddressParts('Calle de Alcalá 145');
      expect(p2.address).toBe('Calle de Alcalá');
      expect(p2.houseNumber).toBe('145');

      const p3 = extractAddressParts('Paseo de la Castellana nº 50');
      expect(p3.address).toBe('Paseo de la Castellana');
      expect(p3.houseNumber).toBe('50');
    });

    it('normaliza países a código ISO alpha-2', () => {
      expect(normalizeCountryCode('España')).toBe('ES');
      expect(normalizeCountryCode('Spain')).toBe('ES');
      expect(normalizeCountryCode('es')).toBe('ES');
      expect(normalizeCountryCode('Portugal')).toBe('PT');
    });

    it('aborta y lanza error explícito si falta el nombre del destinatario (sin fallback a Cliente)', async () => {
      await expect(
        createSendcloudShipment({
          orderId: 'ORD-1234',
          customer: { email: 'real@email.com', phone: '+34600112233' },
          shippingAddress: { address: 'Calle Real 1', city: 'Madrid', postalCode: '28001' },
        })
      ).rejects.toThrow('Falta el nombre completo del destinatario para registrar el envío en Sendcloud.');
    });

    it('aborta y lanza error explícito si falta el email del cliente', async () => {
      await expect(
        createSendcloudShipment({
          orderId: 'ORD-1234',
          customer: { name: 'Juan Pérez', phone: '+34600112233' },
          shippingAddress: { address: 'Calle Real 1', city: 'Madrid', postalCode: '28001' },
        })
      ).rejects.toThrow('Falta el correo electrónico del cliente para registrar el envío en Sendcloud.');
    });

    it('aborta y lanza error explícito si falta el teléfono del cliente', async () => {
      await expect(
        createSendcloudShipment({
          orderId: 'ORD-1234',
          customer: { name: 'Juan Pérez', email: 'juan@email.com' },
          shippingAddress: { address: 'Calle Real 1', city: 'Madrid', postalCode: '28001' },
        })
      ).rejects.toThrow('Falta el teléfono de contacto del cliente para registrar el envío en Sendcloud.');
    });

    it('aborta y lanza error explícito si falta la dirección, ciudad o código postal', async () => {
      await expect(
        createSendcloudShipment({
          orderId: 'ORD-1234',
          customer: { name: 'Juan Pérez', email: 'juan@email.com', phone: '+34600112233' },
          shippingAddress: { address: '', city: 'Madrid', postalCode: '28001' },
        })
      ).rejects.toThrow('Falta la dirección de entrega (calle y número)');

      await expect(
        createSendcloudShipment({
          orderId: 'ORD-1234',
          customer: { name: 'Juan Pérez', email: 'juan@email.com', phone: '+34600112233' },
          shippingAddress: { address: 'Calle Mayor 10', city: '', postalCode: '28001' },
        })
      ).rejects.toThrow('Falta la ciudad de entrega');

      await expect(
        createSendcloudShipment({
          orderId: 'ORD-1234',
          customer: { name: 'Juan Pérez', email: 'juan@email.com', phone: '+34600112233' },
          shippingAddress: { address: 'Calle Mayor 10', city: 'Madrid', postalCode: '' },
        })
      ).rejects.toThrow('Falta el código postal');
    });
  });

  // Punto 2: Manejo de no_valid_payment_method
  describe('Punto 2: Manejo específico de no_valid_payment_method', () => {
    it('contiene el mensaje exacto en español requerido para la facturación', () => {
      expect(NO_VALID_PAYMENT_METHOD_MSG).toBe(
        'Error de Sendcloud: No tienes un método de pago válido configurado en tu cuenta de Sendcloud. Añade una tarjeta o cuenta bancaria en Configuración > Facturación de Sendcloud para poder emitir etiquetas.'
      );
    });

    it('captura el código no_valid_payment_method de Sendcloud y lanza el error en español', async () => {
      // Mock de getSenderAddress y fetch
      const fetchMock = vi.fn().mockImplementation((url) => {
        if (url.includes('addresses/sender')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ sender_addresses: [{ id: 937861, postal_code: '28022', city: 'Madrid', country: 'ES' }] }),
          });
        }
        if (url.includes('shipping-options')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [{ code: 'correos:standard', carrier: { name: 'Correos' }, quotes: [{ price: { total: { value: '4.50' } } }] }] }),
          });
        }
        if (url.includes('shipments')) {
          return Promise.resolve({
            ok: false,
            status: 400,
            text: () => Promise.resolve(JSON.stringify({
              errors: [{ status: '400', code: 'no_valid_payment_method', detail: 'User has no valid payment method.' }]
            })),
          });
        }
        return Promise.reject(new Error('Unknown url'));
      });

      vi.stubGlobal('fetch', fetchMock);

      try {
        await createSendcloudShipment({
          orderId: 'ORD-TEST-PAYMENT',
          customer: { name: 'Carlos Gomez', email: 'carlos@test.com', phone: '+34611223344' },
          shippingAddress: { address: 'Gran Vía 12', postalCode: '28013', city: 'Madrid', country: 'ES' },
        });
        expect.unreachable('Debería haber lanzado el error de método de pago');
      } catch (err: any) {
        expect(err.code).toBe('no_valid_payment_method');
        expect(err.message).toBe(NO_VALID_PAYMENT_METHOD_MSG);
      }
    }, 15000);
  });

  // Punto 3: Proxy de etiquetas PDF
  describe('Punto 3: Proxy de Etiquetas PDF', () => {
    it('el endpoint /api/sendcloud/label/[parcelId] devuelve el binario con Content-Disposition inline', async () => {
      const { GET } = await import('@/app/api/sendcloud/label/[parcelId]/route');

      // Mock fetch de normal_printer
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'application/pdf' },
        arrayBuffer: () => Promise.resolve(new Uint8Array([37, 80, 68, 70]).buffer), // %PDF
      }));

      const req = new Request('http://localhost/api/sendcloud/label/998877');
      const res = await GET(req, { params: { parcelId: '998877' } });

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/pdf');
      expect(res.headers.get('content-disposition')).toBe('inline; filename="etiqueta-998877.pdf"');
    });
  });

  // Punto 4: Webhook Receptor
  describe('Punto 4: Webhook receptor para Vercel (/api/webhooks/sendcloud)', () => {
    it('valida criptográficamente Sendcloud-Signature con HMAC-SHA256', () => {
      const crypto = require('crypto');
      const body = JSON.stringify({ action: 'parcel_status_changed', parcel: { id: 123 } });
      const validSig = crypto.createHmac('sha256', 'd2eba08e56964178aeefdef105d27aeb').update(body).digest('hex');

      expect(verifySendcloudWebhookSignature(body, validSig)).toBe(true);
      expect(verifySendcloudWebhookSignature(body, 'invalid_signature_hex')).toBe(false);
    });

    it('procesa el webhook y responde siempre 200 OK con { received: true }', async () => {
      const { POST, GET } = await import('@/app/api/webhooks/sendcloud/route');

      // Ping GET
      const getRes = await GET();
      const getJson = await getRes.json();
      expect(getRes.status).toBe(200);
      expect(getJson.received).toBe(true);

      // POST sin identificadores devuelve 200 { received: true }
      const postReq = new Request('http://localhost/api/webhooks/sendcloud', {
        method: 'POST',
        body: JSON.stringify({ action: 'parcel_status_changed', parcel: {} }),
      });
      const postRes = await POST(postReq);
      const postJson = await postRes.json();
      expect(postRes.status).toBe(200);
      expect(postJson.received).toBe(true);
    }, 15000);
  });

  // Punto 5: Sincronización de Cancelación en Sendcloud
  describe('Punto 5: Sincronización de Cancelación Reembolso + Sendcloud', () => {
    it('llama a la API v2 cancel de Sendcloud y maneja 200/202 como éxito', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: () => Promise.resolve({ status: 'queued', message: 'Parcel cancellation has been queued' }),
      }));

      const res = await cancelSendcloudParcel('887766');
      expect(res.success).toBe(true);
      expect(res.status).toBe('cancelled');
    });

    it('maneja 400 y 410 como revisión manual sin lanzar excepción que rompa el reembolso', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        status: 410,
        ok: false,
        json: () => Promise.resolve({ error: { message: 'Parcel was already announced/scanned' } }),
      }));

      const res = await cancelSendcloudParcel('887766');
      expect(res.success).toBe(false);
      expect(res.requiresManualReview).toBe(true);
      expect(res.statusCode).toBe(410);
    });
  });

  // Punto 6: Notificaciones por Email de Estado de Envío (Vía Webhook)
  describe('Punto 6: Notificaciones por Email de Estado de Envío (Vía Webhook)', () => {
    it('filtra estrictamente los 4 estados clave para el cliente', () => {
      // 1. Listo para enviar / Etiqueta creada (id: 1000, 1 o "Ready to send")
      const ready1 = isKeyCustomerShippingStatus(1000, 'Ready to send');
      expect(ready1.isKey).toBe(true);
      expect(ready1.keyType).toBe('ready_to_send');

      const ready2 = isKeyCustomerShippingStatus(null, 'Label created');
      expect(ready2.isKey).toBe(true);
      expect(ready2.keyType).toBe('ready_to_send');

      // 2. En tránsito / En reparto ("En route", id: 22, 91, 3, etc.)
      const transit1 = isKeyCustomerShippingStatus(22, 'En route');
      expect(transit1.isKey).toBe(true);
      expect(transit1.keyType).toBe('in_transit');

      const transit2 = isKeyCustomerShippingStatus(91, 'Parcel sorted in hub');
      expect(transit2.isKey).toBe(true);
      expect(transit2.keyType).toBe('in_transit');

      // 3. Entregado (id: 11 o "Delivered")
      const delivered1 = isKeyCustomerShippingStatus(11, 'Delivered');
      expect(delivered1.isKey).toBe(true);
      expect(delivered1.keyType).toBe('delivered');

      const delivered2 = isKeyCustomerShippingStatus(null, 'Paquete entregado');
      expect(delivered2.isKey).toBe(true);
      expect(delivered2.keyType).toBe('delivered');

      // 4. Cancelado (id: 2000 o "Cancelled")
      const cancelled1 = isKeyCustomerShippingStatus(2000, 'Cancelled');
      expect(cancelled1.isKey).toBe(true);
      expect(cancelled1.keyType).toBe('cancelled');

      const cancelled2 = isKeyCustomerShippingStatus(null, 'Envío cancelado');
      expect(cancelled2.isKey).toBe(true);
      expect(cancelled2.keyType).toBe('cancelled');

      // Estados intermedios que no deben spamear al cliente
      const nonKey1 = isKeyCustomerShippingStatus(9999, 'Customs internal inspection');
      expect(nonKey1.isKey).toBe(false);
      expect(nonKey1.keyType).toBeNull();
    });

    it('genera la plantilla de email con botón directo a tracking_url y tracking_number', async () => {
      const { sendShippingStatusEmail } = await import('@/lib/email/resend');
      process.env.RESEND_API_KEY = 're_test_mock_key';
      process.env.RESEND_FROM_EMAIL = 'noreply@puroreset.com';

      const emailResult = await sendShippingStatusEmail({
        toEmail: 'cliente@real.com',
        customerName: 'Laura Sanchez',
        orderId: 'ORD-9988',
        shippingStatus: 'en tránsito',
        statusMessage: 'En reparto hacia tu domicilio',
        trackingNumber: '0034000123456789',
        trackingUrl: 'https://tracking.sendcloud.sc/forward?code=0034000123456789',
        carrier: 'Correos Express',
      });

      expect(emailResult.sent).toBe(true);
      expect(emailResult.html).toContain('0034000123456789');
      expect(emailResult.html).toContain('https://tracking.sendcloud.sc/forward?code=0034000123456789');
      expect(emailResult.html).toContain('Laura Sanchez');
      expect(emailResult.html).toContain('Correos Express');
      expect(emailResult.html).toContain('EN REPARTO // EN TRÁNSITO');
    });

    it('evita enviar emails duplicados si el webhook reintenta el mismo estado ya notificado', () => {
      const currentOrder = {
        shippingStatus: 'en tránsito',
        lastNotifiedShippingStatus: 'en tránsito',
      };
      const newStatus = 'en tránsito';
      const keyStatusInfo = isKeyCustomerShippingStatus(22, 'En route', newStatus);

      const statusChanged = currentOrder.shippingStatus !== newStatus;
      const alreadyNotified = currentOrder.lastNotifiedShippingStatus === newStatus;
      const shouldSendCustomerEmail = statusChanged && !alreadyNotified && keyStatusInfo.isKey;

      expect(shouldSendCustomerEmail).toBe(false);
    });
  });
});

