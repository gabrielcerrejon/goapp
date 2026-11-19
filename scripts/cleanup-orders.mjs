import admin from 'firebase-admin';
import Stripe from 'stripe';

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    }),
  });
}

const db = admin.firestore();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const KEEP_ORDER_ID = 'sXKgPgkJMNNuOtWlZheU';

async function cleanup() {
  console.log(`Starting cleanup. Retaining single valid order: ${KEEP_ORDER_ID}`);

  const snap = await db.collection('orders').get();
  console.log(`Total orders before cleanup: ${snap.size}`);

  for (const doc of snap.docs) {
    if (doc.id === KEEP_ORDER_ID) {
      console.log(`✓ Keeping valid order: ${doc.id} (${doc.data().status}, ${doc.data().total / 100} €)`);
      continue;
    }

    const data = doc.data();
    console.log(`Deleting invalid/duplicate order: ${doc.id} (status: ${data.status}, total: ${(data.total || 0) / 100} €)`);

    // If it has an unconfirmed payment intent in Stripe, cancel it
    if (data.stripePaymentIntentId) {
      try {
        const pi = await stripe.paymentIntents.retrieve(data.stripePaymentIntentId);
        if (pi.status === 'requires_payment_method' || pi.status === 'requires_confirmation' || pi.status === 'requires_action') {
          await stripe.paymentIntents.cancel(data.stripePaymentIntentId);
          console.log(`  - Cancelled unconfirmed Stripe PaymentIntent: ${data.stripePaymentIntentId}`);
        }
      } catch (err) {
        console.log(`  - Stripe cancel note: ${err.message}`);
      }
    }

    await doc.ref.delete();
    console.log(`  - Deleted Firestore doc ${doc.id}`);
  }

  const afterSnap = await db.collection('orders').get();
  console.log(`\nCleanup complete! Total orders in DB now: ${afterSnap.size}`);
  afterSnap.forEach(d => {
    console.log(`- ${d.id}: orderNumber=${d.data().orderNumber}, status=${d.data().status}, total=${d.data().total / 100} €, parcelId=${d.data().parcelId}`);
  });
}

cleanup().catch(console.error);
