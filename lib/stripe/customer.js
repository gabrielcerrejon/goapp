/**
 * @file lib/stripe/customer.js
 * Asociación estricta 1:1 y Auto-Curación (Self-Healing JIT) entre Firebase Auth (uid) y Stripe Customer (cus_...).
 *
 * Si las claves de Stripe en el .env rotan a otra cuenta y el stripeCustomerId almacenado en Firestore
 * no existe en la nueva cuenta activa de Stripe, regenera el Customer de forma transparente,
 * limpia las referencias de métodos de pago antiguos y actualiza Firestore en el acto.
 */

import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { Timestamp } from 'firebase-admin/firestore';
import { decryptUserProfilePII } from '@/lib/security/crypto';

export async function getOrCreateStripeCustomer(uid, userAuth = null) {
  if (!uid || typeof uid !== 'string') {
    throw new Error('Se requiere un UID válido de Firebase para vincular el cliente de Stripe.');
  }

  const stripe = getStripe();
  const userRef = adminDB.collection('users').doc(uid);
  const userSnap = await userRef.get();
  const rawUserData = userSnap.exists ? userSnap.data() : {};
  const userData = decryptUserProfilePII(rawUserData || {});

  let stripeCustomerId = userData.stripeCustomerId || null;
  let hadStaleCustomer = false;

  // 1. Verificar que el stripeCustomerId exista y esté activo en la cuenta actual de Stripe
  if (stripeCustomerId) {
    try {
      const existingCustomer = await stripe.customers.retrieve(stripeCustomerId);
      if (existingCustomer && !existingCustomer.deleted) {
        return stripeCustomerId;
      }
      hadStaleCustomer = true;
      stripeCustomerId = null;
    } catch {
      // El cliente no existe en la cuenta activa de Stripe (rotación de claves en .env)
      hadStaleCustomer = true;
      stripeCustomerId = null;
    }
  }

  // 2. Si el cliente pertenecía a una cuenta anterior de Stripe, purgar métodos de pago huérfanos en Firestore
  if (hadStaleCustomer) {
    try {
      const pmSnap = await userRef.collection('paymentMethods').get();
      if (!pmSnap.empty) {
        const batch = adminDB.batch();
        pmSnap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      }
    } catch (cleanupErr) {
      console.warn('[Stripe Customer Self-Heal] No se pudieron limpiar paymentMethods antiguos:', cleanupErr.message);
    }
  }

  // 3. Crear el nuevo Customer en la cuenta activa de Stripe
  const customerEmail = userAuth?.email || userData.email || undefined;
  const customerName =
    userData.displayName ||
    userData.name ||
    userAuth?.name ||
    (customerEmail ? customerEmail.split('@')[0] : 'Cliente');

  const customer = await stripe.customers.create({
    email: customerEmail,
    name: customerName,
    phone: userData.phone || undefined,
    metadata: {
      firebaseUid: uid,
    },
  });

  stripeCustomerId = customer.id;

  await userRef.set(
    {
      stripeCustomerId,
      updatedAt: Timestamp.now(),
    },
    { merge: true }
  );

  return stripeCustomerId;
}
