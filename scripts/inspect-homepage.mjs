import fs from 'fs';
import admin from 'firebase-admin';

const envContent = fs.readFileSync('.env.local', 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) {
    let val = match[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    env[match[1].trim()] = val;
  }
});

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: (env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  }),
});

const db = admin.firestore();

async function inspectHomepage() {
  const docSnap = await db.collection('pages').doc('home').get();
  if (!docSnap.exists) {
    console.log('No pages/home in Firestore!');
    return;
  }
  const data = docSnap.data();
  const page = data.published || data.draft;
  console.log('Homepage Sections count:', page?.sections?.length);
  page?.sections?.forEach((s, idx) => {
    console.log(`\n--- Section ${idx}: id=${s.id}, name="${s.name}", type=${s.type}`);
    console.log('  style:', JSON.stringify(s.style));
    s.containers?.forEach(c => {
      console.log('  Container style:', JSON.stringify(c.style));
      c.elements?.forEach(el => {
        console.log(`    Element: type=${el.type}, text="${el.content?.text || ''}"`);
        console.log('      style:', JSON.stringify(el.style));
      });
    });
  });
}

inspectHomepage().catch(console.error);
