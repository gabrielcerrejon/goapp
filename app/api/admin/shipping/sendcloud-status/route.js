import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { isSendcloudConfigured, getSenderAddress } from '@/lib/shipping/sendcloud';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/admin/shipping/sendcloud-status
 * Verifica el estado de conexión con la API de Sendcloud.
 * Si las credenciales no están configuradas, devuelve explícitamente:
 * "Sendcloud no conectado. No data."
 */
export async function GET(request) {
  try {
    await verifyAdmin(request);

    if (!isSendcloudConfigured()) {
      return NextResponse.json({
        configured: false,
        connected: false,
        message: 'Sendcloud no conectado. No data.',
      });
    }

    try {
      const senderAddress = await getSenderAddress();
      return NextResponse.json({
        configured: true,
        connected: true,
        message: 'Sendcloud conectado · Control Logístico Activo',
        senderAddress: {
          city: senderAddress.city,
          country: senderAddress.country,
          postalCode: senderAddress.postalCode,
          companyName: senderAddress.companyName || '',
        },
      });
    } catch (apiError) {
      return NextResponse.json({
        configured: true,
        connected: false,
        message: 'Sendcloud no conectado. No data.',
        error: apiError.message,
      });
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return NextResponse.json(
      { configured: false, connected: false, message: 'Sendcloud no conectado. No data.', error: error.message },
      { status: 500 }
    );
  }
}
