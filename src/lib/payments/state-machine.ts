import { Timestamp, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import type { OrderStatus, OrderAuditEvent } from './types';

export class TransitionError extends Error {
  public readonly statusCode: number;
  public readonly fromStatus: string;
  public readonly toStatus: string;

  constructor(message: string, fromStatus: string, toStatus: string, statusCode: number = 409) {
    super(message);
    this.name = 'TransitionError';
    this.statusCode = statusCode;
    this.fromStatus = fromStatus;
    this.toStatus = toStatus;
  }
}

/**
 * Normaliza cualquier estado heredado (legacy) o variante ortográfica
 * al conjunto canónico de 6 estados del sistema.
 */
export function normalizeStatus(rawStatus: string | null | undefined): OrderStatus {
  if (!rawStatus) return 'pending';
  const s = String(rawStatus).toLowerCase().trim();

  switch (s) {
    case 'pending':
    case 'pending_payment':
    case 'draft':
    case 'unpaid':
    case 'stock_reserved':
    case 'payment_processing':
      return 'pending';

    case 'paid':
    case 'paid_verified':
      return 'paid';

    case 'processing':
    case 'preparando':
    case 'por_enviar':
    case 'fulfillment_queued':
      return 'processing';

    case 'shipped':
    case 'enviado':
    case 'enviados':
    case 'en_transito':
    case 'in_transit':
    case 'en_camino':
      return 'shipped';

    case 'delivered':
    case 'entregado':
    case 'entregados':
      return 'delivered';

    case 'canceled':
    case 'cancelled':
    case 'cancelado':
    case 'cancelados':
    case 'superseded':
    case 'expired':
    case 'refunded':
      return 'canceled';

    default:
      return 'pending';
  }
}

/**
 * Matriz estricta de transiciones de estado permitidas (Regla 1: Dominio).
 *
 * Principios no negociables:
 * 1. 'canceled' es TERMINAL e INMUTABLE en todas las capas. Una vez cancelado, nunca cambia.
 * 2. Logística: solo avanza hacia delante (processing -> shipped -> delivered).
 * 3. Idempotencia: from === to devuelve true.
 */
export const ALLOWED_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = Object.freeze({
  pending: Object.freeze<OrderStatus[]>(['paid', 'canceled']),
  paid: Object.freeze<OrderStatus[]>(['processing', 'shipped', 'delivered', 'canceled']),
  processing: Object.freeze<OrderStatus[]>(['shipped', 'delivered', 'canceled']),
  shipped: Object.freeze<OrderStatus[]>(['delivered', 'canceled']),
  delivered: Object.freeze<OrderStatus[]>(['canceled']),
  // Canceled es completamente terminal: lista vacía
  canceled: Object.freeze<OrderStatus[]>([]),
});

/**
 * Comprueba si la transición entre dos estados es válida.
 */
export function canTransition(
  from: string | null | undefined,
  to: string | null | undefined,
  options?: { allowSelfHealing?: boolean }
): boolean {
  const normalizedFrom = normalizeStatus(from);
  const normalizedTo = normalizeStatus(to);

  // Mismo estado: operación idempotente válida
  if (normalizedFrom === normalizedTo) {
    return true;
  }

  // Si está cancelado, cualquier intento de mutación estándar está tajantemente denegado
  if (normalizedFrom === 'canceled') {
    return Boolean(options?.allowSelfHealing && normalizedTo === 'paid');
  }

  const allowedNext = ALLOWED_STATUS_TRANSITIONS[normalizedFrom] || [];
  return allowedNext.includes(normalizedTo);
}

/**
 * Valida la transición o lanza excepción `TransitionError` con código HTTP 409.
 */
export function assertTransition(
  from: string | null | undefined,
  to: string | null | undefined,
  contextMessage: string = 'Transición de estado denegada',
  options?: { allowSelfHealing?: boolean }
): void {
  const normalizedFrom = normalizeStatus(from);
  const normalizedTo = normalizeStatus(to);

  if (!canTransition(normalizedFrom, normalizedTo, options)) {
    if (normalizedFrom === 'canceled') {
      throw new TransitionError(
        `[Inmutabilidad] El pedido se encuentra en estado 'canceled' (terminal e inmutable). Intento de cambio a '${normalizedTo}' rechazado.`,
        normalizedFrom,
        normalizedTo,
        409
      );
    }

    throw new TransitionError(
      `[Máquina de Estados] ${contextMessage}: no está permitido pasar de '${normalizedFrom}' a '${normalizedTo}'.`,
      normalizedFrom,
      normalizedTo,
      409
    );
  }
}

/**
 * Ejecuta una transición atómica dentro de una transacción de Firestore (Capa de Inmutabilidad 2 y 5).
 * - Lee el estado actual antes de escribir.
 * - Si está 'canceled' devuelve 409 y registra el intento de mutación en la auditoría.
 * - Registra la traza en subcolección orders/{id}/events (solo de adición).
 */
export async function transitionOrderInTransaction(
  transaction: Transaction,
  orderRef: DocumentReference,
  newStatus: OrderStatus,
  audit: {
    source: 'webhook' | 'cron' | 'admin' | 'checkout';
    eventId?: string | null;
    reason?: string;
    metadata?: Record<string, unknown>;
  },
  additionalFields: Record<string, unknown> = {}
): Promise<{ previousStatus: OrderStatus; newStatus: OrderStatus }> {
  const snap = await transaction.get(orderRef);
  if (!snap.exists) {
    throw new TransitionError('Pedido no encontrado en Firestore', 'unknown', newStatus, 404);
  }

  const data = snap.data() || {};
  const previousStatus = normalizeStatus(data.status);

  // Si ya estaba en el estado deseado y no hay campos adicionales críticos, es no-op idempotente
  if (previousStatus === newStatus && Object.keys(additionalFields).length === 0) {
    return { previousStatus, newStatus };
  }

  // Guardia de Seguridad Financiera: Un pedido con cobro verificado jamás puede cancelarse sin reembolso formal
  if (newStatus === 'canceled' && (data.payment?.status === 'paid' || Boolean(data.paidAt) || previousStatus === 'paid')) {
    const isRefundOrDispute =
      String(audit.reason || '').toLowerCase().includes('refund') ||
      String(audit.reason || '').toLowerCase().includes('reembolso') ||
      String(audit.reason || '').toLowerCase().includes('disputa') ||
      String(audit.reason || '').toLowerCase().includes('chargeback');
    if (!isRefundOrDispute) {
      throw new TransitionError(
        `[Seguridad Financiera] Imposible cancelar pedido '${orderRef.id}' con cobro confirmado en Stripe sin registrar un reembolso formal.`,
        previousStatus,
        newStatus,
        409
      );
    }
  }

  // 1. Verificación de inmutabilidad estricta (con auto-curación bancaria si Stripe cobró)
  const isSelfHealingPaid = previousStatus === 'canceled' && newStatus === 'paid' && (audit.source === 'webhook' || audit.source === 'cron');
  if (!canTransition(previousStatus, newStatus, { allowSelfHealing: isSelfHealingPaid })) {
    // Si intentaron modificar un pedido cancelado, registrar el intento en auditoría
    const eventRef = orderRef.collection('events').doc();
    transaction.set(eventRef, {
      previousStatus,
      attemptedStatus: newStatus,
      status: 'REJECTED_MUTATION_ATTEMPT',
      source: audit.source,
      eventId: audit.eventId || null,
      reason: audit.reason || 'Intento de modificar un pedido bloqueado/cancelado',
      metadata: audit.metadata || null,
      timestamp: Timestamp.now(),
    });

    assertTransition(previousStatus, newStatus, undefined, { allowSelfHealing: isSelfHealingPaid });
  }

  // 2. Persistir nuevo estado atómicamente
  const updatePayload: Record<string, unknown> = {
    status: newStatus,
    updatedAt: Timestamp.now(),
    ...additionalFields,
  };

  transaction.update(orderRef, updatePayload);

  // 3. Registrar evento en subcolección de auditoría orders/{id}/events (solo de adición)
  const auditEventRef = orderRef.collection('events').doc();
  const auditEntry: OrderAuditEvent = {
    previousStatus,
    newStatus,
    source: audit.source,
    eventId: audit.eventId || null,
    reason: audit.reason,
    metadata: audit.metadata,
    timestamp: new Date().toISOString(),
  };

  transaction.set(auditEventRef, {
    ...auditEntry,
    createdAt: Timestamp.now(),
  });

  return { previousStatus, newStatus };
}
