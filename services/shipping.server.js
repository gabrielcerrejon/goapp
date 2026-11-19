/**
 * @file services/shipping.server.js
 * Adaptador de servidor para entrega digital en YOU GOT THIS.
 * El sistema de envíos físicos y etiquetas ha sido deshabilitado.
 */

export async function createShipment(orderData = {}) {
  return {
    digitalDelivery: true,
    shippingDisabled: true,
    orderId: orderData?.orderId || null,
    carrier: 'digital',
    trackingNumber: null,
    trackingUrl: null,
    labelUrl: null,
    shippingLabelUrl: null,
    status: 'digital_activated',
  };
}

