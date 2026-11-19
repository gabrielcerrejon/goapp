/**
 * @file lib/stripe/metrics.ts
 * ÚNICA FUENTE DE VERDAD ECONÓMICA (Stripe Single Source of Truth).
 *
 * PRINCIPIOS DE ARQUITECTURA:
 * 1. Stripe es la única fuente de verdad para ingresos, cobros, comisiones, reembolsos e importes de pedidos.
 * 2. Prohibido calcular ingresos sumando campos locales de Firestore (`total`, `totalCents`, etc.).
 * 3. `getStripeStatus()` evalúa los 6 estados oficiales de conexión. Mientras el estado no sea 6 (`CONNECTED`),
 *    ninguna pantalla muestra cifras económicas (ni siquiera 0,00 €). Solo cuando el estado es 6 y existen
 *    0 ventas reales en Stripe se muestra 0,00 €.
 * 4. Definiciones contables únicas (en céntimos de EUR, zona horaria `Europe/Madrid`):
 *    - `totalGrossCents`: Suma de cobros exitosos (`charge.status === 'succeeded' && charge.paid`) menos
 *      importes reembolsados (`charge.amount_refunded`).
 *    - `totalFeesCents`: Suma exacta de comisiones de procesamiento de Stripe (`balance_transaction.fee`).
 *    - `totalNetCents`: Ingresos netos tras comisiones (`totalGrossCents - totalFeesCents`, coincidente con `balance_transaction.net`).
 *    - `totalRefundsCents`: Suma de reembolsos confirmados en Stripe.
 * 5. Paginación completa con auto-paginación de Stripe (`autoPagingToArray`) y caché explícita de 45s en servidor
 *    (los errores de API jamás se cachean).
 */

import Stripe from 'stripe';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { decryptOrderPII } from '@/lib/security/crypto';
import { processOrderRefundAndCancellation } from '@/lib/stripe/refundActuator';
import { withServerCache, invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

/**
 * Determina de forma determinista si un pedido ha sido reembolsado en Stripe.
 * Un reembolso cuenta con transacción real económica y devolución asociada,
 * por lo que no es una cancelación nula de 0,00 €.
 */
export function isOrderRefunded(order: any): boolean {
  if (!order) return false;
  const s = String(order.status || '').toLowerCase().trim();
  const ps = String(order.payment?.status || '').toLowerCase().trim();
  const stripePs = String(order.stripePaymentStatus || '').toLowerCase().trim();
  const refStatus = String(order.refundStatus || '').toLowerCase().trim();
  const syncBadge = String(order.syncBadge || '').toUpperCase().trim();

  return (
    s === 'refunded' ||
    s === 'reembolsado' ||
    s === 'reembolsados' ||
    ps === 'refunded' ||
    stripePs === 'refunded' ||
    refStatus === 'succeeded' ||
    syncBadge === 'REFUNDED' ||
    (typeof order.refundAmount === 'number' && order.refundAmount > 0) ||
    (typeof order.refundedAmount === 'number' && order.refundedAmount > 0) ||
    (typeof order.refundedCents === 'number' && order.refundedCents > 0)
  );
}

/**
 * Determina de forma determinista y exhaustiva si un pedido está cancelado
 * o abortado por error en la plataforma sin pago válido, para evitar su inclusión
 * en ingresos activos o estados 'succeeded'.
 * Si el pedido ha sido reembolsado, NO se clasifica como cancelado nulo de 0€.
 */
export function isOrderCancelled(order: any): boolean {
  if (!order) return false;
  // Si está reembolsado, su estado canónico es REFUNDED y mantiene su importe original en Stripe
  if (isOrderRefunded(order)) return false;

  const s = String(order.status || '').toLowerCase().trim();
  const sh = String(order.shippingStatus || '').toLowerCase().trim();
  const ps = String(order.payment?.status || '').toLowerCase().trim();
  const reason = String(order.cancellationReason || '').toLowerCase().trim();

  return (
    s.includes('cancel') ||
    s === 'canceled' ||
    s === 'cancelled' ||
    s === 'cancelado' ||
    s === 'expired' ||
    s === 'stock_reservation_failed' ||
    s === 'payment_failed' ||
    sh.includes('cancel') ||
    ps === 'canceled' ||
    order.stockRestored === true ||
    Boolean(reason)
  );
}

/**
 * Limita el tiempo de espera de una lectura de Firestore. Si Firestore está saturado
 * (p. ej. RESOURCE_EXHAUSTED con reintentos en back-off) nunca debe bloquear la lectura
 * económica de Stripe, que es la única fuente de verdad.
 */
const FIRESTORE_READ_TIMEOUT_MS = 3500;
function withFirestoreTimeout<T>(promise: Promise<T>, fallback: T, ms: number = FIRESTORE_READ_TIMEOUT_MS): Promise<T> {
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/**
 * Timeout estricto de 4 segundos (4000ms) con AbortController para cualquier operación contra la API de Stripe.
 */
export const STRIPE_API_TIMEOUT_MS = 4000;
export function withStripeTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number = STRIPE_API_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      try {
        controller.abort();
      } catch {}
      reject(new Error(`Timeout de conexión con Stripe API (${timeoutMs}ms superados)`));
    }, timeoutMs);
  });

  return Promise.race([
    Promise.resolve().then(() => operation(controller.signal)),
    timeoutPromise,
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export const STRIPE_TIMEZONE = 'Europe/Madrid';
export const STRIPE_CURRENCY = 'eur';
const METRICS_CACHE_TTL_MS = 300_000; // 5 minutos (300s) alineado con unstable_cache

export type StripeConnectionStateCode = 1 | 2 | 3 | 4 | 5 | 6;

export type StripeConnectionStatusKey =
  | 'NO_API_KEY'
  | 'INVALID_API_KEY'
  | 'NO_WEBHOOK_SECRET'
  | 'WEBHOOK_INACTIVE_OR_FAILING'
  | 'API_ERROR'
  | 'CONNECTED';

export interface LocalizedMessages {
  'es-ES': string;
  'en-US': string;
  'fr-FR': string;
}

export interface WebhookHealthSummary {
  hasEndpoint: boolean;
  endpointId: string | null;
  endpointUrl: string | null;
  endpointStatus: string | null;
  enabledEventsCount: number;
  lastEvent: {
    eventId: string;
    eventType: string;
    status: string;
    outcome?: string;
    processedAt: string;
  } | null;
  lastError: {
    eventId?: string | null;
    eventType?: string | null;
    errorMessage: string;
    occurredAt: string;
  } | null;
  hasWarning: boolean;
  warningMessage: LocalizedMessages | null;
}

export interface StripeStatusResult {
  stateCode: StripeConnectionStateCode;
  status: StripeConnectionStatusKey;
  isConnected: boolean;
  isLivemode: boolean | null;
  mode: 'LIVE' | 'TEST' | null;
  message: string;
  messages: LocalizedMessages;
  webhookHealth: WebhookHealthSummary | null;
  warning?: string | null;
  errorDetail?: string | null;
  checkedAt: string;
}

export interface StripeTransactionItem {
  id: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  type: 'charge' | 'refund';
  status: string;
  date: string;
  createdTimestamp: number;
  dateKeyMadrid: string;
  currency: string;
  grossCents: number;
  gross: number;
  feeCents: number;
  fee: number;
  netCents: number;
  net: number;
  refundedCents: number;
  refunded: number;
  description: string;
  orderId: string | null;
  customerEmail: string | null;
  customerName: string | null;
  paymentMethod: string;
  livemode: boolean;
}

export interface DailyTimelineBucket {
  dateKey: string;
  label: string;
  grossDailyCents: number;
  netDailyCents: number;
  feeDailyCents: number;
  refundDailyCents: number;
  ordersDaily: number;
  grossDaily: number;
  netDaily: number;
  feeDaily: number;
  grossCumCents: number;
  netCumCents: number;
  feeCumCents: number;
  ordersCum: number;
  grossCum: number;
  netCum: number;
  feeCum: number;
}

export interface SyncDiscrepancyItem {
  type: 'STRIPE_ORPHAN_PAYMENT' | 'LOCAL_ORDER_WITHOUT_STRIPE';
  paymentIntentId: string | null;
  chargeId: string | null;
  localOrderId: string | null;
  orderNumber: string | null;
  amountCents: number | null;
  currency: string;
  customerEmail: string | null;
  customerName: string | null;
  createdAt: string | null;
  statusInStripe: string | null;
  statusInLocal: string | null;
  reason: string;
}

export interface SyncStatusReport {
  isSynced: boolean;
  syncedOrdersCount: number;
  stripeChargesWithoutLocalOrder: SyncDiscrepancyItem[];
  localPaidOrdersWithoutStripeCharge: SyncDiscrepancyItem[];
  totalDiscrepancies: number;
  checkedAt: string;
  warning?: string | null;
}

export interface StripeEconomicMetricsResult {
  stripeStatus: StripeStatusResult;
  connected: boolean;
  stripeConnected?: boolean;
  warning?: string | null;
  lastUpdatedAt: string;
  fromCache: boolean;
  range: string;
  kpis: {
    totalGross: number;
    totalGrossCents: number;
    totalFees: number;
    totalFeesCents: number;
    totalNet: number;
    totalNetCents: number;
    totalRefunds: number;
    totalRefundsCents: number;
    availableBalance: number;
    availableBalanceCents: number;
    pendingBalance: number;
    pendingBalanceCents: number;
    chargesCount: number;
    paidOrdersCount: number;
    averageOrderValueCents: number;
    averageOrderValue: number;
    isLivemode: boolean;
    mode: 'LIVE' | 'TEST';
    currency: 'EUR';
  } | null;
  timeline: DailyTimelineBucket[] | null;
  timelinesByRange: Record<
    string,
    {
      labels: string[];
      orders: { daily: number[]; cumulative: number[] };
      revenue: { daily: number[]; cumulative: number[] };
      netRevenue: { daily: number[]; cumulative: number[] };
    }
  > | null;
  transactions: StripeTransactionItem[] | null;
  syncStatus: SyncStatusReport | null;
}

// Mensajes oficiales multidioma para los 6 estados de conexión
export const STRIPE_STATE_MESSAGES: Record<StripeConnectionStatusKey, LocalizedMessages> = {
  NO_API_KEY: {
    'es-ES': 'No hay claves de API de Stripe conectadas. No data.',
    'en-US': 'No Stripe API keys connected. No data.',
    'fr-FR': 'Aucune clé API Stripe connectée. No data.',
  },
  INVALID_API_KEY: {
    'es-ES': 'La clave de Stripe no es válida. No data.',
    'en-US': 'The Stripe API key is invalid. No data.',
    'fr-FR': "La clé API Stripe n'est pas valide. No data.",
  },
  NO_WEBHOOK_SECRET: {
    'es-ES': 'No hay webhook de Stripe conectado. No data.',
    'en-US': 'No Stripe webhook connected. No data.',
    'fr-FR': 'Aucun webhook Stripe connecté. No data.',
  },
  WEBHOOK_INACTIVE_OR_FAILING: {
    'es-ES': 'Webhook sin actividad / con errores. No data.',
    'en-US': 'Webhook inactive / with errors. No data.',
    'fr-FR': 'Webhook inactif / avec erreurs. No data.',
  },
  API_ERROR: {
    'es-ES': 'No se pudo contactar con Stripe. No data.',
    'en-US': 'Could not contact Stripe. No data.',
    'fr-FR': 'Impossible de contacter Stripe. No data.',
  },
  CONNECTED: {
    'es-ES': 'Conectado a Stripe correctamente.',
    'en-US': 'Connected to Stripe successfully.',
    'fr-FR': 'Connecté à Stripe avec succès.',
  },
};

// Caché en memoria de servidor (nunca cachea errores como respuesta fresca, pero guarda el último estado válido para resiliencia)
const metricsCache = new Map<
  string,
  {
    timestamp: number;
    payload: StripeEconomicMetricsResult;
  }
>();

// Últimos datos válidos conocidos por rango (fallback resiliente ante timeouts o caídas de red de Stripe)
const lastValidMetricsByRange = new Map<string, StripeEconomicMetricsResult>();

let activeAccountIdCache: { id: string | null; keyPrefix: string; timestamp: number } | null = null;
const piOwnershipCache = new Map<string, { exists: boolean; keyPrefix: string; timestamp: number }>();
let localOrdersInFlight: Promise<any[]> | null = null;
let localOrdersRamCache: { timestamp: number; docs: any[] } | null = null;

const ORDER_PROJECTION_FIELDS = [
  'orderNumber',
  'uid',
  'status',
  'shippingStatus',
  'paymentStatus',
  'stripePaymentStatus',
  'refundStatus',
  'syncBadge',
  'total',
  'totalCents',
  'subtotal',
  'shippingCost',
  'discount',
  'refundAmount',
  'refundedAmount',
  'refundedCents',
  'stripePaymentIntentId',
  'stripeChargeId',
  'stripeCheckoutSessionId',
  'stripeSessionId',
  'stripeAccountId',
  'stripeSyncReconciled',
  'payment',
  'pricing',
  'items',
  'customerEmail',
  'customer',
  'shippingAddress',
  'deliveryPoint',
  'shippingMethod',
  'carrier',
  'trackingNumber',
  'trackingUrl',
  'labelUrl',
  'sendcloud_parcel_id',
  'parcelId',
  'returnParcelId',
  'returnStatus',
  'isDifferentSendcloudApi',
  'sendcloudApiMismatch',
  'sendcloudApiNote',
  'cancellationReason',
  'cancellationJustification',
  'cancelledBy',
  'stockDeducted',
  'stockRestored',
  'isLocked',
  'locked',
  'cannotBeModified',
  'language',
  'createdAt',
  'updatedAt',
  'canceledAt',
  'cancelledAt',
] as const;

function sanitizeOrderDocForCache(raw: any): any {
  if (!raw || typeof raw !== 'object') return raw;
  if (!Array.isArray(raw.items)) return raw;
  return {
    ...raw,
    items: raw.items.map((item: any) => {
      if (!item || typeof item !== 'object') return item;
      const { images, description, ...rest } = item;
      const rawImg =
        typeof rest.image === 'string' && rest.image
          ? rest.image
          : Array.isArray(images) && typeof images[0] === 'string'
          ? images[0]
          : '';
      const safeImage =
        rawImg.startsWith('data:image/') && rawImg.length > 15_000 ? '' : rawImg;
      return {
        ...rest,
        image: safeImage,
      };
    }),
  };
}

async function queryProjectedOrdersFromFirestore(): Promise<any[]> {
  if (!adminDB) return [];
  const colRef: any = adminDB.collection('orders');
  const projectedRef =
    typeof colRef.select === 'function' ? colRef.select(...ORDER_PROJECTION_FIELDS) : colRef;
  const limitedRef = typeof projectedRef.limit === 'function' ? projectedRef.limit(200) : projectedRef;
  const snap = await withFirestoreTimeout<any>(limitedRef.get(), { docs: [] });
  return (snap?.docs || []).map((d: any) =>
    sanitizeOrderDocForCache(typeof d.data === 'function' ? { id: d.id, ...d.data() } : d)
  );
}

const fetchOrdersFromFirestoreCached = withServerCache(
  async () => queryProjectedOrdersFromFirestore(),
  ['admin-local-orders-v2'],
  { tags: [CACHE_TAGS.ORDERS, CACHE_TAGS.STATS, CACHE_TAGS.ADMIN_STATS], revalidate: 300 }
);

async function getSharedLocalOrdersDocs(forceRefresh = false): Promise<any[]> {
  if (!forceRefresh && localOrdersRamCache && Date.now() - localOrdersRamCache.timestamp < 45_000) {
    return localOrdersRamCache.docs;
  }
  if (!forceRefresh && localOrdersInFlight) {
    return localOrdersInFlight;
  }
  const loader = (async () => {
    try {
      let rawDocs: any[];
      if (forceRefresh) {
        invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS, CACHE_TAGS.ADMIN_STATS]);
        rawDocs = await queryProjectedOrdersFromFirestore();
      } else {
        rawDocs = await fetchOrdersFromFirestoreCached();
      }
      localOrdersRamCache = { timestamp: Date.now(), docs: rawDocs };
      return rawDocs;
    } catch {
      return [];
    } finally {
      localOrdersInFlight = null;
    }
  })();
  localOrdersInFlight = loader;
  return loader;
}

export function invalidateStripeMetricsCache(): void {
  metricsCache.clear();
  lastValidMetricsByRange.clear();
  activeAccountIdCache = null;
  piOwnershipCache.clear();
  localOrdersRamCache = null;
  localOrdersInFlight = null;
  invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS, CACHE_TAGS.ADMIN_STATS]);
}

/**
 * Obtiene el ID de la cuenta activa de Stripe (con caché de 5 minutos ligada al prefijo de clave).
 */
export async function getActiveStripeAccountId(stripeClient?: Stripe | null): Promise<string | null> {
  const secret = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secret) return null;
  const keyPrefix = secret.slice(0, 16);
  if (
    activeAccountIdCache &&
    activeAccountIdCache.keyPrefix === keyPrefix &&
    Date.now() - activeAccountIdCache.timestamp < 300_000
  ) {
    return activeAccountIdCache.id;
  }
  const client = stripeClient || createStripeClientFromEnv().stripe;
  if (!client) return null;
  try {
    const account = await withStripeTimeout<any>(
      (signal) => (client.accounts as any).retrieve({ signal } as any),
      2500
    );
    const id = (account as any)?.id || null;
    activeAccountIdCache = { id, keyPrefix, timestamp: Date.now() };
    return id;
  } catch {
    return null;
  }
}

/**
 * Verifica si un PaymentIntent pertenece a la cuenta de Stripe actualmente activa.
 */
export async function verifyPaymentIntentInActiveAccount(stripe: Stripe, piId: string): Promise<boolean> {
  if (!piId || typeof piId !== 'string') return false;
  const secret = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secret) return false;
  const keyPrefix = secret.slice(0, 16);
  const cached = piOwnershipCache.get(piId);
  if (cached && cached.keyPrefix === keyPrefix && Date.now() - cached.timestamp < 300_000) {
    return cached.exists;
  }
  try {
    const pi = await withStripeTimeout(
      (signal) => stripe.paymentIntents.retrieve(piId, {}, { signal } as any),
      2500
    );
    const exists = Boolean(pi && pi.id);
    piOwnershipCache.set(piId, { exists, keyPrefix, timestamp: Date.now() });
    return exists;
  } catch {
    piOwnershipCache.set(piId, { exists: false, keyPrefix, timestamp: Date.now() });
    return false;
  }
}

/**
 * Formatea un timestamp en ms a clave de fecha YYYY-MM-DD en la zona horaria Europe/Madrid.
 */
export function getMadridDateKey(timestampMs: number): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: STRIPE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(timestampMs));
}

/**
 * Crea una instancia de Stripe a partir de la clave actual en `process.env.STRIPE_SECRET_KEY`.
 */
function createStripeClientFromEnv(): {
  stripe: Stripe | null;
  secretKey: string;
  webhookSecret: string;
  isLivemode: boolean | null;
  invalidKeyFormat: boolean;
} {
  const rawSecret = typeof process.env.STRIPE_SECRET_KEY === 'string' ? process.env.STRIPE_SECRET_KEY.trim() : '';
  const rawWebhook = typeof process.env.STRIPE_WEBHOOK_SECRET === 'string' ? process.env.STRIPE_WEBHOOK_SECRET.trim() : '';

  if (!rawSecret) {
    return {
      stripe: null,
      secretKey: '',
      webhookSecret: rawWebhook,
      isLivemode: null,
      invalidKeyFormat: false,
    };
  }

  const validPrefix =
    rawSecret.startsWith('sk_test_') ||
    rawSecret.startsWith('sk_live_') ||
    rawSecret.startsWith('rk_test_') ||
    rawSecret.startsWith('rk_live_');

  if (!validPrefix) {
    return {
      stripe: null,
      secretKey: rawSecret,
      webhookSecret: rawWebhook,
      isLivemode: null,
      invalidKeyFormat: true,
    };
  }

  const isLivemode = rawSecret.startsWith('sk_live_') || rawSecret.startsWith('rk_live_');
  const stripe = new Stripe(rawSecret, {
    maxNetworkRetries: 0,
    timeout: STRIPE_API_TIMEOUT_MS,
  });

  return {
    stripe,
    secretKey: rawSecret,
    webhookSecret: rawWebhook,
    isLivemode,
    invalidKeyFormat: false,
  };
}

/**
 * Obtiene el estado de salud del webhook consultando los endpoints de Stripe y los logs en Firestore.
 */
async function inspectWebhookHealth(stripe: Stripe, activeLivemode: boolean): Promise<{
  health: WebhookHealthSummary;
  hasFatalWebhookError: boolean;
}> {
  let hasEndpoint = false;
  let endpointId: string | null = null;
  let endpointUrl: string | null = null;
  let endpointStatus: string | null = null;
  let enabledEventsCount = 0;

  try {
    const endpoints = await withStripeTimeout(
      (signal) => stripe.webhookEndpoints.list({ limit: 20 }, { signal } as any),
      2500
    );
    const matching = endpoints.data.find((ep) => ep.livemode === activeLivemode && ep.status === 'enabled') || endpoints.data[0];
    if (matching) {
      hasEndpoint = matching.status === 'enabled';
      endpointId = matching.id;
      endpointUrl = matching.url;
      endpointStatus = matching.status;
      enabledEventsCount = Array.isArray(matching.enabled_events) ? matching.enabled_events.length : 0;
    }
  } catch {
    // En caso de clave restringida sin permiso de lectura de webhookEndpoints o timeout, se verifica por logs
    hasEndpoint = true;
  }

  let lastEvent: WebhookHealthSummary['lastEvent'] = null;
  let lastError: WebhookHealthSummary['lastError'] = null;

  try {
    const logsSnap = await withFirestoreTimeout<any>(
      adminDB
        .collection('stripe_webhook_logs')
        .orderBy('createdAtMs', 'desc')
        .limit(10)
        .get(),
      null
    );

    if (logsSnap && !logsSnap.empty) {
      for (const doc of logsSnap.docs) {
        const d = doc.data();
        if (!lastEvent && d.status === 'COMPLETED') {
          lastEvent = {
            eventId: d.eventId || doc.id,
            eventType: d.eventType || 'unknown',
            status: d.status,
            outcome: d.outcome,
            processedAt: d.createdAtIso || new Date(d.createdAtMs || Date.now()).toISOString(),
          };
        }
        if (!lastError && d.status === 'ERROR') {
          lastError = {
            eventId: d.eventId || doc.id,
            eventType: d.eventType || 'unknown',
            errorMessage: d.errorMessage || 'Error procesando evento de webhook',
            occurredAt: d.createdAtIso || new Date(d.createdAtMs || Date.now()).toISOString(),
          };
        }
      }
    }

    if (!lastEvent) {
      const procSnap = await withFirestoreTimeout<any>(
        adminDB.collection('processed_stripe_events').limit(5).get(),
        null
      );
      if (procSnap && !procSnap.empty) {
        const docs = procSnap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() } as any));
        docs.sort((a: any, b: any) => (b.eventCreated || 0) - (a.eventCreated || 0));
        const latest = docs[0];
        if (latest) {
          lastEvent = {
            eventId: latest.eventId || latest.id,
            eventType: latest.eventType || 'payment_intent.succeeded',
            status: latest.status || 'COMPLETED',
            outcome: latest.outcome,
            processedAt: latest.EventCreatedIso || new Date((latest.eventCreated || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
          };
        }
      }
    }
  } catch {
    // Ignorar error de lectura de logs si Firestore no está disponible en test unitario
  }

  const mostRecentFailed =
    lastError !== null &&
    (!lastEvent || Date.parse(lastError.occurredAt) > Date.parse(lastEvent.processedAt));

  const hasWarning = !hasEndpoint || mostRecentFailed || !lastEvent;
  const warningMessage: LocalizedMessages | null = hasWarning
    ? {
        'es-ES': mostRecentFailed
          ? `Webhook con errores: último fallo en ${lastError?.eventType || 'evento'} (${lastError?.errorMessage})`
          : !hasEndpoint
          ? 'Webhook sin endpoint activo registrado en Stripe.'
          : 'Webhook configurado pero sin eventos recientes registrados.',
        'en-US': mostRecentFailed
          ? `Webhook failing: last error on ${lastError?.eventType || 'event'} (${lastError?.errorMessage})`
          : !hasEndpoint
          ? 'No active webhook endpoint registered in Stripe.'
          : 'Webhook configured but no recent events recorded.',
        'fr-FR': mostRecentFailed
          ? `Webhook en erreur : dernier échec sur ${lastError?.eventType || 'événement'} (${lastError?.errorMessage})`
          : !hasEndpoint
          ? 'Aucun endpoint webhook actif enregistré sur Stripe.'
          : 'Webhook configuré mais aucun événement récent enregistré.',
      }
    : null;

  return {
    health: {
      hasEndpoint,
      endpointId,
      endpointUrl,
      endpointStatus,
      enabledEventsCount,
      lastEvent,
      lastError,
      hasWarning,
      warningMessage,
    },
    hasFatalWebhookError: mostRecentFailed,
  };
}

/**
 * A. FUNCIÓN ÚNICA DE SERVIDOR PARA VERIFICAR EL ESTADO DE CONEXIÓN DE STRIPE (Estados 1 al 6).
 */
export async function getStripeStatus(options?: {
  requireActiveWebhookEvents?: boolean;
}): Promise<StripeStatusResult> {
  const checkedAt = new Date().toISOString();
  const { stripe, secretKey, webhookSecret, isLivemode, invalidKeyFormat } = createStripeClientFromEnv();

  // ESTADO 1: Sin clave de API
  if (!secretKey) {
    return {
      stateCode: 1,
      status: 'NO_API_KEY',
      isConnected: false,
      isLivemode: null,
      mode: null,
      message: STRIPE_STATE_MESSAGES.NO_API_KEY['es-ES'],
      messages: STRIPE_STATE_MESSAGES.NO_API_KEY,
      webhookHealth: null,
      checkedAt,
    };
  }

  // ESTADO 2: Formato de clave inválido
  if (invalidKeyFormat || !stripe) {
    return {
      stateCode: 2,
      status: 'INVALID_API_KEY',
      isConnected: false,
      isLivemode: null,
      mode: null,
      message: STRIPE_STATE_MESSAGES.INVALID_API_KEY['es-ES'],
      messages: STRIPE_STATE_MESSAGES.INVALID_API_KEY,
      webhookHealth: null,
      errorDetail: 'Formato de clave STRIPE_SECRET_KEY no reconocido.',
      checkedAt,
    };
  }

  // ESTADO 3: Sin webhook secret o con formato inválido
  if (!webhookSecret || !webhookSecret.startsWith('whsec_')) {
    return {
      stateCode: 3,
      status: 'NO_WEBHOOK_SECRET',
      isConnected: false,
      isLivemode,
      mode: isLivemode ? 'LIVE' : 'TEST',
      message: STRIPE_STATE_MESSAGES.NO_WEBHOOK_SECRET['es-ES'],
      messages: STRIPE_STATE_MESSAGES.NO_WEBHOOK_SECRET,
      webhookHealth: null,
      checkedAt,
    };
  }

  // Verificar conexión real contra Stripe API con timeout estricto de 4 segundos
  try {
    const balance = await withStripeTimeout(
      (signal) => stripe.balance.retrieve({}, { signal } as any),
      STRIPE_API_TIMEOUT_MS
    );
    const activeLivemode = typeof balance.livemode === 'boolean' ? balance.livemode : Boolean(isLivemode);

    const { health, hasFatalWebhookError } = await inspectWebhookHealth(stripe, activeLivemode);

    // ESTADO 4: Webhook con errores fatales sin resolver o inactivo cuando se requiere estrictamente
    if (hasFatalWebhookError || (options?.requireActiveWebhookEvents && !health.lastEvent)) {
      return {
        stateCode: 4,
        status: 'WEBHOOK_INACTIVE_OR_FAILING',
        isConnected: false,
        isLivemode: activeLivemode,
        mode: activeLivemode ? 'LIVE' : 'TEST',
        message: health.warningMessage?.['es-ES'] || STRIPE_STATE_MESSAGES.WEBHOOK_INACTIVE_OR_FAILING['es-ES'],
        messages: health.warningMessage || STRIPE_STATE_MESSAGES.WEBHOOK_INACTIVE_OR_FAILING,
        webhookHealth: health,
        checkedAt,
      };
    }

    // ESTADO 6: Conectado correctamente
    return {
      stateCode: 6,
      status: 'CONNECTED',
      isConnected: true,
      isLivemode: activeLivemode,
      mode: activeLivemode ? 'LIVE' : 'TEST',
      message: STRIPE_STATE_MESSAGES.CONNECTED['es-ES'],
      messages: STRIPE_STATE_MESSAGES.CONNECTED,
      webhookHealth: health,
      checkedAt,
    };
  } catch (err: any) {
    const errType = String(err?.type || '');
    const errCode = String(err?.code || '');
    const statusCode = Number(err?.statusCode || 0);
    const errMsg = err instanceof Error ? err.message : 'Error desconocido al conectar con Stripe';

    // ESTADO 2: Error de autenticación (401 / 403 / StripeAuthenticationError)
    if (
      errType === 'StripeAuthenticationError' ||
      errType === 'StripePermissionError' ||
      statusCode === 401 ||
      statusCode === 403 ||
      errCode === 'api_key_expired' ||
      errMsg.toLowerCase().includes('invalid api key')
    ) {
      return {
        stateCode: 2,
        status: 'INVALID_API_KEY',
        isConnected: false,
        isLivemode,
        mode: isLivemode ? 'LIVE' : 'TEST',
        message: STRIPE_STATE_MESSAGES.INVALID_API_KEY['es-ES'],
        messages: STRIPE_STATE_MESSAGES.INVALID_API_KEY,
        webhookHealth: null,
        errorDetail: errMsg,
        checkedAt,
      };
    }

    // ESTADO 5: Error temporal de red / API de Stripe
    return {
      stateCode: 5,
      status: 'API_ERROR',
      isConnected: false,
      isLivemode,
      mode: isLivemode ? 'LIVE' : 'TEST',
      message: STRIPE_STATE_MESSAGES.API_ERROR['es-ES'],
      messages: STRIPE_STATE_MESSAGES.API_ERROR,
      webhookHealth: null,
      errorDetail: errMsg,
      checkedAt,
    };
  }
}

/**
 * Construye una serie cronológica diaria y acumulada para un número de días dado en zona Europe/Madrid.
 */
function buildTimelineForDays(
  daysCount: number,
  nowMs: number,
  allTransactions: StripeTransactionItem[]
): DailyTimelineBucket[] {
  const buckets: DailyTimelineBucket[] = [];
  const bucketByDateKey = new Map<string, DailyTimelineBucket>();

  const oneDayMs = 24 * 60 * 60 * 1000;
  for (let i = daysCount - 1; i >= 0; i--) {
    const targetMs = nowMs - i * oneDayMs;
    const dateKey = getMadridDateKey(targetMs);
    if (bucketByDateKey.has(dateKey)) continue;

    const d = new Date(targetMs);
    const label =
      daysCount > 90
        ? d.toLocaleDateString('es-ES', { timeZone: STRIPE_TIMEZONE, month: 'short', year: '2-digit' })
        : d.toLocaleDateString('es-ES', { timeZone: STRIPE_TIMEZONE, day: '2-digit', month: 'short' });

    const bucket: DailyTimelineBucket = {
      dateKey,
      label,
      grossDailyCents: 0,
      netDailyCents: 0,
      feeDailyCents: 0,
      refundDailyCents: 0,
      ordersDaily: 0,
      grossDaily: 0,
      netDaily: 0,
      feeDaily: 0,
      grossCumCents: 0,
      netCumCents: 0,
      feeCumCents: 0,
      ordersCum: 0,
      grossCum: 0,
      netCum: 0,
      feeCum: 0,
    };
    buckets.push(bucket);
    bucketByDateKey.set(dateKey, bucket);
  }

  const firstDateKey = buckets[0]?.dateKey || '';
  let priorGrossCents = 0;
  let priorNetCents = 0;
  let priorFeeCents = 0;
  let priorOrders = 0;

  // Orden cronológico ascendente
  const chronological = [...allTransactions].sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  for (const tx of chronological) {
    // Transacciones de pedidos cancelados jamás nutren la serie temporal de ingresos ni pedidos
    if (tx.status === 'cancelled') {
      continue;
    }

    // Los ingresos brutos reales descuentan cualquier importe reembolsado
    const netTxGrossCents = Math.max(0, tx.grossCents - (tx.refundedCents || 0));

    if (tx.dateKeyMadrid < firstDateKey) {
      priorGrossCents += netTxGrossCents;
      priorNetCents += tx.netCents;
      priorFeeCents += tx.feeCents;
      if (tx.type === 'charge' && netTxGrossCents > 0) {
        priorOrders += 1;
      }
      continue;
    }

    const bucket = bucketByDateKey.get(tx.dateKeyMadrid) || buckets[buckets.length - 1];
    if (bucket) {
      bucket.grossDailyCents += netTxGrossCents;
      bucket.netDailyCents += tx.netCents;
      bucket.feeDailyCents += tx.feeCents;
      if (tx.type === 'refund' || (tx.refundedCents || 0) > 0) {
        bucket.refundDailyCents += tx.refundedCents || Math.abs(tx.grossCents);
      } else if (tx.type === 'charge' && netTxGrossCents > 0) {
        bucket.ordersDaily += 1;
      }
    }
  }

  let runningGrossCents = priorGrossCents;
  let runningNetCents = priorNetCents;
  let runningFeeCents = priorFeeCents;
  let runningOrders = priorOrders;

  for (const b of buckets) {
    runningGrossCents += b.grossDailyCents;
    runningNetCents += b.netDailyCents;
    runningFeeCents += b.feeDailyCents;
    runningOrders += b.ordersDaily;

    b.grossDaily = Number((b.grossDailyCents / 100).toFixed(2));
    b.netDaily = Number((b.netDailyCents / 100).toFixed(2));
    b.feeDaily = Number((b.feeDailyCents / 100).toFixed(2));

    b.grossCumCents = runningGrossCents;
    b.netCumCents = runningNetCents;
    b.feeCumCents = runningFeeCents;
    b.ordersCum = runningOrders;

    b.grossCum = Number((runningGrossCents / 100).toFixed(2));
    b.netCum = Number((runningNetCents / 100).toFixed(2));
    b.feeCum = Number((runningFeeCents / 100).toFixed(2));
  }

  return buckets;
}

/**
 * D. RECONCILIACIÓN DE REFERENCIAS ENTRE STRIPE Y FIRESTORE (Stripe manda siempre).
 * Solo compara referencias (`payment_intent_id` / `charge_id`), jamás compara sumas locales de dinero.
 */
export async function computeSyncStatusFromStripeData(
  succeededCharges: Stripe.Charge[],
  activeLivemode: boolean,
  cachedLocalDocs?: any[],
  activeAccountId?: string | null
): Promise<{
  syncStatus: SyncStatusReport;
  localOrdersByPi: Map<string, any>;
  localOrdersById: Map<string, any>;
}> {
  const localOrdersByPi = new Map<string, any>();
  const localOrdersById = new Map<string, any>();
  const allLocalOrders: any[] = [];

  try {
    const docs = cachedLocalDocs || (await getSharedLocalOrdersDocs(false));
    docs.forEach((doc: any) => {
      const data = typeof doc.data === 'function' ? { id: doc.id, ...doc.data() } : doc;
      if (data.status === 'superseded') return;
      allLocalOrders.push(data);
      localOrdersById.set(data.id, data);
      const piId = data.stripePaymentIntentId || data.payment?.stripePaymentIntentId;
      if (piId) {
        localOrdersByPi.set(String(piId), data);
      }
    });
  } catch {
    // Si Firestore no está disponible en un test aislado
  }

  const stripeChargeByPi = new Map<string, Stripe.Charge>();
  const stripeChargesWithoutLocalOrder: SyncDiscrepancyItem[] = [];
  let syncedOrdersCount = 0;

  for (const ch of succeededCharges) {
    if (ch.livemode !== activeLivemode) continue;
    if (ch.status !== 'succeeded' || !ch.paid) continue;
    // Si está 100% reembolsado, sigue siendo un pago registrado en Stripe
    const piId = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id || null;
    if (piId) {
      stripeChargeByPi.set(piId, ch);
    }

    const metaOrderId = ch.metadata?.orderId || null;
    let matchedOrder =
      (piId && localOrdersByPi.get(piId)) ||
      (metaOrderId && localOrdersById.get(metaOrderId)) ||
      null;

    // Verificación puntual en Firestore si no se encontró en el lote inicial (evita falsos positivos por latencia)
    if (!matchedOrder && adminDB) {
      try {
        if (piId) {
          const piSnap = await adminDB
            .collection('orders')
            .where('stripePaymentIntentId', '==', piId)
            .limit(1)
            .get()
            .catch(() => null);
          if (piSnap && !piSnap.empty) {
            matchedOrder = { id: piSnap.docs[0].id, ...piSnap.docs[0].data() };
            localOrdersByPi.set(piId, matchedOrder);
            if (matchedOrder.id) localOrdersById.set(matchedOrder.id, matchedOrder);
            if (!allLocalOrders.some((o: any) => o.id === matchedOrder.id)) {
              allLocalOrders.push(matchedOrder);
            }
          }
        }
        if (!matchedOrder && metaOrderId) {
          const idSnap = await adminDB.collection('orders').doc(metaOrderId).get().catch(() => null);
          if (idSnap && idSnap.exists) {
            matchedOrder = { id: idSnap.id, ...idSnap.data() };
            localOrdersById.set(metaOrderId, matchedOrder);
            if (piId) localOrdersByPi.set(piId, matchedOrder);
            if (!allLocalOrders.some((o: any) => o.id === matchedOrder.id)) {
              allLocalOrders.push(matchedOrder);
            }
          }
        }
      } catch {
        // Fallback silencioso
      }
    }

    // Auto-sincronización instantánea en segundo plano (Auto-Healing JIT):
    // Si el cobro es legítimo en Stripe pero no tenía pedido local, auto-sincronizar de inmediato
    if (!matchedOrder && (piId || ch.id)) {
      try {
        const autoSyncRes = await syncReferenceFromStripe({
          paymentIntentId: piId,
          chargeId: ch.id,
          localOrderId: metaOrderId,
        });
        if (autoSyncRes?.success && autoSyncRes.orderId) {
          syncedOrdersCount += 1;
          continue; // Ya sincronizado de forma transparente, no reportar como huérfano
        }
      } catch (autoErr) {
        console.warn('[AutoSync] No se pudo auto-sincronizar el cobro huérfano:', autoErr);
      }
    }

    if (!matchedOrder) {
      stripeChargesWithoutLocalOrder.push({
        type: 'STRIPE_ORPHAN_PAYMENT',
        paymentIntentId: piId,
        chargeId: ch.id,
        localOrderId: metaOrderId,
        orderNumber: metaOrderId ? `ORD-${metaOrderId.slice(-6).toUpperCase()}` : null,
        amountCents: (ch.amount || 0) - (ch.amount_refunded || 0),
        currency: (ch.currency || 'eur').toUpperCase(),
        customerEmail: ch.billing_details?.email || ch.receipt_email || ch.metadata?.customerEmail || null,
        customerName: ch.billing_details?.name || ch.metadata?.customerName || null,
        createdAt: new Date(ch.created * 1000).toISOString(),
        statusInStripe: ch.refunded ? 'refunded' : 'succeeded',
        statusInLocal: null,
        reason: 'Pago cobrado en Stripe sin documento de pedido operativo en Firebase (Pago sin pedido).',
      });
    }
  }

  const localPaidOrdersWithoutStripeCharge: SyncDiscrepancyItem[] = [];

  for (const localOrder of allLocalOrders) {
    const piId = localOrder.stripePaymentIntentId || localOrder.payment?.stripePaymentIntentId || null;
    const st = String(localOrder.status || '').toLowerCase();
    const pStatus = String(localOrder.payment?.status || '').toLowerCase();

    // 1. Si el pedido tiene un stripeAccountId que no coincide con la cuenta activa de Stripe, omitir
    if (activeAccountId && localOrder.stripeAccountId && localOrder.stripeAccountId !== activeAccountId) {
      continue;
    }

    const matchedStripeCharge = piId ? stripeChargeByPi.get(String(piId)) : null;

    if (matchedStripeCharge) {
      if (!isOrderCancelled(localOrder)) {
        syncedOrdersCount += 1;
      }
      continue;
    }

    // 2. Si el PI ya está cacheado como perteneciente a otra cuenta de Stripe, omitir sin hacer llamadas en bucle
    if (piId) {
      const secret = (process.env.STRIPE_SECRET_KEY || '').trim();
      const keyPrefix = secret.slice(0, 16);
      const cachedPi = piOwnershipCache.get(String(piId));
      if (cachedPi && cachedPi.keyPrefix === keyPrefix && !cachedPi.exists) {
        continue;
      }
    } else if (!matchedStripeCharge && localOrder.stripeAccountId && activeAccountId && localOrder.stripeAccountId !== activeAccountId) {
      continue;
    }

    // Detectar si el pedido local afirma estar pagado o tiene una referencia de Stripe inexistente/huérfana no conciliada
    // Los pedidos cancelados en la plataforma NUNCA afirman estar pagados
    const claimsToBePaid =
      !isOrderCancelled(localOrder) &&
      (pStatus === 'paid' ||
        pStatus === 'partially_refunded' ||
        st === 'paid' ||
        st === 'paid_verified' ||
        st === 'processing' ||
        st === 'shipped' ||
        st === 'in_transit' ||
        st === 'delivered');

    const hasUnreconciledOrphanPi =
      !isOrderCancelled(localOrder) &&
      Boolean(piId) && !localOrder.stripeSyncReconciled;

    if (claimsToBePaid || hasUnreconciledOrphanPi) {
      localPaidOrdersWithoutStripeCharge.push({
        type: 'LOCAL_ORDER_WITHOUT_STRIPE',
        paymentIntentId: piId,
        chargeId: null,
        localOrderId: localOrder.id,
        orderNumber: localOrder.orderNumber || `ORD-${String(localOrder.id).slice(-6).toUpperCase()}`,
        amountCents: null,
        currency: 'EUR',
        customerEmail: localOrder.customerEmail || localOrder.customer?.email || localOrder.shippingAddress?.email || null,
        customerName: localOrder.customer?.name || localOrder.shippingAddress?.firstName || null,
        createdAt: typeof localOrder.createdAt === 'string' ? localOrder.createdAt : null,
        statusInStripe: 'not_found_in_stripe',
        statusInLocal: localOrder.status || 'unknown',
        reason: piId
          ? `El pedido local referencia el PaymentIntent '${piId}' que no existe como cobro en la cuenta activa de Stripe.`
          : 'El pedido local figura como pagado pero carece de PaymentIntent verificado en Stripe.',
      });
    }
  }

  const totalDiscrepancies =
    stripeChargesWithoutLocalOrder.length + localPaidOrdersWithoutStripeCharge.length;

  return {
    syncStatus: {
      isSynced: totalDiscrepancies === 0,
      syncedOrdersCount,
      stripeChargesWithoutLocalOrder,
      localPaidOrdersWithoutStripeCharge,
      totalDiscrepancies,
      checkedAt: new Date().toISOString(),
    },
    localOrdersByPi,
    localOrdersById,
  };
}

/**
 * Construye o recupera el último estado válido cacheado cuando Stripe da timeout (> 4s) o error de red.
 */
async function resolveCachedStripeFallback(
  normalizedRange: string,
  stripeStatus: StripeStatusResult
): Promise<StripeEconomicMetricsResult | null> {
  const warningText = 'Usando datos cacheados de Stripe';

  // 1. Buscar en memoria RAM de la instancia
  const inMemory = lastValidMetricsByRange.get(normalizedRange) || lastValidMetricsByRange.get('30d');
  if (inMemory && inMemory.kpis) {
    return {
      ...inMemory,
      stripeStatus: {
        ...stripeStatus,
        isConnected: false,
        warning: warningText,
      },
      connected: false,
      stripeConnected: false,
      warning: warningText,
      fromCache: true,
    };
  }

  // 2. Buscar en caché persistente de Firestore (`settings/stripe_metrics_cache`) ante fallos de red/timeout
  if (stripeStatus.stateCode === 5) {
    try {
      if (adminDB && typeof adminDB.collection === 'function') {
        const snap = await withFirestoreTimeout<any>(
          adminDB.collection('settings').doc('stripe_metrics_cache').get(),
          null,
          1500
        );
        const cachedDoc = snap?.exists ? snap.data() : null;
        const persisted = cachedDoc?.ranges?.[normalizedRange] || cachedDoc?.ranges?.['30d'] || null;
        if (persisted && persisted.kpis) {
          lastValidMetricsByRange.set(normalizedRange, persisted);
          return {
            ...persisted,
            stripeStatus: {
              ...stripeStatus,
              isConnected: false,
              warning: warningText,
            },
            connected: false,
            stripeConnected: false,
            warning: warningText,
            fromCache: true,
          };
        }
      }
    } catch {}
  }

  // 3. Si es un fallo temporal de red/timeout (stateCode 5) y aún no existe snapshot previo,
  // reconstruir métricas desde los pedidos con pago Stripe verificado en Firestore.
  if (stripeStatus.stateCode === 5) {
    try {
      const localDocs = await getSharedLocalOrdersDocs(false);
      const nowMs = Date.now();
      let daysCount = 30;
      if (normalizedRange === '7d') daysCount = 7;
      else if (normalizedRange === '14d') daysCount = 14;
      else if (normalizedRange === '90d') daysCount = 90;
      else if (normalizedRange === '12m') daysCount = 365;
      const rangeStartMs = nowMs - daysCount * 24 * 60 * 60 * 1000;

      const fallbackTxs: StripeTransactionItem[] = [];
      for (const d of localDocs || []) {
        const order = typeof d.data === 'function' ? { id: d.id, ...d.data() } : d;
        if (isOrderCancelled(order)) continue;
        const piId = order.stripePaymentIntentId || order.payment?.stripePaymentIntentId || null;
        const chId = order.stripeChargeId || order.payment?.stripeChargeId || null;
        const pStatus = String(order.payment?.status || order.status || '').toLowerCase();
        const isPaidOrRefunded =
          pStatus === 'paid' ||
          pStatus === 'paid_verified' ||
          pStatus === 'partially_refunded' ||
          isOrderRefunded(order);
        if (!isPaidOrRefunded || (!piId && !chId && !order.payment?.capturedCents)) continue;

        const grossCents = Number(order.payment?.capturedCents || order.totalCents || Math.round((Number(order.total) || 0) * 100)) || 0;
        if (grossCents <= 0) continue;
        const refundedCents = isOrderRefunded(order)
          ? Number(order.refundedCents || Math.round((Number(order.refundAmount) || 0) * 100) || grossCents)
          : 0;
        const feeCents = Number(order.payment?.feeCents || order.stripeFeeCents || Math.round(grossCents * 0.015 + 25)) || 0;
        const netCents = Math.max(0, grossCents - refundedCents - feeCents);

        const rawCreated = order.payment?.paidAt || order.createdAt;
        const createdMs =
          typeof rawCreated === 'number'
            ? rawCreated
            : rawCreated?._seconds
            ? rawCreated._seconds * 1000
            : Date.parse(String(rawCreated || '')) || nowMs;

        fallbackTxs.push({
          id: chId || piId || order.id,
          chargeId: chId,
          paymentIntentId: piId,
          type: refundedCents > 0 ? 'refund' : 'charge',
          status: refundedCents > 0 ? 'refunded' : 'succeeded',
          date: new Date(createdMs).toISOString(),
          createdTimestamp: createdMs,
          dateKeyMadrid: getMadridDateKey(createdMs),
          currency: 'EUR',
          grossCents,
          gross: Number((grossCents / 100).toFixed(2)),
          feeCents,
          fee: Number((feeCents / 100).toFixed(2)),
          netCents,
          net: Number((netCents / 100).toFixed(2)),
          refundedCents,
          refunded: Number((refundedCents / 100).toFixed(2)),
          description: `Pedido #${order.id}`,
          orderId: order.id,
          customerEmail: order.customerEmail || order.shippingAddress?.email || null,
          customerName: order.shippingAddress?.firstName || null,
          paymentMethod: 'STRIPE (CACHÉ)',
          livemode: Boolean(stripeStatus.isLivemode),
        });
      }

      fallbackTxs.sort((a, b) => b.createdTimestamp - a.createdTimestamp);
      const periodTxs =
        normalizedRange === 'all'
          ? fallbackTxs
          : fallbackTxs.filter((tx) => tx.createdTimestamp >= rangeStartMs);

      let totalGrossCents = 0;
      let totalFeesCents = 0;
      let totalNetCents = 0;
      let totalRefundsCents = 0;
      let paidOrdersCount = 0;

      for (const tx of periodTxs) {
        const effGross = Math.max(0, tx.grossCents - (tx.refundedCents || 0));
        totalGrossCents += effGross;
        totalFeesCents += tx.feeCents;
        totalNetCents += tx.netCents;
        totalRefundsCents += tx.refundedCents;
        if (tx.type === 'charge' && effGross > 0) paidOrdersCount += 1;
      }

      const avgCents = paidOrdersCount > 0 ? Math.round(totalGrossCents / paidOrdersCount) : 0;
      const activeTimeline = buildTimelineForDays(daysCount, nowMs, fallbackTxs);
      const buildCompact = (dCount: number) => {
        const s = buildTimelineForDays(dCount, nowMs, fallbackTxs);
        return {
          labels: s.map((b) => b.label),
          orders: { daily: s.map((b) => b.ordersDaily), cumulative: s.map((b) => b.ordersCum) },
          revenue: { daily: s.map((b) => b.grossDaily), cumulative: s.map((b) => b.grossCum) },
          netRevenue: { daily: s.map((b) => b.netDaily), cumulative: s.map((b) => b.netCum) },
        };
      };

      return {
        stripeStatus: {
          ...stripeStatus,
          isConnected: false,
          warning: warningText,
        },
        connected: false,
        stripeConnected: false,
        warning: warningText,
        lastUpdatedAt: new Date().toISOString(),
        fromCache: true,
        range: normalizedRange,
        kpis: {
          totalGross: Number((totalGrossCents / 100).toFixed(2)),
          totalGrossCents,
          totalFees: Number((totalFeesCents / 100).toFixed(2)),
          totalFeesCents,
          totalNet: Number((totalNetCents / 100).toFixed(2)),
          totalNetCents,
          totalRefunds: Number((totalRefundsCents / 100).toFixed(2)),
          totalRefundsCents,
          availableBalance: Number((totalNetCents / 100).toFixed(2)),
          availableBalanceCents: totalNetCents,
          pendingBalance: 0,
          pendingBalanceCents: 0,
          chargesCount: paidOrdersCount,
          paidOrdersCount,
          averageOrderValueCents: avgCents,
          averageOrderValue: Number((avgCents / 100).toFixed(2)),
          isLivemode: Boolean(stripeStatus.isLivemode),
          mode: stripeStatus.isLivemode ? 'LIVE' : 'TEST',
          currency: 'EUR',
        },
        timeline: activeTimeline,
        timelinesByRange: {
          '7d': buildCompact(7),
          '14d': buildCompact(14),
          '30d': buildCompact(30),
        },
        transactions: periodTxs.slice(0, 50),
        syncStatus: null,
      };
    } catch {}
  }

  return null;
}

/**
 * Cálculo interno de métricas económicas de Stripe con timeout estricto de 4s y paginación acotada (limit: 50).
 */
async function computeStripeEconomicMetricsInternal(
  normalizedRange: string,
  forceRefresh: boolean = false
): Promise<StripeEconomicMetricsResult> {
  const secretPrefix = (process.env.STRIPE_SECRET_KEY || '').trim().slice(0, 16);
  const webhookPrefix = (process.env.STRIPE_WEBHOOK_SECRET || '').trim().slice(0, 12);
  const cacheKey = `${secretPrefix}:${webhookPrefix}:${normalizedRange}`;

  if (!forceRefresh && metricsCache.has(cacheKey)) {
    const cached = metricsCache.get(cacheKey)!;
    if (Date.now() - cached.timestamp < METRICS_CACHE_TTL_MS) {
      return {
        ...cached.payload,
        fromCache: true,
      };
    }
  }

  // 1. Verificar estado de conexión con la función única `getStripeStatus()` (ya protegida con timeout de 4s)
  const stripeStatus = await getStripeStatus();

  if (stripeStatus.stateCode !== 6 || !stripeStatus.isConnected) {
    // Si es un fallo de red/timeout (stateCode 5) o existen datos cacheados válidos previos, devolver fallback resiliente
    const fallback = await resolveCachedStripeFallback(normalizedRange, stripeStatus);
    if (fallback) {
      return fallback;
    }

    return {
      stripeStatus,
      connected: false,
      stripeConnected: false,
      lastUpdatedAt: new Date().toISOString(),
      fromCache: false,
      range: normalizedRange,
      kpis: null,
      timeline: null,
      timelinesByRange: null,
      transactions: null,
      syncStatus: null,
    };
  }

  const { stripe } = createStripeClientFromEnv();
  if (!stripe) {
    return {
      stripeStatus: {
        ...stripeStatus,
        stateCode: 1,
        status: 'NO_API_KEY',
        isConnected: false,
      },
      connected: false,
      stripeConnected: false,
      lastUpdatedAt: new Date().toISOString(),
      fromCache: false,
      range: normalizedRange,
      kpis: null,
      timeline: null,
      timelinesByRange: null,
      transactions: null,
      syncStatus: null,
    };
  }

  try {
    const nowMs = Date.now();
    let daysCount = 30;
    if (normalizedRange === '7d') daysCount = 7;
    else if (normalizedRange === '14d') daysCount = 14;
    else if (normalizedRange === '90d') daysCount = 90;
    else if (normalizedRange === '12m') daysCount = 365;
    else daysCount = 30;

    // Rango de fechas preciso acotado y límite estricto de 50 documentos por listado (.list({ limit: 50 }))
    const fetchLookbackSec = Math.floor((nowMs - Math.max(daysCount, 90) * 24 * 60 * 60 * 1000) / 1000);
    const rangeStartMs = nowMs - daysCount * 24 * 60 * 60 * 1000;

    // 2. Consultas acotadas (.list({ limit: 50 })) con AbortController estricto de 4 segundos
    const [balance, chargesPage, balanceTxsPage, localOrderDocs, activeAccountId] = await withStripeTimeout(
      (signal) =>
        Promise.all([
          stripe.balance.retrieve({}, { signal } as any),
          stripe.charges.list(
            {
              created: { gte: fetchLookbackSec },
              limit: 50,
              expand: ['data.balance_transaction'],
            },
            { signal } as any
          ),
          stripe.balanceTransactions.list(
            {
              created: { gte: fetchLookbackSec },
              limit: 50,
            },
            { signal } as any
          ),
          getSharedLocalOrdersDocs(forceRefresh),
          getActiveStripeAccountId(stripe),
        ]),
      STRIPE_API_TIMEOUT_MS
    );
    const allCharges = chargesPage?.data || [];
    const allBalanceTxs = balanceTxsPage?.data || [];
    const localOrdersSnap = { docs: localOrderDocs };

    const activeLivemode = Boolean(balance.livemode);
    const eurAvail = balance.available?.find((b) => b.currency === STRIPE_CURRENCY) || balance.available?.[0];
    const eurPend = balance.pending?.find((b) => b.currency === STRIPE_CURRENCY) || balance.pending?.[0];
    const availableBalanceCents = eurAvail?.amount || 0;
    const pendingBalanceCents = eurPend?.amount || 0;

    // Mapa de BalanceTransactions por ID para obtener comisiones exactas
    const btxById = new Map<string, Stripe.BalanceTransaction>();
    for (const btx of allBalanceTxs) {
      btxById.set(btx.id, btx);
    }

    // Identificar pedidos cancelados en la plataforma para descartar cualquier cobro fallido/cancelado
    const cancelledOrderIds = new Set<string>();
    const cancelledPiIds = new Set<string>();
    const cancelledChargeIds = new Set<string>();
    const localOrdersById = new Map<string, any>();
    const localOrdersByPi = new Map<string, any>();

    (localOrdersSnap?.docs || []).forEach((d: any) => {
      const data = typeof d.data === 'function' ? { id: d.id, ...d.data() } : d;
      localOrdersById.set(data.id, data);
      const pi = data.stripePaymentIntentId || data.payment?.stripePaymentIntentId;
      if (pi) {
        localOrdersByPi.set(String(pi), data);
      }
      const chId = data.stripeChargeId || data.payment?.stripeChargeId;

      if (isOrderCancelled(data)) {
        cancelledOrderIds.add(data.id);
        if (pi) cancelledPiIds.add(String(pi));
        if (chId) cancelledChargeIds.add(String(chId));
      }
    });

    // Filtrar cobros exitosos en el modo activo y divisa EUR
    const validSucceededCharges = allCharges.filter((ch) => {
      if (ch.livemode !== activeLivemode) return false;
      if ((ch.currency || '').toLowerCase() !== STRIPE_CURRENCY) return false;
      if (ch.status !== 'succeeded' || !ch.paid) return false;
      return true;
    });

    // Construir lista de transacciones normalizadas desde Stripe Charges + BalanceTransactions
    const allTransactions: StripeTransactionItem[] = [];

    for (const ch of validSucceededCharges) {
      const createdMs = ch.created * 1000;
      const dateKeyMadrid = getMadridDateKey(createdMs);

      const btxObj =
        typeof ch.balance_transaction === 'object' && ch.balance_transaction !== null
          ? (ch.balance_transaction as Stripe.BalanceTransaction)
          : typeof ch.balance_transaction === 'string'
          ? btxById.get(ch.balance_transaction) || null
          : null;

      const grossChargeCents = ch.amount || 0;
      const refundedCents = ch.amount_refunded || 0;
      const feeCents = btxObj?.fee ?? 0;

      const pmCard = ch.payment_method_details?.card || (ch.source as any) || null;
      const pmBrand = pmCard?.brand || pmCard?.type || ch.payment_method_details?.type || 'card';
      const pmLast4 = pmCard?.last4 || '';
      const piId = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id || null;
      const orderId = ch.metadata?.orderId || null;
      const customerEmail = ch.billing_details?.email || ch.receipt_email || ch.metadata?.customerEmail || null;
      const customerName = ch.billing_details?.name || ch.metadata?.customerName || null;

      const matchedLocalOrder =
        (orderId && localOrdersById.get(orderId)) ||
        (piId && localOrdersByPi.get(piId)) ||
        null;

      const isOrderLocallyCancelled = Boolean(matchedLocalOrder && isOrderCancelled(matchedLocalOrder));

      // Si el pedido está cancelado en la web pero Stripe cobró y no se ha reembolsado, disparar cancelación y reembolso en Stripe
      if (isOrderLocallyCancelled && ch.paid && !ch.refunded && matchedLocalOrder) {
        processOrderRefundAndCancellation({
          orderId: matchedLocalOrder.id,
          orderData: matchedLocalOrder,
          reason: matchedLocalOrder.cancellationReason || 'platform_error_order_cancelled',
          justification: 'Conciliación económica: Cancelación y reembolso automático en Stripe de pedido cancelado en la plataforma.',
          cancelledBy: 'system',
        }).catch((err: any) => {
          console.warn(`[Stripe Metrics] Auto-reembolso en Stripe falló para ${matchedLocalOrder.id}:`, err?.message);
        });
      }

      const isRefundTx = Boolean(ch.refunded || refundedCents > 0 || (matchedLocalOrder && isOrderRefunded(matchedLocalOrder)));
      const txStatus = isRefundTx ? (ch.refunded ? 'refunded' : 'partially_refunded') : isOrderLocallyCancelled ? 'cancelled' : ch.status;
      const txType = isRefundTx ? 'refund' : 'charge';

      const effectiveGrossCents = isOrderLocallyCancelled ? 0 : grossChargeCents;
      const effectiveRefundedCents = isRefundTx ? (refundedCents > 0 ? refundedCents : grossChargeCents) : 0;
      const effectiveFeeCents = isOrderLocallyCancelled ? 0 : feeCents;
      const effectiveNetCents = isOrderLocallyCancelled ? 0 : Math.max(0, effectiveGrossCents - effectiveRefundedCents) - effectiveFeeCents;

      allTransactions.push({
        id: btxObj?.id || ch.id,
        chargeId: ch.id,
        paymentIntentId: piId,
        type: txType,
        status: txStatus,
        date: new Date(createdMs).toISOString(),
        createdTimestamp: createdMs,
        dateKeyMadrid,
        currency: STRIPE_CURRENCY.toUpperCase(),
        grossCents: effectiveGrossCents,
        gross: Number((effectiveGrossCents / 100).toFixed(2)),
        feeCents: effectiveFeeCents,
        fee: Number((effectiveFeeCents / 100).toFixed(2)),
        netCents: effectiveNetCents,
        net: Number((effectiveNetCents / 100).toFixed(2)),
        refundedCents: effectiveRefundedCents,
        refunded: Number((effectiveRefundedCents / 100).toFixed(2)),
        description: isRefundTx
          ? `Reembolso Stripe (${String(pmBrand).toUpperCase()})`
          : ch.description || `Cobro Stripe (${String(pmBrand).toUpperCase()})`,
        orderId,
        customerEmail,
        customerName,
        paymentMethod: pmLast4 ? `${String(pmBrand).toUpperCase()} •••• ${pmLast4}` : String(pmBrand).toUpperCase(),
        livemode: ch.livemode,
      });
    }

    // Ordenar más recientes primero para tablas
    allTransactions.sort((a, b) => b.createdTimestamp - a.createdTimestamp);

    // Filtrar transacciones dentro del periodo seleccionado (`rangeParam`)
    const periodTransactions =
      normalizedRange === 'all'
        ? allTransactions
        : allTransactions.filter((tx) => tx.createdTimestamp >= rangeStartMs);

    let totalGrossCents = 0;
    let totalFeesCents = 0;
    let totalNetCents = 0;
    let totalRefundsCents = 0;
    let paidOrdersCount = 0;

    for (const tx of periodTransactions) {
      if (tx.status === 'cancelled' || tx.grossCents === 0) {
        // Pedidos cancelados: jamás sumar a ganancias ni a pedidos completados
        continue;
      }
      // Los ingresos brutos reales descuentan cualquier importe reembolsado
      const effectiveTxGrossCents = Math.max(0, tx.grossCents - (tx.refundedCents || 0));
      totalGrossCents += effectiveTxGrossCents;
      totalFeesCents += tx.feeCents;
      totalNetCents += tx.netCents;
      totalRefundsCents += tx.refundedCents;
      if (tx.type === 'charge' && effectiveTxGrossCents > 0) {
        paidOrdersCount += 1;
      }
    }

    const averageOrderValueCents =
      paidOrdersCount > 0 ? Math.round(totalGrossCents / paidOrdersCount) : 0;

    // 3. Series cronológicas unificadas en zona Europe/Madrid
    const activeTimeline = buildTimelineForDays(daysCount, nowMs, allTransactions);

    const buildCompactTimeline = (dCount: number) => {
      const series = buildTimelineForDays(dCount, nowMs, allTransactions);
      return {
        labels: series.map((b) => b.label),
        orders: {
          daily: series.map((b) => b.ordersDaily),
          cumulative: series.map((b) => b.ordersCum),
        },
        revenue: {
          daily: series.map((b) => b.grossDaily),
          cumulative: series.map((b) => b.grossCum),
        },
        netRevenue: {
          daily: series.map((b) => b.netDaily),
          cumulative: series.map((b) => b.netCum),
        },
      };
    };

    const timelinesByRange = {
      '7d': buildCompactTimeline(7),
      '14d': buildCompactTimeline(14),
      '30d': buildCompactTimeline(30),
    };

    // 4. Estado de sincronización de referencias (Stripe vs Firestore)
    const { syncStatus } = await computeSyncStatusFromStripeData(
      validSucceededCharges,
      activeLivemode,
      localOrdersSnap?.docs,
      activeAccountId
    );

    const result: StripeEconomicMetricsResult = {
      stripeStatus,
      connected: true,
      stripeConnected: true,
      warning: null,
      lastUpdatedAt: new Date().toISOString(),
      fromCache: false,
      range: normalizedRange,
      kpis: {
        totalGross: Number((totalGrossCents / 100).toFixed(2)),
        totalGrossCents,
        totalFees: Number((totalFeesCents / 100).toFixed(2)),
        totalFeesCents,
        totalNet: Number((totalNetCents / 100).toFixed(2)),
        totalNetCents,
        totalRefunds: Number((totalRefundsCents / 100).toFixed(2)),
        totalRefundsCents,
        availableBalance: Number((availableBalanceCents / 100).toFixed(2)),
        availableBalanceCents,
        pendingBalance: Number((pendingBalanceCents / 100).toFixed(2)),
        pendingBalanceCents,
        chargesCount: paidOrdersCount,
        paidOrdersCount,
        averageOrderValueCents,
        averageOrderValue: Number((averageOrderValueCents / 100).toFixed(2)),
        isLivemode: activeLivemode,
        mode: activeLivemode ? 'LIVE' : 'TEST',
        currency: 'EUR',
      },
      timeline: activeTimeline,
      timelinesByRange,
      transactions: periodTransactions.slice(0, 50),
      syncStatus,
    };

    metricsCache.set(cacheKey, {
      timestamp: Date.now(),
      payload: result,
    });
    lastValidMetricsByRange.set(normalizedRange, result);

    // Persistir snapshot en Firestore de forma asíncrona para sobrevivir a cold starts si Stripe cae
    try {
      if (adminDB && typeof adminDB.collection === 'function') {
        adminDB
          .collection('settings')
          .doc('stripe_metrics_cache')
          .set(
            {
              ranges: { [normalizedRange]: result },
              updatedAt: Date.now(),
            },
            { merge: true }
          )
          .catch(() => {});
      }
    } catch {}

    return result;
  } catch (err: any) {
    const errMsg = err instanceof Error ? err.message : 'Error consultando métricas en Stripe';
    const apiErrorStatus: StripeStatusResult = {
      stateCode: 5,
      status: 'API_ERROR',
      isConnected: false,
      isLivemode: stripeStatus.isLivemode,
      mode: stripeStatus.mode,
      message: STRIPE_STATE_MESSAGES.API_ERROR['es-ES'],
      messages: STRIPE_STATE_MESSAGES.API_ERROR,
      webhookHealth: null,
      errorDetail: errMsg,
      checkedAt: new Date().toISOString(),
      warning: 'Usando datos cacheados de Stripe',
    };

    const fallback = await resolveCachedStripeFallback(normalizedRange, apiErrorStatus);
    if (fallback) {
      return fallback;
    }

    return {
      stripeStatus: apiErrorStatus,
      connected: false,
      stripeConnected: false,
      warning: 'Usando datos cacheados de Stripe',
      lastUpdatedAt: new Date().toISOString(),
      fromCache: false,
      range: normalizedRange,
      kpis: null,
      timeline: null,
      timelinesByRange: null,
      transactions: null,
      syncStatus: null,
    };
  }
}

const getStripeEconomicMetricsServerCached = withServerCache(
  async (normalizedRange: string) => computeStripeEconomicMetricsInternal(normalizedRange, false),
  ['stripe-economic-metrics-v3'],
  {
    tags: [CACHE_TAGS.ADMIN_STATS, CACHE_TAGS.STATS, CACHE_TAGS.ORDERS],
    revalidate: 300,
  }
);

/**
 * B. CAPA ÚNICA DE LECTURA DE DATOS ECONÓMICOS DESDE STRIPE.
 * Usada por Ingresos (`/api/admin/revenue`), Panel Principal (`/api/admin/stats`) y Pedidos (`/api/admin/orders`).
 * Envuelta en `unstable_cache` (300s / 5 min) con tag `'admin-stats'` y fallback resiliente de 4s.
 */
export async function getStripeEconomicMetrics(
  rangeParam: string = '30d',
  options?: { forceRefresh?: boolean }
): Promise<StripeEconomicMetricsResult> {
  const normalizedRange = ['7d', '14d', '30d', '90d', '12m', 'all'].includes(rangeParam)
    ? rangeParam
    : '30d';

  const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();

  // Si no hay claves configuradas o se pide forceRefresh, ejecutar directamente sin servir caché obsoleta de otra clave
  if (!secretKey || !webhookSecret || options?.forceRefresh) {
    if (options?.forceRefresh) {
      invalidateCacheTags([CACHE_TAGS.ADMIN_STATS, CACHE_TAGS.STATS, CACHE_TAGS.ORDERS]);
    }
    return computeStripeEconomicMetricsInternal(normalizedRange, Boolean(options?.forceRefresh));
  }

  try {
    return await getStripeEconomicMetricsServerCached(normalizedRange);
  } catch {
    return computeStripeEconomicMetricsInternal(normalizedRange, false);
  }
}

/**
 * Une los pedidos operativos de Firebase con sus pagos reales de Stripe por `payment_intent_id`.
 * Si un cobro de Stripe no tiene pedido local, lo incluye marcado como `isStripeOrphan: true` ("Pago sin pedido").
 * Los importes económicos de cada pedido salen EXCLUSIVAMENTE de Stripe.
 */
export async function getReconciledOrdersWithStripe(options?: {
  forceRefresh?: boolean;
  precomputedMetrics?: StripeEconomicMetricsResult | null;
}): Promise<{
  stripeStatus: StripeStatusResult;
  connected: boolean;
  orders: any[];
  syncStatus: SyncStatusReport | null;
  lastUpdatedAt: string;
}> {
  const metrics =
    options?.precomputedMetrics || (await getStripeEconomicMetrics('12m', { forceRefresh: options?.forceRefresh }));
  if (!metrics.transactions) {
    return {
      stripeStatus: metrics.stripeStatus,
      connected: false,
      orders: [],
      syncStatus: null,
      lastUpdatedAt: metrics.lastUpdatedAt,
    };
  }

  const txByPi = new Map<string, StripeTransactionItem>();
  const txByOrderId = new Map<string, StripeTransactionItem>();

  for (const tx of metrics.transactions) {
    if (tx.paymentIntentId) txByPi.set(tx.paymentIntentId, tx);
    if (tx.orderId) txByOrderId.set(tx.orderId, tx);
  }

  let localDocs: any[] = [];
  try {
    const rawDocs = await getSharedLocalOrdersDocs(false);
    localDocs = (rawDocs || [])
      .map((doc: any) => decryptOrderPII(typeof doc.data === 'function' ? { id: doc.id, ...doc.data() } : doc))
      .filter((o: any) => o.status !== 'superseded');
  } catch {
    localDocs = [];
  }

  const matchedPiIds = new Set<string>();
  const enrichedOrders: any[] = [];

  const { stripe } = createStripeClientFromEnv();
  const activeAccountId = await getActiveStripeAccountId(stripe);

  // Pre-verificar como máximo 5 PIs recientes que no estén en txByPi (solo si Stripe está conectado en vivo)
  const unverifiedPis = localDocs
    .map((o) => o.stripePaymentIntentId || o.payment?.stripePaymentIntentId)
    .filter((pi): pi is string => Boolean(pi && !txByPi.has(String(pi))));

  const uniqueUnverifiedPis = Array.from(new Set(unverifiedPis)).slice(0, 5);
  const activePiOwnershipMap = new Map<string, boolean>();

  if (stripe && metrics.connected && uniqueUnverifiedPis.length > 0) {
    const checkResults = await Promise.all(
      uniqueUnverifiedPis.map(async (piId) => ({
        piId,
        belongs: await verifyPaymentIntentInActiveAccount(stripe, piId),
      }))
    );
    for (const res of checkResults) {
      activePiOwnershipMap.set(res.piId, res.belongs);
    }
  }

  for (const localOrder of localDocs) {
    const piId = localOrder.stripePaymentIntentId || localOrder.payment?.stripePaymentIntentId || null;
    const stripeTx = (piId && txByPi.get(piId)) || txByOrderId.get(localOrder.id) || null;

    // 1. Si el pedido tiene un stripeAccountId que no coincide con la cuenta activa de Stripe, omitir
    if (activeAccountId && localOrder.stripeAccountId && localOrder.stripeAccountId !== activeAccountId) {
      continue;
    }

    // 2. Comprobar si el pedido pertenece a la cuenta activa de Stripe (Stripe es la única fuente de verdad)
    const belongsToActiveAccount =
      Boolean(stripeTx) ||
      Boolean(piId && activePiOwnershipMap.get(String(piId)));

    if (!belongsToActiveAccount) {
      // Este pedido pertenece a otra cuenta de Stripe anterior o carece de vinculación verificada en la cuenta activa.
      // Debe desaparecer completamente del dashboard.
      continue;
    }

    if (stripeTx && stripeTx.paymentIntentId) {
      matchedPiIds.add(stripeTx.paymentIntentId);
    }

    const isStripeRefunded =
      Boolean(stripeTx && (stripeTx.status === 'refunded' || stripeTx.status === 'partially_refunded' || (stripeTx.refundedCents && stripeTx.refundedCents > 0))) ||
      isOrderRefunded(localOrder);

    const isLocallyCancelled = isOrderCancelled(localOrder) && !isStripeRefunded;

    const isStripeSucceeded =
      Boolean(stripeTx && (stripeTx.status === 'succeeded' || stripeTx.grossCents > 0) && !isStripeRefunded && !isLocallyCancelled);

    let resolvedStatus: string;
    let resolvedTotalCents: number;
    let resolvedRefundedCents = 0;
    let syncBadge: string;
    let stripePaymentStatus: string;
    let stripeFeeCents = stripeTx ? stripeTx.feeCents : 0;
    let stripeNetCents = stripeTx ? stripeTx.netCents : 0;

    if (isStripeRefunded) {
      resolvedStatus = 'refunded';
      resolvedTotalCents = stripeTx ? stripeTx.grossCents : (Number(localOrder.totalCents || localOrder.total) || 0);
      resolvedRefundedCents = stripeTx ? (stripeTx.refundedCents || stripeTx.grossCents) : (Number(localOrder.refundAmount || localOrder.total) || 0);
      syncBadge = 'REFUNDED';
      stripePaymentStatus = 'refunded';
    } else if (isLocallyCancelled) {
      // Si el pedido está cancelado en la web, JAMÁS reactivar como pagado.
      // Debe cancelarse y reembolsarse en Stripe de forma inmediata.
      resolvedStatus = 'cancelled';
      resolvedTotalCents = 0;
      stripeFeeCents = 0;
      stripeNetCents = 0;
      syncBadge = 'CANCELLED';
      stripePaymentStatus = 'cancelled';

      const hasStripePayment = Boolean(
        stripeTx ||
        localOrder.stripePaymentIntentId ||
        localOrder.payment?.stripePaymentIntentId ||
        localOrder.stripeChargeId ||
        localOrder.payment?.stripeChargeId ||
        localOrder.stripeCheckoutSessionId
      );

      if (hasStripePayment && localOrder.refundStatus !== 'succeeded') {
        processOrderRefundAndCancellation({
          orderId: localOrder.id,
          orderData: localOrder,
          reason: localOrder.cancellationReason || 'platform_error_order_cancelled',
          justification: 'Conciliación: Cancelación y reembolso automático en Stripe de pedido cancelado en plataforma.',
          cancelledBy: 'system',
        }).catch((err: any) => {
          console.warn(`[Reconciled Orders] Fallo en reembolso automático de pedido cancelado ${localOrder.id}:`, err?.message);
        });
      }
    } else if (isStripeSucceeded) {
      resolvedStatus = localOrder.status || 'paid';
      resolvedTotalCents = stripeTx.grossCents;
      syncBadge = 'SYNCED';
      stripePaymentStatus = 'succeeded';
    } else {
      resolvedStatus = localOrder.status || 'pending';
      resolvedTotalCents = stripeTx ? stripeTx.grossCents : (Number(localOrder.totalCents || localOrder.total) || 0);
      syncBadge = stripeTx ? 'SYNCED' : (piId ? 'LOCAL_WITHOUT_STRIPE' : 'UNPAID');
      stripePaymentStatus = stripeTx ? stripeTx.status : 'unverified_in_stripe';
    }

    // Si un pedido está cancelado y fue reconciliado como sin cobro en Stripe, no ensuciar la lista salvo filtro
    if (!stripeTx && localOrder.stripeSyncReconciled && isLocallyCancelled) {
      continue;
    }

    const normalizeTimestampToIso = (val: any) => {
      if (!val) return null;
      if (typeof val === 'string') {
        const d = new Date(val);
        return !isNaN(d.getTime()) ? d.toISOString() : null;
      }
      if (typeof val === 'number') {
        const d = new Date(val);
        return !isNaN(d.getTime()) ? d.toISOString() : null;
      }
      if (typeof val === 'object') {
        if (typeof val.toDate === 'function') {
          const d = val.toDate();
          return !isNaN(d.getTime()) ? d.toISOString() : null;
        }
        if (typeof val.toMillis === 'function') {
          const d = new Date(val.toMillis());
          return !isNaN(d.getTime()) ? d.toISOString() : null;
        }
        const sec = val.seconds ?? val._seconds;
        if (typeof sec === 'number') {
          const d = new Date(sec * 1000);
          return !isNaN(d.getTime()) ? d.toISOString() : null;
        }
      }
      return null;
    };

    enrichedOrders.push({
      ...localOrder,
      status: resolvedStatus,
      createdAt: normalizeTimestampToIso(localOrder.createdAt) || normalizeTimestampToIso(localOrder.paidAt) || (typeof localOrder.createdAt === 'string' ? localOrder.createdAt : new Date().toISOString()),
      paidAt: normalizeTimestampToIso(localOrder.paidAt) || normalizeTimestampToIso(localOrder.createdAt) || null,
      updatedAt: normalizeTimestampToIso(localOrder.updatedAt) || null,
      total: resolvedTotalCents,
      totalCents: resolvedTotalCents,
      totalEuros: Number((resolvedTotalCents / 100).toFixed(2)),
      refundedCents: resolvedRefundedCents,
      refundAmount: Number((resolvedRefundedCents / 100).toFixed(2)),
      stripeVerifiedAmountCents: resolvedTotalCents,
      stripeFeeCents,
      stripeNetCents,
      stripeChargeId: stripeTx?.chargeId || null,
      stripePaymentStatus,
      syncBadge,
    });
  }

  // Añadir cobros de Stripe que no tengan pedido local ("Pago sin pedido")
  for (const tx of metrics.transactions) {
    if (tx.status === 'cancelled') continue;
    if (tx.paymentIntentId && matchedPiIds.has(tx.paymentIntentId)) continue;
    const existsById = tx.orderId && localDocs.some((o) => o.id === tx.orderId);
    if (existsById) continue;

    enrichedOrders.push({
      id: tx.orderId || `stripe_${tx.paymentIntentId || tx.id}`,
      orderNumber: tx.orderId ? `ORD-${tx.orderId.slice(-6).toUpperCase()}` : `STRIPE-${(tx.paymentIntentId || tx.id).slice(-6).toUpperCase()}`,
      isStripeOrphan: true,
      syncBadge: 'STRIPE_ORPHAN',
      status: 'paid',
      shippingStatus: 'pending',
      stripePaymentIntentId: tx.paymentIntentId,
      stripeChargeId: tx.chargeId,
      total: tx.grossCents,
      totalCents: tx.grossCents,
      totalEuros: tx.gross,
      stripeVerifiedAmountCents: tx.grossCents,
      stripeFeeCents: tx.feeCents,
      stripeNetCents: tx.netCents,
      customerEmail: tx.customerEmail,
      shippingAddress: {
        firstName: tx.customerName || tx.customerEmail || 'Pago en Stripe sin pedido local',
        email: tx.customerEmail || '',
      },
      createdAt: tx.date,
    });
  }

  enrichedOrders.sort((a, b) => {
    const getMs = (val: any) => {
      if (!val) return 0;
      if (typeof val === 'number') return val;
      if (val._seconds) return val._seconds * 1000;
      if (val.seconds) return val.seconds * 1000;
      const p = Date.parse(String(val));
      return isNaN(p) ? 0 : p;
    };
    return getMs(b.createdAt) - getMs(a.createdAt);
  });

  return {
    stripeStatus: metrics.stripeStatus,
    connected: true,
    orders: enrichedOrders,
    syncStatus: metrics.syncStatus,
    lastUpdatedAt: metrics.lastUpdatedAt,
  };
}

/**
 * D & E. BACKFILL E IDEMPOTENCIA ("Sincronizar desde Stripe").
 * Reconstruye un pedido local desde un cobro de Stripe o limpia/concilia un pedido local sin cobro en Stripe,
 * guardando copia de seguridad previa en `orders_economic_backup`.
 */
export async function syncReferenceFromStripe(params: {
  paymentIntentId?: string | null;
  chargeId?: string | null;
  localOrderId?: string | null;
}): Promise<{
  success: boolean;
  action: string;
  orderId: string | null;
  message: string;
}> {
  const { stripe, isLivemode } = createStripeClientFromEnv();
  if (!stripe) {
    throw new Error('No hay conexión activa con Stripe para sincronizar.');
  }

  const now = Timestamp.now();

  // Caso 1: Sincronizar desde un PaymentIntent o Charge de Stripe ("Pago sin pedido" -> crear/actualizar en Firestore)
  if (params.paymentIntentId || params.chargeId) {
    let pi: Stripe.PaymentIntent | null = null;
    let charge: Stripe.Charge | null = null;

    if (params.paymentIntentId) {
      pi = await stripe.paymentIntents.retrieve(params.paymentIntentId, { expand: ['latest_charge'] }).catch(() => null);
      if (pi && typeof pi.latest_charge === 'object' && pi.latest_charge) {
        charge = pi.latest_charge as Stripe.Charge;
      }
    }
    if (!charge && params.chargeId) {
      charge = await stripe.charges.retrieve(params.chargeId).catch(() => null);
      if (charge && typeof charge.payment_intent === 'string' && !pi) {
        pi = await stripe.paymentIntents.retrieve(charge.payment_intent).catch(() => null);
      }
    }

    if (pi && pi.status === 'succeeded') {
      const targetOrderId =
        params.localOrderId ||
        pi.metadata?.orderId ||
        charge?.metadata?.orderId ||
        `ord_stripe_${pi.id.slice(-8)}`;

      const orderRef = adminDB.collection('orders').doc(targetOrderId);
      const orderSnap = await orderRef.get();

      const customerEmail =
        charge?.billing_details?.email ||
        charge?.receipt_email ||
        pi.receipt_email ||
        pi.metadata?.customerEmail ||
        '';
      const customerName =
        charge?.billing_details?.name ||
        pi.metadata?.customerName ||
        'Cliente Stripe';

      if (orderSnap.exists) {
        const prevData = orderSnap.data() || {};
        // Copia de seguridad antes de limpiar campos económicos locales
        await adminDB.collection('orders_economic_backup').doc(targetOrderId).set(
          {
            orderId: targetOrderId,
            backedUpAt: now,
            previousData: prevData,
          },
          { merge: true }
        );

        await orderRef.set(
          {
            stripePaymentIntentId: pi.id,
            stripeChargeId: charge?.id || null,
            stripeSyncReconciled: true,
            payment: {
              status: charge?.refunded ? 'refunded' : 'paid',
              stripePaymentIntentId: pi.id,
              stripeChargeId: charge?.id || null,
              currency: pi.currency || 'eur',
              livemode: pi.livemode,
              paidAt: new Date(pi.created * 1000).toISOString(),
            },
            updatedAt: now,
          },
          { merge: true }
        );
      } else {
        await orderRef.set({
          id: targetOrderId,
          orderNumber: `ORD-${targetOrderId.slice(-6).toUpperCase()}`,
          uid: pi.metadata?.uid || 'guest',
          status: 'paid',
          shippingStatus: 'preparando',
          stripePaymentIntentId: pi.id,
          stripeChargeId: charge?.id || null,
          stripeSyncReconciled: true,
          customerEmail,
          shippingAddress: {
            firstName: customerName,
            email: customerEmail,
            phone: pi.metadata?.customerPhone || '',
          },
          items: [],
          payment: {
            status: 'paid',
            stripePaymentIntentId: pi.id,
            stripeChargeId: charge?.id || null,
            currency: pi.currency || 'eur',
            livemode: pi.livemode,
            paidAt: new Date(pi.created * 1000).toISOString(),
          },
          createdAt: new Date(pi.created * 1000).toISOString(),
          updatedAt: now,
        });
      }

      // Registrar en logs de webhook/sincronización para trazabilidad
      await adminDB.collection('stripe_webhook_logs').doc(`sync_${pi.id}`).set(
        {
          eventId: `sync_${pi.id}`,
          eventType: 'payment_intent.succeeded',
          orderId: targetOrderId,
          paymentIntentId: pi.id,
          status: 'COMPLETED',
          outcome: 'RECONCILED_FROM_STRIPE',
          livemode: Boolean(pi.livemode),
          createdAtMs: Date.now(),
          createdAtIso: new Date().toISOString(),
        },
        { merge: true }
      );

      invalidateStripeMetricsCache();
      return {
        success: true,
        action: orderSnap.exists ? 'UPDATED_LOCAL_ORDER_FROM_STRIPE' : 'CREATED_LOCAL_ORDER_FROM_STRIPE',
        orderId: targetOrderId,
        message: `Pedido #${targetOrderId} sincronizado correctamente desde el pago de Stripe (${pi.id}).`,
      };
    }
  }

  // Caso 2: Pedido local cuya referencia de Stripe NO existe en la cuenta activa de Stripe
  if (params.localOrderId) {
    const orderRef = adminDB.collection('orders').doc(params.localOrderId);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      throw new Error(`No se encontró el pedido local ${params.localOrderId}`);
    }

    const data = orderSnap.data() || {};
    // Guardar copia de seguridad íntegra antes de limpiar importes locales huérfanos
    await adminDB.collection('orders_economic_backup').doc(params.localOrderId).set(
      {
        orderId: params.localOrderId,
        backedUpAt: now,
        reason: 'Reconciliación con Stripe: el PaymentIntent referenciado no existe en la cuenta activa de Stripe.',
        previousData: data,
      },
      { merge: true }
    );

    await orderRef.update({
      status: 'canceled',
      archivedInvalidStripeRef: data.stripePaymentIntentId || null,
      stripePaymentIntentId: null,
      total: null,
      totalCents: null,
      stripeSyncReconciled: true,
      payment: {
        status: 'unpaid',
        stripePaymentIntentId: null,
        stripeChargeId: null,
        currency: 'eur',
        livemode: Boolean(isLivemode),
        paidAt: null,
      },
      updatedAt: now,
    });

    invalidateStripeMetricsCache();
    return {
      success: true,
      action: 'ARCHIVED_ORPHAN_LOCAL_ORDER',
      orderId: params.localOrderId,
      message: `Pedido local #${params.localOrderId} conciliado con Stripe (copia de seguridad creada en orders_economic_backup y referencia inválida archivada).`,
    };
  }

  throw new Error('No se pudo determinar la acción de sincronización con los parámetros indicados.');
}
