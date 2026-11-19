/**
 * @file lib/stripe/customOrderFulfillment.ts
 * Manejador Atómico de Pagos de Encargos en Webhooks de Stripe.
 *
 * REGLAS DE NEGOCIO:
 * 1. El dinero lo controla Stripe: Se activa al recibir checkout.session.completed o payment_intent.succeeded.
 * 2. Idempotencia total: Comprueba y registra en `processed_stripe_events` con transacción atómica.
 * 3. Actualiza el encargo a 'pagada' con `paidAt` y `stripePaymentIntentId`.
 * 4. Crea el pedido correspondiente en `orders` con `isCustomOrder: true`.
 * 5. REGLA ESTRICTA DE STOCK: "la cantidad del producto no se resta del stock ya que es un encargo".
 * 6. Dispara correos de confirmación de pago al cliente y al taller.
 */

import type Stripe from 'stripe';
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import { sendCustomOrderPaidEmail } from '@/lib/email/customOrderEmails';
import { encryptOrderPII } from '@/lib/security/crypto';

export interface CustomOrderWebhookResult {
  isCustomOrder: boolean;
  handled: boolean;
  orderId?: string | null;
  outcome: string;
}

/**
 * Detecta si un evento de Stripe pertenece a un encargo personalizado o solicitud de talla.
 */
export function extractCustomOrderIdFromEvent(event: Stripe.Event): string | null {
  const obj = event.data.object as unknown as Record<string, any>;
  const metadata = (obj.metadata as Record<string, string | undefined>) || {};

  if (metadata.customOrderId) {
    return metadata.customOrderId;
  }

  if (typeof obj.client_reference_id === 'string' && obj.client_reference_id.startsWith('CO-')) {
    return obj.client_reference_id;
  }

  return null;
}

/**
 * Procesa el pago de un encargo dentro del webhook de Stripe con deduplicación atómica.
 */
export async function processCustomOrderPaymentWebhook(
  event: Stripe.Event,
  customOrderId: string,
  _stripe?: Stripe
): Promise<CustomOrderWebhookResult> {
  const isPaymentSuccess =
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded' ||
    event.type === 'payment_intent.succeeded';

  if (!isPaymentSuccess) {
    return {
      isCustomOrder: true,
      handled: true,
      outcome: `IGNORED_NON_PAYMENT_EVENT_${event.type}`,
    };
  }

  const processedEventRef = adminDB
    .collection('processed_stripe_events')
    .doc(event.id) as DocumentReference;

  const customOrderRef = adminDB.collection('custom_orders').doc(customOrderId);

  const outcome = await adminDB.runTransaction(async (tx) => {
    // 1. Deduplicación atómica
    const processedSnap = await tx.get(processedEventRef);
    if (processedSnap.exists) {
      const data = processedSnap.data() as any;
      if (data?.status === 'COMPLETED') {
        return {
          duplicate: true,
          outcome: 'ALREADY_COMPLETED',
          orderId: data.orderId || null,
        };
      }
    }

    const customSnap = await tx.get(customOrderRef);
    if (!customSnap.exists) {
      tx.set(processedEventRef, {
        eventId: event.id,
        eventType: event.type,
        eventCreated: event.created,
        customOrderId,
        status: 'COMPLETED',
        outcome: 'CUSTOM_ORDER_NOT_FOUND',
        processedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      return { duplicate: false, outcome: 'CUSTOM_ORDER_NOT_FOUND', orderId: null };
    }

    const customData = customSnap.data() as any;
    const now = Timestamp.now();

    // 2. Extraer ID del Payment Intent y total abonado
    const obj = event.data.object as Record<string, any>;
    const paymentIntentId =
      typeof obj.payment_intent === 'string'
        ? obj.payment_intent
        : obj.payment_intent?.id || (event.type.startsWith('payment_intent.') ? obj.id : null);

    const amountTotalCents = obj.amount_total || obj.amount || Math.round((customData.quoteAmount || 0) * 100);
    const amountTotal = amountTotalCents / 100;
    const currency = (obj.currency || customData.quoteCurrency || 'EUR').toUpperCase();

    // 3. Resolver usuario asociado y dirección de envío para Sendcloud
    let resolvedUid =
      customData.userId ||
      customData.uid ||
      obj.metadata?.userId ||
      obj.metadata?.uid ||
      null;

    if (!resolvedUid && customData.customerEmail) {
      try {
        const uSnap = await adminDB
          .collection('users')
          .where('email', '==', customData.customerEmail)
          .limit(1)
          .get();
        if (!uSnap.empty) {
          resolvedUid = uSnap.docs[0].id;
        }
      } catch (e) {
        // Fallback no crítico
      }
    }

    const shippingDetails = obj.shipping_details || obj.customer_details;
    const shippingAddress = shippingDetails?.address
      ? {
          recipientName: shippingDetails.name || customData.customerName || 'Cliente',
          name: shippingDetails.name || customData.customerName || 'Cliente',
          street: shippingDetails.address.line1 || '',
          addressLine1: shippingDetails.address.line1 || '',
          addressLine2: shippingDetails.address.line2 || '',
          city: shippingDetails.address.city || '',
          postalCode: shippingDetails.address.postal_code || '',
          state: shippingDetails.address.state || '',
          country: (shippingDetails.address.country || 'ES').toUpperCase(),
          phone: shippingDetails.phone || customData.customerPhone || null,
          email: shippingDetails.email || customData.customerEmail,
        }
      : null;

    // 4. Crear el pedido formal en 'orders' con PII protegida y trazabilidad
    const cleanIdSuffix = customOrderId.replace(/^CO-/, '');
    const createdOrderId = `ORD-CO-${cleanIdSuffix}`;
    const orderRef = adminDB.collection('orders').doc(createdOrderId);

    const orderDocRaw = {
      id: createdOrderId,
      orderNumber: createdOrderId,
      status: 'PAID_VERIFIED',
      userId: resolvedUid,
      uid: resolvedUid,
      isCustomOrder: true,
      customOrderId: customOrderId,
      customOrderType: customData.type || 'custom_tailored',
      customer: {
        fullName: shippingDetails?.name || customData.customerName || 'Cliente',
        name: shippingDetails?.name || customData.customerName || 'Cliente',
        email: customData.customerEmail,
        phone: shippingDetails?.phone || customData.customerPhone || null,
      },
      shippingAddress,
      items: [
        {
          productId: customData.productId || 'custom_tailored_item',
          name: customData.productTitle || customData.description || 'Prenda confeccionada por encargo',
          optionValue: customData.size || null,
          quantity: 1,
          unitPrice: customData.quoteAmount || amountTotal,
          unitPriceCents: amountTotalCents,
          subtotal: customData.quoteAmount || amountTotal,
          subtotalCents: amountTotalCents,
          currency: 'EUR',
          image: customData.productImage || null,
          isCustomOrder: true,
        },
      ],
      total: amountTotal,
      totalCents: amountTotalCents,
      currency,
      // INVENTARIO: La cantidad NO se resta del stock ya que es una prenda por encargo
      stockReserved: false,
      stockDeducted: false,
      stripeSessionId: event.type.startsWith('checkout.session.') ? obj.id : customData.stripeSessionId || null,
      stripePaymentIntentId: paymentIntentId || null,
      createdAt: now,
      updatedAt: now,
    };

    const orderDoc = encryptOrderPII(orderDocRaw);
    tx.set(orderRef, orderDoc);

    // 5. Actualizar estado del encargo a 'pagada' y vincular con pedido formal
    tx.update(customOrderRef, {
      status: 'pagada',
      userId: resolvedUid,
      uid: resolvedUid,
      paidAt: now,
      stripePaymentIntentId: paymentIntentId || null,
      relatedOrderId: createdOrderId,
      updatedAt: now,
    });

    // 5. Registrar evento procesado con éxito
    tx.set(processedEventRef, {
      eventId: event.id,
      eventType: event.type,
      eventCreated: event.created,
      customOrderId,
      orderId: createdOrderId,
      paymentIntentId,
      status: 'COMPLETED',
      outcome: 'CUSTOM_ORDER_PAID_SUCCESS',
      processedAt: now,
      updatedAt: now,
    });

    return {
      duplicate: false,
      outcome: 'CUSTOM_ORDER_PAID_SUCCESS',
      orderId: createdOrderId,
      customData: { ...customData, status: 'pagada', paidAt: now },
    };
  });

  // 6. Si se pagó con éxito (no duplicado), despachar correo de confirmación
  if (outcome.outcome === 'CUSTOM_ORDER_PAID_SUCCESS' && (outcome as any).customData) {
    const customData = (outcome as any).customData;
    try {
      await sendCustomOrderPaidEmail({
        toEmail: customData.customerEmail,
        customerName: customData.customerName,
        customOrder: customData,
        orderId: outcome.orderId || customOrderId,
        locale: customData.locale || 'es-ES',
      });
    } catch (err) {
      console.warn('[CustomOrder Webhook] Error al enviar email de pago confirmado:', err);
    }
  }

  return {
    isCustomOrder: true,
    handled: true,
    orderId: outcome.orderId,
    outcome: outcome.outcome,
  };
}
