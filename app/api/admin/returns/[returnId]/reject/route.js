import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { handleApiError } from '@/lib/security/validation';
import { rejectReturnRequest } from '@/lib/returns/returnManager';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/returns/[returnId]/reject
 * Rechaza una solicitud de devolución aportando el motivo justificado.
 */
export async function POST(request, { params }) {
  try {
    const adminAuth = await verifyAdmin(request);
    const { returnId } = params;

    if (!returnId) {
      return NextResponse.json({ error: 'Falta returnId' }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const { reason, rejectionReason, locale = 'es-ES' } = rawBody;

    const finalReason = String(rejectionReason || reason || '').trim();
    if (!finalReason) {
      return NextResponse.json({ error: 'Debe especificarse el motivo del rechazo' }, { status: 400 });
    }

    const result = await rejectReturnRequest({
      returnId,
      rejectionReason: finalReason,
      adminAuth,
      locale,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Admin Return Reject POST');
  }
}
