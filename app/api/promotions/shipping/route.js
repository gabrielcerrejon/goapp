import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

const DISABLED_SHIPPING_DATA = {
  enabled: false,
  minAmount: 0,
  minAmountCents: 0,
  title: '',
  description: '',
};

async function fetchShippingPromoFromFirestore() {
  if (!adminDB) return { ...DISABLED_SHIPPING_DATA };

  let storeThreshold = null;
  try {
    const settingsCol = adminDB.collection('settings');
    let sData = null;
    if (typeof settingsCol.where === 'function' && typeof settingsCol.select === 'function') {
      const qSnap = await settingsCol
        .where('__name__', '==', 'store_config')
        .select('freeShippingThreshold')
        .limit(1)
        .get();
      if (!qSnap.empty) sData = qSnap.docs[0].data();
    } else {
      const storeSnap = await settingsCol.doc('store_config').get();
      if (storeSnap.exists) sData = storeSnap.data();
    }
    if (
      typeof sData?.freeShippingThreshold === 'number' &&
      !isNaN(sData.freeShippingThreshold) &&
      sData.freeShippingThreshold > 0
    ) {
      storeThreshold = sData.freeShippingThreshold;
    }
  } catch {}

  const snap = await adminDB.collection('promotions').doc('shipping_free').get();
  if (!snap.exists) {
    if (storeThreshold !== null) {
      return {
        enabled: true,
        minAmount: storeThreshold,
        minAmountCents: Math.round(storeThreshold * 100),
        title: 'Envío Gratuito',
        description: 'Envío gratuito para pedidos que alcancen o superen el importe mínimo de compra.',
      };
    }
    return { ...DISABLED_SHIPPING_DATA };
  }

  const data = snap.data() || {};
  const isEnabled = data.enabled === true;
  const minAmount =
    storeThreshold !== null ? storeThreshold : typeof data.minAmount === 'number' ? data.minAmount : 0;

  return {
    enabled: isEnabled && minAmount > 0,
    minAmount,
    minAmountCents: Math.round(minAmount * 100),
    title: data.title || 'Envío Gratuito',
    description: data.description || '',
  };
}

const getCachedShippingPromo = unstable_cache(
  async () => fetchShippingPromoFromFirestore(),
  ['public-shipping-promo-v3'],
  {
    tags: [CACHE_TAGS.PROMOTIONS, CACHE_TAGS.STORE_CONFIG],
    revalidate: 86400,
  }
);

export async function GET() {
  try {
    let payload;
    try {
      payload = await getCachedShippingPromo();
    } catch {
      payload = await fetchShippingPromoFromFirestore();
    }

    // Sin datos dependientes de sesión/usuario: configuración global de umbral de envío gratis
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120',
      },
    });
  } catch {
    return NextResponse.json(DISABLED_SHIPPING_DATA);
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const data = await request.json();

    const docRef = adminDB.collection('promotions').doc('shipping_free');
    const updatedData = {
      ...data,
      updatedAt: Timestamp.now(),
    };
    await docRef.set(updatedData, { merge: true });

    try {
      revalidateTag(CACHE_TAGS.PROMOTIONS);
      revalidateTag(CACHE_TAGS.STORE_CONFIG);
    } catch {}
    invalidateCacheTags([CACHE_TAGS.PROMOTIONS, CACHE_TAGS.STORE_CONFIG]);

    return NextResponse.json({ success: true, config: { id: 'shipping_free', ...updatedData } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
