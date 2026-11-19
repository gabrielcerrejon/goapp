import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput } from '@/lib/security/sanitize';
import { handleApiError } from '@/lib/security/validation';
import { createReturnRequest } from '@/lib/returns/returnManager';
import { adminDB } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

/**
 * POST /api/user/orders/[orderId]/returns
 * Registra una solicitud formal de devolución de un pedido entregado.
 */
export async function POST(request, { params }) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'return:create',
      maxRequests: 10,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const userAuth = await verifyAuthToken(request);
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'Falta el identificador del pedido' }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);

    const {
      reason = '',
      items = [],
      images = [],
      customerNotes = '',
      locale = 'es-ES',
    } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: 'Debes seleccionar al menos una prenda para tramitar la devolución.' },
        { status: 400 }
      );
    }

    const result = await createReturnRequest({
      orderId,
      userId: userAuth.uid,
      items,
      reason,
      images,
      customerNotes,
      userAuth,
      locale,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Return POST');
  }
}

/**
 * GET /api/user/orders/[orderId]/returns
 * Consulta el estado de la devolución asociada a un pedido.
 */
export async function GET(request, { params }) {
  try {
    const userAuth = await verifyAuthToken(request);
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'Falta el identificador del pedido' }, { status: 400 });
    }

    // Buscar en orders para verificar pertenencia
    const orderSnap = await adminDB.collection('orders').doc(String(orderId)).get();
    if (!orderSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const orderData = orderSnap.data();
    const isOwner = orderData.uid === userAuth.uid || orderData.userId === userAuth.uid || userAuth.admin === true;
    if (!isOwner) {
      return NextResponse.json({ error: 'No autorizado para consultar este pedido' }, { status: 403 });
    }

    if (!orderData.returnId) {
      return NextResponse.json({ hasReturn: false, returnRequest: null });
    }

    const returnSnap = await adminDB.collection('returns').doc(orderData.returnId).get();
    if (!returnSnap.exists) {
      return NextResponse.json({ hasReturn: false, returnRequest: null });
    }

    const returnData = { id: returnSnap.id, ...returnSnap.data() };
    if (!returnData.isDifferentSendcloudApi && returnData.returnParcelId) {
      try {
        const { checkSendcloudParcelStatus } = await import('@/lib/shipping/sendcloud');
        const pCheck = await checkSendcloudParcelStatus(returnData.returnParcelId);
        if (pCheck?.isDifferentApi) {
          returnData.isDifferentSendcloudApi = true;
          returnData.sendcloudApiMismatch = true;
          returnData.sendcloudApiNote = 'procesado con otra api de sendcloud';
          returnSnap.ref.update({
            isDifferentSendcloudApi: true,
            sendcloudApiMismatch: true,
            sendcloudApiNote: 'procesado con otra api de sendcloud',
          }).catch(() => {});
        }
      } catch (_) {}
    }

    return NextResponse.json({
      hasReturn: true,
      returnRequest: returnData,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Return GET');
  }
}
