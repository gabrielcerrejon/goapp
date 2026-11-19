import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import {
  syncPromotionToStripe,
  archiveStripePromotion,
  isStripeConfigured,
  listStripePromotions,
} from '@/lib/stripe/promotionSync';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

function revalidatePromotions() {
  try {
    revalidateTag(CACHE_TAGS.PROMOTIONS);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.PROMOTIONS]);
}

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);

    // REGLA FUNDAMENTAL: La app web actúa estrictamente como un portal de lo que existe en Stripe
    if (isStripeConfigured()) {
      const stripePromos = await listStripePromotions();
      if (stripePromos !== null) {
        return NextResponse.json({ promotions: stripePromos });
      }
    }

    // Fallback si Stripe no está configurado (entorno local sin claves)
    let snapshot;
    try {
      snapshot = await adminDB.collection('promotions').orderBy('order', 'asc').limit(50).get();
    } catch {
      snapshot = await adminDB.collection('promotions').limit(50).get();
    }

    const promotions = snapshot.docs
      .filter(d => !['first_order_discount', 'shipping_free', 'shipping_promo'].includes(d.id))
      .map(doc => ({ id: doc.id, ...doc.data() }));

    return NextResponse.json({ promotions });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in GET /api/admin/promotions:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const data = await request.json();
    const docRef = data.id ? adminDB.collection('promotions').doc(data.id) : adminDB.collection('promotions').doc();
    const promoId = docRef.id;

    // Sincronización oficial con Stripe API si hay clave activa
    let stripeSyncData = { stripeCouponId: null, stripePromotionCodeId: null, syncedWithStripe: false };
    if (data.code && isStripeConfigured()) {
      try {
        stripeSyncData = await syncPromotionToStripe({ ...data, id: promoId });
      } catch (stripeErr) {
        console.error('[POST /api/admin/promotions] Error en Stripe API:', stripeErr.message);
        return NextResponse.json({ error: `Error en Stripe: ${stripeErr.message}` }, { status: 400 });
      }
    }

    const promoData = {
      ...data,
      ...stripeSyncData,
      active: data.active !== false,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
    await docRef.set(promoData, { merge: true });
    revalidatePromotions();
    return NextResponse.json({ success: true, promotion: { id: promoId, ...promoData } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in POST /api/admin/promotions:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const { id, ...updates } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    const docRef = adminDB.collection('promotions').doc(id);
    const existingSnap = await docRef.get();
    const existingData = existingSnap.exists ? existingSnap.data() : {};
    const merged = { ...existingData, ...updates, id };

    // Sincronización oficial con Stripe API si hay clave activa
    let stripeSyncData = {};
    if ((merged.code || existingData.code) && isStripeConfigured()) {
      try {
        stripeSyncData = await syncPromotionToStripe(merged);
      } catch (stripeErr) {
        console.error('[PUT /api/admin/promotions] Error en Stripe API:', stripeErr.message);
        return NextResponse.json({ error: `Error en Stripe: ${stripeErr.message}` }, { status: 400 });
      }
    }

    const updatedData = { ...updates, ...stripeSyncData, updatedAt: Timestamp.now() };
    await docRef.set(updatedData, { merge: true });
    revalidatePromotions();

    const freshSnap = await docRef.get();
    return NextResponse.json({ success: true, promotion: { id, ...freshSnap.data() } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in PUT /api/admin/promotions:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);
    const { id } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    const docRef = adminDB.collection('promotions').doc(id);
    const snap = await docRef.get();
    if (snap.exists) {
      const data = snap.data();
      if (isStripeConfigured() && (data.stripeCouponId || data.stripePromotionCodeId)) {
        await archiveStripePromotion({
          stripeCouponId: data.stripeCouponId,
          stripePromotionCodeId: data.stripePromotionCodeId,
        }).catch((err) => console.warn('[DELETE /api/admin/promotions] Stripe archive error:', err.message));
      }
    }

    await docRef.delete();
    revalidatePromotions();
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in DELETE /api/admin/promotions:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
