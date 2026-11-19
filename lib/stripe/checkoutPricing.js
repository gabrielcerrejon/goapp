/**
 * @file lib/stripe/checkoutPricing.js
 * Motor de Cálculo Zero-Trust para Checkout y PaymentIntents.
 *
 * REGLAS DE ARQUITECTURA:
 * - Lee precios, stock, umbrales de envío y promociones EXCLUSIVAMENTE desde Firestore.
 * - Ignora al 100% cualquier precio, subtotal, descuento o `shippingCost` enviado por el cliente.
 * - Sincroniza cada producto en caliente (Self-Healing JIT) con la cuenta activa de Stripe mediante `ensureProductInStripe`.
 */

import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { ensureProductInStripe, normalizePriceToCents } from '@/lib/stripe/productSync';
import { calculatePaymentProcessingFee, PAYMENT_PROCESSING_FEE_PERCENTAGE } from '@/lib/utils/orderPricing';
import { FREE_SHIPPING_THRESHOLD } from '@/services/shipping';

const MAX_CART_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 días máx

/**
 * Calcula y valida de forma Zero-Trust todos los artículos del carrito, stock, envío, promociones y totales en céntimos.
 */
export async function computeZeroTrustCheckout({
  uid,
  selectedItemIds = null,
  shippingMethod = 'home_delivery',
  discountCode = '',
  customerEmail = null,
  customOrderId = null,
}) {
  let subtotalCents = 0;
  const itemsSnapshot = [];

  if (customOrderId) {
    const customSnap = await adminDB.collection('custom_orders').doc(String(customOrderId)).get();
    if (!customSnap.exists) {
      const err = new Error('El encargo solicitado no existe o ha sido retirado.');
      err.statusCode = 404;
      throw err;
    }
    const customData = customSnap.data();

    if (customData.status === 'pagada') {
      const err = new Error('Este encargo ya ha sido abonado y transferido a tus pedidos.');
      err.statusCode = 400;
      throw err;
    }
    if (customData.status === 'cancelada') {
      const err = new Error('Este encargo ha sido cancelado y no admite pagos.');
      err.statusCode = 400;
      throw err;
    }

    const quoteAmountNum = Number(customData.quoteAmount);
    if (isNaN(quoteAmountNum) || quoteAmountNum <= 0) {
      const err = new Error('El encargo aún no tiene un presupuesto asignado por el taller.');
      err.statusCode = 400;
      throw err;
    }

    const priceCents = Math.round(quoteAmountNum * 100);
    subtotalCents = priceCents;

    itemsSnapshot.push({
      id: `item_${customOrderId}`,
      variantId: `custom_${customOrderId}`,
      productId: customData.productId || 'custom_tailored',
      name: customData.productTitle || customData.description || 'Prenda por encargo',
      image: customData.productImage || null,
      price: priceCents,
      unitPriceCents: priceCents,
      subtotalCents: priceCents,
      quantity: 1,
      reservedOptionValue: customData.size || null,
      options: customData.size ? [{ name: 'Talla', value: customData.size }] : [],
      isCustomOrder: true,
      customOrderId: String(customOrderId),
      customOrderType: customData.type || 'custom_tailored',
      weight: 0.35,
    });
  } else {
    let cartSnapshot = await adminDB.collection(`users/${uid}/cartItems`).get();
    if (cartSnapshot.empty) {
      cartSnapshot = await adminDB.collection('users').doc(uid).collection('cart').get();
    }
    if (cartSnapshot.empty) {
      const err = new Error('Tu cesta de la compra está vacía');
      err.statusCode = 400;
      throw err;
    }

    const selectedSet =
      Array.isArray(selectedItemIds) && selectedItemIds.length > 0 ? new Set(selectedItemIds.map(String)) : null;

    const cartDocs = cartSnapshot.docs.filter((doc) => {
      const cartItem = doc.data();
      if (selectedSet) {
        // 1. Coincidencia exacta por ID de documento o variantId
        const matchesDirectId =
          selectedSet.has(doc.id) ||
          (cartItem.variantId && selectedSet.has(String(cartItem.variantId))) ||
          (cartItem.id && selectedSet.has(String(cartItem.id)));

        if (matchesDirectId) return true;

        // 2. Coincidencia por productId solo si el conjunto no contiene IDs específicos de variantes
        const hasSpecificVariantInSet = Array.from(selectedSet).some(
          (idStr) => idStr.includes('_') || idStr.includes('-')
        );
        if (!hasSpecificVariantInSet && cartItem.productId && selectedSet.has(String(cartItem.productId))) {
          return cartItem.selectedForCheckout !== false;
        }

        return false;
      }
      return cartItem.selectedForCheckout !== false;
    });

    if (cartDocs.length === 0) {
      const err = new Error('No has seleccionado ningún artículo para pagar en tu cesta');
      err.statusCode = 400;
      throw err;
    }

    for (const doc of cartDocs) {
    const cartItem = doc.data();

    const itemTimestamp = cartItem.expiresAt
      ? cartItem.expiresAt
      : cartItem.updatedAt
      ? new Date(cartItem.updatedAt).getTime() + MAX_CART_AGE_MS
      : null;

    if (itemTimestamp && Date.now() > itemTimestamp) {
      const err = new Error(
        `La reserva de "${cartItem.name || 'este artículo'}" ha caducado (máximo 7 días). Elimínalo de tu cesta para continuar.`
      );
      err.statusCode = 400;
      throw err;
    }

    if (!cartItem.productId) {
      const err = new Error('Uno de los artículos en tu cesta no tiene un productId válido.');
      err.statusCode = 400;
      throw err;
    }

    const productRef = adminDB.collection('products').doc(String(cartItem.productId));
    const productSnap = await productRef.get();

    if (!productSnap.exists) {
      const err = new Error(
        `El producto "${cartItem.name || cartItem.productId}" ya no existe en el catálogo. Elimínalo de tu cesta.`
      );
      err.statusCode = 400;
      throw err;
    }

    const productData = productSnap.data();
    if (productData.active === false) {
      const err = new Error(`El producto "${productData.name || cartItem.name}" ya no está a la venta.`);
      err.statusCode = 400;
      throw err;
    }

    const requestedQty = Math.max(1, parseInt(cartItem.quantity, 10) || 1);
    const optVal = cartItem.reservedOptionValue || cartItem.options?.[0]?.value || null;

    if (Array.isArray(productData.options) && productData.options.length > 0 && optVal) {
      const option = productData.options.find((o) => o.value === optVal);
      if (!option) {
        const err = new Error(`La talla/opción "${optVal}" para "${productData.name}" ya no está disponible.`);
        err.statusCode = 400;
        throw err;
      }
      const totalStock = (Number(option.stock) || 0) + (Number(option.reservedStock) || 0);
      if (totalStock < requestedQty) {
        const err = new Error(
          `No hay suficiente stock para "${productData.name}" (Talla: ${optVal}). Disponible: ${totalStock}.`
        );
        err.statusCode = 400;
        throw err;
      }
    } else {
      const totalStock = (Number(productData.stock) || 0) + (Number(productData.reservedStock) || 0);
      if (totalStock < requestedQty) {
        const err = new Error(`No hay suficiente stock para "${productData.name}". Disponible: ${totalStock}.`);
        err.statusCode = 400;
        throw err;
      }
    }

    // Auto-Sync Just-In-Time (Self-Healing) entre Firestore y la cuenta activa de Stripe
    const {
      product: verifiedProduct,
      stripeProductId,
      stripePriceId,
    } = await ensureProductInStripe(cartItem.productId, productData);

    // REGLA DE ORO: El precio que se cobra es estrictamente el que dicta Stripe
    const stripe = getStripe();
    let priceCents = 0;

    if (stripePriceId) {
      try {
        const stripePriceObj = await stripe.prices.retrieve(stripePriceId);
        if (stripePriceObj && stripePriceObj.active && typeof stripePriceObj.unit_amount === 'number') {
          priceCents = stripePriceObj.unit_amount;
        }
      } catch (priceErr) {
        console.warn(`[Checkout Pricing] Error recuperando precio ${stripePriceId} en Stripe:`, priceErr.message);
      }
    }

    if (priceCents <= 0) {
      priceCents = normalizePriceToCents(productData.price);
    }

    if (priceCents <= 0) {
      const err = new Error(`El producto "${productData.name}" tiene un precio inválido en el catálogo.`);
      err.statusCode = 400;
      throw err;
    }

    subtotalCents += priceCents * requestedQty;

    itemsSnapshot.push({
      id: doc.id,
      variantId: cartItem.variantId || doc.id,
      productId: cartItem.productId,
      name: productData.name || cartItem.name || 'Producto',
      image: (Array.isArray(productData.images) && productData.images[0]) || cartItem.image || null,
      price: priceCents,
      quantity: requestedQty,
      reservedOptionValue: optVal,
      options: cartItem.options || (optVal ? [{ name: 'Talla', value: optVal }] : []),
      stripeProductId: stripeProductId || null,
      stripePriceId: stripePriceId || null,
      isRecurring: Boolean(verifiedProduct?.isRecurring),
      recurringInterval: verifiedProduct?.recurringInterval || null,
      weight: Number(productData.weight) || 0.3,
    });
  }
  }

  // Cálculo Zero-Trust de coste de envío desde Firestore (ignorando body.shippingCost del cliente)
  let freeShippingThresholdCents = FREE_SHIPPING_THRESHOLD;
  let isFreeShippingEnabled = true;
  let configuredHomeShippingMethod = 'correos:standard';
  let configuredPickupShippingMethod = 'inpost_es:service_point,national_c2c';
  try {
    let storeThresholdCents = null;
    try {
      const storeCfgSnap = await adminDB.collection('settings').doc('store_config').get();
      if (storeCfgSnap.exists) {
        const sData = storeCfgSnap.data();
        if (typeof sData?.freeShippingThreshold === 'number' && !isNaN(sData.freeShippingThreshold)) {
          storeThresholdCents = Math.max(0, Math.round(sData.freeShippingThreshold * 100));
        }
        if (sData?.defaultHomeShippingMethod) {
          configuredHomeShippingMethod = String(sData.defaultHomeShippingMethod).trim();
        }
        if (sData?.defaultPickupShippingMethod) {
          configuredPickupShippingMethod = String(sData.defaultPickupShippingMethod).trim();
        }
      }
    } catch {}

    const shipFreeSnap = await adminDB.collection('promotions').doc('shipping_free').get();
    if (shipFreeSnap.exists) {
      const sf = shipFreeSnap.data();
      isFreeShippingEnabled = sf.enabled !== false;
      if (storeThresholdCents !== null) {
        freeShippingThresholdCents = storeThresholdCents;
      } else if (typeof sf.minAmountCents === 'number') {
        freeShippingThresholdCents = Math.max(0, Math.round(sf.minAmountCents));
      } else if (typeof sf.minAmount === 'number') {
        freeShippingThresholdCents = Math.max(0, Math.round(sf.minAmount * 100));
      }
    } else if (storeThresholdCents !== null) {
      freeShippingThresholdCents = storeThresholdCents;
    } else {
      const shipPromoSnap = await adminDB.collection('promotions').doc('shipping_promo').get();
      if (shipPromoSnap.exists) {
        const sp = shipPromoSnap.data();
        isFreeShippingEnabled = sp.enabled !== false;
        if (typeof sp.threshold === 'number') {
          freeShippingThresholdCents = sp.threshold < 500 ? Math.round(sp.threshold * 100) : Math.round(sp.threshold);
        }
      }
    }
  } catch {
    // Usa FREE_SHIPPING_THRESHOLD por defecto
  }

  const normalizedMethod = String(shippingMethod || 'home_delivery').toLowerCase();
  const isPickupMethod =
    normalizedMethod.includes('inpost') ||
    normalizedMethod.includes('pudo') ||
    normalizedMethod.includes('service_point') ||
    normalizedMethod.includes('locker');

  const isUnstampedMethod =
    normalizedMethod === 'sendcloud:letter' ||
    normalizedMethod.includes('unstamped') ||
    normalizedMethod.includes('letter');

  const serverShippingRateCents = isUnstampedMethod ? 0 : (isPickupMethod ? 389 : 399);
  let qualifiesForFreeShipping = isUnstampedMethod || (isFreeShippingEnabled && subtotalCents >= freeShippingThresholdCents);

  // Cálculo Zero-Trust de promociones / cupones desde Firestore
  let discountCents = 0;
  let verifiedDiscountCode = null;
  let discountPercentage = 0;
  let stripeCouponId = null;
  let stripePromotionCodeId = null;

  const submittedCode = String(discountCode || '').trim().toUpperCase();
  if (submittedCode) {
    // 1. Verificar promoción de primer pedido (exclusivamente si existe y está activo en Firestore)
    const firstOrderSnap = await adminDB.collection('promotions').doc('first_order_discount').get();
    const foData = firstOrderSnap.exists ? firstOrderSnap.data() : { enabled: false, code: '' };

    let matchedPromo = null;
    let isFirstOrderPromo = false;

    if (
      foData.enabled === true &&
      foData.active !== false &&
      foData.code &&
      String(foData.code).trim().toUpperCase() === submittedCode
    ) {
      matchedPromo = foData;
      isFirstOrderPromo = true;
    }

    // 2. Si no es el cupón de primer pedido, buscar en la colección general de promociones
    if (!matchedPromo) {
      const promosSnap = await adminDB.collection('promotions').get();
      for (const pDoc of promosSnap.docs) {
        if (pDoc.id === 'first_order_discount' || pDoc.id === 'shipping_promo' || pDoc.id === 'shipping_free') continue;
        const pData = pDoc.data();
        const codeMatch = String(pData.code || pDoc.id || '').trim().toUpperCase() === submittedCode;
        const isActive = pData.active !== false && pData.enabled !== false;

        const rawExpiry = pData.expiryDate || pData.endDate || pData.expiresAt;
        let notExpired = true;
        if (rawExpiry) {
          const exp = new Date(rawExpiry);
          if (!isNaN(exp.getTime())) {
            if (exp.getUTCHours() === 0 && exp.getUTCMinutes() === 0) {
              exp.setUTCHours(23, 59, 59, 999);
            }
            notExpired = exp.getTime() >= Date.now();
          }
        }

        if (codeMatch && isActive && notExpired) {
          matchedPromo = pData;
          break;
        }
      }
    }

    if (matchedPromo) {
      let eligible = true;

      // Regla A: Exclusivo para el primer pedido
      if (isFirstOrderPromo || matchedPromo.firstOrderOnly || matchedPromo.isFirstOrderOnly) {
        const userOrdersSnap = await adminDB.collection('orders').where('uid', '==', uid).get();
        const paidOrders = userOrdersSnap.docs.filter((d) => {
          const st = String(d.data()?.status || '').toLowerCase();
          return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'stock_reserved' && st !== 'payment_failed' && st !== 'superseded';
        });
        eligible = paidOrders.length === 0;
      }

      // Regla A.1: Fecha de inicio programada (startDate)
      if (eligible && matchedPromo.startDate) {
        const start = new Date(matchedPromo.startDate);
        if (!isNaN(start.getTime()) && start.getTime() > Date.now()) {
          eligible = false;
        }
      }

      // Regla A.2: Restricción por email de cliente específico (customerEmail)
      if (eligible && matchedPromo.customerEmail) {
        const emailToTest = String(customerEmail || '').trim().toLowerCase();
        if (emailToTest !== String(matchedPromo.customerEmail).trim().toLowerCase()) {
          eligible = false;
        }
      }

      // Regla A.3: 1 solo uso por cliente (oncePerUser)
      if (eligible && matchedPromo.oncePerUser === true) {
        let alreadyUsed = false;
        if (uid) {
          try {
            const userOrders = await adminDB.collection('orders')
              .where('uid', '==', uid)
              .where('discountCode', '==', submittedCode)
              .get();
            alreadyUsed = userOrders.docs.some((d) => {
              const st = String(d.data()?.status || '').toLowerCase();
              return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'payment_failed' && st !== 'superseded';
            });
          } catch {}
        }
        if (!alreadyUsed && customerEmail) {
          try {
            const emailOrders = await adminDB.collection('orders')
              .where('customerEmail', '==', String(customerEmail).trim().toLowerCase())
              .where('discountCode', '==', submittedCode)
              .get();
            alreadyUsed = emailOrders.docs.some((d) => {
              const st = String(d.data()?.status || '').toLowerCase();
              return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'payment_failed' && st !== 'superseded';
            });
          } catch {}
        }
        if (alreadyUsed) {
          eligible = false;
        }
      }

      // Regla B: Importe mínimo de compra (minSpend / minSpendCents)
      if (eligible) {
        const minSpendCents =
          typeof matchedPromo.minSpendCents === 'number' && matchedPromo.minSpendCents > 0
            ? Math.round(matchedPromo.minSpendCents)
            : Math.round(Number(matchedPromo.minSpend || 0) * 100);
        if (minSpendCents > 0 && subtotalCents < minSpendCents) {
          eligible = false;
        }
      }

      // Regla C: Límite máximo de usos (usageLimit)
      if (eligible && Number(matchedPromo.usageLimit || 0) > 0) {
        const limit = Number(matchedPromo.usageLimit);
        let usedCount = Number(matchedPromo.usageCount || 0);
        try {
          const usedOrdersSnap = await adminDB.collection('orders').where('discountCode', '==', submittedCode).get();
          const confirmedUses = usedOrdersSnap.docs.filter((d) => {
            const st = String(d.data()?.status || '').toLowerCase();
            return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'payment_failed' && st !== 'superseded';
          }).length;
          usedCount = Math.max(usedCount, confirmedUses);
        } catch {
          // Usa matchedPromo.usageCount
        }
        if (usedCount >= limit) {
          eligible = false;
        }
      }

      if (eligible) {
        const promoType =
          matchedPromo.type ||
          (matchedPromo.freeShipping
            ? 'free_shipping'
            : matchedPromo.percentage || matchedPromo.discount
            ? 'percentage'
            : 'fixed_amount');

        if (promoType === 'free_shipping' || matchedPromo.freeShipping === true) {
          qualifiesForFreeShipping = true;
          verifiedDiscountCode = submittedCode;
        } else if (promoType === 'fixed_amount') {
          const fixedCents = Number(
            matchedPromo.valueCents ?? Math.round(Number(matchedPromo.value || 0) * 100)
          );
          if (fixedCents > 0) {
            discountCents = Math.min(subtotalCents, fixedCents);
            verifiedDiscountCode = submittedCode;
          }
        } else {
          const pct = Number(
            matchedPromo.percentage || matchedPromo.discountPercent || matchedPromo.value || matchedPromo.discount || 0
          );
          if (pct > 0 && pct <= 100) {
            discountPercentage = pct;
            discountCents = Math.round((subtotalCents * pct) / 100);
            verifiedDiscountCode = submittedCode;
          }
        }

        if (verifiedDiscountCode) {
          stripeCouponId = matchedPromo.stripeCouponId || null;
          stripePromotionCodeId = matchedPromo.stripePromotionCodeId || null;
        }
      }
    }
  }

  const recalculatedSubtotal = itemsSnapshot.reduce(
    (acc, i) => acc + Number(i.price || 0) * (Math.max(1, parseInt(i.quantity, 10) || 1)),
    0
  );
  if (recalculatedSubtotal !== subtotalCents && recalculatedSubtotal > 0) {
    subtotalCents = recalculatedSubtotal;
  }

  const shippingCostCents = (isUnstampedMethod || qualifiesForFreeShipping) ? 0 : serverShippingRateCents;
  const resolvedShippingMethod = isUnstampedMethod
    ? 'sendcloud:letter'
    : isPickupMethod
    ? configuredPickupShippingMethod
    : configuredHomeShippingMethod;
  const netSubtotalCents = Math.max(0, subtotalCents - discountCents);
  const paymentFeeCents = calculatePaymentProcessingFee(netSubtotalCents);
  const totalCents = Math.max(50, netSubtotalCents + shippingCostCents + paymentFeeCents);

  return {
    itemsSnapshot,
    subtotalCents,
    shippingCostCents,
    resolvedShippingMethod,
    discountCents,
    verifiedDiscountCode,
    discountPercentage,
    stripeCouponId,
    stripePromotionCodeId,
    paymentFeeCents,
    paymentFeePercentage: PAYMENT_PROCESSING_FEE_PERCENTAGE,
    totalCents,
  };
}
