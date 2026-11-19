import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSendcloudReturnShipment } from '@/lib/shipping/sendcloudReturn';

describe('Validación de Carga Útil (Payload) de Retorno para Sendcloud API v3', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.SENDCLOUD_PUBLIC_KEY = 'mock_pub_key_123';
    process.env.SENDCLOUD_SECRET_KEY = 'mock_sec_key_456';
    vi.restoreAllMocks();
  });

  it('Construye /to_address con todos los campos requeridos por Sendcloud v3 (name, address_line_1, postal_code, city, country_code)', async () => {
    let capturedV3Body: any = null;

    global.fetch = vi.fn().mockImplementation(async (url: string, options: any) => {
      const urlStr = String(url);

      // 1. Mock de sender address
      if (urlStr.includes('/api/v2/user/addresses/sender')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sender_addresses: [
              {
                id: 937861,
                company_name: 'VAXUR',
                contact_name: 'Gabriel Cerrejón',
                email: 'gabriel.cerrejon06@gmail.com',
                telephone: '+34675245241',
                street: 'Calle De San Faustino',
                house_number: '90',
                postal_code: '28022',
                city: 'Madrid',
                country: 'ES',
              },
            ],
          }),
        };
      }

      // 2. Mock de shipping options
      if (urlStr.includes('/api/v3/shipping-options')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                code: 'sendcloud:letter',
                name: 'Unstamped letter',
                carrier: { code: 'sendcloud', name: 'Sendcloud' },
                quotes: [{ price: { total: { value: '0.00' } } }],
              },
            ],
          }),
        };
      }

      // 3. Mock de shipments v3
      if (urlStr.includes('/api/v3/shipments')) {
        capturedV3Body = JSON.parse(options.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              id: 'shipment_ret_123',
              carrier: { name: 'Sendcloud' },
              parcels: [
                {
                  id: 733985837,
                  tracking_number: 'RET-SCCWF3QC6KHM',
                  tracking_url: 'https://tracking.sendcloud.sc/forward?code=RET-SCCWF3QC6KHM',
                },
              ],
            },
          }),
        };
      }

      return {
        ok: false,
        status: 404,
        text: async () => 'Not found',
      };
    }) as any;

    const result = await createSendcloudReturnShipment({
      orderId: 'ORD-703006',
      returnId: 'RET-703006-01',
      customer: {
        name: 'Cliente Test Devolución',
        email: 'cliente@example.com',
        phone: '+34600000000',
        address: 'Calle Serrano',
        houseNumber: '10',
        postalCode: '28001',
        city: 'Madrid',
        country: 'ES',
      },
      items: [
        {
          name: 'Prenda prueba',
          quantity: 1,
          price: 29.99,
          sku: 'SKU-001',
        },
      ],
      weightKg: 0.3,
    });

    expect(result).toBeDefined();
    expect(result.parcelId).toBe('733985837');
    expect(result.trackingNumber).toBe('RET-SCCWF3QC6KHM');

    // Validar que capturedV3Body cumple estrictamente con el esquema de Sendcloud v3
    expect(capturedV3Body).toBeDefined();
    expect(capturedV3Body.to_address).toBeDefined();

    // Comprobación de los 5 campos exigidos por el error 400 de Sendcloud:
    expect(capturedV3Body.to_address.name).toBe('Gabriel Cerrejón');
    expect(capturedV3Body.to_address.address_line_1).toBe('Calle De San Faustino 90');
    expect(capturedV3Body.to_address.postal_code).toBe('28022');
    expect(capturedV3Body.to_address.city).toBe('Madrid');
    expect(capturedV3Body.to_address.country_code).toBe('ES');

    // Comprobación del origen (cliente):
    expect(capturedV3Body.from_address.name).toBe('Cliente Test Devolución');
    expect(capturedV3Body.from_address.address_line_1).toBe('Calle Serrano 10');
    expect(capturedV3Body.from_address.postal_code).toBe('28001');
    expect(capturedV3Body.from_address.city).toBe('Madrid');
    expect(capturedV3Body.from_address.country_code).toBe('ES');

    global.fetch = originalFetch;
  });

  it('Cuando el modo de prueba está desactivado, NO usa "sendcloud:letter" y selecciona "correos:standard" con la dirección de devolución configurada', async () => {
    let capturedV3Body: any = null;

    global.fetch = vi.fn().mockImplementation(async (url: string, options: any) => {
      const urlStr = String(url);

      if (urlStr.includes('/api/v2/user/addresses/sender')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sender_addresses: [
              {
                id: 937861,
                company_name: 'VAXUR',
                contact_name: 'Gabriel Cerrejón',
                email: 'gabriel.cerrejon06@gmail.com',
                telephone: '+34675245241',
                street: 'Calle De San Faustino',
                house_number: '90',
                postal_code: '28022',
                city: 'Madrid',
                country: 'ES',
              },
            ],
          }),
        };
      }

      if (urlStr.includes('/api/v3/shipping-options')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                code: 'sendcloud:letter',
                name: 'Unstamped letter',
                carrier: { code: 'sendcloud', name: 'Sendcloud' },
                quotes: [{ price: { total: { value: '0.00' } } }],
              },
              {
                code: 'correos:standard',
                name: 'Correos Estandar Entrega a Domicilio',
                carrier: { code: 'correos', name: 'Correos' },
                quotes: [{ price: { total: { value: '4.95' } } }],
              },
            ],
          }),
        };
      }

      if (urlStr.includes('/api/v3/shipments')) {
        capturedV3Body = JSON.parse(options.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              id: 'shipment_real_correos',
              carrier: { name: 'Correos' },
              parcels: [
                {
                  id: 99887766,
                  tracking_number: 'PQ4F6P0245678901234567A',
                  tracking_url: 'https://www.correos.es/es/es/herramientas/localizador/envios?numero=PQ4F6P0245678901234567A',
                },
              ],
            },
          }),
        };
      }

      return { ok: false, status: 404, text: async () => 'Not found' };
    }) as any;

    const result = await createSendcloudReturnShipment({
      orderId: 'ORD-CORREOS-001',
      returnId: 'RET-CORREOS-01',
      returnAddress: 'C/ ROBLE, 15, LOECHES, 28890, Madrid',
      customer: {
        name: 'Cliente Real',
        email: 'cliente.real@example.com',
        phone: '+34611223344',
        address: 'Paseo de la Castellana 50',
        postalCode: '28046',
        city: 'Madrid',
        country: 'ES',
      },
      items: [{ name: 'Sudadera Core', quantity: 1, price: 65.0 }],
      weightKg: 0.5,
    });

    expect(result).toBeDefined();
    expect(result.trackingNumber).toBe('PQ4F6P0245678901234567A');

    // Comprobar que ship_with usa correos:standard y NO unstamped / sendcloud:letter
    expect(capturedV3Body.ship_with.properties.shipping_option_code).toBe('correos:standard');

    // Comprobar que la dirección de destino es la dirección de devoluciones de la configuración
    expect(capturedV3Body.to_address.postal_code).toBe('28890');
    expect(capturedV3Body.to_address.address_line_1).toContain('ROBLE');
    expect(capturedV3Body.to_address.city).toBe('LOECHES');

    global.fetch = originalFetch;
  });
});
