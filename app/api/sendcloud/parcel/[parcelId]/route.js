import { NextResponse } from 'next/server';
import { checkSendcloudParcelStatus } from '@/lib/shipping/sendcloud';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/sendcloud/parcel/[parcelId]
 * Consulta el estado en vivo de un paquete en Sendcloud.
 * Si devuelve 404, reporta exists: false, isDifferentApi: true, message: 'procesado con otra api de sendcloud'.
 */
export async function GET(request, { params }) {
  try {
    const { parcelId } = params;
    if (!parcelId) {
      return NextResponse.json({ error: 'Falta parcelId' }, { status: 400 });
    }

    const result = await checkSendcloudParcelStatus(parcelId);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
