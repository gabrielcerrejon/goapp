import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { handleApiError } from '@/lib/security/validation';
import { receiveReturnAndRefund } from '@/lib/returns/returnManager';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/returns/[returnId]/receive
 * Marca el paquete como recibido físicamente en el almacén por el administrador,
 * desglosa el reembolso restando los costes de devolución y ejecuta la llamada
 * segura a la API de Stripe (inmune a productos eliminados o archivados).
 */
export async function POST(request, { params }) {
  try {
    const adminAuth = await verifyAdmin(request);
    const { returnId } = params;

    if (!returnId) {
      return NextResponse.json({ error: 'Falta el identificador de la devolución (returnId)' }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const { locale = 'es-ES' } = rawBody;

    const result = await receiveReturnAndRefund({
      returnId,
      adminAuth,
      locale,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Admin Return Receive & Refund POST');
  }
}
