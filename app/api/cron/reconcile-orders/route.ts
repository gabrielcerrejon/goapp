/**
 * @file app/api/cron/reconcile-orders/route.ts
 * Módulo 6: Job de Reconciliación Activa, Autorreparación y Limpieza de Pedidos (ejecución cada 10 min).
 */

import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import {
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Transaction,
} from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { isTransitionAllowed, transitionOrderState } from '@/lib/orders/state-machine';
import { fulfillOrderWithSendcloud } from '@/lib/sendcloud/client';
import type {
  AdminAlertDocument,
  OrderDocument,
  OrderLineItem,
  OrderStatus,
} from '@/types/order';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Ventana de búsqueda para pagos huérfanos: 48 horas en milisegundos */
const ORPHAN_LOOKBACK_WINDOW_MS = 48 * 60 * 60 * 1000;

/** Número máximo de intentos de creación de etiqueta en Sendcloud antes de escalar a `admin_alerts` */
const MAX_SENDCLOUD_FULFILLMENT_ATTEMPTS = 5;

/** Umbral de tiempo para considerar una tarea de `fulfillment_queue` pendiente/atascada: 2 minutos */
const STALE_FULFILLMENT_QUEUE_THRESHOLD_MS = 2 * 60 * 1000;

/** Tamaños de lote para optimizar lecturas de Firestore */
const FIRESTORE_QUERY_BATCH_LIMIT = 50;

/** Concurrencia máxima controlada frente a la API de Stripe */
const STRIPE_CONCURRENCY_LIMIT = 4;

/** Estados de PaymentIntent que admiten cancelación explícita en Stripe */
const CANCELLABLE_PI_STATUSES: ReadonlySet<Stripe.PaymentIntent.Status> = new Set([
  'requires_payment_method',
  'requires_capture',
  'requires_confirmation',
  'requires_action',
]);

interface ProductInventoryDoc {
  stock?: number;
  reservedStock?: number;
  options?: Array<{
    value?: string;
    id?: string;
    stock?: number;
    reservedStock?: number;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

interface LoadedProductInventory {
  item: OrderLineItem;
  productRef: DocumentReference;
  productSnap: DocumentSnapshot;
  variantRef: DocumentReference | null;
  variantSnap: DocumentSnapshot | null;
}

function verifyCronSecret(req: NextRequest): { authorized: boolean; error?: string; status?: number } {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return {
      authorized: false,
      error: "Falta la clave 'CRON_SECRET' en las variables de entorno del servidor.",
      status: 500,
    };
  }

  const authHeader = req.headers.get('authorization');
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : null;
  const headerSecret = req.headers.get('x-cron-secret')?.trim() || null;
  const candidate = bearerToken || headerSecret;

  if (!candidate) {
    return {
      authorized: false,
      error: 'No autorizado: falta token CRON_SECRET.',
      status: 401,
    };
  }

  const expectedBuf = Uint8Array.from(Buffer.from(configuredSecret, 'utf8'));
  const candidateBuf = Uint8Array.from(Buffer.from(candidate, 'utf8'));

  if (expectedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(expectedBuf, candidateBuf)) {
    return {
      authorized: false,
      error: 'No autorizado: CRON_SECRET inválido.',
      status: 401,
    };
  }

  return { authorized: true };
}

async function withStripeRateLimitRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      attempt += 1;
      const isRateLimit =
        err instanceof Stripe.errors.StripeRateLimitError ||
        (err as { statusCode?: number })?.statusCode === 429;

      if (!isRateLimit || attempt > maxRetries) {
        throw err;
      }

      const backoffMs = Math.min(4000, 300 * Math.pow(2, attempt)) + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
}

async function runWithConcurrencyLimit<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let currentIndex = 0;

  async function next(): Promise<void> {
    while (currentIndex < items.length) {
      const idx = currentIndex++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

async function preloadOrderInventoryInTransaction(
  tx: Transaction,
  items: OrderLineItem[]
): Promise<LoadedProductInventory[]> {
  const loaded: LoadedProductInventory[] = [];

  for (const item of items) {
    if (!item.productId) continue;
    const productRef = adminDB.collection('products').doc(String(item.productId)) as DocumentReference;
    const productSnap = await tx.get(productRef);

    let variantRef: DocumentReference | null = null;
    let variantSnap: DocumentSnapshot | null = null;
    if (item.variantId) {
      variantRef = productRef.collection('variants').doc(String(item.variantId));
      variantSnap = await tx.get(variantRef);
    }

    loaded.push({
      item,
      productRef,
      productSnap,
      variantRef,
      variantSnap,
    });
  }

  return loaded;
}

function commitReservedInventoryInTransaction(
  tx: Transaction,
  loadedInventory: LoadedProductInventory[],
  now: Timestamp
): void {
  const stagedProducts = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
      options?: ProductInventoryDoc['options'];
    }
  >();

  const stagedVariants = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
    }
  >();

  for (const entry of loadedInventory) {
    const { item, productRef, productSnap, variantRef, variantSnap } = entry;
    if (!productSnap.exists) continue;

    const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
    const prodData = (productSnap.data() ?? {}) as ProductInventoryDoc;

    if (!stagedProducts.has(productRef.id)) {
      stagedProducts.set(productRef.id, {
        ref: productRef,
        stock: Math.max(0, Math.trunc(Number(prodData.stock) || 0)),
        reservedStock: Math.max(0, Math.trunc(Number(prodData.reservedStock) || 0)),
        options: Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined,
      });
    }

    const prodState = stagedProducts.get(productRef.id)!;
    prodState.stock = Math.max(0, prodState.stock - qty);
    prodState.reservedStock = Math.max(0, prodState.reservedStock - qty);

    const optionKey = item.optionValue ?? item.variantId;
    if (prodState.options && prodState.options.length > 0 && optionKey) {
      const optIdx = prodState.options.findIndex((o) => o.value === optionKey || o.id === optionKey);
      if (optIdx !== -1) {
        if (typeof prodState.options[optIdx].stock === 'number') {
          prodState.options[optIdx].stock = Math.max(
            0,
            Math.trunc(Number(prodState.options[optIdx].stock) || 0) - qty
          );
        }
        if (typeof prodState.options[optIdx].reservedStock === 'number') {
          prodState.options[optIdx].reservedStock = Math.max(
            0,
            Math.trunc(Number(prodState.options[optIdx].reservedStock) || 0) - qty
          );
        }
      }
    }

    if (variantRef && variantSnap && variantSnap.exists) {
      const vKey = `${productRef.id}::${variantRef.id}`;
      const vData = (variantSnap.data() ?? {}) as ProductInventoryDoc;
      if (!stagedVariants.has(vKey)) {
        stagedVariants.set(vKey, {
          ref: variantRef,
          stock: Math.max(0, Math.trunc(Number(vData.stock) || 0)),
          reservedStock: Math.max(0, Math.trunc(Number(vData.reservedStock) || 0)),
        });
      }
      const varState = stagedVariants.get(vKey)!;
      varState.stock = Math.max(0, varState.stock - qty);
      varState.reservedStock = Math.max(0, varState.reservedStock - qty);
    }
  }

  for (const [, prodState] of stagedProducts) {
    const updatePayload: Record<string, unknown> = {
      stock: prodState.stock,
      reservedStock: prodState.reservedStock,
      updatedAt: now,
    };
    if (prodState.options !== undefined) {
      updatePayload.options = prodState.options;
    }
    tx.update(prodState.ref, updatePayload);
  }

  for (const [, varState] of stagedVariants) {
    tx.update(varState.ref, {
      stock: varState.stock,
      reservedStock: varState.reservedStock,
      updatedAt: now,
    });
  }
}

function releaseReservedInventoryInTransaction(
  tx: Transaction,
  loadedInventory: LoadedProductInventory[],
  now: Timestamp
): void {
  const stagedProducts = new Map<
    string,
    {
      ref: DocumentReference;
      reservedStock: number;
      options?: ProductInventoryDoc['options'];
    }
  >();

  const stagedVariants = new Map<
    string,
    {
      ref: DocumentReference;
      reservedStock: number;
    }
  >();

  for (const entry of loadedInventory) {
    const { item, productRef, productSnap, variantRef, variantSnap } = entry;
    if (!productSnap.exists) continue;

    const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
    const prodData = (productSnap.data() ?? {}) as ProductInventoryDoc;

    if (!stagedProducts.has(productRef.id)) {
      stagedProducts.set(productRef.id, {
        ref: productRef,
        reservedStock: Math.max(0, Math.trunc(Number(prodData.reservedStock) || 0)),
        options: Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined,
      });
    }

    const prodState = stagedProducts.get(productRef.id)!;
    // El stock físico real NO cambia al expirar la reserva (nunca fue descontado del almacén); sólo se libera el reservado
    prodState.reservedStock = Math.max(0, prodState.reservedStock - qty);

    const optionKey = item.optionValue ?? item.variantId;
    if (prodState.options && prodState.options.length > 0 && optionKey) {
      const optIdx = prodState.options.findIndex((o) => o.value === optionKey || o.id === optionKey);
      if (optIdx !== -1 && typeof prodState.options[optIdx].reservedStock === 'number') {
        prodState.options[optIdx].reservedStock = Math.max(
          0,
          Math.trunc(Number(prodState.options[optIdx].reservedStock) || 0) - qty
        );
      }
    }

    if (variantRef && variantSnap && variantSnap.exists) {
      const vKey = `${productRef.id}::${variantRef.id}`;
      const vData = (variantSnap.data() ?? {}) as ProductInventoryDoc;
      if (!stagedVariants.has(vKey)) {
        stagedVariants.set(vKey, {
          ref: variantRef,
          reservedStock: Math.max(0, Math.trunc(Number(vData.reservedStock) || 0)),
        });
      }
      const varState = stagedVariants.get(vKey)!;
      varState.reservedStock = Math.max(0, varState.reservedStock - qty);
    }
  }

  for (const [, prodState] of stagedProducts) {
    const updatePayload: Record<string, unknown> = {
      reservedStock: prodState.reservedStock,
      updatedAt: now,
    };
    if (prodState.options !== undefined) {
      updatePayload.options = prodState.options;
    }
    tx.update(prodState.ref, updatePayload);
  }

  for (const [, varState] of stagedVariants) {
    tx.update(varState.ref, {
      reservedStock: varState.reservedStock,
      updatedAt: now,
    });
  }
}

function tryAtomicStockReReservation(
  tx: Transaction,
  loadedInventory: LoadedProductInventory[],
  now: Timestamp
): boolean {
  const stagedProducts = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      options?: ProductInventoryDoc['options'];
    }
  >();

  const stagedVariants = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
    }
  >();

  for (const entry of loadedInventory) {
    const { item, productRef, productSnap, variantRef, variantSnap } = entry;
    if (!productSnap.exists) return false;

    const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
    const prodData = (productSnap.data() ?? {}) as ProductInventoryDoc;

    if (!stagedProducts.has(productRef.id)) {
      stagedProducts.set(productRef.id, {
        ref: productRef,
        stock: Math.max(0, Math.trunc(Number(prodData.stock) || 0)),
        options: Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined,
      });
    }

    const prodState = stagedProducts.get(productRef.id)!;
    if (prodState.stock < qty) return false;

    const optionKey = item.optionValue ?? item.variantId;
    if (prodState.options && prodState.options.length > 0 && optionKey) {
      const optIdx = prodState.options.findIndex((o) => o.value === optionKey || o.id === optionKey);
      if (optIdx !== -1 && typeof prodState.options[optIdx].stock === 'number') {
        const optStock = Math.max(0, Math.trunc(Number(prodState.options[optIdx].stock) || 0));
        if (optStock < qty) return false;
        prodState.options[optIdx].stock = optStock - qty;
      }
    }

    if (variantRef && variantSnap && variantSnap.exists) {
      const vKey = `${productRef.id}::${variantRef.id}`;
      const vData = (variantSnap.data() ?? {}) as ProductInventoryDoc;
      if (!stagedVariants.has(vKey)) {
        stagedVariants.set(vKey, {
          ref: variantRef,
          stock: Math.max(0, Math.trunc(Number(vData.stock) || 0)),
        });
      }
      const varState = stagedVariants.get(vKey)!;
      if (varState.stock < qty) return false;
      varState.stock -= qty;
    }

    prodState.stock -= qty;
  }

  for (const [, prodState] of stagedProducts) {
    const updatePayload: Record<string, unknown> = {
      stock: prodState.stock,
      updatedAt: now,
    };
    if (prodState.options !== undefined) {
      updatePayload.options = prodState.options;
    }
    tx.update(prodState.ref, updatePayload);
  }

  for (const [, varState] of stagedVariants) {
    tx.update(varState.ref, {
      stock: varState.stock,
      updatedAt: now,
    });
  }

  return true;
}

async function reconcileSucceededOrphanOrder(
  orderRef: DocumentReference,
  paymentIntent: Stripe.PaymentIntent,
  stripe: Stripe
): Promise<{
  orderId: string;
  action: 'VERIFIED_AND_DISPATCHED' | 'COMPENSATING_REFUNDED' | 'ALREADY_HANDLED';
}> {
  const txDecision = await adminDB.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) {
      return { action: 'ALREADY_HANDLED' as const };
    }

    const order = snap.data() as OrderDocument;
    const currentStatus: OrderStatus = order.status;
    const now = Timestamp.now();

    if (
      currentStatus === 'PAID_VERIFIED' ||
      currentStatus === 'FULFILLMENT_QUEUED' ||
      currentStatus === 'SHIPPED' ||
      currentStatus === 'REFUNDED' ||
      currentStatus === 'DISPUTED_FREEZE'
    ) {
      return { action: 'ALREADY_HANDLED' as const };
    }

    const loadedInventory = await preloadOrderInventoryInTransaction(tx, order.items || []);

    if (currentStatus === 'EXPIRED' || currentStatus === 'COMPENSATING_REFUND_REQUIRED') {
      if (currentStatus === 'COMPENSATING_REFUND_REQUIRED') {
        return { action: 'NEEDS_COMPENSATING_REFUND' as const };
      }

      const reReserved = tryAtomicStockReReservation(tx, loadedInventory, now);
      if (reReserved) {
        await transitionOrderState(tx, orderRef, 'PAID_VERIFIED', {
          actor: 'system',
          stripePaymentIntentId: paymentIntent.id,
          stripeEventCreated: paymentIntent.created,
          reason:
            'Cron Reconciliación (Escenario B2/E2/E5): Pago huérfano detectado como succeeded en Stripe sobre pedido EXPIRED; stock re-reservado con éxito.',
        });
        return { action: 'TRIGGER_SENDCLOUD' as const };
      }

      await transitionOrderState(tx, orderRef, 'COMPENSATING_REFUND_REQUIRED', {
        actor: 'system',
        stripePaymentIntentId: paymentIntent.id,
        stripeEventCreated: paymentIntent.created,
        reason:
          'Cron Reconciliación: Pago huérfano detectado en Stripe sobre pedido EXPIRED sin stock disponible. Reembolso compensatorio requerido.',
      });

      return { action: 'NEEDS_COMPENSATING_REFUND' as const };
    }

    if (isTransitionAllowed(currentStatus, 'PAID_VERIFIED')) {
      commitReservedInventoryInTransaction(tx, loadedInventory, now);

      await transitionOrderState(tx, orderRef, 'PAID_VERIFIED', {
        actor: 'system',
        stripePaymentIntentId: paymentIntent.id,
        stripeEventCreated: paymentIntent.created,
        reason:
          'Cron Reconciliación (Escenarios B2 y E2): PaymentIntent confirmado como succeeded directamente en la API de Stripe.',
      });

      return { action: 'TRIGGER_SENDCLOUD' as const };
    }

    return { action: 'ALREADY_HANDLED' as const };
  });

  if (txDecision.action === 'TRIGGER_SENDCLOUD') {
    await fulfillOrderWithSendcloud(orderRef.id);
    return {
      orderId: orderRef.id,
      action: 'VERIFIED_AND_DISPATCHED',
    };
  }

  if (txDecision.action === 'NEEDS_COMPENSATING_REFUND') {
    const refund = await withStripeRateLimitRetry(() =>
      stripe.refunds.create(
        {
          payment_intent: paymentIntent.id,
          reason: 'duplicate',
        },
        {
          idempotencyKey: `auto_refund_${paymentIntent.id}`,
        }
      )
    );

    await adminDB.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) return;
      const current = snap.data() as OrderDocument;
      if (isTransitionAllowed(current.status, 'REFUNDED')) {
        await transitionOrderState(tx, orderRef, 'REFUNDED', {
          actor: 'system',
          stripePaymentIntentId: paymentIntent.id,
          stripeRefundId: refund.id,
          reason: `Cron Reconciliación: Reembolso automático compensatorio ejecutado (${refund.id}) por pago huérfano sin stock.`,
        });
      }
    });

    return {
      orderId: orderRef.id,
      action: 'COMPENSATING_REFUNDED',
    };
  }

  return {
    orderId: orderRef.id,
    action: 'ALREADY_HANDLED',
  };
}

/**
 * Recopila y deduplica todos los pedidos en `PAID_VERIFIED` que requieren despacho hacia Sendcloud:
 * 1) Pedidos en `PAID_VERIFIED` con `needsFulfillmentRetry === true`.
 * 2) Pedidos en `PAID_VERIFIED` con `sendcloudParcelId == null` (y sin `disputeFreeze` ni `fraudHold`).
 * 3) Tareas en `fulfillment_queue` en estado `QUEUED` o `RETRY_PENDING` con más de 2 minutos de antigüedad.
 */
async function collectPendingSendcloudFulfillmentCandidates(
  nowMillis: number
): Promise<Array<{ ref: DocumentReference; data: OrderDocument }>> {
  const candidatesById = new Map<string, { ref: DocumentReference; data: OrderDocument }>();
  const staleCutoffMillis = nowMillis - STALE_FULFILLMENT_QUEUE_THRESHOLD_MS;

  // 1. Consulta indexada explícita (`status` + `needsFulfillmentRetry` + `updatedAt`)
  try {
    const retryIndexedSnap = await adminDB
      .collection('orders')
      .where('status', '==', 'PAID_VERIFIED')
      .where('needsFulfillmentRetry', '==', true)
      .orderBy('updatedAt', 'asc')
      .limit(FIRESTORE_QUERY_BATCH_LIMIT)
      .get();

    for (const docSnap of retryIndexedSnap.docs) {
      const data = docSnap.data() as OrderDocument;
      if (data.disputeFreeze === true || data.fraudHold === true) {
        continue;
      }
      candidatesById.set(docSnap.id, {
        ref: docSnap.ref as DocumentReference,
        data,
      });
    }
  } catch {
    // Fallback cubierto por el barrido de PAID_VERIFIED siguiente
  }

  // 2. Consultar pedidos en estado `PAID_VERIFIED` con `sendcloudParcelId == null` o `needsFulfillmentRetry === true`
  const paidVerifiedSnap = await adminDB
    .collection('orders')
    .where('status', '==', 'PAID_VERIFIED')
    .limit(FIRESTORE_QUERY_BATCH_LIMIT * 2)
    .get();

  for (const docSnap of paidVerifiedSnap.docs) {
    if (candidatesById.has(docSnap.id)) continue;

    const data = docSnap.data() as OrderDocument;
    if (data.disputeFreeze === true || data.fraudHold === true) {
      continue;
    }

    const missingParcel =
      data.sendcloudParcelId === null ||
      data.sendcloudParcelId === undefined ||
      data.sendcloudParcelId === '';

    if (data.needsFulfillmentRetry === true || missingParcel) {
      candidatesById.set(docSnap.id, {
        ref: docSnap.ref as DocumentReference,
        data,
      });
    }
  }

  // 3. Consultar tareas en `fulfillment_queue` que sigan en `QUEUED` o `RETRY_PENDING` tras más de 2 minutos
  const queueSnap = await adminDB
    .collection('fulfillment_queue')
    .where('status', 'in', ['QUEUED', 'RETRY_PENDING'])
    .limit(FIRESTORE_QUERY_BATCH_LIMIT)
    .get();

  for (const queueDoc of queueSnap.docs) {
    if (candidatesById.has(queueDoc.id)) continue;

    const qData = queueDoc.data() as {
      orderId?: string;
      queuedAt?: unknown;
      updatedAt?: unknown;
    };

    const timestampMs = toMillis(qData.updatedAt ?? qData.queuedAt);
    if (timestampMs !== null && timestampMs > staleCutoffMillis) {
      continue;
    }

    const targetOrderId = (typeof qData.orderId === 'string' && qData.orderId.trim()) || queueDoc.id;
    if (candidatesById.has(targetOrderId)) continue;

    const orderRef = adminDB.collection('orders').doc(targetOrderId) as DocumentReference;
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) continue;

    const orderData = orderSnap.data() as OrderDocument;
    if (
      orderData.status === 'PAID_VERIFIED' &&
      orderData.disputeFreeze !== true &&
      orderData.fraudHold !== true &&
      (orderData.sendcloudParcelId === null ||
        orderData.sendcloudParcelId === undefined ||
        orderData.sendcloudParcelId === '')
    ) {
      candidatesById.set(targetOrderId, {
        ref: orderRef,
        data: orderData,
      });
    }
  }

  return Array.from(candidatesById.values()).slice(0, FIRESTORE_QUERY_BATCH_LIMIT);
}

async function executeReconciliationJob(req: NextRequest): Promise<NextResponse> {
  const authCheck = verifyCronSecret(req);
  if (!authCheck.authorized) {
    return NextResponse.json(
      { error: authCheck.error },
      { status: authCheck.status || 401 }
    );
  }

  const startedAtMs = Date.now();
  const stripe = getStripe();

  const summary = {
    startedAt: new Date(startedAtMs).toISOString(),
    orphanPayments: {
      scanned: 0,
      recoveredPaidVerified: 0,
      compensatingRefunds: 0,
      syncedProcessing: 0,
      errors: [] as Array<{ orderId: string; error: string }>,
    },
    expiredReservations: {
      scanned: 0,
      expiredAndStockReleased: 0,
      stripePaymentIntentsCancelled: 0,
      rescuedBecauseSucceededInStripe: 0,
      errors: [] as Array<{ orderId: string; error: string }>,
    },
    sendcloudRetries: {
      scanned: 0,
      succeededShipped: 0,
      stillPendingRetry: 0,
      escalatedToAdminAlerts: 0,
      errors: [] as Array<{ orderId: string; error: string }>,
    },
    durationMs: 0,
  };

  try {
    // =========================================================================
    // TAREA 1: CAZA DE PAGOS HUÉRFANOS (ESCENARIOS B2 y E2 — Últimas 48 horas)
    // Índice compuesto: `orders` -> (`status` ASC, `createdAt` ASC)
    // =========================================================================
    const lookbackCutoffMillis = startedAtMs - ORPHAN_LOOKBACK_WINDOW_MS;
    const lookbackTimestamp = Timestamp.fromMillis(lookbackCutoffMillis);
    const candidateStatuses: OrderStatus[] = [
      'STOCK_RESERVED',
      'PAYMENT_PROCESSING',
      'PAYMENT_FAILED',
    ];

    let orphanDocs: FirebaseFirestore.QueryDocumentSnapshot[];
    try {
      const indexedOrphanSnap = await adminDB
        .collection('orders')
        .where('status', 'in', candidateStatuses)
        .where('createdAt', '>=', lookbackTimestamp)
        .orderBy('createdAt', 'asc')
        .limit(FIRESTORE_QUERY_BATCH_LIMIT * 2)
        .get();
      orphanDocs = indexedOrphanSnap.docs;
    } catch {
      const fallbackOrphanSnap = await adminDB
        .collection('orders')
        .where('status', 'in', candidateStatuses)
        .limit(FIRESTORE_QUERY_BATCH_LIMIT * 2)
        .get();
      orphanDocs = fallbackOrphanSnap.docs;
    }

    const orphanCandidates = orphanDocs
      .map((doc) => ({
        ref: doc.ref as DocumentReference,
        data: doc.data() as OrderDocument,
      }))
      .filter(({ data }) => {
        if (!data.stripePaymentIntentId || typeof data.stripePaymentIntentId !== 'string') {
          return false;
        }
        const createdMs = toMillis(data.createdAt);
        return createdMs === null || createdMs >= lookbackCutoffMillis;
      })
      .slice(0, FIRESTORE_QUERY_BATCH_LIMIT);

    summary.orphanPayments.scanned = orphanCandidates.length;

    await runWithConcurrencyLimit(
      orphanCandidates,
      STRIPE_CONCURRENCY_LIMIT,
      async ({ ref, data }) => {
        try {
          const piId = data.stripePaymentIntentId!;
          const pi = await withStripeRateLimitRetry(() => stripe.paymentIntents.retrieve(piId));

          if (pi.status === 'succeeded') {
            const res = await reconcileSucceededOrphanOrder(ref, pi, stripe);
            if (res.action === 'VERIFIED_AND_DISPATCHED') {
              summary.orphanPayments.recoveredPaidVerified += 1;
            } else if (res.action === 'COMPENSATING_REFUNDED') {
              summary.orphanPayments.compensatingRefunds += 1;
            }
          } else if (pi.status === 'processing' && data.status !== 'PAYMENT_PROCESSING') {
            await adminDB.runTransaction(async (tx) => {
              const snap = await tx.get(ref);
              if (!snap.exists) return;
              const current = snap.data() as OrderDocument;
              if (isTransitionAllowed(current.status, 'PAYMENT_PROCESSING')) {
                await transitionOrderState(tx, ref, 'PAYMENT_PROCESSING', {
                  actor: 'system',
                  stripePaymentIntentId: pi.id,
                  reason: 'Cron Reconciliación: PaymentIntent detectado en estado processing en Stripe.',
                });
              }
            });
            summary.orphanPayments.syncedProcessing += 1;
          }
        } catch (err) {
          summary.orphanPayments.errors.push({
            orderId: ref.id,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    );

    // =========================================================================
    // TAREA 2: LIBERACIÓN DE RESERVAS DE STOCK EXPIRADAS (CIERRE DEL ESCENARIO E5)
    // Índice compuesto: `orders` -> (`status` ASC, `reservationExpiresAt` ASC)
    // =========================================================================
    const nowMillis = Date.now();
    const nowTimestamp = Timestamp.fromMillis(nowMillis);

    let reservedDocs: FirebaseFirestore.QueryDocumentSnapshot[];
    try {
      const indexedReservedSnap = await adminDB
        .collection('orders')
        .where('status', '==', 'STOCK_RESERVED')
        .where('reservationExpiresAt', '<=', nowTimestamp)
        .orderBy('reservationExpiresAt', 'asc')
        .limit(FIRESTORE_QUERY_BATCH_LIMIT * 2)
        .get();
      reservedDocs = indexedReservedSnap.docs;
    } catch {
      const fallbackReservedSnap = await adminDB
        .collection('orders')
        .where('status', '==', 'STOCK_RESERVED')
        .limit(FIRESTORE_QUERY_BATCH_LIMIT * 2)
        .get();
      reservedDocs = fallbackReservedSnap.docs;
    }

    const expiredCandidates = reservedDocs
      .map((doc) => ({
        ref: doc.ref as DocumentReference,
        data: doc.data() as OrderDocument,
      }))
      .filter(({ data }) => {
        const expMs = toMillis(data.reservationExpiresAt ?? data.expiresAt);
        return expMs !== null && expMs <= nowMillis;
      })
      .slice(0, FIRESTORE_QUERY_BATCH_LIMIT);

    summary.expiredReservations.scanned = expiredCandidates.length;

    await runWithConcurrencyLimit(
      expiredCandidates,
      STRIPE_CONCURRENCY_LIMIT,
      async ({ ref, data }) => {
        try {
          const piId =
            typeof data.stripePaymentIntentId === 'string' && data.stripePaymentIntentId.trim()
              ? data.stripePaymentIntentId.trim()
              : null;

          if (piId) {
            const pi = await withStripeRateLimitRetry(() => stripe.paymentIntents.retrieve(piId));

            if (pi.status === 'succeeded') {
              await reconcileSucceededOrphanOrder(ref, pi, stripe);
              summary.expiredReservations.rescuedBecauseSucceededInStripe += 1;
              return;
            }

            if (pi.status === 'processing') {
              await adminDB.runTransaction(async (tx) => {
                const snap = await tx.get(ref);
                if (!snap.exists) return;
                const current = snap.data() as OrderDocument;
                if (isTransitionAllowed(current.status, 'PAYMENT_PROCESSING')) {
                  await transitionOrderState(tx, ref, 'PAYMENT_PROCESSING', {
                    actor: 'expiration_worker',
                    stripePaymentIntentId: pi.id,
                    reason:
                      'Reserva vencida pero PaymentIntent en estado processing en Stripe; se preserva la orden.',
                  });
                }
              });
              return;
            }

            if (CANCELLABLE_PI_STATUSES.has(pi.status)) {
              await withStripeRateLimitRetry(() =>
                stripe.paymentIntents.cancel(pi.id, {
                  cancellation_reason: 'abandoned',
                })
              );
              summary.expiredReservations.stripePaymentIntentsCancelled += 1;
            }
          }

          const expiredInTx = await adminDB.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists) return false;

            const current = snap.data() as OrderDocument;
            if (current.status !== 'STOCK_RESERVED') {
              return false;
            }

            const expMs = toMillis(current.reservationExpiresAt ?? current.expiresAt);
            if (expMs !== null && expMs > Date.now()) {
              return false;
            }

            const now = Timestamp.now();
            const loadedInventory = await preloadOrderInventoryInTransaction(tx, current.items || []);

            if (current.stockReserved || current.stockDeducted) {
              releaseReservedInventoryInTransaction(tx, loadedInventory, now);
            }

            await transitionOrderState(tx, ref, 'EXPIRED', {
              actor: 'expiration_worker',
              stripePaymentIntentId: piId ?? undefined,
              reason: `Reserva de stock caducada (${new Date(expMs || Date.now()).toISOString()}). Stock restituido al inventario${
                piId ? ` y PaymentIntent '${piId}' cancelado en Stripe` : ''
              }.`,
            });

            return true;
          });

          if (expiredInTx) {
            summary.expiredReservations.expiredAndStockReleased += 1;
          }
        } catch (err) {
          summary.expiredReservations.errors.push({
            orderId: ref.id,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    );

    // =========================================================================
    // TAREA 3: REINTENTO DE ENVÍOS PENDIENTES O ATASCADOS EN SENDCLOUD
    // (Incluye `needsFulfillmentRetry === true`, `PAID_VERIFIED` con `sendcloudParcelId == null`
    //  y tareas en `fulfillment_queue` pendientes por más de 2 minutos)
    // =========================================================================
    const fulfillmentCandidates = await collectPendingSendcloudFulfillmentCandidates(Date.now());
    summary.sendcloudRetries.scanned = fulfillmentCandidates.length;

    for (const { ref: orderRef, data: order } of fulfillmentCandidates) {
      const currentAttempts = order.fulfillmentError?.attemptCount ?? 0;

      try {
        if (currentAttempts >= MAX_SENDCLOUD_FULFILLMENT_ATTEMPTS) {
          await escalateStuckFulfillmentToAdminAlerts(orderRef, order, currentAttempts);
          summary.sendcloudRetries.escalatedToAdminAlerts += 1;
          continue;
        }

        const sagaResult = await fulfillOrderWithSendcloud(orderRef.id);

        if (sagaResult.success && sagaResult.status === 'SHIPPED') {
          summary.sendcloudRetries.succeededShipped += 1;
        } else {
          const updatedAttemptCount = currentAttempts + 1;
          if (updatedAttemptCount >= MAX_SENDCLOUD_FULFILLMENT_ATTEMPTS) {
            await escalateStuckFulfillmentToAdminAlerts(
              orderRef,
              order,
              updatedAttemptCount,
              sagaResult.errorMessage
            );
            summary.sendcloudRetries.escalatedToAdminAlerts += 1;
          } else {
            summary.sendcloudRetries.stillPendingRetry += 1;
          }
        }
      } catch (err) {
        summary.sendcloudRetries.errors.push({
          orderId: orderRef.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    summary.durationMs = Date.now() - startedAtMs;

    return NextResponse.json(
      {
        ok: true,
        ...summary,
      },
      { status: 200 }
    );
  } catch (error) {
    summary.durationMs = Date.now() - startedAtMs;
    const message = error instanceof Error ? error.message : 'Error ejecutando cron de reconciliación';
    console.error('[Cron ReconcileOrders] Error crítico:', error);

    return NextResponse.json(
      {
        ok: false,
        error: message,
        ...summary,
      },
      { status: 500 }
    );
  }
}

async function escalateStuckFulfillmentToAdminAlerts(
  orderRef: DocumentReference,
  order: OrderDocument,
  attemptCount: number,
  latestErrorMessage?: string | null
): Promise<void> {
  const now = Timestamp.now();
  const alertId = `alert_sendcloud_max_retries_${orderRef.id}`;
  const alertRef = adminDB.collection('admin_alerts').doc(alertId) as DocumentReference;

  const lastErrorDesc =
    latestErrorMessage ||
    order.fulfillmentError?.message ||
    'Error persistente en la API de Sendcloud';

  await adminDB.runTransaction(async (tx) => {
    tx.update(orderRef, {
      needsFulfillmentRetry: false,
      fulfillmentLock: null,
      updatedAt: now,
    });

    const alertDoc: AdminAlertDocument = {
      id: alertId,
      orderId: orderRef.id,
      type: 'FULFILLMENT_MAX_RETRIES_EXCEEDED',
      severity: 'HIGH',
      status: 'OPEN',
      title: `Envío atascado en Sendcloud tras ${attemptCount} intentos — Pedido '${orderRef.id}'`,
      description:
        `El pedido '${orderRef.id}' se encuentra pagado y verificado (PAID_VERIFIED), pero la creación ` +
        `de la etiqueta en Sendcloud ha fallado ${attemptCount} veces consecutivas (máximo permitido: ${MAX_SENDCLOUD_FULFILLMENT_ATTEMPTS}). ` +
        `Último error: ${lastErrorDesc}. Se requiere revisión manual de la dirección y despacho desde el panel.`,
      requiredAction: 'MANUAL_SENDCLOUD_DISPATCH',
      stripeEventId: order.lastStripeEventId ?? null,
      stripePaymentIntentId: order.stripePaymentIntentId ?? null,
      stripeRefundId: null,
      stripeDisputeId: null,
      refundFailureReason: null,
      sendcloudParcelId: order.sendcloudParcelId ?? null,
      parcelCancellationAttempted: false,
      parcelCancellationSucceeded: false,
      createdAt: now,
      updatedAt: now,
    };

    tx.set(alertRef, alertDoc, { merge: true });

    const queueRef = adminDB.collection('fulfillment_queue').doc(orderRef.id) as DocumentReference;
    tx.set(
      queueRef,
      {
        orderId: orderRef.id,
        status: 'ESCALATED_TO_ADMIN_ALERTS',
        attempts: attemptCount,
        lastError: lastErrorDesc,
        updatedAt: now,
      },
      { merge: true }
    );
  });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return executeReconciliationJob(req);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return executeReconciliationJob(req);
}
