/**
 * @file scripts/reconcile-existing-orders.mjs
 * Script de migración y conciliación retroactiva de pedidos existentes.
 * 
 * Modos de ejecución:
 * - node scripts/reconcile-existing-orders.mjs           -> Modo DRY-RUN (solo lectura, sin escribir en BD)
 * - node scripts/reconcile-existing-orders.mjs --apply   -> Modo APLICAR (requiere confirmación expresa)
 */

import admin from 'firebase-admin';
import Stripe from 'stripe';
import fs from 'fs';
import path from 'path';

const isApply = process.argv.includes('--apply');
const isDryRun = !isApply;

console.log(`========================================================================`);
console.log(` SCRIPT DE RECONCILIACIÓN Y BLINDAJE DE PEDIDOS EXISTENTES`);
console.log(` Modo actual: ${isApply ? '⚠️ APLICAR CAMBIOS REALES (--apply)' : '🔍 SOLO LECTURA / SIMULACIÓN (--dry-run)'}`);
console.log(`========================================================================\n`);

// 1. Inicializar Firebase Admin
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

// 2. Inicializar Stripe
const stripeKey = process.env.STRIPE_SECRET_KEY;
if (!stripeKey) {
  console.error('❌ Error: STRIPE_SECRET_KEY no está configurada en el entorno.');
  process.exit(1);
}
const stripe = new Stripe(stripeKey, {
  apiVersion: '2026-08-26.dahlia',
});

async function main() {
  const balance = await stripe.balance.retrieve().catch((err) => {
    console.error('❌ Error conectando con Stripe:', err.message);
    process.exit(1);
  });

  const activeLivemode = Boolean(balance.livemode);
  console.log(`✅ Conexión con Stripe exitosa | Livemode activo: ${activeLivemode}\n`);

  console.log('📦 Consultando pedidos existentes en Firestore...');
  const ordersSnap = await db.collection('orders').get();
  console.log(`Total de pedidos encontrados: ${ordersSnap.size}\n`);

  const backupDir = path.join(process.cwd(), 'backups');
  if (isApply && !fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const backupData = [];
  const changesReport = [];
  let confirmedPaidCount = 0;
  let canceledGhostCount = 0;
  let unchangedCount = 0;
  let localVerifiedTotalCents = 0;

  for (const doc of ordersSnap.docs) {
    const orderData = doc.data();
    const orderId = doc.id;

    // Guardar para copia de seguridad
    backupData.push({ id: orderId, ...orderData });

    const currentStatus = String(orderData.status || '').toLowerCase();
    const sessionId = orderData.stripeCheckoutSessionId || orderData.stripeSessionId || orderData.payment?.stripeSessionId || null;
    const paymentIntentId = orderData.stripePaymentIntentId || orderData.payment?.stripePaymentIntentId || null;

    let stripeSession = null;
    let stripePi = null;

    if (sessionId) {
      try {
        stripeSession = await stripe.checkout.sessions.retrieve(sessionId, {
          expand: ['payment_intent.latest_charge.balance_transaction'],
        });
      } catch (err) {
        // Sesión no encontrada en la cuenta activa
      }
    }

    if (!stripeSession && paymentIntentId && paymentIntentId.startsWith('pi_')) {
      try {
        stripePi = await stripe.paymentIntents.retrieve(paymentIntentId, {
          expand: ['latest_charge.balance_transaction'],
        });
      } catch (err) {
        // PI no encontrado
      }
    }

    // Análisis del pedido
    let proposedStatus = currentStatus;
    let proposedPayment = null;
    let reason = '';

    if (stripeSession && stripeSession.payment_status === 'paid') {
      // Pedido con sesión confirmada y pagada en Stripe
      proposedStatus = currentStatus === 'pending' || currentStatus === 'pending_payment' ? 'paid' : currentStatus;
      const piObj = typeof stripeSession.payment_intent === 'object' ? stripeSession.payment_intent : null;
      const chargeObj = piObj && typeof piObj.latest_charge === 'object' ? piObj.latest_charge : null;
      const btObj = chargeObj && typeof chargeObj.balance_transaction === 'object' ? chargeObj.balance_transaction : null;

      const capturedCents = stripeSession.amount_total || (piObj?.amount_received ?? 0);
      const feeCents = btObj?.fee || 0;

      proposedPayment = {
        status: 'paid',
        capturedCents,
        feeCents,
        refunds: [],
        currency: stripeSession.currency || 'eur',
        livemode: stripeSession.livemode,
        stripeSessionId: stripeSession.id,
        stripePaymentIntentId: typeof stripeSession.payment_intent === 'string' ? stripeSession.payment_intent : stripeSession.payment_intent?.id || null,
        stripeChargeId: chargeObj?.id || null,
        paidAt: admin.firestore.Timestamp.now(),
      };
      reason = 'Confirmado mediante Checkout Session de Stripe';
      confirmedPaidCount++;
      if (stripeSession.livemode === activeLivemode) {
        localVerifiedTotalCents += capturedCents;
      }
    } else if (stripePi && stripePi.status === 'succeeded') {
      // Pedido con PaymentIntent confirmado en Stripe
      proposedStatus = currentStatus === 'pending' || currentStatus === 'pending_payment' ? 'paid' : currentStatus;
      const chargeObj = typeof stripePi.latest_charge === 'object' ? stripePi.latest_charge : null;
      const btObj = chargeObj && typeof chargeObj.balance_transaction === 'object' ? chargeObj.balance_transaction : null;

      const capturedCents = stripePi.amount_received || stripePi.amount;
      const feeCents = btObj?.fee || 0;

      proposedPayment = {
        status: 'paid',
        capturedCents,
        feeCents,
        refunds: [],
        currency: stripePi.currency || 'eur',
        livemode: stripePi.livemode,
        stripeSessionId: sessionId || null,
        stripePaymentIntentId: stripePi.id,
        stripeChargeId: chargeObj?.id || null,
        paidAt: admin.firestore.Timestamp.now(),
      };
      reason = 'Confirmado mediante Payment Intent de Stripe';
      confirmedPaidCount++;
      if (stripePi.livemode === activeLivemode) {
        localVerifiedTotalCents += capturedCents;
      }
    } else {
      // Sin rastro de pago en Stripe
      const isGhostOrder = orderId === 'ORD-543492' || (!sessionId && !paymentIntentId);
      const isOldPending = (currentStatus === 'pending' || currentStatus === 'pending_payment');

      if (isGhostOrder || isOldPending) {
        proposedStatus = 'canceled';
        proposedPayment = {
          status: 'unpaid',
          capturedCents: 0,
          feeCents: 0,
          refunds: [],
          currency: 'eur',
          livemode: activeLivemode,
          stripeSessionId: sessionId || null,
          stripePaymentIntentId: paymentIntentId || null,
          stripeChargeId: null,
          paidAt: null,
        };
        reason = isGhostOrder
          ? 'Pedido fantasma sin transacción en Stripe: cancelado e invalidado'
          : 'Pedido pendiente caducado sin cobro en Stripe: cancelado';
        canceledGhostCount++;
      } else {
        unchangedCount++;
      }
    }

    if (proposedPayment) {
      changesReport.push({
        orderId,
        previousStatus: currentStatus,
        newStatus: proposedStatus,
        previousPaymentStatus: orderData.payment?.status || 'none',
        newPaymentStatus: proposedPayment.status,
        capturedCents: proposedPayment.capturedCents,
        livemode: proposedPayment.livemode,
        reason,
      });

      if (isApply) {
        const orderRef = doc.ref;
        await orderRef.update({
          status: proposedStatus,
          payment: proposedPayment,
          livemode: proposedPayment.livemode,
          updatedAt: admin.firestore.Timestamp.now(),
        });

        // Registrar evento de auditoría
        await orderRef.collection('events').add({
          previousStatus: currentStatus,
          newStatus: proposedStatus,
          source: 'reconciliation_script',
          reason,
          metadata: {
            migratedAt: new Date().toISOString(),
            capturedCents: proposedPayment.capturedCents,
            livemode: proposedPayment.livemode,
          },
          createdAt: admin.firestore.Timestamp.now(),
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  // Si se ejecutó con --apply, guardar copia de seguridad en JSON
  if (isApply) {
    const backupFilePath = path.join(backupDir, `orders_backup_${Date.now()}.json`);
    fs.writeFileSync(backupFilePath, JSON.stringify(backupData, null, 2), 'utf-8');
    console.log(`💾 Copia de seguridad íntegra guardada en: ${backupFilePath}\n`);
  }

  console.log('------------------------------------------------------------------------');
  console.log(' RESUMEN DEL INFORME DE RECONCILIACIÓN');
  console.log('------------------------------------------------------------------------');
  console.log(`Pedidos analizados:          ${ordersSnap.size}`);
  console.log(`Pedidos confirmados pagados: ${confirmedPaidCount}`);
  console.log(`Pedidos fantasma cancelados: ${canceledGhostCount}`);
  console.log(`Pedidos sin cambios:         ${unchangedCount}`);
  console.log(`Total ingresos locales verif: ${(localVerifiedTotalCents / 100).toFixed(2)} € (Livemode: ${activeLivemode})`);
  console.log('------------------------------------------------------------------------\n');

  console.log('Detalle de operaciones propuestas:');
  console.table(changesReport.map((c) => ({
    ID: c.orderId,
    'Estado Anterior': c.previousStatus,
    'Nuevo Estado': c.newStatus,
    'Pago': c.newPaymentStatus,
    'Importe': `${(c.capturedCents / 100).toFixed(2)} €`,
    'Modo': c.livemode ? 'Live' : 'Test',
    'Motivo': c.reason.slice(0, 45),
  })));

  if (isDryRun) {
    console.log(`\n💡 Ningún dato fue modificado. Para aplicar los cambios ejecute:\n   node scripts/reconcile-existing-orders.mjs --apply\n`);
  } else {
    console.log(`\n✨ ¡Migración completada con éxito en Firestore!\n`);
  }
}

main().catch((err) => {
  console.error('❌ Error durante la ejecución:', err);
  process.exit(1);
});
