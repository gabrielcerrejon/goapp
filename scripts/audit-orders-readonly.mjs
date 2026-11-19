import admin from 'firebase-admin';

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

async function main() {
  console.log('--- AUDITORÍA READ-ONLY DE PEDIDOS EXISTENTES EN FIRESTORE ---');
  const snap = await db.collection('orders').get();
  console.log(`Total pedidos encontrados en Firestore: ${snap.size}`);

  const summary = [];
  snap.forEach(doc => {
    const d = doc.data();
    summary.push({
      id: doc.id,
      orderNumber: d.orderNumber || d.orderId || null,
      status: d.status,
      paymentStatus: d.payment?.status || d.paymentStatus || null,
      total: d.total,
      subtotal: d.subtotal,
      currency: d.currency,
      livemode: d.livemode ?? d.payment?.livemode ?? null,
      stripeSessionId: d.stripeCheckoutSessionId || d.stripeSessionId || d.payment?.stripeSessionId || null,
      stripePaymentIntentId: d.stripePaymentIntentId || d.payment?.stripePaymentIntentId || null,
      createdAt: d.createdAt ? (d.createdAt.toDate ? d.createdAt.toDate().toISOString() : d.createdAt) : null,
      hasPaymentObject: Boolean(d.payment),
    });
  });

  console.log(JSON.stringify(summary, null, 2));
}

main().catch(err => {
  console.error('Error en auditoría de pedidos:', err);
  process.exit(1);
});
