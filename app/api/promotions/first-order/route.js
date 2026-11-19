import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

const DISABLED_FIRST_ORDER_CONFIG = {
  enabled: false,
  code: '',
  percentage: 0,
  title: '',
  description: '',
  stripePromotionCodeId: null,
  stripeCouponId: null,
  connectedToStripe: false,
};

async function fetchFirstOrderPromoFromFirestore() {
  if (!adminDB) return { ...DISABLED_FIRST_ORDER_CONFIG };

  // 1. Comprobar documento dedicado first_order_discount
  const snap = await adminDB.collection('promotions').doc('first_order_discount').get();
  if (snap.exists) {
    const data = snap.data() || {};
    const isEnabled = data.enabled === true && data.active !== false && Boolean(data.code);
    const stripePromoId = data.stripePromotionCodeId || null;
    const stripeCpnId = data.stripeCouponId || null;
    const isConnectedToStripe = Boolean(stripePromoId || stripeCpnId);

    // ÚNICAMENTE se considera activa y sugerible si está explícitamente configurada y conectada a Stripe
    if (isEnabled && isConnectedToStripe) {
      return {
        enabled: true,
        code: String(data.code).trim().toUpperCase(),
        percentage: Number(data.percentage ?? data.value ?? 0),
        title: data.title || '',
        description: data.description || '',
        stripePromotionCodeId: stripePromoId,
        stripeCouponId: stripeCpnId,
        connectedToStripe: true,
      };
    }
  }

  // 2. Comprobar si existe alguna promoción en la colección general marcada como firstOrderOnly conectada a Stripe
  const colRef = adminDB.collection('promotions');
  const projectedCol =
    typeof colRef.select === 'function'
      ? colRef.select(
          'firstOrderOnly',
          'isFirstOrderOnly',
          'active',
          'enabled',
          'code',
          'percentage',
          'discountPercent',
          'value',
          'title',
          'description',
          'stripePromotionCodeId',
          'stripeCouponId',
          'expiryDate',
          'endDate',
          'expiresAt'
        )
      : colRef;
  let promosSnap;
  if (typeof projectedCol.limit === 'function') {
    promosSnap = await projectedCol.limit(50).get();
  } else {
    promosSnap = await projectedCol.get();
  }

  for (const doc of promosSnap.docs || []) {
    if (doc.id === 'first_order_discount' || doc.id === 'shipping_free' || doc.id === 'shipping_promo') continue;
    const p = doc.data() || {};
    const isFirstOrder = Boolean(p.firstOrderOnly || p.isFirstOrderOnly);
    const isActive = p.active !== false && p.enabled !== false;
    const stripePromoId = p.stripePromotionCodeId || null;
    const stripeCpnId = p.stripeCouponId || null;
    const isConnected = Boolean(stripePromoId || stripeCpnId);

    // Verificar expiración si existe
    let notExpired = true;
    const rawExp = p.expiryDate || p.endDate || p.expiresAt;
    if (rawExp) {
      const exp = new Date(rawExp);
      if (!isNaN(exp.getTime())) {
        if (exp.getUTCHours() === 0 && exp.getUTCMinutes() === 0) exp.setUTCHours(23, 59, 59, 999);
        notExpired = exp.getTime() >= Date.now();
      }
    }

    if (isFirstOrder && isActive && p.code && isConnected && notExpired) {
      return {
        enabled: true,
        code: String(p.code).trim().toUpperCase(),
        percentage: Number(p.percentage || p.discountPercent || p.value || 0),
        title: p.title || '',
        description: p.description || '',
        stripePromotionCodeId: stripePromoId,
        stripeCouponId: stripeCpnId,
        connectedToStripe: true,
      };
    }
  }

  return { ...DISABLED_FIRST_ORDER_CONFIG };
}

const getCachedFirstOrderPromo = unstable_cache(
  async () => fetchFirstOrderPromoFromFirestore(),
  ['public-first-order-promo-v3'],
  {
    tags: [CACHE_TAGS.PROMOTIONS],
    revalidate: 86400,
  }
);

export async function GET() {
  try {
    let payload;
    try {
      payload = await getCachedFirstOrderPromo();
    } catch {
      payload = await fetchFirstOrderPromoFromFirestore();
    }

    // Sin datos dependientes de sesión/usuario: configuración global de cupón de primer pedido
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120',
      },
    });
  } catch {
    return NextResponse.json(DISABLED_FIRST_ORDER_CONFIG);
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const data = await request.json();

    const docRef = adminDB.collection('promotions').doc('first_order_discount');
    const updatedData = {
      ...data,
      updatedAt: Timestamp.now(),
    };
    await docRef.set(updatedData, { merge: true });

    try {
      revalidateTag(CACHE_TAGS.PROMOTIONS);
    } catch {}
    invalidateCacheTags([CACHE_TAGS.PROMOTIONS]);

    return NextResponse.json({ success: true, config: { id: 'first_order_discount', ...updatedData } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
