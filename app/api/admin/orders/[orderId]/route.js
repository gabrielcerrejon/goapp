import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { getStripe } from '@/src/lib/payments/config';
import {
  normalizeStatus,
  transitionOrderInTransaction,
  TransitionError,
} from '@/src/lib/payments/state-machine';
import { decryptOrderPII } from '@/lib/security/crypto';
import { sendShippingStatusEmail, sendOrderCancellationEmail } from '@/lib/email/resend';
import {
  cancelSendcloudParcel,
  hasSendcloudTakenControl,
  isOrderInReturn,
  canAdminCancelOrder,
  isProcessedWithOtherSendcloudApi,
  checkSendcloudParcelStatus,
} from '@/lib/shipping/sendcloud';
import { handleApiError } from '@/lib/security/validation';
import { invalidateStripeMetricsCache } from '@/lib/stripe/metrics';
import { invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

const LOGISTICS_RANK = {
  pending: 0,
  pendiente: 0,
  pending_payment: 0,
  processing: 1,
  preparando: 1,
  por_enviar: 1,
  shipped: 2,
  enviado: 2,
  enviados: 2,
  in_transit: 3,
  en_transito: 3,
  'en tránsito': 3,
  en_camino: 3,
  delivered: 4,
  entregado: 4,
  entregados: 4,
};

const LOGISTICS_LABELS = {
  processing: 'preparando',
  preparando: 'preparando',
  por_enviar: 'preparando',
  shipped: 'enviado',
  enviado: 'enviado',
  in_transit: 'en tránsito',
  en_transito: 'en tránsito',
  'en tránsito': 'en tránsito',
  delivered: 'entregado',
  entregado: 'entregado',
};

export async function GET(request, { params }) {
  try {
    await verifyAdmin(request);
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 });
    }

    const docSnap = await adminDB.collection('orders').doc(String(orderId)).get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const orderData = decryptOrderPII({ id: docSnap.id, ...docSnap.data() });

    const activePid = orderData.sendcloud_parcel_id || orderData.parcelId || orderData.returnParcelId;
    if (!isProcessedWithOtherSendcloudApi(orderData) && activePid) {
      try {
        const pCheck = await checkSendcloudParcelStatus(activePid);
        if (pCheck?.isDifferentApi) {
          orderData.isDifferentSendcloudApi = true;
          orderData.sendcloudApiMismatch = true;
          orderData.sendcloudApiNote = 'procesado con otra api de sendcloud';
          docSnap.ref.update({
            isDifferentSendcloudApi: true,
            sendcloudApiMismatch: true,
            sendcloudApiNote: 'procesado con otra api de sendcloud',
          }).catch(() => {});
        }
      } catch (_) {}
    }

    return NextResponse.json(orderData);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Order Detail GET');
  }
}

export async function PUT(request, { params }) {
  try {
    await verifyAdmin(request);
    const { orderId } = params;
    const body = await request.json().catch(() => ({}));
    const { status, trackingNumber, carrier, shippingStatus, reason, justification } = body;

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 });
    }

    // 1. Bloqueo de manipulación económica directa
    if (
      body.total !== undefined ||
      body.totalCents !== undefined ||
      body.items !== undefined ||
      body.pricing !== undefined ||
      body.subtotal !== undefined ||
      body.capturedCents !== undefined ||
      body.feeCents !== undefined ||
      body.refunds !== undefined ||
      body.payment !== undefined
    ) {
      return NextResponse.json(
        { error: 'No está permitido modificar importes, líneas de pedido ni registros de pago manualmente.' },
        { status: 400 }
      );
    }

    // 2. Prohibición de marcar como pagado manualmente
    if (status === 'paid' || status === 'pagado') {
      return NextResponse.json(
        { error: 'No está permitido marcar un pedido como pagado manualmente. Solo Stripe puede confirmar pagos mediante webhook verificado.' },
        { status: 400 }
      );
    }

    const docRef = adminDB.collection('orders').doc(String(orderId));
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    const orderData = docSnap.data();
    const currentStatus = normalizeStatus(orderData.status);

    // 3. Inmutabilidad terminal de pedidos cancelados o reembolsados / bloqueados
    const isOrderRefundedOrLocked =
      currentStatus === 'refunded' ||
      orderData.status === 'refunded' ||
      orderData.status === 'reembolsado' ||
      orderData.paymentStatus === 'refunded' ||
      orderData.stripePaymentStatus === 'refunded' ||
      orderData.isLocked === true ||
      orderData.locked === true ||
      orderData.cannotBeModified === true;

    if (currentStatus === 'canceled' || isOrderRefundedOrLocked) {
      const lockType = currentStatus === 'canceled' ? 'cancelado' : 'reembolsado';
      // Registrar intento de mutación en la subcolección de auditoría
      await docRef.collection('events').add({
        previousStatus: orderData.status || currentStatus,
        attemptedStatus: status || currentStatus,
        status: 'REJECTED_MUTATION_ATTEMPT',
        source: 'admin',
        reason: `Intento de modificar un pedido ${lockType} bloqueado por inmutabilidad`,
        metadata: { attemptedPayload: body },
        timestamp: Timestamp.now(),
        createdAt: Timestamp.now(),
      });

      return NextResponse.json(
        { error: `El pedido se encuentra en estado ${lockType} y es estrictamente inmutable. No se permite realizar ninguna modificación.` },
        { status: 409 }
      );
    }

    // 3.4. Bloqueo estricto si el pedido se encuentra en proceso de devolución
    if (isOrderInReturn(orderData)) {
      return NextResponse.json(
        { error: 'El pedido se encuentra en proceso de devolución. El estado no puede ser modificado manualmente desde pedidos; debe gestionarse desde el panel de Devoluciones.' },
        { status: 403 }
      );
    }

    // 3.5. Bloqueo de cambios manuales una vez Sendcloud ha tomado control del paquete
    if (hasSendcloudTakenControl(orderData)) {
      return NextResponse.json(
        { error: 'El paquete ya ha sido recogido por el transportista (Sendcloud). El estado logístico solo puede ser actualizado automáticamente por el webhook oficial de Sendcloud.' },
        { status: 403 }
      );
    }

    // 4. Gestión de cancelación
    const isRequestingCancel = status === 'canceled' || status === 'cancelled' || status === 'cancelado';
    if (isRequestingCancel) {
      if (!canAdminCancelOrder(orderData) || hasSendcloudTakenControl(orderData)) {
        return NextResponse.json(
          { error: 'El pedido ya ha sido enviado o escaneado por el transportista, o se encuentra en proceso de devolución, y no puede ser cancelado por el administrador.' },
          { status: 403 }
        );
      }
      if (currentStatus === 'pending') {
        // Cancelar pedido pendiente: expira sesión de Stripe y cancela en base de datos
        if (orderData.stripeSessionId) {
          try {
            const stripe = getStripe();
            await stripe.checkout.sessions.expire(orderData.stripeSessionId);
          } catch (sessionErr) {
            console.warn('[Admin Order Cancel] Checkout session ya expirada o no localizable:', sessionErr.message);
          }
        }

        await adminDB.runTransaction(async (tx) => {
          await transitionOrderInTransaction(
            tx,
            docRef,
            'canceled',
            {
              source: 'admin',
              reason: reason || 'Cancelado por el administrador',
              metadata: { justification: justification || '' },
            },
            {
              status: 'cancelled',
              shippingStatus: 'cancelado',
              cancellationReason: reason || 'requested_by_customer',
              cancellationJustification: justification || '',
              cancelledBy: 'admin',
              canceledAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
            }
          );
        });

        const decrypted = decryptOrderPII({ id: String(orderId), ...orderData });
        const recipientEmail =
          decrypted.customerEmail ||
          decrypted.customer?.email ||
          decrypted.shippingAddress?.email ||
          '';

        if (recipientEmail) {
          sendOrderCancellationEmail({
            toEmail: recipientEmail,
            customerName:
              decrypted.customer?.name ||
              decrypted.shippingAddress?.recipientName ||
              decrypted.shippingAddress?.name ||
              [decrypted.shippingAddress?.firstName, decrypted.shippingAddress?.lastName].filter(Boolean).join(' ') ||
              'Cliente',
            orderId: String(orderId),
            refundAmount: 0,
            reason: justification || reason,
            locale: decrypted.language || 'es-ES',
            items: decrypted.items || [],
            uid: decrypted.uid || null,
          }).catch((err) => {
            console.warn('[Admin Order Cancel] Error enviando email de cancelación:', err.message);
          });
        }

        invalidateStripeMetricsCache();
        invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS]);

        return NextResponse.json({
          success: true,
          message: 'Pedido pendiente cancelado y sesión de Stripe expirada.',
        });
      }

      // Si el pedido ya estaba pagado (o en proceso logístico previo a recogida de Sendcloud)
      const paymentIntentId =
        orderData.payment?.stripePaymentIntentId ||
        orderData.stripePaymentIntentId ||
        orderData.stripeChargeId ||
        orderData.payment?.stripeChargeId;

      if (!paymentIntentId) {
        return NextResponse.json(
          { error: 'No se encontró referencia de transacción en Stripe para este pedido pagado.' },
          { status: 400 }
        );
      }

      // Si había etiqueta de Sendcloud generada pero no recogida, anularla en Sendcloud
      const activeParcelId = orderData.sendcloud_parcel_id || orderData.parcelId;
      if (activeParcelId) {
        cancelSendcloudParcel(activeParcelId).catch((scErr) =>
          console.warn('[Admin Order Cancel] Anulación de paquete Sendcloud notice:', scErr.message)
        );
      }

      const stripe = getStripe();
      let stripeRefund;
      try {
        const stripeReason =
          reason === 'fraudulent' ? 'fraudulent' : reason === 'duplicate' ? 'duplicate' : 'requested_by_customer';

        const refundParams = {
          reason: stripeReason,
          metadata: {
            orderId: String(orderId),
            initiatedBy: 'admin',
            justification: justification || 'Cancelación solicitada desde panel de control',
          },
        };

        if (paymentIntentId.startsWith('pi_')) {
          refundParams.payment_intent = paymentIntentId;
        } else {
          refundParams.charge = paymentIntentId;
        }

        stripeRefund = await stripe.refunds.create(refundParams, {
          idempotencyKey: `refund_${orderId}_full`,
        });
      } catch (stripeErr) {
        console.error('[Admin Order Cancel] Error creando reembolso en Stripe:', stripeErr);
        return NextResponse.json(
          { error: `Error al emitir el reembolso en Stripe: ${stripeErr.message}` },
          { status: 500 }
        );
      }

      // Actualizar estado en Firebase INMEDIATAMENTE a 'canceled' y registrar auditoría
      await adminDB.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) throw new Error('Pedido no encontrado');
        const d = snap.data();
        const liveStatus = normalizeStatus(d.status);
        if (liveStatus === 'canceled') {
          throw new TransitionError('El pedido ya está cancelado', 'canceled', 'canceled', 409);
        }

        // Restituir stock si se dedujo
        if (d.stockDeducted === true && d.stockRestored !== true && Array.isArray(d.items)) {
          for (const item of d.items) {
            const prodId = item.productId || item.id;
            if (!prodId) continue;
            const prodRef = adminDB.collection('products').doc(String(prodId));
            const prodSnap = await tx.get(prodRef);
            if (prodSnap.exists) {
              const qty = Math.max(1, Number(item.quantity) || 1);
              const currentStock = Math.max(0, Number(prodSnap.data().stock) || 0);
              tx.update(prodRef, {
                stock: currentStock + qty,
                updatedAt: Timestamp.now(),
              });
            }
          }
        }

        await transitionOrderInTransaction(
          tx,
          docRef,
          'canceled',
          {
            source: 'admin',
            reason: reason || 'Cancelado por el administrador con reembolso emitido en Stripe',
            metadata: {
              justification: justification || '',
              refundId: stripeRefund.id,
              stripeRefundStatus: stripeRefund.status || 'pending',
            },
          },
          {
            status: 'cancelled',
            shippingStatus: 'cancelado',
            stockRestored: true,
            refundInitiated: true,
            refundId: stripeRefund.id,
            refundStatus: stripeRefund.status || 'pending',
            cancellationReason: reason || 'requested_by_customer',
            cancellationJustification: justification || '',
            cancelledBy: 'admin',
            cancelledAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          }
        );
      });

      // Envío de correo al usuario con Resend informando de la cancelación, importe y plazo de 14 días
      const decrypted = decryptOrderPII({ id: String(orderId), ...orderData });
      const recipientEmail =
        decrypted.customerEmail ||
        decrypted.customer?.email ||
        decrypted.shippingAddress?.email ||
        '';

      if (recipientEmail) {
        sendOrderCancellationEmail({
          toEmail: recipientEmail,
          customerName:
            decrypted.customer?.name ||
            decrypted.shippingAddress?.recipientName ||
            decrypted.shippingAddress?.name ||
            [decrypted.shippingAddress?.firstName, decrypted.shippingAddress?.lastName].filter(Boolean).join(' ') ||
            'Cliente',
          orderId: String(orderId),
          refundAmount: Number(decrypted.total) || (stripeRefund.amount ? stripeRefund.amount / 100 : 0),
          reason: justification || reason,
          locale: decrypted.language || 'es-ES',
          items: decrypted.items || [],
          uid: decrypted.uid || null,
        }).catch((err) => {
          console.warn('[Admin Order Cancel] Error enviando email de cancelación con Resend:', err.message);
        });
      }

      invalidateStripeMetricsCache();
      invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS, CACHE_TAGS.PRODUCTS]);

      return NextResponse.json({
        success: true,
        message: 'Pedido cancelado con éxito en Firebase y reembolso total emitido en Stripe.',
        refundId: stripeRefund.id,
        refundStatus: stripeRefund.status,
      });
    }

    // 5. Gestión de avances logísticos (solo hacia delante)
    if (status !== undefined || shippingStatus !== undefined || trackingNumber !== undefined || carrier !== undefined) {
      if (currentStatus === 'pending') {
        return NextResponse.json(
          { error: 'No se puede modificar la logística de un pedido que aún no ha sido pagado.' },
          { status: 400 }
        );
      }

      const currentShippingRaw = orderData.shippingStatus || currentStatus;
      const currentRank = LOGISTICS_RANK[currentShippingRaw] ?? LOGISTICS_RANK[currentStatus] ?? 1;

      const targetShippingRaw = shippingStatus || status || currentShippingRaw;
      const targetRank = LOGISTICS_RANK[targetShippingRaw] ?? currentRank;

      if (targetRank >= 2) {
        return NextResponse.json(
          { error: 'Los estados de envío ("en camino", "en reparto", "entregado") son gestionados exclusivamente por Sendcloud mediante webhook.' },
          { status: 403 }
        );
      }

      if (targetRank < currentRank) {
        return NextResponse.json(
          { error: 'Los cambios de estado logístico solo pueden avanzar hacia delante.' },
          { status: 400 }
        );
      }

      const resolvedShippingStatus = LOGISTICS_LABELS[targetShippingRaw] || targetShippingRaw || 'preparando';
      const resolvedOrderStatus =
        targetRank >= 4 ? 'delivered' : targetRank >= 2 ? 'shipped' : 'processing';

      const nowIso = new Date().toISOString();
      const newEntry = {
        status: resolvedShippingStatus,
        code: resolvedOrderStatus,
        title: `Estado actualizado: ${resolvedShippingStatus}`,
        description: `Actualizado desde panel de administración a "${resolvedShippingStatus}"`,
        message: `Actualizado a "${resolvedShippingStatus}"`,
        timestamp: nowIso,
      };

      const existingEvents = Array.isArray(orderData.trackingEvents) ? [...orderData.trackingEvents, newEntry] : [newEntry];
      const existingHistory = Array.isArray(orderData.trackingHistory) ? [...orderData.trackingHistory, newEntry] : [newEntry];

      const additionalFields = {
        shippingStatus: resolvedShippingStatus,
        trackingEvents: existingEvents,
        trackingHistory: existingHistory,
        updatedAt: Timestamp.now(),
      };

      if (trackingNumber !== undefined) additionalFields.trackingNumber = trackingNumber;
      if (carrier !== undefined) additionalFields.carrier = carrier;

      await adminDB.runTransaction(async (tx) => {
        await transitionOrderInTransaction(
          tx,
          docRef,
          resolvedOrderStatus,
          {
            source: 'admin',
            reason: `Actualización logística a ${resolvedShippingStatus}`,
            metadata: {
              shippingStatus: resolvedShippingStatus,
              trackingNumber: trackingNumber || orderData.trackingNumber || null,
              carrier: carrier || orderData.carrier || null,
            },
          },
          additionalFields
        );
      });

      // Notificación por correo vía Resend
      if (resolvedShippingStatus !== orderData.shippingStatus) {
        const decrypted = decryptOrderPII({ id: String(orderId), ...orderData, ...additionalFields });
        const toEmail =
          decrypted.customerEmail ||
          decrypted.customer?.email ||
          decrypted.shippingAddress?.email ||
          '';

        if (toEmail) {
          sendShippingStatusEmail({
            toEmail,
            customerName:
              decrypted.customer?.name ||
              decrypted.shippingAddress?.recipientName ||
              decrypted.shippingAddress?.name ||
              'Cliente',
            orderId: String(orderId),
            shippingStatus: resolvedShippingStatus,
            trackingNumber: decrypted.trackingNumber,
            trackingUrl: decrypted.trackingUrl,
            carrier: decrypted.carrier,
          }).catch((err) => {
            console.warn('[Admin Order Detail PUT] Error enviando email de estado logístico:', err.message);
          });
        }
      }

      invalidateStripeMetricsCache();
      invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS]);

      return NextResponse.json({
        success: true,
        message: `Estado logístico actualizado a ${resolvedShippingStatus}`,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    if (error instanceof TransitionError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return handleApiError(error, 'Admin Order Detail PUT');
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);
    return NextResponse.json(
      {
        error:
          'Los pedidos no se pueden eliminar por motivos de auditoría financiera y fiscal. Para anular un pedido utilice la cancelación con reembolso total.',
      },
      { status: 405 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Order Detail DELETE');
  }
}
