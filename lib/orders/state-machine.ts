/**
 * @file lib/orders/state-machine.ts
 * Motor de Transición de Estados Determinista para Pedidos (Módulo 1).
 *
 * GARANTÍAS DE SISTEMAS DISTRIBUIDOS:
 * 1. Determinismo estricto: Solo se permiten transiciones definidas en `ALLOWED_TRANSITIONS`.
 * 2. Inmutabilidad hacia atrás: Prohibido retroceder desde `PAID_VERIFIED`, `SHIPPED` o `DISPUTED_FREEZE`
 *    hacia `PAYMENT_FAILED` o `STOCK_RESERVED` (protección contra webhooks fuera de orden).
 * 3. Ordenamiento temporal monotónico: Compara `metadata.stripeEventCreated` contra `lastStripeEventCreated`
 *    para descartar eventos antiguos de Stripe que lleguen con retraso de red.
 * 4. Trazabilidad auditable: Cada cambio de estado se persiste atómicamente en la subcolección `state_history`.
 */

import {
  Timestamp,
  type DocumentReference,
  type Transaction,
} from 'firebase-admin/firestore';
import {
  ORDER_STATUSES,
  type OrderDocument,
  type OrderStateHistoryEntry,
  type OrderStatus,
  type OrderTransitionMetadata,
} from '@/types/order';

/**
 * Matriz determinista de transiciones válidas (`fromStatus -> toStatus[]`).
 *
 * Reglas críticas de seguridad:
 * - `PAID_VERIFIED`, `SHIPPED` y `DISPUTED_FREEZE` JAMÁS pueden transicionar a `PAYMENT_FAILED` ni a `STOCK_RESERVED`.
 * - `EXPIRED` puede transicionar a `COMPENSATING_REFUND_REQUIRED` (sin stock) o `PAID_VERIFIED` (si se re-reserva stock atómicamente).
 * - `DISPUTED_FREEZE` congela cualquier operación logística o de pago normal.
 */
export const ALLOWED_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = Object.freeze({
  DRAFT: Object.freeze<OrderStatus[]>([
    'STOCK_RESERVED',
    'PAID_VERIFIED',
    'EXPIRED',
  ]),

  STOCK_RESERVED: Object.freeze<OrderStatus[]>([
    'PAYMENT_PROCESSING',
    'PAID_VERIFIED',
    'PAYMENT_FAILED',
    'EXPIRED',
    'DISPUTED_FREEZE',
  ]),

  PAYMENT_PROCESSING: Object.freeze<OrderStatus[]>([
    'PAID_VERIFIED',
    'PAYMENT_FAILED',
    'EXPIRED',
    'DISPUTED_FREEZE',
  ]),

  PAYMENT_FAILED: Object.freeze<OrderStatus[]>([
    'STOCK_RESERVED',
    'PAYMENT_PROCESSING',
    'PAID_VERIFIED',
    'EXPIRED',
    'DISPUTED_FREEZE',
  ]),

  PAID_VERIFIED: Object.freeze<OrderStatus[]>([
    'FULFILLMENT_QUEUED',
    'SHIPPED',
    'REFUND_PENDING',
    'REFUNDED',
    'REFUND_FAILED',
    'DISPUTED_FREEZE',
  ]),

  FULFILLMENT_QUEUED: Object.freeze<OrderStatus[]>([
    'SHIPPED',
    'PAID_VERIFIED',
    'REFUND_PENDING',
    'REFUND_FAILED',
    'DISPUTED_FREEZE',
  ]),

  SHIPPED: Object.freeze<OrderStatus[]>([
    'REFUND_PENDING',
    'REFUNDED',
    'REFUND_FAILED',
    'DISPUTED_FREEZE',
  ]),

  EXPIRED: Object.freeze<OrderStatus[]>([
    'COMPENSATING_REFUND_REQUIRED',
    'PAID_VERIFIED',
    'REFUNDED',
    'DISPUTED_FREEZE',
  ]),

  COMPENSATING_REFUND_REQUIRED: Object.freeze<OrderStatus[]>([
    'REFUND_PENDING',
    'REFUNDED',
    'REFUND_FAILED',
    'DISPUTED_FREEZE',
  ]),

  REFUND_PENDING: Object.freeze<OrderStatus[]>([
    'REFUNDED',
    'REFUND_FAILED',
    'DISPUTED_FREEZE',
  ]),

  REFUND_FAILED: Object.freeze<OrderStatus[]>([
    'REFUND_PENDING',
    'REFUNDED',
    'DISPUTED_FREEZE',
  ]),

  REFUNDED: Object.freeze<OrderStatus[]>([
    'DISPUTED_FREEZE',
  ]),

  DISPUTED_FREEZE: Object.freeze<OrderStatus[]>([
    'REFUNDED',
  ]),
});

/**
 * Normaliza cualquier estado (legacy, minúsculas o mayúsculas) al OrderStatus canónico.
 */
export function normalizeCanonicalStatus(rawStatus: unknown): OrderStatus {
  if (typeof rawStatus !== 'string' || !rawStatus.trim()) return 'DRAFT';
  const s = rawStatus.trim().toLowerCase();

  switch (s) {
    case 'draft':
      return 'DRAFT';
    case 'stock_reserved':
    case 'pending_payment':
    case 'pending':
    case 'unpaid':
      return 'STOCK_RESERVED';
    case 'payment_processing':
      return 'PAYMENT_PROCESSING';
    case 'paid_verified':
    case 'paid':
      return 'PAID_VERIFIED';
    case 'fulfillment_queued':
    case 'processing':
    case 'preparando':
      return 'FULFILLMENT_QUEUED';
    case 'shipped':
    case 'enviado':
    case 'en_transito':
    case 'in_transit':
      return 'SHIPPED';
    case 'payment_failed':
      return 'PAYMENT_FAILED';
    case 'expired':
    case 'canceled':
    case 'cancelled':
    case 'cancelado':
      return 'EXPIRED';
    case 'refund_pending':
      return 'REFUND_PENDING';
    case 'refunded':
      return 'REFUNDED';
    case 'refund_failed':
      return 'REFUND_FAILED';
    case 'disputed_freeze':
      return 'DISPUTED_FREEZE';
    case 'compensating_refund_required':
      return 'COMPENSATING_REFUND_REQUIRED';
    default:
      if ((ORDER_STATUSES as readonly string[]).includes(rawStatus as string)) {
        return rawStatus as OrderStatus;
      }
      return 'DRAFT';
  }
}

/**
 * Estados protegidos desde los cuales está terminantemente prohibido retroceder
 * a estados de pre-pago o fallo de intento (`PAYMENT_FAILED`, `STOCK_RESERVED`, `DRAFT`).
 */
const PROTECTED_POST_PAYMENT_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'PAID_VERIFIED',
  'FULFILLMENT_QUEUED',
  'SHIPPED',
  'DISPUTED_FREEZE',
]);

const FORBIDDEN_REGRESSION_TARGETS: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'DRAFT',
  'STOCK_RESERVED',
  'PAYMENT_FAILED',
  'PAYMENT_PROCESSING',
  'EXPIRED',
]);

export class IllegalStateTransitionError extends Error {
  public readonly orderId: string;
  public readonly fromStatus: OrderStatus;
  public readonly toStatus: OrderStatus;
  public readonly code = 'ILLEGAL_ORDER_STATE_TRANSITION';

  constructor(orderId: string, fromStatus: OrderStatus, toStatus: OrderStatus, detail?: string) {
    super(
      `[OrderStateMachine] Transición ilegal en pedido '${orderId}': ${fromStatus} -> ${toStatus}` +
        (detail ? ` (${detail})` : '')
    );
    this.name = 'IllegalStateTransitionError';
    this.orderId = orderId;
    this.fromStatus = fromStatus;
    this.toStatus = toStatus;
  }
}

export class OrderValidationError extends Error {
  public readonly code: string;

  constructor(message: string, code = 'ORDER_STATE_VALIDATION_ERROR') {
    super(message);
    this.name = 'OrderValidationError';
    this.code = code;
  }
}

export interface TransitionOrderStateResult {
  transitioned: boolean;
  idempotent: boolean;
  ignoredOutOfOrder: boolean;
  orderId: string;
  previousStatus: OrderStatus;
  currentStatus: OrderStatus;
  historyEntryId: string | null;
  lastStripeEventCreated: number | null;
  reason: string;
}

/**
 * Verifica si un valor desconocido pertenece al conjunto estricto `OrderStatus` o sus variantes válidas.
 */
export function isValidOrderStatus(status: unknown): status is OrderStatus {
  if (typeof status !== 'string') return false;
  if ((ORDER_STATUSES as readonly string[]).includes(status)) return true;
  const normalized = normalizeCanonicalStatus(status);
  return (ORDER_STATUSES as readonly string[]).includes(normalized);
}

/**
 * Evalúa de forma pura y determinista si una transición `fromStatus -> toStatus` es legal.
 */
export function isTransitionAllowed(fromStatus: OrderStatus | string, toStatus: OrderStatus | string): boolean {
  const normFrom = normalizeCanonicalStatus(fromStatus);
  const normTo = normalizeCanonicalStatus(toStatus);

  if (!normFrom || !normTo) {
    return false;
  }

  // Idempotencia: el mismo estado canónico siempre está permitido
  if (normFrom === normTo) {
    return true;
  }

  // Guardia explícita de seguridad contra regresiones desde estados post-pago o congelados
  if (
    PROTECTED_POST_PAYMENT_STATUSES.has(normFrom) &&
    FORBIDDEN_REGRESSION_TARGETS.has(normTo)
  ) {
    return false;
  }

  const allowedTargets = ALLOWED_TRANSITIONS[normFrom];
  return Array.isArray(allowedTargets) && allowedTargets.includes(normTo);
}

/**
 * Ejecuta una transición de estado determinista y auditable sobre un pedido.
 *
 * DEBE invocarse SIEMPRE dentro de `db.runTransaction(async (tx) => { ... })`.
 *
 * @param tx Transacción activa de Firestore (`firebase-admin/firestore`)
 * @param orderRef Referencia al documento `orders/{orderId}`
 * @param nextStatus Estado destino estricto (`OrderStatus`) o variante válida
 * @param metadata Metadatos de auditoría, timestamps de Stripe y datos de Sendcloud
 */
export async function transitionOrderState(
  tx: Transaction,
  orderRef: DocumentReference,
  nextStatus: OrderStatus | string,
  metadata: OrderTransitionMetadata = {}
): Promise<TransitionOrderStateResult> {
  if (!tx || typeof tx.get !== 'function' || typeof tx.update !== 'function' || typeof tx.set !== 'function') {
    throw new OrderValidationError(
      'transitionOrderState requiere una instancia válida de Firestore Transaction (db.runTransaction).',
      'MISSING_FIRESTORE_TRANSACTION'
    );
  }

  if (!orderRef || typeof orderRef.id !== 'string') {
    throw new OrderValidationError(
      'transitionOrderState requiere un DocumentReference válido para el pedido.',
      'INVALID_ORDER_REFERENCE'
    );
  }

  if (!isValidOrderStatus(nextStatus)) {
    throw new OrderValidationError(
      `El estado destino '${String(nextStatus)}' no es un OrderStatus válido.`,
      'INVALID_TARGET_STATUS'
    );
  }

  const targetCanonicalStatus = normalizeCanonicalStatus(nextStatus);

  // 1. Lectura transaccional del documento del pedido
  const orderSnap = await tx.get(orderRef);
  if (!orderSnap.exists) {
    throw new OrderValidationError(
      `El pedido '${orderRef.id}' no existe en Firestore.`,
      'ORDER_NOT_FOUND'
    );
  }

  const orderData = orderSnap.data() as Partial<OrderDocument>;
  const rawCurrentStatus = orderData.status;

  if (!isValidOrderStatus(rawCurrentStatus)) {
    throw new OrderValidationError(
      `El pedido '${orderRef.id}' tiene un estado actual corrupto o no reconocido: '${String(rawCurrentStatus)}'.`,
      'CORRUPTED_CURRENT_STATUS'
    );
  }

  const currentStatus = normalizeCanonicalStatus(rawCurrentStatus);

  const incomingStripeCreated =
    typeof metadata.stripeEventCreated === 'number' && Number.isFinite(metadata.stripeEventCreated)
      ? Math.trunc(metadata.stripeEventCreated)
      : null;

  const lastStripeCreated =
    typeof orderData.lastStripeEventCreated === 'number' && Number.isFinite(orderData.lastStripeEventCreated)
      ? Math.trunc(orderData.lastStripeEventCreated)
      : null;

  // 2. Protección contra eventos duplicados exactos de Stripe cuando ya alcanzó el estado destino
  if (
    metadata.stripeEventId &&
    orderData.lastStripeEventId &&
    metadata.stripeEventId === orderData.lastStripeEventId &&
    currentStatus === targetCanonicalStatus
  ) {
    return {
      transitioned: false,
      idempotent: true,
      ignoredOutOfOrder: false,
      orderId: orderRef.id,
      previousStatus: currentStatus,
      currentStatus,
      historyEntryId: null,
      lastStripeEventCreated: lastStripeCreated,
      reason: `Evento de Stripe '${metadata.stripeEventId}' ya aplicado previamente.`,
    };
  }

  // 3. Protección monotónica contra webhooks de Stripe fuera de orden (Out-of-Order Webhook Guard)
  if (
    incomingStripeCreated !== null &&
    lastStripeCreated !== null &&
    incomingStripeCreated < lastStripeCreated
  ) {
    return {
      transitioned: false,
      idempotent: false,
      ignoredOutOfOrder: true,
      orderId: orderRef.id,
      previousStatus: currentStatus,
      currentStatus,
      historyEntryId: null,
      lastStripeEventCreated: lastStripeCreated,
      reason: `Evento de Stripe descartado por antigüedad (${incomingStripeCreated} < ${lastStripeCreated}).`,
    };
  }

  // 4. Manejo idempotente cuando el pedido ya se encuentra en el estado solicitado
  if (currentStatus === targetCanonicalStatus) {
    const updatedStripeCreated =
      incomingStripeCreated !== null
        ? Math.max(lastStripeCreated ?? incomingStripeCreated, incomingStripeCreated)
        : lastStripeCreated;

    if (
      (incomingStripeCreated !== null && updatedStripeCreated !== lastStripeCreated) ||
      (metadata.stripeEventId && metadata.stripeEventId !== orderData.lastStripeEventId)
    ) {
      tx.update(orderRef, {
        lastStripeEventCreated: updatedStripeCreated,
        lastStripeEventId: metadata.stripeEventId ?? orderData.lastStripeEventId ?? null,
        lastStripeEventType: metadata.stripeEventType ?? orderData.lastStripeEventType ?? null,
        updatedAt: Timestamp.now(),
      });
    }

    return {
      transitioned: false,
      idempotent: true,
      ignoredOutOfOrder: false,
      orderId: orderRef.id,
      previousStatus: currentStatus,
      currentStatus,
      historyEntryId: null,
      lastStripeEventCreated: updatedStripeCreated,
      reason: `El pedido ya se encuentra en estado ${currentStatus}.`,
    };
  }

  // 5. Validación de la matriz determinista ALLOWED_TRANSITIONS
  if (!isTransitionAllowed(currentStatus, targetCanonicalStatus)) {
    throw new IllegalStateTransitionError(
      orderRef.id,
      currentStatus,
      targetCanonicalStatus,
      metadata.reason || metadata.stripeEventType || 'Transición bloqueada por matriz determinista'
    );
  }

  // 6. Validación de invariantes de dominio según el estado destino
  const resolvedParcelId = metadata.sendcloudParcelId ?? orderData.sendcloudParcelId ?? null;
  const resolvedTrackingNumber =
    (typeof metadata.trackingNumber === 'string' && metadata.trackingNumber.trim()) ||
    (typeof orderData.trackingNumber === 'string' && orderData.trackingNumber.trim()) ||
    null;

  if (targetCanonicalStatus === 'SHIPPED') {
    if (resolvedParcelId === null || resolvedParcelId === '' || !resolvedTrackingNumber) {
      throw new OrderValidationError(
        `No se puede transicionar el pedido '${orderRef.id}' a SHIPPED sin 'sendcloudParcelId' y 'trackingNumber'.`,
        'MISSING_SHIPPING_IDENTIFIERS'
      );
    }
  }

  const now = Timestamp.now();
  const nextStripeEventCreated =
    incomingStripeCreated !== null
      ? Math.max(lastStripeCreated ?? incomingStripeCreated, incomingStripeCreated)
      : lastStripeCreated;

  // 7. Construir actualización atómica del documento principal del pedido
  const orderUpdate: Record<string, unknown> = {
    status: targetCanonicalStatus,
    canonicalStatus: targetCanonicalStatus,
    updatedAt: now,
    lastStripeEventCreated: nextStripeEventCreated,
  };

  if (targetCanonicalStatus === 'PAID_VERIFIED') {
    orderUpdate.order_status = 'paid';
    orderUpdate.payment_status = 'paid';
    orderUpdate.paymentStatus = 'paid';
    orderUpdate['payment.status'] = 'paid';
  } else if (targetCanonicalStatus === 'SHIPPED') {
    orderUpdate.order_status = 'shipped';
    orderUpdate.shipping_status = 'shipped';
  } else if (targetCanonicalStatus === 'FULFILLMENT_QUEUED') {
    orderUpdate.order_status = 'processing';
  }

  if (metadata.stripeEventId !== undefined) {
    orderUpdate.lastStripeEventId = metadata.stripeEventId;
  }
  if (metadata.stripeEventType !== undefined) {
    orderUpdate.lastStripeEventType = metadata.stripeEventType;
  }
  if (metadata.stripePaymentIntentId !== undefined) {
    orderUpdate.stripePaymentIntentId = metadata.stripePaymentIntentId;
  }
  if (metadata.stripeCheckoutSessionId !== undefined) {
    orderUpdate.stripeCheckoutSessionId = metadata.stripeCheckoutSessionId;
  }
  if (metadata.stripeRefundId !== undefined) {
    orderUpdate.stripeRefundId = metadata.stripeRefundId;
  }
  if (metadata.stripeDisputeId !== undefined) {
    orderUpdate.stripeDisputeId = metadata.stripeDisputeId;
  }

  // Marcas de tiempo y campos específicos según el estado alcanzado
  switch (nextStatus) {
    case 'PAID_VERIFIED':
      orderUpdate.paidAt = orderData.paidAt ?? now;
      orderUpdate.stockDeducted = true;
      orderUpdate.stockReserved = false;
      orderUpdate.lastError = null;
      break;

    case 'SHIPPED':
      orderUpdate.sendcloudParcelId = resolvedParcelId;
      orderUpdate.trackingNumber = resolvedTrackingNumber;
      if (metadata.trackingUrl !== undefined) {
        orderUpdate.trackingUrl = metadata.trackingUrl;
      }
      if (metadata.labelUrl !== undefined) {
        orderUpdate.labelUrl = metadata.labelUrl;
      }
      if (metadata.carrier !== undefined) {
        orderUpdate.carrier = metadata.carrier;
      }
      orderUpdate.shippedAt = orderData.shippedAt ?? now;
      orderUpdate.fulfillmentLock = null;
      orderUpdate.fulfillmentError = null;
      orderUpdate.needsFulfillmentRetry = false;
      break;

    case 'PAYMENT_FAILED':
      orderUpdate.lastError = {
        code: metadata.errorCode ?? null,
        declineCode: metadata.declineCode ?? null,
        message: metadata.errorMessage ?? metadata.reason ?? `Estado ${nextStatus}`,
        at: now,
      };
      break;

    case 'REFUND_FAILED':
      orderUpdate.refundFailureReason = metadata.errorCode ?? metadata.errorMessage ?? 'unknown_refund_failure';
      orderUpdate.lastError = {
        code: metadata.errorCode ?? null,
        declineCode: metadata.declineCode ?? null,
        message: metadata.errorMessage ?? metadata.reason ?? `Estado ${nextStatus}`,
        at: now,
      };
      break;

    case 'EXPIRED':
      orderUpdate.expiredAt = orderData.expiredAt ?? now;
      orderUpdate.stockReserved = false;
      break;

    case 'REFUNDED':
      orderUpdate.refundedAt = orderData.refundedAt ?? now;
      orderUpdate.refundFailureReason = null;
      break;

    case 'DISPUTED_FREEZE':
      orderUpdate.disputedAt = orderData.disputedAt ?? now;
      orderUpdate.disputeFreeze = true;
      orderUpdate.needsFulfillmentRetry = false;
      break;

    default:
      break;
  }

  // 8. Registrar entrada inmutable en la subcolección `state_history`
  const historyRef = orderRef.collection('state_history').doc();
  const reasonText =
    metadata.reason?.trim() ||
    (metadata.stripeEventType
      ? `Transición disparada por evento Stripe ${metadata.stripeEventType}`
      : `Transición de ${currentStatus} a ${nextStatus}`);

  const historyEntry: OrderStateHistoryEntry = {
    orderId: orderRef.id,
    fromStatus: currentStatus,
    toStatus: nextStatus,
    actor: metadata.actor ?? 'system',
    reason: reasonText,
    stripeEventId: metadata.stripeEventId ?? null,
    stripeEventType: metadata.stripeEventType ?? null,
    stripeEventCreated: incomingStripeCreated,
    sendcloudParcelId: resolvedParcelId,
    trackingNumber: resolvedTrackingNumber,
    errorCode: metadata.errorCode ?? null,
    declineCode: metadata.declineCode ?? null,
    errorMessage: metadata.errorMessage ?? null,
    extra: metadata.extra ? { ...metadata.extra } : null,
    createdAt: now,
  };

  tx.update(orderRef, orderUpdate);
  tx.set(historyRef, historyEntry);

  return {
    transitioned: true,
    idempotent: false,
    ignoredOutOfOrder: false,
    orderId: orderRef.id,
    previousStatus: currentStatus,
    currentStatus: nextStatus,
    historyEntryId: historyRef.id,
    lastStripeEventCreated: nextStripeEventCreated,
    reason: reasonText,
  };
}
