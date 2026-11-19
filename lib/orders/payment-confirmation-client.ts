'use client';

/**
 * @file lib/orders/payment-confirmation-client.ts
 * Flujo Cliente Zero-Trust para `stripe.confirmPayment()` y Verificación en Tiempo Real en `/checkout/processing`.
 *
 * PRINCIPIO DE ARQUITECTURA:
 * - Ni la resolución de `stripe.confirmPayment()` ni los query params `?redirect_status=succeeded` en
 *   `/checkout/processing?orderId=...` constituyen prueba de pago.
 * - La única fuente de verdad es el documento `orders/{orderId}` en Firestore tras ser actualizado por el
 *   webhook firmado (`payment_intent.succeeded` -> `PAID_VERIFIED`).
 */

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import type { Stripe, StripeElements } from '@stripe/stripe-js';
import { db } from '@/lib/firebase/client';
import type { OrderStatus } from '@/types/order';

export interface ConfirmOrderPaymentParams {
  stripe: Stripe;
  elements: StripeElements;
  orderId: string;
  originUrl?: string;
}

export interface ConfirmOrderPaymentOutcome {
  redirectedToProcessing: boolean;
  processingUrl: string;
  errorMessage: string | null;
}

/**
 * Dispara `stripe.confirmPayment()` apuntando a `/checkout/processing?orderId=...`.
 * Redirige siempre a la sala de espera sin asumir jamás en el cliente que el pedido ya está `PAID_VERIFIED`.
 */
export async function confirmOrderPaymentWithStripe({
  stripe,
  elements,
  orderId,
  originUrl,
}: ConfirmOrderPaymentParams): Promise<ConfirmOrderPaymentOutcome> {
  const baseUrl =
    originUrl || (typeof window !== 'undefined' ? window.location.origin : '');
  const processingUrl = `${baseUrl}/checkout/processing?orderId=${encodeURIComponent(orderId)}`;

  const { error, paymentIntent } = await stripe.confirmPayment({
    elements,
    confirmParams: {
      return_url: processingUrl,
    },
    redirect: 'if_required',
  });

  if (error) {
    return {
      redirectedToProcessing: false,
      processingUrl,
      errorMessage: error.message || 'No se pudo procesar el método de pago.',
    };
  }

  if (paymentIntent && typeof window !== 'undefined') {
    window.location.assign(processingUrl);
  }

  return {
    redirectedToProcessing: true,
    processingUrl,
    errorMessage: null,
  };
}

export type ClientPaymentVerificationPhase =
  | 'WAITING_WEBHOOK'
  | 'VERIFIED_PAID'
  | 'RETRYABLE_FAILURE'
  | 'TERMINAL_FAILURE';

export interface OrderRealtimeVerificationState {
  loading: boolean;
  status: OrderStatus | null;
  phase: ClientPaymentVerificationPhase;
  isPaidVerified: boolean;
  canRetryPayment: boolean;
  trackingNumber: string | null;
  lastErrorMessage: string | null;
  connectionError: string | null;
}

const VERIFIED_PAID_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'PAID_VERIFIED',
  'FULFILLMENT_QUEUED',
  'SHIPPED',
]);

function mapStatusToPhase(status: OrderStatus | null): ClientPaymentVerificationPhase {
  if (!status) return 'WAITING_WEBHOOK';
  if (VERIFIED_PAID_STATUSES.has(status)) return 'VERIFIED_PAID';
  if (status === 'PAYMENT_FAILED') return 'RETRYABLE_FAILURE';
  if (status === 'STOCK_RESERVED' || status === 'PAYMENT_PROCESSING' || status === 'DRAFT') {
    return 'WAITING_WEBHOOK';
  }
  return 'TERMINAL_FAILURE';
}

/**
 * Hook para la página `/checkout/processing?orderId=...`.
 * Se suscribe en tiempo real con `onSnapshot` al documento `orders/{orderId}` en Firestore
 * hasta que el estado pase a `PAID_VERIFIED` (o `FULFILLMENT_QUEUED` / `SHIPPED`).
 */
export function useOrderPaymentVerification(orderId: string | null): OrderRealtimeVerificationState {
  const [state, setState] = useState<OrderRealtimeVerificationState>({
    loading: Boolean(orderId),
    status: null,
    phase: 'WAITING_WEBHOOK',
    isPaidVerified: false,
    canRetryPayment: false,
    trackingNumber: null,
    lastErrorMessage: null,
    connectionError: null,
  });

  useEffect(() => {
    const firestoreDb = db;
    if (!orderId || !firestoreDb) {
      setState((prev) => ({
        ...prev,
        loading: false,
        connectionError: !orderId ? 'Falta el identificador del pedido (orderId).' : 'Cliente Firestore no disponible.',
      }));
      return;
    }

    const orderDocRef = doc(firestoreDb, 'orders', orderId);

    const unsubscribe = onSnapshot(
      orderDocRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setState({
            loading: false,
            status: null,
            phase: 'TERMINAL_FAILURE',
            isPaidVerified: false,
            canRetryPayment: false,
            trackingNumber: null,
            lastErrorMessage: 'El pedido solicitado no existe.',
            connectionError: null,
          });
          return;
        }

        const data = snapshot.data();
        const status = (data?.status as OrderStatus) ?? null;
        const phase = mapStatusToPhase(status);

        setState({
          loading: false,
          status,
          phase,
          isPaidVerified: status !== null && VERIFIED_PAID_STATUSES.has(status),
          canRetryPayment: status === 'PAYMENT_FAILED',
          trackingNumber: typeof data?.trackingNumber === 'string' ? data.trackingNumber : null,
          lastErrorMessage: data?.lastError?.message ?? null,
          connectionError: null,
        });
      },
      (err) => {
        setState((prev) => ({
          ...prev,
          loading: false,
          connectionError: err.message || 'Error escuchando el estado del pedido en tiempo real.',
        }));
      }
    );

    return () => unsubscribe();
  }, [orderId]);

  return state;
}
