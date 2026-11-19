/**
 * @file lib/shipping/sendcloudReturn.js
 * Conector de Devoluciones y Retornos con Sendcloud API (v3 / v2).
 *
 * REGLAS DE ARQUITECTURA:
 * - Descubre dinámicamente la dirección de almacén del remitente mediante getSenderAddress().
 * - Cotiza dinámicamente el coste de la etiqueta de retorno según origen del cliente y destino de la tienda.
 * - Genera envíos de retorno en Sendcloud (remitente: cliente, destinatario: almacén).
 * - Extrae el parcelId, trackingNumber, trackingUrl y genera enlace de descarga de etiqueta PDF.
 */

import {
  getSendcloudCredentials,
  getSenderAddress,
  getSendcloudShippingOptions,
  normalizeCountryCode,
  extractAddressParts,
  isUnstampedPost,
} from '@/lib/shipping/sendcloud';

/**
 * Cotiza el coste real de una etiqueta de retorno desde el domicilio del cliente
 * hasta el almacén central de la tienda usando la API v3 de Shipping Options de Sendcloud.
 *
 * @param {Object} params
 * @param {string} params.customerPostalCode
 * @param {string} params.customerCountry
 * @param {string} params.customerCity
 * @param {number} params.weightGrams
 * @returns {Promise<number>} Coste en euros (ej. 4.95)
 */
export async function getSendcloudReturnShippingCost({
  customerPostalCode,
  customerCountry = 'ES',
  customerCity = '',
  weightGrams = 500,
}) {
  try {
    const { adminDB } = await import('@/lib/firebase/admin');
    const sSnap = await adminDB.collection('settings').doc('store_config').get();
    if (sSnap.exists && sSnap.data()?.enableUnstampedShipping) {
      return 0;
    }
  } catch {}

  const cleanZip = String(customerPostalCode || '').trim();
  const cleanCountry = normalizeCountryCode(customerCountry || 'ES');

  try {
    const sender = await getSenderAddress();

    const options = await getSendcloudShippingOptions({
      fromPostalCode: cleanZip,
      fromCountry: cleanCountry,
      fromCity: customerCity,
      toPostalCode: sender.postalCode,
      country: sender.country,
      toCity: sender.city,
      weightGrams: Math.max(100, Math.round(Number(weightGrams) || 500)),
    });

    if (Array.isArray(options) && options.length > 0) {
      // Filtrar y ordenar por la tarifa de paquetería real más competitiva (excluyendo carta no franqueada)
      const realOptions = options.filter(
        (opt) =>
          !String(opt.code || '').toLowerCase().includes('letter') &&
          !String(opt.name || '').toLowerCase().includes('letter')
      );
      const pool = realOptions.length > 0 ? realOptions : options;
      const sorted = [...pool].sort((a, b) => {
        const priceA = parseFloat(a.quotes?.[0]?.price?.total?.value ?? '999');
        const priceB = parseFloat(b.quotes?.[0]?.price?.total?.value ?? '999');
        return priceA - priceB;
      });

      const quotePrice = parseFloat(sorted[0]?.quotes?.[0]?.price?.total?.value);
      if (!isNaN(quotePrice) && quotePrice > 0) {
        return Math.round(quotePrice * 100) / 100;
      }
    }
  } catch (err) {
    console.warn('[Sendcloud Return Cost] No se pudo obtener cotización dinámica en vivo:', err.message);
  }

  // Tarifa estándar razonable para paquetería nacional en caso de fallback
  return 4.95;
}

/**
 * Crea un envío oficial de devolución en Sendcloud.
 * El cliente actúa como origen (remitente de la devolución) y el almacén central como destino.
 *
 * @param {Object} params
 * @param {string} params.orderId
 * @param {string} params.returnId
 * @param {Object} params.customer
 * @param {Object} params.returnAddress - Dirección de almacén personalizada o por defecto
 * @param {Array} params.items - Artículos que se devuelven
 * @param {number} params.weightKg
 * @returns {Promise<{ parcelId: string, trackingNumber: string, trackingUrl: string, shippingLabelUrl: string, carrier: string }>}
 */
export async function createSendcloudReturnShipment({
  orderId,
  returnId,
  customer = {},
  returnAddress = null,
  items = [],
  weightKg = 0.5,
}) {
  const resolvedOrderId = String(orderId || '').trim();
  const resolvedReturnId = String(returnId || '').trim();

  if (!resolvedOrderId) {
    throw new Error('Falta el orderId para tramitar la etiqueta de devolución en Sendcloud.');
  }

  const { authHeader } = getSendcloudCredentials();
  const sender = await getSenderAddress();

  // 1. Datos del cliente (origen de la devolución)
  const clientName = String(
    customer.name ||
    customer.recipientName ||
    [customer.firstName, customer.lastName].filter(Boolean).join(' ') ||
    'Cliente'
  ).trim();

  const clientEmail = String(customer.email || '').trim();
  const clientPhone = String(customer.phone || customer.telephone || '+34600000000').trim();

  const rawStreet = String(customer.address || customer.street || customer.line1 || 'Calle Cliente 1').trim();
  const parsedClientAddress = extractAddressParts(rawStreet, customer.line2, customer.houseNumber);
  const clientPostalCode = String(customer.postalCode || customer.zip || '28001').trim();
  const clientCity = String(customer.city || 'Madrid').trim();
  const clientCountry = normalizeCountryCode(customer.country || 'ES');

  // 2. Destino de la devolución (dirección de devoluciones especificada en configuración)
  let rawReturnAddress = returnAddress;
  if (!rawReturnAddress) {
    try {
      const { adminDB } = await import('@/lib/firebase/admin');
      const sSnap = await adminDB.collection('settings').doc('store_config').get();
      if (sSnap.exists) {
        const sData = sSnap.data() || {};
        rawReturnAddress = sData.returnAddress || sData.returnsPolicy?.returnAddress;
      }
    } catch {}
  }

  let destStreet = sender.street || 'Calle Almacén Central';
  let destPostalCode = sender.postalCode || '28001';
  let destCity = sender.city || 'Madrid';
  let destCountry = normalizeCountryCode(sender.country || 'ES');

  if (rawReturnAddress) {
    if (typeof rawReturnAddress === 'object') {
      destStreet = rawReturnAddress.street || rawReturnAddress.address || destStreet;
      destPostalCode = String(rawReturnAddress.postalCode || rawReturnAddress.zip || destPostalCode).trim();
      destCity = String(rawReturnAddress.city || destCity).trim();
      destCountry = normalizeCountryCode(rawReturnAddress.country || destCountry);
    } else {
      const str = String(rawReturnAddress).trim();
      const zipMatch = str.match(/\b(\d{5})\b/);
      if (zipMatch) {
        destPostalCode = zipMatch[1];
      }
      const parts = str.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        if (/^\d+$/.test(parts[1])) {
          destStreet = `${parts[0]} ${parts[1]}`.trim();
        } else {
          destStreet = parts[0];
        }
        const nonZipParts = parts.filter(
          (p) =>
            !/\b\d{5}\b/.test(p) &&
            !/^\d+$/.test(p) &&
            p.toLowerCase() !== 'españa' &&
            p.toLowerCase() !== 'spain' &&
            p !== parts[0]
        );
        if (nonZipParts.length > 0) {
          destCity = nonZipParts[0];
        }
      } else if (parts.length === 1) {
        destStreet = parts[0];
      }
    }
  }

  const destStreetWithNumber = destStreet.includes(sender.houseNumber || '')
    ? destStreet
    : sender.houseNumber
    ? `${destStreet} ${sender.houseNumber}`.trim()
    : destStreet;

  const destName = sender.contactName || sender.companyName || 'Puro Reset - Devoluciones';
  const destEmail = sender.email || 'hola@puroreset.com';
  const destPhone = sender.phone || '+34600000000';

  const weightInGrams = Math.max(100, Math.round(Number(weightKg || 0.5) * 1000));

  // 3. Payload para Sendcloud
  // Intentamos con la API v3 de shipments (o fallback a v2 parcels si la cuenta lo requiere)
  const parcelItems = Array.isArray(items) && items.length > 0
    ? items.map((item) => ({
        description: String(item.name || item.title || 'Devolución prenda').slice(0, 100),
        quantity: Math.max(1, parseInt(String(item.quantity || 1), 10)),
        weight: {
          value: Math.max(50, Math.round(Number(item.weightGrams) || 300)),
          unit: 'g',
        },
        price: {
          value: Number(item.price || 0).toFixed(2),
          currency: 'EUR',
        },
        sku: String(item.sendcloudSku || item.sku || item.id || 'SKU-RET').slice(0, 75),
        hs_code: '620520',
        origin_country: 'ES',
      }))
    : [
        {
          description: 'Devolución de pedido #' + resolvedOrderId,
          quantity: 1,
          weight: { value: weightInGrams, unit: 'g' },
          price: { value: '0.00', currency: 'EUR' },
          sku: 'RET-' + resolvedOrderId,
          hs_code: '620520',
          origin_country: 'ES',
        },
      ];

  // Buscamos una opción de envío válida para el retorno
  let shippingOptionCode = null;
  try {
    const options = await getSendcloudShippingOptions({
      fromPostalCode: clientPostalCode,
      fromCountry: clientCountry,
      fromCity: clientCity,
      toPostalCode: destPostalCode,
      country: destCountry,
      toCity: destCity,
      weightGrams: weightInGrams,
    });

    if (Array.isArray(options) && options.length > 0) {
      let isUnstampedActive = false;
      let configuredHomeMethod = 'correos:standard';
      try {
        const { adminDB } = await import('@/lib/firebase/admin');
        const sSnap = await adminDB.collection('settings').doc('store_config').get();
        if (sSnap.exists) {
          const sData = sSnap.data();
          isUnstampedActive = Boolean(sData?.enableUnstampedShipping);
          if (sData?.defaultHomeShippingMethod && typeof sData.defaultHomeShippingMethod === 'string') {
            configuredHomeMethod = sData.defaultHomeShippingMethod.trim();
          }
        }
      } catch {}

      if (isUnstampedActive) {
        // En modo de prueba Sendcloud: Unstamped letter (sendcloud:letter)
        const unstamped = options.find((opt) => String(opt.code || '').includes('sendcloud:letter') || String(opt.code || '').includes('letter'));
        shippingOptionCode = unstamped?.code || 'sendcloud:letter';
      } else {
        // En modo real (modo prueba DESACTIVADO):
        // 1. Filtrar taxativamente opciones no franqueadas (letter / unstamped)
        const realCarrierOptions = options.filter(
          (opt) =>
            !String(opt.code || '').toLowerCase().includes('letter') &&
            !String(opt.name || '').toLowerCase().includes('letter') &&
            !String(opt.carrier?.name || '').toLowerCase().includes('letter')
        );

        const pool = realCarrierOptions.length > 0 ? realCarrierOptions : options;

        // 2. Priorizar la opción configurada en el panel de administración (defaultHomeShippingMethod)
        const configuredMatch = pool.find(
          (opt) =>
            String(opt.code || '').toLowerCase() === configuredHomeMethod.toLowerCase() &&
            !String(opt.code || '').includes('service_point')
        );

        // 3. Priorizar Correos Estándar (correos:standard) según la configuración oficial por defecto
        const correosStandard = pool.find(
          (opt) =>
            (String(opt.code || '').toLowerCase() === 'correos:standard' ||
             String(opt.name || '').toLowerCase().includes('correos estandar') ||
             String(opt.name || '').toLowerCase().includes('correos estándar')) &&
            !String(opt.code || '').includes('service_point')
        );

        // 4. Fallback a cualquier servicio de Correos o Correos Express
        const anyCorreos = pool.find(
          (opt) =>
            String(opt.carrier?.code || '').toLowerCase().includes('correos') ||
            String(opt.carrier?.name || '').toLowerCase().includes('correos') ||
            String(opt.code || '').toLowerCase().includes('correos')
        );

        // 5. Si no, la mejor opción por tarifa
        const sorted = [...pool].sort((a, b) => {
          const priceA = parseFloat(a.quotes?.[0]?.price?.total?.value ?? '999');
          const priceB = parseFloat(b.quotes?.[0]?.price?.total?.value ?? '999');
          return priceA - priceB;
        });

        shippingOptionCode =
          configuredMatch?.code ||
          correosStandard?.code ||
          anyCorreos?.code ||
          sorted[0]?.code ||
          configuredHomeMethod ||
          'correos:standard';
      }
    }
  } catch (optErr) {
    console.warn('[Sendcloud Return] No se pudo resolver opción dinámica, usando estándar:', optErr.message);
  }

  // Intentamos crear con API v3
  const v3Payload = {
    from_address: {
      name: clientName,
      address_line_1: parsedClientAddress.houseNumber
        ? `${parsedClientAddress.address} ${parsedClientAddress.houseNumber}`.trim()
        : parsedClientAddress.address,
      postal_code: clientPostalCode,
      city: clientCity,
      country_code: clientCountry,
      email: clientEmail,
      phone_number: clientPhone,
    },
    to_address: {
      name: destName,
      company_name: sender.companyName || 'Puro Reset',
      address_line_1: destStreetWithNumber,
      postal_code: destPostalCode,
      city: destCity,
      country_code: destCountry,
      email: destEmail,
      phone_number: destPhone,
    },
    ...(shippingOptionCode
      ? {
          ship_with: {
            type: 'shipping_option_code',
            properties: {
              shipping_option_code: shippingOptionCode,
            },
          },
        }
      : {}),
    parcels: [
      {
        weight: {
          value: weightInGrams,
          unit: 'g',
        },
        parcel_items: parcelItems,
      },
    ],
    order_number: `RET-${resolvedOrderId}`,
  };

  let res = await fetch('https://panel.sendcloud.sc/api/v3/shipments', {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(v3Payload),
  });

  // Si v3 falla o devuelve error, intentamos v2 /api/v2/parcels con is_return: true
  if (!res.ok) {
    const v3ErrText = await res.text();
    console.warn(`[Sendcloud Return] API v3 falló (${res.status}): ${v3ErrText}. Intentando fallback v2...`);

    const v2Payload = {
      parcel: {
        name: destName,
        company_name: sender.companyName || 'Puro Reset',
        address: destStreetWithNumber,
        city: destCity,
        postal_code: destPostalCode,
        country: destCountry,
        email: clientEmail,
        telephone: clientPhone,
        is_return: true,
        order_number: `RET-${resolvedOrderId}`,
        weight: (weightInGrams / 1000).toFixed(2),
        from_name: clientName,
        from_address_1: parsedClientAddress.address,
        from_house_number: parsedClientAddress.houseNumber || '1',
        from_city: clientCity,
        from_postal_code: clientPostalCode,
        from_country: clientCountry,
      },
    };

    const v2Res = await fetch('https://panel.sendcloud.sc/api/v2/parcels', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(v2Payload),
    });

    if (v2Res.ok) {
      res = v2Res;
    } else {
      const v2ErrText = await v2Res.text();
      throw new Error(`Error en Sendcloud al emitir etiqueta de retorno: v3 (${res.status}): ${v3ErrText} | v2 (${v2Res.status}): ${v2ErrText}`);
    }
  }

  const data = await res.json();
  const shipment = data.data || data.parcel || data.shipment || {};
  const parcel = shipment.parcels?.[0] || shipment;
  const parcelId = String(parcel.id || shipment.id || Date.now());
  const trackingNumber = parcel.tracking_number || null;
  const isUnstamped = isUnstampedPost(shippingOptionCode);
  const trackingUrl = isUnstamped
    ? '#'
    : (parcel.tracking_url ||
       (trackingNumber ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(trackingNumber)}` : null));
  const carrier = isUnstamped
    ? 'Sin franqueo (Carta ordinaria)'
    : (shipment.carrier?.name || shipment.carrier?.code || 'Sendcloud');
  const shippingLabelUrl = `/api/sendcloud/label/${encodeURIComponent(parcelId)}`;

  return {
    carrier,
    parcelId,
    trackingNumber,
    trackingUrl,
    shippingLabelUrl,
    isUnstampedPost: isUnstamped,
    service: shippingOptionCode || 'return_standard',
    createdAt: new Date().toISOString(),
  };
}
