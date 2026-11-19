import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput } from '@/lib/security/sanitize';
import { decryptOrderPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import { call_email } from '@/lib/email/resend';

export const dynamic = 'force-dynamic';

/**
 * Función de desistimiento en línea (Directiva UE 2023/2673 / Art. 11 bis Dir 2011/83/UE / Art. 102 TRLGDCU)
 * Permite al consumidor registrar su solicitud de desistimiento y recibir un acuse de recibo inmediato en soporte duradero.
 */
export async function POST(request, { params }) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'order:withdrawal',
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
    const { reason = '', items = [] } = body;

    const orderRef = adminDB.collection('orders').doc(String(orderId));
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const orderData = orderSnap.data();

    const isOwner = orderData.uid === uid || userAuth.admin === true;
    if (!isOwner) {
      return NextResponse.json({ error: 'No autorizado para tramitar desistimiento de este pedido' }, { status: 403 });
    }

    if (orderData.status === 'cancelled') {
      return NextResponse.json({ error: 'Este pedido ya se encuentra cancelado' }, { status: 400 });
    }

    if (orderData.withdrawalRequested) {
      return NextResponse.json({
        message: 'El desistimiento de este pedido ya ha sido registrado previamente.',
        withdrawalRequestedAt: orderData.withdrawalRequestedAt,
      });
    }

    let returnAddress = 'Puro Reset - Devoluciones, Calle Real 1, 28890 Loeches, Madrid, España';
    try {
      const configSnap = await adminDB.collection('settings').doc('store_config').get();
      if (configSnap.exists) {
        returnAddress = configSnap.data()?.returnAddress || returnAddress;
      }
    } catch {}
    const withdrawalDate = new Date().toISOString();

    const withdrawalPayload = {
      requestedAt: withdrawalDate,
      requestedBy: uid,
      comments: String(reason || '').trim(),
      items: items.length > 0 ? items : (orderData.items || []),
      status: 'pending_return',
      returnAddress,
    };

    await orderRef.update({
      withdrawalRequested: true,
      withdrawalRequestedAt: withdrawalDate,
      withdrawalDetails: withdrawalPayload,
      updatedAt: new Date().toISOString(),
    });

    // Envío del acuse de recibo en soporte duradero (email)
    const customerEmail = orderData.customerEmail || orderData.email || userAuth.email;
    const customerName = orderData.customerName || orderData.name || 'Cliente';

    if (customerEmail) {
      try {
        await call_email('order_withdrawal', {
          toEmail: customerEmail,
          customerName,
          orderId: String(orderId),
          withdrawalDate,
          items: withdrawalPayload.items,
          returnAddress,
        });
      } catch (emailErr) {
        console.error('Error enviando acuse de recibo de desistimiento:', emailErr);
      }
    }

    const updatedSnap = await orderRef.get();
    const decryptedOrder = decryptOrderPII({ id: String(orderId), ...updatedSnap.data() });

    return NextResponse.json({
      success: true,
      message: 'Declaración de desistimiento registrada formalmente. Se ha enviado un acuse de recibo por correo electrónico con las instrucciones de devolución.',
      withdrawalDate,
      returnAddress,
      order: decryptedOrder,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Withdrawal POST');
  }
}
