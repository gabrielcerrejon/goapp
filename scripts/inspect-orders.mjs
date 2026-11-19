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

async function inspectDetail() {
  const sSnap = await db.collection('orders').doc('sXKgPgkJMNNuOtWlZheU').get();
  console.log('sXKgPg (paid):', JSON.stringify(sSnap.data(), null, 2));
}

inspectDetail().catch(console.error);
