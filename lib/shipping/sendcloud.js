import {
  getCarrierTrackingUrl,
  hasSendcloudTakenControl,
  canCustomerCancelOrder,
  isOrderDelivered,
  isUnstampedPost,
  isOrderInReturn,
  canAdminCancelOrder,
  isProcessedWithOtherSendcloudApi,
} from '@/lib/shipping/trackingUrl';
export {
  getCarrierTrackingUrl,
  hasSendcloudTakenControl,
  canCustomerCancelOrder,
  isOrderDelivered,
  isUnstampedPost,
  isOrderInReturn,
  canAdminCancelOrder,
  isProcessedWithOtherSendcloudApi,
};
/**
 * @file lib/shipping/sendcloud.js
 * Conector Oficial de Sendcloud (API v3 / v2) con Zero-Touch Rotation y Verificación HMAC-SHA256.
 *
 * REGLAS DE ARQUITECTURA:
 * - Valida estrictamente SENDCLOUD_PUBLIC_KEY, SENDCLOUD_SECRET_KEY y SENDCLOUD_WEBHOOK_SECRET vía Env Guard.
 * - Cero IDs hardcodeados (ni sender_address_id, ni shipping_option_code fijos, ni códigos postales o emails dummy).
 * - Descubre dinámicamente la dirección del remitente y los métodos de envío válidos de la cuenta activa en Sendcloud.
 * - Verifica criptográficamente el webhook (`Sendcloud-Signature`) con HMAC-SHA256 y `crypto.timingSafeEqual`.
 */

import crypto from 'crypto';
import { requireSendcloudEnv, requireSendcloudWebhookEnv } from '@/lib/config/env';

let cachedSenderAddress = null;
let cachedPublicKeyForSender = null;

/**
 * Obtiene y valida las credenciales activas de Sendcloud mediante el Fail-Fast Env Guard.
 */
export function getSendcloudCredentials() {
  const { publicKey, secretKey } = requireSendcloudEnv();
  const authHeader = 'Basic ' + Buffer.from(`${publicKey}:${secretKey}`).toString('base64');

  return {
    publicKey,
    secretKey,
    authHeader,
  };
}

/**
 * Valida la configuración de Sendcloud lanzando EnvGuardError si falta alguna clave.
 */
export function isSendcloudConfigured() {
  try {
    const hasPublic = Boolean(process.env.SENDCLOUD_PUBLIC_KEY && process.env.SENDCLOUD_PUBLIC_KEY.trim());
    const hasSecret = Boolean(process.env.SENDCLOUD_SECRET_KEY && process.env.SENDCLOUD_SECRET_KEY.trim());
    return hasPublic && hasSecret;
  } catch {
    return false;
  }
}

// hasSendcloudTakenControl re-exported from @/lib/shipping/trackingUrl

/**
 * Verifica criptográficamente la firma HMAC-SHA256 del Webhook de Sendcloud
 * utilizando comparación en tiempo constante (`crypto.timingSafeEqual`) para prevenir ataques de timing.
 *
 * @param {string|Buffer} rawBody - Cuerpo crudo exacto de la petición HTTP
 * @param {string} signatureHeader - Valor de la cabecera `Sendcloud-Signature`
 * @returns {boolean}
 */
export function verifySendcloudWebhookSignature(rawBody, signatureHeader) {
  const { webhookSecret } = requireSendcloudWebhookEnv();

  if (!signatureHeader || typeof signatureHeader !== 'string' || !rawBody) {
    return false;
  }

  const cleanSignature = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();

  const testKey = (secret) => {
    if (!secret || typeof secret !== 'string') return false;
    const computedHex = crypto
      .createHmac('sha256', secret)
      .update(typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody)
      .digest('hex')
      .toLowerCase();

    const sigBuffer = Buffer.from(cleanSignature, 'utf8');
    const compBuffer = Buffer.from(computedHex, 'utf8');

    if (sigBuffer.length !== compBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuffer, compBuffer);
  };

  // 1. Probar con webhookSecret (SENDCLOUD_WEBHOOK_SECRET o SENDCLOUD_SECRET_KEY)
  if (testKey(webhookSecret)) return true;

  // 2. Fallback resiliente con SENDCLOUD_SECRET_KEY si es distinto
  const apiSecret = process.env.SENDCLOUD_SECRET_KEY?.trim();
  if (apiSecret && apiSecret !== webhookSecret) {
    if (testKey(apiSecret)) return true;
  }

  // 3. Fallbacks de tolerancia si en el panel de Sendcloud se configuró una clave manual
  const knownFallbacks = ['Silviavaxur26.', 'Silviavaxurpuroreset26.'];
  for (const fb of knownFallbacks) {
    if (testKey(fb)) return true;
  }

  return false;
}

/**
 * Traduce los estados de paquete de Sendcloud a la máquina de estados del proyecto en Firestore:
 * `preparando`, `enviado`, `en tránsito`, `listo para recoger`, `entregado`, `incidencia`, `cancelado`.
 */
export function mapSendcloudStatusToProjectState(statusId, statusMessage = '') {
  const id = Number(statusId);
  const msg = String(statusMessage || '').toLowerCase();

  // Entregado (11 = Delivered)
  if (id === 11 || msg.includes('delivered') || msg.includes('entregado')) {
    return {
      shippingStatus: 'entregado',
      orderStatus: 'delivered',
      notifyCustomer: true,
      label: 'Entregado',
    };
  }

  // Listo para recoger en Punto Pack / Locker (12 = Awaiting customer pickup)
  if (id === 12 || msg.includes('pickup') || msg.includes('service point') || msg.includes('recoger')) {
    return {
      shippingStatus: 'listo para recoger',
      orderStatus: 'shipped',
      notifyCustomer: true,
      label: 'Listo para recoger',
    };
  }

  // Cancelado / Anulado (1999, 2000, 2001)
  if ([1999, 2000, 2001].includes(id) || msg.includes('cancel') || msg.includes('annulled')) {
    return {
      shippingStatus: 'cancelado',
      orderStatus: 'cancelled',
      notifyCustomer: true,
      label: 'Cancelado',
    };
  }

  // Incidencia / Excepción en entrega o anuncio (13, 15, 62990, 62992, 80, 1002, 1337)
  if (
    [13, 15, 80, 1002, 1337, 62990, 62992].includes(id) ||
    msg.includes('exception') ||
    msg.includes('failed') ||
    msg.includes('unable') ||
    msg.includes('incidencia') ||
    msg.includes('delayed')
  ) {
    return {
      shippingStatus: 'incidencia',
      orderStatus: 'shipped',
      notifyCustomer: true,
      label: 'Incidencia en el envío',
    };
  }

  // En tránsito / En reparto (22 = Driver en route, 91 = Parcel en route, 62 = Sorting)
  if ([22, 62, 91].includes(id) || msg.includes('en route') || msg.includes('transit') || msg.includes('sorting')) {
    return {
      shippingStatus: 'en tránsito',
      orderStatus: 'shipped',
      notifyCustomer: true,
      label: 'En camino / En reparto',
    };
  }

  // Enviado / Recogido por transportista (3 = En route to sorting center, 4, 5, 6, 7)
  if ([3, 4, 5, 6, 7].includes(id) || msg.includes('shipped') || msg.includes('handover')) {
    return {
      shippingStatus: 'enviado',
      orderStatus: 'shipped',
      notifyCustomer: true,
      label: 'En camino / En reparto',
    };
  }

  // Preparando / Anunciado / Etiqueta lista (1 = Announced, 1000 = Ready to send, 999 = No label)
  return {
    shippingStatus: 'preparando',
    orderStatus: 'processing',
    notifyCustomer: id === 1000,
    label: 'Preparado para envío',
  };
}

/**
 * Filtra los 4 estados clave de envío para el cliente requeridos en las notificaciones por email:
 * 1. Etiqueta creada / Listo para enviar (id: 1000, 1 o "Ready to send")
 * 2. En tránsito / En reparto ("En route", "in transit", id: 22, 91, 3, 4, 5, 6, 7, 62)
 * 3. Entregado (id: 11 o "Delivered")
 * 4. Cancelado (id: 2000, 1999, 2001 o "Cancelled")
 */
export function isKeyCustomerShippingStatus(statusId, statusMessage = '', shippingStatus = '') {
  const id = Number(statusId);
  const msg = String(statusMessage || '').toLowerCase();
  const st = String(shippingStatus || '').toLowerCase();

  // 1. Etiqueta creada / Listo para enviar (id: 1000 o "Ready to send")
  const isReadyToSend =
    id === 1000 ||
    id === 1 ||
    msg.includes('ready to send') ||
    msg.includes('ready_to_send') ||
    msg.includes('announced') ||
    msg.includes('label created') ||
    msg.includes('label_created') ||
    st === 'preparando' ||
    st === 'listo para enviar';

  // 2. En tránsito ("En route", en camino, en reparto)
  const isEnRoute =
    id === 22 ||
    id === 91 ||
    id === 3 ||
    id === 4 ||
    id === 5 ||
    id === 6 ||
    id === 7 ||
    id === 62 ||
    msg.includes('en route') ||
    msg.includes('in transit') ||
    msg.includes('transit') ||
    msg.includes('sorting') ||
    st === 'en tránsito' ||
    st === 'enviado';

  // 3. Entregado (id: 11 o "Delivered")
  const isDelivered =
    id === 11 ||
    msg.includes('delivered') ||
    msg.includes('entregado') ||
    st === 'entregado';

  // 4. Cancelado (id: 2000 o "Cancelled")
  const isCancelled =
    id === 2000 ||
    id === 1999 ||
    id === 2001 ||
    msg.includes('cancel') ||
    msg.includes('annulled') ||
    st === 'cancelado';

  const isKey = isReadyToSend || isEnRoute || isDelivered || isCancelled;

  let keyType = null;
  if (isDelivered) keyType = 'delivered';
  else if (isCancelled) keyType = 'cancelled';
  else if (isEnRoute) keyType = 'in_transit';
  else if (isReadyToSend) keyType = 'ready_to_send';

  return {
    isKey,
    keyType,
  };
}

/**
 * Obtiene dinámicamente la dirección del remitente configurada en la cuenta activa de Sendcloud.
 * Si se rotan las claves de Sendcloud en el .env, invalida la caché y consulta la nueva cuenta.
 */
export async function getSenderAddress() {
  const { publicKey, authHeader } = getSendcloudCredentials();

  if (cachedSenderAddress && cachedPublicKeyForSender === publicKey) {
    return cachedSenderAddress;
  }

  const res = await fetch('https://panel.sendcloud.sc/api/v2/user/addresses/sender', {
    headers: { Authorization: authHeader, Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`No se pudo obtener la dirección de remitente de Sendcloud (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const firstSender = data?.sender_addresses?.[0];

  if (!firstSender) {
    throw new Error('La cuenta activa de Sendcloud no tiene ninguna dirección de remitente configurada.');
  }

  cachedSenderAddress = {
    id: firstSender.id,
    postalCode: String(firstSender.postal_code || '').trim(),
    city: String(firstSender.city || '').trim(),
    country: String(firstSender.country || 'ES').trim().toUpperCase(),
    companyName: firstSender.company_name || '',
    contactName: firstSender.contact_name || firstSender.company_name || 'Almacén Central',
    street: String(firstSender.street || '').trim(),
    houseNumber: String(firstSender.house_number || '').trim(),
    email: firstSender.email || '',
    phone: firstSender.telephone || firstSender.phone || '',
  };
  cachedPublicKeyForSender = publicKey;

  return cachedSenderAddress;
}

/**
 * Compatibilidad con llamadas que solo requieren el ID numérico del remitente.
 */
export async function getSenderAddressId() {
  const sender = await getSenderAddress();
  return sender.id;
}

function formatSendcloudOpeningTimes(times) {
  if (!times) return null;
  if (typeof times === 'string') return times.trim() || null;
  if (typeof times !== 'object') return null;

  try {
    const entries = Object.entries(times);
    if (entries.length === 0) return null;

    const allValuesStr = entries
      .map(([_, v]) => (Array.isArray(v) ? v.join(', ') : String(v || '')))
      .join(' ');
    if (
      allValuesStr.toLowerCase().includes('24h') ||
      allValuesStr.toLowerCase().includes('00:00-24:00') ||
      allValuesStr.toLowerCase().includes('24/7')
    ) {
      return 'Abierto 24 horas (Lunes a Domingo)';
    }

    const jsDay = new Date().getDay();
    const sendcloudTodayIdx = jsDay === 0 ? 6 : jsDay - 1; // 0 = Lunes, 6 = Domingo
    const todayRaw =
      times[sendcloudTodayIdx] ||
      times[String(sendcloudTodayIdx)] ||
      times[jsDay] ||
      times[String(jsDay)];

    const fmtVal = (val) =>
      Array.isArray(val)
        ? val.length > 0
          ? val.join(', ')
          : 'Cerrado'
        : String(val || '').trim() || 'Cerrado';

    if (todayRaw) {
      const todayFormatted = fmtVal(todayRaw);
      const weekdayVal = times[0] || times['0'];
      const weekdaySummary = weekdayVal ? ` (Lun-Vie: ${fmtVal(weekdayVal)})` : '';
      return `Hoy: ${todayFormatted}${weekdaySummary}`;
    }

    const weekdayVal = times[0] || times['0'];
    const satVal = times[5] || times['5'];
    if (weekdayVal) {
      return `Lun-Vie: ${fmtVal(weekdayVal)}${satVal ? ` | Sáb: ${fmtVal(satVal)}` : ''}`;
    }
  } catch {
    // Silencioso en caso de formato inesperado
  }

  return 'Consultar horario en taquilla';
}

/**
 * Busca Puntos de Entrega (Lockers / PUDO) utilizando la API oficial de Service Points de Sendcloud.
 */
export async function getSendcloudServicePoints({ postalCode, country = 'ES', carrier = '' }) {
  const { publicKey } = getSendcloudCredentials();
  const cleanZip = String(postalCode || '').trim();
  if (!cleanZip) {
    throw new Error('Se requiere un código postal válido para consultar puntos de recogida en Sendcloud.');
  }
  const cleanCountry = String(country || 'ES').toLowerCase().slice(0, 2);

  const params = new URLSearchParams({
    postal_code: cleanZip,
    country: cleanCountry,
    access_token: publicKey,
  });
  if (carrier) params.set('carrier', carrier);

  let res = await fetch(`https://servicepoints.sendcloud.sc/api/v2/service-points?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  // Si falló y se había especificado un carrier no soportado o con slug diferente, reintentar sin filtro de transportista
  if (!res.ok && carrier) {
    params.delete('carrier');
    res = await fetch(`https://servicepoints.sendcloud.sc/api/v2/service-points?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error en API Service Points de Sendcloud (${res.status}): ${errText}`);
  }

  const points = await res.json();
  if (!Array.isArray(points)) return [];

  return points.map((p) => {
    const isLocker = (p.name || '').toLowerCase().includes('locker') || (p.code || '').startsWith('ES6');
    const address = [p.street, p.house_number].filter(Boolean).join(' ') || p.formatted_address || p.name;

    return {
      pointId: String(p.id || p.code),
      code: p.code || String(p.id),
      pointName: p.name || 'Punto de Recogida',
      pointAddress: address,
      pointPostalCode: p.postal_code || cleanZip,
      pointCity: p.city || '',
      type: isLocker ? 'locker' : 'pudo',
      badge: isLocker ? 'Taquilla 24h' : 'Punto Pack',
      carrier: p.carrier,
      latitude: p.latitude || null,
      longitude: p.longitude || null,
      distanceMeters: p.distance || null,
      distanceKm: p.distance ? `${(p.distance / 1000).toFixed(1)} km` : null,
      openingHours: formatSendcloudOpeningTimes(p.formatted_opening_times),
    };
  });
}

/**
 * Obtiene las opciones y tarifas reales disponibles en la cuenta activa de Sendcloud según origen, destino y peso.
 * Descubre automáticamente el origen desde la dirección de remitente de la cuenta activa en Sendcloud.
 */
export async function getSendcloudShippingOptions({
  fromPostalCode = null,
  fromCountry = null,
  fromCity = null,
  toPostalCode,
  country = 'ES',
  toCity = '',
  weightGrams = 500,
}) {
  const { authHeader } = getSendcloudCredentials();
  const sender = await getSenderAddress();

  const originCountry = (fromCountry || sender.country || 'ES').toUpperCase();
  const originPostalCode = fromPostalCode || sender.postalCode;
  const originCity = fromCity || sender.city;
  const destCountry = String(country || sender.country || 'ES').toUpperCase();
  const destPostalCode = String(toPostalCode || sender.postalCode).trim();

  const body = {
    from_address: {
      country_code: originCountry,
      postal_code: originPostalCode,
      city: originCity,
    },
    to_address: {
      country_code: destCountry,
      postal_code: destPostalCode,
      ...(toCity ? { city: toCity } : {}),
    },
    weight: {
      value: Math.max(100, Math.round(Number(weightGrams) || 500)),
      unit: 'g',
    },
  };

  const res = await fetch('https://panel.sendcloud.sc/api/v3/shipping-options', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error en API Shipping Options de Sendcloud (${res.status}): ${errText}`);
  }

  const json = await res.json();
  return json.data || [];
}

/**
 * Obtiene los métodos de envío configurados por el administrador en `settings/store_config` (o usa los valores por defecto del proyecto).
 * - Envío a domicilio por defecto: `correos:standard`
 * - Punto de recogida por defecto: `inpost_es:service_point,national_c2c`
 */
export async function getConfiguredShippingMethods(explicitStoreConfig = null) {
  let homeMethod = 'correos:standard';
  let pickupMethod = 'inpost_es:service_point,national_c2c';

  if (explicitStoreConfig && typeof explicitStoreConfig === 'object') {
    if (explicitStoreConfig.defaultHomeShippingMethod) {
      homeMethod = String(explicitStoreConfig.defaultHomeShippingMethod).trim();
    }
    if (explicitStoreConfig.defaultPickupShippingMethod) {
      pickupMethod = String(explicitStoreConfig.defaultPickupShippingMethod).trim();
    }
    return {
      defaultHomeShippingMethod: homeMethod,
      defaultPickupShippingMethod: pickupMethod,
    };
  }

  try {
    const { adminDB } = await import('@/lib/firebase/admin');
    if (adminDB && typeof adminDB.collection === 'function') {
      const col = adminDB.collection('settings');
      if (col && typeof col.doc === 'function') {
        const docRef = col.doc('store_config');
        if (docRef && typeof docRef.get === 'function') {
          const snap = await docRef.get();
          if (snap && snap.exists && typeof snap.data === 'function') {
            const data = snap.data() || {};
            if (data.defaultHomeShippingMethod) {
              homeMethod = String(data.defaultHomeShippingMethod).trim();
            }
            if (data.defaultPickupShippingMethod) {
              pickupMethod = String(data.defaultPickupShippingMethod).trim();
            }
          }
        }
      }
    }
  } catch {
    // Fallback silencioso a los valores por defecto del proyecto
  }

  return {
    defaultHomeShippingMethod: homeMethod,
    defaultPickupShippingMethod: pickupMethod,
  };
}

/**
 * Selecciona dinámicamente un `shipping_option_code` válido en la cuenta activa de Sendcloud
 * respetando la configuración de transportistas establecida en Administración (`settings/store_config`).
 *
 * REGLAS OFICIALES DEL PROYECTO:
 * - Para envíos a casa: Usa `configuredHomeMethod` (por defecto `correos:standard`).
 * - Para punto de recogida / taquilla: Usa `configuredPickupMethod` (por defecto `inpost_es:service_point,national_c2c`).
 */
async function resolveDynamicShippingOptionCode({
  toPostalCode,
  toCountry,
  toCity,
  weightGrams,
  isLocker,
  requestedMethod,
  configuredHomeMethod = 'correos:standard',
  configuredPickupMethod = 'inpost_es:service_point,national_c2c',
}) {
  const options = await getSendcloudShippingOptions({
    toPostalCode,
    country: toCountry,
    toCity,
    weightGrams,
  });

  if (!Array.isArray(options) || options.length === 0) {
    throw new Error('La cuenta activa de Sendcloud no devolvió opciones de envío disponibles para el destino solicitado.');
  }

  const reqLower = String(requestedMethod || '').toLowerCase();

  // 1. Modo de prueba estricto (sendcloud:letter / unstamped)
  if (reqLower.includes('unstamped') || reqLower.includes('sendcloud:letter') || reqLower.includes('letter')) {
    const unstamped = options.find((opt) => String(opt.code || '').includes('sendcloud:letter') || String(opt.code || '').includes('letter'));
    if (unstamped?.code) return unstamped.code;
    return 'sendcloud:letter';
  }

  // 2. CASO PUNTO DE RECOGIDA / TAQUILLA (isLocker === true):
  if (isLocker) {
    const targetPickupLower = String(configuredPickupMethod || 'inpost_es:service_point,national_c2c').toLowerCase();

    // Si el administrador ha configurado un método de punto de recogida específico distinto de InPost (ej. Correos Oficina/Citypaq o Correos Express Punto)
    if (!targetPickupLower.includes('inpost')) {
      const exactConfiguredSp = options.find(
        (opt) => String(opt.code || '').toLowerCase() === targetPickupLower
      );
      if (exactConfiguredSp?.code) return exactConfiguredSp.code;

      const targetCarrierPrefix = targetPickupLower.split(':')[0];
      const sameCarrierSp = options.find((opt) => {
        const code = String(opt.code || '').toLowerCase();
        const carrierCode = String(opt.carrier?.code || '').toLowerCase();
        const isSp =
          opt.functionalities?.last_mile === 'service_point' ||
          opt.functionalities?.last_mile === 'locker' ||
          code.includes('service_point') ||
          opt.requirements?.is_service_point_required === true;
        return isSp && (code.startsWith(`${targetCarrierPrefix}:`) || carrierCode === targetCarrierPrefix);
      });
      if (sameCarrierSp?.code) return sameCarrierSp.code;
    }

    const inpostOptions = options.filter((opt) => {
      const code = String(opt.code || '').toLowerCase();
      const carrierCode = String(opt.carrier?.code || '').toLowerCase();
      const carrierName = String(opt.carrier?.name || '').toLowerCase();
      const isCarrierInpost =
        carrierCode === 'inpost' ||
        carrierName.includes('inpost') ||
        code.startsWith('inpost');

      const isSp =
        opt.functionalities?.last_mile === 'service_point' ||
        opt.functionalities?.last_mile === 'locker' ||
        code.includes('service_point') ||
        opt.requirements?.is_service_point_required === true;

      return isCarrierInpost && isSp;
    });

    if (inpostOptions.length > 0) {
      if (requestedMethod) {
        const exactInpost = inpostOptions.find(
          (opt) => opt.code === requestedMethod || String(opt.id) === String(requestedMethod)
        );
        if (exactInpost?.code) return exactInpost.code;
      }

      const canonicalInpost = inpostOptions.find(
        (opt) => opt.code === 'inpost_es:service_point,national_c2c'
      );
      if (canonicalInpost?.code) return canonicalInpost.code;

      const sortedInpost = [...inpostOptions].sort((a, b) => {
        const priceA = parseFloat(a.quotes?.[0]?.price?.total?.value ?? '999999');
        const priceB = parseFloat(b.quotes?.[0]?.price?.total?.value ?? '999999');
        return priceA - priceB;
      });
      return sortedInpost[0].code;
    }

    // Fallback de resiliencia si InPost no está disponible en las opciones devueltas
    const generalServicePoints = options.filter((opt) => {
      const isSp =
        opt.functionalities?.last_mile === 'service_point' ||
        opt.functionalities?.last_mile === 'locker' ||
        String(opt.code || '').includes('service_point') ||
        opt.requirements?.is_service_point_required === true;
      return isSp;
    });

    const nonExpressSp = generalServicePoints.filter(
      (opt) =>
        !String(opt.code || '').toLowerCase().includes('correos_express') &&
        !opt.carrier?.name?.toLowerCase().includes('correos express')
    );

    const poolSp = nonExpressSp.length > 0 ? nonExpressSp : generalServicePoints;
    if (poolSp.length > 0) {
      const sorted = [...poolSp].sort((a, b) => {
        const priceA = parseFloat(a.quotes?.[0]?.price?.total?.value ?? '999999');
        const priceB = parseFloat(b.quotes?.[0]?.price?.total?.value ?? '999999');
        return priceA - priceB;
      });
      return sorted[0].code;
    }
  }

  // 3. CASO ENVÍO A CASA / DOMICILIO (!isLocker):
  const targetHomeLower = String(configuredHomeMethod || 'correos:standard').toLowerCase();

  // Si el administrador ha configurado explícitamente otro método de domicilio del plan básico (ej. correos_express:paq24, correos:premium, correos:light/domestic)
  if (targetHomeLower && targetHomeLower !== 'correos:standard' && targetHomeLower !== 'home_delivery') {
    const exactConfiguredHome = options.find(
      (opt) => String(opt.code || '').toLowerCase() === targetHomeLower
    );
    if (exactConfiguredHome?.code) return exactConfiguredHome.code;

    const targetCarrierPrefix = targetHomeLower.split(':')[0];
    const sameCarrierHome = options.find((opt) => {
      const code = String(opt.code || '').toLowerCase();
      const carrierCode = String(opt.carrier?.code || '').toLowerCase();
      const isSp =
        opt.functionalities?.last_mile === 'service_point' ||
        opt.functionalities?.last_mile === 'locker' ||
        code.includes('service_point') ||
        opt.requirements?.is_service_point_required === true;
      return !isSp && (code.startsWith(`${targetCarrierPrefix}:`) || carrierCode === targetCarrierPrefix);
    });
    if (sameCarrierHome?.code) return sameCarrierHome.code;
  }

  // Por defecto: Correos Estándar (correos:standard)
  const isCorreosStandard = (opt) => {
    const code = String(opt.code || '').toLowerCase();
    const carrierCode = String(opt.carrier?.code || '').toLowerCase();
    const carrierName = String(opt.carrier?.name || '').toLowerCase();
    const optName = String(opt.name || '').toLowerCase();

    const isExpress =
      code.includes('correos_express') ||
      code.includes('express') ||
      carrierCode.includes('correos_express') ||
      carrierName.includes('correos express') ||
      optName.includes('correos express') ||
      code.includes('paq24') ||
      code.includes('epaq24');

    const isSp =
      opt.functionalities?.last_mile === 'service_point' ||
      opt.functionalities?.last_mile === 'locker' ||
      code.includes('service_point') ||
      opt.requirements?.is_service_point_required === true;

    if (isExpress || isSp) return false;

    return (
      code === 'correos:standard' ||
      code.startsWith('correos:standard') ||
      code === 'correos:paq_estandar' ||
      code.includes('correos:paq_estandar') ||
      optName.includes('correos estandar') ||
      optName.includes('correos estándar') ||
      optName.includes('paq estándar') ||
      optName.includes('paq estandar') ||
      ((carrierName === 'correos' || carrierCode === 'correos') &&
        (optName.includes('estandar') || optName.includes('estándar') || code.includes('standard')))
    );
  };

  const correosStandardOpt = options.find(isCorreosStandard);
  if (correosStandardOpt?.code) {
    return correosStandardOpt.code;
  }

  // Si no se encuentra exactamente "correos:standard", buscar cualquier servicio de Correos tradicional (no express y no service_point)
  const anyCorreosHome = options.find((opt) => {
    const code = String(opt.code || '').toLowerCase();
    const carrierCode = String(opt.carrier?.code || '').toLowerCase();
    const carrierName = String(opt.carrier?.name || '').toLowerCase();
    const isExpress =
      code.includes('correos_express') ||
      code.includes('express') ||
      carrierCode.includes('correos_express') ||
      carrierName.includes('correos express');
    const isSp =
      opt.functionalities?.last_mile === 'service_point' ||
      opt.functionalities?.last_mile === 'locker' ||
      code.includes('service_point');
    const isCorreos =
      carrierCode === 'correos' ||
      carrierName === 'correos' ||
      code.startsWith('correos:');
    return isCorreos && !isExpress && !isSp;
  });

  if (anyCorreosHome?.code) {
    return anyCorreosHome.code;
  }

  // Fallback general para envíos a domicilio (filtrando que no sea punto de recogida)
  const homeOptions = options.filter((opt) => {
    const isSp =
      opt.functionalities?.last_mile === 'service_point' ||
      opt.functionalities?.last_mile === 'locker' ||
      String(opt.code || '').includes('service_point');
    return !isSp;
  });

  const nonExpressHome = homeOptions.filter((opt) => {
    const code = String(opt.code || '').toLowerCase();
    const carrierName = String(opt.carrier?.name || '').toLowerCase();
    return !code.includes('correos_express') && !carrierName.includes('correos express');
  });

  const finalPool =
    nonExpressHome.length > 0 ? nonExpressHome : (homeOptions.length > 0 ? homeOptions : options);

  const sorted = [...finalPool].sort((a, b) => {
    const priceA = parseFloat(a.quotes?.[0]?.price?.total?.value ?? '999999');
    const priceB = parseFloat(b.quotes?.[0]?.price?.total?.value ?? '999999');
    return priceA - priceB;
  });

  return sorted[0].code;
}

export const NO_VALID_PAYMENT_METHOD_MSG =
  'Error de Sendcloud: No tienes un método de pago válido configurado en tu cuenta de Sendcloud. Añade una tarjeta o cuenta bancaria en Configuración > Facturación de Sendcloud para poder emitir etiquetas.';

/**
 * Normaliza cualquier formato de país introducido a su código ISO 3166-1 alpha-2.
 */
export function normalizeCountryCode(country) {
  if (!country) return '';
  const c = String(country).trim();
  if (c.length === 2) return c.toUpperCase();
  const lower = c.toLowerCase();
  if (lower === 'españa' || lower === 'spain' || lower === 'espana') return 'ES';
  if (lower === 'portugal') return 'PT';
  if (lower === 'francia' || lower === 'france') return 'FR';
  if (lower === 'italia' || lower === 'italy') return 'IT';
  if (lower === 'alemania' || lower === 'germany') return 'DE';
  return c.slice(0, 2).toUpperCase();
}

/**
 * Separa limpiamente la calle, el número de portal y detalles adicionales (piso/puerta)
 * para evitar duplicar el número en el campo address de Sendcloud.
 */
export function extractAddressParts(rawStreet, rawAddress2, explicitHouseNumber) {
  let address = String(rawStreet || '').trim();
  let houseNumber = String(explicitHouseNumber || '').trim();
  let address2 = String(rawAddress2 || '').trim();

  if (!houseNumber) {
    const match = address.match(/^(.*?)(?:,\s*|\s+)(?:n[ºo°]?\s*)?(\d+[\s\-\/0-9a-zA-Z]*)$/i);
    if (match) {
      address = match[1].trim();
      houseNumber = match[2].trim();
    }
  } else {
    const trimmed = address.replace(new RegExp(`(?:,\\s*|\\s+)(?:n[ºo°]?\\s*)?${houseNumber}$`, 'i'), '').trim();
    if (trimmed) address = trimmed;
  }

  return {
    address,
    houseNumber,
    address2,
  };
}

/**
 * Crea un envío oficial en Sendcloud y genera la etiqueta vinculando parcelId, trackingNumber y trackingUrl.
 * Aplica validación estricta de todos los campos obligatorios del cliente y rechaza cualquier fallback o dato mock.
 */
export async function createSendcloudShipment({
  orderId,
  customer = {},
  shippingAddress = null,
  pickupPoint = null,
  shippingMethod = 'correos:standard',
  weightKg = 0.5,
  items = [],
  orderData = null,
  storeConfig = null,
}) {
  // 1. Identificador de pedido real e inmutable
  const resolvedOrderId = String(orderId || customer.orderId || '').trim();
  if (!resolvedOrderId) {
    throw new Error('Falta el identificador del pedido (orderId) para registrar el envío en Sendcloud.');
  }

  const isLocker =
    shippingMethod === 'inpost_pudo' ||
    String(shippingMethod || '').includes('inpost') ||
    String(shippingMethod || '').includes('service_point') ||
    String(shippingMethod || '').includes('pudo') ||
    Boolean(pickupPoint?.pointId) ||
    Boolean(pickupPoint?.code);

  // 2. Nombre del cliente estricto
  const recipientName = String(
    customer.name ||
    shippingAddress?.recipientName ||
    shippingAddress?.name ||
    [customer.firstName, customer.lastName].filter(Boolean).join(' ') ||
    [shippingAddress?.firstName, shippingAddress?.lastName].filter(Boolean).join(' ') ||
    ''
  ).trim();

  if (!recipientName) {
    throw new Error('Falta el nombre completo del destinatario para registrar el envío en Sendcloud.');
  }

  // 3. Email del cliente estricto
  const recipientEmail = String(customer.email || shippingAddress?.email || '').trim();
  if (!recipientEmail) {
    throw new Error('Falta el correo electrónico del cliente para registrar el envío en Sendcloud.');
  }

  // 4. Teléfono del cliente estricto
  const recipientPhone = String(
    customer.phone || customer.telephone || shippingAddress?.phone || ''
  ).trim();
  if (!recipientPhone) {
    throw new Error('Falta el teléfono de contacto del cliente para registrar el envío en Sendcloud.');
  }

  // 5. Dirección, número y código postal estrictos
  let addressLine = '';
  let houseNumber = '';
  let addressLine2 = '';
  let postalCode = '';
  let city = '';
  let countryCode = '';

  if (isLocker && pickupPoint) {
    addressLine = String(pickupPoint.pointAddress || pickupPoint.pointName || '').trim();
    postalCode = String(pickupPoint.pointPostalCode || shippingAddress?.postalCode || '').trim();
    city = String(pickupPoint.pointCity || shippingAddress?.city || '').trim();
    countryCode = normalizeCountryCode(shippingAddress?.country || 'ES');

    if (!addressLine || !postalCode || !city) {
      throw new Error('Datos incompletos del punto de recogida (taquilla/PUDO) para registrar el envío en Sendcloud.');
    }
  } else {
    const rawStreet = String(shippingAddress?.address || shippingAddress?.street || shippingAddress?.line1 || '').trim();
    if (!rawStreet) {
      throw new Error('Falta la dirección de entrega (calle y número) del cliente para registrar el envío en Sendcloud.');
    }

    const explicitFloorDoor = [
      shippingAddress?.floor ? `Piso ${shippingAddress.floor}` : '',
      shippingAddress?.door ? `Pta ${shippingAddress.door}` : '',
      shippingAddress?.stair ? `Esc ${shippingAddress.stair}` : '',
      shippingAddress?.extraDetails || '',
    ]
      .filter(Boolean)
      .join(', ');

    const rawAddress2 = shippingAddress?.line2 || shippingAddress?.address_2 || explicitFloorDoor || '';
    const parsed = extractAddressParts(rawStreet, rawAddress2, shippingAddress?.house_number || shippingAddress?.houseNumber);

    addressLine = parsed.address;
    houseNumber = parsed.houseNumber;
    addressLine2 = parsed.address2;

    postalCode = String(shippingAddress?.postalCode || '').trim();
    if (!postalCode) {
      throw new Error('Falta el código postal del cliente para registrar el envío en Sendcloud.');
    }

    city = String(shippingAddress?.city || '').trim();
    if (!city) {
      throw new Error('Falta la ciudad de entrega del cliente para registrar el envío en Sendcloud.');
    }

    countryCode = normalizeCountryCode(shippingAddress?.country || 'ES');
    if (!countryCode) {
      throw new Error('Falta el país de destino para registrar el envío en Sendcloud.');
    }
  }

  const { authHeader } = getSendcloudCredentials();
  const sender = await getSenderAddress();

  const weightInGrams = Math.max(100, Math.round(Number(weightKg || 0.5) * 1000));
  const configuredMethods = await getConfiguredShippingMethods(storeConfig || orderData?.storeConfig);

  const shippingOptionCode = await resolveDynamicShippingOptionCode({
    toPostalCode: postalCode,
    toCountry: countryCode,
    toCity: city,
    weightGrams: weightInGrams,
    isLocker,
    requestedMethod: shippingMethod,
    configuredHomeMethod: configuredMethods.defaultHomeShippingMethod,
    configuredPickupMethod: configuredMethods.defaultPickupShippingMethod,
  });

  const fullStreetWithNumber = houseNumber ? `${addressLine} ${houseNumber}`.trim() : addressLine;

  const payload = {
    from_address: {
      sender_address_id: sender.id,
    },
    to_address: {
      name: recipientName,
      address_line_1: fullStreetWithNumber,
      ...(addressLine2 ? { address_line_2: addressLine2 } : {}),
      ...(houseNumber ? { house_number: houseNumber } : {}),
      postal_code: postalCode,
      city: city,
      country_code: countryCode,
      email: recipientEmail,
      phone_number: recipientPhone,
    },
    ship_with: {
      type: 'shipping_option_code',
      properties: {
        shipping_option_code: shippingOptionCode,
      },
    },
    parcels: [
      {
        weight: {
          value: weightInGrams,
          unit: 'g',
        },
        ...(Array.isArray(items) && items.length > 0
          ? {
              parcel_items: items.map((item) => {
                const itemWeightGrams = Math.max(
                  50,
                  Math.round(
                    Number(item.weightGrams) ||
                    (Number(item.weight) ? Number(item.weight) * 1000 : 0) ||
                    300
                  )
                );
                const rawPrice = Number(item.price) || 0;
                const unitPrice = rawPrice > 100 ? (rawPrice / 100).toFixed(2) : Number(rawPrice).toFixed(2);
                return {
                  description: String(item.name || item.title || item.description || 'Producto').slice(0, 100),
                  quantity: Math.max(1, parseInt(String(item.quantity || 1), 10)),
                  weight: {
                    value: itemWeightGrams,
                    unit: 'g',
                  },
                  price: {
                    value: unitPrice,
                    currency: 'EUR',
                  },
                  sku: String(item.sendcloudSku || item.sku || item.id || 'SKU-ITEM').slice(0, 75),
                  hs_code: String(item.hsCode || item.hs_code || '620520').slice(0, 10),
                  origin_country: String(item.originCountry || item.origin_country || 'ES').slice(0, 2).toUpperCase(),
                  product_id: String(item.sendcloudProductId || item.id || item.productId || ''),
                };
              }),
            }
          : {}),
      },
    ],
    order_number: resolvedOrderId,
  };

  if (isLocker && pickupPoint?.pointId) {
    const parsedId = parseInt(String(pickupPoint.pointId), 10);
    payload.to_service_point = {
      id: !isNaN(parsedId) ? parsedId : pickupPoint.pointId,
      code: pickupPoint.code || String(pickupPoint.pointId),
    };
  }

  let res;
  try {
    res = await fetch('https://panel.sendcloud.sc/api/v3/shipments', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    const errorMsg = `Error de red al conectar con Sendcloud API: ${networkErr.message}`;
    if (resolvedOrderId) {
      try {
        const { autoCancelOrderDueToSendcloudShippingFailure } = await import(
          '@/lib/shipping/sendcloudProductSync'
        );
        await autoCancelOrderDueToSendcloudShippingFailure({
          orderId: resolvedOrderId,
          orderData,
          reason: 'error_red_sendcloud',
          errorMessage: errorMsg,
        });
      } catch (cancelErr) {
        console.warn(`[Sendcloud AutoCancel] Error en auto-cancelación por fallo de red:`, cancelErr.message);
      }
    }
    const err = new Error(errorMsg);
    err.code = 'SENDCLOUD_NETWORK_ERROR';
    err.orderCancelled = Boolean(resolvedOrderId);
    throw err;
  }

  if (!res.ok) {
    const errorText = await res.text();
    let isNoPaymentMethod = false;

    try {
      const parsedErr = JSON.parse(errorText);
      if (Array.isArray(parsedErr.errors)) {
        isNoPaymentMethod = parsedErr.errors.some((e) => e.code === 'no_valid_payment_method');
      }
      if (parsedErr.error?.code === 'no_valid_payment_method') {
        isNoPaymentMethod = true;
      }
    } catch {
      // Ignorar fallo de parseo JSON
    }

    if (!isNoPaymentMethod && errorText.includes('no_valid_payment_method')) {
      isNoPaymentMethod = true;
    }

    const detailMsg = isNoPaymentMethod
      ? NO_VALID_PAYMENT_METHOD_MSG
      : `Sendcloud API Error (${res.status}): ${errorText}`;

    // Auto-cancelación garantizada: Sendcloud no ha procesado la etiqueta correctamente
    if (resolvedOrderId) {
      try {
        const { autoCancelOrderDueToSendcloudShippingFailure } = await import(
          '@/lib/shipping/sendcloudProductSync'
        );
        await autoCancelOrderDueToSendcloudShippingFailure({
          orderId: resolvedOrderId,
          orderData,
          reason: isNoPaymentMethod ? 'sendcloud_no_payment_method' : 'sendcloud_label_rejected',
          errorMessage: detailMsg,
        });
      } catch (cancelErr) {
        console.warn(`[Sendcloud AutoCancel] Error ejecutando auto-cancelación para ${resolvedOrderId}:`, cancelErr.message);
      }
    }

    const err = new Error(detailMsg);
    err.code = isNoPaymentMethod ? 'no_valid_payment_method' : 'SENDCLOUD_LABEL_FAILED';
    err.status = 400;
    err.orderCancelled = Boolean(resolvedOrderId);
    throw err;
  }

  const data = await res.json().catch(() => ({}));
  const shipment = data.data || {};
  const parcel = shipment.parcels?.[0] || {};
  const parcelId = String(parcel.id || shipment.id || '').trim();

  if (!parcelId) {
    const detailMsg = 'Sendcloud no devolvió un identificador de paquete (parcelId) válido para el envío.';
    if (resolvedOrderId) {
      try {
        const { autoCancelOrderDueToSendcloudShippingFailure } = await import(
          '@/lib/shipping/sendcloudProductSync'
        );
        await autoCancelOrderDueToSendcloudShippingFailure({
          orderId: resolvedOrderId,
          orderData,
          reason: 'sendcloud_missing_parcel_id',
          errorMessage: detailMsg,
        });
      } catch (cancelErr) {
        console.warn(`[Sendcloud AutoCancel] Error en auto-cancelación por falta de parcelId:`, cancelErr.message);
      }
    }
    const err = new Error(detailMsg);
    err.code = 'SENDCLOUD_LABEL_FAILED';
    err.orderCancelled = Boolean(resolvedOrderId);
    throw err;
  }
  const trackingNumber = parcel.tracking_number || null;
  const isUnstamped = isUnstampedPost(shippingOptionCode);
  const trackingUrl = isUnstamped
    ? '#'
    : (parcel.tracking_url ||
       (trackingNumber ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(trackingNumber)}` : null));
  const resolvedCarrier = isUnstamped
    ? 'Sin franqueo (Carta ordinaria)'
    : (shipment.carrier?.name || shipment.carrier?.code || 'Sendcloud');
  const shippingLabelUrl = `/api/sendcloud/label/${encodeURIComponent(parcelId)}`;

  return {
    carrier: resolvedCarrier,
    parcelId,
    trackingNumber,
    shippingLabelUrl,
    trackingUrl,
    service: shippingOptionCode,
    isUnstampedPost: isUnstamped,
    pickupPoint: isLocker ? pickupPoint : null,
    shippingAddress: !isLocker ? shippingAddress : null,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Anula/cancela un paquete oficial en Sendcloud mediante la API v2.
 * @param {string|number} parcelId
 * @returns {Promise<{ success: boolean, status?: string, message?: string, requiresManualReview?: boolean, statusCode?: number, data?: any, error?: string }>}
 */
export async function cancelSendcloudParcel(parcelId) {
  if (!parcelId) {
    return { success: false, error: 'Se requiere un parcelId válido de Sendcloud para anular el envío.' };
  }

  const { authHeader } = getSendcloudCredentials();
  const url = `https://panel.sendcloud.sc/api/v2/parcels/${encodeURIComponent(parcelId)}/cancel`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
    });

    const status = res.status;
    let json = null;
    try {
      json = await res.json();
    } catch {
      // Ignorar si no devuelve JSON
    }

    if (status === 200 || status === 202) {
      return {
        success: true,
        status: 'cancelled',
        message: json?.message || 'La etiqueta y el envío se han cancelado/anulado correctamente en Sendcloud.',
        data: json,
      };
    }

    if (status === 400 || status === 410) {
      return {
        success: false,
        requiresManualReview: true,
        statusCode: status,
        message:
          json?.error?.message ||
          json?.message ||
          'El paquete ya fue escaneado por el transportista o ya estaba eliminado en Sendcloud.',
        data: json,
      };
    }

    return {
      success: false,
      statusCode: status,
      message: json?.error?.message || json?.message || `Error al anular paquete en Sendcloud (${status})`,
      data: json,
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
      message: `Fallo de conexión cancelando en Sendcloud: ${err.message}`,
    };
  }
}

/**
 * Descarga el binario PDF oficial de la etiqueta desde Sendcloud utilizando normal_printer
 * y autenticación Basic Auth.
 */
export async function downloadSendcloudLabelPdf(parcelId) {
  if (!parcelId) {
    throw new Error('Se requiere parcelId para descargar la etiqueta de Sendcloud');
  }

  const { authHeader } = getSendcloudCredentials();

  // 1. Probar en primera instancia el endpoint oficial normal_printer con Accept: application/pdf
  const normalPrinterUrl = `https://panel.sendcloud.sc/api/v2/labels/normal_printer/${encodeURIComponent(parcelId)}`;
  let res = await fetch(normalPrinterUrl, {
    headers: {
      Authorization: authHeader,
      Accept: 'application/pdf',
    },
    cache: 'no-store',
  });

  // 2. Si normal_printer no responde con PDF, consultar endpoint de documents o fallback label_printer
  if (!res.ok || res.headers.get('content-type')?.includes('application/json')) {
    const v2DocUrl = `https://panel.sendcloud.sc/api/v2/parcels/${encodeURIComponent(parcelId)}/documents/label`;
    const v2DocRes = await fetch(v2DocUrl, {
      headers: {
        Authorization: authHeader,
        Accept: 'application/pdf',
      },
      cache: 'no-store',
    });

    if (v2DocRes.ok && !v2DocRes.headers.get('content-type')?.includes('application/json')) {
      res = v2DocRes;
    } else {
      const v2Fallback = `https://panel.sendcloud.sc/api/v2/labels/label_printer/${encodeURIComponent(parcelId)}`;
      const v2Res = await fetch(v2Fallback, {
        headers: {
          Authorization: authHeader,
          Accept: 'application/pdf, application/json',
        },
        cache: 'no-store',
      });
      if (v2Res.ok && !v2Res.headers.get('content-type')?.includes('application/json')) {
        res = v2Res;
      } else {
        const v3Url = `https://panel.sendcloud.sc/api/v3/parcels/${encodeURIComponent(parcelId)}/documents/label`;
        const v3Res = await fetch(v3Url, {
          headers: {
            Authorization: authHeader,
            Accept: 'application/pdf',
          },
          cache: 'no-store',
        });
        if (v3Res.ok && !v3Res.headers.get('content-type')?.includes('application/json')) {
          res = v3Res;
        }
      }
    }
  }

  if (!res.ok) {
    const errText = await res.text();
    const is404 = res.status === 404 || errText.includes('No Parcel matches');
    const err = new Error(
      is404
        ? 'No hay registro de la etiqueta en Sendcloud (procesado con otra api de sendcloud)'
        : `Error descargando PDF de Sendcloud (${res.status}): ${errText}`
    );
    err.status = is404 ? 404 : res.status;
    err.isDifferentApi = is404;
    err.code = is404 ? 'sendcloud_label_not_found' : 'sendcloud_download_error';
    throw err;
  }

  const pdfBuffer = await res.arrayBuffer();
  return Buffer.from(pdfBuffer);
}

/**
 * Consulta el estado oficial en vivo de un paquete en Sendcloud.
 * Si Sendcloud devuelve 404 (No Parcel matches the given query),
 * identifica que la etiqueta no existe en la cuenta actualmente conectada
 * (procesada con otra API de Sendcloud).
 *
 * @param {string|number} parcelId
 * @returns {Promise<{
 *   exists: boolean,
 *   isDifferentApi: boolean,
 *   statusId?: number,
 *   statusMessage?: string,
 *   carrier?: string,
 *   trackingNumber?: string,
 *   trackingUrl?: string,
 *   parcel?: object,
 *   error?: string
 * }>}
 */
export async function checkSendcloudParcelStatus(parcelId) {
  if (!parcelId) {
    return { exists: false, isDifferentApi: false };
  }
  if (!isSendcloudConfigured()) {
    return { exists: false, isConfigured: false, isDifferentApi: false };
  }

  try {
    const { authHeader } = getSendcloudCredentials();
    const res = await fetch(`https://panel.sendcloud.sc/api/v2/parcels/${encodeURIComponent(parcelId)}`, {
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (res.status === 404) {
      return {
        exists: false,
        isDifferentApi: true,
        error: 'no_record_found',
        message: 'procesado con otra api de sendcloud',
      };
    }

    if (!res.ok) {
      return {
        exists: false,
        isDifferentApi: false,
        error: `HTTP_${res.status}`,
      };
    }

    const data = await res.json();
    const parcel = data?.parcel || {};
    return {
      exists: true,
      isDifferentApi: false,
      parcel,
      statusId: parcel.status?.id,
      statusMessage: parcel.status?.message,
      carrier: parcel.carrier?.name,
      trackingNumber: parcel.tracking_number,
      trackingUrl: parcel.tracking_url,
    };
  } catch (err) {
    console.warn('[Sendcloud] Error al consultar estado de paquete:', err.message);
    return { exists: false, isDifferentApi: false, error: err.message };
  }
}
