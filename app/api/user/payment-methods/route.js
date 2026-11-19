import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { getOrCreateStripeCustomer } from '@/lib/stripe/customer';
import { Timestamp } from 'firebase-admin/firestore';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

/**
 * API PCI-DSS Compliant para gestión de métodos de pago del usuario.
 * Fase 2.2: Los métodos de pago se gestionan exclusivamente vía SetupIntents / PaymentMethods de Stripe
 * validados en el backend contra el token de Firebase Auth (`verifyAuthToken`).
 * Jamás se aceptan ni almacenan números de tarjeta (PAN) o CVV en Firebase.
 */

export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;

    const customerId = await getOrCreateStripeCustomer(uid, decodedToken);
    const stripe = getStripe();

    const customer = await stripe.customers.retrieve(customerId);
    const defaultPmId = customer?.invoice_settings?.default_payment_method;

    const paymentMethodsList = await stripe.paymentMethods.list({
      customer: customerId,
      type: 'card',
    });

    const methods = paymentMethodsList.data.map((pm) => ({
      id: pm.id,
      brand: pm.card?.brand || 'card',
      wallet: pm.card?.wallet?.type || null,
      displayBrand: pm.card?.wallet?.type || pm.card?.brand || 'card',
      last4: pm.card?.last4 || '',
      expMonth: pm.card?.exp_month || null,
      expYear: pm.card?.exp_year || null,
      cardNumberMasked: `•••• •••• •••• ${pm.card?.last4 || '0000'}`,
      isDefault: pm.id === defaultPmId,
      stripeCustomerId: customerId,
    }));

    return NextResponse.json({ methods });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User PaymentMethods GET');
  }
}

export async function POST(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    const body = await request.json().catch(() => ({}));

    if (body.action === 'list') {
      return GET(request);
    }

    const data = body.action === 'add' ? body.data : body;
    if (!data || typeof data !== 'object') {
      return NextResponse.json({ error: 'Datos de método de pago requeridos' }, { status: 400 });
    }

    // Bloqueo estricto PCI-DSS: rechazar cualquier intento de enviar números de tarjeta en crudo o CVV
    if (data.cardNumber || data.rawCardNumber || data.fullNumber || data.cvv || data.cvc || data.securityCode) {
      return NextResponse.json(
        {
          error:
            'Seguridad PCI-DSS: Está prohibido enviar datos de tarjeta directamente al servidor. Utiliza Stripe SetupIntents.',
        },
        { status: 400 }
      );
    }

    const paymentMethodId = data.paymentMethodId || data.id;
    if (!paymentMethodId || !String(paymentMethodId).startsWith('pm_')) {
      return NextResponse.json(
        { error: 'Se requiere un identificador válido de PaymentMethod de Stripe (pm_...).' },
        { status: 400 }
      );
    }

    const customerId = await getOrCreateStripeCustomer(uid, decodedToken);
    const stripe = getStripe();

    const pm = await stripe.paymentMethods.retrieve(String(paymentMethodId)).catch(() => null);
    if (!pm || (pm.customer && pm.customer !== customerId)) {
      return NextResponse.json(
        { error: 'No autorizado: el método de pago no pertenece a tu cuenta de Stripe.' },
        { status: 403 }
      );
    }

    if (!pm.customer) {
      await stripe.paymentMethods.attach(pm.id, { customer: customerId });
    }

    const colRef = adminDB.collection('users').doc(uid).collection('paymentMethods');

    if (data.isDefault) {
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: pm.id },
      });
      const existing = await colRef.where('isDefault', '==', true).get();
      const batch = adminDB.batch();
      existing.docs.forEach((d) => batch.update(d.ref, { isDefault: false }));
      await batch.commit();
    }

    const methodRecord = {
      id: pm.id,
      brand: pm.card?.brand || 'card',
      wallet: pm.card?.wallet?.type || null,
      displayBrand: pm.card?.wallet?.type || pm.card?.brand || 'card',
      last4: pm.card?.last4 || '',
      expMonth: pm.card?.exp_month || null,
      expYear: pm.card?.exp_year || null,
      cardNumberMasked: `•••• •••• •••• ${pm.card?.last4 || '0000'}`,
      isDefault: Boolean(data.isDefault),
      stripeCustomerId: customerId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await colRef.doc(pm.id).set(methodRecord, { merge: true });

    return NextResponse.json({ success: true, id: pm.id, method: methodRecord });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User PaymentMethods POST');
  }
}

export async function PUT(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    const body = await request.json().catch(() => ({}));
    const { methodId, action } = body;

    if (!methodId) {
      return NextResponse.json({ error: 'Missing method ID' }, { status: 400 });
    }

    const customerId = await getOrCreateStripeCustomer(uid, decodedToken);
    const stripe = getStripe();
    const colRef = adminDB.collection('users').doc(uid).collection('paymentMethods');

    const pm = await stripe.paymentMethods.retrieve(String(methodId)).catch(() => null);
    if (!pm || pm.customer !== customerId) {
      return NextResponse.json(
        { error: 'No autorizado: el método de pago no pertenece a tu cuenta.' },
        { status: 403 }
      );
    }

    if (action === 'setDefault') {
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: String(methodId) },
      });

      const allDocs = await colRef.get();
      const batch = adminDB.batch();
      allDocs.docs.forEach((d) => {
        batch.update(d.ref, { isDefault: d.id === String(methodId) });
      });
      await batch.commit();
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User PaymentMethods PUT');
  }
}

export async function DELETE(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    const body = await request.json().catch(() => ({}));
    const { searchParams } = new URL(request.url);
    const methodId = body.methodId || searchParams.get('id');

    if (!methodId) {
      return NextResponse.json({ error: 'Missing method ID' }, { status: 400 });
    }

    const customerId = await getOrCreateStripeCustomer(uid, decodedToken);
    const stripe = getStripe();

    const pm = await stripe.paymentMethods.retrieve(String(methodId)).catch(() => null);
    if (pm && pm.customer === customerId) {
      await stripe.paymentMethods.detach(String(methodId)).catch(() => {});
    }

    await adminDB
      .collection('users')
      .doc(uid)
      .collection('paymentMethods')
      .doc(String(methodId))
      .delete()
      .catch(() => {});

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User PaymentMethods DELETE');
  }
}
