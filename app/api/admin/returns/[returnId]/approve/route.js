import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { handleApiError } from '@/lib/security/validation';
import { approveReturnRequest } from '@/lib/returns/returnManager';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/returns/[returnId]/approve
 * Aprueba una solicitud de devolución.
 * - Si returnCostPolicy es 'store': Genera inmediatamente la etiqueta de Sendcloud y la envía por Resend.
 * - Si returnCostPolicy es 'customer': Cotiza la etiqueta en Sendcloud, crea Stripe Checkout Session y notifica al cliente para pagar.
 */
export async function POST(request, { params }) {
  try {
    const adminAuth = await verifyAdmin(request);
    const { returnId } = params;

    if (!returnId) {
      return NextResponse.json({ error: 'Falta returnId' }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const { returnCostPolicyOverride, locale = 'es-ES' } = rawBody;

    const result = await approveReturnRequest({
      returnId,
      adminAuth,
      returnCostPolicyOverride,
      locale,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Admin Return Approve POST');
  }
}
