// app/api/stripe/setup-intent/route.js
import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { getStripe } from '@/lib/stripe/server';
import { getOrCreateStripeCustomer } from '@/lib/stripe/customer';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const userAuth = await verifyAuthToken(request);
    const uid = userAuth.uid;

    const customerId = await getOrCreateStripeCustomer(uid, userAuth);
    const stripe = getStripe();

    const setupIntent = await stripe.setupIntents.create({
      customer: customerId,
      usage: 'off_session',
      automatic_payment_methods: {
        enabled: true,
      },
      metadata: {
        firebaseUid: uid,
      },
    });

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
      console.warn('[SetupIntent] No se pudo crear customerSession:', csErr.message);
    }

    return NextResponse.json({
      clientSecret: setupIntent.client_secret,
      setupIntentId: setupIntent.id,
      customerSessionClientSecret,
      customerId,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Stripe SetupIntent POST');
  }
}
