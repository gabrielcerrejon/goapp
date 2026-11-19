/**
 * @file lib/stripe/fulfillment.js
 * Cumplimiento Atómico de Pedidos (Stripe → Firebase Transaction → Sendcloud → Resend).
 *
 * FASE 2.3 & FASE 4.2 / 4.3:
 * a) Comprueba la idempotencia del evento (`processedEvents`) y del pedido (`stockDeducted`) dentro de `runTransaction`.
 * b) Ejecuta una transacción atómica (`adminDB.runTransaction`) en Firestore: verifica y descuenta el stock real
 *    (consumiendo `reservedStock` primero para evitar doble descuento, y actualizando subcolección `variants`)
 *    y actualiza el estado del pedido.
 * c) Descifra en memoria los datos personales (AES-256-GCM) y conecta con Sendcloud usando las claves activas del `.env`
 *    para crear el envío/etiqueta y vincular `parcelId`, `trackingNumber` y `trackingUrl` al pedido en Firestore.
 * d) Envía el correo transaccional de confirmación al cliente mediante Resend usando el remitente definido en el `.env`.
 */

import { adminDB } from '@/lib/firebase/admin';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { getStripe } from '@/lib/stripe/server';
import { createShipment } from '@/services/shipping.server';
import { calculateEstimatedDeliveryDate } from '@/services/shipping';
import { decryptOrderPII } from '@/lib/security/crypto';
import { sendOrderConfirmationEmail, sendAdminNewOrderEmail } from '@/lib/email/resend';
import { sendCustomOrderPaidEmail } from '@/lib/email/customOrderEmails';
import { clearUserActiveCheckout } from '@/lib/orders/deduplication';
import { processOrderRefundAndCancellation } from '@/lib/stripe/refundActuator';
import { revalidateTag } from 'next/cache';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';
import { invalidateStripeMetricsCache } from '@/lib/stripe/metrics';

export async function fulfillOrder({
  orderId,
  uid = null,
  metadata = {},
  paymentIntentId = null,
  customerDetails = {},
  stripeSessionId = null,
  eventId = null,
  eventType = 'payment.confirmed',
}) {
  if (!orderId && !stripeSessionId && !paymentIntentId) {
    console.warn('[Stripe Fulfillment] fulfillOrder invocado sin identificador de pedido.');
    return null;
  }

  // 1. Localizar la referencia del documento del pedido antes de abrir la transacción
  let orderRef = null;

  if (orderId) {
    const candidateRef = adminDB.collection('orders').doc(String(orderId));
    const candidateSnap = await candidateRef.get();
    if (candidateSnap.exists) {
      orderRef = candidateRef;
    }
  }

  if (!orderRef && stripeSessionId) {
    const snap = await adminDB
      .collection('orders')
      .where('stripeCheckoutSessionId', '==', String(stripeSessionId))
      .limit(1)
      .get();
    if (!snap.empty) {
      orderRef = snap.docs[0].ref;
    }
  }

  if (!orderRef && paymentIntentId) {
    const snap = await adminDB
      .collection('orders')
      .where('stripePaymentIntentId', '==', String(paymentIntentId))
      .limit(1)
      .get();
    if (!snap.empty) {
      orderRef = snap.docs[0].ref;
    }
  }

  // 1.5. Consultar balance_transaction real de Stripe para obtener desglose financiero exacto
  const stripe = getStripe();
  let stripeFinancials = null;

  try {
    let resolvedPiObj = null;
    let resolvedChargeObj = null;

    if (paymentIntentId) {
      resolvedPiObj = await stripe.paymentIntents.retrieve(paymentIntentId, {
        expand: ['latest_charge.balance_transaction', 'payment_method'],
      });
      if (resolvedPiObj.latest_charge && typeof resolvedPiObj.latest_charge === 'object') {
        resolvedChargeObj = resolvedPiObj.latest_charge;
      }
    } else if (stripeSessionId) {
      const sessionObj = await stripe.checkout.sessions.retrieve(stripeSessionId, {
        expand: ['payment_intent.latest_charge.balance_transaction'],
      });
      if (sessionObj.payment_intent && typeof sessionObj.payment_intent === 'object') {
        resolvedPiObj = sessionObj.payment_intent;
        if (resolvedPiObj.latest_charge && typeof resolvedPiObj.latest_charge === 'object') {
          resolvedChargeObj = resolvedPiObj.latest_charge;
        }
      } else if (typeof sessionObj.payment_intent === 'string') {
        resolvedPiObj = await stripe.paymentIntents.retrieve(sessionObj.payment_intent, {
          expand: ['latest_charge.balance_transaction', 'payment_method'],
        });
        if (resolvedPiObj.latest_charge && typeof resolvedPiObj.latest_charge === 'object') {
          resolvedChargeObj = resolvedPiObj.latest_charge;
        }
      }
    }

    if (resolvedChargeObj) {
      let balanceTxn = null;
      if (resolvedChargeObj.balance_transaction && typeof resolvedChargeObj.balance_transaction === 'object') {
        balanceTxn = resolvedChargeObj.balance_transaction;
      } else if (typeof resolvedChargeObj.balance_transaction === 'string') {
        balanceTxn = await stripe.balanceTransactions.retrieve(resolvedChargeObj.balance_transaction);
      }

      const grossCents = balanceTxn?.amount ?? resolvedChargeObj.amount ?? resolvedPiObj?.amount ?? 0;
      const feeCents = balanceTxn?.fee ?? 0;
      const netCents = balanceTxn?.net ?? (grossCents - feeCents);
      const feeDetails = balanceTxn?.fee_details ?? [];

      const cardDetails = resolvedChargeObj.payment_method_details?.card || resolvedPiObj?.payment_method?.card || null;
      const paymentMethodType = resolvedChargeObj.payment_method_details?.type || resolvedPiObj?.payment_method?.type || 'card';

      stripeFinancials = {
        stripePaymentIntentId: resolvedPiObj?.id || paymentIntentId || null,
        stripeChargeId: resolvedChargeObj.id,
        stripeBalanceTransactionId: balanceTxn?.id || null,
        stripeGrossAmountCents: grossCents,
        stripeGrossAmount: Number((grossCents / 100).toFixed(2)),
        stripeFeeCents: feeCents,
        stripeFee: Number((feeCents / 100).toFixed(2)),
        stripeNetCents: netCents,
        stripeNet: Number((netCents / 100).toFixed(2)),
        stripeFeeDetails: feeDetails,
        stripePaymentMethod: {
          type: paymentMethodType,
          brand: cardDetails?.brand || 'card',
          last4: cardDetails?.last4 || '',
        },
        stripePaymentStatus: resolvedPiObj?.status || resolvedChargeObj.status || 'succeeded',
      };
    }
  } catch (stripeErr) {
    console.warn('[Stripe Fulfillment] Aviso recuperando balance_transaction de Stripe:', stripeErr.message);
  }

  if (!orderRef) {
    // Si no existía pedido previo en Firestore, crearlo automáticamente a partir de la confirmación de Stripe
    const fallbackId = orderId || metadata?.orderId || `ORD-${Date.now().toString().slice(-6)}`;
    orderRef = adminDB.collection('orders').doc(String(fallbackId));
    
    await orderRef.set({
      id: orderRef.id,
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
      uid: uid || metadata?.uid || 'guest',
      status: 'pending_payment',
      items: [],
      total: stripeFinancials?.stripeGrossAmountCents || 0,
      subtotal: stripeFinancials?.stripeGrossAmountCents || 0,
      customerEmail: customerDetails?.email || metadata?.customerEmail || '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }, { merge: true });
  }

  const resolvedOrderId = orderRef.id;
  const eventRef = eventId ? adminDB.collection('processedEvents').doc(`stripe_${String(eventId)}`) : null;

  // 2. Transacción Atómica en Firestore: Idempotencia + Verificación y Descuento de Stock + Estado de Pago
  const txResult = await adminDB.runTransaction(async (tx) => {
    // --- FASE DE LECTURA (Todas las lecturas antes de cualquier escritura) ---
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      throw new Error(`El pedido ${resolvedOrderId} no existe en Firestore.`);
    }

    const orderData = orderSnap.data();

    // SEGURIDAD: Si el pedido está cancelado en Firestore (por error en plataforma o cancelación administrativa),
    // NUNCA revivir a paid, NUNCA descontar stock y NUNCA llamar a Sendcloud.
    if (
      orderData.status === 'cancelled' ||
      orderData.status === 'canceled' ||
      orderData.status === 'cancelado' ||
      String(orderData.shippingStatus || '').toLowerCase().includes('cancel') ||
      orderData.stockRestored === true ||
      Boolean(orderData.cancellationReason)
    ) {
      console.warn(`[Stripe Fulfillment] Pedido ${resolvedOrderId} cancelado en plataforma. Abortando cumplimiento para proteger stock e integridad.`);
      return {
        alreadyFulfilled: false,
        isCancelled: true,
        orderData,
      };
    }

    if (orderData.stripePaymentIntentId && paymentIntentId && orderData.stripePaymentIntentId !== paymentIntentId) {
      throw new Error(`Conflicto de PaymentIntent: el pedido ${resolvedOrderId} está vinculado a ${orderData.stripePaymentIntentId}, pero se recibió ${paymentIntentId}`);
    }

    if (metadata?.orderId && String(metadata.orderId) !== String(resolvedOrderId)) {
      throw new Error(`Conflicto de OrderId: la metadata de Stripe indica ${metadata.orderId}, pero el pedido es ${resolvedOrderId}`);
    }

    if (eventRef) {
      const eventSnap = await tx.get(eventRef);
      if (eventSnap.exists) {
        return {
          alreadyFulfilled: true,
          orderData,
        };
      }
    }

    if (orderData.status === 'paid' && orderData.stockDeducted === true) {
      if (eventRef) {
        tx.set(eventRef, {
          eventId: String(eventId),
          provider: 'stripe',
          type: eventType,
          orderId: resolvedOrderId,
          processedAt: Timestamp.now(),
        });
      }
      return {
        alreadyFulfilled: true,
        orderData,
      };
    }

    const items = Array.isArray(orderData.items) ? orderData.items : [];
    const productReads = [];

    const resolvedCustomOrderId =
      orderData.customOrderId ||
      metadata?.customOrderId ||
      (orderData.items || []).find((i) => i.customOrderId)?.customOrderId ||
      null;

    const isOrderCustom = Boolean(
      orderData.isCustomOrder ||
      metadata?.isCustomOrder === 'true' ||
      metadata?.isCustomOrder === true ||
      resolvedCustomOrderId ||
      items.some((i) => i.isCustomOrder)
    );

    for (const item of items) {
      if (isOrderCustom || item.isCustomOrder) continue;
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

      productReads.push({
        item,
        prodRef,
        prodSnap,
        variantRef,
        variantSnap,
      });
    }

    // --- FASE DE CÁLCULO Y ESCRITURA ATÓMICA DE STOCK ---
    for (const entry of productReads) {
      const { item, prodRef, prodSnap, variantRef, variantSnap } = entry;
      if (!prodSnap.exists) continue;
      if (isOrderCustom || item.isCustomOrder) continue;

      const prodData = prodSnap.data();
      const qty = Math.max(1, parseInt(item.quantity, 10) || 1);

      const currentStock = Math.max(0, Number(prodData.stock) || 0);
      const currentReserved = Math.max(0, Number(prodData.reservedStock) || 0);

      // Descuento definitivo del stock físico al confirmarse la compra:
      // 1. El stock físico real (almacén) se reduce en las unidades compradas (`qty`).
      // 2. El stock reservado en carritos (`reservedStock`) se libera/consume en la medida reservada.
      const consumedFromReserved = Math.min(currentReserved, qty);
      const newReserved = Math.max(0, currentReserved - consumedFromReserved);
      const newStock = Math.max(0, currentStock - qty);

      const prodUpdate = {
        stock: newStock,
        reservedStock: newReserved,
        updatedAt: Timestamp.now(),
      };
      if (typeof prodData.totalStock === 'number') {
        prodUpdate.totalStock = Math.max(0, prodData.totalStock - qty);
      }

      const optVal =
        item.reservedOptionValue ||
        item.options?.[0]?.value ||
        item.selectedOptions?.size ||
        item.selectedOptions?.talla ||
        null;

      if (Array.isArray(prodData.options) && prodData.options.length > 0 && optVal) {
        prodUpdate.options = prodData.options.map((opt) => {
          if (opt.value === optVal && typeof opt.stock === 'number') {
            const optReserved = Math.max(0, Number(opt.reservedStock) || 0);
            const optConsumedRes = Math.min(optReserved, qty);
            const optUpdate = {
              ...opt,
              stock: Math.max(0, opt.stock - qty),
              reservedStock: Math.max(0, optReserved - optConsumedRes),
            };
            if (typeof opt.totalStock === 'number') {
              optUpdate.totalStock = Math.max(0, opt.totalStock - qty);
            }
            return optUpdate;
          }
          return opt;
        });
      }

      tx.update(prodRef, prodUpdate);

      // Si existe variante en subcolección `products/{productId}/variants/{variantId}`, actualizarla atómicamente
      if (variantRef && variantSnap && variantSnap.exists) {
        const vData = variantSnap.data();
        const vStock = Math.max(0, Number(vData.stock) || 0);
        const vReserved = Math.max(0, Number(vData.reservedStock) || 0);
        const vConsumedRes = Math.min(vReserved, qty);

        const vUpdate = {
          stock: Math.max(0, vStock - qty),
          reservedStock: Math.max(0, vReserved - vConsumedRes),
          updatedAt: Timestamp.now(),
        };
        if (typeof vData.totalStock === 'number') {
          vUpdate.totalStock = Math.max(0, vData.totalStock - qty);
        }
        tx.update(variantRef, vUpdate);
      }
    }

    const nowIso = new Date().toISOString();
    const eta =
      orderData.estimatedDeliveryDate ||
      calculateEstimatedDeliveryDate(Date.now(), orderData.shippingMethod || 'home_delivery');

    const currentHistory = Array.isArray(orderData.trackingHistory) ? [...orderData.trackingHistory] : [];
    const currentEvents = Array.isArray(orderData.trackingEvents) ? [...orderData.trackingEvents] : [];

    const confirmedEntry = {
      status: 'preparando',
      code: 'confirmed',
      title: 'Pago Confirmado',
      description: 'Pago verificado y stock asignado correctamente.',
      message: 'Pago verificado y stock asignado correctamente.',
      timestamp: nowIso,
    };

    if (!currentHistory.some((h) => h.status === 'confirmed' || h.code === 'confirmed')) {
      currentHistory.unshift(confirmedEntry);
    }
    if (!currentEvents.some((e) => e.status === 'confirmed' || e.code === 'confirmed')) {
      currentEvents.push(confirmedEntry);
    }

    const baseOrderUpdate = {
      status: 'paid',
      shippingStatus: orderData.shippingStatus && orderData.shippingStatus !== 'pending' ? orderData.shippingStatus : 'preparando',
      paidAt: orderData.paidAt || Timestamp.now(),
      updatedAt: Timestamp.now(),
      stockDeducted: isOrderCustom ? false : true,
      ...(isOrderCustom ? { isCustomOrder: true } : {}),
      ...(resolvedCustomOrderId ? { customOrderId: String(resolvedCustomOrderId) } : {}),
      stripePaymentIntentId: paymentIntentId || orderData.stripePaymentIntentId || null,
      stripeCheckoutSessionId: stripeSessionId || orderData.stripeCheckoutSessionId || null,
      estimatedDeliveryDate: eta,
      trackingHistory: currentHistory,
      trackingEvents: currentEvents,
    };

    if (stripeFinancials) {
      baseOrderUpdate.stripePaymentIntentId = stripeFinancials.stripePaymentIntentId || baseOrderUpdate.stripePaymentIntentId;
      baseOrderUpdate.stripeChargeId = stripeFinancials.stripeChargeId;
      baseOrderUpdate.stripeBalanceTransactionId = stripeFinancials.stripeBalanceTransactionId;
      baseOrderUpdate.stripeGrossAmountCents = stripeFinancials.stripeGrossAmountCents;
      baseOrderUpdate.stripeGrossAmount = stripeFinancials.stripeGrossAmount;
      baseOrderUpdate.stripeFeeCents = stripeFinancials.stripeFeeCents;
      baseOrderUpdate.stripeFee = stripeFinancials.stripeFee;
      baseOrderUpdate.stripeNetCents = stripeFinancials.stripeNetCents;
      baseOrderUpdate.stripeNet = stripeFinancials.stripeNet;
      baseOrderUpdate.stripeFeeDetails = stripeFinancials.stripeFeeDetails;
      baseOrderUpdate.stripePaymentMethod = stripeFinancials.stripePaymentMethod;
      baseOrderUpdate.stripePaymentStatus = stripeFinancials.stripePaymentStatus;
    }

    if (metadata?.subtotal !== undefined) {
      const metaSubtotal = Number(metadata.subtotal);
      if (!isNaN(metaSubtotal) && metaSubtotal > 0 && orderData.subtotal !== metaSubtotal) {
        console.warn(`[Stripe Fulfillment] Reconciliando subtotal con PaymentIntent: ${orderData.subtotal} -> ${metaSubtotal}`);
        baseOrderUpdate.subtotal = metaSubtotal;
      }
    }
    if (metadata?.discount !== undefined) {
      const metaDiscount = Number(metadata.discount);
      if (!isNaN(metaDiscount) && orderData.discount !== metaDiscount) {
        baseOrderUpdate.discount = metaDiscount;
      }
    }
    if (metadata?.discountCode && !orderData.discountCode) {
      baseOrderUpdate.discountCode = String(metadata.discountCode);
    }
    if (metadata?.shippingCost !== undefined) {
      const metaShipping = Number(metadata.shippingCost);
      if (!isNaN(metaShipping) && orderData.shippingCost !== metaShipping) {
        baseOrderUpdate.shippingCost = metaShipping;
        baseOrderUpdate.shipping = metaShipping;
      }
    }
    if (metadata?.paymentFee !== undefined) {
      const metaFee = Number(metadata.paymentFee);
      if (!isNaN(metaFee) && orderData.paymentFee !== metaFee) {
        baseOrderUpdate.paymentFee = metaFee;
      }
    }
    if (metadata?.paymentFeePercentage !== undefined && orderData.paymentFeePercentage === undefined) {
      baseOrderUpdate.paymentFeePercentage = Number(metadata.paymentFeePercentage) || 0;
    }

    const activeSubtotal = baseOrderUpdate.subtotal !== undefined ? baseOrderUpdate.subtotal : (orderData.subtotal || 0);
    const activeDiscount = baseOrderUpdate.discount !== undefined ? baseOrderUpdate.discount : (orderData.discount || 0);
    const activeShipping = baseOrderUpdate.shippingCost !== undefined ? baseOrderUpdate.shippingCost : (orderData.shippingCost || 0);
    const activeFee = baseOrderUpdate.paymentFee !== undefined ? baseOrderUpdate.paymentFee : (orderData.paymentFee || 0);
    const expectedTotal = Math.max(0, activeSubtotal - activeDiscount + activeShipping + activeFee);

    if (expectedTotal > 0 && orderData.total !== expectedTotal) {
      console.warn(`[Stripe Fulfillment] Reconciliando total exacto del pedido: ${orderData.total} -> ${expectedTotal}`);
      baseOrderUpdate.total = expectedTotal;
    }

    if (Array.isArray(orderData.items) && orderData.items.length === 1 && activeSubtotal > 0) {
      const singleItem = { ...orderData.items[0] };
      const singlePrice = Number(singleItem.price || 0);
      if (singlePrice > 0) {
        const calculatedQty = Math.round(activeSubtotal / singlePrice);
        if (calculatedQty > 0 && calculatedQty * singlePrice === activeSubtotal && singleItem.quantity !== calculatedQty) {
          console.warn(`[Stripe Fulfillment] Auto-curando cantidad de item: ${singleItem.quantity} -> ${calculatedQty}`);
          singleItem.quantity = calculatedQty;
          baseOrderUpdate.items = [singleItem];
        }
      }
    }

    tx.update(orderRef, baseOrderUpdate);

    if (resolvedCustomOrderId) {
      const customOrderRef = adminDB.collection('custom_orders').doc(String(resolvedCustomOrderId));
      const customSnap = await tx.get(customOrderRef);
      if (customSnap.exists) {
        tx.update(customOrderRef, {
          status: 'pagada',
          paidAt: Timestamp.now(),
          relatedOrderId: resolvedOrderId,
          updatedAt: Timestamp.now(),
        });
      }
    }

    if (eventRef) {
      tx.set(eventRef, {
        eventId: String(eventId),
        provider: 'stripe',
        type: eventType,
        orderId: resolvedOrderId,
        processedAt: Timestamp.now(),
      });
    }

    return {
      alreadyFulfilled: false,
      orderData: {
        ...orderData,
        ...baseOrderUpdate,
      },
    };
  });

  // Si el pedido está cancelado en la plataforma, emitir auto-reembolso si hubo cobro y abortar inmediatamente
  if (txResult?.isCancelled) {
    if (paymentIntentId || stripeSessionId) {
      try {
        await processOrderRefundAndCancellation({
          orderId: resolvedOrderId,
          orderData: txResult.orderData,
          reason: txResult.orderData?.cancellationReason || 'platform_error_order_cancelled',
          justification: 'Auto-reembolso: Cobro detectado sobre un pedido cancelado en la plataforma.',
          cancelledBy: 'system',
        });
      } catch (refErr) {
        console.warn(`[Stripe Fulfillment] Error reembolsando pedido cancelado ${resolvedOrderId}:`, refErr?.message);
      }
    }
    return {
      alreadyFulfilled: false,
      isCancelled: true,
      error: 'El pedido fue cancelado en la plataforma y no puede transaccionarse ni descontar stock.',
      orderData: txResult.orderData,
    };
  }

  // Si el evento ya había sido procesado y el pedido ya tenía etiqueta y email enviados, retornar de inmediato
  if (
    txResult.alreadyFulfilled &&
    txResult.orderData.parcelId &&
    txResult.orderData.confirmationEmailSent
  ) {
    return {
      alreadyFulfilled: true,
      orderId: resolvedOrderId,
      order: decryptOrderPII({ id: resolvedOrderId, ...txResult.orderData }),
    };
  }

  // Descifrar en memoria el pedido para operar con Sendcloud y Resend
  const decryptedOrder = decryptOrderPII({
    id: resolvedOrderId,
    ...txResult.orderData,
  });

  // 3. Limpiar del carrito del usuario las prendas compradas
  const targetUid = uid || decryptedOrder.uid;
  if (targetUid && targetUid !== 'guest') {
    const purchasedItemIds = new Set(
      (decryptedOrder.items || []).map((i) => String(i.variantId || i.id || i.productId))
    );

    const cleanCollection = async (colRef) => {
      try {
        const snap = await colRef.get();
        if (snap.empty) return;
        const batch = adminDB.batch();
        snap.forEach((doc) => {
          const data = doc.data();
          if (
            purchasedItemIds.has(doc.id) ||
            (data.variantId && purchasedItemIds.has(String(data.variantId))) ||
            (data.id && purchasedItemIds.has(String(data.id))) ||
            (data.productId && purchasedItemIds.has(String(data.productId)))
          ) {
            batch.delete(doc.ref);
          }
        });
        await batch.commit();
      } catch {
        // Ignorar si la subcolección está vacía
      }
    };

    await cleanCollection(adminDB.collection(`users/${targetUid}/cartItems`));
    await cleanCollection(adminDB.collection('users').doc(targetUid).collection('cart'));

    // Purgar checkout activo y cualquier borrador huérfano para evitar pedidos duplicados
    try {
      await clearUserActiveCheckout(targetUid);
      const pendingSnap = await adminDB
        .collection('orders')
        .where('uid', '==', targetUid)
        .where('status', '==', 'pending_payment')
        .get();
      if (!pendingSnap.empty) {
        const batch = adminDB.batch();
        pendingSnap.forEach((d) => {
          if (d.id !== resolvedOrderId) {
            batch.delete(d.ref);
          }
        });
        await batch.commit();
      }
    } catch {}
  }

  // 3.1 Incrementar contador de usos en la promoción de Firestore si se utilizó un cupón
  const promoCodeUsed = String(
    decryptedOrder.discountCode ||
    metadata?.discountCode ||
    ''
  ).trim().toUpperCase();

  if (!txResult.alreadyFulfilled && promoCodeUsed) {
    try {
      const promosSnap = await adminDB.collection('promotions').get();
      for (const pDoc of promosSnap.docs) {
        const pData = pDoc.data();
        const c = String(pData.code || pDoc.id || '').trim().toUpperCase();
        if (c === promoCodeUsed) {
          await pDoc.ref.update({
            usageCount: FieldValue.increment(1),
            updatedAt: Timestamp.now(),
          });
          break;
        }
      }
    } catch (promoCountErr) {
      console.warn(`[Stripe Fulfillment] Aviso al incrementar usageCount para ${promoCodeUsed}:`, promoCountErr.message);
    }
  }

  // 4. Conectar con Sendcloud para crear el envío y la etiqueta oficial si aún no tiene `parcelId`
  let shipmentResult = null;
  let shipmentError = null;

  if (!decryptedOrder.parcelId) {
    try {
      const customerData = {
        name:
          metadata?.customerName ||
          customerDetails?.name ||
          decryptedOrder.customer?.name ||
          decryptedOrder.shippingAddress?.recipientName ||
          decryptedOrder.shippingAddress?.name ||
          [decryptedOrder.shippingAddress?.firstName, decryptedOrder.shippingAddress?.lastName].filter(Boolean).join(' ') ||
          '',
        email:
          metadata?.customerEmail ||
          customerDetails?.email ||
          decryptedOrder.customerEmail ||
          decryptedOrder.customer?.email ||
          decryptedOrder.shippingAddress?.email ||
          '',
        phone:
          metadata?.customerPhone ||
          customerDetails?.phone ||
          decryptedOrder.customerPhone ||
          decryptedOrder.customer?.phone ||
          decryptedOrder.shippingAddress?.phone ||
          '',
      };

      const pickupPointData = metadata?.pointId
        ? {
            pointId: metadata.pointId,
            pointName: metadata.pointName,
            pointAddress: metadata.pointAddress,
            pointPostalCode: metadata.pointPostalCode || '',
            pointCity: metadata.pointCity || '',
          }
        : decryptedOrder.pickupPoint || null;

      shipmentResult = await createShipment({
        orderId: resolvedOrderId,
        customer: customerData,
        shippingAddress: decryptedOrder.shippingAddress || null,
        pickupPoint: pickupPointData,
        shippingMethod: metadata?.shippingMethod || decryptedOrder?.shippingMethod || (pickupPointData ? 'inpost_pudo' : 'home_delivery'),
        items: decryptedOrder.items || [],
      });

      const labelEntry = {
        status: 'preparando',
        code: 'label_created',
        title: 'Envío registrado en Sendcloud',
        description: `Paquete asignado a ${shipmentResult.carrier}${
          shipmentResult.trackingNumber ? ` (Tracking: ${shipmentResult.trackingNumber})` : ''
        }`,
        message: `Paquete asignado a ${shipmentResult.carrier}`,
        timestamp: new Date().toISOString(),
        carrier: shipmentResult.carrier,
        trackingNumber: shipmentResult.trackingNumber,
        trackingUrl: shipmentResult.trackingUrl,
      };

      const updatedHistory = Array.isArray(decryptedOrder.trackingHistory)
        ? [...decryptedOrder.trackingHistory, labelEntry]
        : [labelEntry];
      const updatedEvents = Array.isArray(decryptedOrder.trackingEvents)
        ? [...decryptedOrder.trackingEvents, labelEntry]
        : [labelEntry];

      const shippingFields = {
        carrier: shipmentResult.carrier,
        parcelId: shipmentResult.parcelId,
        sendcloud_parcel_id: shipmentResult.parcelId,
        trackingNumber: shipmentResult.trackingNumber,
        trackingUrl: shipmentResult.trackingUrl,
        shippingLabelUrl: shipmentResult.shippingLabelUrl,
        shippingStatus: 'preparando',
        trackingHistory: updatedHistory,
        trackingEvents: updatedEvents,
        updatedAt: Timestamp.now(),
      };

      await orderRef.set(shippingFields, { merge: true });
      Object.assign(decryptedOrder, shippingFields);
    } catch (shipErr) {
      shipmentError = shipErr.message;
      console.error(`[Stripe Fulfillment] Error registrando envío en Sendcloud para ${resolvedOrderId}:`, shipErr.message);

      const latestOrderSnap = await orderRef.get();
      const latestOrderData = latestOrderSnap.exists ? latestOrderSnap.data() : {};

      if (latestOrderData?.status === 'cancelled') {
        console.log(`[Stripe Fulfillment] Pedido ${resolvedOrderId} auto-cancelado por fallo en Sendcloud.`);
      } else {
        // Ejecutar auto-cancelación garantizada con reembolso en Stripe
        try {
          const { autoCancelOrderDueToSendcloudShippingFailure } = await import(
            '@/lib/shipping/sendcloudProductSync'
          );
          await autoCancelOrderDueToSendcloudShippingFailure({
            orderId: resolvedOrderId,
            orderData: decryptedOrder,
            reason: 'error_logistico_sendcloud',
            errorMessage: shipErr.message,
          });
        } catch (autoErr) {
          console.error(`[Stripe Fulfillment] Fallo en fallback de auto-cancelación para ${resolvedOrderId}:`, autoErr.message);
        }
      }
    }
  }

  // 5. Enviar correo transaccional de confirmación mediante Resend si aún no se ha enviado
  const checkCancelledSnap = await orderRef.get();
  const isOrderCancelledNow = checkCancelledSnap.exists && checkCancelledSnap.data()?.status === 'cancelled';

  if (!isOrderCancelledNow && !decryptedOrder.confirmationEmailSent) {
    const recipientEmail =
      decryptedOrder.customerEmail ||
      decryptedOrder.customer?.email ||
      decryptedOrder.shippingAddress?.email ||
      metadata?.customerEmail ||
      customerDetails?.email ||
      '';

    const recipientName =
      decryptedOrder.customer?.name ||
      decryptedOrder.shippingAddress?.recipientName ||
      decryptedOrder.shippingAddress?.name ||
      [decryptedOrder.shippingAddress?.firstName, decryptedOrder.shippingAddress?.lastName].filter(Boolean).join(' ') ||
      metadata?.customerName ||
      customerDetails?.name ||
      '';

    if (recipientEmail) {
      try {
        if (resolvedCustomOrderId) {
    try {
      const customSnap = await adminDB.collection('custom_orders').doc(String(resolvedCustomOrderId)).get();
      if (customSnap.exists) {
        const cData = customSnap.data();
        await sendCustomOrderPaidEmail({
          toEmail: cData.customerEmail,
          customerName: cData.customerName,
          customOrder: cData,
          orderId: resolvedOrderId,
          locale: cData.locale || 'es-ES',
        });
      }
    } catch (customEmailErr) {
      console.warn('[Stripe Fulfillment] Aviso enviando correo de encargo pagado:', customEmailErr?.message);
    }
  }

  await sendOrderConfirmationEmail({
          toEmail: recipientEmail,
          customerName: recipientName,
          orderId: resolvedOrderId,
          items: decryptedOrder.items || [],
          subtotal: decryptedOrder.subtotal || decryptedOrder.total || 0,
          shippingCost: decryptedOrder.shippingCost || 0,
          discount: decryptedOrder.discount || 0,
          paymentFee: decryptedOrder.paymentFee || 0,
          total: decryptedOrder.total || 0,
          shippingInfo: {
            carrier: decryptedOrder.carrier,
            shippingMethod: decryptedOrder.shippingMethod,
            trackingNumber: decryptedOrder.trackingNumber,
            trackingUrl: decryptedOrder.trackingUrl,
            pickupPoint: decryptedOrder.pickupPoint,
          },
          shippingAddress: decryptedOrder.shippingAddress || null,
          paymentMethod: decryptedOrder.stripePaymentMethod?.brand ? `Tarjeta (•••• ${decryptedOrder.stripePaymentMethod.last4 || '4242'})` : 'Tarjeta (Stripe)',
          locale: decryptedOrder.language || 'es-ES',
          uid: decryptedOrder.uid || uid || null,
        });

        await orderRef.set(
          {
            confirmationEmailSent: true,
            confirmationEmailSentAt: Timestamp.now(),
          },
          { merge: true }
        );
        decryptedOrder.confirmationEmailSent = true;
      } catch (emailErr) {
        console.error(`[Stripe Fulfillment] Error enviando email con Resend para ${resolvedOrderId}:`, emailErr.message);
      }
    }
  }

  // 6. Enviar notificación al administrador del nuevo pedido realizado (admin-nuevo-pedido.html)
  if (!decryptedOrder.adminNotificationSent) {
    const recipientEmail =
      decryptedOrder.customerEmail ||
      decryptedOrder.customer?.email ||
      decryptedOrder.shippingAddress?.email ||
      metadata?.customerEmail ||
      customerDetails?.email ||
      '';

    const recipientName =
      decryptedOrder.customer?.name ||
      decryptedOrder.shippingAddress?.recipientName ||
      decryptedOrder.shippingAddress?.name ||
      [decryptedOrder.shippingAddress?.firstName, decryptedOrder.shippingAddress?.lastName].filter(Boolean).join(' ') ||
      metadata?.customerName ||
      customerDetails?.name ||
      '';

    try {
      await sendAdminNewOrderEmail({
        orderId: resolvedOrderId,
        customerName: recipientName,
        customerEmail: recipientEmail,
        customerPhone:
          decryptedOrder.customerPhone ||
          decryptedOrder.customer?.phone ||
          decryptedOrder.shippingAddress?.phone ||
          metadata?.customerPhone ||
          '',
        items: decryptedOrder.items || [],
        subtotal: decryptedOrder.subtotal || decryptedOrder.total || 0,
        shippingCost: decryptedOrder.shippingCost || 0,
        discount: decryptedOrder.discount || 0,
        total: decryptedOrder.total || 0,
        shippingInfo: {
          carrier: decryptedOrder.carrier,
          shippingMethod: decryptedOrder.shippingMethod,
          trackingNumber: decryptedOrder.trackingNumber,
          shippingLabelUrl: decryptedOrder.shippingLabelUrl,
          pickupPoint: decryptedOrder.pickupPoint,
        },
        shippingAddress: decryptedOrder.shippingAddress || null,
        stripePaymentId: decryptedOrder.stripePaymentIntentId || decryptedOrder.stripeChargeId || null,
        gatewayFee: decryptedOrder.stripeFee || null,
      });

      await orderRef.set(
        {
          adminNotificationSent: true,
          adminNotificationSentAt: Timestamp.now(),
        },
        { merge: true }
      );
      decryptedOrder.adminNotificationSent = true;
    } catch (adminEmailErr) {
      console.error(`[Stripe Fulfillment] Error enviando alerta admin para ${resolvedOrderId}:`, adminEmailErr.message);
    }
  }

  try {
    revalidateTag(CACHE_TAGS.PRODUCTS);
    revalidateTag(CACHE_TAGS.ORDERS);
    revalidateTag(CACHE_TAGS.STATS);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.PRODUCTS, CACHE_TAGS.ORDERS, CACHE_TAGS.STATS], ['/']);
  invalidateStripeMetricsCache();

  return {
    success: true,
    orderId: resolvedOrderId,
    shipmentError,
    order: decryptedOrder,
  };
}
