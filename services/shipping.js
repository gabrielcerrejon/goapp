/**
 * @file services/shipping.js
 * Servicio logístico unificado conectado al adaptador oficial de Sendcloud.
 *
 * REGLAS DE ARQUITECTURA:
 * - Cero direcciones, códigos postales, teléfonos o transportistas falsos/simulados en creación de envíos.
 * - La creación de envíos (`createShipment`) delega íntegramente en `createSendcloudShipment`,
 *   el cual valida las claves de Sendcloud mediante el Fail-Fast Env Guard.
 */

export {
  hasSendcloudTakenControl,
  canCustomerCancelOrder,
  isOrderDelivered,
  isUnstampedPost,
  getCarrierTrackingUrl,
  isOrderInReturn,
  canAdminCancelOrder,
  isProcessedWithOtherSendcloudApi,
} from '@/lib/shipping/trackingUrl';

export {
  SENDCLOUD_HOME_SHIPPING_OPTIONS,
  SENDCLOUD_PICKUP_SHIPPING_OPTIONS,
} from '@/config/store.config';

export const FREE_SHIPPING_THRESHOLD = 10000;

export const SHIPPING_RATES = {
  inpost_pudo: {
    id: 'inpost_pudo',
    name: 'Enviar a un punto InPost / Taquilla',
    carrier: 'InPost',
    carrierCode: 'inpost_es',
    price: 389,
    estimatedDays: '24 - 48 horas laborables',
    badge: 'Económico · Ecológico',
    isPickupPoint: true,
  },
  'inpost_es:service_point,national_c2c': {
    id: 'inpost_es:service_point,national_c2c',
    name: 'Enviar a un punto InPost / Taquilla',
    carrier: 'InPost',
    carrierCode: 'inpost_es',
    price: 389,
    estimatedDays: '24 - 48 horas laborables',
    badge: 'Económico · 24/7',
    isPickupPoint: true,
  },
  'correos:standard/service_point': {
    id: 'correos:standard/service_point',
    name: 'Correos Estándar en Oficina / Citypaq',
    carrier: 'Correos',
    carrierCode: 'correos',
    price: 389,
    estimatedDays: '48 - 72 horas laborables',
    badge: 'Oficina / Citypaq',
    isPickupPoint: true,
  },
  'correos:premium/service_point': {
    id: 'correos:premium/service_point',
    name: 'Correos Premium en Oficina / Citypaq',
    carrier: 'Correos',
    carrierCode: 'correos',
    price: 389,
    estimatedDays: '24 - 48 horas laborables',
    badge: 'Prioritario · Oficina',
    isPickupPoint: true,
  },
  'correos_express:paq24/service_point': {
    id: 'correos_express:paq24/service_point',
    name: 'Correos Express Paq24 en Puntos de Servicio',
    carrier: 'Correos Express',
    carrierCode: 'correos_express',
    price: 389,
    estimatedDays: '24 horas laborables',
    badge: 'Urgente 24h · Punto',
    isPickupPoint: true,
  },
  home_delivery: {
    id: 'home_delivery',
    name: 'Envío a tu casa (Correos Estándar)',
    carrier: 'Correos',
    carrierCode: 'correos',
    price: 399,
    estimatedDays: '48 - 72 horas laborables',
    badge: 'Directo a tu puerta',
    isPickupPoint: false,
  },
  'correos:standard': {
    id: 'correos:standard',
    name: 'Envío a tu casa (Correos Estándar)',
    carrier: 'Correos',
    carrierCode: 'correos',
    price: 399,
    estimatedDays: '48 - 72 horas laborables',
    badge: 'Estándar Oficial',
    isPickupPoint: false,
  },
  'correos:premium': {
    id: 'correos:premium',
    name: 'Envío a tu casa (Correos Premium)',
    carrier: 'Correos',
    carrierCode: 'correos',
    price: 399,
    estimatedDays: '24 - 48 horas laborables',
    badge: 'Prioritario',
    isPickupPoint: false,
  },
  'correos:light/domestic': {
    id: 'correos:light/domestic',
    name: 'Envío a tu casa (Correos Paq Ligero)',
    carrier: 'Correos',
    carrierCode: 'correos',
    price: 399,
    estimatedDays: '48 - 72 horas laborables',
    badge: 'Paq Ligero',
    isPickupPoint: false,
  },
  'correos_express:paq24': {
    id: 'correos_express:paq24',
    name: 'Envío a tu casa (Correos Express Paq24)',
    carrier: 'Correos Express',
    carrierCode: 'correos_express',
    price: 399,
    estimatedDays: '24 - 48 horas laborables',
    badge: 'Entrega Rápida',
    isPickupPoint: false,
  },
  'correos_express:epaq24': {
    id: 'correos_express:epaq24',
    name: 'Envío a tu casa (Correos Express ePaq24)',
    carrier: 'Correos Express',
    carrierCode: 'correos_express',
    price: 399,
    estimatedDays: '24 horas laborables',
    badge: 'ePaq 24h',
    isPickupPoint: false,
  },
  'correos_express:ecommerce': {
    id: 'correos_express:ecommerce',
    name: 'Envío a tu casa (Correos Express E-Commerce)',
    carrier: 'Correos Express',
    carrierCode: 'correos_express',
    price: 399,
    estimatedDays: '24 - 48 horas laborables',
    badge: 'E-Commerce',
    isPickupPoint: false,
  },
  'sendcloud:letter': {
    id: 'sendcloud:letter',
    name: 'Unstamped post',
    carrier: 'Sendcloud',
    carrierCode: 'sendcloud',
    price: 0,
    estimatedDays: '48 - 72 horas laborables',
    badge: 'Modo Prueba',
    isPickupPoint: false,
  },
};

/**
 * Calcula el coste de envío en céntimos en el backend (Zero-Trust) considerando el umbral de envío gratuito.
 */
export function calculateShippingCost(subtotalCents, method = 'home_delivery', customThreshold = null, explicitPrice = null) {
  const m = String(method || '').toLowerCase();
  if (m === 'sendcloud:letter' || m.includes('unstamped') || m.includes('letter')) {
    return 0;
  }

  const threshold =
    typeof customThreshold === 'number' && !isNaN(customThreshold) ? customThreshold : FREE_SHIPPING_THRESHOLD;

  if (threshold >= 0 && Number(subtotalCents || 0) >= threshold) {
    return 0;
  }
  if (typeof explicitPrice === 'number' && !isNaN(explicitPrice) && explicitPrice >= 0) {
    return Math.round(explicitPrice);
  }
  const rate = SHIPPING_RATES[method] || SHIPPING_RATES.home_delivery;
  return rate ? rate.price : 399;
}

/**
 * Consulta en cliente/servidor los métodos de envío dinámicos disponibles en la cuenta activa de Sendcloud.
 */
export async function getAvailableShippingMethods({ postalCode = '', country = 'ES', weightGrams = 500 } = {}) {
  const params = new URLSearchParams();
  if (postalCode) params.set('postalCode', postalCode);
  if (country) params.set('country', country);
  if (weightGrams) params.set('weight', String(weightGrams));

  const res = await fetch(`/api/shipping/methods?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Error consultando métodos de envío (${res.status})`);
  }

  const data = await res.json();
  return data.methods || [];
}

/**
 * Busca y lista puntos de entrega reales desde Sendcloud a través del endpoint `/api/shipping/inpost-points`.
 */
export async function getPickupPoints(postalCode, country = 'ES', city = '') {
  const cleanZip = String(postalCode || '').trim();
  if (!cleanZip) return [];

  const params = new URLSearchParams();
  params.set('postalCode', cleanZip);
  if (city) params.set('city', city);
  if (country) params.set('country', country);

  const res = await fetch(`/api/shipping/inpost-points?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Error buscando puntos de recogida (${res.status})`);
  }

  const data = await res.json();
  return Array.isArray(data.points) ? data.points : [];
}

export async function getShipmentTracking(trackingNumber, carrier = 'Sendcloud') {
  if (!trackingNumber) return null;

  return {
    trackingNumber,
    carrier,
    trackingUrl: getCarrierTrackingUrl(trackingNumber, carrier),
    lastUpdate: new Date().toISOString(),
  };
}

/**
 * Calcula la fecha estimada de entrega (ETA) en días laborables.
 */
export function calculateEstimatedDeliveryDate(createdAt, method = 'home_delivery') {
  const baseDate = createdAt
    ? new Date(createdAt?.seconds ? createdAt.seconds * 1000 : createdAt)
    : new Date();

  let businessDaysToAdd = method === 'inpost_pudo' ? 2 : 3;
  const targetDate = new Date(baseDate.getTime());

  while (businessDaysToAdd > 0) {
    targetDate.setDate(targetDate.getDate() + 1);
    const day = targetDate.getDay();
    if (day !== 0 && day !== 6) {
      businessDaysToAdd--;
    }
  }

  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];

  const weekday = dayNames[targetDate.getDay()];
  const day = targetDate.getDate();
  const month = monthNames[targetDate.getMonth()];
  const formattedText = `${weekday}, ${day} de ${month}`;

  return {
    iso: targetDate.toISOString(),
    formattedText,
    dateObj: targetDate,
  };
}
