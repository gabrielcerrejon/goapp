/**
 * @file lib/stripe/refundActuator.js
 * Actuador Atómico de Cancelación, Reembolso en Stripe, Restitución de Stock en Firestore y Notificación en Resend.
 */

import { getStripe } from '@/lib/stripe/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { decryptOrderPII, encryptOrderPII } from '@/lib/security/crypto';
import { sendOrderCancellationEmail } from '@/lib/email/resend';
import { cancelSendcloudParcel } from '@/lib/shipping/sendcloud';

export function mapToStripeRefundReason(reason) {
  const normalized = String(reason || '').toLowerCase().trim();
  if (normalized === 'duplicate' || normalized === 'duplicado') {
    return 'duplicate';
  }
  if (normalized === 'fraudulent' || normalized === 'fraudulento' || normalized === 'fraude') {
    return 'fraudulent';
  }
  return 'requested_by_customer';
}

export async function processOrderRefundAndCancellation({
  orderId,
  orderData = null,
  reason = 'requested_by_customer',
  justification = '',
  cancelledBy = 'customer',
}) {
  if (!orderId) {
    return { success: false, error: 'Identificador de pedido no proporcionado' };
  }

  const orderRef = adminDB.collection('orders').doc(String(orderId));
  let rawOrderData = orderData;

  if (!rawOrderData) {
    const snap = await orderRef.get();
    if (snap.exists) {
      rawOrderData = { id: snap.id, ...snap.data() };
    }
  }

  if (!rawOrderData) {
    return { success: false, error: 'El pedido especificado no existe en Firestore.' };
  }

  const decryptedOrder = decryptOrderPII(rawOrderData);

  // Evitar doble reembolso o doble restitución de stock si ya estaba cancelado y ya reembolsado
  if (
    decryptedOrder.status === 'cancelled' &&
    decryptedOrder.stockRestored === true &&
    (decryptedOrder.refundStatus === 'succeeded' || decryptedOrder.payment?.status === 'refunded')
  ) {
    return {
      success: true,
      alreadyCancelled: true,
      refunded: true,
      refundId: decryptedOrder.refundId || null,
      amount: Number(decryptedOrder.total) || 0,
    };
  }

  const stripe = getStripe();
  let refundResult = null;
  let refundError = null;

  let targetPaymentIntentId =
    decryptedOrder.stripePaymentIntentId ||
    decryptedOrder.payment?.stripePaymentIntentId ||
    decryptedOrder.paymentIntentId ||
    decryptedOrder.payment?.paymentIntentId ||
    decryptedOrder.payment_intent ||
    decryptedOrder.stripePaymentId ||
    decryptedOrder.payment?.id ||
    decryptedOrder.stripeChargeId ||
    decryptedOrder.payment?.stripeChargeId ||
    decryptedOrder.chargeId ||
    null;

  const checkoutSessionId =
    decryptedOrder.stripeCheckoutSessionId ||
    decryptedOrder.sessionId ||
    decryptedOrder.checkoutSessionId ||
    decryptedOrder.payment?.stripeCheckoutSessionId ||
    null;

  const stripeReason = mapToStripeRefundReason(reason);
  const refundMetadata = {
    orderId: String(orderId),
    cancellationReason: String(reason),
    cancellationJustification: String(justification || '').slice(0, 500),
    cancelledBy: String(cancelledBy),
    refundedAt: new Date().toISOString(),
  };

  try {
    if (!targetPaymentIntentId && checkoutSessionId) {
      try {
        const session = await stripe.checkout.sessions.retrieve(checkoutSessionId);
        if (session?.payment_intent) {
          targetPaymentIntentId =
            typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent.id;
        }
      } catch (sessErr) {
        console.warn('[Stripe Refund] No se pudo recuperar Checkout Session en la cuenta actual:', sessErr.message);
      }
    }

    if (!targetPaymentIntentId && orderId && stripe) {
      try {
        const matchingCharges = await stripe.charges.search({
          query: `metadata['orderId']:'${orderId}'`,
          limit: 1,
        }).catch(() => null);
        if (matchingCharges?.data?.length > 0) {
          targetPaymentIntentId = matchingCharges.data[0].payment_intent || matchingCharges.data[0].id;
        }
      } catch (_) {}
    }

    if (!targetPaymentIntentId && typeof orderId === 'string' && (orderId.startsWith('pi_') || orderId.startsWith('ch_'))) {
      targetPaymentIntentId = orderId;
    }

    if (targetPaymentIntentId) {
      const targetId = String(targetPaymentIntentId);

      if (targetId.startsWith('ch_')) {
        const ch = await stripe.charges.retrieve(targetId).catch(() => null);
        if (ch?.refunded || (ch?.amount_refunded && ch?.amount_refunded >= ch?.amount)) {
          refundResult = { id: 'already_refunded', status: 'succeeded' };
        } else if (ch) {
          refundResult = await stripe.refunds.create({
            charge: targetId,
            reason: stripeReason,
            metadata: refundMetadata,
          });
        }
      } else {
        const pi = await stripe.paymentIntents.retrieve(targetId).catch(() => null);
        if (pi) {
          if (pi.status === 'canceled') {
            refundResult = { id: 'already_canceled', status: 'succeeded' };
          } else if (pi.status === 'succeeded') {
            try {
              refundResult = await stripe.refunds.create({
                payment_intent: pi.id,
                reason: stripeReason,
                metadata: refundMetadata,
              });
            } catch (refErr) {
              if (refErr.code === 'charge_already_refunded' || refErr.message?.includes('already been refunded')) {
                refundResult = { id: 'already_refunded', status: 'succeeded' };
              } else {
                throw refErr;
              }
            }
          } else {
            const canceled = await stripe.paymentIntents.cancel(pi.id).catch(() => null);
            refundResult = { id: canceled?.id || 'canceled_unpaid_pi', status: 'succeeded' };
          }
        }
      }
    }
  } catch (err) {
    refundError = err.message;
    console.warn(`[Stripe Refund Actuator] Error en reembolso de Stripe para ${orderId}:`, err.message);
  }

  const targetUid = decryptedOrder.uid || 'guest';
  const totalAmount = Number(decryptedOrder.total) || 0;
  const isRefundSuccess = Boolean(refundResult && !refundError);

  // 2. Sincronización con Sendcloud: Si el pedido tiene un parcelId asociado, anularlo en Sendcloud
  const sendcloudParcelId = decryptedOrder.sendcloud_parcel_id || decryptedOrder.parcelId || null;
  let sendcloudCancelResult = null;

  if (sendcloudParcelId) {
    try {
      sendcloudCancelResult = await cancelSendcloudParcel(sendcloudParcelId);
    } catch (scErr) {
      console.warn(`[Stripe Refund Actuator] Error cancelando paquete ${sendcloudParcelId} en Sendcloud:`, scErr.message);
      sendcloudCancelResult = {
        success: false,
        requiresManualReview: true,
        message: scErr.message,
      };
    }
  }

  const rawCancellationPayload = encryptOrderPII({
    orderId: String(orderId),
    orderNumber: decryptedOrder.orderNumber || `ORD-${String(orderId).slice(-6).toUpperCase()}`,
    uid: targetUid,
    items: decryptedOrder.items || [],
    shippingAddress: decryptedOrder.shippingAddress || null,
    totalRefunded: totalAmount,
    total: totalAmount,
    currency: decryptedOrder.currency || 'EUR',
    stripePaymentIntentId: targetPaymentIntentId || null,
    refundId: refundResult?.id || null,
    refundStatus: isRefundSuccess ? 'succeeded' : refundError ? 'failed' : 'not_applicable',
    refundError: refundError || null,
    reason: reason || 'requested_by_customer',
    cancellationReason: reason || 'requested_by_customer',
    cancellationJustification: justification || '',
    cancelledBy: String(cancelledBy),
    customerName:
      decryptedOrder.customer?.name ||
      decryptedOrder.shippingAddress?.recipientName ||
      decryptedOrder.shippingAddress?.name ||
      [decryptedOrder.shippingAddress?.firstName, decryptedOrder.shippingAddress?.lastName].filter(Boolean).join(' ') ||
      '',
    customerEmail: decryptedOrder.customerEmail || decryptedOrder.customer?.email || decryptedOrder.shippingAddress?.email || '',
    customerPhone: decryptedOrder.customerPhone || decryptedOrder.customer?.phone || decryptedOrder.shippingAddress?.phone || '',
    sendcloudParcelId: sendcloudParcelId || null,
    sendcloudStatus: sendcloudCancelResult?.success
      ? 'Cancelado / Etiqueta anulada'
      : sendcloudCancelResult?.requiresManualReview
      ? 'Aviso de anulación Sendcloud (revisión manual requerida)'
      : null,
    sendcloudCancellation: sendcloudCancelResult || null,
    acknowledged: false,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  // 3. Transacción Atómica: Restituir Stock en Firestore y marcar el pedido como cancelado
  await adminDB.runTransaction(async (tx) => {
    const currentOrderSnap = await tx.get(orderRef);
    const currentOrder = currentOrderSnap.exists ? currentOrderSnap.data() : {};

    const shouldRestoreStock = currentOrder.stockDeducted === true && currentOrder.stockRestored !== true;
    const productReads = [];

    if (shouldRestoreStock && Array.isArray(decryptedOrder.items)) {
      for (const item of decryptedOrder.items) {
        const prodId = item.productId || item.id;
        if (!prodId) continue;

        const prodRef = adminDB.collection('products').doc(String(prodId));
        const prodSnap = await tx.get(prodRef);

        let variantRef = null;
        let variantSnap = null;
        if (item.variantId) {
          variantRef = prodRef.collection('variants').doc(String(item.variantId));
          variantSnap = await tx.get(variantRef);
        }

        productReads.push({ item, prodRef, prodSnap, variantRef, variantSnap });
      }
    }

    for (const entry of productReads) {
      const { item, prodRef, prodSnap, variantRef, variantSnap } = entry;
      if (!prodSnap.exists) continue;

      const prodData = prodSnap.data();
      const qty = Math.max(1, Number(item.quantity) || 1);
      const currentStock = Math.max(0, Number(prodData.stock) || 0);

      const prodUpdate = {
        stock: currentStock + qty,
        updatedAt: Timestamp.now(),
      };
      if (typeof prodData.totalStock === 'number') {
        prodUpdate.totalStock = (prodData.totalStock || 0) + qty;
      }
      if (typeof prodData.reservedStock === 'number' && prodData.reservedStock > 0) {
        prodUpdate.reservedStock = Math.max(0, prodData.reservedStock - qty);
      }

      const selectedOption =
        item.reservedOptionValue ||
        item.options?.[0]?.value ||
        item.selectedOptions?.size ||
        item.selectedOptions?.talla ||
        null;

      if (Array.isArray(prodData.options) && prodData.options.length > 0 && selectedOption) {
        prodUpdate.options = prodData.options.map((opt) => {
          if (opt.value === selectedOption && typeof opt.stock === 'number') {
            const optUpdate = { ...opt, stock: opt.stock + qty };
            if (typeof opt.totalStock === 'number') {
              optUpdate.totalStock = (opt.totalStock || 0) + qty;
            }
            if (typeof opt.reservedStock === 'number' && opt.reservedStock > 0) {
              optUpdate.reservedStock = Math.max(0, opt.reservedStock - qty);
            }
            return optUpdate;
          }
          return opt;
        });
      }

      tx.update(prodRef, prodUpdate);

      if (variantRef && variantSnap && variantSnap.exists) {
        const vData = variantSnap.data();
        const vUpdate = {
          stock: Math.max(0, Number(vData.stock) || 0) + qty,
          updatedAt: Timestamp.now(),
        };
        if (typeof vData.totalStock === 'number') {
          vUpdate.totalStock = (vData.totalStock || 0) + qty;
        }
        if (typeof vData.reservedStock === 'number' && vData.reservedStock > 0) {
          vUpdate.reservedStock = Math.max(0, vData.reservedStock - qty);
        }
        tx.update(variantRef, vUpdate);
      }
    }

    const currentEvents = Array.isArray(currentOrder.trackingEvents) ? [...currentOrder.trackingEvents] : [];
    const currentHistory = Array.isArray(currentOrder.trackingHistory) ? [...currentOrder.trackingHistory] : [];

    if (sendcloudCancelResult) {
      const cancelEntry = {
        status: 'cancelado',
        code: sendcloudCancelResult.success ? 'sendcloud_parcel_cancelled' : 'sendcloud_cancel_warning',
        title: sendcloudCancelResult.success ? 'Cancelado / Etiqueta anulada' : 'Aviso de Anulación Sendcloud',
        description: sendcloudCancelResult.message,
        message: sendcloudCancelResult.message,
        requiresManualReview: sendcloudCancelResult.requiresManualReview || false,
        timestamp: new Date().toISOString(),
      };
      currentEvents.push(cancelEntry);
      currentHistory.push(cancelEntry);
    }

    tx.set(
      orderRef,
      {
        status: 'cancelled',
        shippingStatus: 'cancelado',
        sendcloudStatus: sendcloudCancelResult?.success
          ? 'Cancelado / Etiqueta anulada'
          : sendcloudCancelResult?.requiresManualReview
          ? 'Aviso de anulación Sendcloud (revisión manual requerida)'
          : null,
        sendcloudCancellation: sendcloudCancelResult || null,
        stockRestored: true,
        refundStatus: rawCancellationPayload.refundStatus,
        refundId: rawCancellationPayload.refundId,
        refundError: rawCancellationPayload.refundError,
        cancellationReason: rawCancellationPayload.cancellationReason,
        cancellationJustification: rawCancellationPayload.cancellationJustification,
        cancelledBy: rawCancellationPayload.cancelledBy,
        cancelledAt: Timestamp.now(),
        refundedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        trackingEvents: currentEvents,
        trackingHistory: currentHistory,
      },
      { merge: true }
    );

    const cancelRef = adminDB.collection('order_cancellations').doc(String(orderId));
    tx.set(cancelRef, rawCancellationPayload, { merge: true });

    if (targetUid && targetUid !== 'guest' && (cancelledBy === 'admin' || reason === 'error_logistico_inesperado')) {
      const alertRef = adminDB
        .collection('users')
        .doc(targetUid)
        .collection('cancellationAlerts')
        .doc(String(orderId));
      tx.set(alertRef, rawCancellationPayload, { merge: true });
    }
  });

  // 4. Enviar correo de cancelación y reembolso mediante Resend
  const recipientEmail =
    decryptedOrder.customerEmail ||
    decryptedOrder.customer?.email ||
    decryptedOrder.shippingAddress?.email ||
    '';

  if (recipientEmail) {
    try {
      await sendOrderCancellationEmail({
        toEmail: recipientEmail,
        customerName:
          decryptedOrder.customer?.name ||
          decryptedOrder.shippingAddress?.recipientName ||
          decryptedOrder.shippingAddress?.name ||
          [decryptedOrder.shippingAddress?.firstName, decryptedOrder.shippingAddress?.lastName].filter(Boolean).join(' ') ||
          '',
        orderId: String(orderId),
        refundAmount: totalAmount,
        reason: justification || reason,
        locale: decryptedOrder.language || 'es-ES',
        items: decryptedOrder.items || [],
        uid: decryptedOrder.uid || null,
      });
    } catch (emailErr) {
      console.warn(`[Stripe Refund Actuator] No se pudo enviar email de cancelación con Resend:`, emailErr.message);
    }
  }

  return {
    success: true,
    refunded: isRefundSuccess,
    refundId: refundResult?.id || null,
    refundError,
    amount: totalAmount,
    sendcloudCancellation: sendcloudCancelResult || null,
    cancellationPayload: rawCancellationPayload,
  };
}
