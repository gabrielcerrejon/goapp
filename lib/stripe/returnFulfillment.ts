/**
 * @file lib/stripe/returnFulfillment.ts
 * Receptor y Manejador Atómico de Webhooks de Stripe para Devoluciones.
 *
 * Funcionalidades:
 * 1. Detección de pago de etiquetas de devolución ('return_label') en Checkout Session / Payment Intent.
 * 2. Emisión automática de la etiqueta en Sendcloud al confirmar el pago.
 * 3. Detección y confirmación de reembolsos ('charge.refunded') asociados a devoluciones.
 */

import type Stripe from 'stripe';
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { handleReturnLabelPaid, handleReturnRefundCompleted } from '@/lib/returns/returnManager';

export interface ReturnWebhookResult {
  isReturnEvent: boolean;
  handled: boolean;
  returnId?: string | null;
  outcome: string;
}

/**
 * Detecta si un evento de Stripe pertenece a una devolución (pago de etiqueta o reembolso).
 */
export function extractReturnIdFromEvent(event: Stripe.Event): string | null {
  const obj = event.data.object as unknown as Record<string, any>;
  const metadata = (obj.metadata as Record<string, string | undefined>) || {};

  if (metadata.returnId) {
    return metadata.returnId;
  }

  if (metadata.type === 'return_label' || metadata.type === 'order_return_refund') {
    return metadata.returnId || (typeof obj.client_reference_id === 'string' && obj.client_reference_id.startsWith('RET-') ? obj.client_reference_id : null);
  }

  if (typeof obj.client_reference_id === 'string' && obj.client_reference_id.startsWith('RET-')) {
    return obj.client_reference_id;
  }

  return null;
}

/**
 * Procesa el pago de una etiqueta de devolución dentro del webhook de Stripe con idempotencia atómica.
 */
export async function processReturnPaymentWebhook(
  event: Stripe.Event,
  returnId: string,
  _stripe?: Stripe
): Promise<ReturnWebhookResult> {
  const isPaymentSuccess =
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded' ||
    event.type === 'payment_intent.succeeded';

  if (!isPaymentSuccess) {
    return {
      isReturnEvent: true,
      handled: true,
      outcome: `IGNORED_NON_PAYMENT_EVENT_${event.type}`,
    };
  }

  const processedEventRef = adminDB
    .collection('processed_stripe_events')
    .doc(event.id) as DocumentReference;

  // Deduplicación atómica
  const alreadyProcessed = await adminDB.runTransaction(async (tx) => {
    const snap = await tx.get(processedEventRef);
    if (snap.exists) {
      const data = snap.data() as any;
      if (data?.status === 'COMPLETED') {
        return true;
      }
    }
    tx.set(processedEventRef, {
      eventId: event.id,
      eventType: event.type,
      eventCreated: event.created,
      returnId,
      status: 'PROCESSING',
      processedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    return false;
  });

  if (alreadyProcessed) {
    return {
      isReturnEvent: true,
      handled: true,
      returnId,
      outcome: 'ALREADY_COMPLETED',
    };
  }

  const obj = event.data.object as unknown as Record<string, any>;
  const checkoutSessionId = event.type.startsWith('checkout.session') ? obj.id : null;
  const paymentIntentId =
    typeof obj.payment_intent === 'string'
      ? obj.payment_intent
      : obj.payment_intent?.id || (event.type === 'payment_intent.succeeded' ? obj.id : null);

  try {
    await handleReturnLabelPaid({
      returnId,
      checkoutSessionId,
      paymentIntentId,
    });

    await processedEventRef.update({
      status: 'COMPLETED',
      outcome: 'LABEL_GENERATED_SUCCESSFULLY',
      updatedAt: Timestamp.now(),
    });

    return {
      isReturnEvent: true,
      handled: true,
      returnId,
      outcome: 'LABEL_GENERATED',
    };
  } catch (err: any) {
    await processedEventRef.update({
      status: 'FAILED',
      outcome: `ERROR: ${err.message}`,
      updatedAt: Timestamp.now(),
    });
    console.error(`[Stripe Return Webhook] Error al emitir etiqueta de retorno '${returnId}':`, err);
    throw err;
  }
}

/**
 * Procesa la confirmación de reembolso de Stripe asociada a una devolución.
 */
export async function processReturnRefundWebhook(
  event: Stripe.Event,
  returnId: string | null
): Promise<ReturnWebhookResult> {
  const obj = event.data.object as unknown as Record<string, any>;
  const refundAmount = obj.amount_refunded
    ? Number(obj.amount_refunded) / 100
    : obj.amount
    ? Number(obj.amount) / 100
    : 0;
  const refundId = obj.id || null;

  let resolvedReturnId = returnId;

  if (!resolvedReturnId) {
    // Buscar si hay una devolución asociada a este pedido o PaymentIntent
    const paymentIntentId = obj.payment_intent || (obj.object === 'payment_intent' ? obj.id : null);
    if (paymentIntentId) {
      const snap = await adminDB
        .collection('returns')
        .where('stripePaymentIntentId', '==', paymentIntentId)
        .limit(1)
        .get();
      if (!snap.empty) {
        resolvedReturnId = snap.docs[0].id;
      }
    }
  }

  if (resolvedReturnId) {
    await handleReturnRefundCompleted({
      returnId: resolvedReturnId,
      refundAmount,
      refundId,
    });
    return {
      isReturnEvent: true,
      handled: true,
      returnId: resolvedReturnId,
      outcome: 'RETURN_REFUNDED_CONFIRMED',
    };
  }

  return {
    isReturnEvent: false,
    handled: false,
    outcome: 'NO_RETURN_ASSOCIATED',
  };
}
