/**
 * @file src/__tests__/payment-chaos.test.ts
 * Suite de Tests de Ingeniería del Caos (Chaos Engineering) y Consistencia Distribuida
 * para los 6 Módulos de la Pasarela E-Commerce Zero-Trust (Firestore + Stripe + Sendcloud).
 *
 * Verifica determinísticamente los invariantes críticos del sistema:
 * 1. Webhooks Fuera de Orden (Out-of-Order: t=200 succeeded -> t=150 payment_failed ignorado).
 * 2. Doble Clic / Idempotencia en Checkout (Escenario E4: reutilización de PaymentIntent e idempotencyKey).
 * 3. Pago Tardío sobre Pedido Expirado SIN Stock (Escenario E5: COMPENSATING_REFUND_REQUIRED -> auto_refund -> REFUNDED, 0 llamadas a Sendcloud).
 * 4. Pago Asíncrono SEPA Fallido (Escenario D2: PAYMENT_PROCESSING bloquea Sendcloud y async_payment_failed restituye el stock).
 * 5. Disputa Activa con Freno de Emergencia en Sendcloud y Bloqueo de Reembolso (Escenarios C1 y D3: DISPUTED_FREEZE + cancelSendcloudParcel + DisputeActiveRefundBlockedError).
 * 6. Reconciliación Activa Cronjob y Reembolso Fallido a Tarjeta Cancelada (Escenarios B2, C2 y E2).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import type { OrderDocument, OrderStatus } from '@/types/order';

// ============================================================================
// MOTOR TRANSACCIONAL IN-MEMORY DE FIRESTORE ADMIN (DETERMINISTA Y SERIALIZABLE)
// ============================================================================

const {
  inMemoryStore,
  resetInMemoryFirestore,
  getCollectionBucket,
  cloneDeep,
  mockAdminDB,
  stripePaymentIntentsById,
  stripeIdempotencyCache,
  mockStripe,
} = vi.hoisted(() => {
  interface StoredCollectionMap {
    [docId: string]: Record<string, unknown>;
  }

  const inMemoryStore: Record<string, StoredCollectionMap> = {};
  let autoIdCounter = 1;

  function cloneDeep<T>(val: T): T {
    if (val === null || val === undefined || typeof val !== 'object') {
      return val;
    }
    if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
      return val;
    }
    if (Array.isArray(val)) {
      return val.map((item) => cloneDeep(item)) as unknown as T;
    }
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      copy[k] = cloneDeep(v);
    }
    return copy as T;
  }

  function resetInMemoryFirestore(): void {
    for (const key of Object.keys(inMemoryStore)) {
      delete inMemoryStore[key];
    }
    autoIdCounter = 1;
  }

  function getCollectionBucket(collectionPath: string): StoredCollectionMap {
    if (!inMemoryStore[collectionPath]) {
      inMemoryStore[collectionPath] = {};
    }
    return inMemoryStore[collectionPath];
  }

  function createMockDocRef(collectionPath: string, docId?: string) {
    const resolvedId = docId || `auto_doc_${autoIdCounter++}`;
    const fullPath = `${collectionPath}/${resolvedId}`;

    return {
      id: resolvedId,
      path: fullPath,
      _collectionPath: collectionPath,
      collection(subName: string) {
        return createMockCollectionRef(`${fullPath}/${subName}`);
      },
      async get() {
        const bucket = getCollectionBucket(collectionPath);
        const raw = bucket[resolvedId];
        return {
          id: resolvedId,
          ref: this,
          exists: raw !== undefined,
          data: () => (raw !== undefined ? cloneDeep(raw) : undefined),
        };
      },
      async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
        const bucket = getCollectionBucket(collectionPath);
        if (options?.merge && bucket[resolvedId]) {
          bucket[resolvedId] = {
            ...cloneDeep(bucket[resolvedId]),
            ...cloneDeep(data),
          };
        } else {
          bucket[resolvedId] = cloneDeep(data);
        }
      },
      async update(data: Record<string, unknown>) {
        const bucket = getCollectionBucket(collectionPath);
        if (!bucket[resolvedId]) {
          throw new Error(`Document not found for update: ${fullPath}`);
        }
        bucket[resolvedId] = {
          ...cloneDeep(bucket[resolvedId]),
          ...cloneDeep(data),
        };
      },
    };
  }

  type MockDocRef = ReturnType<typeof createMockDocRef>;

  function matchesWhereFilter(
    docData: Record<string, unknown>,
    field: string,
    op: string,
    value: unknown
  ): boolean {
    const actual = docData[field];
    if (op === '==') {
      return actual === value;
    }
    if (op === 'in' && Array.isArray(value)) {
      return value.includes(actual);
    }
    const actualMs =
      typeof (actual as { toMillis?: () => number })?.toMillis === 'function'
        ? (actual as { toMillis: () => number }).toMillis()
        : typeof actual === 'number'
        ? actual
        : null;
    const targetMs =
      typeof (value as { toMillis?: () => number })?.toMillis === 'function'
        ? (value as { toMillis: () => number }).toMillis()
        : typeof value === 'number'
        ? value
        : null;

    if (actualMs !== null && targetMs !== null) {
      if (op === '>=') return actualMs >= targetMs;
      if (op === '<=') return actualMs <= targetMs;
      if (op === '>') return actualMs > targetMs;
      if (op === '<') return actualMs < targetMs;
    }
    return false;
  }

  function createMockCollectionRef(collectionPath: string) {
    const filters: Array<{ field: string; op: string; value: unknown }> = [];
    let maxResults: number | null = null;

    const queryBuilder = {
      doc(docId?: string) {
        return createMockDocRef(collectionPath, docId);
      },
      where(field: string, op: string, value: unknown) {
        filters.push({ field, op, value });
        return queryBuilder;
      },
      orderBy() {
        return queryBuilder;
      },
      limit(n: number) {
        maxResults = n;
        return queryBuilder;
      },
      async get() {
        const bucket = getCollectionBucket(collectionPath);
        let entries = Object.entries(bucket).filter(([, data]) =>
          filters.every((f) => matchesWhereFilter(data, f.field, f.op, f.value))
        );
        if (maxResults !== null) {
          entries = entries.slice(0, maxResults);
        }
        const docs = entries.map(([id, data]) => {
          const ref = createMockDocRef(collectionPath, id);
          return {
            id,
            ref,
            exists: true,
            data: () => cloneDeep(data),
          };
        });
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs,
        };
      },
    };

    return queryBuilder;
  }

  let transactionChain: Promise<unknown> = Promise.resolve();

  const mockAdminDB = {
    collection(name: string) {
      return createMockCollectionRef(name);
    },
    async runTransaction<T>(updateFunction: (tx: unknown) => Promise<T>): Promise<T> {
      const runIsolated = async (): Promise<T> => {
        const stagedWrites: Array<() => void> = [];

        const tx = {
          async get(ref: MockDocRef) {
            return ref.get();
          },
          set(ref: MockDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) {
            stagedWrites.push(() => {
              const bucket = getCollectionBucket(ref._collectionPath);
              if (options?.merge && bucket[ref.id]) {
                bucket[ref.id] = {
                  ...cloneDeep(bucket[ref.id]),
                  ...cloneDeep(data),
                };
              } else {
                bucket[ref.id] = cloneDeep(data);
              }
            });
            return tx;
          },
          update(ref: MockDocRef, data: Record<string, unknown>) {
            stagedWrites.push(() => {
              const bucket = getCollectionBucket(ref._collectionPath);
              if (!bucket[ref.id]) {
                throw new Error(`Document '${ref.path}' does not exist in transaction update.`);
              }
              bucket[ref.id] = {
                ...cloneDeep(bucket[ref.id]),
                ...cloneDeep(data),
              };
            });
            return tx;
          },
          delete(ref: MockDocRef) {
            stagedWrites.push(() => {
              const bucket = getCollectionBucket(ref._collectionPath);
              delete bucket[ref.id];
            });
            return tx;
          },
        };

        const result = await updateFunction(tx);
        for (const commitOp of stagedWrites) {
          commitOp();
        }
        return result;
      };

      const nextTx = transactionChain.then(runIsolated, runIsolated);
      transactionChain = nextTx.catch(() => undefined);
      return nextTx;
    },
  };

  const stripePaymentIntentsById = new Map<string, Record<string, unknown>>();
  const stripeIdempotencyCache = new Map<string, Record<string, unknown>>();

  const mockStripe = {
    paymentIntents: {
      create: vi.fn(async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
        const idemKey = options?.idempotencyKey;
        if (idemKey && stripeIdempotencyCache.has(idemKey)) {
          return cloneDeep(stripeIdempotencyCache.get(idemKey)!);
        }

        const piId = `pi_mock_${stripePaymentIntentsById.size + 1}`;
        const createdPi = {
          id: piId,
          object: 'payment_intent',
          amount: params.amount,
          currency: params.currency || 'eur',
          capture_method: params.capture_method || 'automatic',
          status: 'requires_payment_method',
          client_secret: `${piId}_secret_deterministic`,
          metadata: cloneDeep(params.metadata || {}),
          created: Math.floor(Date.now() / 1000),
        };

        stripePaymentIntentsById.set(piId, createdPi);
        if (idemKey) {
          stripeIdempotencyCache.set(idemKey, createdPi);
        }
        return cloneDeep(createdPi);
      }),
      retrieve: vi.fn(async (piId: string) => {
        const found = stripePaymentIntentsById.get(piId);
        if (!found) {
          throw new Error(`No such payment_intent: ${piId}`);
        }
        return cloneDeep(found);
      }),
      update: vi.fn(async (piId: string, updates: Record<string, unknown>) => {
        const existing = stripePaymentIntentsById.get(piId);
        if (!existing) {
          throw new Error(`No such payment_intent: ${piId}`);
        }
        const updated = { ...existing, ...cloneDeep(updates) };
        stripePaymentIntentsById.set(piId, updated);
        return cloneDeep(updated);
      }),
      cancel: vi.fn(async (piId: string) => {
        const existing = stripePaymentIntentsById.get(piId);
        if (!existing) {
          throw new Error(`No such payment_intent: ${piId}`);
        }
        const cancelled = { ...existing, status: 'canceled' };
        stripePaymentIntentsById.set(piId, cancelled);
        return cloneDeep(cancelled);
      }),
    },
    refunds: {
      create: vi.fn(async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
        const idemKey = options?.idempotencyKey;
        if (idemKey && stripeIdempotencyCache.has(idemKey)) {
          return cloneDeep(stripeIdempotencyCache.get(idemKey)!);
        }
        const refundObj = {
          id: `re_mock_${stripeIdempotencyCache.size + 1}`,
          object: 'refund',
          payment_intent: params.payment_intent,
          amount: params.amount ?? 12990,
          status: 'succeeded',
          reason: params.reason ?? 'requested_by_customer',
        };
        if (idemKey) {
          stripeIdempotencyCache.set(idemKey, refundObj);
        }
        return cloneDeep(refundObj);
      }),
    },
    charges: {
      retrieve: vi.fn(async (chargeId: string) => ({
        id: chargeId,
        object: 'charge',
        payment_intent: 'pi_disputed_1',
        disputed: true,
        metadata: {},
      })),
    },
    webhooks: {
      constructEvent: vi.fn((rawBody: string, sig: string, secret: string) => {
        if (!sig || !secret || sig === 'invalid_sig') {
          throw new Error('Invalid Stripe webhook signature');
        }
        return JSON.parse(rawBody);
      }),
    },
  };

  return {
    inMemoryStore,
    resetInMemoryFirestore,
    getCollectionBucket,
    cloneDeep,
    mockAdminDB,
    stripePaymentIntentsById,
    stripeIdempotencyCache,
    mockStripe,
  };
});

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: mockAdminDB,
}));

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => mockStripe,
  getStripeWebhookSecret: () => 'whsec_test_deterministic_secret',
}));

import * as sendcloudClient from '@/lib/sendcloud/client';
import { POST as createPaymentIntentPOST } from '@/app/api/checkout/create-payment-intent/route';
import { POST as stripeWebhookPOST } from '@/app/api/webhooks/stripe/route';
import {
  DisputeActiveRefundBlockedError,
  initiateOrderRefund,
} from '@/lib/payments/refunds-and-disputes';

// ============================================================================
// HELPERS DE FIXTURES PARA PEDIDOS, PRODUCTOS Y WEBHOOKS
// ============================================================================

function seedProduct(productId: string, stock: number, reservedStock: number): void {
  const products = getCollectionBucket('products');
  products[productId] = {
    id: productId,
    name: 'CoreReset Pro Biomodulator',
    price: 129.9,
    stock,
    reservedStock,
  };
}

function seedOrder(overrides: Partial<OrderDocument> & { id: string; status: OrderStatus }): OrderDocument {
  const now = Timestamp.now();
  const futureExpiry = Timestamp.fromMillis(Date.now() + 15 * 60 * 1000);

  const baseOrder: OrderDocument = {
    id: overrides.id,
    status: overrides.status,
    userId: overrides.userId ?? 'user_test_01',
    uid: overrides.userId ?? 'user_test_01',
    customer: {
      email: 'comprador@corereset.es',
      fullName: 'Elena Vázquez',
      phone: '+34600112233',
    },
    shippingAddress: {
      fullName: 'Elena Vázquez',
      line1: 'Calle Serrano 45',
      city: 'Madrid',
      postalCode: '28001',
      country: 'ES',
      phone: '+34600112233',
    },
    billingAddress: null,
    items: overrides.items ?? [
      {
        productId: 'prod_core_01',
        name: 'CoreReset Pro Biomodulator',
        quantity: 2,
        unitPriceCents: 6495,
        unitPrice: 64.95,
        subtotalCents: 12990,
        weightGrams: 500,
      },
    ],
    pricing: {
      subtotalCents: 12990,
      shippingCostCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 12990,
      currency: 'eur',
    },
    totalCents: 12990,
    total: 129.9,
    totalAmount: 129.9,
    currency: 'eur',
    stockReserved: overrides.stockReserved ?? true,
    stockDeducted: overrides.stockDeducted ?? true,
    expiresAt: overrides.expiresAt ?? futureExpiry,
    reservationExpiresAt: overrides.reservationExpiresAt ?? futureExpiry,
    stripePaymentIntentId: overrides.stripePaymentIntentId ?? null,
    stripeCheckoutSessionId: overrides.stripeCheckoutSessionId ?? null,
    paymentMethodType: overrides.paymentMethodType ?? 'card',
    lastStripeEventCreated: overrides.lastStripeEventCreated ?? null,
    lastStripeEventId: overrides.lastStripeEventId ?? null,
    sendcloudParcelId: overrides.sendcloudParcelId ?? null,
    trackingNumber: overrides.trackingNumber ?? null,
    trackingUrl: overrides.trackingUrl ?? null,
    labelUrl: overrides.labelUrl ?? null,
    carrier: overrides.carrier ?? null,
    logisticsStatus: overrides.logisticsStatus ?? null,
    disputeFreeze: overrides.disputeFreeze ?? false,
    fraudHold: overrides.fraudHold ?? false,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  };

  const ordersBucket = getCollectionBucket('orders');
  ordersBucket[baseOrder.id] = cloneDeep(baseOrder) as unknown as Record<string, unknown>;
  return baseOrder;
}

function getOrderFromStore(orderId: string): OrderDocument {
  const raw = getCollectionBucket('orders')[orderId];
  if (!raw) {
    throw new Error(`Order '${orderId}' not found in test store`);
  }
  return cloneDeep(raw) as unknown as OrderDocument;
}

function getStateHistoryFromStore(orderId: string): Array<Record<string, unknown>> {
  const bucket = getCollectionBucket(`orders/${orderId}/state_history`);
  return Object.values(bucket);
}

function buildStripeWebhookRequest(eventPayload: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost:3000/api/webhooks/stripe', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'stripe-signature': 't=1700000000,v1=valid_signature_mock',
    },
    body: JSON.stringify(eventPayload),
  });
}

// ============================================================================
// SUITE DE TESTS DE LOS INVARIANTES CRÍTICOS
// ============================================================================

describe('Payment & Fulfillment Chaos Engineering Suite (Módulos 1 a 6)', () => {
  beforeEach(() => {
    resetInMemoryFirestore();
    stripePaymentIntentsById.clear();
    stripeIdempotencyCache.clear();
    vi.clearAllMocks();

    process.env.STRIPE_SECRET_KEY = 'sk_test_deterministic';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_deterministic_secret';
    process.env.SENDCLOUD_PUBLIC_KEY = 'sc_pub_test';
    process.env.SENDCLOUD_SECRET_KEY = 'sc_sec_test';
  });

  // --------------------------------------------------------------------------
  // 1. TEST DE WEBHOOKS FUERA DE ORDEN (OUT-OF-ORDER)
  // --------------------------------------------------------------------------
  it('1. Webhooks Fuera de Orden (Out-of-Order): procesa payment_intent.succeeded (t=200) y descarta payment_intent.payment_failed rezagado (t=150) manteniendo PAID_VERIFIED / SHIPPED con ignoredOutOfOrder: true', async () => {
    const orderId = 'ord_out_of_order_01';
    const piId = 'pi_out_of_order_01';

    seedProduct('prod_core_01', 8, 2);
    seedOrder({
      id: orderId,
      status: 'STOCK_RESERVED',
      stripePaymentIntentId: piId,
    });

    // Evitamos que el disparo automático a Sendcloud cambie el estado a SHIPPED
    // para verificar con precisión quirúrgica que permanece en PAID_VERIFIED.
    const fulfillSpy = vi
      .spyOn(sendcloudClient, 'fulfillOrderWithSendcloud')
      .mockResolvedValue({
        success: true,
        orderId,
        status: 'PAID_VERIFIED',
        sendcloudParcelId: null,
        trackingNumber: null,
        trackingUrl: null,
        labelUrl: null,
        deferredByGracePeriod: true,
        needsFulfillmentRetry: false,
        errorMessage: null,
      });

    // Paso 1: Llega primero `payment_intent.succeeded` con timestamp t = 200
    const succeededReq = buildStripeWebhookRequest({
      id: 'evt_succeeded_t200',
      type: 'payment_intent.succeeded',
      created: 200,
      data: {
        object: {
          id: piId,
          object: 'payment_intent',
          status: 'succeeded',
          metadata: { orderId, userId: 'user_test_01' },
        },
      },
    });

    const succeededRes = await stripeWebhookPOST(succeededReq);
    const succeededJson = await succeededRes.json();

    expect(succeededRes.status).toBe(200);
    expect(succeededJson.outcome).toBe('PAID_VERIFIED_AND_QUEUED');

    const orderAfterSucceeded = getOrderFromStore(orderId);
    expect(orderAfterSucceeded.status).toBe('PAID_VERIFIED');
    expect(orderAfterSucceeded.lastStripeEventCreated).toBe(200);
    expect(fulfillSpy).toHaveBeenCalledTimes(1);

    // Paso 2: 500ms después llega el webhook antiguo `payment_intent.payment_failed` con timestamp t = 150
    await new Promise((resolve) => setTimeout(resolve, 50));

    const lateFailedReq = buildStripeWebhookRequest({
      id: 'evt_failed_t150_late',
      type: 'payment_intent.payment_failed',
      created: 150,
      data: {
        object: {
          id: piId,
          object: 'payment_intent',
          status: 'requires_payment_method',
          metadata: { orderId, userId: 'user_test_01' },
          last_payment_error: {
            code: 'card_declined',
            decline_code: 'insufficient_funds',
            message: 'Your card has insufficient funds.',
          },
        },
      },
    });

    const lateFailedRes = await stripeWebhookPOST(lateFailedReq);
    const lateFailedJson = await lateFailedRes.json();

    expect(lateFailedRes.status).toBe(200);
    expect(lateFailedJson.ignoredOutOfOrder).toBe(true);
    expect(lateFailedJson.outcome).toBe('IGNORED_OUT_OF_ORDER_FAILURE_ON_PAID_VERIFIED');

    // Invariante: El pedido permanece intacto en `PAID_VERIFIED` y conserva `lastStripeEventCreated = 200`
    const orderAfterLateFailure = getOrderFromStore(orderId);
    expect(orderAfterLateFailure.status).toBe('PAID_VERIFIED');
    expect(orderAfterLateFailure.lastStripeEventCreated).toBe(200);
  });

  // --------------------------------------------------------------------------
  // 2. TEST DE DOBLE CLIC / IDEMPOTENCIA (ESCENARIO E4)
  // --------------------------------------------------------------------------
  it('2. Doble Clic / Idempotencia (Escenario E4): dos llamadas concurrentes a POST /api/checkout/create-payment-intent reutilizan el mismo PaymentIntent e idempotencyKey sin duplicar cargos', async () => {
    const orderId = 'ord_double_click_e4';
    seedProduct('prod_core_01', 10, 2);
    seedOrder({
      id: orderId,
      status: 'STOCK_RESERVED',
      stripePaymentIntentId: null,
    });

    const makeRequest = () =>
      new NextRequest('http://localhost:3000/api/checkout/create-payment-intent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orderId,
          // Intento malicioso de inyectar un precio falso desde el cliente (debe ser ignorado)
          amount: 100,
          totalAmount: 1.0,
        }),
      });

    // Disparamos dos llamadas concurrentes (simulando doble clic en el botón de pagar)
    const [res1, res2] = await Promise.all([
      createPaymentIntentPOST(makeRequest()),
      createPaymentIntentPOST(makeRequest()),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const [body1, body2] = await Promise.all([res1.json(), res2.json()]);

    // Ambas respuestas devuelven exactamente el mismo PaymentIntent y clientSecret
    expect(body1.paymentIntentId).toBe(body2.paymentIntentId);
    expect(body1.clientSecret).toBe(body2.clientSecret);
    // Verifica que el importe sea el autoritativo de Firestore (12990 céntimos) y jamás el del frontend
    expect(body1.amountCents).toBe(12990);
    expect(body2.amountCents).toBe(12990);

    // En Stripe solo existe 1 único PaymentIntent creado con la clave determinista `create_pi_${orderId}`
    expect(stripePaymentIntentsById.size).toBe(1);
    for (const [, callArgs] of mockStripe.paymentIntents.create.mock.calls) {
      expect(callArgs).toEqual({ idempotencyKey: `create_pi_${orderId}` });
    }

    // Tercera llamada secuencial (con `stripePaymentIntentId` ya persistido en el documento):
    // Verifica que llama a `stripe.paymentIntents.retrieve` y NO a `create`
    const createCallsBeforeThird = mockStripe.paymentIntents.create.mock.calls.length;
    const res3 = await createPaymentIntentPOST(makeRequest());
    const body3 = await res3.json();

    expect(res3.status).toBe(200);
    expect(body3.paymentIntentId).toBe(body1.paymentIntentId);
    expect(body3.reusedExistingPaymentIntent).toBe(true);
    expect(mockStripe.paymentIntents.create.mock.calls.length).toBe(createCallsBeforeThird);
    expect(mockStripe.paymentIntents.retrieve).toHaveBeenCalledWith(body1.paymentIntentId);
  });

  // --------------------------------------------------------------------------
  // 3. TEST DE PAGO TARDÍO SOBRE PEDIDO EXPIRADO SIN STOCK (ESCENARIO E5)
  // --------------------------------------------------------------------------
  it('3. Pago Tardío sobre Pedido Expirado SIN Stock (Escenario E5): transiciona por COMPENSATING_REFUND_REQUIRED, ejecuta stripe.refunds.create con auto_refund_<piId> y termina en REFUNDED sin llamar jamás a Sendcloud', async () => {
    const orderId = 'ord_expired_no_stock_e5';
    const piId = 'pi_late_payment_e5';

    // El cronjob ya había expirado la reserva y otro comprador agotó el último ítem (stock = 0)
    seedProduct('prod_core_01', 0, 0);
    seedOrder({
      id: orderId,
      status: 'EXPIRED',
      stockReserved: false,
      stockDeducted: false,
      stripePaymentIntentId: piId,
    });

    const fulfillSpy = vi.spyOn(sendcloudClient, 'fulfillOrderWithSendcloud');
    const createParcelSpy = vi.spyOn(sendcloudClient, 'createSendcloudParcel');

    const lateSuccessReq = buildStripeWebhookRequest({
      id: 'evt_late_succeeded_e5',
      type: 'payment_intent.succeeded',
      created: 500,
      data: {
        object: {
          id: piId,
          object: 'payment_intent',
          status: 'succeeded',
          metadata: { orderId, userId: 'user_test_01' },
        },
      },
    });

    const response = await stripeWebhookPOST(lateSuccessReq);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.outcome).toBe('COMPENSATING_REFUND_COMPLETED');
    expect(json.refundId).toBeDefined();

    // 1. Verifica que pasó primero por COMPENSATING_REFUND_REQUIRED y terminó en REFUNDED
    const finalOrder = getOrderFromStore(orderId);
    expect(finalOrder.status).toBe('REFUNDED');

    const historyEntries = getStateHistoryFromStore(orderId);
    const transitions = historyEntries.map((h) => `${h.fromStatus}->${h.toStatus}`);
    expect(transitions).toContain('EXPIRED->COMPENSATING_REFUND_REQUIRED');
    expect(transitions).toContain('COMPENSATING_REFUND_REQUIRED->REFUNDED');

    // 2. Verifica que se llamó a `stripe.refunds.create` con `idempotencyKey: "auto_refund_" + piId`
    expect(mockStripe.refunds.create).toHaveBeenCalledTimes(1);
    expect(mockStripe.refunds.create).toHaveBeenCalledWith(
      {
        payment_intent: piId,
        reason: 'duplicate',
      },
      {
        idempotencyKey: `auto_refund_${piId}`,
      }
    );

    // 3. Prohibido llamar a Sendcloud bajo ningún concepto
    expect(fulfillSpy).not.toHaveBeenCalled();
    expect(createParcelSpy).not.toHaveBeenCalled();
  });

  // --------------------------------------------------------------------------
  // 4. TEST DE PAGO ASÍNCRONO SEPA FALLIDO (ESCENARIO D2)
  // --------------------------------------------------------------------------
  it('4. Pago Asíncrono SEPA Fallido (Escenario D2): payment_intent.processing bloquea canFulfillOrder hacia Sendcloud y checkout.session.async_payment_failed libera el stock reservado', async () => {
    const orderId = 'ord_sepa_async_d2';
    const piId = 'pi_sepa_async_d2';
    const sessionId = 'cs_sepa_async_d2';

    // Producto inicialmente con 5 unidades disponibles y 2 unidades reservadas por este pedido
    seedProduct('prod_core_01', 5, 2);
    seedOrder({
      id: orderId,
      status: 'STOCK_RESERVED',
      stockReserved: true,
      stockDeducted: true,
      stripePaymentIntentId: piId,
      stripeCheckoutSessionId: sessionId,
      paymentMethodType: 'sepa_debit',
    });

    const createParcelSpy = vi.spyOn(sendcloudClient, 'createSendcloudParcel');

    // Paso 1: Llega `payment_intent.processing` (compensación bancaria SEPA en curso)
    const processingReq = buildStripeWebhookRequest({
      id: 'evt_sepa_processing_01',
      type: 'payment_intent.processing',
      created: 300,
      data: {
        object: {
          id: piId,
          object: 'payment_intent',
          status: 'processing',
          metadata: { orderId, userId: 'user_test_01' },
        },
      },
    });

    const procRes = await stripeWebhookPOST(processingReq);
    expect(procRes.status).toBe(200);

    const orderInProcessing = getOrderFromStore(orderId);
    expect(orderInProcessing.status).toBe('PAYMENT_PROCESSING');

    // Verifica que la barrera `canFulfillOrder` y `fulfillOrderWithSendcloud` bloquean el envío en `PAYMENT_PROCESSING`
    const fulfillmentCheck = sendcloudClient.canFulfillOrder(orderInProcessing);
    expect(fulfillmentCheck.allowed).toBe(false);
    expect(fulfillmentCheck.reason).toContain('PAID_VERIFIED');
    expect(createParcelSpy).not.toHaveBeenCalled();

    // Paso 2: Días después el banco rechaza el adeudo SEPA -> `checkout.session.async_payment_failed`
    const asyncFailedReq = buildStripeWebhookRequest({
      id: 'evt_sepa_async_failed_02',
      type: 'checkout.session.async_payment_failed',
      created: 400,
      data: {
        object: {
          id: sessionId,
          object: 'checkout.session',
          payment_intent: piId,
          client_reference_id: orderId,
          metadata: { orderId, userId: 'user_test_01' },
        },
      },
    });

    const failRes = await stripeWebhookPOST(asyncFailedReq);
    const failJson = await failRes.json();

    expect(failRes.status).toBe(200);
    expect(failJson.outcome).toBe('TRANSITIONED_TO_PAYMENT_FAILED');

    // Verifica que el pedido pasó a `PAYMENT_FAILED` y liberó las 2 unidades de stock al inventario (5 + 2 = 7, reservedStock = 0)
    const orderAfterFailure = getOrderFromStore(orderId);
    expect(orderAfterFailure.status).toBe('PAYMENT_FAILED');
    expect(orderAfterFailure.stockReserved).toBe(false);

    const productAfterFailure = getCollectionBucket('products')['prod_core_01'];
    expect(productAfterFailure.stock).toBe(7);
    expect(productAfterFailure.reservedStock).toBe(0);
    expect(createParcelSpy).not.toHaveBeenCalled();
  });

  // --------------------------------------------------------------------------
  // 5. TEST DE DISPUTA CON FRENO DE EMERGENCIA EN SENDCLOUD (ESCENARIOS C1 y D3)
  // --------------------------------------------------------------------------
  it('5. Disputa con Freno de Emergencia en Sendcloud (Escenarios C1 y D3): pedido en SHIPPED recibe charge.dispute.created -> pasa a DISPUTED_FREEZE, invoca POST /parcels/{id}/cancel y bloquea initiateOrderRefund con DisputeActiveRefundBlockedError', async () => {
    const orderId = 'ord_dispute_brake_c1_d3';
    const piId = 'pi_disputed_1';
    const parcelId = 998877;

    seedProduct('prod_core_01', 10, 0);
    seedOrder({
      id: orderId,
      status: 'SHIPPED',
      stripePaymentIntentId: piId,
      sendcloudParcelId: parcelId,
      trackingNumber: 'SC-TRACK-998877',
      logisticsStatus: 'announced', // Etiqueta creada pero aún NO entregada al transportista
      disputeFreeze: false,
    });

    // Mock determinista de `fetch` para capturar la llamada HTTP al endpoint de cancelación de Sendcloud
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'cancelled',
          message: 'Parcel has been cancelled',
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    );

    // Paso 1: Entra el webhook `charge.dispute.created` desde Stripe
    const disputeReq = buildStripeWebhookRequest({
      id: 'evt_dispute_created_d3',
      type: 'charge.dispute.created',
      created: 600,
      data: {
        object: {
          id: 'dp_chargeback_01',
          object: 'dispute',
          charge: 'ch_disputed_01',
          payment_intent: piId,
          amount: 12990,
          reason: 'fraudulent',
          metadata: { orderId },
        },
      },
    });

    const disputeRes = await stripeWebhookPOST(disputeReq);
    const disputeJson = await disputeRes.json();

    expect(disputeRes.status).toBe(200);
    expect(disputeJson.outcome).toBe('DISPUTED_FREEZE_APPLIED');
    expect(disputeJson.sendcloudParcelCancelled).toBe(true);

    // Verifica que el pedido quedó congelado en `DISPUTED_FREEZE` y su estado logístico pasó a `cancelled`
    const frozenOrder = getOrderFromStore(orderId);
    expect(frozenOrder.status).toBe('DISPUTED_FREEZE');
    expect(frozenOrder.disputeFreeze).toBe(true);
    expect(frozenOrder.logisticsStatus).toBe('cancelled');

    // Verifica que se invocó el endpoint de cancelación de Sendcloud (`POST /api/v2/parcels/998877/cancel`)
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://panel.sendcloud.sc/api/v2/parcels/${parcelId}/cancel`
    );
    expect((fetchMock.mock.calls[0][1] as RequestInit)?.method).toBe('POST');

    // Verifica que se creó una alerta crítica en `admin_alerts`
    const alerts = Object.values(getCollectionBucket('admin_alerts'));
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts[0].type).toBe('DISPUTE_EMERGENCY_FREEZE');
    expect(alerts[0].parcelCancellationSucceeded).toBe(true);

    // Paso 2 (Caso C1): Si un administrador intenta ejecutar `initiateOrderRefund`, lanza `DisputeActiveRefundBlockedError`
    await expect(initiateOrderRefund(orderId)).rejects.toThrowError(
      DisputeActiveRefundBlockedError
    );
    await expect(initiateOrderRefund(orderId)).rejects.toThrow(
      'No se puede reembolsar un cargo con disputa abierta; debe resolverse en el centro de disputas'
    );
    expect(mockStripe.refunds.create).not.toHaveBeenCalled();

    fetchMock.mockRestore();
  });

  // --------------------------------------------------------------------------
  // 6. TEST DE REEMBOLSO REBOTADO (CASOS C2 y C4: expired_or_canceled_card)
  // --------------------------------------------------------------------------
  it('6. Reembolso Fallido a Tarjeta Cancelada (Casos C2 y C4): refund.failed con expired_or_canceled_card transiciona a REFUND_FAILED y genera alerta administrativa IBAN en admin_alerts', async () => {
    const orderId = 'ord_refund_failed_c2';
    const piId = 'pi_refund_failed_c2';

    seedProduct('prod_core_01', 10, 0);
    seedOrder({
      id: orderId,
      status: 'REFUND_PENDING',
      stripePaymentIntentId: piId,
    });

    const refundFailedReq = buildStripeWebhookRequest({
      id: 'evt_refund_failed_c2',
      type: 'refund.failed',
      created: 700,
      data: {
        object: {
          id: 're_bounced_01',
          object: 'refund',
          payment_intent: piId,
          amount: 12990,
          status: 'failed',
          failure_reason: 'expired_or_canceled_card',
          metadata: { orderId },
        },
      },
    });

    const res = await stripeWebhookPOST(refundFailedReq);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.outcome).toBe('REFUND_FAILED_EXPIRED_OR_CANCELED_CARD');

    const updatedOrder = getOrderFromStore(orderId);
    expect(updatedOrder.status).toBe('REFUND_FAILED');
    expect(updatedOrder.refundFailureReason).toBe('expired_or_canceled_card');

    const alerts = Object.values(getCollectionBucket('admin_alerts'));
    expect(alerts.length).toBe(1);
    expect(alerts[0].type).toBe('REFUND_FAILED_MANUAL_IBAN_REQUIRED');
    expect(alerts[0].requiredAction).toBe('MANUAL_IBAN_TRANSFER_TO_CUSTOMER');
  });
});
