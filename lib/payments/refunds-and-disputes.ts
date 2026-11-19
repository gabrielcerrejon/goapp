/**
 * @file lib/payments/refunds-and-disputes.ts
 * Módulo 5: Gestión de Reembolsos Seguros, Disputas, Alertas de Fraude y Freno de Emergencia en Sendcloud.
 *
 * GARANTÍAS DE ARQUITECTURA DISTRIBUIDA:
 * 1. Servicio de Reembolso Seguro (`initiateOrderRefund`):
 *    - Caso C1 (Disputa activa): Verifica tanto en Firestore (`DISPUTED_FREEZE` / `disputeFreeze`) como
 *      en tiempo real en Stripe (`charge.disputed === true`). Si hay disputa abierta, aborta lanzando:
 *      "No se puede reembolsar un cargo con disputa abierta; debe resolverse en el centro de disputas".
 *    - Transiciona a `REFUND_PENDING` y ejecuta `stripe.refunds.create()` con
 *      `idempotencyKey: "refund_" + orderId + "_" + (amountCents || "full")`.
 *    - Si el pedido ya tenía `sendcloudParcelId` y aún no ha sido entregado al transportista, invoca
 *      automáticamente `cancelSendcloudParcel` (`POST /api/v2/parcels/{id}/cancel`).
 * 2. Webhooks de Reembolso Fallido (Casos C2 y C4: `charge.refund.updated`, `refund.failed`):
 *    - Si `refund.status === 'failed'`, transiciona el pedido a `REFUND_FAILED`, persiste `refundFailureReason`
 *      y genera una alerta en `admin_alerts` indicando si requiere transferencia bancaria manual (IBAN) al cliente
 *      (`expired_or_canceled_card`) o recarga de saldo en Stripe (`insufficient_funds`).
 * 3. Freno de Emergencia ante Disputas y Fraude (Casos D3 y D4: `charge.dispute.created`, `radar.early_fraud_warning.created`):
 *    - Congela inmediatamente el pedido en `DISPUTED_FREEZE` (`disputeFreeze: true`).
 *    - Si existe `sendcloudParcelId` y no ha salido del almacén, ejecuta `cancelSendcloudParcel(sendcloudParcelId)`
 *      para impedir la salida física de la mercancía.
 */

import Stripe from 'stripe';
import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { isTransitionAllowed, transitionOrderState } from '@/lib/orders/state-machine';
import {
  cancelSendcloudParcel,
  isParcelEligibleForCancellation,
  type CancelSendcloudParcelResult,
} from '@/lib/sendcloud/client';
import type {
  AdminAlertDocument,
  OrderDocument,
  OrderStatus,
} from '@/types/order';

export { cancelSendcloudParcel };

export class DisputeActiveRefundBlockedError extends Error {
  public readonly statusCode = 409;
  public readonly code = 'DISPUTE_ACTIVE_REFUND_BLOCKED';
  public readonly orderId: string;

  constructor(orderId: string) {
    super('No se puede reembolsar un cargo con disputa abierta; debe resolverse en el centro de disputas');
    this.name = 'DisputeActiveRefundBlockedError';
    this.orderId = orderId;
  }
}

export class RefundOperationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = 'REFUND_OPERATION_ERROR') {
    super(message);
    this.name = 'RefundOperationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export type StripeRefundReason = 'duplicate' | 'fraudulent' | 'requested_by_customer';

export interface InitiateOrderRefundResult {
  orderId: string;
  refundId: string;
  refundStatus: string | null;
  orderStatus: OrderStatus;
  amountRefundedCents: number;
  idempotencyKey: string;
  parcelCancellation: CancelSendcloudParcelResult | null;
}

/**
 * Clasifica el motivo de fallo de reembolso de Stripe (`expired_or_canceled_card`, `insufficient_funds`, etc.)
 * para determinar la acción operativa exacta en `admin_alerts` (Casos C2 y C4).
 */
export function buildRefundFailureAdminAlert(params: {
  alertId: string;
  orderId: string;
  failureReason: string;
  stripeEventId: string | null;
  stripePaymentIntentId: string | null;
  stripeRefundId: string | null;
  now: Timestamp;
}): AdminAlertDocument {
  const reason = params.failureReason.trim().toLowerCase();

  if (
    reason === 'expired_or_canceled_card' ||
    reason === 'lost_or_stolen_card' ||
    reason === 'declined' ||
    reason === 'invalid account'
  ) {
    return {
      id: params.alertId,
      orderId: params.orderId,
      type: 'REFUND_FAILED_MANUAL_IBAN_REQUIRED',
      severity: 'HIGH',
      status: 'OPEN',
      title: `Reembolso rebotado (${reason}) — Requiere transferencia IBAN manual`,
      description:
        `El reembolso en Stripe (${params.stripeRefundId || 'N/A'}) para el pedido '${params.orderId}' ` +
        `ha fallado con código '${reason}' porque la tarjeta o cuenta bancaria del cliente está cancelada. ` +
        `Se debe contactar al cliente para solicitar un IBAN y realizar una transferencia bancaria manual.`,
      requiredAction: 'MANUAL_IBAN_TRANSFER_TO_CUSTOMER',
      stripeEventId: params.stripeEventId,
      stripePaymentIntentId: params.stripePaymentIntentId,
      stripeRefundId: params.stripeRefundId,
      stripeDisputeId: null,
      refundFailureReason: reason,
      sendcloudParcelId: null,
      parcelCancellationAttempted: false,
      parcelCancellationSucceeded: false,
      createdAt: params.now,
      updatedAt: params.now,
    };
  }

  if (reason === 'insufficient_funds') {
    return {
      id: params.alertId,
      orderId: params.orderId,
      type: 'REFUND_FAILED_STRIPE_TOPUP_REQUIRED',
      severity: 'CRITICAL',
      status: 'OPEN',
      title: 'Reembolso fallido por saldo insuficiente en Stripe (insufficient_funds)',
      description:
        `El reembolso en Stripe (${params.stripeRefundId || 'N/A'}) para el pedido '${params.orderId}' ` +
        `fue rechazado por falta de fondos disponibles en nuestro balance de Stripe. ` +
        `Se requiere recargar el saldo de Stripe y reintentar el reembolso del pedido.`,
      requiredAction: 'TOP_UP_STRIPE_BALANCE',
      stripeEventId: params.stripeEventId,
      stripePaymentIntentId: params.stripePaymentIntentId,
      stripeRefundId: params.stripeRefundId,
      stripeDisputeId: null,
      refundFailureReason: reason,
      sendcloudParcelId: null,
      parcelCancellationAttempted: false,
      parcelCancellationSucceeded: false,
      createdAt: params.now,
      updatedAt: params.now,
    };
  }

  return {
    id: params.alertId,
    orderId: params.orderId,
    type: 'REFUND_FAILED_GENERIC',
    severity: 'HIGH',
    status: 'OPEN',
    title: `Fallo en reembolso de Stripe (${reason})`,
    description:
      `El reembolso (${params.stripeRefundId || 'N/A'}) del pedido '${params.orderId}' falló con motivo '${reason}'. ` +
      `Requiere revisión manual y resolución con el cliente o soporte de Stripe.`,
    requiredAction: 'MANUAL_REVIEW',
    stripeEventId: params.stripeEventId,
    stripePaymentIntentId: params.stripePaymentIntentId,
    stripeRefundId: params.stripeRefundId,
    stripeDisputeId: null,
    refundFailureReason: reason,
    sendcloudParcelId: null,
    parcelCancellationAttempted: false,
    parcelCancellationSucceeded: false,
    createdAt: params.now,
    updatedAt: params.now,
  };
}

/**
 * 1. Servicio de Reembolso Seguro (`initiateOrderRefund`).
 */
export async function initiateOrderRefund(
  orderId: string,
  amountCents?: number,
  reason: StripeRefundReason = 'requested_by_customer'
): Promise<InitiateOrderRefundResult> {
  const cleanOrderId = typeof orderId === 'string' ? orderId.trim() : '';
  if (!cleanOrderId) {
    throw new RefundOperationError('El parámetro orderId es obligatorio.', 400, 'MISSING_ORDER_ID');
  }

  if (amountCents !== undefined) {
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      throw new RefundOperationError(
        'El parámetro amountCents debe ser un entero positivo en céntimos.',
        400,
        'INVALID_REFUND_AMOUNT'
      );
    }
  }

  const orderRef = adminDB.collection('orders').doc(cleanOrderId) as DocumentReference;
  const orderSnap = await orderRef.get();

  if (!orderSnap.exists) {
    throw new RefundOperationError(`El pedido '${cleanOrderId}' no existe en Firestore.`, 404, 'ORDER_NOT_FOUND');
  }

  const initialOrder = orderSnap.data() as OrderDocument;

  if (initialOrder.status === 'DISPUTED_FREEZE' || initialOrder.disputeFreeze === true) {
    throw new DisputeActiveRefundBlockedError(cleanOrderId);
  }

  if (!initialOrder.stripePaymentIntentId) {
    throw new RefundOperationError(
      `El pedido '${cleanOrderId}' no tiene un stripePaymentIntentId asociado para reembolsar.`,
      422,
      'MISSING_PAYMENT_INTENT_ID'
    );
  }

  if (amountCents !== undefined && amountCents > initialOrder.totalCents) {
    throw new RefundOperationError(
      `El importe a reembolsar (${amountCents} céntimos) supera el total del pedido (${initialOrder.totalCents} céntimos).`,
      422,
      'REFUND_EXCEEDS_ORDER_TOTAL'
    );
  }

  const stripe = getStripe();

  const paymentIntent = await stripe.paymentIntents.retrieve(initialOrder.stripePaymentIntentId, {
    expand: ['latest_charge'],
  });

  const latestCharge =
    paymentIntent.latest_charge && typeof paymentIntent.latest_charge === 'object'
      ? (paymentIntent.latest_charge as Stripe.Charge)
      : null;

  if (latestCharge?.disputed === true) {
    await adminDB.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) return;
      const current = snap.data() as OrderDocument;
      if (current.status !== 'DISPUTED_FREEZE' && isTransitionAllowed(current.status, 'DISPUTED_FREEZE')) {
        await transitionOrderState(tx, orderRef, 'DISPUTED_FREEZE', {
          actor: 'admin',
          stripePaymentIntentId: paymentIntent.id,
          reason: 'Bloqueo detectado al intentar reembolsar: el cargo en Stripe tiene una disputa activa (disputed === true).',
        });
      } else {
        tx.update(orderRef, {
          disputeFreeze: true,
          updatedAt: Timestamp.now(),
        });
      }
    });

    throw new DisputeActiveRefundBlockedError(cleanOrderId);
  }

  const preRefundContext = await adminDB.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) {
      throw new RefundOperationError(`El pedido '${cleanOrderId}' no existe.`, 404, 'ORDER_NOT_FOUND');
    }

    const order = snap.data() as OrderDocument;
    if (order.status === 'DISPUTED_FREEZE' || order.disputeFreeze === true) {
      throw new DisputeActiveRefundBlockedError(cleanOrderId);
    }

    if (order.status === 'REFUNDED' && !amountCents) {
      throw new RefundOperationError(
        `El pedido '${cleanOrderId}' ya fue reembolsado en su totalidad.`,
        409,
        'ORDER_ALREADY_REFUNDED'
      );
    }

    if (!isTransitionAllowed(order.status, 'REFUND_PENDING') && order.status !== 'REFUND_PENDING') {
      throw new RefundOperationError(
        `El pedido '${cleanOrderId}' no puede iniciar un reembolso desde el estado '${order.status}'.`,
        409,
        'ORDER_NOT_ELIGIBLE_FOR_REFUND'
      );
    }

    if (order.status !== 'REFUND_PENDING') {
      await transitionOrderState(tx, orderRef, 'REFUND_PENDING', {
        actor: 'admin',
        stripePaymentIntentId: order.stripePaymentIntentId ?? undefined,
        reason: `Reembolso solicitado (${amountCents ? `${amountCents} céntimos` : 'importe total'}) — motivo: ${reason}.`,
      });
    }

    tx.update(orderRef, {
      needsFulfillmentRetry: false,
      updatedAt: Timestamp.now(),
    });

    const queueRef = adminDB.collection('fulfillment_queue').doc(cleanOrderId) as DocumentReference;
    tx.set(
      queueRef,
      {
        orderId: cleanOrderId,
        status: 'CANCELLED_BY_REFUND',
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );

    return order;
  });

  let parcelCancellation: CancelSendcloudParcelResult | null = null;
  if (
    preRefundContext.sendcloudParcelId !== null &&
    preRefundContext.sendcloudParcelId !== undefined &&
    isParcelEligibleForCancellation(preRefundContext)
  ) {
    parcelCancellation = await cancelSendcloudParcel(preRefundContext.sendcloudParcelId);
    if (parcelCancellation.cancelled) {
      await orderRef.set(
        {
          logisticsStatus: 'cancelled',
          logisticsStatusMessage: 'Cancelado automáticamente al iniciar reembolso del pedido.',
          updatedAt: Timestamp.now(),
        },
        { merge: true }
      );
    }
  }

  const idempotencyKey = `refund_${cleanOrderId}_${amountCents || 'full'}`;

  let refund: Stripe.Refund;
  try {
    refund = await stripe.refunds.create(
      {
        payment_intent: paymentIntent.id,
        ...(amountCents !== undefined ? { amount: amountCents } : {}),
        reason,
        metadata: {
          orderId: cleanOrderId,
          scope: amountCents !== undefined ? `partial_${amountCents}` : 'full',
        },
      },
      {
        idempotencyKey,
      }
    );
  } catch (stripeErr) {
    const errMsg = stripeErr instanceof Error ? stripeErr.message : 'Error ejecutando reembolso en Stripe';
    const errCode =
      stripeErr instanceof Stripe.errors.StripeError ? stripeErr.code || stripeErr.type : 'stripe_refund_error';

    await adminDB.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) return;
      const current = snap.data() as OrderDocument;
      const now = Timestamp.now();

      if (isTransitionAllowed(current.status, 'REFUND_FAILED')) {
        await transitionOrderState(tx, orderRef, 'REFUND_FAILED', {
          actor: 'admin',
          stripePaymentIntentId: paymentIntent.id,
          errorCode: errCode,
          errorMessage: errMsg,
          reason: `Fallo al crear reembolso en Stripe: ${errMsg}`,
        });
      }

      const alertRef = adminDB.collection('admin_alerts').doc();
      const alertDoc = buildRefundFailureAdminAlert({
        alertId: alertRef.id,
        orderId: cleanOrderId,
        failureReason: errCode,
        stripeEventId: null,
        stripePaymentIntentId: paymentIntent.id,
        stripeRefundId: null,
        now,
      });
      tx.set(alertRef, alertDoc);
    });

    throw stripeErr;
  }

  const finalStatus = await adminDB.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) return 'REFUND_PENDING' as OrderStatus;
    const current = snap.data() as OrderDocument;
    const now = Timestamp.now();

    if (refund.status === 'succeeded' && isTransitionAllowed(current.status, 'REFUNDED')) {
      await transitionOrderState(tx, orderRef, 'REFUNDED', {
        actor: 'admin',
        stripePaymentIntentId: paymentIntent.id,
        stripeRefundId: refund.id,
        reason: `Reembolso confirmado por Stripe (${refund.id}) por importe de ${refund.amount} céntimos.`,
      });
      return 'REFUNDED' as OrderStatus;
    }

    if (refund.status === 'failed' && isTransitionAllowed(current.status, 'REFUND_FAILED')) {
      const failureReason = refund.failure_reason || 'refund_failed';
      await transitionOrderState(tx, orderRef, 'REFUND_FAILED', {
        actor: 'admin',
        stripePaymentIntentId: paymentIntent.id,
        stripeRefundId: refund.id,
        errorCode: failureReason,
        errorMessage: `El reembolso ${refund.id} falló con motivo '${failureReason}'.`,
        reason: `Reembolso ${refund.id} reportado como fallido (${failureReason}).`,
      });

      const alertRef = adminDB.collection('admin_alerts').doc();
      const alertDoc = buildRefundFailureAdminAlert({
        alertId: alertRef.id,
        orderId: cleanOrderId,
        failureReason,
        stripeEventId: null,
        stripePaymentIntentId: paymentIntent.id,
        stripeRefundId: refund.id,
        now,
      });
      tx.set(alertRef, alertDoc);

      return 'REFUND_FAILED' as OrderStatus;
    }

    tx.update(orderRef, {
      stripeRefundId: refund.id,
      updatedAt: now,
    });
    return current.status;
  });

  return {
    orderId: cleanOrderId,
    refundId: refund.id,
    refundStatus: refund.status,
    orderStatus: finalStatus,
    amountRefundedCents: refund.amount,
    idempotencyKey,
    parcelCancellation,
  };
}

/**
 * 2. Handler Transaccional para Eventos de Reembolso en el Webhook de Stripe (`charge.refund.updated`, `refund.failed`).
 */
export async function processStripeRefundWebhookInTransaction(params: {
  tx: Transaction;
  orderRef: DocumentReference;
  order: OrderDocument;
  event: Stripe.Event;
  now: Timestamp;
}): Promise<{ outcome: string; alertCreated: boolean }> {
  const { tx, orderRef, order, event, now } = params;
  const rawObj = event.data.object as unknown as Record<string, unknown>;

  let refundId: string | null = null;
  let refundStatus: string | null = null;
  let failureReason: string | null = null;
  let paymentIntentId: string | null = null;

  if (rawObj.object === 'refund') {
    const r = rawObj as unknown as Stripe.Refund;
    refundId = r.id;
    refundStatus = r.status;
    failureReason = r.failure_reason ?? null;
    paymentIntentId = typeof r.payment_intent === 'string' ? r.payment_intent : r.payment_intent?.id ?? null;
  } else if (rawObj.object === 'charge') {
    const c = rawObj as unknown as Stripe.Charge;
    paymentIntentId = typeof c.payment_intent === 'string' ? c.payment_intent : c.payment_intent?.id ?? null;
    const latestRefund = c.refunds?.data?.[0];
    if (latestRefund) {
      refundId = latestRefund.id;
      refundStatus = latestRefund.status;
      failureReason = latestRefund.failure_reason ?? null;
    }
  }

  if (event.type === 'refund.failed' || refundStatus === 'failed') {
    const resolvedFailureReason = failureReason || 'expired_or_canceled_card';

    if (isTransitionAllowed(order.status, 'REFUND_FAILED')) {
      await transitionOrderState(tx, orderRef, 'REFUND_FAILED', {
        actor: 'stripe_webhook',
        stripeEventId: event.id,
        stripeEventType: event.type,
        stripeEventCreated: event.created,
        stripePaymentIntentId: paymentIntentId ?? order.stripePaymentIntentId ?? undefined,
        stripeRefundId: refundId ?? undefined,
        errorCode: resolvedFailureReason,
        errorMessage: `Reembolso fallido en Stripe (${resolvedFailureReason}).`,
        reason: `Webhook '${event.type}': el reembolso '${refundId || 'N/A'}' falló con código '${resolvedFailureReason}'.`,
      });
    } else {
      tx.update(orderRef, {
        refundFailureReason: resolvedFailureReason,
        stripeRefundId: refundId ?? order.stripeRefundId ?? null,
        updatedAt: now,
      });
    }

    const alertId = `alert_${event.id}`;
    const alertRef = adminDB.collection('admin_alerts').doc(alertId) as DocumentReference;
    const alertDoc = buildRefundFailureAdminAlert({
      alertId,
      orderId: orderRef.id,
      failureReason: resolvedFailureReason,
      stripeEventId: event.id,
      stripePaymentIntentId: paymentIntentId ?? order.stripePaymentIntentId,
      stripeRefundId: refundId ?? order.stripeRefundId,
      now,
    });

    tx.set(alertRef, alertDoc, { merge: true });

    return {
      outcome: `REFUND_FAILED_${resolvedFailureReason.toUpperCase()}`,
      alertCreated: true,
    };
  }

  if (refundStatus === 'succeeded' && isTransitionAllowed(order.status, 'REFUNDED')) {
    await transitionOrderState(tx, orderRef, 'REFUNDED', {
      actor: 'stripe_webhook',
      stripeEventId: event.id,
      stripeEventType: event.type,
      stripeEventCreated: event.created,
      stripePaymentIntentId: paymentIntentId ?? order.stripePaymentIntentId ?? undefined,
      stripeRefundId: refundId ?? undefined,
      reason: `Reembolso '${refundId || 'N/A'}' confirmado como 'succeeded' vía webhook '${event.type}'.`,
    });

    return {
      outcome: 'REFUND_SUCCEEDED',
      alertCreated: false,
    };
  }

  return {
    outcome: `REFUND_UPDATED_${String(refundStatus || 'UNKNOWN').toUpperCase()}`,
    alertCreated: false,
  };
}

/**
 * 3. Freno de Emergencia ante Disputas y Fraude (Casos D3 y D4).
 */
export function freezeOrderOnDisputeOrFraudInTransaction(params: {
  tx: Transaction;
  orderRef: DocumentReference;
  order: OrderDocument;
  event: Stripe.Event;
  now: Timestamp;
}): {
  shouldCancelSendcloudParcel: boolean;
  sendcloudParcelId: number | string | null;
} {
  const { tx, orderRef, order, event, now } = params;
  const isEarlyFraudWarning = event.type === 'radar.early_fraud_warning.created';

  const queueRef = adminDB.collection('fulfillment_queue').doc(orderRef.id) as DocumentReference;
  tx.set(
    queueRef,
    {
      orderId: orderRef.id,
      status: 'FROZEN_BY_DISPUTE_OR_FRAUD',
      triggerStripeEventId: event.id,
      updatedAt: now,
    },
    { merge: true }
  );

  tx.update(orderRef, {
    disputeFreeze: true,
    ...(isEarlyFraudWarning ? { fraudHold: true } : {}),
    needsFulfillmentRetry: false,
    fulfillmentLock: null,
    updatedAt: now,
  });

  const eligibleToCancelParcel = isParcelEligibleForCancellation(order);

  return {
    shouldCancelSendcloudParcel: eligibleToCancelParcel,
    sendcloudParcelId: order.sendcloudParcelId ?? null,
  };
}

/**
 * Ejecuta la cancelación de emergencia en Sendcloud y registra el resultado en `admin_alerts`.
 */
export async function executeEmergencySendcloudBrakeAfterFreeze(params: {
  orderRef: DocumentReference;
  sendcloudParcelId: number | string | null;
  shouldCancelSendcloudParcel: boolean;
  event: Stripe.Event;
  disputeId: string | null;
  paymentIntentId: string | null;
}): Promise<CancelSendcloudParcelResult | null> {
  const { orderRef, sendcloudParcelId, shouldCancelSendcloudParcel, event, disputeId, paymentIntentId } = params;
  const isEarlyFraud = event.type === 'radar.early_fraud_warning.created';

  let cancelResult: CancelSendcloudParcelResult | null = null;

  if (shouldCancelSendcloudParcel && sendcloudParcelId !== null && sendcloudParcelId !== undefined) {
    cancelResult = await cancelSendcloudParcel(sendcloudParcelId);

    if (cancelResult.cancelled) {
      await orderRef.set(
        {
          logisticsStatus: 'cancelled',
          logisticsStatusMessage: `Freno de emergencia ejecutado por ${event.type}: etiqueta anulada en Sendcloud.`,
          updatedAt: Timestamp.now(),
        },
        { merge: true }
      );
    }
  }

  const now = Timestamp.now();
  const alertId = `alert_${event.id}`;
  const alertRef = adminDB.collection('admin_alerts').doc(alertId) as DocumentReference;

  const alertDoc: AdminAlertDocument = {
    id: alertId,
    orderId: orderRef.id,
    type: isEarlyFraud ? 'EARLY_FRAUD_WARNING_FREEZE' : 'DISPUTE_EMERGENCY_FREEZE',
    severity: 'CRITICAL',
    status: 'OPEN',
    title: isEarlyFraud
      ? `Alerta temprana de fraude (Radar) en pedido '${orderRef.id}' — Envío bloqueado`
      : `Contracargo/Disputa abierta en pedido '${orderRef.id}' — DISPUTED_FREEZE activado`,
    description:
      sendcloudParcelId !== null
        ? cancelResult?.cancelled
          ? `Se recibió '${event.type}' y se anuló automáticamente la etiqueta #${String(sendcloudParcelId)} en Sendcloud antes de salir del almacén.`
          : `ATENCIÓN URGENTE: Se recibió '${event.type}' sobre un pedido con etiqueta #${String(sendcloudParcelId)}, pero Sendcloud no pudo cancelarla automáticamente (${cancelResult?.message || 'ya en tránsito'}). Interceptar el paquete físicamente con el transportista.`
        : `Se recibió '${event.type}'. El pedido ha sido congelado en DISPUTED_FREEZE antes de generar etiqueta en Sendcloud.`,
    requiredAction: 'STOP_PHYSICAL_SHIPMENT_AND_SUBMIT_EVIDENCE',
    stripeEventId: event.id,
    stripePaymentIntentId: paymentIntentId,
    stripeRefundId: null,
    stripeDisputeId: disputeId,
    refundFailureReason: null,
    sendcloudParcelId: sendcloudParcelId ?? null,
    parcelCancellationAttempted: Boolean(shouldCancelSendcloudParcel && sendcloudParcelId !== null),
    parcelCancellationSucceeded: Boolean(cancelResult?.cancelled),
    createdAt: now,
    updatedAt: now,
  };

  await alertRef.set(alertDoc, { merge: true });

  return cancelResult;
}
