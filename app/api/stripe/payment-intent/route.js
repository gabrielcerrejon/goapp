// app/api/stripe/payment-intent/route.js
import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { getOrCreateStripeCustomer } from '@/lib/stripe/customer';
import { stripeConfig } from '@/config/stripe.config';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput } from '@/lib/security/sanitize';
import { fulfillOrder } from '@/lib/stripe/fulfillment';
import { computeZeroTrustCheckout } from '@/lib/stripe/checkoutPricing';
import { encryptOrderPII, encryptAddressPII, decryptUserProfilePII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import { getOrCreateUserPendingOrder, clearUserActiveCheckout } from '@/lib/orders/deduplication';

export const dynamic = 'force-dynamic';

let cachedBizumActive = false;
let lastBizumCheck = 0;

async function isBizumActiveInStripe(stripe) {
  const now = Date.now();
  if (now - lastBizumCheck < 5 * 60 * 1000) {
    return cachedBizumActive;
  }
  try {
    const account = await stripe.accounts.retrieve();
    cachedBizumActive = account?.capabilities?.bizum_payments === 'active';
    lastBizumCheck = now;
  } catch {
    cachedBizumActive = false;
  }
  return cachedBizumActive;
}

export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'stripe:payment-intent',
      maxRequests: 25,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;

    const userDocSnap = await adminDB.collection('users').doc(uid).get();
    const rawUserData = userDocSnap.exists ? userDocSnap.data() : {};
    if (process.env.NODE_ENV !== 'development' && (userAuth.admin || rawUserData?.role === 'admin')) {
      return NextResponse.json(
        { error: 'Acción no permitida: Los administradores no pueden realizar pedidos ni compras.' },
        { status: 403 }
      );
    }

    const userData = decryptUserProfilePII(rawUserData);
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);

    const requestedShippingMethod = String(body.shippingMethod || 'home_delivery').trim();

    // 1. Cálculo Zero-Trust de artículos, stock, precios, descuentos y envío desde Firestore
    const customOrderId = body.customOrderId || null;
    const {
      itemsSnapshot,
      subtotalCents,
      shippingCostCents,
      resolvedShippingMethod,
      discountCents,
      verifiedDiscountCode,
      stripeCouponId,
      stripePromotionCodeId,
      paymentFeeCents,
      paymentFeePercentage,
      totalCents,
    } = await computeZeroTrustCheckout({
      uid,
      selectedItemIds: body.selectedItemIds,
      shippingMethod: requestedShippingMethod,
      discountCode: body.discountCode,
      customerEmail: userData?.email || body.shippingAddress?.email || body.customerEmail || null,
      customOrderId,
    });

    const shippingMethod = resolvedShippingMethod || requestedShippingMethod;

    // 2. Vincular 1:1 UID ↔ Stripe Customer con Auto-Curación (Self-Healing JIT)
    const customerId = await getOrCreateStripeCustomer(uid, userAuth);
    const stripe = getStripe();

    // 3. Sistema Antiduplicación Estricto: Reutilización o creación atómica de borrador
    const { orderRef, orderId, existingPi, isReused } = await getOrCreateUserPendingOrder({
      uid,
      totalCents,
      currency: stripeConfig.currency || 'eur',
    });

    const customerName = body.shippingAddress
      ? body.shippingAddress.recipientName ||
        body.shippingAddress.name ||
        [body.shippingAddress.firstName, body.shippingAddress.lastName].filter(Boolean).join(' ') ||
        userData?.displayName ||
        userData?.name ||
        ''
      : userData?.displayName || userData?.name || '';

    const customerEmail = userAuth.email || userData?.email || body.shippingAddress?.email || '';
    const customerPhone = body.shippingAddress?.phone || userData?.phone || '';

    const metadata = {
      orderId,
      uid,
      shippingMethod,
      shippingCost: String(shippingCostCents),
      subtotal: String(subtotalCents),
      discount: String(discountCents),
      discountCode: verifiedDiscountCode || '',
      stripeCouponId: stripeCouponId || '',
      stripePromotionCodeId: stripePromotionCodeId || '',
      paymentFee: String(paymentFeeCents),
      paymentFeePercentage: String(paymentFeePercentage),
      pointId: body.pickupPoint?.pointId ? String(body.pickupPoint.pointId) : '',
      pointName: body.pickupPoint?.pointName || '',
      pointAddress: body.pickupPoint?.pointAddress || '',
      customerName,
      customerEmail,
      customerPhone,
      invoiceRequired: String(Boolean(body.invoiceData?.required)),
      productIds: itemsSnapshot.map((i) => i.productId).join(',').slice(0, 490),
      stripeProductIds: itemsSnapshot.map((i) => i.stripeProductId || '').filter(Boolean).join(',').slice(0, 490),
      stripePriceIds: itemsSnapshot.map((i) => i.stripePriceId || '').filter(Boolean).join(',').slice(0, 490),
      ...(customOrderId ? { customOrderId: String(customOrderId), isCustomOrder: 'true' } : {}),
    };

    const paymentIntentParams = {
      amount: totalCents,
      currency: stripeConfig.currency || 'eur',
      customer: customerId,
      metadata,
    };

    const requestOrigin = request.headers.get('origin') || new URL(request.url).origin;

    if (body.paymentMethodId) {
      // Validación PCI-DSS / Zero-Trust: el PaymentMethod debe pertenecer al Stripe Customer del usuario autenticado
      try {
        const pm = await stripe.paymentMethods.retrieve(String(body.paymentMethodId));
        if (!pm) {
          return NextResponse.json(
            { error: 'Método de pago no encontrado.' },
            { status: 404 }
          );
        }
        if (pm.customer && pm.customer !== customerId) {
          return NextResponse.json(
            { error: 'No autorizado: el método de pago seleccionado no pertenece a tu cuenta.' },
            { status: 403 }
          );
        }
        if (!pm.customer) {
          await stripe.paymentMethods.attach(pm.id, { customer: customerId }).catch(() => {});
        }
      } catch {
        return NextResponse.json(
          { error: 'Método de pago no válido o no accesible en la cuenta activa de Stripe.' },
          { status: 403 }
        );
      }

      paymentIntentParams.payment_method = String(body.paymentMethodId);
      paymentIntentParams.confirm = true;
      paymentIntentParams.return_url = `${requestOrigin}/checkout/success?order_id=${orderId}`;
    } else {
      // Excluir taxativamente Klarna, Amazon Pay, Bancontact, EPS, Satispay, etc.
      // Solo permitir Tarjeta (con Apple Pay y Google Pay integrados automáticamente) y Bizum si está activo en la cuenta.
      const paymentMethodTypes = ['card'];
      const bizumActive = await isBizumActiveInStripe(stripe);
      if (bizumActive) {
        paymentMethodTypes.push('bizum');
      }
      paymentIntentParams.payment_method_types = paymentMethodTypes;
    }

    let paymentIntent = null;
    if (existingPi) {
      const hasUnwanted =
        existingPi.automatic_payment_methods?.enabled ||
        existingPi.payment_method_types?.some(t => t !== 'card' && t !== 'bizum');

      if (!hasUnwanted) {
        if (body.paymentMethodId) {
          try {
            paymentIntent = await stripe.paymentIntents.confirm(existingPi.id, {
              payment_method: String(body.paymentMethodId),
              return_url: `${requestOrigin}/checkout/success?order_id=${orderId}`,
              metadata,
            });
          } catch {
            paymentIntent = null;
          }
        } else {
          try {
            paymentIntent = await stripe.paymentIntents.update(existingPi.id, {
              amount: totalCents,
              metadata,
            });
          } catch {
            paymentIntent = null;
          }
        }
      }
    }

    if (!paymentIntent) {
      paymentIntent = await stripe.paymentIntents.create(paymentIntentParams);
    }

    let customerSessionClientSecret = null;
    try {
      const customerSession = await stripe.customerSessions.create({
        customer: customerId,
        components: {
          payment_element: {
            enabled: true,
            features: {
              payment_method_redisplay: 'enabled',
              payment_method_save: 'enabled',
              payment_method_remove: 'enabled',
              payment_method_allow_redisplay_filters: ['always', 'limited', 'unspecified'],
            },
          },
        },
      });
      customerSessionClientSecret = customerSession.client_secret;
    } catch (csErr) {
      console.warn('[PaymentIntent] No se pudo crear customerSession:', csErr.message);
    }

    // 4. Persistir pedido pendiente en Firestore con PII cifrado (AES-256-GCM)
    const encryptedOrder = encryptOrderPII({
      id: orderId,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
      uid,
      status: 'pending_payment',
      shippingStatus: 'preparando',
      ...(customOrderId ? { isCustomOrder: true, customOrderId: String(customOrderId) } : {}),
      items: itemsSnapshot,
      subtotal: subtotalCents,
      shippingCost: shippingCostCents,
      shipping: shippingCostCents,
      shippingMethod,
      pickupPoint: body.pickupPoint || null,
      shippingAddress: body.shippingAddress || null,
      customerEmail,
      customerPhone,
      customer: {
        name: customerName,
        email: customerEmail,
        phone: customerPhone,
        taxId: body.invoiceData?.taxId || body.shippingAddress?.taxId || '',
      },
      invoiceData: body.invoiceData || null,
      discount: discountCents,
      discountCode: verifiedDiscountCode,
      paymentFee: paymentFeeCents,
      paymentFeePercentage,
      total: totalCents,
      stripePaymentIntentId: paymentIntent.id,
      stripeCustomerId: customerId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await orderRef.set(encryptedOrder);

    if (paymentIntent.status === 'succeeded') {
      await clearUserActiveCheckout(uid);
      await fulfillOrder({
        orderId,
        uid,
        metadata,
        paymentIntentId: paymentIntent.id,
        customerDetails: {
          name: customerName,
          email: customerEmail,
          phone: customerPhone,
        },
      });
    }

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      customerSessionClientSecret,
      paymentIntentId: paymentIntent.id,
      status: paymentIntent.status,
      orderId,
      amount: totalCents,
      shippingCost: shippingCostCents,
      discount: discountCents,
      paymentFee: paymentFeeCents,
      currency: stripeConfig.currency || 'eur',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Stripe PaymentIntent POST');
  }
}

export async function PATCH(request) {
  try {
    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const { orderId, shippingAddress, pickupPoint, shippingMethod, paymentIntentId, verifyPayment } = body;

    if (!orderId) {
      return NextResponse.json({ error: 'Falta orderId' }, { status: 400 });
    }

    const orderRef = adminDB.collection('orders').doc(String(orderId));
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists || orderSnap.data().uid !== uid) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const existingOrderData = orderSnap.data();
    const updateData = { updatedAt: new Date().toISOString() };
    if (shippingAddress) {
      updateData.shippingAddress = encryptAddressPII(shippingAddress);
    }
    if (pickupPoint !== undefined) updateData.pickupPoint = pickupPoint;
    if (shippingMethod) updateData.shippingMethod = String(shippingMethod).trim();
    if (body.invoiceData !== undefined) updateData.invoiceData = body.invoiceData;

    await orderRef.update(updateData);

    // Si el cliente acaba de confirmar el pago en Stripe Elements, verificar con Stripe y cumplir el pedido inmediatamente
    const targetPiId = existingOrderData.stripePaymentIntentId;
    if ((verifyPayment || paymentIntentId) && targetPiId) {
      try {
        const stripe = getStripe();
        const pi = await stripe.paymentIntents.retrieve(String(targetPiId));
        if (pi && pi.status === 'succeeded' && pi.metadata?.orderId === String(orderId)) {
          await clearUserActiveCheckout(uid);
          await fulfillOrder({
            orderId: String(orderId),
            uid,
            metadata: pi.metadata || {},
            paymentIntentId: pi.id,
            customerDetails: {
              name: pi.metadata?.customerName || existingOrderData.customer?.name,
              email: pi.metadata?.customerEmail || existingOrderData.customerEmail,
              phone: pi.metadata?.customerPhone || existingOrderData.customerPhone,
            },
          });
          return NextResponse.json({ success: true, status: 'paid', orderId: String(orderId) });
        }
      } catch (verifyErr) {
        console.warn('[PaymentIntent PATCH] Error verificando pago:', verifyErr?.message);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Stripe PaymentIntent PATCH');
  }
}
