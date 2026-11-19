import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);
    if (!adminDB) {
      return NextResponse.json({
        enabled: false,
        minAmount: 0,
        minAmountCents: 0,
        title: '',
        description: '',
      });
    }

    const snap = await adminDB.collection('promotions').doc('shipping_free').get();
    if (!snap.exists) {
      return NextResponse.json({
        enabled: false,
        minAmount: 0,
        minAmountCents: 0,
        title: '',
        description: '',
      });
    }

    return NextResponse.json({ id: 'shipping_free', ...snap.data() });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in GET /api/admin/promotions/shipping:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  return handleSave(request);
}

export async function PUT(request) {
  return handleSave(request);
}

async function handleSave(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();

    const minAmount = Math.max(0, Number(body.minAmount ?? 100));
    const minAmountCents = Math.round(minAmount * 100);

    const dataToSave = {
      id: 'shipping_free',
      enabled: body.enabled !== false,
      minAmount,
      minAmountCents,
      title: body.title || 'Envío Gratuito',
      description: body.description || '',
      updatedAt: Timestamp.now(),
    };

    if (adminDB) {
      await adminDB.collection('promotions').doc('shipping_free').set(dataToSave, { merge: true });
    }
    invalidateCacheTags([CACHE_TAGS.PROMOTIONS, CACHE_TAGS.STORE_CONFIG]);

    return NextResponse.json({ success: true, config: dataToSave });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error saving shipping promotion:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
