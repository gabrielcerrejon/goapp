/**
 * @file lib/shipping/trackingUrl.js
 * Generador universal y cliente-seguro de URLs oficiales de seguimiento y verificador de control logístico.
 * Totalmente desacoplado de dependencias del servidor (sin crypto, sin firebase-admin).
 */

/**
 * Determina de forma universal y cliente-segura si un pedido o método corresponde a envío sin franqueo (Unstamped Post / Carta ordinaria).
 * En envíos unstamped, no existe seguimiento telemático activo ni enlace a transportistas comerciales.
 * @param {object|string} data - Pedido, objeto con método/carrier, o string con el identificador del método.
 * @returns {boolean}
 */
export function isUnstampedPost(data) {
  if (!data) return false;
  if (typeof data === 'string') {
    const s = data.toLowerCase().trim();
    return s === 'sendcloud:letter' || s.includes('unstamped') || s.includes('sin franqueo') || s.includes('letter');
  }
  if (data.isUnstampedPost === true || data.isUnstamped === true) return true;
  const method = String(data.shippingMethod || data.service || data.shippingOptionCode || data.shippingRateId || '').toLowerCase();
  if (method === 'sendcloud:letter' || method.includes('unstamped') || method.includes('letter')) {
    return true;
  }
  const carrier = String(data.carrier || data.carrierName || '').toLowerCase();
  if (carrier.includes('unstamped') || carrier.includes('carta no franqueada') || carrier.includes('sin franqueo')) {
    return true;
  }
  return false;
}

export function getCarrierTrackingUrl(trackingNumber, carrier = 'Sendcloud') {
  if (!trackingNumber) return '#';
  const c = String(carrier || '').toLowerCase();
  if (isUnstampedPost(c)) return '#';

  const cleanTracking = encodeURIComponent(String(trackingNumber).trim());

  if (c.includes('correos express') || c.includes('correos_express')) {
    return `https://www.correosexpress.com/web/correosexpress/consultanos?envio=${cleanTracking}`;
  }
  if (c.includes('correos')) {
    return `https://www.correos.es/es/es/herramientas/localizador/envios?numero=${cleanTracking}`;
  }
  if (c.includes('inpost') || c.includes('mondial relay') || c.includes('punto pack')) {
    return `https://inpost.es/seguir-envio?tracking=${cleanTracking}`;
  }
  if (c.includes('seur') || c.includes('dpd')) {
    return `https://www.seur.com/livetracking/?tracking=${cleanTracking}`;
  }
  if (c.includes('gls')) {
    return `https://www.gls-spain.es/es/seguimiento-envios/?match=${cleanTracking}`;
  }
  return `https://tracking.sendcloud.sc/forward?code=${cleanTracking}`;
}

/**
 * Determina si Sendcloud ya ha tomado el control logístico del paquete (recogido, en tránsito, en reparto o entregado).
 * Cliente-seguro: evalúa puramente el objeto pedido sin dependencias del servidor.
 */
export function hasSendcloudTakenControl(orderData) {
  if (!orderData) return false;
  const statusId = Number(orderData.sendcloudStatusId ?? orderData.statusId);
  // Sendcloud status 2+ (handover, driver en route, delivered, etc.)
  if (
    Number.isFinite(statusId) &&
    [2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 15, 22, 62, 80, 91, 1002, 1337].includes(statusId)
  ) {
    return true;
  }
  const shipStatus = String(orderData.shippingStatus || '').toLowerCase().trim();
  if (
    [
      'recogido',
      'recogido por sendcloud',
      'enviado',
      'shipped',
      'en tránsito',
      'en transito',
      'in_transit',
      'en camino',
      'listo para recoger',
      'ready_for_pickup',
      'entregado',
      'delivered',
      'reparto',
      'out_for_delivery',
    ].includes(shipStatus) ||
    shipStatus.includes('camino') ||
    shipStatus.includes('reparto') ||
    shipStatus.includes('tránsito') ||
    shipStatus.includes('transito') ||
    shipStatus.includes('enviado')
  ) {
    return true;
  }
  const ordStatus = String(orderData.status || '').toLowerCase().trim();
  if (['shipped', 'in_transit', 'delivered', 'entregado'].includes(ordStatus)) {
    return true;
  }
  if (Boolean(orderData.shippedAt) || Boolean(orderData.deliveredAt) || orderData.hasSendcloudTakenControl === true) {
    return true;
  }
  return false;
}

/**
 * Determina si el cliente tiene habilitada la opción de cancelar el pedido.
 * La cancelación solo es viable mientras el pedido se encuentra en preparación (fase 1 o anterior)
 * y el transportista no ha tomado el control.
 * Una vez enviado (de Sendcloud fase 2 hasta entrega), el usuario NO tiene opción de cancelar.
 */
export function canCustomerCancelOrder(orderData) {
  if (!orderData) return false;
  const isCancelled =
    String(orderData.status || '').toLowerCase().includes('cancel') ||
    String(orderData.shippingStatus || '').toLowerCase().includes('cancel') ||
    orderData.payment?.status === 'canceled' ||
    orderData.payment?.status === 'refunded' ||
    Boolean(orderData.cancellationReason) ||
    Boolean(orderData.cancelledAt) ||
    Boolean(orderData.isCancelledDueToLogistics);

  if (isCancelled) return false;
  if (hasSendcloudTakenControl(orderData)) return false;

  const ordStatus = String(orderData.status || '').toLowerCase().trim();
  if (ordStatus === 'shipped' || ordStatus === 'delivered' || ordStatus === 'entregado') return false;

  return true;
}

/**
 * Determina si el pedido ya ha sido entregado al cliente (Sendcloud fase 4 / estado entregado).
 * Desbloquea la opción legal de devolución (14 días).
 */
export function isOrderDelivered(orderData) {
  if (!orderData) return false;
  const statusId = Number(orderData.sendcloudStatusId ?? orderData.statusId);
  if (statusId === 11) return true;
  if (Boolean(orderData.deliveredAt)) return true;
  const ordStatus = String(orderData.status || '').toLowerCase().trim();
  if (ordStatus === 'delivered' || ordStatus === 'entregado') return true;
  const shipStatus = String(orderData.shippingStatus || '').toLowerCase().trim();
  if (shipStatus === 'delivered' || shipStatus === 'entregado') return true;
  return false;
}

/**
 * Determina si un pedido se encuentra en un proceso activo de devolución.
 * Se considera activo si tiene solicitud de devolución (returnId, returnStatus, shippingStatus)
 * y no ha expirado, ni ha sido rechazada ni cancelada.
 * @param {object} order
 * @returns {boolean}
 */
export function isOrderInReturn(order) {
  if (!order) return false;
  const shipStatus = String(order.shippingStatus || '').toLowerCase().trim();
  if (shipStatus === 'en proceso de devolución' || shipStatus === 'en proceso de devolucion') {
    return true;
  }
  const retStatus = String(order.returnStatus || '').toLowerCase().trim();
  if (['label_generated', 'pending', 'approved_pending_payment', 'picked_up', 'received'].includes(retStatus)) {
    return true;
  }
  if (
    order.returnId &&
    retStatus !== 'expired' &&
    retStatus !== 'rejected' &&
    retStatus !== 'cancelled' &&
    retStatus !== 'refunded'
  ) {
    return true;
  }
  if (
    order.withdrawalRequested === true &&
    retStatus !== 'expired' &&
    retStatus !== 'rejected' &&
    retStatus !== 'cancelled' &&
    retStatus !== 'refunded'
  ) {
    return true;
  }
  return false;
}

/**
 * Determina si el administrador tiene la posibilidad de cancelar un pedido.
 * El administrador NO puede cancelar si:
 * - El pedido ya está cancelado o reembolsado.
 * - El paquete ya ha sido enviado/escaneado por el transportista (Sendcloud o estados logísticos avanzados).
 * - El pedido se encuentra en proceso de devolución.
 * @param {object} order
 * @returns {boolean}
 */
export function canAdminCancelOrder(order) {
  if (!order) return false;
  const s = String(order.status || '').toLowerCase().trim();
  const sh = String(order.shippingStatus || '').toLowerCase().trim();
  const ps = String(order.paymentStatus || order.payment?.status || '').toLowerCase().trim();

  // Ya cancelado o reembolsado
  if (
    s.includes('cancel') ||
    sh.includes('cancel') ||
    ps === 'canceled' ||
    s === 'refunded' ||
    s === 'reembolsado' ||
    ps === 'refunded' ||
    Boolean(order.cancellationReason) ||
    Boolean(order.cancelledAt)
  ) {
    return false;
  }

  // En proceso de devolución
  if (isOrderInReturn(order)) {
    return false;
  }

  // Si ya ha sido recogido o escaneado por el transportista
  if (hasSendcloudTakenControl(order)) {
    return false;
  }

  if (['shipped', 'in_transit', 'delivered', 'entregado', 'enviado', 'en_camino'].includes(s)) {
    return false;
  }
  if (['shipped', 'in_transit', 'delivered', 'entregado', 'enviado', 'en tránsito', 'en transito', 'en camino', 'en proceso de devolución', 'en proceso de devolucion'].includes(sh)) {
    return false;
  }

  return true;
}

/**
 * Determina si la etiqueta o el envío del pedido/devolución fue procesado con otra API de Sendcloud
 * o no tiene registro en la cuenta actualmente configurada en el sistema.
 * @param {object} data
 * @returns {boolean}
 */
export function isProcessedWithOtherSendcloudApi(data) {
  if (!data) return false;
  if (
    data.isDifferentSendcloudApi === true ||
    data.sendcloudApiMismatch === true ||
    data.processedWithOtherApi === true ||
    data.sendcloudLabelMissing === true ||
    data.isOrphanSendcloudParcel === true
  ) {
    return true;
  }
  const note = String(data.sendcloudApiNote || data.sendcloudNote || '').toLowerCase();
  if (note.includes('otra api') || note.includes('otra_api')) {
    return true;
  }
  return false;
}
