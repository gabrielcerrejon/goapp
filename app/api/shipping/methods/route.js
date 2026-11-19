import { NextResponse } from 'next/server';
import { getSendcloudShippingOptions } from '@/lib/shipping/sendcloud';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Normaliza y formatea las opciones de envío obtenidas dinámicamente de la cuenta activa de Sendcloud.
 */
function mapSendcloudOption(opt) {
  const code = opt.code || '';
  const carrierName = opt.carrier?.name || 'Transportista';
  const isPickupPoint = Boolean(
    opt.requirements?.is_service_point_required ||
      opt.functionalities?.last_mile === 'service_point' ||
      opt.functionalities?.last_mile === 'locker' ||
      code.includes('service_point')
  );

  let estimatedDays = '48-72 horas';
  let badge = 'Estándar';
  let price = 399;
  let description = 'Entrega directamente en tu dirección.';

  if (isPickupPoint) {
    price = 389;
    badge = 'Económico · 24/7';
    estimatedDays = '24-48 horas';
    description = 'Recogida sin esperas en taquillas automáticas (Lockers 24h) o comercios colaboradores.';
  } else if (code.includes('express') || code.includes('paq24') || code.includes('epaq24')) {
    price = 499;
    badge = 'Urgente 24h';
    estimatedDays = '24 horas laborables';
    description = 'Entrega prioritaria exprés a domicilio.';
  } else if (code.includes('premium')) {
    price = 449;
    badge = 'Prioritario';
    estimatedDays = '24-48 horas';
    description = 'Entrega preferente a domicilio con seguimiento continuo.';
  }

  return {
    id: code,
    code,
    name: opt.name || `${carrierName} (${badge})`,
    carrier: carrierName,
    carrierCode: opt.carrier?.code || '',
    isPickupPoint,
    estimatedDays,
    badge,
    price,
    description,
  };
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const postalCode = (searchParams.get('postalCode') || '').trim();
    const country = (searchParams.get('country') || 'ES').toUpperCase().slice(0, 2);
    const weightGrams = Math.max(100, parseInt(searchParams.get('weight') || '500', 10) || 500);

    // Obtiene opciones dinámicamente desde la cuenta activa de Sendcloud (valida claves vía Fail-Fast Env Guard)
    const rawOptions = await getSendcloudShippingOptions({
      toPostalCode: postalCode || undefined,
      country,
      weightGrams,
    });

    const formatted = rawOptions.map(mapSendcloudOption);

    formatted.sort((a, b) => {
      if (a.isPickupPoint && !b.isPickupPoint) return 1;
      if (!a.isPickupPoint && b.isPickupPoint) return -1;

      if (a.isPickupPoint && b.isPickupPoint) {
        const aInpost = a.carrier?.toLowerCase().includes('inpost') || a.code?.startsWith('inpost');
        const bInpost = b.carrier?.toLowerCase().includes('inpost') || b.code?.startsWith('inpost');
        if (aInpost && !bInpost) return -1;
        if (!aInpost && bInpost) return 1;
      } else {
        const aCorreosStd = a.code === 'correos:standard' || a.name?.toLowerCase().includes('estandar') || a.name?.toLowerCase().includes('estándar');
        const bCorreosStd = b.code === 'correos:standard' || b.name?.toLowerCase().includes('estandar') || b.name?.toLowerCase().includes('estándar');
        if (aCorreosStd && !bCorreosStd) return -1;
        if (!aCorreosStd && bCorreosStd) return 1;
      }

      return a.price - b.price;
    });

    return NextResponse.json({
      success: true,
      provider: 'sendcloud',
      count: formatted.length,
      methods: formatted,
    });
  } catch (error) {
    return handleApiError(error, 'Sendcloud Shipping Methods');
  }
}
