import admin from 'firebase-admin';
import fs from 'fs';

let privateKey = process.env.FIREBASE_PRIVATE_KEY;
if (privateKey) {
  if (privateKey.startsWith('"') && privateKey.endsWith('"')) privateKey = privateKey.slice(1, -1);
  privateKey = privateKey.replace(/\\n/g, '\n');
}

const app = admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: privateKey,
  }),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'puro-reset.firebasestorage.app'
});

const bucket = app.storage().bucket();
console.log('Bucket name:', bucket.name);

async function main() {
  try {
    const [files] = await bucket.getFiles({ maxResults: 10 });
    console.log('Files in bucket:', files.map(f => f.name));
  } catch (err) {
    console.error('Bucket error:', err.message);
  }
}

main();
