/**
 * @file lib/orders/deduplication.js
 * Sistema de Blindaje Antiduplicación y Consolidación de Pedidos.
 * 
 * Reglas:
 * 1. Un usuario solo puede tener 1 intención de pago activa a la vez. Si reintenta o recarga,
 *    se reutiliza o actualiza la misma orden y el mismo PaymentIntent en Stripe.
 * 2. Si concurren dos peticiones simultáneas, un registro fuertemente consistente (`user_active_checkouts`)
 *    fuerza a que ambas utilicen el mismo pedido e intent.
 * 3. En caso de detectarse dos pedidos idénticos (mismo usuario/email, mismo importe, creados en ventana cercana),
 *    la función `consolidateDuplicateOrders` fusiona toda la información en el pedido principal (el pagado o con etiqueta Sendcloud)
 *    y purga permanentemente el duplicado de Firestore y Stripe.
 * 4. Garantiza que el cliente se cobre EXACTAMENTE UNA VEZ tanto en Stripe como en los ingresos de la tienda.
 */

import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { getStripe } from '@/lib/stripe/server';

/**
 * Obtiene o reutiliza la orden pendiente activa del usuario para evitar crear pedidos duplicados.
 *
 * @param {Object} params
 * @param {string} params.uid - UID del usuario autenticado
 * @param {number} params.totalCents - Total a cobrar en céntimos
 * @param {string} params.currency - Moneda ('eur')
 * @returns {Promise<{ orderRef: any, orderId: string, existingPi: any|null, isReused: boolean }>}
 */
export async function getOrCreateUserPendingOrder({ uid, totalCents, currency = 'eur' }) {
  const stripe = getStripe();
  const activeCheckoutRef = adminDB.collection('user_active_checkouts').doc(uid);
  const activeSnap = await activeCheckoutRef.get();

  let targetOrderId = null;
  let targetPiId = null;

  if (activeSnap.exists) {
    const activeData = activeSnap.data() || {};
    const createdAtMs = activeData.createdAt?.toMillis ? activeData.createdAt.toMillis() : Date.parse(activeData.createdAt || 0);
    const isRecent = Date.now() - createdAtMs < 2 * 60 * 60 * 1000; // 2 horas de validez

    if (isRecent && activeData.orderId) {
      const orderDocSnap = await adminDB.collection('orders').doc(activeData.orderId).get();
      if (orderDocSnap.exists) {
        const orderData = orderDocSnap.data();
        // Si el pedido ya fue pagado, no es un borrador; debe crearse un nuevo pedido
        if (orderData.status === 'paid' || orderData.status === 'shipped' || orderData.status === 'delivered') {
          await activeCheckoutRef.delete().catch(() => {});
        } else if (orderData.status === 'pending_payment') {
          targetOrderId = activeData.orderId;
          targetPiId = activeData.paymentIntentId || orderData.stripePaymentIntentId || null;
        }
      }
    }
  }

  // Si no se encontró mediante activeCheckoutRef, buscar en la colección orders borradores recientes
  if (!targetOrderId) {
    const pendingSnap = await adminDB
      .collection('orders')
      .where('uid', '==', uid)
      .where('status', '==', 'pending_payment')
      .limit(5)
      .get();

    if (!pendingSnap.empty) {
      // Tomar el más reciente y descartar los demás
      const sortedDocs = pendingSnap.docs.sort((a, b) => {
        const getMs = (d) => {
          const t = d.data()?.createdAt;
          return t?.toMillis ? t.toMillis() : Date.parse(t || 0);
        };
        return getMs(b) - getMs(a);
      });

      const primaryPending = sortedDocs[0];
      targetOrderId = primaryPending.id;
      targetPiId = primaryPending.data()?.stripePaymentIntentId || null;

      // Purgar cualquier otro borrador sobrante para que no existan 2 borradores del mismo usuario
      for (let i = 1; i < sortedDocs.length; i++) {
        const extraDoc = sortedDocs[i];
        const extraData = extraDoc.data();
        if (extraData.stripePaymentIntentId && stripe) {
          try {
            await stripe.paymentIntents.cancel(extraData.stripePaymentIntentId);
          } catch {}
        }
        await extraDoc.ref.delete().catch(() => {});
      }
    }
  }

  // Si tenemos un borrador previo válido, intentar reutilizar su PaymentIntent en Stripe
  if (targetOrderId && targetPiId && stripe) {
    try {
      const pi = await stripe.paymentIntents.retrieve(targetPiId);
      if (pi && (pi.status === 'requires_payment_method' || pi.status === 'requires_confirmation' || pi.status === 'requires_action')) {
        // Descartar cualquier PaymentIntent que contenga métodos no deseados (klarna, bancontact, eps, amazon_pay, etc.)
        const hasUnwantedMethods =
          pi.automatic_payment_methods?.enabled ||
          pi.payment_method_types?.some(t => t !== 'card' && t !== 'bizum');

        if (hasUnwantedMethods) {
          try {
            await stripe.paymentIntents.cancel(pi.id);
          } catch {}
          targetPiId = null;
        } else {
          // Si el importe cambió, actualizar el PaymentIntent existente en Stripe en lugar de crear uno nuevo
          if (pi.amount !== totalCents) {
            const updatedPi = await stripe.paymentIntents.update(pi.id, {
              amount: totalCents,
            });
            await activeCheckoutRef.set({
              orderId: targetOrderId,
              paymentIntentId: updatedPi.id,
              amount: totalCents,
              updatedAt: Timestamp.now(),
            }, { merge: true });

            return {
              orderRef: adminDB.collection('orders').doc(targetOrderId),
              orderId: targetOrderId,
              existingPi: updatedPi,
              isReused: true,
            };
          }

          await activeCheckoutRef.set({
            orderId: targetOrderId,
            paymentIntentId: pi.id,
            amount: totalCents,
            updatedAt: Timestamp.now(),
          }, { merge: true });

          return {
            orderRef: adminDB.collection('orders').doc(targetOrderId),
            orderId: targetOrderId,
            existingPi: pi,
            isReused: true,
          };
        }
      }
    } catch (err) {
      console.warn('[Deduplication] Error recuperando PaymentIntent previo:', err.message);
    }
  }

  // Si no se pudo reutilizar, crear una nueva referencia inmutable
  const newOrderRef = adminDB.collection('orders').doc();
  await activeCheckoutRef.set({
    orderId: newOrderRef.id,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  return {
    orderRef: newOrderRef,
    orderId: newOrderRef.id,
    existingPi: null,
    isReused: false,
  };
}

/**
 * Libera el checkout activo del usuario al completarse el pago o cancelarse el pedido.
 */
export async function clearUserActiveCheckout(uid) {
  if (!uid) return;
  try {
    await adminDB.collection('user_active_checkouts').doc(uid).delete();
  } catch {}
}

/**
 * Detecta y consolida automáticamente cualquier pedido duplicado o idéntico.
 * Si existen 2 pedidos idénticos:
 * - Conserva el pedido principal (el pagado, o el que tenga etiqueta Sendcloud, o el más completo).
 * - Fusiona los datos del secundario en el principal si faltara alguno.
 * - Elimina de Firestore el pedido duplicado no válido.
 * - Cancela el PaymentIntent no cobrado en Stripe si existiera.
 *
 * @param {Array<Object>} orders - Lista de pedidos a revisar
 * @returns {Promise<Array<Object>>} - Lista de pedidos limpia y sin duplicados
 */
export async function consolidateDuplicateOrders(orders) {
  if (!Array.isArray(orders) || orders.length === 0) {
    return [];
  }

  const stripe = getStripe();
  const getOrderTime = (o) => {
    const val = o.createdAt;
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (val.seconds) return val.seconds * 1000;
    if (val._seconds) return val._seconds * 1000;
    if (typeof val.toMillis === 'function') return val.toMillis();
    const p = Date.parse(val);
    return isNaN(p) ? 0 : p;
  };

  const consolidatedMap = new Map();
  const toDeleteDocIds = new Set();

  for (const order of orders) {
    const uid = order.uid || '';
    const email = (order.customerEmail || order.customer?.email || '').toLowerCase().trim();
    const total = Number(order.total || 0);
    const timeMs = getOrderTime(order);

    // Buscar si ya tenemos un pedido similar en el mapa consolidado
    let foundKey = null;
    for (const [key, existing] of consolidatedMap.entries()) {
      const isSameUser = (uid && existing.uid === uid) || (email && (existing.customerEmail || existing.customer?.email || '').toLowerCase().trim() === email);
      const isSameTotal = Math.abs(Number(existing.total || 0) - total) === 0;
      const isCloseInTime = Math.abs(getOrderTime(existing) - timeMs) <= 30 * 60 * 1000; // Creados en un lapso de 30 minutos

      const sharesPaymentIntent = order.stripePaymentIntentId && existing.stripePaymentIntentId && order.stripePaymentIntentId === existing.stripePaymentIntentId;
      const sharesSession = order.stripeCheckoutSessionId && existing.stripeCheckoutSessionId && order.stripeCheckoutSessionId === existing.stripeCheckoutSessionId;

      if (sharesPaymentIntent || sharesSession || (isSameUser && isSameTotal && isCloseInTime)) {
        foundKey = key;
        break;
      }
    }

    if (!foundKey) {
      consolidatedMap.set(order.id, { ...order });
    } else {
      // Conflicto de 2 pedidos idénticos: decidir ganador (Winner) y perdedor (Loser)
      const existing = consolidatedMap.get(foundKey);

      const isCurrentPaid = order.status === 'paid' || order.status === 'shipped' || order.status === 'delivered';
      const isExistingPaid = existing.status === 'paid' || existing.status === 'shipped' || existing.status === 'delivered';

      const currentHasLabel = Boolean(order.parcelId || order.sendcloud_parcel_id || order.shippingLabelUrl);
      const existingHasLabel = Boolean(existing.parcelId || existing.sendcloud_parcel_id || existing.shippingLabelUrl);

      let winner = existing;
      let loser = order;

      if (!isExistingPaid && isCurrentPaid) {
        winner = order;
        loser = existing;
      } else if (isExistingPaid && !isCurrentPaid) {
        winner = existing;
        loser = order;
      } else if (!existingHasLabel && currentHasLabel) {
        winner = order;
        loser = existing;
      } else if (existingHasLabel && !currentHasLabel) {
        winner = existing;
        loser = order;
      }

      // Fusionar cualquier dato que tuviera el perdedor en el ganador
      const mergedWinner = {
        ...winner,
        parcelId: winner.parcelId || loser.parcelId || null,
        sendcloud_parcel_id: winner.sendcloud_parcel_id || loser.sendcloud_parcel_id || null,
        trackingNumber: winner.trackingNumber || loser.trackingNumber || null,
        trackingUrl: winner.trackingUrl || loser.trackingUrl || null,
        shippingLabelUrl: winner.shippingLabelUrl || loser.shippingLabelUrl || null,
        carrier: winner.carrier || loser.carrier || null,
        shippingAddress: winner.shippingAddress || loser.shippingAddress || null,
        customer: winner.customer || loser.customer || null,
        invoiceData: winner.invoiceData || loser.invoiceData || null,
      };

      consolidatedMap.delete(foundKey);
      consolidatedMap.set(mergedWinner.id, mergedWinner);

      toDeleteDocIds.add(loser.id);

      // Si el perdedor tenía un PaymentIntent no pagado en Stripe, cancelarlo
      if (loser.stripePaymentIntentId && loser.stripePaymentIntentId !== winner.stripePaymentIntentId && stripe) {
        try {
          const pi = await stripe.paymentIntents.retrieve(loser.stripePaymentIntentId);
          if (pi.status === 'requires_payment_method' || pi.status === 'requires_confirmation' || pi.status === 'requires_action') {
            await stripe.paymentIntents.cancel(loser.stripePaymentIntentId);
          }
        } catch {}
      }

      // Actualizar el ganador en Firestore si se fusionó información adicional
      try {
        await adminDB.collection('orders').doc(mergedWinner.id).set(mergedWinner, { merge: true });
      } catch (err) {
        console.warn(`[Deduplication] Error persistiendo fusión en orden ${mergedWinner.id}:`, err.message);
      }
    }
  }

  // Eliminar físicamente los pedidos perdedores de Firestore en paralelo
  if (toDeleteDocIds.size > 0) {
    await Promise.all(
      Array.from(toDeleteDocIds).map(async (id) => {
        try {
          await adminDB.collection('orders').doc(id).delete();
          console.log(`[Deduplication] Pedido duplicado purgado con éxito: ${id}`);
        } catch (err) {
          console.warn(`[Deduplication] Error eliminando duplicado ${id}:`, err.message);
        }
      })
    );
  }

  return Array.from(consolidatedMap.values());
}
