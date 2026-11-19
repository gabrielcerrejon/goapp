import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { processOrderRefundAndCancellation } from '@/lib/stripe/refundActuator';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput } from '@/lib/security/sanitize';
import { decryptOrderPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import { hasSendcloudTakenControl } from '@/lib/shipping/trackingUrl';

export const dynamic = 'force-dynamic';

const NON_CANCELLABLE_SHIPPING_STATES = new Set([
  'enviado',
  'en tránsito',
  'en_transito',
  'in_transit',
  'listo para recoger',
  'listo_para_recoger',
  'ready_for_pickup',
  'entregado',
  'delivered',
]);

export async function POST(request, { params }) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'order:cancel',
      maxRequests: 10,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'Falta el identificador del pedido' }, { status: 400 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const { reason = 'requested_by_customer', justification = '' } = body;

    const cleanJustification = String(justification || '').trim() || 'Cancelación/desistimiento solicitado por el cliente (Art. 102 TRLGDCU)';

    const orderRef = adminDB.collection('orders').doc(String(orderId));
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const orderData = orderSnap.data();

    const isOwner = orderData.uid === uid || userAuth.admin === true;
    if (!isOwner) {
      return NextResponse.json({ error: 'No autorizado para cancelar este pedido' }, { status: 403 });
    }

    if (orderData.status === 'cancelled') {
      return NextResponse.json({ error: 'Este pedido ya se encuentra cancelado' }, { status: 400 });
    }

    const normShipping = String(orderData.shippingStatus || '').toLowerCase().trim();
    if (
      hasSendcloudTakenControl(orderData) ||
      NON_CANCELLABLE_SHIPPING_STATES.has(normShipping) ||
      orderData.status === 'shipped' ||
      orderData.status === 'delivered' ||
      orderData.status === 'entregado'
    ) {
      return NextResponse.json(
        {
          error:
            'El pedido ya ha sido entregado al transportista y se encuentra en camino (o entregado). Ya no es posible cancelarlo directamente. Podrás tramitar su devolución una vez lo hayas recibido.',
        },
        { status: 400 }
      );
    }

    const refundResult = await processOrderRefundAndCancellation({
      orderId: String(orderId),
      orderData,
      reason,
      justification: cleanJustification,
      cancelledBy: userAuth.admin ? 'admin' : 'customer',
    });

    const updatedSnap = await orderRef.get();
    const decryptedOrder = decryptOrderPII({ id: String(orderId), ...updatedSnap.data() });

    return NextResponse.json({
      success: true,
      message: 'Pedido cancelado con éxito. El reembolso se ha tramitado de forma automática a través de Stripe.',
      order: decryptedOrder,
      refundInfo: refundResult,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Cancel Order POST');
  }
}
