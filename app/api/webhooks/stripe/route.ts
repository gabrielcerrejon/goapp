/**
 * @file app/api/webhooks/stripe/route.ts
 * Módulo 3: Receptor de Webhooks de Stripe Blindado con Máquina de Estados Determinista y Disparo a Sendcloud.
 *
 * GARANTÍAS DE ARQUITECTURA DISTRIBUIDA:
 * 1. Verificación Criptográfica: Payload en crudo (`await req.text()`) verificado con `stripe.webhooks.constructEvent`.
 * 2. Deduplicación Atómica: Colección `processed_stripe_events/{event.id}` verificada dentro de `adminDB.runTransaction`.
 *    Si `status === 'COMPLETED'`, responde inmediatamente `200 OK`.
 * 3. Caso Extremo E5 (Pago tardío sobre pedido `EXPIRED`):
 *    - Intenta re-reservar y descontar el stock atómicamente en la misma transacción.
 *    - Si hay stock: descuenta stock, pasa a `PAID_VERIFIED` y dispara Sendcloud.
 *    - Si NO hay stock: pasa a `COMPENSATING_REFUND_REQUIRED`, ejecuta reembolso inmediato e idempotente en Stripe
 *      (`idempotencyKey: 'auto_refund_' + pi.id`) y transiciona el pedido a `REFUNDED`.
 * 4. Conexión Directa Módulo 3 -> Módulo 4 (`fulfillOrderWithSendcloud`):
 *    - Inmediatamente después de que la transacción de Firestore pasa el pedido a `PAID_VERIFIED`,
 *      invoca `fulfillOrderWithSendcloud(orderId)` con un timeout máximo de 3.5 segundos (`3500ms`).
 *    - Si Sendcloud responde a tiempo, el pedido queda en `SHIPPED` en el mismo ciclo; si da timeout o falla,
 *      queda capturado sin romper jamás el `200 OK` hacia Stripe y el Módulo 6 lo reconcilia.
 */

import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import Stripe from 'stripe';
import {
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Transaction,
} from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe, getStripeWebhookSecret } from '@/lib/stripe/server';
import { invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';
import {
  isTransitionAllowed,
  transitionOrderState,
} from '@/lib/orders/state-machine';
import { fulfillOrderWithSendcloud } from '@/lib/sendcloud/client';
import {
  executeEmergencySendcloudBrakeAfterFreeze,
  freezeOrderOnDisputeOrFraudInTransaction,
  processStripeRefundWebhookInTransaction,
} from '@/lib/payments/refunds-and-disputes';
import type {
  OrderDocument,
  OrderLineItem,
  OrderStatus,
} from '@/types/order';
import { CURRENCY } from '@/src/lib/payments/config';
import { validatePaymentGates } from '@/src/lib/payments/confirmation';
import { createPaymentIncident } from '@/src/lib/payments/incidents';
import type { OrderPayment } from '@/src/lib/payments/types';
import { invalidateStripeMetricsCache } from '@/lib/stripe/metrics';
import {
  extractCustomOrderIdFromEvent,
  processCustomOrderPaymentWebhook,
} from '@/lib/stripe/customOrderFulfillment';
import {
  extractReturnIdFromEvent,
  processReturnPaymentWebhook,
  processReturnRefundWebhook,
} from '@/lib/stripe/returnFulfillment';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/** Timeout máximo controlado para el disparo inicial de Sendcloud dentro del webhook: 2.5 segundos */
const WEBHOOK_SENDCLOUD_DISPATCH_TIMEOUT_MS = 2_500;

interface ProcessedStripeEventDoc {
  eventId: string;
  eventType: string;
  eventCreated: number;
  orderId: string | null;
  paymentIntentId: string | null;
  status: 'PROCESSING' | 'REFUND_IN_PROGRESS' | 'COMPLETED';
  outcome?: string;
  processedAt: Timestamp;
  updatedAt: Timestamp;
}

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

interface WebhookTransactionOutcome {
  duplicate: boolean;
  requiresCompensatingRefund: boolean;
  ignoredOutOfOrder?: boolean;
  shouldTriggerSendcloud?: boolean;
  requiresEmergencyFreezeAction?: boolean;
  shouldCancelSendcloudParcel?: boolean;
  sendcloudParcelId?: number | string | null;
  disputeId?: string | null;
  orderId: string | null;
  paymentIntentId: string | null;
  outcome: string;
  gateError?: any;
}

async function preloadOrderInventoryInTransaction(
  tx: Transaction,
  items: OrderLineItem[]
): Promise<LoadedProductInventory[]> {
  const loaded: LoadedProductInventory[] = [];

  for (const item of items) {
    const prodId = item.productId;
    if (!prodId) continue;

    const productRef = adminDB.collection('products').doc(String(prodId)) as DocumentReference;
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

interface StagedReReservationResult {
  canReserve: boolean;
  stagedProductStates: Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
      options?: ProductInventoryDoc['options'];
    }
  >;
  stagedVariantStates: Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
    }
  >;
}

function validateAndStageStockReReservation(
  loadedInventory: LoadedProductInventory[]
): StagedReReservationResult {
  const stagedProductStates = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
      options?: ProductInventoryDoc['options'];
    }
  >();

  const stagedVariantStates = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
    }
  >();

  for (const entry of loadedInventory) {
    const { item, productRef, productSnap, variantRef, variantSnap } = entry;
    if (!productSnap.exists) {
      return { canReserve: false, stagedProductStates, stagedVariantStates };
    }

    const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
    const prodData = (productSnap.data() ?? {}) as ProductInventoryDoc;

    if (!stagedProductStates.has(productRef.id)) {
      stagedProductStates.set(productRef.id, {
        ref: productRef,
        stock: Math.max(0, Math.trunc(Number(prodData.stock) || 0)),
        reservedStock: Math.max(0, Math.trunc(Number(prodData.reservedStock) || 0)),
        options: Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined,
      });
    }

    const prodState = stagedProductStates.get(productRef.id)!;
    if (prodState.stock < qty) {
      return { canReserve: false, stagedProductStates, stagedVariantStates };
    }

    const optionKey = item.optionValue ?? item.variantId;
    if (prodState.options && prodState.options.length > 0 && optionKey) {
      const optIdx = prodState.options.findIndex(
        (o) => o.value === optionKey || o.id === optionKey
      );
      if (optIdx !== -1 && typeof prodState.options[optIdx].stock === 'number') {
        const optStock = Math.max(0, Math.trunc(Number(prodState.options[optIdx].stock) || 0));
        if (optStock < qty) {
          return { canReserve: false, stagedProductStates, stagedVariantStates };
        }
        prodState.options[optIdx].stock = optStock - qty;
      }
    }

    if (variantRef && variantSnap && variantSnap.exists) {
      const vKey = `${productRef.id}::${variantRef.id}`;
      const vData = (variantSnap.data() ?? {}) as ProductInventoryDoc;
      if (!stagedVariantStates.has(vKey)) {
        stagedVariantStates.set(vKey, {
          ref: variantRef,
          stock: Math.max(0, Math.trunc(Number(vData.stock) || 0)),
          reservedStock: Math.max(0, Math.trunc(Number(vData.reservedStock) || 0)),
        });
      }

      const varState = stagedVariantStates.get(vKey)!;
      if (varState.stock < qty) {
        return { canReserve: false, stagedProductStates, stagedVariantStates };
      }
      varState.stock -= qty;
    }

    prodState.stock -= qty;
  }

  return { canReserve: true, stagedProductStates, stagedVariantStates };
}

function applyStagedStockReReservation(
  tx: Transaction,
  stagedProductStates: StagedReReservationResult['stagedProductStates'],
  stagedVariantStates: StagedReReservationResult['stagedVariantStates'],
  now: Timestamp
): void {
  for (const [, prodState] of stagedProductStates) {
    const updatePayload: Record<string, unknown> = {
      stock: prodState.stock,
      updatedAt: now,
    };
    if (prodState.options !== undefined) {
      updatePayload.options = prodState.options;
    }
    tx.update(prodState.ref, updatePayload);
  }

  for (const [, varState] of stagedVariantStates) {
    tx.update(varState.ref, {
      stock: varState.stock,
      updatedAt: now,
    });
  }
}

function commitReservedInventoryInTransaction(
  tx: Transaction,
  loadedInventory: LoadedProductInventory[],
  now: Timestamp
): void {
  const stagedProductStates = new Map<
    string,
    {
      ref: DocumentReference;
      reservedStock: number;
      options?: ProductInventoryDoc['options'];
    }
  >();

  const stagedVariantStates = new Map<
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

    if (!stagedProductStates.has(productRef.id)) {
      stagedProductStates.set(productRef.id, {
        ref: productRef,
        reservedStock: Math.max(0, Math.trunc(Number(prodData.reservedStock) || 0)),
        options: Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined,
      });
    }

    const prodState = stagedProductStates.get(productRef.id)!;
    prodState.reservedStock = Math.max(0, prodState.reservedStock - qty);

    const optionKey = item.optionValue ?? item.variantId;
    if (prodState.options && prodState.options.length > 0 && optionKey) {
      const optIdx = prodState.options.findIndex(
        (o) => o.value === optionKey || o.id === optionKey
      );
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
      if (!stagedVariantStates.has(vKey)) {
        stagedVariantStates.set(vKey, {
          ref: variantRef,
          reservedStock: Math.max(0, Math.trunc(Number(vData.reservedStock) || 0)),
        });
      }
      const varState = stagedVariantStates.get(vKey)!;
      varState.reservedStock = Math.max(0, varState.reservedStock - qty);
    }
  }

  for (const [, prodState] of stagedProductStates) {
    const updatePayload: Record<string, unknown> = {
      reservedStock: prodState.reservedStock,
      updatedAt: now,
    };
    if (prodState.options !== undefined) {
      updatePayload.options = prodState.options;
    }
    tx.update(prodState.ref, updatePayload);
  }

  for (const [, varState] of stagedVariantStates) {
    tx.update(varState.ref, {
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
  const stagedProductStates = new Map<
    string,
    {
      ref: DocumentReference;
      stock: number;
      reservedStock: number;
      options?: ProductInventoryDoc['options'];
    }
  >();

  const stagedVariantStates = new Map<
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

    if (!stagedProductStates.has(productRef.id)) {
      stagedProductStates.set(productRef.id, {
        ref: productRef,
        stock: Math.max(0, Math.trunc(Number(prodData.stock) || 0)),
        reservedStock: Math.max(0, Math.trunc(Number(prodData.reservedStock) || 0)),
        options: Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined,
      });
    }

    const prodState = stagedProductStates.get(productRef.id)!;
    prodState.stock += qty;
    prodState.reservedStock = Math.max(0, prodState.reservedStock - qty);

    const optionKey = item.optionValue ?? item.variantId;
    if (prodState.options && prodState.options.length > 0 && optionKey) {
      const optIdx = prodState.options.findIndex(
        (o) => o.value === optionKey || o.id === optionKey
      );
      if (optIdx !== -1 && typeof prodState.options[optIdx].stock === 'number') {
        prodState.options[optIdx].stock =
          Math.max(0, Math.trunc(Number(prodState.options[optIdx].stock) || 0)) + qty;
        prodState.options[optIdx].reservedStock = Math.max(
          0,
          Math.trunc(Number(prodState.options[optIdx].reservedStock) || 0) - qty
        );
      }
    }

    if (variantRef && variantSnap && variantSnap.exists) {
      const vKey = `${productRef.id}::${variantRef.id}`;
      const vData = (variantSnap.data() ?? {}) as ProductInventoryDoc;
      if (!stagedVariantStates.has(vKey)) {
        stagedVariantStates.set(vKey, {
          ref: variantRef,
          stock: Math.max(0, Math.trunc(Number(vData.stock) || 0)),
          reservedStock: Math.max(0, Math.trunc(Number(vData.reservedStock) || 0)),
        });
      }
      const varState = stagedVariantStates.get(vKey)!;
      varState.stock += qty;
      varState.reservedStock = Math.max(0, varState.reservedStock - qty);
    }
  }

  for (const [, prodState] of stagedProductStates) {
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

  for (const [, varState] of stagedVariantStates) {
    tx.update(varState.ref, {
      stock: varState.stock,
      reservedStock: varState.reservedStock,
      updatedAt: now,
    });
  }
}

async function resolveOrderReference(params: {
  orderId?: string | null;
  paymentIntentId?: string | null;
  checkoutSessionId?: string | null;
}): Promise<DocumentReference | null> {
  if (params.orderId && params.orderId.trim()) {
    const directRef = adminDB.collection('orders').doc(params.orderId.trim()) as DocumentReference;
    const directSnap = await directRef.get();
    if (directSnap.exists) {
      return directRef;
    }
  }

  if (params.paymentIntentId) {
    const snap = await adminDB
      .collection('orders')
      .where('stripePaymentIntentId', '==', params.paymentIntentId)
      .limit(1)
      .get();
    if (!snap.empty) {
      return snap.docs[0].ref as DocumentReference;
    }
    const snapNested = await adminDB
      .collection('orders')
      .where('payment.stripePaymentIntentId', '==', params.paymentIntentId)
      .limit(1)
      .get();
    if (!snapNested.empty) {
      return snapNested.docs[0].ref as DocumentReference;
    }
  }

  if (params.checkoutSessionId) {
    const snap = await adminDB
      .collection('orders')
      .where('stripeCheckoutSessionId', '==', params.checkoutSessionId)
      .limit(1)
      .get();
    if (!snap.empty) {
      return snap.docs[0].ref as DocumentReference;
    }
    const snapSessionNested = await adminDB
      .collection('orders')
      .where('payment.stripeSessionId', '==', params.checkoutSessionId)
      .limit(1)
      .get();
    if (!snapSessionNested.empty) {
      return snapSessionNested.docs[0].ref as DocumentReference;
    }
  }

  return null;
}

function enqueueSendcloudFulfillmentInTransaction(
  tx: Transaction,
  orderId: string,
  paymentIntentId: string | null,
  stripeEventId: string,
  now: Timestamp
): void {
  const queueRef = adminDB.collection('fulfillment_queue').doc(orderId) as DocumentReference;
  tx.set(
    queueRef,
    {
      orderId,
      paymentIntentId,
      triggerStripeEventId: stripeEventId,
      provider: 'sendcloud',
      status: 'QUEUED',
      attempts: 0,
      queuedAt: now,
      updatedAt: now,
    },
    { merge: true }
  );
}

/**
 * Ejecuta `fulfillOrderWithSendcloud(orderId)` inmediatamente después de que el pedido pasa a `PAID_VERIFIED`,
 * acotado por un timeout estricto de 3.5 segundos (`3500ms`).
 * Si Sendcloud tarda más de 3.5s o falla, captura la excepción/timeout sin romper jamás el `200 OK` hacia Stripe,
 * dejando la orden lista en `PAID_VERIFIED` y `fulfillment_queue` para el Módulo 6.
 */
async function dispatchSendcloudWithTimeoutGuard(orderId: string): Promise<{
  dispatched: boolean;
  timedOut: boolean;
  sendcloudParcelId: number | string | null;
  trackingNumber: string | null;
}> {
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<{
    dispatched: false;
    timedOut: true;
    sendcloudParcelId: null;
    trackingNumber: null;
  }>((resolve) => {
    timeoutHandle = setTimeout(() => {
      resolve({
        dispatched: false,
        timedOut: true,
        sendcloudParcelId: null,
        trackingNumber: null,
      });
    }, WEBHOOK_SENDCLOUD_DISPATCH_TIMEOUT_MS);
  });

  const fulfillmentPromise = fulfillOrderWithSendcloud(orderId, {
    timeoutMs: WEBHOOK_SENDCLOUD_DISPATCH_TIMEOUT_MS - 250,
  })
    .then((res) => ({
      dispatched: res.success,
      timedOut: false,
      sendcloudParcelId: res.sendcloudParcelId,
      trackingNumber: res.trackingNumber,
    }))
    .catch((err) => {
      console.warn(
        `[Stripe Webhook -> Sendcloud] Advertencia al despachar pedido '${orderId}' (quedará para reconciliación):`,
        err instanceof Error ? err.message : String(err)
      );
      return {
        dispatched: false,
        timedOut: false,
        sendcloudParcelId: null,
        trackingNumber: null,
      };
    });

  try {
    return await Promise.race([fulfillmentPromise, timeoutPromise]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

async function extractStripeEventContext(
  event: Stripe.Event,
  stripe: Stripe
): Promise<{
  orderId: string | null;
  paymentIntentId: string | null;
  checkoutSessionId: string | null;
  disputeId: string | null;
  errorCode: string | null;
  declineCode: string | null;
  errorMessage: string | null;
}> {
  const obj = event.data.object as unknown as Record<string, unknown>;
  const metadata = (obj.metadata as Record<string, string | undefined>) || {};

  if (event.type.startsWith('payment_intent.')) {
    const pi = event.data.object as Stripe.PaymentIntent;
    return {
      orderId: metadata.orderId ?? null,
      paymentIntentId: pi.id,
      checkoutSessionId: null,
      disputeId: null,
      errorCode: pi.last_payment_error?.code ?? null,
      declineCode: pi.last_payment_error?.decline_code ?? null,
      errorMessage: pi.last_payment_error?.message ?? null,
    };
  }

  if (event.type.startsWith('checkout.session.')) {
    const session = event.data.object as Stripe.Checkout.Session;
    const piId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    return {
      orderId: metadata.orderId ?? session.client_reference_id ?? null,
      paymentIntentId: piId,
      checkoutSessionId: session.id,
      disputeId: null,
      errorCode: 'async_payment_failed',
      declineCode: null,
      errorMessage:
        event.type === 'checkout.session.async_payment_failed'
          ? 'El pago bancario asíncrono ha sido rechazado.'
          : null,
    };
  }

  let resolvedPaymentIntentId: string | null =
    typeof obj.payment_intent === 'string'
      ? obj.payment_intent
      : typeof (obj.payment_intent as { id?: string } | null)?.id === 'string'
      ? (obj.payment_intent as { id: string }).id
      : null;

  let resolvedOrderId: string | null = metadata.orderId ?? null;
  const disputeId: string | null =
    event.type.startsWith('charge.dispute.') || event.type.startsWith('radar.early_fraud_warning.')
      ? typeof obj.id === 'string'
        ? obj.id
        : null
      : null;

  if (!resolvedPaymentIntentId) {
    const chargeId =
      obj.object === 'charge' && typeof obj.id === 'string'
        ? obj.id
        : typeof obj.charge === 'string'
        ? obj.charge
        : typeof (obj.charge as { id?: string } | null)?.id === 'string'
        ? (obj.charge as { id: string }).id
        : null;

    if (chargeId) {
      try {
        const charge = await stripe.charges.retrieve(chargeId);
        resolvedPaymentIntentId =
          typeof charge.payment_intent === 'string'
            ? charge.payment_intent
            : charge.payment_intent?.id ?? null;
        if (!resolvedOrderId && charge.metadata?.orderId) {
          resolvedOrderId = charge.metadata.orderId;
        }
      } catch (err) {
        console.warn(`[Stripe Webhook] No se pudo recuperar Charge '${chargeId}':`, err);
      }
    }
  }

  return {
    orderId: resolvedOrderId,
    paymentIntentId: resolvedPaymentIntentId,
    checkoutSessionId: null,
    disputeId,
    errorCode: typeof obj.failure_reason === 'string' ? obj.failure_reason : null,
    declineCode: null,
    errorMessage: null,
  };
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { status: 'healthy', endpoint: 'stripe_webhook', timestamp: new Date().toISOString() },
    { status: 200 }
  );
}

export async function HEAD(): Promise<NextResponse> {
  return new NextResponse(null, { status: 200 });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  let currentStripeEvent: Stripe.Event | null = null;
  try {
    // =========================================================================
    // 1. VERIFICACIÓN CRIPTOGRÁFICA ESTRICTA DEL PAYLOAD EN CRUDO
    // =========================================================================
    const rawBody = await req.text();
    const sig = req.headers.get('stripe-signature');

    if (!sig) {
      return NextResponse.json(
        { error: 'Falta la cabecera criptográfica stripe-signature.' },
        { status: 400 }
      );
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || getStripeWebhookSecret();
    const stripe = getStripe();

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
      currentStripeEvent = event;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Firma inválida';
      console.error(`[Stripe Webhook] Firma criptográfica rechazada: ${message}`);
      return NextResponse.json(
        { error: `Webhook Signature Verification Failed: ${message}` },
        { status: 400 }
      );
    }

    // =========================================================================
    // 1.2. FILTRADO RÁPIDO DE EVENTOS AUXILIARES NO VINCULADOS A COMPRAS/COBROS
    // =========================================================================
    const HANDLED_STRIPE_EVENT_TYPES = new Set([
      'checkout.session.completed',
      'checkout.session.async_payment_succeeded',
      'checkout.session.async_payment_failed',
      'checkout.session.expired',
      'payment_intent.succeeded',
      'payment_intent.processing',
      'payment_intent.payment_failed',
      'payment_intent.canceled',
      'charge.succeeded',
      'charge.refunded',
      'charge.refund.updated',
      'refund.updated',
      'refund.failed',
      'charge.dispute.created',
      'radar.early_fraud_warning.created',
    ]);

    const isCustomOrderEvent = Boolean(extractCustomOrderIdFromEvent(event));
    const isReturnOrderEvent = Boolean(extractReturnIdFromEvent(event));

    if (!HANDLED_STRIPE_EVENT_TYPES.has(event.type) && !isCustomOrderEvent && !isReturnOrderEvent) {
      return NextResponse.json(
        { received: true, ignored: true, eventType: event.type },
        { status: 200 }
      );
    }

    // =========================================================================
    // 1.5. ENCARGOS Y SOLICITUDES DE TALLAS PERSONALIZADAS
    // =========================================================================
    const customOrderId = extractCustomOrderIdFromEvent(event);
    if (customOrderId) {
      const customResult = await processCustomOrderPaymentWebhook(event, customOrderId, stripe);
      try {
        revalidateTag('admin-stats');
      } catch {}
      try {
      revalidateTag('admin-stats');
    } catch {}
    invalidateCacheTags([
      CACHE_TAGS.ADMIN_STATS,
      CACHE_TAGS.STATS,
      CACHE_TAGS.ORDERS,
      CACHE_TAGS.PRODUCTS,
      CACHE_TAGS.CATALOG,
    ]);
    invalidateStripeMetricsCache();
      return NextResponse.json({
        received: true,
        isCustomOrder: true,
        orderId: customResult.orderId,
        outcome: customResult.outcome,
      });
    }

    // =========================================================================
    // 1.6. DEVOLUCIONES Y ETIQUETAS DE RETORNO (PURO RESET)
    // =========================================================================
    const returnId = extractReturnIdFromEvent(event);
    if (returnId && (event.type.startsWith('checkout.session') || event.type === 'payment_intent.succeeded')) {
      const returnResult = await processReturnPaymentWebhook(event, returnId, stripe);
      try {
        revalidateTag('admin-stats');
      } catch {}
      try {
      revalidateTag('admin-stats');
    } catch {}
    invalidateCacheTags([
      CACHE_TAGS.ADMIN_STATS,
      CACHE_TAGS.STATS,
      CACHE_TAGS.ORDERS,
      CACHE_TAGS.PRODUCTS,
      CACHE_TAGS.CATALOG,
    ]);
    invalidateStripeMetricsCache();
      return NextResponse.json({
        received: true,
        isReturnEvent: true,
        returnId: returnResult.returnId,
        outcome: returnResult.outcome,
      });
    }

    const processedEventRef = adminDB
      .collection('processed_stripe_events')
      .doc(event.id) as DocumentReference;

    const ctx = await extractStripeEventContext(event, stripe);
    const orderRef = await resolveOrderReference({
      orderId: ctx.orderId,
      paymentIntentId: ctx.paymentIntentId,
      checkoutSessionId: ctx.checkoutSessionId,
    });

    // =========================================================================
    // 2. TRANSACCIÓN ATÓMICA: DEDUPLICACIÓN + MÁQUINA DE ESTADOS + STOCK
    // =========================================================================
    const txOutcome: WebhookTransactionOutcome = await adminDB.runTransaction(async (tx) => {
      const processedSnap = await tx.get(processedEventRef);
      if (processedSnap.exists) {
        const processedData = processedSnap.data() as ProcessedStripeEventDoc;
        if (processedData.status === 'COMPLETED') {
          return {
            duplicate: true,
            requiresCompensatingRefund: false,
            orderId: processedData.orderId,
            paymentIntentId: processedData.paymentIntentId,
            outcome: 'ALREADY_COMPLETED',
          };
        }
      }

      const now = Timestamp.now();

      if (!orderRef) {
        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: ctx.orderId,
          paymentIntentId: ctx.paymentIntentId,
          status: 'COMPLETED',
          outcome: 'NO_MATCHING_ORDER',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          orderId: null,
          paymentIntentId: ctx.paymentIntentId,
          outcome: 'NO_MATCHING_ORDER',
        };
      }

      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          status: 'COMPLETED',
          outcome: 'ORDER_DOCUMENT_NOT_FOUND',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          outcome: 'ORDER_DOCUMENT_NOT_FOUND',
        };
      }

      const order = orderSnap.data() as OrderDocument;
      const currentStatus: OrderStatus = order.status;
      const items = Array.isArray(order.items) ? order.items : [];

      const needsInventoryReads =
        event.type === 'payment_intent.succeeded' ||
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded' ||
        event.type === 'checkout.session.async_payment_failed' ||
        event.type === 'payment_intent.canceled' ||
        event.type === 'checkout.session.expired' ||
        (event.type === 'payment_intent.payment_failed' && currentStatus === 'PAYMENT_PROCESSING');

      const loadedInventory = needsInventoryReads
        ? await preloadOrderInventoryInTransaction(tx, items)
        : [];

      // CASO A: `payment_intent.processing` (Ej. SEPA Direct Debit)
      if (event.type === 'payment_intent.processing') {
        if (isTransitionAllowed(currentStatus, 'PAYMENT_PROCESSING')) {
          await transitionOrderState(tx, orderRef, 'PAYMENT_PROCESSING', {
            actor: 'stripe_webhook',
            stripeEventId: event.id,
            stripeEventType: event.type,
            stripeEventCreated: event.created,
            stripePaymentIntentId: ctx.paymentIntentId ?? undefined,
            reason: 'Pago asíncrono en proceso de compensación bancaria (envío a Sendcloud retenido).',
          });
        }

        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          status: 'COMPLETED',
          outcome: 'PAYMENT_PROCESSING_RECORDED',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          outcome: 'PAYMENT_PROCESSING_RECORDED',
        };
      }

      // CASO B: `payment_intent.succeeded`, `checkout.session.completed` y `checkout.session.async_payment_succeeded`
      if (
        event.type === 'payment_intent.succeeded' ||
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        // B.0.1. Validación estricta de las 4 compuertas para sesiones de Checkout
        if (event.type.startsWith('checkout.session.')) {
          const session = event.data.object as Stripe.Checkout.Session;
          const gateCheck = validatePaymentGates(order as any, session, event.livemode);
          if (!gateCheck.valid) {
            return {
              duplicate: false,
              requiresCompensatingRefund: false,
              orderId: orderRef.id,
              paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
              outcome: 'GATE_FAILED',
              gateError: gateCheck,
            };
          }
        }

        // B.1. Caso Extremo E5 / Auto-Curación: Pago exitoso sobre un pedido que estaba `EXPIRED`, `canceled` o `COMPENSATING_REFUND_REQUIRED`
        const isCanceledOrExpired =
          currentStatus === 'EXPIRED' ||
          currentStatus === 'COMPENSATING_REFUND_REQUIRED' ||
          String(currentStatus || '').toLowerCase() === 'canceled' ||
          String(currentStatus || '').toLowerCase() === 'cancelled';

        if (isCanceledOrExpired) {
          if (currentStatus === 'COMPENSATING_REFUND_REQUIRED') {
            return {
              duplicate: false,
              requiresCompensatingRefund: true,
              orderId: orderRef.id,
              paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
              outcome: 'LATE_PAYMENT_NO_STOCK_REFUND_REQUIRED',
            };
          }

          const { canReserve, stagedProductStates, stagedVariantStates } =
            validateAndStageStockReReservation(loadedInventory);

          if (canReserve) {
            await transitionOrderState(tx, orderRef, 'PAID_VERIFIED', {
              actor: 'stripe_webhook',
              stripeEventId: event.id,
              stripeEventType: event.type,
              stripeEventCreated: event.created,
              stripePaymentIntentId: ctx.paymentIntentId ?? undefined,
              stripeCheckoutSessionId: ctx.checkoutSessionId ?? undefined,
              reason:
                'Caso E5 resuelto: Pago tardío sobre pedido EXPIRED recuperado mediante re-reserva atómica de stock.',
            });

            applyStagedStockReReservation(tx, stagedProductStates, stagedVariantStates, now);

            enqueueSendcloudFulfillmentInTransaction(
              tx,
              orderRef.id,
              ctx.paymentIntentId ?? order.stripePaymentIntentId,
              event.id,
              now
            );

            tx.set(processedEventRef, {
              eventId: event.id,
              eventType: event.type,
              eventCreated: event.created,
              orderId: orderRef.id,
              paymentIntentId: ctx.paymentIntentId,
              status: 'COMPLETED',
              outcome: 'EXPIRED_RECOVERED_AND_PAID_VERIFIED',
              processedAt: now,
              updatedAt: now,
            } satisfies ProcessedStripeEventDoc);

            return {
              duplicate: false,
              requiresCompensatingRefund: false,
              shouldTriggerSendcloud: true,
              orderId: orderRef.id,
              paymentIntentId: ctx.paymentIntentId,
              outcome: 'EXPIRED_RECOVERED_AND_PAID_VERIFIED',
            };
          }

          await transitionOrderState(tx, orderRef, 'COMPENSATING_REFUND_REQUIRED', {
            actor: 'stripe_webhook',
            stripeEventId: event.id,
            stripeEventType: event.type,
            stripeEventCreated: event.created,
            stripePaymentIntentId: ctx.paymentIntentId ?? undefined,
            stripeCheckoutSessionId: ctx.checkoutSessionId ?? undefined,
            reason:
              'Caso E5: Pago tardío recibido sobre pedido EXPIRED sin stock disponible. Reembolso compensatorio requerido.',
          });

          tx.set(processedEventRef, {
            eventId: event.id,
            eventType: event.type,
            eventCreated: event.created,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
            status: 'REFUND_IN_PROGRESS',
            outcome: 'LATE_PAYMENT_NO_STOCK_REFUND_REQUIRED',
            processedAt: now,
            updatedAt: now,
          } satisfies ProcessedStripeEventDoc);

          return {
            duplicate: false,
            requiresCompensatingRefund: true,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
            outcome: 'LATE_PAYMENT_NO_STOCK_REFUND_REQUIRED',
          };
        }

        // B.2. Flujo normal hacia `PAID_VERIFIED`
        if (
          currentStatus === 'PAID_VERIFIED' ||
          currentStatus === 'FULFILLMENT_QUEUED' ||
          currentStatus === 'SHIPPED'
        ) {
          tx.set(processedEventRef, {
            eventId: event.id,
            eventType: event.type,
            eventCreated: event.created,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            status: 'COMPLETED',
            outcome: 'ALREADY_PAID_VERIFIED',
            processedAt: now,
            updatedAt: now,
          } satisfies ProcessedStripeEventDoc);

          return {
            duplicate: false,
            requiresCompensatingRefund: false,
            shouldTriggerSendcloud: currentStatus === 'PAID_VERIFIED' && !order.sendcloudParcelId,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            outcome: 'ALREADY_PAID_VERIFIED',
          };
        }

        let transitionedToPaid = false;
        if (isTransitionAllowed(currentStatus, 'PAID_VERIFIED')) {
          const transitionRes = await transitionOrderState(tx, orderRef, 'PAID_VERIFIED', {
            actor: 'stripe_webhook',
            stripeEventId: event.id,
            stripeEventType: event.type,
            stripeEventCreated: event.created,
            stripePaymentIntentId: ctx.paymentIntentId ?? undefined,
            stripeCheckoutSessionId: ctx.checkoutSessionId ?? undefined,
            reason: `Pago confirmado en firme mediante webhook '${event.type}'.`,
          });

          if (transitionRes.transitioned) {
            transitionedToPaid = true;
            commitReservedInventoryInTransaction(tx, loadedInventory, now);

            enqueueSendcloudFulfillmentInTransaction(
              tx,
              orderRef.id,
              ctx.paymentIntentId ?? order.stripePaymentIntentId,
              event.id,
              now
            );

            const sessionObj = event.type.startsWith('checkout.session.')
              ? (event.data.object as Stripe.Checkout.Session)
              : null;
            const piObj = event.type.startsWith('payment_intent.')
              ? (event.data.object as Stripe.PaymentIntent)
              : null;
            const capturedCents =
              sessionObj?.amount_total || piObj?.amount || ((order.pricing?.totalCents ?? Number(order.total)) || 0);

            const orderPayment: OrderPayment = {
              status: 'paid',
              capturedCents,
              feeCents: 0,
              refunds: [],
              currency: CURRENCY,
              livemode: event.livemode,
              stripeSessionId: ctx.checkoutSessionId || (order as any).stripeCheckoutSessionId || null,
              stripePaymentIntentId: ctx.paymentIntentId || order.stripePaymentIntentId || null,
              stripeChargeId: null,
              paidAt: new Date().toISOString(),
            };

            tx.update(orderRef, {
              payment: orderPayment,
              updatedAt: now,
            });

            const canonicalEventRef = adminDB.collection('stripe_events').doc(event.id);
            tx.set(canonicalEventRef, {
              id: event.id,
              type: event.type,
              livemode: event.livemode,
              orderId: orderRef.id,
              paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId ?? null,
              processedAt: now,
              status: 'completed',
            }, { merge: true });
          }
        }

        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          status: 'COMPLETED',
          outcome: 'PAID_VERIFIED_AND_QUEUED',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          shouldTriggerSendcloud: transitionedToPaid,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          outcome: 'PAID_VERIFIED_AND_QUEUED',
        };
      }

      // CASO C: `payment_intent.payment_failed` y `checkout.session.async_payment_failed`
      if (
        event.type === 'payment_intent.payment_failed' ||
        event.type === 'checkout.session.async_payment_failed'
      ) {
        const isStaleEvent =
          typeof order.lastStripeEventCreated === 'number' &&
          typeof event.created === 'number' &&
          event.created <= order.lastStripeEventCreated;

        if (!isTransitionAllowed(currentStatus, 'PAYMENT_FAILED') || isStaleEvent) {
          tx.set(processedEventRef, {
            eventId: event.id,
            eventType: event.type,
            eventCreated: event.created,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            status: 'COMPLETED',
            outcome: `IGNORED_OUT_OF_ORDER_FAILURE_ON_${currentStatus}`,
            processedAt: now,
            updatedAt: now,
          } satisfies ProcessedStripeEventDoc);

          return {
            duplicate: false,
            requiresCompensatingRefund: false,
            ignoredOutOfOrder: true,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            outcome: `IGNORED_OUT_OF_ORDER_FAILURE_ON_${currentStatus}`,
          };
        }

        if (
          order.stripePaymentIntentId &&
          ctx.paymentIntentId &&
          order.stripePaymentIntentId !== ctx.paymentIntentId
        ) {
          tx.set(processedEventRef, {
            eventId: event.id,
            eventType: event.type,
            eventCreated: event.created,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            status: 'COMPLETED',
            outcome: 'IGNORED_MISMATCHED_PAYMENT_INTENT',
            processedAt: now,
            updatedAt: now,
          } satisfies ProcessedStripeEventDoc);

          return {
            duplicate: false,
            requiresCompensatingRefund: false,
            ignoredOutOfOrder: false,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            outcome: 'IGNORED_MISMATCHED_PAYMENT_INTENT',
          };
        }

        // Escenario D2: Si falla un pago bancario asíncrono (ej. SEPA Direct Debit en `PAYMENT_PROCESSING`),
        // restituimos el stock reservado al inventario inmediatamente.
        const shouldReleaseAsyncStock =
          (event.type === 'checkout.session.async_payment_failed' ||
            currentStatus === 'PAYMENT_PROCESSING') &&
          (order.stockReserved || order.stockDeducted);

        const transitionRes = await transitionOrderState(tx, orderRef, 'PAYMENT_FAILED', {
          actor: 'stripe_webhook',
          stripeEventId: event.id,
          stripeEventType: event.type,
          stripeEventCreated: event.created,
          stripePaymentIntentId: ctx.paymentIntentId ?? undefined,
          errorCode: ctx.errorCode,
          declineCode: ctx.declineCode,
          errorMessage: ctx.errorMessage,
          reason: `Intento de pago fallido (${ctx.errorCode || 'unknown_error'}${
            ctx.declineCode ? ` / decline_code: ${ctx.declineCode}` : ''
          }).`,
          extra: {
            lastPaymentErrorCode: ctx.errorCode,
            declineCode: ctx.declineCode,
            ...(shouldReleaseAsyncStock
              ? { stockReserved: false, stockDeducted: false }
              : {}),
          },
        });

        if (shouldReleaseAsyncStock && transitionRes.transitioned) {
          releaseReservedInventoryInTransaction(tx, loadedInventory, now);
          tx.update(orderRef, {
            stockReserved: false,
            stockDeducted: false,
          });
        }

        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          status: 'COMPLETED',
          outcome: transitionRes.ignoredOutOfOrder
            ? `IGNORED_OUT_OF_ORDER_FAILURE_ON_${currentStatus}`
            : 'TRANSITIONED_TO_PAYMENT_FAILED',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          ignoredOutOfOrder: transitionRes.ignoredOutOfOrder,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          outcome: transitionRes.ignoredOutOfOrder
            ? `IGNORED_OUT_OF_ORDER_FAILURE_ON_${currentStatus}`
            : 'TRANSITIONED_TO_PAYMENT_FAILED',
        };
      }

      // CASO D: `payment_intent.canceled`
      if (event.type === 'payment_intent.canceled' || event.type === 'checkout.session.expired') {
        if (!isTransitionAllowed(currentStatus, 'EXPIRED')) {
          tx.set(processedEventRef, {
            eventId: event.id,
            eventType: event.type,
            eventCreated: event.created,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            status: 'COMPLETED',
            outcome: `IGNORED_CANCELED_ON_${currentStatus}`,
            processedAt: now,
            updatedAt: now,
          } satisfies ProcessedStripeEventDoc);

          return {
            duplicate: false,
            requiresCompensatingRefund: false,
            orderId: orderRef.id,
            paymentIntentId: ctx.paymentIntentId,
            outcome: `IGNORED_CANCELED_ON_${currentStatus}`,
          };
        }

        if (order.stockReserved || order.stockDeducted) {
          releaseReservedInventoryInTransaction(tx, loadedInventory, now);
        }

        await transitionOrderState(tx, orderRef, 'EXPIRED', {
          actor: 'stripe_webhook',
          stripeEventId: event.id,
          stripeEventType: event.type,
          stripeEventCreated: event.created,
          stripePaymentIntentId: ctx.paymentIntentId ?? undefined,
          reason: 'PaymentIntent cancelado en Stripe; stock reservado liberado al inventario.',
        });

        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          status: 'COMPLETED',
          outcome: 'STOCK_RELEASED_AND_EXPIRED',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId,
          outcome: 'STOCK_RELEASED_AND_EXPIRED',
        };
      }

      // CASO E: `charge.refund.updated`, `refund.updated` y `refund.failed` (Casos C2 y C4)
      if (
        event.type === 'charge.refunded' ||
        event.type === 'charge.refund.updated' ||
        event.type === 'refund.updated' ||
        event.type === 'refund.failed'
      ) {
        const refundResult = await processStripeRefundWebhookInTransaction({
          tx,
          orderRef,
          order,
          event,
          now,
        });

        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
          status: 'COMPLETED',
          outcome: refundResult.outcome,
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
          outcome: refundResult.outcome,
        };
      }

      // CASO F: `charge.dispute.created` y `radar.early_fraud_warning.created` (Casos D3 y D4)
      if (
        event.type === 'charge.dispute.created' ||
        event.type === 'radar.early_fraud_warning.created'
      ) {
        if (order.status !== 'DISPUTED_FREEZE' && isTransitionAllowed(currentStatus, 'DISPUTED_FREEZE')) {
          await transitionOrderState(tx, orderRef, 'DISPUTED_FREEZE', {
            actor: 'stripe_webhook',
            stripeEventId: event.id,
            stripeEventType: event.type,
            stripeEventCreated: event.created,
            stripePaymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId ?? undefined,
            stripeDisputeId: ctx.disputeId ?? undefined,
            reason:
              event.type === 'radar.early_fraud_warning.created'
                ? 'Alerta temprana de fraude (Stripe Radar): bloqueo preventivo DISPUTED_FREEZE activado.'
                : 'Contracargo/Disputa abierta en Stripe (charge.dispute.created): bloqueo total DISPUTED_FREEZE activado.',
          });
        }

        const freezeContext = freezeOrderOnDisputeOrFraudInTransaction({
          tx,
          orderRef,
          order,
          event,
          now,
        });

        tx.set(processedEventRef, {
          eventId: event.id,
          eventType: event.type,
          eventCreated: event.created,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
          status: 'COMPLETED',
          outcome: 'DISPUTED_FREEZE_APPLIED',
          processedAt: now,
          updatedAt: now,
        } satisfies ProcessedStripeEventDoc);

        return {
          duplicate: false,
          requiresCompensatingRefund: false,
          requiresEmergencyFreezeAction: true,
          shouldCancelSendcloudParcel: freezeContext.shouldCancelSendcloudParcel,
          sendcloudParcelId: freezeContext.sendcloudParcelId,
          disputeId: ctx.disputeId,
          orderId: orderRef.id,
          paymentIntentId: ctx.paymentIntentId ?? order.stripePaymentIntentId,
          outcome: 'DISPUTED_FREEZE_APPLIED',
        };
      }

      tx.set(processedEventRef, {
        eventId: event.id,
        eventType: event.type,
        eventCreated: event.created,
        orderId: orderRef.id,
        paymentIntentId: ctx.paymentIntentId,
        status: 'COMPLETED',
        outcome: 'UNHANDLED_EVENT_TYPE',
        processedAt: now,
        updatedAt: now,
      } satisfies ProcessedStripeEventDoc);

      return {
        duplicate: false,
        requiresCompensatingRefund: false,
        orderId: orderRef.id,
        paymentIntentId: ctx.paymentIntentId,
        outcome: 'UNHANDLED_EVENT_TYPE',
      };
    });

    if (txOutcome.duplicate) {
      return NextResponse.json(
        { received: true, duplicate: true, eventId: event.id },
        { status: 200 }
      );
    }

    // =========================================================================
    // 3. DISPARO INICIAL CONTROLADO DE SENDCLOUD (MÓDULO 3 -> MÓDULO 4, <= 3.5s)
    // =========================================================================
    let sendcloudDispatchInfo: {
      dispatched: boolean;
      timedOut: boolean;
      sendcloudParcelId: number | string | null;
      trackingNumber: string | null;
    } | null = null;

    if (txOutcome.shouldTriggerSendcloud && orderRef) {
      sendcloudDispatchInfo = await dispatchSendcloudWithTimeoutGuard(orderRef.id);
    }

    // =========================================================================
    // 4. FRENO DE EMERGENCIA EN SENDCLOUD ANTE DISPUTAS / ALERTAS DE FRAUDE (CASOS D3 y D4)
    // =========================================================================
    if (txOutcome.requiresEmergencyFreezeAction && orderRef) {
      const parcelCancelResult = await executeEmergencySendcloudBrakeAfterFreeze({
        orderRef,
        sendcloudParcelId: txOutcome.sendcloudParcelId ?? null,
        shouldCancelSendcloudParcel: Boolean(txOutcome.shouldCancelSendcloudParcel),
        event,
        disputeId: txOutcome.disputeId ?? null,
        paymentIntentId: txOutcome.paymentIntentId ?? null,
      });

      return NextResponse.json(
        {
          received: true,
          eventId: event.id,
          orderId: orderRef.id,
          outcome: txOutcome.outcome,
          sendcloudParcelCancelled: parcelCancelResult?.cancelled ?? false,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // 5. EJECUCIÓN DE REEMBOLSO AUTOMÁTICO COMPENSATORIO (CASO EXTREMO E5 SIN STOCK)
    // =========================================================================
    if (txOutcome.requiresCompensatingRefund && orderRef && txOutcome.paymentIntentId) {
      const targetPiId = txOutcome.paymentIntentId;

      try {
        const refund = await stripe.refunds.create(
          {
            payment_intent: targetPiId,
            reason: 'duplicate',
          },
          {
            idempotencyKey: `auto_refund_${targetPiId}`,
          }
        );

        await adminDB.runTransaction(async (tx) => {
          await transitionOrderState(tx, orderRef, 'REFUNDED', {
            actor: 'stripe_webhook',
            stripeEventId: event.id,
            stripeEventType: event.type,
            stripeEventCreated: event.created,
            stripePaymentIntentId: targetPiId,
            stripeRefundId: refund.id,
            reason: `Reembolso automático compensatorio ejecutado con éxito (${refund.id}) por pago tardío sobre pedido EXPIRED sin stock.`,
          });

          tx.set(
            processedEventRef,
            {
              status: 'COMPLETED',
              outcome: 'COMPENSATING_REFUND_COMPLETED',
              updatedAt: Timestamp.now(),
            },
            { merge: true }
          );
        });

        return NextResponse.json(
          {
            received: true,
            orderId: orderRef.id,
            outcome: 'COMPENSATING_REFUND_COMPLETED',
            refundId: refund.id,
          },
          { status: 200 }
        );
      } catch (refundErr) {
        const errMsg = refundErr instanceof Error ? refundErr.message : 'Error ejecutando auto_refund en Stripe';
        console.error(`[Stripe Webhook] Fallo en reembolso compensatorio para pedido ${orderRef.id}:`, errMsg);

        await adminDB.runTransaction(async (tx) => {
          await transitionOrderState(tx, orderRef, 'REFUND_FAILED', {
            actor: 'stripe_webhook',
            stripeEventId: event.id,
            stripeEventType: event.type,
            stripeEventCreated: event.created,
            stripePaymentIntentId: targetPiId,
            errorMessage: errMsg,
            reason: `Fallo al ejecutar reembolso compensatorio automático: ${errMsg}`,
          });
        });

        return NextResponse.json(
          {
            error: 'Fallo al ejecutar el reembolso compensatorio automático en Stripe.',
            code: 'COMPENSATING_REFUND_FAILED',
          },
          { status: 500 }
        );
      }
    }

    if (txOutcome.outcome === 'PAID_ON_CANCELED_ORDER' && orderRef) {
      await createPaymentIncident({
        type: 'late_payment_on_canceled',
        severity: 'critical',
        orderId: orderRef.id,
        stripeSessionId: ctx.checkoutSessionId,
        stripePaymentIntentId: txOutcome.paymentIntentId,
        eventId: event.id,
        message: `¡PAGO CONFIRMADO SOBRE PEDIDO CANCELADO! El pedido ${orderRef.id} estaba cancelado. Se recibió ${event.type}. El pedido no fue modificado.`,
      });
      return NextResponse.json({ received: true, outcome: 'PAID_ON_CANCELED_ORDER' }, { status: 200 });
    }

    if (txOutcome.outcome === 'GATE_FAILED' && orderRef) {
      await createPaymentIncident({
        type: (txOutcome.gateError?.gateFailed || 'stripe_error') as any,
        severity: 'high',
        orderId: orderRef.id,
        stripeSessionId: ctx.checkoutSessionId,
        stripePaymentIntentId: txOutcome.paymentIntentId,
        eventId: event.id,
        message: `Compuerta de validación fallida para pedido ${orderRef.id}: ${txOutcome.gateError?.reason}`,
        details: txOutcome.gateError,
      });
      return NextResponse.json({ received: true, outcome: 'GATE_FAILED' }, { status: 200 });
    }

    if (event.type === 'charge.dispute.created' && orderRef) {
      const disputeObj = event.data.object as unknown as Record<string, unknown>;
      await createPaymentIncident({
        type: 'dispute_created',
        severity: 'high',
        orderId: orderRef.id,
        stripeChargeId: typeof disputeObj.charge === 'string' ? disputeObj.charge : null,
        eventId: event.id,
        message: `¡ALERTA DE DISPUTA! Disputa abierta en Stripe para el pedido ${orderRef.id}.`,
        details: {
          disputeId: disputeObj.id,
          amount: disputeObj.amount,
          reason: disputeObj.reason,
        },
      });
    }

    // Registrar en stripe_webhook_logs para el panel de salud (A.4) sin datos sensibles de tarjeta
    try {
      await adminDB.collection('stripe_webhook_logs').doc(event.id).set({
        eventId: event.id,
        eventType: event.type,
        livemode: Boolean(event.livemode),
        orderId: txOutcome.orderId,
        paymentIntentId: ctx.paymentIntentId,
        status: 'COMPLETED',
        outcome: txOutcome.outcome,
        createdAtMs: Date.now(),
        createdAtIso: new Date().toISOString(),
      }, { merge: true });
    } catch (_) {}

    try {
      revalidateTag('admin-stats');
    } catch {}
    invalidateCacheTags([
      CACHE_TAGS.ADMIN_STATS,
      CACHE_TAGS.STATS,
      CACHE_TAGS.ORDERS,
      CACHE_TAGS.PRODUCTS,
      CACHE_TAGS.CATALOG,
    ]);
    invalidateStripeMetricsCache();

    if (event.type === 'charge.refunded' || event.type === 'charge.refund.updated') {
      try {
        await processReturnRefundWebhook(event, null);
      } catch (refErr) {
        console.warn('[Stripe Webhook] Error en processReturnRefundWebhook:', refErr);
      }
    }

    return NextResponse.json(
      {
        received: true,
        eventId: event.id,
        orderId: txOutcome.orderId,
        outcome: txOutcome.outcome,
        ignoredOutOfOrder: Boolean(txOutcome.ignoredOutOfOrder),
        ...(sendcloudDispatchInfo ? { sendcloud: sendcloudDispatchInfo } : {}),
      },
      { status: 200 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error interno procesando webhook de Stripe';
    console.error('[Stripe Webhook] Error crítico:', error);

    try {
      const failedId = currentStripeEvent?.id || `err_${Date.now()}`;
      await adminDB.collection('stripe_webhook_logs').doc(failedId).set({
        eventId: failedId,
        eventType: currentStripeEvent?.type || 'unknown',
        status: 'ERROR',
        errorMessage: message,
        createdAtMs: Date.now(),
        createdAtIso: new Date().toISOString(),
      }, { merge: true });
    } catch (_) {}

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
