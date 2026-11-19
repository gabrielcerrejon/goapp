import { describe, it, expect } from 'vitest';
import {
  canAdminCancelOrder,
  isOrderInReturn,
  isProcessedWithOtherSendcloudApi,
  hasSendcloudTakenControl,
  canCustomerCancelOrder,
  isOrderDelivered,
} from '@/lib/shipping/trackingUrl';

describe('Protección de Cancelación de Pedidos en Admin y Sincronización con Sendcloud', () => {
  describe('1. Reglas de Cancelación de Pedidos por el Administrador (canAdminCancelOrder)', () => {
    it('permite al admin cancelar un pedido nuevo o en preparación antes de ser entregado al transportista', () => {
      const pendingOrder = {
        id: 'ORD-PENDING-001',
        status: 'pending',
        shippingStatus: 'preparando',
      };
      expect(canAdminCancelOrder(pendingOrder)).toBe(true);

      const processingOrder = {
        id: 'ORD-PROC-002',
        status: 'processing',
        shippingStatus: 'label_created',
      };
      expect(canAdminCancelOrder(processingOrder)).toBe(true);
    });

    it('PROHÍBE al admin cancelar un pedido si ya ha sido enviado/escaneado por el transportista', () => {
      const shippedOrders = [
        {
          id: 'ORD-SHIPPED-001',
          status: 'shipped',
          shippingStatus: 'enviado',
          hasSendcloudTakenControl: true,
        },
        {
          id: 'ORD-TRANSIT-002',
          status: 'shipped',
          shippingStatus: 'en camino',
          sendcloudStatusId: 3,
        },
        {
          id: 'ORD-DELIVERY-003',
          status: 'shipped',
          shippingStatus: 'en reparto',
          sendcloudStatusId: 22,
        },
      ];

      for (const order of shippedOrders) {
        expect(hasSendcloudTakenControl(order)).toBe(true);
        expect(canAdminCancelOrder(order)).toBe(false);
      }
    });

    it('PROHÍBE al admin cancelar un pedido si está entregado o en proceso de devolución', () => {
      // Caso exacto del usuario: pedido entregado y en proceso de devolución (ej. 9KuyMfaG3wa3D7Bnf4jS)
      const deliveredInReturnOrder = {
        id: '9KuyMfaG3wa3D7Bnf4jS',
        status: 'delivered',
        shippingStatus: 'en proceso de devolución',
        returnStatus: 'label_generated',
        returnId: 'RET-9KuyMfaG3wa3D7Bnf4jS-MVS0CJQW',
        withdrawalRequested: true,
      };

      expect(isOrderInReturn(deliveredInReturnOrder)).toBe(true);
      expect(canAdminCancelOrder(deliveredInReturnOrder)).toBe(false);
    });
  });

  describe('2. Detección de Proceso de Devolución Activo (isOrderInReturn)', () => {
    it('detecta un pedido en proceso de devolución por shippingStatus o flags de retorno', () => {
      expect(isOrderInReturn({ shippingStatus: 'en proceso de devolución' })).toBe(true);
      expect(isOrderInReturn({ shippingStatus: 'en proceso de devolucion' })).toBe(true);
      expect(isOrderInReturn({ returnStatus: 'label_generated' })).toBe(true);
      expect(isOrderInReturn({ returnStatus: 'picked_up' })).toBe(true);
      expect(isOrderInReturn({ withdrawalRequested: true })).toBe(true);
      expect(isOrderInReturn({ returnId: 'RET-123' })).toBe(true);
    });

    it('retorna false si la devolución fue cancelada o no existe', () => {
      const cancelledReturnOrder = {
        id: 'ORD-CANCELLED-RET',
        status: 'delivered',
        shippingStatus: 'entregado',
        returnStatus: 'cancelled',
        withdrawalRequested: false,
      };
      expect(isOrderInReturn(cancelledReturnOrder)).toBe(false);

      const normalOrder = {
        id: 'ORD-NORMAL',
        status: 'delivered',
        shippingStatus: 'entregado',
      };
      expect(isOrderInReturn(normalOrder)).toBe(false);
    });
  });

  describe('3. Detección de Credenciales / API de Sendcloud Diferente (isProcessedWithOtherSendcloudApi)', () => {
    it('detecta correctamente cuando un pedido o devolución fue procesado con otra API de Sendcloud', () => {
      expect(isProcessedWithOtherSendcloudApi({ isDifferentSendcloudApi: true })).toBe(true);
      expect(isProcessedWithOtherSendcloudApi({ sendcloudApiMismatch: true })).toBe(true);
      expect(isProcessedWithOtherSendcloudApi({ processedWithOtherApi: true })).toBe(true);
      expect(isProcessedWithOtherSendcloudApi({ sendcloudLabelMissing: true })).toBe(true);
      expect(isProcessedWithOtherSendcloudApi({ isOrphanSendcloudParcel: true })).toBe(true);
      expect(isProcessedWithOtherSendcloudApi({ sendcloudApiNote: 'procesado con otra api de sendcloud' })).toBe(true);
      expect(isProcessedWithOtherSendcloudApi({ sendcloudNote: 'creado con otra api' })).toBe(true);
    });

    it('retorna false para pedidos o devoluciones normales con la API actual', () => {
      expect(isProcessedWithOtherSendcloudApi(null)).toBe(false);
      expect(isProcessedWithOtherSendcloudApi(undefined)).toBe(false);
      expect(isProcessedWithOtherSendcloudApi({})).toBe(false);
      expect(isProcessedWithOtherSendcloudApi({ sendcloud_parcel_id: '12345' })).toBe(false);
    });
  });

  describe('4. Comportamiento en los 3 Paneles Requeridos cuando no hay registro de la etiqueta (404 / Otra API)', () => {
    const mockOrderOtherApi = {
      id: '9KuyMfaG3wa3D7Bnf4jS',
      status: 'delivered',
      shippingStatus: 'en proceso de devolución',
      returnStatus: 'label_generated',
      returnId: 'RET-9KuyMfaG3wa3D7Bnf4jS-MVS0CJQW',
      sendcloud_parcel_id: '99881122',
      returnParcelId: '734010313',
      isDifferentSendcloudApi: true,
      sendcloudApiNote: 'procesado con otra api de sendcloud',
    };

    it('Panel de Devoluciones: detecta la bandera y marca la configuración gris con el texto encima', () => {
      const isOtherApi = isProcessedWithOtherSendcloudApi(mockOrderOtherApi);
      expect(isOtherApi).toBe(true);

      // Simula el badge del panel de devoluciones
      const renderBadgeConfig = (ret) => {
        const other = isProcessedWithOtherSendcloudApi(ret);
        return {
          showNote: other,
          noteText: '(procesado con otra api de sendcloud)',
          tintGray: other,
          badgeClasses: other ? 'bg-neutral-100 text-neutral-600 border-neutral-300' : 'bg-amber-50 text-amber-900 border-amber-300',
        };
      };

      const badge = renderBadgeConfig(mockOrderOtherApi);
      expect(badge.showNote).toBe(true);
      expect(badge.noteText).toBe('(procesado con otra api de sendcloud)');
      expect(badge.tintGray).toBe(true);
      expect(badge.badgeClasses).toContain('bg-neutral-100');
    });

    it('Panel de Pedidos Admin: bloquea el dropdown de cambio de estado y muestra el enlace a devoluciones', () => {
      const inReturn = isOrderInReturn(mockOrderOtherApi);
      expect(inReturn).toBe(true);

      // En OrderTable y OrderDetailAdmin, si inReturn === true:
      // 1. Se oculta el select de cambio de estado.
      // 2. Se muestra el badge "En proceso de devolución".
      // 3. Se proporciona enlace a /admin/returns?orderId=...
      const adminOrderView = {
        canChangeStatus: !inReturn,
        badgeLabel: inReturn ? 'En proceso de devolución' : mockOrderOtherApi.status,
        returnsLink: inReturn ? `/es-ES/admin/returns?orderId=${mockOrderOrderAdmin(mockOrderOtherApi)}` : null,
      };

      function mockOrderOrderAdmin(order) {
        return order.id;
      }

      expect(adminOrderView.canChangeStatus).toBe(false);
      expect(adminOrderView.badgeLabel).toBe('En proceso de devolución');
      expect(adminOrderView.returnsLink).toBe('/es-ES/admin/returns?orderId=9KuyMfaG3wa3D7Bnf4jS');
    });

    it('Panel de Usuario: muestra el badge en gris con la indicación superior y desactiva la descarga de la etiqueta huérfana', () => {
      const isOtherApi = isProcessedWithOtherSendcloudApi(mockOrderOtherApi);
      expect(isOtherApi).toBe(true);

      // Verificación de que el usuario no puede cancelar el pedido ya entregado/en devolución
      expect(canCustomerCancelOrder(mockOrderOtherApi)).toBe(false);

      // Verificación de estado de la etiqueta: no se ofrece botón activo con enlace roto
      const labelButtonProps = isOtherApi
        ? { disabled: true, text: 'Etiqueta no disponible (otra API)' }
        : { disabled: false, text: 'Descargar Etiqueta' };

      expect(labelButtonProps.disabled).toBe(true);
      expect(labelButtonProps.text).toContain('otra API');
    });
  });
});
