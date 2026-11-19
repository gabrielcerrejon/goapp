import admin from 'firebase-admin';
import Stripe from 'stripe';
import { readFileSync } from 'fs';

// Parse .env.local manually if not already in process.env
const envContent = readFileSync('.env.local', 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return;
  const idx = trimmed.indexOf('=');
  if (idx !== -1) {
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
});

const stripeSecretKey = env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY;
if (!stripeSecretKey) {
  console.error('ERROR: STRIPE_SECRET_KEY no encontrada en .env.local');
  process.exit(1);
}

const stripe = new Stripe(stripeSecretKey);

const projectId = env.FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
const clientEmail = env.FIREBASE_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
let privateKey = env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY;
if (privateKey) {
  privateKey = privateKey.replace(/\\n/g, '\n');
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
}

const db = admin.firestore();

function normalizePriceToCents(price) {
  if (price === undefined || price === null || price === '') return 0;
  const num = Number(price);
  if (isNaN(num) || num <= 0) return 0;
  if (!Number.isInteger(num) || num < 500) {
    return Math.round(num * 100);
  }
  return Math.round(num);
}

async function syncAll() {
  console.log('--- Iniciando sincronización de catálogo con Stripe ---');
  console.log(`Usando cuenta Stripe con clave: ${stripeSecretKey.slice(0, 14)}...`);
  
  const snap = await db.collection('products').get();
  console.log(`Encontrados ${snap.size} productos en Firebase Firestore.\n`);

  let synced = 0;
  let errors = 0;

  for (const doc of snap.docs) {
    const data = doc.data();
    const id = doc.id;
    const name = data.name || 'Producto';
    const unitAmountCents = normalizePriceToCents(data.price);
    const isRecurring = Boolean(data.isRecurring);
    const recurringInterval = data.recurringInterval || 'month';

    const validImages = Array.isArray(data.images)
      ? data.images
          .filter(
            (img) =>
              typeof img === 'string' &&
              (img.startsWith('http://') || img.startsWith('https://')) &&
              img.length <= 2000
          )
          .slice(0, 8)
      : [];

    try {
      // 1. Crear / obtener producto en Stripe
      const stripeProd = await stripe.products.create({
        name: String(name).slice(0, 250),
        description: data.description ? String(data.description).slice(0, 500) : undefined,
        active: data.active !== false,
        images: validImages.length > 0 ? validImages : undefined,
        metadata: {
          firestoreId: id,
          brand: data.brand || '',
          category: data.category || '',
          isRecurring: String(isRecurring),
        },
      });

      // 2. Crear precio en Stripe
      const priceParams = {
        product: stripeProd.id,
        unit_amount: unitAmountCents,
        currency: 'eur',
        active: data.active !== false,
        metadata: { firestoreId: id },
      };

      if (isRecurring) {
        priceParams.recurring = { interval: recurringInterval };
      }

      const stripePrice = await stripe.prices.create(priceParams);

      // Asignar default_price al producto
      await stripe.products.update(stripeProd.id, { default_price: stripePrice.id }).catch(() => {});

      // 3. Actualizar Firestore
      await doc.ref.set(
        {
          stripeProductId: stripeProd.id,
          stripePriceId: stripePrice.id,
          stripeSyncedAt: new Date().toISOString(),
          updatedAt: admin.firestore.Timestamp.now(),
        },
        { merge: true }
      );

      console.log(`✓ Sincronizado: "${name}" (${id}) -> Prod: ${stripeProd.id} | Price: ${stripePrice.id}`);
      synced++;
    } catch (err) {
      console.error(`✗ Error en "${name}" (${id}):`, err.message);
      errors++;
    }
  }

  console.log(`\n--- Resumen: ${synced} productos sincronizados correctamente, ${errors} errores ---`);
  process.exit(0);
}

syncAll().catch(e => {
  console.error('Fallo general en la sincronización:', e);
  process.exit(1);
});
