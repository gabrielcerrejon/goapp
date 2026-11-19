/**
 * @file app/api/checkout/create-payment-intent/route.ts
 * Módulo 2: Creación Segura e Idempotente de PaymentIntent en Stripe conectada con Firestore.
 */

import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { EnvGuardError } from '@/lib/config/env';
import type { OrderDocument, OrderStatus } from '@/types/order';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Margen mínimo de seguridad antes de que caduque la reserva de stock: 2 minutos (120.000 ms) */
const RESERVATION_SAFETY_MARGIN_MS = 2 * 60 * 1000;

/** Importe mínimo exigido por Stripe para pagos en EUR: 50 céntimos (0.50 EUR) */
const MIN_STRIPE_AMOUNT_CENTS = 50;

/** Estados desde los cuales es legal iniciar o reintentar el cobro */
const PAYABLE_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'STOCK_RESERVED',
  'PAYMENT_FAILED',
]);

class CheckoutPaymentError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'CheckoutPaymentError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface CreatePaymentIntentRequestBody {
  orderId?: unknown;
  [key: string]: unknown;
}

function resolveTimestampMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function handleCreatePaymentIntentError(error: unknown): NextResponse {
  if (error instanceof EnvGuardError || (error as { name?: string })?.name === 'EnvGuardError') {
    const envErr = error as EnvGuardError;
    return NextResponse.json(
      {
        error: envErr.message,
        code: 'MISSING_ENV_KEY',
      },
      { status: 500 }
    );
  }

  if (error instanceof CheckoutPaymentError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof Stripe.errors.StripeError) {
    console.error(`[CreatePaymentIntent] [StripeError: ${error.type}]`, {
      code: error.code,
      declineCode: error.decline_code,
      requestId: error.requestId,
      statusCode: error.statusCode,
      message: error.message,
    });

    if (error instanceof Stripe.errors.StripeCardError) {
      return NextResponse.json(
        {
          error: error.message || 'La tarjeta fue rechazada por la entidad emisora.',
          code: error.code || 'STRIPE_CARD_ERROR',
          declineCode: error.decline_code || null,
          requestId: error.requestId || null,
        },
        { status: 402 }
      );
    }

    if (error instanceof Stripe.errors.StripeIdempotencyError) {
      return NextResponse.json(
        {
          error: 'Conflicto de idempotencia en Stripe al crear la intención de pago.',
          code: 'STRIPE_IDEMPOTENCY_ERROR',
          requestId: error.requestId || null,
        },
        { status: 409 }
      );
    }

    if (error instanceof Stripe.errors.StripeRateLimitError) {
      return NextResponse.json(
        {
          error: 'Demasiadas peticiones simultáneas a la pasarela de pagos. Inténtalo de nuevo en unos segundos.',
          code: 'STRIPE_RATE_LIMIT',
          requestId: error.requestId || null,
        },
        { status: 429 }
      );
    }

    if (error instanceof Stripe.errors.StripeInvalidRequestError) {
      return NextResponse.json(
        {
          error: 'Parámetros inválidos al comunicarse con la pasarela de pago.',
          code: error.code || 'STRIPE_INVALID_REQUEST',
          param: error.param || null,
          requestId: error.requestId || null,
        },
        { status: 400 }
      );
    }

    if (
      error instanceof Stripe.errors.StripeAuthenticationError ||
      error instanceof Stripe.errors.StripePermissionError
    ) {
      return NextResponse.json(
        {
          error: 'Error de configuración o credenciales con el proveedor de pagos.',
          code: 'STRIPE_CONFIGURATION_ERROR',
          requestId: error.requestId || null,
        },
        { status: 500 }
      );
    }

    if (
      error instanceof Stripe.errors.StripeConnectionError ||
      error instanceof Stripe.errors.StripeAPIError
    ) {
      return NextResponse.json(
        {
          error: 'El servicio de pagos de Stripe no está disponible temporalmente. Por favor, reintenta.',
          code: 'STRIPE_UPSTREAM_UNAVAILABLE',
          requestId: error.requestId || null,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        error: 'Error procesando la intención de pago con Stripe.',
        code: error.code || 'STRIPE_UNKNOWN_ERROR',
        requestId: error.requestId || null,
      },
      { status: error.statusCode || 502 }
    );
  }

  console.error('[CreatePaymentIntent] Error inesperado:', error);
  return NextResponse.json(
    {
      error: 'Error interno al inicializar el pago.',
      code: 'INTERNAL_SERVER_ERROR',
    },
    { status: 500 }
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    let body: CreatePaymentIntentRequestBody;
    try {
      body = (await request.json()) as CreatePaymentIntentRequestBody;
    } catch {
      throw new CheckoutPaymentError(
        'El cuerpo de la petición debe ser un JSON válido.',
        400,
        'INVALID_JSON_BODY'
      );
    }

    const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
    if (!orderId) {
      throw new CheckoutPaymentError(
        'El campo "orderId" es obligatorio.',
        400,
        'MISSING_ORDER_ID'
      );
    }

    const stripe = getStripe();
    const orderRef = adminDB.collection('orders').doc(orderId) as DocumentReference;

    const txContext = await adminDB.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new CheckoutPaymentError(
          `El pedido '${orderId}' no existe.`,
          404,
          'ORDER_NOT_FOUND'
        );
      }

      const order = orderSnap.data() as OrderDocument;
      const currentStatus = order.status;

      if (!PAYABLE_ORDER_STATUSES.has(currentStatus)) {
        throw new CheckoutPaymentError(
          `El pedido '${orderId}' no admite inicio de cobro desde su estado actual ('${currentStatus}').`,
          409,
          'ORDER_NOT_IN_PAYABLE_STATE'
        );
      }

      const nowMillis = Date.now();
      const expiresAtMillis = resolveTimestampMillis(order.reservationExpiresAt ?? order.expiresAt);

      if (expiresAtMillis === null) {
        throw new CheckoutPaymentError(
          `El pedido '${orderId}' carece de marca de expiración de reserva ('reservationExpiresAt').`,
          422,
          'MISSING_RESERVATION_EXPIRATION'
        );
      }

      const remainingWindowMs = expiresAtMillis - nowMillis;
      if (remainingWindowMs < RESERVATION_SAFETY_MARGIN_MS) {
        throw new CheckoutPaymentError(
          `La reserva de stock del pedido '${orderId}' ha expirado o está a menos de 2 minutos de caducar.`,
          409,
          'RESERVATION_EXPIRED_OR_TOO_CLOSE'
        );
      }

      const authoritativeTotalAmount =
        typeof order.totalAmount === 'number' && Number.isFinite(order.totalAmount)
          ? order.totalAmount
          : typeof order.total === 'number' && Number.isFinite(order.total)
          ? order.total
          : typeof order.totalCents === 'number' && Number.isFinite(order.totalCents)
          ? order.totalCents / 100
          : NaN;

      const amountInCents = Math.round(authoritativeTotalAmount * 100);

      if (!Number.isInteger(amountInCents) || amountInCents < MIN_STRIPE_AMOUNT_CENTS) {
        throw new CheckoutPaymentError(
          `El importe del pedido (${amountInCents} céntimos) es inferior al mínimo permitido por Stripe (50 céntimos / 0.50 EUR).`,
          422,
          'AMOUNT_BELOW_STRIPE_MINIMUM'
        );
      }

      const resolvedUserId = String(order.userId ?? order.uid ?? 'guest');
      const existingPaymentIntentId =
        typeof order.stripePaymentIntentId === 'string' && order.stripePaymentIntentId.trim()
          ? order.stripePaymentIntentId.trim()
          : null;

      return {
        orderId: order.id || orderId,
        userId: resolvedUserId,
        customerEmail: order.customer?.email || null,
        amountInCents,
        existingPaymentIntentId,
        reservationExpiresAtIso: new Date(expiresAtMillis).toISOString(),
      };
    });

    let paymentIntent: Stripe.PaymentIntent;
    let reusedExisting = false;

    if (txContext.existingPaymentIntentId) {
      const existingPi = await stripe.paymentIntents.retrieve(txContext.existingPaymentIntentId);

      if (existingPi.status === 'succeeded') {
        throw new CheckoutPaymentError(
          `El PaymentIntent '${existingPi.id}' asociado al pedido '${txContext.orderId}' ya fue cobrado con éxito.`,
          409,
          'PAYMENT_INTENT_ALREADY_SUCCEEDED'
        );
      }

      if (existingPi.status !== 'canceled') {
        reusedExisting = true;
        if (
          existingPi.amount !== txContext.amountInCents ||
          existingPi.metadata?.orderId !== txContext.orderId ||
          existingPi.metadata?.userId !== txContext.userId
        ) {
          paymentIntent = await stripe.paymentIntents.update(existingPi.id, {
            amount: txContext.amountInCents,
            metadata: {
              ...existingPi.metadata,
              orderId: txContext.orderId,
              userId: txContext.userId,
            },
          });
        } else {
          paymentIntent = existingPi;
        }
      } else {
        paymentIntent = await stripe.paymentIntents.create(
          {
            amount: txContext.amountInCents,
            currency: 'eur',
            capture_method: 'automatic',
            automatic_payment_methods: { enabled: true },
            receipt_email: txContext.customerEmail || undefined,
            metadata: {
              orderId: txContext.orderId,
              userId: txContext.userId,
            },
          },
          {
            idempotencyKey: `create_pi_${txContext.orderId}_after_${existingPi.id}`,
          }
        );
      }
    } else {
      paymentIntent = await stripe.paymentIntents.create(
        {
          amount: txContext.amountInCents,
          currency: 'eur',
          capture_method: 'automatic',
          automatic_payment_methods: { enabled: true },
          receipt_email: txContext.customerEmail || undefined,
          metadata: {
            orderId: txContext.orderId,
            userId: txContext.userId,
          },
        },
        {
          idempotencyKey: `create_pi_${txContext.orderId}`,
        }
      );
    }

    if (!paymentIntent.client_secret) {
      throw new CheckoutPaymentError(
        `Stripe no devolvió un 'client_secret' válido para el PaymentIntent '${paymentIntent.id}'.`,
        502,
        'MISSING_STRIPE_CLIENT_SECRET'
      );
    }

    await adminDB.runTransaction(async (tx) => {
      const latestSnap = await tx.get(orderRef);
      if (!latestSnap.exists) {
        throw new CheckoutPaymentError(
          `El pedido '${txContext.orderId}' desapareció durante la vinculación del PaymentIntent.`,
          404,
          'ORDER_NOT_FOUND_ON_SAVE'
        );
      }

      const latestOrder = latestSnap.data() as OrderDocument;
      if (!PAYABLE_ORDER_STATUSES.has(latestOrder.status)) {
        throw new CheckoutPaymentError(
          `El estado del pedido cambió concurrentemente a '${latestOrder.status}' mientras se negociaba con Stripe.`,
          409,
          'CONCURRENT_ORDER_STATE_CHANGE'
        );
      }

      if (latestOrder.stripePaymentIntentId !== paymentIntent.id) {
        tx.update(orderRef, {
          stripePaymentIntentId: paymentIntent.id,
          updatedAt: Timestamp.now(),
        });
      }
    });

    return NextResponse.json(
      {
        orderId: txContext.orderId,
        paymentIntentId: paymentIntent.id,
        clientSecret: paymentIntent.client_secret,
        amountCents: paymentIntent.amount,
        currency: paymentIntent.currency,
        reusedExistingPaymentIntent: reusedExisting,
        reservationExpiresAt: txContext.reservationExpiresAtIso,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleCreatePaymentIntentError(error);
  }
}
