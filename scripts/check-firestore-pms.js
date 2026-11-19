const fs = require('fs');
const path = require('path');
const envContent = fs.readFileSync(path.resolve('.env.local'), 'utf-8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) {
    env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, '');
  }
});
process.env.FIREBASE_PROJECT_ID = env.FIREBASE_PROJECT_ID;
process.env.FIREBASE_CLIENT_EMAIL = env.FIREBASE_CLIENT_EMAIL;
process.env.FIREBASE_PRIVATE_KEY = env.FIREBASE_PRIVATE_KEY;

const { adminDB } = require('./lib/firebase/admin');

async function checkFirestorePMs() {
  const snap = await adminDB.collectionGroup('paymentMethods').get();
  console.log("Total paymentMethods docs in Firestore:", snap.size);
  snap.forEach(doc => {
    console.log("Doc:", doc.id, "Path:", doc.ref.path, "Data:", doc.data());
  });
}
checkFirestorePMs();
