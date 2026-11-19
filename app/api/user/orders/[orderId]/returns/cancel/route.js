import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { handleApiError } from '@/lib/security/validation';
import { adminDB } from '@/lib/firebase/admin';
import { cancelSendcloudParcel } from '@/lib/shipping/sendcloud';
import { hasSendcloudTakenControl } from '@/lib/shipping/trackingUrl';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/user/orders/[orderId]/returns/cancel
 * Permite al usuario anular su solicitud de devolución antes de que el paquete sea entregado o escaneado por el transportista.
 */
export async function POST(request, { params }) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'return:cancel',
      maxRequests: 5,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const userAuth = await verifyAuthToken(request);
    const { orderId } = params;
    const cleanOrderId = String(orderId || '').replace(/^RET-/, '');

    if (!cleanOrderId) {
      return NextResponse.json({ error: 'Falta el identificador del pedido' }, { status: 400 });
    }

    const orderRef = adminDB.collection('orders').doc(cleanOrderId);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const orderData = orderSnap.data();
    if (orderData.uid && orderData.uid !== userAuth.uid) {
      return NextResponse.json({ error: 'No tienes autorización para gestionar este pedido' }, { status: 403 });
    }

    const returnId = orderData.returnId;
    let returnDoc = null;
    let returnData = null;
    if (returnId) {
      const rSnap = await adminDB.collection('returns').doc(String(returnId)).get();
      if (rSnap.exists) {
        returnDoc = rSnap;
        returnData = rSnap.data();
      }
    }

    if (!returnDoc) {
      const qSnap = await adminDB.collection('returns').where('orderId', '==', cleanOrderId).limit(1).get();
      if (!qSnap.empty) {
        returnDoc = qSnap.docs[0];
        returnData = returnDoc.data();
      }
    }

    if (!returnDoc || !returnData) {
      return NextResponse.json({ error: 'No se encontró una devolución activa para este pedido' }, { status: 404 });
    }

    // El proceso de devolución SOLO se puede cancelar hasta que no se envíe (escanee) la etiqueta
    if (
      returnData.status === 'picked_up' ||
      returnData.status === 'in_transit' ||
      returnData.status === 'delivered' ||
      returnData.status === 'refunded' ||
      hasSendcloudTakenControl(returnData) ||
      orderData.shippingStatus === 'entregado al repartidor'
    ) {
      return NextResponse.json(
        {
          error:
            'La etiqueta ya ha sido escaneada o recibida por el transportista. El paquete está en manos de la logística y la devolución no puede anularse.',
        },
        { status: 400 }
      );
    }

    // Cancelar el paquete en Sendcloud si existe returnParcelId
    const parcelIdToCancel = returnData.returnParcelId || orderData.returnParcelId;
    if (parcelIdToCancel) {
      try {
        await cancelSendcloudParcel(parcelIdToCancel);
      } catch (scErr) {
        console.warn(`[ReturnCancel] Error al anular parcel ${parcelIdToCancel} en Sendcloud:`, scErr.message);
      }
    }

    const nowIso = new Date().toISOString();

    // Actualizar documento de retorno
    await returnDoc.ref.update({
      status: 'cancelled',
      cancelledAt: nowIso,
      cancelledBy: userAuth.uid,
      cancellationReason: 'customer_cancelled',
      updatedAt: nowIso,
    });

    // Restaurar pedido al estado entregado
    await orderRef.update({
      shippingStatus: 'entregado',
      returnStatus: 'cancelled',
      withdrawalRequested: false,
      returnCancelledAt: nowIso,
      updatedAt: nowIso,
    });

    return NextResponse.json({
      success: true,
      message: 'Devolución cancelada con éxito. El pedido continúa como entregado.',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Return Cancel POST');
  }
}
