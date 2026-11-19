import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { getStripe } from '@/lib/stripe/server';
import { fulfillOrder } from '@/lib/stripe/fulfillment';
import { decryptOrderPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import {
  isOrderCancelled,
  isOrderRefunded,
  getActiveStripeAccountId,
} from '@/lib/stripe/metrics';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;

    let ordersSnap;
    try {
      ordersSnap = await adminDB
        .collection('orders')
        .where('uid', '==', uid)
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get();
    } catch {
      ordersSnap = await adminDB.collection('orders').where('uid', '==', uid).limit(10).get();
    }

    const stripe = getStripe();
    const activeAccountId = stripe ? await getActiveStripeAccountId(stripe).catch(() => null) : null;

    if (!ordersSnap.empty) {
      let hasReconciled = false;
      for (const doc of ordersSnap.docs) {
        const data = doc.data();
        const s = String(data.status || '').toLowerCase().trim();
        const isCancelled = isOrderCancelled(data);

        // Solo intentar reconciliar pagos si está pendiente y tiene identificador de Stripe
        if (!isCancelled && (s === 'pending_payment' || s === 'pending') && (data.stripeCheckoutSessionId || data.stripePaymentIntentId)) {
          try {
            if (data.stripeCheckoutSessionId) {
              const session = await stripe.checkout.sessions.retrieve(data.stripeCheckoutSessionId).catch(() => null);
              if (session && session.payment_status === 'paid' && (session.metadata?.orderId === doc.id || session.client_reference_id === doc.id)) {
                await fulfillOrder({
                  orderId: doc.id,
                  uid,
                  metadata: session.metadata || {},
                  paymentIntentId:
                    typeof session.payment_intent === 'string'
                      ? session.payment_intent
                      : session.payment_intent?.id,
                  customerDetails: session.customer_details || {},
                  stripeSessionId: session.id,
                });
                hasReconciled = true;
              }
            } else if (data.stripePaymentIntentId) {
              const targetPi = await stripe.paymentIntents.retrieve(data.stripePaymentIntentId).catch(() => null);
              if (targetPi && targetPi.status === 'succeeded' && targetPi.metadata?.orderId === doc.id) {
                await fulfillOrder({
                  orderId: doc.id,
                  uid,
                  metadata: targetPi.metadata || {},
                  paymentIntentId: targetPi.id,
                  customerDetails: {
                    name: targetPi.metadata?.customerName,
                    email: targetPi.metadata?.customerEmail,
                    phone: targetPi.metadata?.customerPhone,
                  },
                });
                hasReconciled = true;
              }
            }
          } catch {
            // Ignorar si el ID pertenecía a otra cuenta de Stripe
          }
        }
      }

      if (hasReconciled) {
        ordersSnap = await adminDB.collection('orders').where('uid', '==', uid).limit(10).get();
      }
    }

    const candidateDocs = ordersSnap.docs.map((doc) => decryptOrderPII({ id: doc.id, ...doc.data() }));

    const pisToCheck = candidateDocs
      .map((d) => d.stripePaymentIntentId || d.payment?.stripePaymentIntentId)
      .filter((pi) => Boolean(pi && typeof pi === 'string'));

    const uniquePis = Array.from(new Set(pisToCheck));
    const piValidityMap = new Map();

    if (stripe && uniquePis.length > 0) {
      await Promise.all(
        uniquePis.map(async (piId) => {
          try {
            const pi = await stripe.paymentIntents.retrieve(piId).catch(() => null);
            if (!pi) {
              piValidityMap.set(piId, { valid: false, status: null });
            } else {
              const hasCharge = (pi.amount_received && pi.amount_received > 0) || (pi.charges?.data?.some((c) => c.paid));
              const isConfirmed = pi.status === 'succeeded' || pi.status === 'processing' || Boolean(hasCharge);
              piValidityMap.set(piId, { valid: isConfirmed, status: pi.status, hasCharge: Boolean(hasCharge) });
            }
          } catch {
            piValidityMap.set(piId, { valid: false, status: null });
          }
        })
      );
    }

    const orders = candidateDocs
      .filter((order) => {
        const s = String(order.status || '').toLowerCase().trim();
        const paymentStatus = String(order.payment?.status || order.stripePaymentStatus || '').toLowerCase().trim();

        // 1. Descartar borradores no completados o pendientes de pago (checkout sin finalizar)
        if (
          s === 'pending' ||
          s === 'pending_payment' ||
          s === 'unpaid' ||
          s === 'superseded' ||
          s === 'expired' ||
          s === 'stock_reserved' ||
          s === 'stock_reservation_failed' ||
          s === 'draft'
        ) {
          return false;
        }

        // Si el estado de pago explícitamente es 'unpaid', no está confirmado
        if (paymentStatus === 'unpaid') {
          return false;
        }

        // 2. Si tiene stripeAccountId registrado y no coincide con la cuenta activa, descartar
        if (activeAccountId && order.stripeAccountId && order.stripeAccountId !== activeAccountId) {
          return false;
        }

        const piId = order.stripePaymentIntentId || order.payment?.stripePaymentIntentId;

        // 3. Confirmación estricta de cobro por Stripe:
        // Debe ser un estado pagado/procesado/enviado o tener comprobante de pago
        const isPaidStatus = [
          'paid',
          'paid_verified',
          'processing',
          'preparando',
          'shipped',
          'enviado',
          'delivered',
          'entregado',
          'completed',
          'refunded',
          'reembolsado',
          'en proceso de devolución',
          'en proceso de devolucion'
        ].includes(s);

        const hasPaymentProof =
          paymentStatus === 'paid' ||
          paymentStatus === 'succeeded' ||
          paymentStatus === 'captured' ||
          paymentStatus === 'refunded' ||
          Boolean(order.paidAt) ||
          Boolean(order.payment?.paidAt) ||
          (typeof order.payment?.capturedCents === 'number' && order.payment.capturedCents > 0);

        if (!isPaidStatus && !hasPaymentProof) {
          return false;
        }

        // 4. Si tiene PaymentIntent y Stripe está conectado, comprobar si existe y si fue procesado
        if (stripe && piId) {
          const piInfo = piValidityMap.get(piId);
          // El PaymentIntent debe ser válido en la cuenta activa de Stripe (succeeded, processing o con cargo real)
          if (!piInfo || !piInfo.valid) {
            return false;
          }
        }

        return true;
      })
      .map((decrypted) => {
        const getMillis = (val) => {
          if (!val) return 0;
          if (typeof val.toDate === 'function') return val.toDate().getTime();
          if (typeof val.toMillis === 'function') return val.toMillis();
          const sec = val.seconds ?? val._seconds;
          if (typeof sec === 'number') return sec * 1000;
          if (typeof val === 'number') return val;
          const parsed = new Date(val).getTime();
          return isNaN(parsed) ? 0 : parsed;
        };

        const rawCreatedMs = getMillis(decrypted.createdAt) || getMillis(decrypted.paidAt);
        const isoCreated = rawCreatedMs ? new Date(rawCreatedMs).toISOString() : new Date().toISOString();
        const rawUpdatedMs = getMillis(decrypted.updatedAt) || rawCreatedMs;
        const isoUpdated = rawUpdatedMs ? new Date(rawUpdatedMs).toISOString() : isoCreated;

        const isCancelled = isOrderCancelled(decrypted);
        const isRefunded = isOrderRefunded(decrypted);

        let resolvedStatus = decrypted.status;
        let resolvedShippingStatus = decrypted.shippingStatus;

        if (isRefunded) {
          resolvedStatus = 'refunded';
          resolvedShippingStatus = 'reembolsado';
        } else if (isCancelled) {
          resolvedStatus = 'cancelled';
          resolvedShippingStatus = 'cancelado';
        }

        return {
          ...decrypted,
          status: resolvedStatus,
          shippingStatus: resolvedShippingStatus,
          createdAt: isoCreated,
          updatedAt: isoUpdated,
          _sortTime: rawCreatedMs,
        };
      })
      .sort((a, b) => b._sortTime - a._sortTime);

    return NextResponse.json({ orders });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Orders GET');
  }
}
