/**
 * @file src/lib/payments/types.ts
 * Definiciones canónicas de tipos para el subsistema de pagos y pedidos.
 * 
 * Regla de Oro:
 * - El dinero SIEMPRE se maneja en céntimos (enteros positivos). Nunca floats.
 * - Dos ejes independientes: `status` del pedido y objeto verificado `payment`.
 */

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'canceled';

export type PaymentStatus =
  | 'unpaid'
  | 'paid'
  | 'partially_refunded'
  | 'refunded';

export interface RefundRecord {
  id: string; // re_...
  amountCents: number; // En céntimos enteros
  createdAt: string; // ISO 8601
  reason?: string;
}

export interface OrderPayment {
  status: PaymentStatus;
  capturedCents: number;
  feeCents: number;
  refunds: RefundRecord[];
  currency: string;
  livemode: boolean;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  stripeChargeId: string | null;
  paidAt: string | null;
}

/**
 * Cifras derivadas obligatorias (nunca editables por cliente ni admin):
 * - Bruto real = capturedCents - suma(reembolsos)
 * - Neto real = capturedCents - feeCents - suma(reembolsos)
 */
export function getGrossCents(payment: OrderPayment | null | undefined): number {
  if (!payment || payment.status === 'unpaid') return 0;
  const totalRefunded = (payment.refunds || []).reduce((acc, r) => acc + (r.amountCents || 0), 0);
  return Math.max(0, (payment.capturedCents || 0) - totalRefunded);
}

export function getNetCents(payment: OrderPayment | null | undefined): number {
  if (!payment || payment.status === 'unpaid') return 0;
  const totalRefunded = (payment.refunds || []).reduce((acc, r) => acc + (r.amountCents || 0), 0);
  return Math.max(0, (payment.capturedCents || 0) - (payment.feeCents || 0) - totalRefunded);
}

export interface OrderAuditEvent {
  previousStatus: string;
  newStatus: string;
  source: 'webhook' | 'cron' | 'admin' | 'checkout';
  eventId?: string | null;
  reason?: string;
  metadata?: Record<string, unknown>;
  timestamp: string; // ISO 8601
}

export interface PaymentIncident {
  id?: string;
  orderId?: string | null;
  eventId?: string | null;
  stripeSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  stripeChargeId?: string | null;
  type:
    | 'late_payment_on_canceled'
    | 'amount_mismatch'
    | 'currency_mismatch'
    | 'livemode_mismatch'
    | 'missing_order_id'
    | 'dispute_created'
    | 'chargeback'
    | 'stripe_error'
    | string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  details: Record<string, unknown>;
  resolved: boolean;
  createdAt: string; // ISO 8601
}

export interface PaymentsHealth {
  ok: boolean;
  livemode: boolean;
  secretKeyValid: boolean;
  webhookSecretConfigured: boolean;
  webhookEndpointConfigured: boolean;
  missingEvents: string[];
  latestWebhookAt: string | null;
  issues: string[];
}
