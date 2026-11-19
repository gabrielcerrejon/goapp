import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe, CURRENCY, getStripeCredentials } from '@/src/lib/payments/config';
import { getOrCreateStripeCustomer } from '@/lib/stripe/customer';
import { Timestamp } from 'firebase-admin/firestore';
import storeConfig from '@/config/store.config';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput } from '@/lib/security/sanitize';
import { computeZeroTrustCheckout } from '@/lib/stripe/checkoutPricing';
import { encryptOrderPII, decryptUserProfilePII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import { getOrCreateUserPendingOrder } from '@/lib/orders/deduplication';

export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'stripe:checkout',
      maxRequests: 20,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;

    const userDocSnap = await adminDB.collection('users').doc(uid).get();
    const rawUserData = userDocSnap.exists ? userDocSnap.data() : {};
    if (userAuth.admin || rawUserData?.role === 'admin') {
      return NextResponse.json(
        { error: 'Acción no permitida: Los administradores no pueden realizar pedidos ni compras.' },
        { status: 403 }
      );
    }

    const userData = decryptUserProfilePII(rawUserData);
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);

    const requestedShippingMethod = String(body.shippingMethod || 'home_delivery').trim();
    const requestedLocale = String(body.locale || 'es-ES').trim();
    const activeLocale = ['es-ES', 'en-US', 'fr-FR'].includes(requestedLocale) ? requestedLocale : 'es-ES';
    let stripeLocale = 'es';
    if (activeLocale.startsWith('en')) stripeLocale = 'en';
    else if (activeLocale.startsWith('fr')) stripeLocale = 'fr';
    const pickupPoint = body.pickupPoint || null;
    const shippingAddress = body.shippingAddress || null;
    const customOrderId = body.customOrderId || null;

    // 0. Pre-flight de Conexión Segura con Stripe (Fail closed -> 503 si la pasarela no responde)
    let stripe;
    let isLivemode = false;
    let stripeAccountId = null;
    try {
      const creds = getStripeCredentials();
      isLivemode = creds.isLivemode;
      stripe = getStripe();
      const [_, acct] = await Promise.all([
        stripe.balance.retrieve(),
        stripe.accounts.retrieve().catch(() => null),
      ]);
      stripeAccountId = acct?.id || null;
    } catch (stripePreflightErr) {
      console.error('[Stripe create-checkout] Fallo de conexión o credenciales en Stripe:', stripePreflightErr?.message);
      return NextResponse.json(
        { error: 'La pasarela de pago no está disponible temporalmente. Inténtalo más tarde.' },
        { status: 503 }
      );
    }

    // 1. Cálculo Zero-Trust de artículos, stock, precios, descuentos y envío desde Firestore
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
      customerEmail: userData?.email || shippingAddress?.email || body.customerEmail || null,
      customOrderId,
    });

    const shippingMethod = resolvedShippingMethod || requestedShippingMethod;

    const storeCurrency = (storeConfig.currency || 'eur').toLowerCase();
    const line_items = [];

    for (const item of itemsSnapshot) {
      if (item.stripePriceId && typeof item.stripePriceId === 'string' && item.stripePriceId.startsWith('price_')) {
        line_items.push({
          price: item.stripePriceId,
          quantity: item.quantity,
        });
      } else {
        const priceDataObj = {
          currency: storeCurrency,
          unit_amount: item.price,
        };

        if (item.stripeProductId && typeof item.stripeProductId === 'string' && item.stripeProductId.startsWith('prod_')) {
          priceDataObj.product = item.stripeProductId;
        } else {
          priceDataObj.product_data = {
            name: item.name,
            ...(item.image && (item.image.startsWith('http://') || item.image.startsWith('https://'))
              ? { images: [item.image] }
              : {}),
          };
        }

        if (item.isRecurring) {
          priceDataObj.recurring = {
            interval: item.recurringInterval || 'month',
          };
        }

        line_items.push({
          price_data: priceDataObj,
          quantity: item.quantity,
        });
      }
    }

    if (shippingCostCents > 0) {
      line_items.push({
        price_data: {
          currency: storeCurrency,
          product_data: {
            name:
              shippingMethod === 'inpost_pudo'
                ? 'Recogida en Punto Pack / Taquilla'
                : 'Envío Estándar a Domicilio',
            description: pickupPoint
              ? `${pickupPoint.pointName} — ${pickupPoint.pointAddress}`
              : 'Envío a domicilio',
          },
          unit_amount: shippingCostCents,
        },
        quantity: 1,
      });
    }

    if (paymentFeeCents > 0) {
      line_items.push({
        price_data: {
          currency: storeCurrency,
          product_data: {
            name: 'Gastos de gestión de pago',
            description: `Tramitación y gestión de pago seguro (${paymentFeePercentage}%)`,
          },
          unit_amount: paymentFeeCents,
        },
        quantity: 1,
      });
    }

    // 2. Vincular 1:1 UID ↔ Stripe Customer con Auto-Curación (Self-Healing JIT)
    const stripeCustomerId = await getOrCreateStripeCustomer(uid, userAuth);
    if (!stripe) stripe = getStripe();

    let discounts = undefined;
    if (discountCents > 0) {
      let appliedStripeCoupon = null;

      // 1. Reutilizar cupón nativo de Stripe si coincide con el descuento calculado
      if (stripeCouponId) {
        try {
          const existingCoupon = await stripe.coupons.retrieve(stripeCouponId);
          if (existingCoupon && !existingCoupon.deleted && existingCoupon.valid) {
            appliedStripeCoupon = existingCoupon.id;
          }
        } catch {
          appliedStripeCoupon = null;
        }
      }

      // 2. Si no existe o se requiere importe exacto calculado por subtotal (JIT)
      if (!appliedStripeCoupon) {
        const coupon = await stripe.coupons.create({
          amount_off: Math.round(discountCents),
          currency: storeCurrency,
          duration: 'once',
          name: verifiedDiscountCode ? `Cupón: ${verifiedDiscountCode}` : 'Descuento promocional',
          metadata: {
            code: verifiedDiscountCode || '',
            uid: uid || '',
          },
        });
        appliedStripeCoupon = coupon.id;
      }

      discounts = [{ coupon: appliedStripeCoupon }];
    }

    const { orderRef } = await getOrCreateUserPendingOrder({
      uid,
      totalCents,
      currency: storeCurrency,
    });
    const existingOrderSnap = await orderRef.get();
    const existingOrderData = existingOrderSnap.exists ? existingOrderSnap.data() : null;

    const requestOrigin = request.headers.get('origin') || new URL(request.url).origin;

    let successUrl = body.success_url;
    if (successUrl) {
      try {
        const parsed = new URL(successUrl, requestOrigin);
        if (!parsed.searchParams.has('orderId')) {
          parsed.searchParams.set('orderId', orderRef.id);
        }
        if (parsed.origin !== requestOrigin) throw new Error('Invalid origin');
        successUrl = parsed.toString();
      } catch {
        successUrl = `${requestOrigin}/${activeLocale}/checkout/success?orderId=${orderRef.id}&session_id={CHECKOUT_SESSION_ID}`;
      }
    } else {
      successUrl = `${requestOrigin}/${activeLocale}/checkout/success?orderId=${orderRef.id}&session_id={CHECKOUT_SESSION_ID}`;
    }

    let cancelUrl = body.cancel_url;
    if (cancelUrl) {
      try {
        const parsed = new URL(cancelUrl, requestOrigin);
        if (parsed.origin !== requestOrigin) throw new Error('Invalid origin');
        cancelUrl = parsed.toString();
      } catch {
        cancelUrl = `${requestOrigin}/${activeLocale}/checkout`;
      }
    } else {
      cancelUrl = `${requestOrigin}/${activeLocale}/checkout`;
    }

    const resolvedCustomerName = shippingAddress
      ? shippingAddress.recipientName ||
        shippingAddress.name ||
        [shippingAddress.firstName, shippingAddress.lastName].filter(Boolean).join(' ') ||
        userData?.displayName ||
        userData?.name ||
        [userData?.firstName, userData?.lastName].filter(Boolean).join(' ') ||
        ''
      : userData?.displayName ||
        userData?.name ||
        [userData?.firstName, userData?.lastName].filter(Boolean).join(' ') ||
        '';

    const resolvedCustomerEmail = userAuth.email || userData?.email || shippingAddress?.email || '';
    const resolvedCustomerPhone = shippingAddress?.phone || userData?.phone || '';

    const metadata = {
      orderId: orderRef.id,
      uid,
      shippingMethod,
      shippingCost: String(shippingCostCents),
      discount: String(discountCents),
      discountCode: verifiedDiscountCode || '',
      stripeCouponId: stripeCouponId || '',
      stripePromotionCodeId: stripePromotionCodeId || '',
      paymentFee: String(paymentFeeCents),
      paymentFeePercentage: String(paymentFeePercentage),
      customerName: resolvedCustomerName,
      customerEmail: resolvedCustomerEmail,
      customerPhone: resolvedCustomerPhone,
      pointId: pickupPoint?.pointId ? String(pickupPoint.pointId) : '',
      pointName: pickupPoint?.pointName || '',
      pointAddress: pickupPoint?.pointAddress || '',
      pointPostalCode: pickupPoint?.pointPostalCode || '',
      pointCity: pickupPoint?.pointCity || '',
      invoiceRequired: String(Boolean(body.invoiceData?.required)),
      ...(customOrderId ? { customOrderId: String(customOrderId), isCustomOrder: 'true' } : {}),
    };

    const isSubscriptionMode = itemsSnapshot.some((item) => item.isRecurring === true);
    const sessionMode = isSubscriptionMode ? 'subscription' : 'payment';

    const expiresAt = Math.floor(Date.now() / 1000) + 1800; // 30 minutos

    const isEmbedded = body.ui_mode === 'embedded' || body.embedded === true;
    const configuredIntegrationId =
      (process.env.STRIPE_EMBEDDED_FORM_INTEGRATION_ID ||
       process.env.NEXT_PUBLIC_STRIPE_EMBEDDED_FORM_INTEGRATION_ID ||
       body.integration_identifier ||
       '').trim();

    if (isEmbedded && !configuredIntegrationId) {
      return NextResponse.json(
        {
          error: 'configura_formulario_stripe',
          message: 'Configura el formulario desde Stripe',
          details: 'No hay ningún formulario integrado configurado. Configura el formulario en Stripe Dashboard y define STRIPE_EMBEDDED_FORM_INTEGRATION_ID en tu archivo .env.local.',
        },
        { status: 400 }
      );
    }

    const embeddedReturnUrl = `${requestOrigin}/${activeLocale}/checkout/success?session_id={CHECKOUT_SESSION_ID}&orderId=${orderRef.id}`;

    const sessionParams = {
      mode: sessionMode,
      line_items,
      customer: stripeCustomerId,
      client_reference_id: orderRef.id,
      expires_at: expiresAt,
      metadata,
      ...(discounts ? { discounts } : {}),
      ...(isEmbedded
        ? {
            ui_mode: 'embedded',
            return_url: embeddedReturnUrl,
            integration_identifier: configuredIntegrationId,
            billing_address_collection: 'auto',
            submit_type: 'auto',
            ...(stripeCustomerId
              ? { saved_payment_method_options: { payment_method_save: 'enabled' } }
              : {}),
          }
        : {
            success_url: successUrl,
            cancel_url: cancelUrl,
          }),
    };

    if (sessionMode === 'payment') {
      sessionParams.payment_intent_data = {
        metadata: {
          orderId: orderRef.id,
          uid,
          customerName: metadata.customerName,
          customerEmail: metadata.customerEmail,
          shippingMethod,
          ...(customOrderId ? { customOrderId: String(customOrderId), isCustomOrder: 'true' } : {}),
        },
      };
    } else {
      sessionParams.subscription_data = {
        metadata: {
          orderId: orderRef.id,
          uid,
          customerName: metadata.customerName,
          customerEmail: metadata.customerEmail,
          shippingMethod,
          ...(customOrderId ? { customOrderId: String(customOrderId), isCustomOrder: 'true' } : {}),
        },
      };
    }

    let session = null;
    const paramsFingerprint = crypto
      .createHash('sha256')
      .update(JSON.stringify(sessionParams))
      .digest('hex')
      .slice(0, 12);
    const idempotencyKey = `cs_${orderRef.id}_${paramsFingerprint}`;

    try {
      session = await stripe.checkout.sessions.create(sessionParams, {
        apiVersion: '2024-12-18.acacia',
        idempotencyKey,
      });

      // 3. Modelo de datos blindado de payment
      const initialPayment = {
        status: 'unpaid',
        capturedCents: 0,
        feeCents: 0,
        refunds: [],
        currency: CURRENCY,
        livemode: isLivemode,
        stripeSessionId: session.id,
        stripePaymentIntentId: null,
        stripeChargeId: null,
        paidAt: null,
      };

      // 4. Persistir pedido pendiente en Firestore con PII cifrado mediante AES-256-GCM
      const encryptedOrderData = encryptOrderPII({
        id: orderRef.id,
        orderNumber: existingOrderData?.orderNumber || `ORD-${Date.now().toString().slice(-6)}`,
        uid,
        status: 'pending',
        stripeAccountId: stripeAccountId || null,
        payment: initialPayment,
        shippingStatus: 'preparando',
        ...(customOrderId ? { isCustomOrder: true, customOrderId: String(customOrderId) } : {}),
        items: itemsSnapshot,
        subtotal: subtotalCents,
        discount: discountCents,
        discountCode: verifiedDiscountCode,
        shipping: shippingCostCents,
        shippingCost: shippingCostCents,
        shippingMethod,
        shippingAddress,
        pickupPoint,
        customerEmail: resolvedCustomerEmail,
        customerPhone: resolvedCustomerPhone,
        customer: {
          name: resolvedCustomerName,
          email: resolvedCustomerEmail,
          phone: resolvedCustomerPhone,
          taxId: body.invoiceData?.taxId || shippingAddress?.taxId || '',
        },
        invoiceData: body.invoiceData || null,
        paymentFee: paymentFeeCents,
        paymentFeePercentage,
        tax: 0,
        total: totalCents,
        totalCents,
        currency: CURRENCY,
        livemode: isLivemode,
        stripeCheckoutSessionId: session.id,
        stripeSessionId: session.id,
        stripeCustomerId,
        createdAt: existingOrderData?.createdAt || Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      await orderRef.set(encryptedOrderData, { merge: true });

      return NextResponse.json({ url: session.url, sessionId: session.id, clientSecret: session.client_secret, orderId: orderRef.id });
    } catch (sessionErr) {
      const errMsg = String(sessionErr?.message || '');
      const errParam = String(sessionErr?.param || '');
      if (
        errParam === 'integration_identifier' ||
        errMsg.includes('integration_identifier') ||
        errMsg.includes('custom_embedded_web') ||
        errMsg.includes('No such integration_identifier') ||
        errMsg.includes('Integration identifier')
      ) {
        return NextResponse.json(
          {
            error: 'configura_formulario_stripe',
            message: 'Configura el formulario desde Stripe',
            details: `El formulario integrado "${configuredIntegrationId || 'desconocido'}" no está configurado en este proyecto de Stripe. Configura el formulario en Stripe Dashboard y actualiza STRIPE_EMBEDDED_FORM_INTEGRATION_ID en tu archivo .env.local.`,
          },
          { status: 400 }
        );
      }

      // Fail closed: cancelar pedido y expirar sesión si llegó a crearse
      if (session?.id) {
        await stripe.checkout.sessions.expire(session.id).catch(() => {});
      }
      await orderRef.set({
        status: 'canceled',
        shippingStatus: 'cancelado',
        cancellationReason: 'checkout_creation_or_persistence_failed',
        stockRestored: true,
        updatedAt: Timestamp.now(),
      }, { merge: true }).catch(() => {});

      throw sessionErr;
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Stripe create-checkout');
  }
}
