import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSendcloudServicePoints } from '@/lib/shipping/sendcloud';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'shipping:inpost',
      maxRequests: 30,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const { searchParams } = new URL(request.url);
    const postalCode = searchParams.get('postalCode') || searchParams.get('postcode') || '';
    const country = (searchParams.get('country') || 'ES').replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase();
    const carrier = (searchParams.get('carrier') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '30', 10)));

    const cleanZip = String(postalCode || '').trim().replace(/[^0-9a-zA-Z -]/g, '').slice(0, 12);

    if (!cleanZip) {
      return NextResponse.json(
        { error: 'Debes proporcionar un código postal válido.' },
        { status: 400 }
      );
    }

    // Consulta la API oficial de Service Points de Sendcloud (valida claves mediante Fail-Fast Env Guard)
    const scPoints = await getSendcloudServicePoints({
      postalCode: cleanZip,
      country,
      carrier,
    });

    return NextResponse.json({
      success: true,
      provider: 'sendcloud',
      count: scPoints.length,
      points: scPoints.slice(0, limit),
    });
  } catch (error) {
    return handleApiError(error, 'Sendcloud Service Points');
  }
}
