import 'server-only';
import Stripe from 'stripe';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp, type Transaction } from 'firebase-admin/firestore';
import { CURRENCY, getStripe, getStripeCredentials } from './config';
import { transitionOrderInTransaction } from './state-machine';
import type { OrderPayment } from './types';
import { createPaymentIncident } from './incidents';
import { fulfillOrder } from '@/lib/stripe/fulfillment';

export interface GateValidationResult {
  valid: boolean;
  gateFailed?: 'payment_status' | 'amount_mismatch' | 'currency_mismatch' | 'livemode_mismatch' | 'missing_order_id';
  reason?: string;
  expected?: any;
  received?: any;
}

/**
 * Valida las 4 compuertas críticas antes de permitir que un pedido pase a pagado:
 * Gate 1: session.payment_status === 'paid'
 * Gate 2: session.amount_total coincide con el total del pedido
 * Gate 3: session.currency coincide con la divisa configurada
 * Gate 4: session.livemode coincide con el livemode del pedido
 */
export function validatePaymentGates(
  orderData: Record<string, any>,
  session: Stripe.Checkout.Session,
  activeLivemode: boolean
): GateValidationResult {
  // Gate 1: payment_status === 'paid'
  if (session.payment_status !== 'paid') {
    return {
      valid: false,
      gateFailed: 'payment_status',
      reason: `Stripe indica que el pago no está completado. payment_status=${session.payment_status}`,
      expected: 'paid',
      received: session.payment_status,
    };
  }

  // Gate 2: amount_total coincide con el total del pedido
  // Normalizar importe esperado a céntimos enteros
  let expectedCents: number;
  if (typeof orderData.totalCents === 'number' && Number.isInteger(orderData.totalCents)) {
    expectedCents = orderData.totalCents;
  } else if (orderData.payment?.capturedCents && Number.isInteger(orderData.payment.capturedCents)) {
    expectedCents = orderData.payment.capturedCents;
  } else {
    // Si total era un número entero > 500, en este proyecto se guardaba directamente en céntimos (ej. 3553 = 35.53€)
    const rawTotal = Number(orderData.total || 0);
    if (rawTotal > 500) {
      expectedCents = Math.round(rawTotal);
    } else {
      expectedCents = Math.round(rawTotal * 100);
    }
  }

  const receivedCents = session.amount_total ?? 0;
  if (expectedCents > 0 && Math.abs(expectedCents - receivedCents) > 1) { // margen de 1 céntimo por posibles redondeos
    return {
      valid: false,
      gateFailed: 'amount_mismatch',
      reason: `Discrepancia en importe: el pedido espera ${expectedCents} céntimos pero Stripe cobró ${receivedCents} céntimos.`,
      expected: expectedCents,
      received: receivedCents,
    };
  }

  // Gate 3: session.currency coincide con la divisa configurada
  const receivedCurrency = (session.currency || '').toLowerCase();
  const expectedCurrency = (orderData.payment?.currency || orderData.currency || CURRENCY).toLowerCase();
  if (receivedCurrency && expectedCurrency && receivedCurrency !== expectedCurrency) {
    return {
      valid: false,
      gateFailed: 'currency_mismatch',
      reason: `Discrepancia de divisa: esperado ${expectedCurrency}, recibido ${receivedCurrency}`,
      expected: expectedCurrency,
      received: receivedCurrency,
    };
  }

  // Gate 4: session.livemode coincide con el pedido / entorno
  const orderLivemode = typeof orderData.payment?.livemode === 'boolean'
    ? orderData.payment.livemode
    : typeof orderData.livemode === 'boolean'
    ? orderData.livemode
    : activeLivemode;

  if (session.livemode !== orderLivemode) {
    return {
      valid: false,
      gateFailed: 'livemode_mismatch',
      reason: `Discrepancia de entorno: session.livemode=${session.livemode} no coincide con orderLivemode=${orderLivemode}`,
      expected: orderLivemode,
      received: session.livemode,
    };
  }

  return { valid: true };
}

/**
 * Procesa la confirmación de pago de un pedido con Stripe Checkout de forma atómica y segura.
 * Utilizado de manera unificada por el Webhook y por el Job de Conciliación.
 */
export async function confirmStripePaymentSafely({
  orderId,
  session,
  eventId,
  source = 'webhook',
}: {
  orderId: string;
  session: Stripe.Checkout.Session;
  eventId?: string;
  source: 'webhook' | 'cron';
}): Promise<{ success: boolean; outcome: string; incidentId?: string }> {
  const stripe = getStripe();
  const { isLivemode } = getStripeCredentials();
  const orderRef = adminDB.collection('orders').doc(orderId);

  // 1. Obtener fee de balance_transaction si es posible
  let feeCents = 0;
  let chargeId: string | null = null;
  let piId: string | null = typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id || null;

  try {
    let paymentIntent: Stripe.PaymentIntent | null = null;
    if (session.payment_intent && typeof session.payment_intent === 'object') {
      paymentIntent = session.payment_intent as Stripe.PaymentIntent;
    } else if (piId) {
      paymentIntent = await stripe.paymentIntents.retrieve(piId, {
        expand: ['latest_charge.balance_transaction'],
      });
    }

    if (paymentIntent?.latest_charge) {
      const charge = typeof paymentIntent.latest_charge === 'object'
        ? paymentIntent.latest_charge as Stripe.Charge
        : await stripe.charges.retrieve(paymentIntent.latest_charge as string, { expand: ['balance_transaction'] });

      chargeId = charge.id;
      if (charge.balance_transaction) {
        const balanceTx = typeof charge.balance_transaction === 'object'
          ? charge.balance_transaction as Stripe.BalanceTransaction
          : await stripe.balanceTransactions.retrieve(charge.balance_transaction as string);
        feeCents = balanceTx.fee || 0;
      }
    }
  } catch (feeErr: any) {
    console.warn(`[Stripe Confirmation] No se pudo obtener balance_transaction para orden ${orderId}:`, feeErr?.message);
  }

  // 2. Transacción de Firestore: verificar compuertas, estado actual y actualizar
  let gateError: GateValidationResult | null = null;
  let isCanceledLatePayment = false;
  let alreadyPaid = false;

  await adminDB.runTransaction(async (tx: Transaction) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) {
      throw new Error(`ORDER_NOT_FOUND:${orderId}`);
    }

    const orderData = snap.data() || {};
    const currentStatus = orderData.status;

    // A. Si el pedido ya está pagado, no hacer nada
    if (currentStatus === 'paid' || orderData.payment?.status === 'paid') {
      alreadyPaid = true;
      return;
    }

    // B. Si el pedido ya está cancelado, ABORTAR y marcar late payment
    if (currentStatus === 'canceled' || currentStatus === 'cancelled') {
      isCanceledLatePayment = true;
      return;
    }

    // C. Validar las 4 compuertas
    const gateCheck = validatePaymentGates(orderData, session, isLivemode);
    if (!gateCheck.valid) {
      gateError = gateCheck;
      return;
    }

    // D. Todo correcto: construir el objeto payment blindado
    const newPayment: OrderPayment = {
      status: 'paid',
      capturedCents: session.amount_total || 0,
      feeCents: feeCents,
      refunds: [],
      currency: CURRENCY,
      livemode: session.livemode,
      stripeSessionId: session.id,
      stripePaymentIntentId: piId,
      stripeChargeId: chargeId,
      paidAt: new Date().toISOString(),
    };

    // E. Transición inmutable mediante la máquina de estados oficial
    await transitionOrderInTransaction(
      tx,
      orderRef,
      'paid',
      {
        source,
        eventId: eventId || null,
        reason: 'Pago de Stripe confirmado',
        metadata: {
          sessionTotalCents: session.amount_total,
          feeCents,
        },
      },
      {
        payment: newPayment,
        stripeCheckoutSessionId: session.id,
        stripePaymentIntentId: piId,
        stripeChargeId: chargeId,
        stripeGrossAmountCents: session.amount_total || 0,
        stripeFeeCents: feeCents,
        stripeNetCents: (session.amount_total || 0) - feeCents,
        paidAt: Timestamp.now(),
        livemode: session.livemode,
      }
    );
  });

  // 3. Manejo de resultados fuera de la transacción
  if (alreadyPaid) {
    return { success: true, outcome: 'ALREADY_PAID' };
  }

  if (isCanceledLatePayment) {
    const incidentId = await createPaymentIncident({
      type: 'late_payment_on_canceled',
      severity: 'critical',
      orderId,
      stripeSessionId: session.id,
      stripePaymentIntentId: piId,
      stripeChargeId: chargeId,
      eventId,
      message: `¡PAGO RECIBIDO SOBRE PEDIDO CANCELADO! El pedido ${orderId} ya estaba en estado 'canceled'. Stripe cobró ${(session.amount_total || 0) / 100}€. NO se modificó el pedido. Se requiere revisión manual inmediata.`,
      details: {
        sessionAmountCents: session.amount_total,
        sessionStatus: session.status,
        sessionPaymentStatus: session.payment_status,
      },
    });
    return { success: false, outcome: 'PAID_ON_CANCELED_ORDER', incidentId };
  }

  if (gateError) {
    const g = gateError as GateValidationResult;
    const incidentId = await createPaymentIncident({
      type: (g.gateFailed || 'stripe_error') as any,
      severity: 'high',
      orderId,
      stripeSessionId: session.id,
      stripePaymentIntentId: piId,
      stripeChargeId: chargeId,
      eventId,
      message: `Compuerta de validación fallida al confirmar pedido ${orderId}: ${g.reason}`,
      details: {
        gateFailed: g.gateFailed,
        expected: g.expected,
        received: g.received,
      },
    });
    return { success: false, outcome: 'GATE_FAILED', incidentId };
  }

  // 4. Disparar fulfillment estándar (descuento de stock en Firestore, Sendcloud y emails)
  try {
    await (fulfillOrder as any)({
      orderId,
      metadata: session.metadata || {},
      paymentIntentId: piId,
      customerDetails: session.customer_details || {},
      stripeSessionId: session.id,
      eventId,
      eventType: 'checkout.session.completed',
    });
  } catch (fulfillErr: any) {
    console.error(`[Stripe Confirmation] Error en fulfillOrder secundario para pedido ${orderId}:`, fulfillErr?.message);
  }

  return { success: true, outcome: 'CONFIRMED_AND_PAID' };
}
