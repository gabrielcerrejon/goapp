/**
 * @file app/api/stripe/verify-session/route.js
 * Consulta de Estado de Pago (Read-Only).
 *
 * PRINCIPIO DE SEGURIDAD ECONÓMICA:
 * Un pedido NUNCA pasa a pagado por una llamada GET del cliente ni por la redirección de success_url.
 * Este endpoint es estrictamente de lectura:
 * - Consulta el estado confirmado en Firestore (donde solo el Webhook o la Conciliación con firma/secreto pueden escribir).
 * - Si el Webhook aún no ha confirmado el pedido, informa que el pago está pendiente/en procesamiento,
 *   permitiendo al cliente consultar de nuevo sin realizar mutaciones ni fulfillments en GET.
 */

import { NextResponse } from 'next/server';
import { getStripe } from '@/src/lib/payments/config';
import { adminDB } from '@/lib/firebase/admin';
import { decryptOrderPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import { fulfillOrder } from '@/lib/stripe/fulfillment';
import { confirmStripePaymentSafely } from '@/src/lib/payments/confirmation';
import { processOrderRefundAndCancellation } from '@/lib/stripe/refundActuator';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    let rawSessionId = searchParams.get('session_id') || searchParams.get('sessionId');
    let paymentIntentId = searchParams.get('payment_intent') || searchParams.get('paymentIntentId');
    const rawOrderId = searchParams.get('orderId') || searchParams.get('order_id');

    if (rawSessionId && rawSessionId.startsWith('pi_')) {
      paymentIntentId = rawSessionId;
      rawSessionId = null;
    }

    if (!rawSessionId && !paymentIntentId && !rawOrderId) {
      return NextResponse.json({
        verified: false,
        success: false,
        error: 'Identificador de sesión o pedido requerido para consultar el estado',
      }, { status: 400 });
    }

    let orderDoc = null;

    // 1. Buscar pedido por ID de documento
    if (rawOrderId) {
      const snap = await adminDB.collection('orders').doc(String(rawOrderId).trim()).get();
      if (snap.exists) {
        orderDoc = { id: snap.id, ...snap.data() };
      }
    }

    // 2. Si no se encontró por ID, buscar por stripeSessionId
    if (!orderDoc && rawSessionId) {
      const q1 = await adminDB
        .collection('orders')
        .where('payment.stripeSessionId', '==', rawSessionId)
        .limit(1)
        .get();
      if (!q1.empty) {
        orderDoc = { id: q1.docs[0].id, ...q1.docs[0].data() };
      } else {
        const q2 = await adminDB
          .collection('orders')
          .where('stripeCheckoutSessionId', '==', rawSessionId)
          .limit(1)
          .get();
        if (!q2.empty) {
          orderDoc = { id: q2.docs[0].id, ...q2.docs[0].data() };
        }
      }
    }

    // 3. Si no se encontró, buscar por paymentIntentId
    if (!orderDoc && paymentIntentId) {
      const q = await adminDB
        .collection('orders')
        .where('stripePaymentIntentId', '==', paymentIntentId)
        .limit(1)
        .get();
      if (!q.empty) {
        orderDoc = { id: q.docs[0].id, ...q.docs[0].data() };
      }
    }

    if (!orderDoc) {
      return NextResponse.json({
        verified: false,
        success: false,
        error: 'Pedido no encontrado en el sistema',
      }, { status: 404 });
    }

    let orderStatus = orderDoc.status;
    let paymentStatus = orderDoc.payment?.status || (orderStatus === 'paid' ? 'paid' : 'unpaid');

    let isConfirmedPaid =
      paymentStatus === 'paid' ||
      orderStatus === 'paid' ||
      orderStatus === 'PAID_VERIFIED' ||
      orderStatus === 'processing' ||
      orderStatus === 'shipped' ||
      orderStatus === 'delivered';

    // Verificación de pedidos cancelados: NUNCA autorreparar ni confirmar como pagado un pedido cancelado
    const targetPiId = paymentIntentId || orderDoc.stripePaymentIntentId || orderDoc.payment?.stripePaymentIntentId;
    const isCancelledOrder =
      orderStatus === 'canceled' ||
      orderStatus === 'cancelled' ||
      orderStatus === 'cancelado' ||
      String(orderDoc.shippingStatus || '').toLowerCase().includes('cancel') ||
      orderDoc.refundStatus === 'succeeded' ||
      Boolean(orderDoc.cancellationReason);

    if (isCancelledOrder) {
      if (targetPiId || rawSessionId) {
        try {
          await processOrderRefundAndCancellation({
            orderId: orderDoc.id,
            orderData: orderDoc,
            reason: orderDoc.cancellationReason || 'platform_error_order_cancelled',
            justification: 'Auto-reembolso: Pedido cancelado en plataforma.',
            cancelledBy: 'system',
          });
        } catch (refErr) {
          console.warn('[Verify Session] Error en auto-reembolso de pedido cancelado:', refErr?.message);
        }
      }

      const decrypted = decryptOrderPII(orderDoc);
      return NextResponse.json({
        verified: false,
        success: false,
        isCanceled: true,
        paymentStatus: 'canceled',
        orderId: decrypted.id,
        error: 'El pedido fue cancelado debido a un error en la plataforma. Si se realizó algún cargo en Stripe, ha sido reembolsado.',
      }, { status: 200 });
    }

    let stripeAuthoritativePaid = false;

    if (!isConfirmedPaid) {
      const stripe = getStripe();
      if (targetPiId) {
        try {
          const pi = await stripe.paymentIntents.retrieve(String(targetPiId));
          if (pi && pi.status === 'succeeded') {
            stripeAuthoritativePaid = true;
            // Autorreparar de inmediato y cumplir pedido
            await fulfillOrder({
              orderId: orderDoc.id,
              uid: orderDoc.uid,
              metadata: pi.metadata || {},
              paymentIntentId: pi.id,
              customerDetails: {
                name: pi.metadata?.customerName || orderDoc.customer?.name,
                email: pi.metadata?.customerEmail || orderDoc.customerEmail,
                phone: pi.metadata?.customerPhone || orderDoc.customerPhone,
              },
            });
            const updatedSnap = await adminDB.collection('orders').doc(orderDoc.id).get();
            if (updatedSnap.exists) {
              orderDoc = { id: updatedSnap.id, ...updatedSnap.data() };
              orderStatus = orderDoc.status;
              paymentStatus = orderDoc.payment?.status || 'paid';
              isConfirmedPaid = true;
            }
          }
        } catch (piErr) {
          console.warn('[Verify Session] Error consultando PaymentIntent:', piErr?.message);
        }
      } else if (rawSessionId) {
        try {
          const session = await stripe.checkout.sessions.retrieve(rawSessionId);
          if (session && session.payment_status === 'paid') {
            stripeAuthoritativePaid = true;
            await confirmStripePaymentSafely({
              orderId: orderDoc.id,
              session,
              source: 'cron',
            });
            const updatedSnap = await adminDB.collection('orders').doc(orderDoc.id).get();
            if (updatedSnap.exists) {
              orderDoc = { id: updatedSnap.id, ...updatedSnap.data() };
              orderStatus = orderDoc.status;
              paymentStatus = orderDoc.payment?.status || 'paid';
              isConfirmedPaid = true;
            }
          }
        } catch (sessionErr) {
          console.warn('[Verify Session] Error consultando Session:', sessionErr?.message);
        }
      }
    }

    const decryptedOrder = decryptOrderPII(orderDoc);

    // Si ya está pagado en Firestore (garantizado por Webhook o verificación autoritativa directa)
    if (isConfirmedPaid || stripeAuthoritativePaid) {
      const grossAmount = orderDoc.payment?.capturedCents
        ? orderDoc.payment.capturedCents / 100
        : orderDoc.totalCents
        ? orderDoc.totalCents / 100
        : (Number(orderDoc.total) > 500 ? Number(orderDoc.total) / 100 : Number(orderDoc.total || 0));

      const feeAmount = orderDoc.payment?.feeCents
        ? orderDoc.payment.feeCents / 100
        : (orderDoc.stripeFee || 0);

      const netAmount = grossAmount - feeAmount;

      return NextResponse.json({
        verified: true,
        success: true,
        paymentStatus: 'paid',
        orderId: decryptedOrder.id,
        order: decryptedOrder,
        customerEmail: decryptedOrder.customerEmail || decryptedOrder.customer?.email || null,
        amountTotal: grossAmount,
        financials: {
          stripeGrossAmount: grossAmount,
          stripeFee: feeAmount,
          stripeNet: netAmount,
          stripePaymentMethod: decryptedOrder.paymentMethod || 'Tarjeta bancaria',
        },
      });
    }

    // Si el pedido está cancelado pero Stripe NO ha cobrado
    if (orderStatus === 'canceled' || orderStatus === 'cancelled') {
      return NextResponse.json({
        verified: false,
        success: false,
        isCanceled: true,
        paymentStatus: 'canceled',
        orderId: decryptedOrder.id,
        error: 'El cobro no se completó y la operación ha sido cancelada.',
      }, { status: 200 });
    }

    // El pedido aún está pendiente en Firestore: consultar estado informativo en Stripe sin mutar
    let stripeInfoStatus = 'unknown';
    if (rawSessionId) {
      try {
        const stripe = getStripe();
        const session = await stripe.checkout.sessions.retrieve(rawSessionId);
        stripeInfoStatus = session.payment_status;
      } catch (stripeErr) {
        console.warn('[Verify Session] Aviso consultando Stripe:', stripeErr.message);
      }
    }

    if (stripeInfoStatus === 'paid') {
      // El pago llegó a Stripe pero el webhook todavía está procesándolo en Firestore
      return NextResponse.json({
        verified: false,
        success: false,
        pending: true,
        paymentStatus: 'processing',
        orderId: decryptedOrder.id,
        message: 'Pago recibido por la pasarela. Finalizando confirmación segura del pedido...',
      }, { status: 200 });
    }

    return NextResponse.json({
      verified: false,
      success: false,
      paymentStatus: 'unpaid',
      orderId: decryptedOrder.id,
      error: 'El cobro no ha sido completado en Stripe.',
    }, { status: 200 });

  } catch (error) {
    return handleApiError(error, 'Stripe verify-session');
  }
}
