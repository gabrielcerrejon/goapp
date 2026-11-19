/**
 * @file app/api/cron/reconcile-payments/route.ts
 * Job de Conciliación de Pagos y Red de Seguridad Económica.
 *
 * Flujo:
 * 1. Protegido mediante Authorization: Bearer $CRON_SECRET o cabecera x-cron-secret.
 * 2. Examina pedidos en estado 'pending' con más de 35 minutos de antigüedad.
 *    - Si Stripe confirma que la sesión está pagada: confirma el pedido por el mismo camino seguro que el webhook.
 *    - Si la sesión de Stripe está impagada/abierta: expira la sesión en Stripe y cancela el pedido en Firestore.
 *    - Si no tiene stripeSessionId: cancela el pedido directamente.
 * 3. Compara los importes brutos locales con los de Stripe en la ventana temporal activa y registra cualquier descuadre en payment_incidents.
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp, type Transaction } from 'firebase-admin/firestore';
import { getStripe, getStripeCredentials } from '@/src/lib/payments/config';
import { confirmStripePaymentSafely } from '@/src/lib/payments/confirmation';
import { transitionOrderInTransaction } from '@/src/lib/payments/state-machine';
import { createPaymentIncident } from '@/src/lib/payments/incidents';
import { fulfillOrder as fulfillOrderRaw } from '@/lib/stripe/fulfillment';

const fulfillOrder = fulfillOrderRaw as (params: {
  orderId?: string | null;
  uid?: string | null;
  metadata?: Record<string, any>;
  paymentIntentId?: string | null;
  customerDetails?: Record<string, any>;
  stripeSessionId?: string | null;
  eventId?: string | null;
  eventType?: string;
}) => Promise<any>;

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Verificación en tiempo constante del secreto del cron para prevenir ataques de temporización.
 */
function verifyCronSecret(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = req.headers.get('authorization');
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : null;
  const headerSecret = req.headers.get('x-cron-secret')?.trim() || null;
  const candidate = bearerToken || headerSecret;

  if (!candidate) return false;

  const expectedBuf = Buffer.from(secret, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');

  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return handleReconcile(req);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return handleReconcile(req);
}

async function handleReconcile(req: NextRequest): Promise<NextResponse> {
  if (!verifyCronSecret(req)) {
    return NextResponse.json(
      { error: 'No autorizado: CRON_SECRET ausente o inválido.' },
      { status: 401 }
    );
  }

  const stripe = getStripe();
  const { isLivemode } = getStripeCredentials();
  const nowMs = Date.now();
  const STALE_PENDING_THRESHOLD_MS = 35 * 60 * 1000; // 35 minutos

  const stats = {
    evaluatedOrders: 0,
    confirmedPaid: 0,
    canceledStale: 0,
    canceledNoSession: 0,
    discrepancyFound: false,
    discrepancyDetails: null as any,
  };

  try {
    // 1. Consultar pedidos pendientes en Firestore
    const pendingStatuses = ['pending', 'pending_payment', 'unpaid', 'PENDING_PAYMENT', 'DRAFT'];
    const pendingOrdersSnap = await adminDB
      .collection('orders')
      .where('status', 'in', pendingStatuses)
      .limit(100)
      .get();

    for (const doc of pendingOrdersSnap.docs) {
      const orderData = doc.data() || {};
      const createdAtRaw = orderData.createdAt;
      const createdAtMs = createdAtRaw?.toMillis
        ? createdAtRaw.toMillis()
        : Date.parse(createdAtRaw || 0);

      // Si no ha superado los 35 minutos, no lo tocamos aún (el usuario puede estar pagando)
      if (nowMs - createdAtMs < STALE_PENDING_THRESHOLD_MS) {
        continue;
      }

      stats.evaluatedOrders++;
      const orderRef = doc.ref;
      const sessionId =
        orderData.payment?.stripeSessionId ||
        orderData.stripeCheckoutSessionId ||
        orderData.stripeSessionId;

      const paymentIntentId =
        orderData.payment?.stripePaymentIntentId ||
        orderData.stripePaymentIntentId;

      // CASO A: Pedido sin identificador de Stripe (ni checkoutSessionId ni paymentIntentId) -> Cancelar tras 35 min
      if (!sessionId && !paymentIntentId) {
        await adminDB.runTransaction(async (tx: Transaction) => {
          const freshSnap = await tx.get(orderRef);
          if (!freshSnap.exists) return;
          const freshStatus = freshSnap.data()?.status;
          if (freshStatus === 'canceled' || freshStatus === 'paid') return;

          await transitionOrderInTransaction(
            tx,
            orderRef,
            'canceled',
            {
              source: 'cron',
              reason: 'Timeout de 35 min sin sesión ni PaymentIntent de Stripe registrado',
            },
            {
              'payment.status': 'unpaid',
              canceledAt: Timestamp.now(),
              cancellationReason: 'timeout_no_stripe_session',
            }
          );
        });
        stats.canceledNoSession++;
        continue;
      }

      // CASO B: Tiene paymentIntentId (Stripe Elements / Checkout directo)
      if (paymentIntentId && !sessionId) {
        try {
          const pi = await stripe.paymentIntents.retrieve(String(paymentIntentId));
          if (pi.status === 'succeeded') {
            await fulfillOrder({
              orderId: doc.id,
              uid: orderData.uid,
              metadata: pi.metadata || {},
              paymentIntentId: pi.id,
              customerDetails: {
                name: pi.metadata?.customerName || orderData.customer?.name,
                email: pi.metadata?.customerEmail || orderData.customerEmail,
                phone: pi.metadata?.customerPhone || orderData.customerPhone,
              },
            });
            stats.confirmedPaid++;
          } else if (pi.status === 'canceled' || pi.status === 'requires_payment_method') {
            // Cancelar pedido en Firestore sólo si el PaymentIntent está definitivamente cancelado
            await adminDB.runTransaction(async (tx: Transaction) => {
              const freshSnap = await tx.get(orderRef);
              if (!freshSnap.exists) return;
              const freshStatus = freshSnap.data()?.status;
              if (freshStatus === 'canceled' || freshStatus === 'paid') return;

              await transitionOrderInTransaction(
                tx,
                orderRef,
                'canceled',
                {
                  source: 'cron',
                  reason: `PaymentIntent de Stripe no completado (${pi.status}) tras 35 minutos`,
                },
                {
                  'payment.status': 'unpaid',
                  canceledAt: Timestamp.now(),
                  cancellationReason: 'payment_intent_expired_unpaid',
                }
              );
            });
            stats.canceledStale++;
          }
        } catch (piErr: any) {
          console.warn(`[Cron Reconcile] Error verificando PaymentIntent ${paymentIntentId} para orden ${doc.id}:`, piErr?.message);
        }
        continue;
      }

      // CASO C: Tiene sessionId -> Consultar estado real en la API de Stripe
      try {
        const session = await stripe.checkout.sessions.retrieve(sessionId, {
          expand: ['payment_intent.latest_charge.balance_transaction'],
        });

        if (session.payment_status === 'paid') {
          // Stripe confirma que está pagado -> Confirmar mediante el mismo camino que el webhook
          const res = await confirmStripePaymentSafely({
            orderId: doc.id,
            session,
            source: 'cron',
          });
          if (res.success) stats.confirmedPaid++;
        } else {
          // No está pagado: si la sesión sigue abierta en Stripe, expirarla
          if (session.status === 'open') {
            await stripe.checkout.sessions.expire(session.id).catch(() => {});
          }

          // Cancelar pedido en Firestore
          await adminDB.runTransaction(async (tx: Transaction) => {
            const freshSnap = await tx.get(orderRef);
            if (!freshSnap.exists) return;
            const freshStatus = freshSnap.data()?.status;
            if (freshStatus === 'canceled' || freshStatus === 'paid') return;

            await transitionOrderInTransaction(
              tx,
              orderRef,
              'canceled',
              {
                source: 'cron',
                reason: 'Sesión de Stripe expirada tras 35 minutos sin pago',
              },
              {
                'payment.status': 'unpaid',
                canceledAt: Timestamp.now(),
                cancellationReason: 'session_expired_unpaid',
              }
            );
          });
          stats.canceledStale++;
        }
      } catch (stripeErr: any) {
        console.warn(`[Cron Reconcile] Error verificando sesión Stripe ${sessionId} para orden ${doc.id}:`, stripeErr?.message);
      }
    }

    // 2. Control Financiero de Red de Seguridad (Comparar totales locales vs Stripe de los últimos 30 días)
    try {
      const thirtyDaysAgoSec = Math.floor((nowMs - 30 * 24 * 60 * 60 * 1000) / 1000);
      const chargesList = await stripe.charges.list({
        limit: 100,
        created: { gte: thirtyDaysAgoSec },
      });

      // Sumar cobros exitosos netos de devoluciones en Stripe para el livemode activo
      let stripeTotalGrossCents = 0;
      for (const ch of chargesList.data) {
        if (ch.paid && ch.status === 'succeeded' && ch.livemode === isLivemode) {
          stripeTotalGrossCents += (ch.amount - (ch.amount_refunded || 0));
        }
      }

      // Sumar cobros en Firestore en la misma ventana para el livemode activo
      const thirtyDaysAgoTimestamp = Timestamp.fromMillis(thirtyDaysAgoSec * 1000);
      const paidOrdersSnap = await adminDB
        .collection('orders')
        .where('status', 'in', ['paid', 'processing', 'shipped', 'delivered'])
        .where('createdAt', '>=', thirtyDaysAgoTimestamp)
        .limit(200)
        .get();

      let firestoreTotalGrossCents = 0;
      for (const oDoc of paidOrdersSnap.docs) {
        const oData = oDoc.data();
        const oLivemode = typeof oData.payment?.livemode === 'boolean'
          ? oData.payment.livemode
          : typeof oData.livemode === 'boolean'
          ? oData.livemode
          : isLivemode;

        if (oLivemode === isLivemode) {
          const rawTotal = oData.payment?.capturedCents ?? oData.totalCents ?? (
            Number(oData.total || 0) > 500 ? Number(oData.total) : Math.round(Number(oData.total || 0) * 100)
          );
          firestoreTotalGrossCents += rawTotal;
        }
      }

      const discrepancyCents = Math.abs(stripeTotalGrossCents - firestoreTotalGrossCents);
      // Si hay descuadre superior a 5€ (500 céntimos)
      if (discrepancyCents > 500) {
        stats.discrepancyFound = true;
        stats.discrepancyDetails = {
          stripeTotalGrossCents,
          firestoreTotalGrossCents,
          diffCents: discrepancyCents,
          livemode: isLivemode,
        };

        await createPaymentIncident({
          type: 'financial_reconciliation_discrepancy',
          severity: 'high',
          message: `Descuadre financiero detectado en la reconciliación (últimos 30 días, livemode=${isLivemode}): Stripe registra ${(stripeTotalGrossCents / 100).toFixed(2)}€ pero Firestore suma ${(firestoreTotalGrossCents / 100).toFixed(2)}€ (diferencia: ${(discrepancyCents / 100).toFixed(2)}€).`,
          details: stats.discrepancyDetails,
        });
      }
    } catch (auditErr: any) {
      console.warn('[Cron Reconcile] Aviso durante comprobación de descuadre global:', auditErr?.message);
    }

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      livemode: isLivemode,
      stats,
    });
  } catch (error: any) {
    console.error('[Cron Reconcile] Error general:', error);
    return NextResponse.json(
      { error: error?.message || 'Error en conciliación de pagos' },
      { status: 500 }
    );
  }
}
