// app/api/stripe/payment-methods/route.js
import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { getStripe } from '@/lib/stripe/server';
import { adminDB } from '@/lib/firebase/admin';
import { getOrCreateStripeCustomer } from '@/lib/stripe/customer';
import { PaymentMethodMutationSchema, parseWithSchema, handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

/**
 * GET: Obtener todos los métodos de pago guardados en Stripe para el usuario autenticado
 * y sincronizar su vista espejo (metadatos no sensibles PCI-DSS) en Firestore.
 */
export async function GET(request) {
  try {
    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;

    const customerId = await getOrCreateStripeCustomer(uid, userAuth);
    const stripe = getStripe();

    const customer = await stripe.customers.retrieve(customerId);
    const defaultPmId = customer?.invoice_settings?.default_payment_method;

    const paymentMethodsList = await stripe.paymentMethods.list({
      customer: customerId,
      type: 'card',
    });

    for (const rawPm of paymentMethodsList.data) {
      if (rawPm.allow_redisplay !== 'always') {
        stripe.paymentMethods.update(rawPm.id, { allow_redisplay: 'always' }).catch(() => {});
      }
    }

    const paymentMethods = paymentMethodsList.data.map((pm) => ({
      id: pm.id,
      type: pm.type,
      brand: pm.card?.brand || 'card',
      wallet: pm.card?.wallet?.type || null,
      displayBrand: pm.card?.wallet?.type || pm.card?.brand || 'card',
      last4: pm.card?.last4 || '',
      expMonth: pm.card?.exp_month || null,
      expYear: pm.card?.exp_year || null,
      funding: pm.card?.funding || null,
      country: pm.card?.country || null,
      cardNumberMasked: `•••• •••• •••• ${pm.card?.last4 || '0000'}`,
      isDefault: pm.id === defaultPmId,
      created: pm.created,
    }));

    const batch = adminDB.batch();
    const pmColRef = adminDB.collection(`users/${uid}/paymentMethods`);

    const existingSnap = await pmColRef.get();
    const currentStripeIds = new Set(paymentMethods.map((p) => p.id));

    existingSnap.docs.forEach((doc) => {
      if (!currentStripeIds.has(doc.id)) {
        batch.delete(doc.ref);
      }
    });

    paymentMethods.forEach((pm) => {
      const docRef = pmColRef.doc(pm.id);
      batch.set(
        docRef,
        {
          id: pm.id,
          brand: pm.brand,
          wallet: pm.wallet,
          displayBrand: pm.displayBrand,
          last4: pm.last4,
          expMonth: pm.expMonth,
          expYear: pm.expYear,
          cardNumberMasked: pm.cardNumberMasked,
          isDefault: pm.isDefault,
          stripeCustomerId: customerId,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    });

    await batch.commit();

    return NextResponse.json({
      paymentMethods,
      defaultPaymentMethodId: defaultPmId || (paymentMethods[0]?.id ?? null),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Stripe PaymentMethods GET');
  }
}

/**
 * DELETE: Desvincular/Eliminar un método de pago en Stripe y Firestore.
 */
export async function DELETE(request) {
  try {
    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;

    const { searchParams } = new URL(request.url);
    const paymentMethodId = searchParams.get('id');

    if (!paymentMethodId) {
      return NextResponse.json({ error: 'Falta el id del método de pago' }, { status: 400 });
    }

    const customerId = await getOrCreateStripeCustomer(uid, userAuth);
    const stripe = getStripe();

    try {
      const pm = await stripe.paymentMethods.retrieve(paymentMethodId);
      if (!pm || pm.customer !== customerId) {
        return NextResponse.json(
          { error: 'No autorizado: el método de pago no pertenece a tu cuenta.' },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: 'Método de pago no encontrado o no accesible.' },
        { status: 404 }
      );
    }

    await stripe.paymentMethods.detach(paymentMethodId);
    await adminDB.collection(`users/${uid}/paymentMethods`).doc(paymentMethodId).delete().catch(() => {});

    return NextResponse.json({ success: true, id: paymentMethodId });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Stripe PaymentMethods DELETE');
  }
}

/**
 * POST: Establecer un método de pago como predeterminado en Stripe y Firestore
 * tras verificar que pertenece al Stripe Customer del usuario autenticado.
 */
export async function POST(request) {
  try {
    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;
    const rawBody = await request.json().catch(() => ({}));
    const { paymentMethodId } = parseWithSchema(PaymentMethodMutationSchema, rawBody);

    const customerId = await getOrCreateStripeCustomer(uid, userAuth);
    const stripe = getStripe();

    const pm = await stripe.paymentMethods.retrieve(paymentMethodId).catch(() => null);
    if (!pm || pm.customer !== customerId) {
      return NextResponse.json(
        { error: 'No autorizado: el método de pago no pertenece a tu cuenta.' },
        { status: 403 }
      );
    }

    await stripe.customers.update(customerId, {
      invoice_settings: {
        default_payment_method: paymentMethodId,
      },
    });

    const pmColRef = adminDB.collection(`users/${uid}/paymentMethods`);
    const snap = await pmColRef.get();
    const batch = adminDB.batch();

    snap.docs.forEach((doc) => {
      batch.update(doc.ref, { isDefault: doc.id === paymentMethodId });
    });

    await batch.commit();

    return NextResponse.json({ success: true, defaultPaymentMethodId: paymentMethodId });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Stripe PaymentMethods POST');
  }
}
