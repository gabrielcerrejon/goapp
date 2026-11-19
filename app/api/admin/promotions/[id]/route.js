import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import {
  syncPromotionToStripe,
  archiveStripePromotion,
  isStripeConfigured,
} from '@/lib/stripe/promotionSync';
import { invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

export async function GET(request, { params }) {
  try {
    await verifyAdmin(request);
    const { id } = params;
    const docSnap = await adminDB.collection('promotions').doc(id).get();
    if (!docSnap.exists) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 });
    return NextResponse.json({ promotion: { id: docSnap.id, ...docSnap.data() } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  try {
    await verifyAdmin(request);
    const { id } = params;
    const body = await request.json();
    const docRef = adminDB.collection('promotions').doc(id);
    const existingSnap = await docRef.get();
    const existingData = existingSnap.exists ? existingSnap.data() : {};
    const merged = { ...existingData, ...body, id };

    // Sincronización oficial con Stripe API si hay clave activa
    let stripeSyncData = {};
    if ((merged.code || existingData.code) && isStripeConfigured()) {
      try {
        stripeSyncData = await syncPromotionToStripe(merged);
      } catch (stripeErr) {
        console.error(`[PUT /api/admin/promotions/${id}] Error en Stripe API:`, stripeErr.message);
        return NextResponse.json({ error: `Error en Stripe: ${stripeErr.message}` }, { status: 400 });
      }
    }

    const updatedData = { ...body, ...stripeSyncData, updatedAt: Timestamp.now() };
    await docRef.set(updatedData, { merge: true });
    invalidateCacheTags([CACHE_TAGS.PROMOTIONS]);
    const freshSnap = await docRef.get();
    return NextResponse.json({ success: true, promotion: { id, ...freshSnap.data() } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    await verifyAdmin(request);
    const { id } = params;
    const docRef = adminDB.collection('promotions').doc(id);
    const snap = await docRef.get();
    if (snap.exists) {
      const data = snap.data();
      if (isStripeConfigured() && (data.stripeCouponId || data.stripePromotionCodeId)) {
        await archiveStripePromotion({
          stripeCouponId: data.stripeCouponId,
          stripePromotionCodeId: data.stripePromotionCodeId,
        }).catch((err) => console.warn(`[DELETE /api/admin/promotions/${id}] Stripe archive error:`, err.message));
      }
    }

    await docRef.delete();
    invalidateCacheTags([CACHE_TAGS.PROMOTIONS]);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
