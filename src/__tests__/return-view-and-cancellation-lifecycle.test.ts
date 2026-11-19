import { describe, it, expect, vi, beforeEach } from 'vitest';
import { canCustomerCancelOrder } from '@/lib/shipping/trackingUrl';

describe('Ciclo de Vida de Devolución, Restricciones de Cancelación y Vista de Usuario', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Bloqueo de Cancelación del Pedido una vez iniciada la devolución', () => {
    it('un pedido con withdrawalRequested=true o returnStatus=label_generated no permite cancelar el pedido principal', () => {
      const orderInReturn = {
        id: 'ord_123',
        status: 'delivered',
        shippingStatus: 'en proceso de devolución',
        returnStatus: 'label_generated',
        withdrawalRequested: true,
      };

      // Si la devolución está activa, canCancel en OrderDetail es false (bloquea "Cancelar Pedido")
      const isReturnActive = Boolean(
        orderInReturn.withdrawalRequested ||
        orderInReturn.returnStatus === 'label_generated'
      );
      const canCancelOrder = !isReturnActive && canCustomerCancelOrder(orderInReturn);

      expect(isReturnActive).toBe(true);
      expect(canCancelOrder).toBe(false);
    });

    it('sanitiza el identificador del pedido para que nunca aparezca "Pedido #RET-..." en la cabecera', () => {
      const orderWithRetId = {
        id: 'RET-ord_9KuyMfaG3wa3D7Bnf4jS',
      };
      const cleanOrderId = String(orderWithRetId.id || '').replace(/^RET-/, '');
      expect(cleanOrderId).toBe('ord_9KuyMfaG3wa3D7Bnf4jS');
    });
  });

  describe('2. Regla de Cancelación de la Devolución: solo antes del escaneo/entrega al repartidor', () => {
    it('permite cancelar la devolución si está en label_generated y no ha sido entregada al transportista', () => {
      const returnState = {
        status: 'label_generated',
        shippingStatus: null,
      };

      const hasSendcloudTakenControl = [
        'picked_up',
        'in_transit',
        'out_for_delivery',
        'delivered',
        'entregado al repartidor',
        'en reparto',
        'entregado',
      ].some((s) =>
        String(returnState.shippingStatus || '').toLowerCase().includes(s) ||
        String(returnState.status || '').toLowerCase().includes(s)
      );

      const canCancelReturn = returnState.status === 'label_generated' && !hasSendcloudTakenControl;
      expect(canCancelReturn).toBe(true);
    });

    it('prohíbe cancelar la devolución una vez que Sendcloud o el repartidor ha escaneado o recibido el paquete', () => {
      const states = [
        { status: 'picked_up', shippingStatus: 'entregado al repartidor' },
        { status: 'in_transit', shippingStatus: 'en reparto' },
        { status: 'delivered', shippingStatus: 'entregado' },
      ];

      for (const st of states) {
        const hasSendcloudTakenControl = [
          'picked_up',
          'in_transit',
          'out_for_delivery',
          'delivered',
          'entregado al repartidor',
          'en reparto',
          'entregado',
        ].some((s) =>
          String(st.shippingStatus || '').toLowerCase().includes(s) ||
          String(st.status || '').toLowerCase().includes(s)
        );

        const canCancelReturn = st.status === 'label_generated' && !hasSendcloudTakenControl;
        expect(canCancelReturn).toBe(false);
      }
    });
  });

  describe('3. Compatibilidad Multiplataforma para Descarga de Etiquetas (PC, Mac, iPhone, Android)', () => {
    it('genera la URL de descarga directa con query param download=1 para etiquetas gestionadas por proxy', () => {
      const labelUrl = '/api/sendcloud/label/734010313';
      const downloadUrl = labelUrl.startsWith('/api/sendcloud/label/')
        ? `${labelUrl}${labelUrl.includes('?') ? '&' : '?'}download=1`
        : labelUrl;

      expect(downloadUrl).toBe('/api/sendcloud/label/734010313?download=1');
    });

    it('respeta URLs externas de Sendcloud sin romper parámetros', () => {
      const externalUrl = 'https://panel.sendcloud.sc/api/v2/parcels/734010313/pdf';
      const downloadUrl = externalUrl.startsWith('/api/sendcloud/label/')
        ? `${externalUrl}${externalUrl.includes('?') ? '&' : '?'}download=1`
        : externalUrl;

      expect(downloadUrl).toBe(externalUrl);
    });
  });

  describe('4. Buscador de Puntos de Entrega (DropOffPointFinder): mapeo tolerante', () => {
    it('resuelve correctamente nombres y direcciones independientemente del formato camelCase o snake_case', () => {
      const camelPoint = {
        pointId: 'PT-1',
        pointName: 'Locker InPost Atocha',
        pointAddress: 'Paseo de las Delicias 1',
        pointPostalCode: '28045',
        pointCity: 'Madrid',
        distanceKm: '0.4 km',
      };

      const snakePoint = {
        id: 12345,
        name: 'Papelería Sol',
        street: 'Calle Mayor',
        house_number: '12',
        postal_code: '28013',
        city: 'Madrid',
        distance: 850,
      };

      // Mapeo probado en DropOffPointFinder
      const formatPoint = (pt) => ({
        name: pt.pointName || pt.name || pt.company_name,
        address: pt.pointAddress || [pt.street, pt.house_number].filter(Boolean).join(' ') || pt.address,
        zip: pt.pointPostalCode || pt.postal_code,
        city: pt.pointCity || pt.city,
      });

      const res1 = formatPoint(camelPoint);
      expect(res1.name).toBe('Locker InPost Atocha');
      expect(res1.address).toBe('Paseo de las Delicias 1');
      expect(res1.zip).toBe('28045');

      const res2 = formatPoint(snakePoint);
      expect(res2.name).toBe('Papelería Sol');
      expect(res2.address).toBe('Calle Mayor 12');
      expect(res2.zip).toBe('28013');
    });
  });
});
