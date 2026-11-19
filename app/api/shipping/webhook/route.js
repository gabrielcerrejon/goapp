// app/api/shipping/webhook/route.js
import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  verifySendcloudWebhookSignature,
  mapSendcloudStatusToProjectState,
} from '@/lib/shipping/sendcloud';
import { decryptOrderPII } from '@/lib/security/crypto';
import { sendShippingStatusEmail } from '@/lib/email/resend';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ status: 'ok', service: 'sendcloud-shipping-webhook' }, { status: 200 });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

/**
 * Webhook Bidireccional de Sendcloud (Sendcloud ↔ Firebase → Resend):
 * 1. Verifica criptográficamente la firma HMAC-SHA256 (`Sendcloud-Signature`) con `crypto.timingSafeEqual`.
 * 2. Verifica la idempotencia en `processedEvents` dentro de una transacción atómica (`runTransaction`).
 * 3. Traduce el estado de Sendcloud a la máquina de estados del proyecto (`preparando`, `enviado`, `en tránsito`,
 *    `listo para recoger`, `entregado`, `incidencia`, `cancelado`) y actualiza Firestore en tiempo real.
 * 4. Dispara automáticamente la notificación por email al cliente mediante Resend.
 */
export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'webhook:shipping',
      maxRequests: 120,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const rawBody = await request.text();
    const signatureHeader =
      request.headers.get('sendcloud-signature') ||
      request.headers.get('Sendcloud-Signature') ||
      request.headers.get('x-sendcloud-signature');

    // 1. Verificación criptográfica obligatoria HMAC-SHA256 en tiempo constante
    const isSignatureValid = verifySendcloudWebhookSignature(rawBody, signatureHeader);
    if (!isSignatureValid) {
      return NextResponse.json(
        { error: 'Firma criptográfica Sendcloud-Signature inválida o ausente.' },
        { status: 401 }
      );
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Payload JSON inválido' }, { status: 400 });
    }

    // Si es un evento de validación de conexión de Sendcloud sin paquete asociado
    if (payload.action === 'integration_connected' || payload.action === 'integration_updated') {
      return NextResponse.json({ received: true, action: payload.action });
    }

    const parcel = payload.parcel || payload.shipment || payload.data || payload;
    const trackingNumber = parcel?.tracking_number || payload.tracking_number || payload.trackingNumber || null;
    const parcelId = parcel?.id ? String(parcel.id) : payload.parcel_id ? String(payload.parcel_id) : null;
    const orderNumberRef = parcel?.order_number ? String(parcel.order_number) : null;
    const trackingUrl = parcel?.tracking_url || null;
    const carrierName = parcel?.carrier?.code || parcel?.carrier?.name || null;

    const statusId = parcel?.status?.id ?? payload.status_id ?? null;
    const statusMessage =
      parcel?.status?.message ||
      payload.status?.message ||
      (typeof payload.status === 'string' ? payload.status : '') ||
      payload.action ||
      'Actualización de envío';

    if (!trackingNumber && !parcelId && !orderNumberRef) {
      return NextResponse.json(
        { error: 'Identificador de envío requerido (parcel.id, tracking_number u order_number)' },
        { status: 400 }
      );
    }

    // 2. Localizar el pedido en Firestore por parcelId, trackingNumber u order_number
    let orderRef = null;

    if (orderNumberRef) {
      const directRef = adminDB.collection('orders').doc(orderNumberRef);
      const directSnap = await directRef.get();
      if (directSnap.exists) {
        orderRef = directRef;
      }
    }

    if (!orderRef && parcelId) {
      const snap = await adminDB.collection('orders').where('parcelId', '==', String(parcelId)).limit(1).get();
      if (!snap.empty) {
        orderRef = snap.docs[0].ref;
      }
    }

    if (!orderRef && trackingNumber) {
      const snap = await adminDB
        .collection('orders')
        .where('trackingNumber', '==', String(trackingNumber))
        .limit(1)
        .get();
      if (!snap.empty) {
        orderRef = snap.docs[0].ref;
      }
    }

    if (!orderRef) {
      return NextResponse.json({ error: 'Pedido asociado al paquete no encontrado' }, { status: 404 });
    }

    const mappedState = mapSendcloudStatusToProjectState(statusId, statusMessage);
    const rawEventKey = `sendcloud_${orderRef.id}_${parcelId || trackingNumber || 'p'}_${statusId ?? statusMessage}_${
      payload.timestamp || ''
    }`
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 140);

    const processedEventRef = adminDB.collection('processedEvents').doc(rawEventKey);

    // 3. Transacción Atómica: Idempotencia + Actualización de Estado y Timeline en Firestore
    const txOutcome = await adminDB.runTransaction(async (tx) => {
      const evSnap = await tx.get(processedEventRef);
      if (evSnap.exists) {
        return { duplicate: true };
      }

      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new Error('Pedido no encontrado durante la transacción');
      }

      const currentOrder = orderSnap.data();
      const previousShippingStatus = currentOrder.shippingStatus || '';
      const statusChanged = previousShippingStatus !== mappedState.shippingStatus;

      const nowIso = new Date().toISOString();
      const trackingEventEntry = {
        status: mappedState.shippingStatus,
        code: String(statusId ?? mappedState.shippingStatus),
        title: mappedState.label,
        description: statusMessage || mappedState.label,
        message: statusMessage || mappedState.label,
        timestamp: nowIso,
      };

      const existingEvents = Array.isArray(currentOrder.trackingEvents) ? [...currentOrder.trackingEvents] : [];
      const existingHistory = Array.isArray(currentOrder.trackingHistory) ? [...currentOrder.trackingHistory] : [];

      existingEvents.push(trackingEventEntry);
      existingHistory.push(trackingEventEntry);

      const updateFields = {
        shippingStatus: mappedState.shippingStatus,
        status: mappedState.orderStatus || currentOrder.status || 'paid',
        hasSendcloudTakenControl: mappedState.orderStatus === 'shipped' || mappedState.orderStatus === 'delivered' || Boolean(currentOrder.hasSendcloudTakenControl),
        trackingEvents: existingEvents,
        trackingHistory: existingHistory,
        updatedAt: Timestamp.now(),
      };

      if (mappedState.orderStatus === 'shipped' && !currentOrder.shippedAt) {
        updateFields.shippedAt = Timestamp.now();
      }
      if (mappedState.orderStatus === 'delivered' && !currentOrder.deliveredAt) {
        updateFields.deliveredAt = Timestamp.now();
      }

      if (parcelId && !currentOrder.parcelId) updateFields.parcelId = String(parcelId);
      if (trackingNumber) updateFields.trackingNumber = String(trackingNumber);
      if (trackingUrl) updateFields.trackingUrl = String(trackingUrl);
      if (carrierName) updateFields.carrier = String(carrierName);

      tx.update(orderRef, updateFields);
      tx.set(processedEventRef, {
        eventId: rawEventKey,
        provider: 'sendcloud',
        orderId: orderRef.id,
        parcelId: parcelId || null,
        statusId: statusId ?? null,
        shippingStatus: mappedState.shippingStatus,
        processedAt: Timestamp.now(),
      });

      return {
        duplicate: false,
        statusChanged,
        orderId: orderRef.id,
        updatedOrder: {
          ...currentOrder,
          ...updateFields,
        },
      };
    });

    if (txOutcome.duplicate) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    // 4. Notificación transaccional automática por correo al cliente vía Resend si cambió el estado relevante
    if (txOutcome.statusChanged && mappedState.notifyCustomer) {
      const decryptedOrder = decryptOrderPII(txOutcome.updatedOrder);
      const toEmail =
        decryptedOrder.customerEmail ||
        decryptedOrder.customer?.email ||
        decryptedOrder.shippingAddress?.email ||
        '';
      const customerName =
        decryptedOrder.customer?.name ||
        decryptedOrder.shippingAddress?.recipientName ||
        decryptedOrder.shippingAddress?.name ||
        'Cliente';

      if (toEmail) {
        try {
          await sendShippingStatusEmail({
            toEmail,
            customerName,
            orderId: txOutcome.orderId,
            shippingStatus: mappedState.shippingStatus,
            statusMessage: statusMessage || mappedState.label,
            trackingNumber: decryptedOrder.trackingNumber,
            trackingUrl: decryptedOrder.trackingUrl,
            carrier: decryptedOrder.carrier,
          });
        } catch (emailErr) {
          console.error(
            `[Shipping Webhook] Error enviando notificación de estado con Resend para ${txOutcome.orderId}:`,
            emailErr.message
          );
        }
      }
    }

    return NextResponse.json({
      success: true,
      orderId: txOutcome.orderId,
      shippingStatus: mappedState.shippingStatus,
      status: mappedState.orderStatus,
    });
  } catch (error) {
    return handleApiError(error, 'Sendcloud Shipping Webhook');
  }
}
