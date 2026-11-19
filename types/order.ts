/**
 * @file types/order.ts
 * Esquema de Datos Determinista y Tipado Estricto para Pedidos en Firestore (Módulo 1).
 */

import type { Timestamp } from 'firebase-admin/firestore';

/**
 * Estados estrictos de la Máquina de Estados Determinista del Pedido.
 */
export const ORDER_STATUSES = [
  'DRAFT',                        // Creado, sin reserva de stock
  'STOCK_RESERVED',               // Stock bloqueado temporalmente con expiresAt / reservationExpiresAt
  'PAYMENT_PROCESSING',           // Método asíncrono pendiente de compensación bancaria (ej. SEPA)
  'PAID_VERIFIED',                // Dinero confirmado en firme por webhook payment_intent.succeeded
  'FULFILLMENT_QUEUED',           // Listo para enviar a Sendcloud
  'SHIPPED',                      // Etiqueta creada en Sendcloud (incluye sendcloudParcelId y trackingNumber)
  'PAYMENT_FAILED',               // Intento fallido, permite reintento mientras no expire la reserva
  'EXPIRED',                      // Reserva caducada sin pago
  'REFUND_PENDING',               // Reembolso solicitado y en proceso en Stripe
  'REFUNDED',                     // Reembolso confirmado
  'REFUND_FAILED',                // Fallo técnico o financiero al ejecutar el reembolso
  'DISPUTED_FREEZE',              // Bloqueo total operativo por contracargo/disputa (charge.dispute.created)
  'COMPENSATING_REFUND_REQUIRED', // Pago tardío recibido sobre un pedido EXPIRED sin stock disponible
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Entrada de carrito recibida desde la capa de presentación/API.
 * IMPORTANTE: Cualquier precio enviado por el cliente es ignorado deliberadamente.
 */
export interface CartItemInput {
  productId: string;
  variantId?: string | null;
  optionValue?: string | null;
  quantity: number;
}

/**
 * Línea de pedido validada y congelada con precios leídos exclusivamente desde Firestore.
 */
export interface OrderLineItem {
  productId: string;
  variantId: string | null;
  optionValue: string | null;
  sku: string | null;
  name: string;
  image: string | null;
  quantity: number;
  /** Precio unitario en céntimos (entero) para evitar errores de coma flotante */
  unitPriceCents: number;
  /** Precio unitario en unidad monetaria estándar (ej. EUR) */
  unitPrice: number;
  /** Subtotal de la línea en céntimos (`unitPriceCents * quantity`) */
  subtotalCents: number;
  /** Subtotal de la línea en unidad monetaria estándar */
  subtotal: number;
  currency: string;
  weightGrams?: number;
}

/**
 * Dirección postal normalizada para envío y facturación.
 */
export interface OrderAddress {
  recipientName: string;
  line1: string;
  line2?: string | null;
  city: string;
  stateOrProvince?: string | null;
  postalCode: string;
  countryCode: string; // ISO 3166-1 alpha-2 (ej. 'ES')
  phone?: string | null;
}

/**
 * Punto de recogida (Service Point de Sendcloud), si aplica.
 */
export interface OrderPickupPoint {
  pointId: string | number;
  pointName: string;
  pointAddress: string;
  pointPostalCode: string;
  pointCity: string;
  carrier?: string | null;
}

/**
 * Datos del comprador requeridos para crear el pedido y reservar stock.
 */
export interface OrderCustomerInput {
  uid?: string | null;
  email: string;
  fullName: string;
  phone?: string | null;
  shippingAddress: OrderAddress;
  billingAddress?: OrderAddress | null;
  shippingMethod?: 'home_delivery' | 'service_point' | 'express';
  pickupPoint?: OrderPickupPoint | null;
  currency?: string;
  notes?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Desglose financiero inmutable calculado en servidor desde Firestore.
 */
export interface OrderPricingBreakdown {
  currency: string;
  subtotalCents: number;
  shippingCostCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  subtotal: number;
  shippingCost: number;
  discount: number;
  tax: number;
  total: number;
}

/**
 * Metadatos requeridos/opcionales al ejecutar una transición de estado.
 */
export interface OrderTransitionMetadata {
  /** Timestamp Unix (segundos) del evento de Stripe (`event.created`) */
  stripeEventCreated?: number;
  /** ID único del evento de Stripe (`evt_...`) */
  stripeEventId?: string;
  /** Tipo de evento de Stripe (`payment_intent.succeeded`, `charge.dispute.created`, etc.) */
  stripeEventType?: string;
  /** ID del PaymentIntent en Stripe (`pi_...`) */
  stripePaymentIntentId?: string;
  /** ID de la sesión de Checkout en Stripe (`cs_...`) */
  stripeCheckoutSessionId?: string;
  /** ID del reembolso en Stripe (`re_...`) */
  stripeRefundId?: string;
  /** ID de la disputa en Stripe (`dp_...` / `du_...`) */
  stripeDisputeId?: string;
  /** ID del paquete generado en Sendcloud (obligatorio al pasar a SHIPPED) */
  sendcloudParcelId?: number | string;
  /** Número de seguimiento del transportista (obligatorio al pasar a SHIPPED) */
  trackingNumber?: string;
  /** URL de seguimiento del envío */
  trackingUrl?: string | null;
  /** URL de descarga de la etiqueta PDF de Sendcloud */
  labelUrl?: string | null;
  /** Nombre o código del transportista */
  carrier?: string | null;
  /** Motivo legible de la transición para auditoría */
  reason?: string;
  /** Actor o subsistema que dispara la transición */
  actor?: 'stripe_webhook' | 'checkout_service' | 'expiration_worker' | 'sendcloud_worker' | 'admin' | 'system';
  /** Código o mensaje de error en caso de fallo de pago o reembolso */
  errorCode?: string | null;
  declineCode?: string | null;
  errorMessage?: string | null;
  /** Metadatos adicionales de contexto para auditoría */
  extra?: Record<string, unknown>;
}

/**
 * Estado logístico sincronizado desde el webhook `parcel_status_changed` de Sendcloud.
 */
export type LogisticsDeliveryStatus =
  | 'pending'
  | 'announced'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'
  | 'exception';

/**
 * Detalle de fallo de expedición en Sendcloud para reintentos del job de reconciliación.
 */
export interface OrderFulfillmentError {
  message: string;
  httpStatus: number | null;
  code: string | null;
  attemptCount: number;
  failedAt: Timestamp;
}

/**
 * Lock distribuido para evitar ejecuciones concurrentes de creación de etiqueta en Sendcloud.
 */
export interface OrderFulfillmentLock {
  lockId: string;
  lockedAt: Timestamp;
  expiresAt: Timestamp;
}

/**
 * Documento inmutable dentro de la subcolección `orders/{orderId}/state_history/{historyId}`.
 */
export interface OrderStateHistoryEntry {
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actor: NonNullable<OrderTransitionMetadata['actor']>;
  reason: string;
  stripeEventId: string | null;
  stripeEventType: string | null;
  stripeEventCreated: number | null;
  sendcloudParcelId: number | string | null;
  trackingNumber: string | null;
  errorCode: string | null;
  declineCode?: string | null;
  errorMessage: string | null;
  extra: Record<string, unknown> | null;
  createdAt: Timestamp;
}

/**
 * Esquema principal del documento `orders/{orderId}` en Firestore.
 */
export interface OrderDocument {
  id: string;
  status: OrderStatus;
  uid: string | null;
  userId: string | null;
  customer: {
    email: string;
    fullName: string;
    phone: string | null;
  };
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress;
  shippingMethod: 'home_delivery' | 'service_point' | 'express';
  pickupPoint: OrderPickupPoint | null;
  items: OrderLineItem[];
  pricing: OrderPricingBreakdown;
  /** Total en céntimos para validación directa contra `paymentIntent.amount` */
  totalCents: number;
  /** Total en unidad monetaria estándar (ej. EUR) */
  total: number;
  /** Alias explícito del importe total en EUR para cálculo `Math.round(order.totalAmount * 100)` */
  totalAmount: number;
  currency: string;

  /** Control de reserva temporal de stock (TTL de 15 minutos) */
  stockReserved: boolean;
  stockDeducted: boolean;
  reservationExpiresAt: Timestamp;
  expiresAt: Timestamp;

  /** Banderas de bloqueo operativo por disputa o alerta temprana de fraude */
  disputeFreeze?: boolean;
  fraudHold?: boolean;

  /** Control de sincronización y protección contra webhooks fuera de orden de Stripe */
  lastStripeEventCreated: number | null;
  lastStripeEventId: string | null;
  lastStripeEventType: string | null;
  stripePaymentIntentId: string | null;
  stripeCheckoutSessionId: string | null;
  stripeRefundId: string | null;
  stripeDisputeId: string | null;

  /** Datos logísticos de Sendcloud (requeridos en estado SHIPPED) */
  sendcloudParcelId: number | string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  labelUrl?: string | null;
  carrier: string | null;
  logisticsStatus?: LogisticsDeliveryStatus;
  logisticsStatusId?: number | null;
  logisticsStatusMessage?: string | null;

  /** Control de Saga y reintentos de fulfillment hacia Sendcloud */
  fulfillmentLock?: OrderFulfillmentLock | null;
  fulfillmentError?: OrderFulfillmentError | null;
  needsFulfillmentRetry?: boolean;
  labelGracePeriodUntil?: Timestamp | null;

  /** Motivo de fallo de reembolso (Casos C2 / C4: expired_or_canceled_card, insufficient_funds, etc.) */
  refundFailureReason?: string | null;

  /** Marcas temporales de ciclo de vida */
  createdAt: Timestamp;
  updatedAt: Timestamp;
  paidAt: Timestamp | null;
  shippedAt: Timestamp | null;
  deliveredAt?: Timestamp | null;
  expiredAt: Timestamp | null;
  refundedAt: Timestamp | null;
  disputedAt: Timestamp | null;

  /** Último error registrado (pago o reembolso) */
  lastError: {
    code: string | null;
    declineCode?: string | null;
    message: string | null;
    at: Timestamp;
  } | null;

  notes: string | null;
  metadata: Record<string, string | number | boolean | null>;
}

/**
 * Esquema de documento en la colección `admin_alerts` para intervención operativa o financiera.
 */
export interface AdminAlertDocument {
  id: string;
  orderId: string;
  type:
    | 'REFUND_FAILED_MANUAL_IBAN_REQUIRED'
    | 'REFUND_FAILED_STRIPE_TOPUP_REQUIRED'
    | 'REFUND_FAILED_GENERIC'
    | 'DISPUTE_EMERGENCY_FREEZE'
    | 'EARLY_FRAUD_WARNING_FREEZE'
    | 'FULFILLMENT_MAX_RETRIES_EXCEEDED';
  severity: 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  title: string;
  description: string;
  requiredAction:
    | 'MANUAL_IBAN_TRANSFER_TO_CUSTOMER'
    | 'TOP_UP_STRIPE_BALANCE'
    | 'STOP_PHYSICAL_SHIPMENT_AND_SUBMIT_EVIDENCE'
    | 'MANUAL_SENDCLOUD_DISPATCH'
    | 'MANUAL_REVIEW';
  stripeEventId: string | null;
  stripePaymentIntentId: string | null;
  stripeRefundId: string | null;
  stripeDisputeId: string | null;
  refundFailureReason: string | null;
  sendcloudParcelId: number | string | null;
  parcelCancellationAttempted: boolean;
  parcelCancellationSucceeded: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
