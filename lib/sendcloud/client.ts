/**
 * @file lib/sendcloud/client.ts
 * Módulo 4: Cliente HTTP de Sendcloud API v2 y Orquestador Saga de Fulfillment.
 *
 * GARANTÍAS DEL PATRÓN SAGA:
 * 1. Barrera de Seguridad Pre-Envío (`canFulfillOrder`):
 *    - Exige `order.status === 'PAID_VERIFIED'` (bloquea `STOCK_RESERVED`, `PAYMENT_PROCESSING`, etc.).
 *    - Exige `order.disputeFreeze !== true` y `order.fraudHold !== true`.
 *    - Exige `order.sendcloudParcelId == null` para impedir la creación de etiquetas duplicadas.
 * 2. Lock Transaccional (`FULFILLMENT_QUEUED`):
 *    - Antes de realizar la llamada HTTP externa a Sendcloud, adquiere un lock distribuido en Firestore
 *      y pasa el pedido a `FULFILLMENT_QUEUED`.
 * 3. Opción Parametrizable de Ventana de Gracia Antifraude (15 min):
 *    - Soporta `requestLabel: true` (emisión inmediata) o `requestLabel: false` / `useFraudGracePeriod: true`
 *      para registrar el paquete sin emitir etiqueta definitiva durante 15 minutos frente a alertas tempranas.
 * 4. Persistencia o Rollback Compensatorio:
 *    - Éxito: Guarda `sendcloudParcelId`, `trackingNumber`, `trackingUrl` y `labelUrl`, y pasa a `SHIPPED`.
 *    - Fallo (4xx/5xx/timeout): Registra `order.fulfillmentError`, revierte el estado a `PAID_VERIFIED`,
 *      libera el lock y marca `needsFulfillmentRetry: true` para el job de reconciliación.
 */

import crypto from 'crypto';
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { requireSendcloudEnv } from '@/lib/config/env';
import { transitionOrderState } from '@/lib/orders/state-machine';
import type {
  OrderDocument,
  OrderFulfillmentError,
  OrderLineItem,
} from '@/types/order';

export const SENDCLOUD_API_BASE_URL = 'https://panel.sendcloud.sc/api/v2';

/** Ventana de gracia opcional contra alertas tempranas de fraude antes de emitir etiqueta: 15 minutos */
export const FRAUD_GRACE_PERIOD_MS = 15 * 60 * 1000;

/** Duración máxima del lock transaccional de fulfillment: 2 minutos */
const FULFILLMENT_LOCK_TTL_MS = 2 * 60 * 1000;

/** Timeout HTTP por defecto para llamadas salientes a Sendcloud API: 15 segundos */
const SENDCLOUD_HTTP_TIMEOUT_MS = 15_000;

export class SendcloudApiError extends Error {
  public readonly httpStatus: number | null;
  public readonly code: string;
  public readonly details: unknown;

  constructor(message: string, httpStatus: number | null = null, code = 'SENDCLOUD_API_ERROR', details: unknown = null) {
    super(message);
    this.name = 'SendcloudApiError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.details = details;
  }
}

export interface CanFulfillOrderCheck {
  allowed: boolean;
  reason: string;
}

/**
 * 1. Barrera de Seguridad Pre-Envío (`canFulfillOrder`).
 * Verifica de forma determinista que el pedido cumpla todas las invariantes antes de llamar a Sendcloud:
 * a) `order.status === 'PAID_VERIFIED'` (jamás `PAYMENT_PROCESSING` ni `STOCK_RESERVED`).
 * b) `order.disputeFreeze !== true` y `order.fraudHold !== true`.
 * c) `order.sendcloudParcelId === null || order.sendcloudParcelId === undefined`.
 */
export function canFulfillOrder(order: Partial<OrderDocument> | null | undefined): CanFulfillOrderCheck {
  if (!order) {
    return {
      allowed: false,
      reason: 'El documento del pedido no existe.',
    };
  }

  if (order.status !== 'PAID_VERIFIED') {
    return {
      allowed: false,
      reason: `Estado inválido para fulfillment: se requiere 'PAID_VERIFIED', pero el pedido está en '${String(order.status)}'.`,
    };
  }

  if (order.disputeFreeze === true) {
    return {
      allowed: false,
      reason: 'El pedido tiene activo un bloqueo por disputa/contracargo (disputeFreeze === true).',
    };
  }

  if (order.fraudHold === true) {
    return {
      allowed: false,
      reason: 'El pedido está retenido por alerta de fraude (fraudHold === true).',
    };
  }

  if (order.sendcloudParcelId !== null && order.sendcloudParcelId !== undefined && order.sendcloudParcelId !== '') {
    return {
      allowed: false,
      reason: `El pedido ya dispone de un sendcloudParcelId asignado (${String(order.sendcloudParcelId)}).`,
    };
  }

  return {
    allowed: true,
    reason: 'El pedido cumple todas las garantías de seguridad para ser enviado a Sendcloud.',
  };
}

export interface SendcloudParcelItemPayload {
  description: string;
  quantity: number;
  weight: string;
  value: string;
  sku?: string;
  hs_code?: string;
  origin_country?: string;
}

export interface SendcloudCreateParcelPayload {
  parcel: {
    name: string;
    address: string;
    address_2?: string;
    city: string;
    postal_code: string;
    country: string;
    telephone?: string;
    email: string;
    order_number: string;
    external_reference: string;
    weight: string;
    request_label: boolean;
    to_service_point?: number;
    shipment?: {
      id: number;
    };
    parcel_items: SendcloudParcelItemPayload[];
  };
}

export interface SendcloudRawParcelResponse {
  parcel?: {
    id: number;
    tracking_number?: string;
    tracking_url?: string;
    order_number?: string;
    status?: {
      id?: number;
      message?: string;
    };
    carrier?: {
      code?: string;
      name?: string;
    };
    label?: {
      normal_printer?: string[];
      label_printer?: string;
    };
    documents?: Array<{
      type?: string;
      link?: string;
    }>;
  };
  error?: {
    code?: number | string;
    message?: string;
  };
}

export interface SendcloudParcelResult {
  sendcloudParcelId: number;
  trackingNumber: string | null;
  trackingUrl: string | null;
  labelUrl: string | null;
  carrier: string | null;
  statusId: number | null;
  statusMessage: string | null;
  requestLabelExecuted: boolean;
}

export interface CreateSendcloudParcelOptions {
  /**
   * Si es `true` (por defecto), solicita a Sendcloud la emisión inmediata de la etiqueta (`request_label: true`).
   * Si es `false` (o si `useFraudGracePeriod` es `true`), registra el paquete en Sendcloud con `request_label: false`
   * para permitir una ventana de gracia de 15 minutos contra alertas tempranas de fraude antes de emitir la etiqueta definitiva.
   */
  requestLabel?: boolean;
  /**
   * Activa la ventana de gracia antifraude de 15 minutos (`request_label: false`).
   */
  useFraudGracePeriod?: boolean;
  /**
   * ID del método de envío en Sendcloud (opcional).
   */
  shippingMethodId?: number;
  /**
   * Timeout de red en milisegundos para la petición a Sendcloud.
   */
  timeoutMs?: number;
}

/**
 * Construye la cabecera HTTP Basic Auth usando `SENDCLOUD_PUBLIC_KEY` y `SENDCLOUD_SECRET_KEY`.
 */
export function getSendcloudBasicAuthHeader(): string {
  const { publicKey, secretKey } = requireSendcloudEnv();
  const credentials = Buffer.from(`${publicKey}:${secretKey}`, 'utf-8').toString('base64');
  return `Basic ${credentials}`;
}

/**
 * Calcula el peso total del pedido en kilogramos y construye el desglose `parcel_items`.
 */
function buildParcelWeightAndItems(items: OrderLineItem[]): {
  totalWeightKg: string;
  parcelItems: SendcloudParcelItemPayload[];
} {
  let totalGrams = 0;
  const parcelItems: SendcloudParcelItemPayload[] = [];

  for (const item of items) {
    const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
    const unitGrams =
      typeof item.weightGrams === 'number' && Number.isFinite(item.weightGrams) && item.weightGrams > 0
        ? item.weightGrams
        : 250;

    totalGrams += unitGrams * qty;

    const unitWeightKg = Math.max(0.05, unitGrams / 1000).toFixed(3);
    const unitValueEur = Math.max(0.01, Number(item.unitPrice || item.unitPriceCents / 100)).toFixed(2);

    parcelItems.push({
      description: item.name.slice(0, 100),
      quantity: qty,
      weight: unitWeightKg,
      value: unitValueEur,
      ...(item.sku ? { sku: item.sku } : {}),
      hs_code: '620520',
      origin_country: 'ES',
    });
  }

  const totalKg = Math.max(0.1, totalGrams / 1000).toFixed(3);

  return {
    totalWeightKg: totalKg,
    parcelItems,
  };
}

/**
 * Extrae la URL de la etiqueta PDF desde la respuesta de Sendcloud v2.
 */
function extractLabelUrl(parcel: NonNullable<SendcloudRawParcelResponse['parcel']>): string | null {
  if (typeof parcel.label?.label_printer === 'string' && parcel.label.label_printer.trim()) {
    return parcel.label.label_printer.trim();
  }
  if (Array.isArray(parcel.label?.normal_printer) && typeof parcel.label.normal_printer[0] === 'string') {
    return parcel.label.normal_printer[0].trim();
  }
  if (Array.isArray(parcel.documents)) {
    const labelDoc = parcel.documents.find((d) => d.type === 'label' && typeof d.link === 'string');
    if (labelDoc?.link) return labelDoc.link.trim();
  }
  return null;
}

/**
 * 2. Llamada directa a la API de Sendcloud (`POST https://panel.sendcloud.sc/api/v2/parcels`).
 */
export async function createSendcloudParcel(
  order: OrderDocument,
  options: CreateSendcloudParcelOptions = {}
): Promise<SendcloudParcelResult> {
  const authHeader = getSendcloudBasicAuthHeader();

  const shouldRequestLabel =
    options.useFraudGracePeriod === true
      ? false
      : options.requestLabel !== undefined
      ? options.requestLabel
      : true;

  const { totalWeightKg, parcelItems } = buildParcelWeightAndItems(order.items || []);

  const payload: SendcloudCreateParcelPayload = {
    parcel: {
      name: order.shippingAddress.recipientName || order.customer.fullName,
      address: order.shippingAddress.line1,
      ...(order.shippingAddress.line2 ? { address_2: order.shippingAddress.line2 } : {}),
      city: order.shippingAddress.city,
      postal_code: order.shippingAddress.postalCode,
      country: (order.shippingAddress.countryCode || 'ES').toUpperCase(),
      ...(order.shippingAddress.phone || order.customer.phone
        ? { telephone: String(order.shippingAddress.phone || order.customer.phone) }
        : {}),
      email: order.customer.email,
      order_number: order.id,
      external_reference: order.id,
      weight: totalWeightKg,
      request_label: shouldRequestLabel,
      parcel_items: parcelItems,
    },
  };

  if (order.pickupPoint?.pointId !== undefined && order.pickupPoint?.pointId !== null) {
    const parsedPointId = Number(order.pickupPoint.pointId);
    if (Number.isInteger(parsedPointId) && parsedPointId > 0) {
      payload.parcel.to_service_point = parsedPointId;
    }
  }

  const resolvedMethodId =
    options.shippingMethodId ??
    (process.env.SENDCLOUD_DEFAULT_SHIPPING_METHOD_ID
      ? Number(process.env.SENDCLOUD_DEFAULT_SHIPPING_METHOD_ID)
      : undefined);

  if (typeof resolvedMethodId === 'number' && Number.isInteger(resolvedMethodId) && resolvedMethodId > 0) {
    payload.parcel.shipment = { id: resolvedMethodId };
  }

  const timeoutMs = options.timeoutMs ?? SENDCLOUD_HTTP_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${SENDCLOUD_API_BASE_URL}/parcels`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (networkErr) {
    clearTimeout(timeoutHandle);
    const isAbort = networkErr instanceof Error && networkErr.name === 'AbortError';
    throw new SendcloudApiError(
      isAbort
        ? `Timeout tras ${timeoutMs}ms esperando respuesta de Sendcloud API.`
        : `Error de red al conectar con Sendcloud API: ${
            networkErr instanceof Error ? networkErr.message : String(networkErr)
          }`,
      null,
      isAbort ? 'SENDCLOUD_TIMEOUT' : 'SENDCLOUD_NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeoutHandle);
  }

  let parsedBody: SendcloudRawParcelResponse | null = null;
  let rawText = '';
  try {
    rawText = await response.text();
    parsedBody = rawText ? (JSON.parse(rawText) as SendcloudRawParcelResponse) : null;
  } catch {
    parsedBody = null;
  }

  if (!response.ok || !parsedBody?.parcel?.id) {
    const apiErrorMsg =
      parsedBody?.error?.message ||
      rawText.slice(0, 300) ||
      `Sendcloud respondió con estado HTTP ${response.status}`;
    const apiErrorCode = parsedBody?.error?.code
      ? `SENDCLOUD_${String(parsedBody.error.code)}`
      : `SENDCLOUD_HTTP_${response.status}`;

    throw new SendcloudApiError(apiErrorMsg, response.status, apiErrorCode, parsedBody);
  }

  const parcel = parsedBody.parcel;

  return {
    sendcloudParcelId: parcel.id,
    trackingNumber:
      typeof parcel.tracking_number === 'string' && parcel.tracking_number.trim()
        ? parcel.tracking_number.trim()
        : null,
    trackingUrl:
      typeof parcel.tracking_url === 'string' && parcel.tracking_url.trim()
        ? parcel.tracking_url.trim()
        : null,
    labelUrl: extractLabelUrl(parcel),
    carrier: parcel.carrier?.code || parcel.carrier?.name || null,
    statusId: typeof parcel.status?.id === 'number' ? parcel.status.id : null,
    statusMessage: typeof parcel.status?.message === 'string' ? parcel.status.message : null,
    requestLabelExecuted: shouldRequestLabel,
  };
}

export interface FulfillOrderSagaResult {
  success: boolean;
  orderId: string;
  status: OrderDocument['status'];
  sendcloudParcelId: number | string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  labelUrl: string | null;
  deferredByGracePeriod: boolean;
  needsFulfillmentRetry: boolean;
  errorMessage: string | null;
}

/**
 * 3. Orquestador Saga Completo de Fulfillment (`fulfillOrderWithSendcloud`):
 *    - Paso 1 (Transacción Firestore): Evalúa `canFulfillOrder`, adquiere lock y pasa a `FULFILLMENT_QUEUED`.
 *    - Paso 2 (HTTP Sendcloud): Crea el paquete en Sendcloud (`request_label: true` o `false` con ventana de 15 min).
 *    - Paso 3A (Éxito - Transacción Firestore): Guarda `sendcloudParcelId`, `trackingNumber`, `trackingUrl`, `labelUrl`
 *      y transiciona a `SHIPPED`.
 *    - Paso 3B (Compensación por Fallo - Transacción Firestore): Registra `order.fulfillmentError`,
 *      hace rollback a `PAID_VERIFIED` y activa `needsFulfillmentRetry: true`.
 */
export async function fulfillOrderWithSendcloud(
  orderId: string,
  options: CreateSendcloudParcelOptions = {}
): Promise<FulfillOrderSagaResult> {
  if (!orderId || typeof orderId !== 'string' || !orderId.trim()) {
    throw new Error('fulfillOrderWithSendcloud requiere un orderId válido.');
  }

  const cleanOrderId = orderId.trim();
  const orderRef = adminDB.collection('orders').doc(cleanOrderId) as DocumentReference;
  const lockId = crypto.randomUUID();

  // ===========================================================================
  // PASO 1 DE LA SAGA: Barrera de seguridad `canFulfillOrder` + Lock `FULFILLMENT_QUEUED`
  // ===========================================================================
  const preFlight = await adminDB.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      throw new Error(`El pedido '${cleanOrderId}' no existe en Firestore.`);
    }

    const order = orderSnap.data() as OrderDocument;
    const nowMillis = Date.now();

    if (order.status === 'SHIPPED' && order.sendcloudParcelId && order.trackingNumber) {
      return {
        alreadyShipped: true,
        blockedReason: null,
        order,
      };
    }

    if (
      order.status === 'FULFILLMENT_QUEUED' &&
      order.fulfillmentLock?.expiresAt &&
      typeof order.fulfillmentLock.expiresAt.toMillis === 'function' &&
      order.fulfillmentLock.expiresAt.toMillis() > nowMillis
    ) {
      return {
        alreadyShipped: false,
        blockedReason: `El pedido '${cleanOrderId}' ya está siendo procesado por otro worker (lock '${order.fulfillmentLock.lockId}').`,
        order,
      };
    }

    const securityCheck = canFulfillOrder(order);
    if (!securityCheck.allowed) {
      return {
        alreadyShipped: false,
        blockedReason: securityCheck.reason,
        order,
      };
    }

    const now = Timestamp.now();
    const lockExpiresAt = Timestamp.fromMillis(nowMillis + FULFILLMENT_LOCK_TTL_MS);

    await transitionOrderState(tx, orderRef, 'FULFILLMENT_QUEUED', {
      actor: 'sendcloud_worker',
      reason: `Pre-envío validado (canFulfillOrder OK). Lock transaccional adquirido (${lockId}).`,
      extra: {
        lockId,
        requestLabel: options.useFraudGracePeriod ? false : options.requestLabel ?? true,
      },
    });

    tx.update(orderRef, {
      fulfillmentLock: {
        lockId,
        lockedAt: now,
        expiresAt: lockExpiresAt,
      },
      updatedAt: now,
    });

    return {
      alreadyShipped: false,
      blockedReason: null,
      order: {
        ...order,
        id: order.id || cleanOrderId,
        status: 'FULFILLMENT_QUEUED' as const,
      },
    };
  });

  if (preFlight.alreadyShipped) {
    return {
      success: true,
      orderId: cleanOrderId,
      status: 'SHIPPED',
      sendcloudParcelId: preFlight.order.sendcloudParcelId,
      trackingNumber: preFlight.order.trackingNumber,
      trackingUrl: preFlight.order.trackingUrl,
      labelUrl: preFlight.order.labelUrl ?? null,
      deferredByGracePeriod: false,
      needsFulfillmentRetry: false,
      errorMessage: null,
    };
  }

  if (preFlight.blockedReason) {
    return {
      success: false,
      orderId: cleanOrderId,
      status: preFlight.order.status,
      sendcloudParcelId: preFlight.order.sendcloudParcelId ?? null,
      trackingNumber: preFlight.order.trackingNumber ?? null,
      trackingUrl: preFlight.order.trackingUrl ?? null,
      labelUrl: preFlight.order.labelUrl ?? null,
      deferredByGracePeriod: false,
      needsFulfillmentRetry: false,
      errorMessage: preFlight.blockedReason,
    };
  }

  // ===========================================================================
  // PASO 2 DE LA SAGA: Llamada externa a Sendcloud API
  // ===========================================================================
  let parcelResult: SendcloudParcelResult;
  try {
    parcelResult = await createSendcloudParcel(preFlight.order, options);
  } catch (err) {
    // =========================================================================
    // PASO 3B DE LA SAGA (ROLLBACK COMPENSATORIO):
    // Registra `fulfillmentError`, revierte a `PAID_VERIFIED` y activa `needsFulfillmentRetry: true`
    // =========================================================================
    const isSendcloudErr = err instanceof SendcloudApiError;
    const errorMsg = err instanceof Error ? err.message : 'Error desconocido al llamar a Sendcloud API';
    const httpStatus = isSendcloudErr ? err.httpStatus : null;
    const errorCode = isSendcloudErr ? err.code : 'SENDCLOUD_UNEXPECTED_ERROR';

    await adminDB.runTransaction(async (tx) => {
      const latestSnap = await tx.get(orderRef);
      if (!latestSnap.exists) return;

      const latestOrder = latestSnap.data() as OrderDocument;
      const now = Timestamp.now();
      const previousAttempts = latestOrder.fulfillmentError?.attemptCount ?? 0;

      const fulfillmentError: OrderFulfillmentError = {
        message: errorMsg,
        httpStatus,
        code: errorCode,
        attemptCount: previousAttempts + 1,
        failedAt: now,
      };

      if (latestOrder.status === 'FULFILLMENT_QUEUED') {
        await transitionOrderState(tx, orderRef, 'PAID_VERIFIED', {
          actor: 'sendcloud_worker',
          errorCode,
          errorMessage: errorMsg,
          reason: `Rollback de Saga a PAID_VERIFIED por fallo en Sendcloud API (${errorCode}): ${errorMsg}`,
          extra: {
            httpStatus,
            attemptCount: fulfillmentError.attemptCount,
          },
        });
      }

      tx.update(orderRef, {
        fulfillmentError,
        needsFulfillmentRetry: true,
        fulfillmentLock: null,
        updatedAt: now,
      });

      const queueRef = adminDB.collection('fulfillment_queue').doc(cleanOrderId) as DocumentReference;
      tx.set(
        queueRef,
        {
          orderId: cleanOrderId,
          status: 'RETRY_PENDING',
          attempts: fulfillmentError.attemptCount,
          lastError: errorMsg,
          lastErrorCode: errorCode,
          updatedAt: now,
        },
        { merge: true }
      );
    });

    return {
      success: false,
      orderId: cleanOrderId,
      status: 'PAID_VERIFIED',
      sendcloudParcelId: null,
      trackingNumber: null,
      trackingUrl: null,
      labelUrl: null,
      deferredByGracePeriod: false,
      needsFulfillmentRetry: true,
      errorMessage: errorMsg,
    };
  }

  // ===========================================================================
  // PASO 3A DE LA SAGA (PERSISTENCIA DE ÉXITO):
  // Guarda `sendcloudParcelId`, `trackingNumber`, `trackingUrl` y `labelUrl`, y pasa a `SHIPPED`
  // ===========================================================================
  const finalResult = await adminDB.runTransaction(async (tx) => {
    const latestSnap = await tx.get(orderRef);
    if (!latestSnap.exists) {
      throw new Error(`El pedido '${cleanOrderId}' desapareció tras crear el paquete en Sendcloud.`);
    }

    const latestOrder = latestSnap.data() as OrderDocument;
    const now = Timestamp.now();

    const effectiveTrackingNumber =
      parcelResult.trackingNumber ||
      (parcelResult.requestLabelExecuted ? `SC-${parcelResult.sendcloudParcelId}` : null);

    if (effectiveTrackingNumber && latestOrder.status !== 'DISPUTED_FREEZE') {
      await transitionOrderState(tx, orderRef, 'SHIPPED', {
        actor: 'sendcloud_worker',
        sendcloudParcelId: parcelResult.sendcloudParcelId,
        trackingNumber: effectiveTrackingNumber,
        trackingUrl: parcelResult.trackingUrl,
        labelUrl: parcelResult.labelUrl,
        carrier: parcelResult.carrier,
        reason: `Etiqueta creada en Sendcloud (parcelId: ${parcelResult.sendcloudParcelId}, tracking: ${effectiveTrackingNumber}).`,
      });

      tx.update(orderRef, {
        sendcloudParcelId: parcelResult.sendcloudParcelId,
        trackingNumber: effectiveTrackingNumber,
        trackingUrl: parcelResult.trackingUrl,
        labelUrl: parcelResult.labelUrl,
        carrier: parcelResult.carrier,
        logisticsStatus: 'announced',
        logisticsStatusId: parcelResult.statusId,
        logisticsStatusMessage: parcelResult.statusMessage,
        fulfillmentLock: null,
        fulfillmentError: null,
        needsFulfillmentRetry: false,
        updatedAt: now,
      });

      const queueRef = adminDB.collection('fulfillment_queue').doc(cleanOrderId) as DocumentReference;
      tx.set(
        queueRef,
        {
          orderId: cleanOrderId,
          status: 'COMPLETED',
          sendcloudParcelId: parcelResult.sendcloudParcelId,
          trackingNumber: effectiveTrackingNumber,
          completedAt: now,
          updatedAt: now,
        },
        { merge: true }
      );

      return {
        status: 'SHIPPED' as const,
        trackingNumber: effectiveTrackingNumber,
        deferredByGracePeriod: false,
      };
    }

    const gracePeriodUntil = Timestamp.fromMillis(now.toMillis() + FRAUD_GRACE_PERIOD_MS);

    tx.update(orderRef, {
      sendcloudParcelId: parcelResult.sendcloudParcelId,
      trackingUrl: parcelResult.trackingUrl,
      labelUrl: parcelResult.labelUrl,
      carrier: parcelResult.carrier,
      logisticsStatus: 'pending',
      logisticsStatusId: parcelResult.statusId,
      logisticsStatusMessage: parcelResult.statusMessage,
      labelGracePeriodUntil: gracePeriodUntil,
      fulfillmentLock: null,
      fulfillmentError: null,
      needsFulfillmentRetry: false,
      updatedAt: now,
    });

    return {
      status: latestOrder.status,
      trackingNumber: null,
      deferredByGracePeriod: true,
    };
  });

  return {
    success: true,
    orderId: cleanOrderId,
    status: finalResult.status,
    sendcloudParcelId: parcelResult.sendcloudParcelId,
    trackingNumber: finalResult.trackingNumber,
    trackingUrl: parcelResult.trackingUrl,
    labelUrl: parcelResult.labelUrl,
    deferredByGracePeriod: finalResult.deferredByGracePeriod,
    needsFulfillmentRetry: false,
    errorMessage: null,
  };
}

export interface CancelSendcloudParcelResult {
  cancelled: boolean;
  alreadyHandedToCarrier: boolean;
  httpStatus: number | null;
  status: string;
  message: string;
}

/**
 * Evalúa si un paquete con `sendcloudParcelId` aún puede ser cancelado antes de ser entregado al transportista.
 */
export function isParcelEligibleForCancellation(order: Partial<OrderDocument> | null | undefined): boolean {
  if (!order || order.sendcloudParcelId === null || order.sendcloudParcelId === undefined || order.sendcloudParcelId === '') {
    return false;
  }
  const logistics = order.logisticsStatus;
  if (logistics === 'delivered' || logistics === 'in_transit' || logistics === 'cancelled') {
    return false;
  }
  return true;
}

/**
 * Freno de emergencia físico en Sendcloud (`POST https://panel.sendcloud.sc/api/v2/parcels/{id}/cancel`).
 */
export async function cancelSendcloudParcel(
  sendcloudParcelId: number | string,
  timeoutMs = SENDCLOUD_HTTP_TIMEOUT_MS
): Promise<CancelSendcloudParcelResult> {
  const cleanId = String(sendcloudParcelId).trim();
  if (!cleanId) {
    return {
      cancelled: false,
      alreadyHandedToCarrier: false,
      httpStatus: null,
      status: 'invalid_id',
      message: 'El identificador sendcloudParcelId está vacío.',
    };
  }

  let authHeader: string;
  try {
    authHeader = getSendcloudBasicAuthHeader();
  } catch (envErr) {
    return {
      cancelled: false,
      alreadyHandedToCarrier: false,
      httpStatus: null,
      status: 'missing_credentials',
      message: envErr instanceof Error ? envErr.message : 'Faltan credenciales de Sendcloud.',
    };
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${SENDCLOUD_API_BASE_URL}/parcels/${encodeURIComponent(cleanId)}/cancel`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutHandle);

    let parsed: { status?: string; message?: string; error?: { message?: string } } | null = null;
    try {
      const text = await response.text();
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (response.status === 200 || response.status === 202) {
      return {
        cancelled: true,
        alreadyHandedToCarrier: false,
        httpStatus: response.status,
        status: parsed?.status || 'cancelled',
        message: parsed?.message || 'Etiqueta/paquete cancelado exitosamente en Sendcloud.',
      };
    }

    if (response.status === 410) {
      return {
        cancelled: true,
        alreadyHandedToCarrier: false,
        httpStatus: 410,
        status: 'already_cancelled',
        message: parsed?.message || 'El paquete ya había sido cancelado previamente en Sendcloud.',
      };
    }

    const errMsg =
      parsed?.message ||
      parsed?.error?.message ||
      `Sendcloud rechazó la cancelación con HTTP ${response.status}.`;

    return {
      cancelled: false,
      alreadyHandedToCarrier: response.status === 400 || response.status === 422,
      httpStatus: response.status,
      status: parsed?.status || 'cancellation_rejected',
      message: errMsg,
    };
  } catch (err) {
    clearTimeout(timeoutHandle);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      cancelled: false,
      alreadyHandedToCarrier: false,
      httpStatus: null,
      status: 'network_error',
      message: `Error de red al cancelar paquete '${cleanId}' en Sendcloud: ${msg}`,
    };
  }
}
