import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import {
  verifySendcloudWebhookSignature,
  mapSendcloudStatusToProjectState,
  isKeyCustomerShippingStatus,
  getCarrierTrackingUrl,
  isUnstampedPost,
} from '@/lib/shipping/sendcloud';
import { decryptOrderPII } from '@/lib/security/crypto';
import { sendShippingStatusEmail } from '@/lib/email/resend';
import { revalidateTag } from 'next/cache';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';
import { invalidateStripeMetricsCache } from '@/lib/stripe/metrics';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ received: true, service: 'sendcloud-webhook' }, { status: 200 });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

/**
 * Endpoint Público Webhook para Sendcloud en Vercel (/api/webhooks/sendcloud).
 * 1. Lee el raw body y verifica la firma HMAC-SHA256 si viene la cabecera `sendcloud-signature`.
 * 2. Procesa eventos 'parcel_status_changed' (y actualizaciones de paquete).
 * 3. Extrae parcel.id, parcel.order_number, parcel.status.message, parcel.tracking_number y parcel.tracking_url.
 * 4. Actualiza automáticamente el pedido en Firestore y confirma si la etiqueta/envío ha sido cancelado o entregado.
 * 5. Responde siempre 200 OK ({ received: true }).
 */
export async function POST(request) {
  try {
    const rawBody = await request.text();

    const signatureHeader =
      request.headers.get('sendcloud-signature') ||
      request.headers.get('Sendcloud-Signature') ||
      request.headers.get('x-sendcloud-signature');

    // 1. Si viene la cabecera sendcloud-signature, verificar criptográficamente la firma con SENDCLOUD_WEBHOOK_SECRET
    if (signatureHeader) {
      const isValid = verifySendcloudWebhookSignature(rawBody, signatureHeader);
      if (!isValid) {
        console.warn('[Sendcloud Webhook] Firma HMAC-SHA256 inválida en sendcloud-signature');
        return NextResponse.json({ error: 'Firma sendcloud-signature inválida' }, { status: 400 });
      }
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Payload JSON inválido' }, { status: 400 });
    }

    // Ping o handshake de conexión inicial en Sendcloud
    if (payload.action === 'integration_connected' || payload.action === 'integration_updated') {
      return NextResponse.json({ received: true, action: payload.action });
    }

    const action = payload.action;
    const parcel = payload.parcel || payload.shipment || payload.data || payload;

    const parcelId = parcel?.id ? String(parcel.id) : payload.parcel_id ? String(payload.parcel_id) : null;
    const orderNumber = parcel?.order_number ? String(parcel.order_number) : payload.order_number ? String(payload.order_number) : null;
    const statusMessage =
      parcel?.status?.message ||
      payload.status?.message ||
      (typeof parcel?.status === 'string' ? parcel.status : '') ||
      '';
    const statusId = parcel?.status?.id ?? payload.status_id ?? null;
    const trackingNumber = parcel?.tracking_number || payload.tracking_number || null;
    const trackingUrl = parcel?.tracking_url || payload.tracking_url || null;
    const carrierName = parcel?.carrier?.name || parcel?.carrier?.code || null;

    // Solo procesar si contiene al menos uno de los identificadores
    if (!orderNumber && !parcelId && !trackingNumber) {
      return NextResponse.json({ received: true, ignored: 'Missing parcel identifiers' }, { status: 200 });
    }

    // =========================================================================
    // 1.5. DETECCIÓN Y PROCESAMIENTO DE DEVOLUCIONES (SENDCLOUD RETORNOS)
    // =========================================================================
    let returnDoc = null;
    if (orderNumber && String(orderNumber).startsWith('RET-')) {
      const byIdSnap = await adminDB.collection('returns').doc(String(orderNumber)).get();
      if (byIdSnap.exists) {
        returnDoc = byIdSnap;
      } else {
        const cleanOrderId = String(orderNumber).replace(/^RET-/, '');
        const rSnap = await adminDB.collection('returns').where('orderId', '==', cleanOrderId).limit(1).get();
        if (!rSnap.empty) returnDoc = rSnap.docs[0];
      }
    }
    if (!returnDoc && parcelId) {
      const rSnap = await adminDB.collection('returns').where('returnParcelId', '==', String(parcelId)).limit(1).get();
      if (!rSnap.empty) returnDoc = rSnap.docs[0];
    }
    if (!returnDoc && trackingNumber) {
      const rSnap = await adminDB.collection('returns').where('returnTrackingNumber', '==', String(trackingNumber)).limit(1).get();
      if (!rSnap.empty) returnDoc = rSnap.docs[0];
    }

    if (returnDoc) {
      const numStatus = Number(statusId);
      const msg = String(statusMessage || '').toLowerCase();
      const isPickedUp =
        [3, 4, 5, 6, 7, 22, 62, 91, 11, 12].includes(numStatus) ||
        msg.includes('picked') ||
        msg.includes('handover') ||
        msg.includes('en route') ||
        msg.includes('in transit') ||
        msg.includes('transit') ||
        msg.includes('delivered') ||
        msg.includes('recogido');

      if (isPickedUp) {
        const { handleReturnParcelPickedUp } = await import('@/lib/returns/returnManager');
        await handleReturnParcelPickedUp({
          returnId: returnDoc.id,
          parcelData: {
            carrier: carrierName,
            tracking_number: trackingNumber,
            statusId,
            statusMessage,
          },
        });
      }

      return NextResponse.json({
        received: true,
        isReturn: true,
        returnId: returnDoc.id,
        pickedUp: isPickedUp,
        status: statusMessage || statusId,
      }, { status: 200 });
    }

    // 2. Localizar el pedido en Firestore
    let orderRef = null;

    if (orderNumber) {
      const docRef = adminDB.collection('orders').doc(orderNumber);
      const snap = await docRef.get();
      if (snap.exists) {
        orderRef = docRef;
      }
    }

    if (!orderRef && parcelId) {
      const snap = await adminDB.collection('orders').where('parcelId', '==', String(parcelId)).limit(1).get();
      if (!snap.empty) {
        orderRef = snap.docs[0].ref;
      } else {
        const snap2 = await adminDB.collection('orders').where('sendcloud_parcel_id', '==', String(parcelId)).limit(1).get();
        if (!snap2.empty) {
          orderRef = snap2.docs[0].ref;
        }
      }
    }

    if (!orderRef && trackingNumber) {
      const snap = await adminDB.collection('orders').where('trackingNumber', '==', String(trackingNumber)).limit(1).get();
      if (!snap.empty) {
        orderRef = snap.docs[0].ref;
      }
    }

    if (!orderRef) {
      console.warn(`[Sendcloud Webhook] Pedido no encontrado para orden: ${orderNumber}, parcelId: ${parcelId}`);
      return NextResponse.json({ received: true, warning: 'Order not found' }, { status: 200 });
    }

    // 3. Traducir y mapear el estado oficial de Sendcloud
    const mappedState = mapSendcloudStatusToProjectState(statusId, statusMessage);

    const eventKey = `sendcloud_webhook_${orderRef.id}_${parcelId || trackingNumber || 'p'}_${statusId ?? statusMessage}_${payload.timestamp || ''}`
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 140);

    const idempotencyRef = adminDB.collection('processedEvents').doc(eventKey);

    const txResult = await adminDB.runTransaction(async (tx) => {
      const evSnap = await tx.get(idempotencyRef);
      if (evSnap.exists) {
        return { duplicate: true };
      }

      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        return { notFound: true };
      }

      const currentOrder = orderSnap.data();
      const previousShippingStatus = currentOrder.shippingStatus || '';
      const previousStatusId = currentOrder.sendcloudStatusId ?? null;
      const previousLastNotifiedStatus = currentOrder.lastNotifiedShippingStatus || '';

      // 1. Comprueba que el estado nuevo sea distinto al estado anterior guardado en la base de datos
      const statusChanged =
        previousShippingStatus !== mappedState.shippingStatus ||
        (statusId != null && previousStatusId !== statusId);

      // 2. Filtra los estados clave para el cliente:
      // - etiqueta creada / listo para enviar (id: 1000 o "Ready to send")
      // - en tránsito ("En route", id: 22, 91, 3, etc.)
      // - entregado (id: 11 o "Delivered")
      // - cancelado (id: 2000 o "Cancelled")
      const keyStatusInfo = isKeyCustomerShippingStatus(statusId, statusMessage, mappedState.shippingStatus);

      // Evitar correos duplicados si Sendcloud reintenta el webhook para el mismo estado
      const alreadyNotified = previousLastNotifiedStatus === mappedState.shippingStatus;
      const shouldSendCustomerEmail = statusChanged && !alreadyNotified && keyStatusInfo.isKey;

      const nowIso = new Date().toISOString();
      const trackingEntry = {
        status: mappedState.shippingStatus,
        code: String(statusId ?? mappedState.shippingStatus),
        title: mappedState.label,
        description: statusMessage || mappedState.label,
        message: statusMessage || mappedState.label,
        timestamp: nowIso,
      };

      const existingEvents = Array.isArray(currentOrder.trackingEvents) ? [...currentOrder.trackingEvents] : [];
      const existingHistory = Array.isArray(currentOrder.trackingHistory) ? [...currentOrder.trackingHistory] : [];

      existingEvents.push(trackingEntry);
      existingHistory.push(trackingEntry);

      const isUnstamped =
        isUnstampedPost(currentOrder) ||
        isUnstampedPost(carrierName) ||
        isUnstampedPost(currentOrder.shippingMethod);

      const resolvedCarrier = isUnstamped
        ? 'Sin franqueo (Carta ordinaria)'
        : (carrierName || currentOrder.carrier || (currentOrder.pickupPoint ? 'InPost' : null));

      const resolvedTrackingNumber = isUnstamped ? null : (trackingNumber || currentOrder.trackingNumber || null);
      const directCarrierUrl = (resolvedTrackingNumber && resolvedCarrier)
        ? getCarrierTrackingUrl(resolvedTrackingNumber, resolvedCarrier)
        : null;

      const resolvedTrackingUrl = isUnstamped
        ? '#'
        : (directCarrierUrl && directCarrierUrl !== '#'
            ? directCarrierUrl
            : (trackingUrl ||
               (resolvedTrackingNumber
                 ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(resolvedTrackingNumber)}`
                 : null)));

      const updateFields = {
        shippingStatus: mappedState.shippingStatus,
        shippingStatusLabel: mappedState.label,
        sendcloudStatus: statusMessage || mappedState.label,
        sendcloudStatusId: statusId ?? previousStatusId,
        trackingEvents: existingEvents,
        trackingHistory: existingHistory,
        updatedAt: Timestamp.now(),
      };

      if (shouldSendCustomerEmail) {
        updateFields.lastNotifiedShippingStatus = mappedState.shippingStatus;
        updateFields.lastNotifiedAt = Timestamp.now();
      }

      // Sincronizar el estado del pedido (status) que consume la interfaz web del cliente
      if (mappedState.shippingStatus === 'entregado') {
        updateFields.status = 'delivered';
        updateFields.deliveredAt = updateFields.deliveredAt || Timestamp.now();
        updateFields.hasSendcloudTakenControl = true;
      } else if (mappedState.shippingStatus === 'cancelado') {
        const isPaid =
          currentOrder.status === 'paid' ||
          currentOrder.status === 'PAID_VERIFIED' ||
          currentOrder.payment?.status === 'paid' ||
          Boolean(currentOrder.paidAt);
        if (isPaid) {
          try {
            const { processOrderRefundAndCancellation } = await import('@/lib/stripe/refundActuator');
            await processOrderRefundAndCancellation({
              orderId: currentOrder.id,
              orderData: currentOrder,
              reason: 'etiqueta_anulada_en_sendcloud',
              justification: `Sendcloud notificó la anulación de la etiqueta (${statusMessage || 'Etiqueta cancelada'}). Se procede a la cancelación del pedido y reembolso en Stripe.`,
              cancelledBy: 'sendcloud_webhook',
            });
          } catch (refundErr) {
            console.warn(`[Sendcloud Webhook] Error reembolsando pedido ${currentOrder.id}:`, refundErr.message);
          }
          updateFields.status = 'cancelled';
          updateFields.shippingStatus = 'cancelado';
          updateFields.isCancelledDueToLogistics = true;
          updateFields.sendcloudStatus = 'Cancelado / Etiqueta anulada';
          updateFields.cancelledAt = Timestamp.now();
        } else {
          updateFields.status = 'cancelled';
          updateFields.shippingStatus = 'cancelado';
          updateFields.sendcloudStatus = 'Cancelado / Etiqueta anulada';
          updateFields.cancelledAt = updateFields.cancelledAt || Timestamp.now();
        }
      } else if (
        mappedState.shippingStatus === 'en tránsito' ||
        mappedState.shippingStatus === 'enviado' ||
        mappedState.shippingStatus === 'listo para recoger' ||
        mappedState.shippingStatus === 'incidencia' ||
        mappedState.orderStatus === 'shipped'
      ) {
        updateFields.status = 'shipped';
        updateFields.shippedAt = updateFields.shippedAt || currentOrder.shippedAt || Timestamp.now();
        updateFields.hasSendcloudTakenControl = true;
      } else if (mappedState.shippingStatus === 'preparando') {
        if (!currentOrder.status || currentOrder.status === 'pending') {
          updateFields.status = 'processing';
        }
      }

      if (parcelId) {
        updateFields.parcelId = String(parcelId);
        updateFields.sendcloud_parcel_id = String(parcelId);
      }
      if (resolvedTrackingNumber) {
        updateFields.trackingNumber = String(resolvedTrackingNumber);
      }
      if (resolvedTrackingUrl) {
        updateFields.trackingUrl = String(resolvedTrackingUrl);
        updateFields.carrierTrackingUrl = String(directCarrierUrl || resolvedTrackingUrl);
      }
      if (resolvedCarrier) {
        updateFields.carrier = String(resolvedCarrier);
      }

      tx.update(orderRef, updateFields);
      tx.set(idempotencyRef, {
        eventId: eventKey,
        provider: 'sendcloud',
        action: action || 'parcel_status_changed',
        orderId: orderRef.id,
        parcelId: parcelId || null,
        statusId: statusId ?? null,
        shippingStatus: mappedState.shippingStatus,
        processedAt: Timestamp.now(),
      });

      return {
        duplicate: false,
        statusChanged,
        shouldSendCustomerEmail,
        keyType: keyStatusInfo.keyType,
        orderId: orderRef.id,
        updatedOrder: {
          ...currentOrder,
          ...updateFields,
        },
      };
    });

    if (txResult.duplicate) {
      return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
    }

    // 3. Dispara automáticamente un correo transaccional al email real del cliente
    if (txResult.shouldSendCustomerEmail && txResult.updatedOrder) {
      const decrypted = decryptOrderPII(txResult.updatedOrder);
      const toEmail =
        decrypted.customerEmail ||
        decrypted.customer?.email ||
        decrypted.shippingAddress?.email ||
        '';

      const customerName =
        decrypted.customer?.name ||
        decrypted.shippingAddress?.recipientName ||
        decrypted.shippingAddress?.name ||
        [decrypted.shippingAddress?.firstName, decrypted.shippingAddress?.lastName].filter(Boolean).join(' ') ||
        '';

      const isUnstampedDecrypted =
        isUnstampedPost(decrypted) ||
        isUnstampedPost(carrierName) ||
        isUnstampedPost(decrypted.shippingMethod);

      const resolvedTrackingNumber = isUnstampedDecrypted ? null : (decrypted.trackingNumber || trackingNumber || null);
      const resolvedCarrier = isUnstampedDecrypted
        ? 'Sin franqueo (Carta ordinaria)'
        : (decrypted.carrier || carrierName || (decrypted.pickupPoint ? 'InPost' : 'Sendcloud'));
      const directCarrierUrl = (resolvedTrackingNumber && resolvedCarrier) ? getCarrierTrackingUrl(resolvedTrackingNumber, resolvedCarrier) : null;
      const resolvedTrackingUrl = isUnstampedDecrypted
        ? '#'
        : (decrypted.carrierTrackingUrl ||
           (directCarrierUrl && directCarrierUrl !== '#' ? directCarrierUrl : null) ||
           decrypted.trackingUrl ||
           trackingUrl ||
           (resolvedTrackingNumber
             ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(resolvedTrackingNumber)}`
             : null));

      if (toEmail) {
        try {
          await sendShippingStatusEmail({
            toEmail,
            customerName,
            orderId: txResult.orderId,
            shippingStatus: mappedState.shippingStatus,
            statusMessage: statusMessage || mappedState.label,
            trackingNumber: resolvedTrackingNumber,
            trackingUrl: resolvedTrackingUrl,
            carrier: resolvedCarrier,
            shippingMethod: decrypted.shippingMethod,
            isUnstampedPost: isUnstampedDecrypted,
            items: decrypted.items || [],
            locale: decrypted.language || 'es-ES',
            uid: decrypted.uid || null,
          });
        } catch (emailErr) {
          console.error('[Sendcloud Webhook] Error enviando email de estado con Resend:', emailErr.message);
        }
      }
    }

    try {
      revalidateTag(CACHE_TAGS.ORDERS);
      revalidateTag(CACHE_TAGS.STATS);
    } catch {}
    invalidateCacheTags([CACHE_TAGS.ORDERS, CACHE_TAGS.STATS]);
    invalidateStripeMetricsCache();

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error('[Sendcloud Webhook Error]:', error);
    // Respondemos con 200 para evitar que Sendcloud desactive el webhook por reintentos fallidos de red
    return NextResponse.json({ received: true, error: error.message }, { status: 200 });
  }
}
