/**
 * @file services/shipping.server.js
 * Adaptador de servidor para creación de envíos y emisión de etiquetas con Sendcloud.
 * Estrictamente server-side (Node.js runtime).
 */

import { createSendcloudShipment, getConfiguredShippingMethods } from '@/lib/shipping/sendcloud';

/**
 * Crea el envío oficial y genera la etiqueta en Sendcloud usando las claves activas del .env.
 * Lanza el error del Fail-Fast Env Guard si faltan las claves de Sendcloud.
 */
export async function createShipment(orderData) {
  const configured = await getConfiguredShippingMethods(orderData?.storeConfig);
  const rawMethodStr = String(orderData?.shippingMethod || '').toLowerCase();
  const isUnstamped =
    rawMethodStr === 'sendcloud:letter' ||
    rawMethodStr.includes('unstamped') ||
    rawMethodStr.includes('letter');
  const isPickup = Boolean(
    orderData?.pickupPoint ||
    rawMethodStr.includes('inpost') ||
    rawMethodStr.includes('service_point') ||
    rawMethodStr.includes('pudo')
  );

  const {
    orderId,
    customer = {},
    shippingAddress = null,
    pickupPoint = null,
    items = [],
    weightKg = null,
  } = orderData;

  const shippingMethod = isUnstamped
    ? 'sendcloud:letter'
    : isPickup
    ? configured.defaultPickupShippingMethod
    : configured.defaultHomeShippingMethod;

  const computedWeightKg =
    weightKg ||
    Math.max(
      0.2,
      (Array.isArray(items) ? items : []).reduce(
        (acc, item) => acc + (Number(item.weight) || 0.3) * (Number(item.quantity) || 1),
        0
      )
    );

  return await createSendcloudShipment({
    orderId,
    customer,
    shippingAddress,
    pickupPoint,
    shippingMethod,
    weightKg: computedWeightKg,
    items,
    orderData,
  });
}
