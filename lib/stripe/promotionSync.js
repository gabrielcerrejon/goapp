/**
 * @file lib/stripe/promotionSync.js
 * Sincronización Bidireccional de Promociones y Cupones entre Firebase Firestore y Stripe.
 *
 * REGLAS DE ARQUITECTURA:
 * - Toda promoción creada o modificada en el panel de administración se persiste en Firestore
 *   y, si Stripe está configurado en .env, se sincroniza automáticamente con las APIs oficiales
 *   de Stripe (Coupon + PromotionCode).
 * - Si no hay conexión con Stripe o se trabaja en entorno local sin credenciales, el sistema
 *   funciona transparentemente en Firebase sin bloquear ni lanzar errores al usuario.
 * - Soporta edición: si cambian las reglas económicas (porcentaje, código, importe mínimo),
 *   reemplaza de forma segura el cupón en Stripe; si solo cambia el estado activo/inactivo,
 *   lo actualiza directamente en Stripe.
 * - Soporta borrado: al eliminar un cupón en el admin, lo desactiva y elimina tanto en Stripe como en Firestore.
 */

import { getStripe } from '@/lib/stripe/server';
import { adminDB } from '@/lib/firebase/admin';

/**
 * Comprueba si la API de Stripe está configurada y lista en el entorno del servidor.
 * Admite tanto claves secretas estándar (sk_...) como claves restringidas (rk_...).
 * @returns {boolean}
 */
export function isStripeConfigured() {
  const raw = process.env.STRIPE_SECRET_KEY;
  if (!raw || typeof raw !== 'string') return false;
  const key = raw.trim().replace(/^["']|["']$/g, '');
  return key !== '' && (key.startsWith('sk_') || key.startsWith('rk_'));
}

/**
 * Retorna la instancia activa de Stripe o null de forma segura sin lanzar excepción.
 * @returns {import('stripe').default|null}
 */
export function getStripeSafe() {
  if (!isStripeConfigured()) return null;
  try {
    return getStripe();
  } catch (err) {
    console.error('[getStripeSafe CAUGHT]:', err);
    return null;
  }
}

/**
 * Sincroniza un cupón o promoción con Stripe API (Coupon + PromotionCode) y retorna
 * los identificadores generados. Si Stripe no está configurado, retorna éxito con IDs nulos.
 *
 * @param {Object} promoData - Datos de la promoción
 * @returns {Promise<{ stripeCouponId: string|null, stripePromotionCodeId: string|null, syncedWithStripe: boolean }>}
 */
export async function syncPromotionToStripe(promoData) {
  const stripe = getStripeSafe();
  if (!stripe) {
    return {
      stripeCouponId: promoData.stripeCouponId || null,
      stripePromotionCodeId: promoData.stripePromotionCodeId || null,
      syncedWithStripe: false,
    };
  }

  const {
    id,
    code: rawCode,
    type = 'percentage',
    value = 0,
    valueCents,
    percentage,
    minSpend = 0,
    minSpendCents,
    firstOrderOnly = false,
    isFirstOrderOnly = false,
    oncePerUser = false,
    customerEmail = null,
    startDate = null,
    expiryDate = null,
    usageLimit = null,
    title = '',
    description = '',
    active = true,
  } = promoData;

  const cleanCode = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) {
    throw new Error('El código de cupón no puede estar vacío y debe contener caracteres alfanuméricos válidos.');
  }

  const isFirstOrder = id === 'first_order_discount' || Boolean(firstOrderOnly || isFirstOrderOnly);
  const normalizedType = type === 'free_shipping' ? 'free_shipping' : type === 'fixed_amount' ? 'fixed_amount' : 'percentage';

  const cleanMinSpendCents =
    typeof minSpendCents === 'number' && minSpendCents > 0
      ? Math.round(minSpendCents)
      : Math.round(Math.max(0, Number(minSpend) || 0) * 100);

  const cleanCustomerEmail = customerEmail ? String(customerEmail).trim().toLowerCase() : null;

  // Parsear fecha de expiración si existe y asegurar que está en el futuro
  let cleanExpiresAtSeconds = null;
  if (expiryDate) {
    const expTime = new Date(expiryDate).getTime();
    if (!isNaN(expTime)) {
      const sec = Math.floor(expTime / 1000);
      const nowSec = Math.floor(Date.now() / 1000);
      if (sec > nowSec + 60) {
        cleanExpiresAtSeconds = sec;
      }
    }
  }

  const cleanUsageLimit = usageLimit && Number(usageLimit) > 0 ? Math.round(Number(usageLimit)) : null;

  const commonMetadata = {
    firestoreId: String(id || ''),
    code: cleanCode,
    type: normalizedType,
    firstOrderOnly: String(isFirstOrder),
    minSpend: String(cleanMinSpendCents / 100),
    ...(oncePerUser ? { oncePerUser: 'true' } : {}),
    ...(cleanCustomerEmail ? { customerEmail: cleanCustomerEmail } : {}),
    ...(startDate ? { startDate: String(startDate) } : {}),
    ...(description ? { description: String(description).slice(0, 450) } : {}),
  };

  let existingCoupon = null;
  let existingPromoCode = null;

  // 1. Verificar si ya existe en la cuenta activa de Stripe
  if (promoData.stripeCouponId) {
    try {
      const c = await stripe.coupons.retrieve(promoData.stripeCouponId);
      if (c && !c.deleted) existingCoupon = c;
    } catch {
      existingCoupon = null;
    }
  }

  if (promoData.stripePromotionCodeId) {
    try {
      const p = await stripe.promotionCodes.retrieve(promoData.stripePromotionCodeId);
      if (p) existingPromoCode = p;
    } catch {
      existingPromoCode = null;
    }
  }

  // Comprobar si los parámetros económicos coinciden para una simple actualización de estado
  let canReuseExisting = false;
  if (existingCoupon && existingPromoCode) {
    const codeMatches = String(existingPromoCode.code || '').trim().toUpperCase() === cleanCode;
    let valueMatches = false;

    if (normalizedType === 'percentage') {
      const expectedPct = Math.min(100, Math.max(1, Math.round(Number(value || percentage || 0))));
      valueMatches = existingCoupon.percent_off === expectedPct;
    } else if (normalizedType === 'fixed_amount') {
      const expectedAmount = Math.max(1, Math.round(valueCents ?? (Number(value || 0) * 100)));
      valueMatches = existingCoupon.amount_off === expectedAmount && existingCoupon.currency?.toLowerCase() === 'eur';
    } else if (normalizedType === 'free_shipping') {
      valueMatches = existingCoupon.metadata?.type === 'free_shipping';
    }

    const firstOrderMatches = Boolean(existingPromoCode.restrictions?.first_time_transaction) === isFirstOrder;
    const minAmountMatches =
      (existingPromoCode.restrictions?.minimum_amount || 0) === (cleanMinSpendCents > 0 ? cleanMinSpendCents : 0);

    if (codeMatches && valueMatches && firstOrderMatches && minAmountMatches) {
      canReuseExisting = true;
    }
  }

  // Caso A: Los términos coinciden y solo actualizamos metadata o toggle activo/inactivo
  if (canReuseExisting && existingPromoCode) {
    try {
      const updatedPromoCode = await stripe.promotionCodes.update(existingPromoCode.id, {
        active: active !== false,
        metadata: {
          ...commonMetadata,
          updatedAt: new Date().toISOString(),
        },
      });

      return {
        stripeCouponId: existingCoupon.id,
        stripePromotionCodeId: updatedPromoCode.id,
        syncedWithStripe: true,
      };
    } catch (updateErr) {
      console.warn(`[Stripe PromotionSync] Falló actualización simple de promoción ${existingPromoCode.id}:`, updateErr.message);
    }
  }

  // Caso B: Creación nueva o cambio de términos económicos (Stripe no permite mutar el valor de un cupón existente)
  // Limpiamos los anteriores en Stripe si existían
  if (promoData.stripePromotionCodeId) {
    await stripe.promotionCodes.update(promoData.stripePromotionCodeId, { active: false }).catch(() => {});
  }
  if (promoData.stripeCouponId) {
    await stripe.coupons.del(promoData.stripeCouponId).catch(() => {});
  }

  // 2. Crear nuevo Cupón en Stripe
  const couponPayload = {
    name: title ? `${title} (${cleanCode})` : `Cupón ${cleanCode}`,
    duration: 'once',
    metadata: {
      ...commonMetadata,
      createdAt: new Date().toISOString(),
    },
  };

  if (normalizedType === 'percentage') {
    couponPayload.percent_off = Math.min(100, Math.max(1, Math.round(Number(value || percentage || 0))));
  } else if (normalizedType === 'fixed_amount') {
    couponPayload.amount_off = Math.max(50, Math.round(valueCents ?? (Number(value || 0) * 100)));
    couponPayload.currency = 'eur';
  } else if (normalizedType === 'free_shipping') {
    // Para envío gratis, el descuento económico en Stripe cubre la tarifa estándar de Correos Express (3.99 €)
    couponPayload.amount_off = 399;
    couponPayload.currency = 'eur';
    couponPayload.metadata.free_shipping = 'true';
  }

  if (cleanUsageLimit) {
    couponPayload.max_redemptions = cleanUsageLimit;
  }
  if (cleanExpiresAtSeconds) {
    couponPayload.redeem_by = cleanExpiresAtSeconds;
  }

  const createdCoupon = await stripe.coupons.create(couponPayload);

  // 3. Crear PromotionCode en Stripe
  const promoCodePayload = {
    promotion: {
      type: 'coupon',
      coupon: createdCoupon.id,
    },
    code: cleanCode,
    active: active !== false,
    metadata: {
      ...commonMetadata,
    },
  };

  if (cleanUsageLimit) {
    promoCodePayload.max_redemptions = cleanUsageLimit;
  }
  if (cleanExpiresAtSeconds) {
    promoCodePayload.expires_at = cleanExpiresAtSeconds;
  }

  const restrictions = {};
  if (isFirstOrder) {
    restrictions.first_time_transaction = true;
  }
  if (cleanMinSpendCents > 0) {
    restrictions.minimum_amount = cleanMinSpendCents;
    restrictions.minimum_amount_currency = 'eur';
  }

  if (Object.keys(restrictions).length > 0) {
    promoCodePayload.restrictions = restrictions;
  }

  const createdPromoCode = await stripe.promotionCodes.create(promoCodePayload);

  return {
    stripeCouponId: createdCoupon.id,
    stripePromotionCodeId: createdPromoCode.id,
    syncedWithStripe: true,
  };
}

/**
 * Desactiva y archiva una promoción en la cuenta activa de Stripe al eliminarla en Firestore.
 *
 * @param {Object} ids - { stripeCouponId, stripePromotionCodeId }
 */
export async function archiveStripePromotion({ stripeCouponId, stripePromotionCodeId } = {}) {
  const stripe = getStripeSafe();
  if (!stripe) return;

  if (stripePromotionCodeId) {
    try {
      await stripe.promotionCodes.update(stripePromotionCodeId, { active: false });
    } catch (err) {
      console.warn(`[Stripe PromotionSync] No se pudo desactivar el promotion code ${stripePromotionCodeId}:`, err.message);
    }
  }

  if (stripeCouponId) {
    try {
      await stripe.coupons.del(stripeCouponId);
    } catch (err) {
      console.warn(`[Stripe PromotionSync] No se pudo eliminar el cupón ${stripeCouponId}:`, err.message);
    }
  }
}

/**
 * Garantiza Just-In-Time (Self-Healing) que un cupón de Firestore exista en la cuenta activa de Stripe.
 *
 * @param {string} promoId - ID del documento en Firestore (`promotions/{promoId}`)
 * @param {Object|null} [fallbackData] - Datos ya leídos
 * @returns {Promise<{ promo: Object, stripeCouponId: string|null, stripePromotionCodeId: string|null }>}
 */
export async function ensurePromotionInStripe(promoId, fallbackData = null) {
  if (!promoId) throw new Error('ID de promoción no especificado.');

  let promo = fallbackData;
  let docRef = null;
  try {
    if (adminDB) {
      docRef = adminDB.collection('promotions').doc(String(promoId));
    }
  } catch {}

  if (!promo && docRef) {
    try {
      const snap = await docRef.get();
      if (snap.exists) {
        promo = { id: snap.id, ...snap.data() };
      }
    } catch {}
  }

  if (!promo) return { promo: null, stripeCouponId: null, stripePromotionCodeId: null };

  const stripe = getStripeSafe();
  if (!stripe) {
    return {
      promo,
      stripeCouponId: promo.stripeCouponId || null,
      stripePromotionCodeId: promo.stripePromotionCodeId || null,
    };
  }

  let validInStripe = false;
  if (promo.stripePromotionCodeId) {
    try {
      const p = await stripe.promotionCodes.retrieve(promo.stripePromotionCodeId);
      if (p && p.active === (promo.active !== false)) {
        validInStripe = true;
      }
    } catch {
      validInStripe = false;
    }
  }

  if (!validInStripe && promo.code) {
    try {
      const syncResult = await syncPromotionToStripe(promo);
      if (syncResult.syncedWithStripe && docRef) {
        await docRef.set({
          stripeCouponId: syncResult.stripeCouponId,
          stripePromotionCodeId: syncResult.stripePromotionCodeId,
          syncedWithStripe: true,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
        promo = { ...promo, ...syncResult };
      }
    } catch (err) {
      console.warn(`[Stripe PromotionSync] Self-Healing de cupón ${promoId} notice:`, err.message);
    }
  }

  return {
    promo,
    stripeCouponId: promo.stripeCouponId || null,
    stripePromotionCodeId: promo.stripePromotionCodeId || null,
  };
}

/**
 * Consulta en tiempo real la API oficial de Stripe y retorna todas las promociones activas.
 * La aplicación web actúa como un portal vivo y fiel de lo que existe en Stripe.
 *
 * @returns {Promise<Array<Object>|null>} Lista de promociones mapeadas o null si Stripe no está configurado.
 */
export async function listStripePromotions() {
  const stripe = getStripeSafe();
  if (!stripe) return null;

  try {
    const promoCodesRes = await stripe.promotionCodes.list({
      limit: 100,
      active: true,
      expand: ['data.coupon'],
    });

    const list = [];
    for (const pCode of promoCodesRes.data) {
      if (!pCode.active) continue;

      const couponObj = typeof pCode.coupon === 'object' ? pCode.coupon : null;
      const isPercent = Boolean(couponObj?.percent_off);
      const isFreeShipping =
        couponObj?.metadata?.free_shipping === 'true' || couponObj?.metadata?.type === 'free_shipping';
      const promoType = isFreeShipping ? 'free_shipping' : isPercent ? 'percentage' : 'fixed_amount';

      const value = isPercent
        ? couponObj.percent_off
        : isFreeShipping
        ? 0
        : couponObj?.amount_off
        ? couponObj.amount_off / 100
        : 0;

      const minSpendCents = pCode.restrictions?.minimum_amount || 0;
      const firstOrderOnly = Boolean(pCode.restrictions?.first_time_transaction);

      list.push({
        id: pCode.metadata?.firestoreId || pCode.id,
        code: pCode.code,
        title: couponObj?.name || pCode.metadata?.title || `Cupón ${pCode.code}`,
        type: promoType,
        value,
        percentage: isPercent ? value : undefined,
        valueCents: !isPercent && !isFreeShipping ? couponObj?.amount_off || 0 : undefined,
        minSpend: minSpendCents / 100,
        minSpendCents,
        firstOrderOnly,
        isFirstOrderOnly: firstOrderOnly,
        active: pCode.active,
        usageLimit: pCode.max_redemptions || couponObj?.max_redemptions || null,
        usageCount: pCode.times_redeemed || 0,
        expiryDate: pCode.expires_at ? new Date(pCode.expires_at * 1000).toISOString() : null,
        startDate: pCode.metadata?.startDate || null,
        oncePerUser: pCode.metadata?.oncePerUser === 'true',
        customerEmail: pCode.metadata?.customerEmail || null,
        description: pCode.metadata?.description || '',
        stripeCouponId: couponObj?.id || pCode.promotion?.coupon || null,
        stripePromotionCodeId: pCode.id,
        syncedWithStripe: true,
      });
    }

    return list;
  } catch (err) {
    console.error('[Stripe PromotionSync] Error listando promociones de Stripe:', err.message);
    return null;
  }
}
