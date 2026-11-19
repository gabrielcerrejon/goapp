import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { handleApiError } from '@/lib/security/validation';
import { decryptOrderPII } from '@/lib/security/crypto';
import { checkSendcloudParcelStatus, isProcessedWithOtherSendcloudApi } from '@/lib/shipping/sendcloud';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/returns/[returnId]
 * Obtiene los detalles completos de una devolución y los datos del pedido original.
 */
export async function GET(request, { params }) {
  try {
    await verifyAdmin(request);
    const { returnId } = params;

    if (!returnId) {
      return NextResponse.json({ error: 'Falta el identificador de la devolución' }, { status: 400 });
    }

    const returnSnap = await adminDB.collection('returns').doc(String(returnId)).get();
    if (!returnSnap.exists) {
      return NextResponse.json({ error: 'Devolución no encontrada' }, { status: 404 });
    }

    const returnData = { id: returnSnap.id, ...returnSnap.data() };

    if (!isProcessedWithOtherSendcloudApi(returnData) && returnData.returnParcelId) {
      try {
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

    // Obtener información del pedido original
    let orderData = null;
    if (returnData.orderId) {
      const orderSnap = await adminDB.collection('orders').doc(returnData.orderId).get();
      if (orderSnap.exists) {
        orderData = decryptOrderPII({ id: orderSnap.id, ...orderSnap.data() });
        if (returnData.isDifferentSendcloudApi && !orderData.isDifferentSendcloudApi) {
          orderData.isDifferentSendcloudApi = true;
          orderData.sendcloudApiMismatch = true;
          orderData.sendcloudApiNote = 'procesado con otra api de sendcloud';
          orderSnap.ref.update({
            isDifferentSendcloudApi: true,
            sendcloudApiMismatch: true,
            sendcloudApiNote: 'procesado con otra api de sendcloud',
          }).catch(() => {});
        }
      }
    }

    return NextResponse.json({
      success: true,
      returnRequest: returnData,
      order: orderData,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Admin Return Detail GET');
  }
}
