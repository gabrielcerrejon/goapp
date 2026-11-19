import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { handleApiError } from '@/lib/security/validation';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';

export const dynamic = 'force-dynamic';

/**
 * POST /api/user/orders/[orderId]/returns/checkout
 * Genera o renueva una sesión de Stripe Checkout para pagar los gastos de la etiqueta de devolución.
 */
export async function POST(request, { params }) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'return:checkout',
      maxRequests: 10,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const userAuth = await verifyAuthToken(request);
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'Falta el identificador del pedido' }, { status: 400 });
    }

    const orderSnap = await adminDB.collection('orders').doc(String(orderId)).get();
    if (!orderSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const order = orderSnap.data();
    const isOwner = order.uid === userAuth.uid || order.userId === userAuth.uid || userAuth.admin === true;
    if (!isOwner) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    if (!order.returnId) {
      return NextResponse.json({ error: 'No existe solicitud de devolución para este pedido' }, { status: 404 });
    }

    const returnRef = adminDB.collection('returns').doc(order.returnId);
    const returnSnap = await returnRef.get();
    if (!returnSnap.exists) {
      return NextResponse.json({ error: 'Solicitud de devolución no encontrada' }, { status: 404 });
    }

    const returnData = returnSnap.data();
    if (returnData.status !== 'approved_pending_payment') {
      return NextResponse.json({
        error: `La devolución no se encuentra en estado pendiente de pago (estado actual: ${returnData.status})`,
      }, { status: 400 });
    }

    const stripe = getStripe();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://puroreset-ty.vercel.app';
    const labelCost = Number(returnData.labelCost) || 4.95;
    const body = await request.json().catch(() => ({}));
    const locale = body?.locale || 'es-ES';

    // Crear sesión de Stripe Checkout
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'eur',
            unit_amount: Math.round(labelCost * 100),
            product_data: {
              name: `Etiqueta de transporte para devolución #${returnData.userOrderNumber || orderId}`,
              description: 'Gestión oficial de recogida y retorno del paquete a través de Sendcloud',
            },
          },
          quantity: 1,
        },
      ],
      customer_email: returnData.customerEmail || userAuth.email || undefined,
      client_reference_id: returnData.id,
      metadata: {
        type: 'return_label',
        returnId: returnData.id,
        orderId: String(orderId),
        userOrderNumber: String(returnData.userOrderNumber || orderId),
      },
      success_url: `${siteUrl}/${locale}/account/orders/${orderId}?return_paid=true`,
      cancel_url: `${siteUrl}/${locale}/account/orders/${orderId}?return_cancelled=true`,
    });

    await returnRef.update({
      checkoutSessionId: session.id,
      checkoutUrl: session.url,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      checkoutUrl: session.url,
      sessionId: session.id,
      labelCost,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Return Checkout POST');
  }
}
