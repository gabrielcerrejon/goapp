import { describe, it, expect } from 'vitest';
import {
  hasSendcloudTakenControl,
  canCustomerCancelOrder,
  isOrderDelivered,
} from '@/lib/shipping/trackingUrl';

describe('Control de Cancelación y Devolución según Fases de Sendcloud', () => {
  describe('Fase 1: Preparando / Etiqueta creada (Status 1000 / Announced)', () => {
    it('Permite al usuario cancelar el pedido mientras no se ha entregado al transportista', () => {
      const orderPhase1 = {
        id: 'ORD-TEST-001',
        status: 'processing',
        shippingStatus: 'preparando',
        sendcloudStatusId: 1000,
        hasSendcloudTakenControl: false,
      };

      expect(hasSendcloudTakenControl(orderPhase1)).toBe(false);
      expect(canCustomerCancelOrder(orderPhase1)).toBe(true);
      expect(isOrderDelivered(orderPhase1)).toBe(false);
    });

    it('Permite cancelar en estado paid antes de la recogida', () => {
      const orderPaid = {
        id: 'ORD-TEST-002',
        status: 'paid',
        shippingStatus: 'label_created',
        sendcloudStatusId: 1,
      };

      expect(hasSendcloudTakenControl(orderPaid)).toBe(false);
      expect(canCustomerCancelOrder(orderPaid)).toBe(true);
      expect(isOrderDelivered(orderPaid)).toBe(false);
    });
  });

  describe('Fase 2: Enviado / Entregado al transportista (Status 3 / Handover / Shipped)', () => {
    it('BLOQUEA estrictamente la opción de cancelar al pasar a enviado / recogido', () => {
      const orderPhase2 = {
        id: 'ORD-TEST-003',
        status: 'shipped',
        shippingStatus: 'enviado',
        sendcloudStatusId: 3,
        shippedAt: { seconds: 1700000000 },
        hasSendcloudTakenControl: true,
      };

      expect(hasSendcloudTakenControl(orderPhase2)).toBe(true);
      expect(canCustomerCancelOrder(orderPhase2)).toBe(false);
      expect(isOrderDelivered(orderPhase2)).toBe(false);
    });

    it('Bloquea la cancelación si shippingStatus es "en camino" o "en tránsito"', () => {
      const orderEnCamino = {
        id: 'ORD-TEST-004',
        status: 'shipped',
        shippingStatus: 'en camino',
        sendcloudStatusId: 3,
      };

      expect(hasSendcloudTakenControl(orderEnCamino)).toBe(true);
      expect(canCustomerCancelOrder(orderEnCamino)).toBe(false);
      expect(isOrderDelivered(orderEnCamino)).toBe(false);
    });
  });

  describe('Fase 3: En tránsito / En reparto (Status 22, 62, 91)', () => {
    it('BLOQUEA la cancelación durante todo el trayecto y reparto domiciliario', () => {
      const orderPhase3 = {
        id: 'ORD-TEST-005',
        status: 'shipped',
        shippingStatus: 'en tránsito',
        sendcloudStatusId: 22,
        shippedAt: { seconds: 1700000000 },
        hasSendcloudTakenControl: true,
      };

      expect(hasSendcloudTakenControl(orderPhase3)).toBe(true);
      expect(canCustomerCancelOrder(orderPhase3)).toBe(false);
      expect(isOrderDelivered(orderPhase3)).toBe(false);
    });

    it('Bloquea la cancelación en punto de recogida / Locker (Status 12)', () => {
      const orderLocker = {
        id: 'ORD-TEST-006',
        status: 'shipped',
        shippingStatus: 'listo para recoger',
        sendcloudStatusId: 12,
      };

      expect(hasSendcloudTakenControl(orderLocker)).toBe(true);
      expect(canCustomerCancelOrder(orderLocker)).toBe(false);
      expect(isOrderDelivered(orderLocker)).toBe(false);
    });
  });

  describe('Fase 4: Entregado al cliente (Status 11 / Delivered)', () => {
    it('NO permite cancelar, pero ACTIVA el estado entregado para habilitar la devolución', () => {
      const orderPhase4 = {
        id: 'ORD-TEST-007',
        status: 'delivered',
        shippingStatus: 'entregado',
        sendcloudStatusId: 11,
        shippedAt: { seconds: 1700000000 },
        deliveredAt: { seconds: 1700005000 },
        hasSendcloudTakenControl: true,
      };

      // Cancelar sigue estrictamente prohibido
      expect(canCustomerCancelOrder(orderPhase4)).toBe(false);
      // Entregado pasa a ser TRUE -> esto desbloquea canWithdraw ("Solicitar Devolución")
      expect(isOrderDelivered(orderPhase4)).toBe(true);
    });
  });

  describe('Ciclo de vida secuencial del cliente', () => {
    it('Demuestra la transición exacta: Cancelable -> En reparto (No cancelable) -> Recibido (Devolución disponible)', () => {
      // 1. Pedido recién pagado
      const order = {
        id: 'ORD-LIFECYCLE',
        status: 'paid',
        shippingStatus: 'preparando',
      };
      expect(canCustomerCancelOrder(order)).toBe(true);
      expect(isOrderDelivered(order)).toBe(false);

      // 2. Webhook Fase 2 recibido (repartidor recoge el paquete)
      order.status = 'shipped';
      order.shippingStatus = 'enviado';
      order.sendcloudStatusId = 3;
      order.shippedAt = new Date().toISOString();
      order.hasSendcloudTakenControl = true;

      // El usuario YA NO puede cancelar
      expect(canCustomerCancelOrder(order)).toBe(false);
      // Tampoco puede devolver aún porque no lo ha recibido
      expect(isOrderDelivered(order)).toBe(false);

      // 3. Webhook Fase 3 recibido (en reparto hacia la dirección)
      order.shippingStatus = 'en tránsito';
      order.sendcloudStatusId = 22;
      expect(canCustomerCancelOrder(order)).toBe(false);
      expect(isOrderDelivered(order)).toBe(false);

      // 4. Webhook Fase 4 recibido (paquete entregado al cliente)
      order.status = 'delivered';
      order.shippingStatus = 'entregado';
      order.sendcloudStatusId = 11;
      order.deliveredAt = new Date().toISOString();

      // Ya no puede cancelar, pero AHORA sí puede devolverlo
      expect(canCustomerCancelOrder(order)).toBe(false);
      expect(isOrderDelivered(order)).toBe(true);
    });
  });
});
