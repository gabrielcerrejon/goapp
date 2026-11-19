import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { getStripe } from '@/lib/stripe/server';
import { getOrCreateStripeCustomer } from '@/lib/stripe/customer';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;

    // Garantiza vínculo 1:1 UID ↔ Stripe Customer y auto-curación si rotaron las claves de Stripe
    const stripeCustomerId = await getOrCreateStripeCustomer(uid, userAuth);
    const stripe = getStripe();

    const paymentMethodsList = await stripe.paymentMethods.list({
      customer: stripeCustomerId,
      type: 'card',
    });

    const paymentMethods = paymentMethodsList.data.map((pm) => ({
      id: pm.id,
      brand: pm.card?.brand || 'card',
      last4: pm.card?.last4 || '',
      expMonth: pm.card?.exp_month || null,
      expYear: pm.card?.exp_year || null,
    }));

    return NextResponse.json({ customerId: stripeCustomerId, paymentMethods });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Stripe Customer GET');
  }
}
