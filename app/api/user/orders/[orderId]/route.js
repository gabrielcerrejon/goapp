import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { getStripe } from '@/lib/stripe/server';
import { fulfillOrder } from '@/lib/stripe/fulfillment';
import { decryptOrderPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import { isOrderCancelled, isOrderRefunded } from '@/lib/stripe/metrics';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'orderId es requerido' }, { status: 400 });
    }

    const docRef = adminDB.collection('orders').doc(String(orderId));
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    let orderData = docSnap.data();

    const isOwner = orderData.uid === uid || decodedToken.admin === true;
    if (!isOwner) {
      return NextResponse.json({ error: 'No autorizado para ver este pedido' }, { status: 403 });
    }

    if (orderData.status === 'pending_payment' && (orderData.stripeCheckoutSessionId || orderData.stripePaymentIntentId)) {
      const stripe = getStripe();
      try {
        if (orderData.stripeCheckoutSessionId) {
          const session = await stripe.checkout.sessions.retrieve(orderData.stripeCheckoutSessionId).catch(() => null);
          if (session && session.payment_status === 'paid' && (session.metadata?.orderId === String(orderId) || session.client_reference_id === String(orderId))) {
            const res = await fulfillOrder({
              orderId: String(orderId),
              uid,
              metadata: session.metadata || {},
              paymentIntentId:
                typeof session.payment_intent === 'string'
                  ? session.payment_intent
                  : session.payment_intent?.id,
              customerDetails: session.customer_details || {},
              stripeSessionId: session.id,
            });
            if (res?.order) {
              orderData = res.order;
            }
          }
        } else if (orderData.stripePaymentIntentId) {
          const targetPi = await stripe.paymentIntents.retrieve(orderData.stripePaymentIntentId).catch(() => null);
          if (targetPi && targetPi.status === 'succeeded' && targetPi.metadata?.orderId === String(orderId)) {
            const res = await fulfillOrder({
              orderId: String(orderId),
              uid,
              metadata: targetPi.metadata || {},
              paymentIntentId: targetPi.id,
              customerDetails: {
                name: targetPi.metadata?.customerName,
                email: targetPi.metadata?.customerEmail,
                phone: targetPi.metadata?.customerPhone,
              },
            });
            if (res?.order) {
              orderData = res.order;
            }
          }
        }
      } catch {
        // Ignorar si el ID pertenecía a una cuenta anterior de Stripe tras rotación de claves
      }
    }

    const decrypted = decryptOrderPII({ id: docSnap.id, ...orderData });

    const rawCreated = decrypted.createdAt?.toDate
      ? decrypted.createdAt.toDate().getTime()
      : typeof decrypted.createdAt === 'string'
      ? new Date(decrypted.createdAt).getTime()
      : decrypted.createdAt || 0;
    const rawUpdated = decrypted.updatedAt?.toDate
      ? decrypted.updatedAt.toDate().getTime()
      : typeof decrypted.updatedAt === 'string'
      ? new Date(decrypted.updatedAt).getTime()
      : decrypted.updatedAt || 0;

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

    return NextResponse.json({
      ...decrypted,
      status: resolvedStatus,
      shippingStatus: resolvedShippingStatus,
      createdAt: rawCreated,
      updatedAt: rawUpdated,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Order Detail GET');
  }
}
