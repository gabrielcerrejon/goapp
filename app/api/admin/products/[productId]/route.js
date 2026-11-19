import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import {
  syncProductToStripe,
  archiveStripeProduct,
  ensureProductInStripe,
  getStripeAccountFingerprint,
} from '@/lib/stripe/productSync';
import { syncProductToSendcloud } from '@/lib/shipping/sendcloudProductSync';
import { handleApiError } from '@/lib/security/validation';
import { revalidateTag, revalidatePath } from 'next/cache';
import { invalidateProductsCache, invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

function revalidateProductsAndStats() {
  try {
    revalidatePath('/', 'layout');
    revalidateTag('homepage');
    revalidateTag(CACHE_TAGS.HOMEPAGE);
    revalidateTag(CACHE_TAGS.PRODUCTS);
    revalidateTag(CACHE_TAGS.STATS);
  } catch {}
  invalidateProductsCache();
  invalidateCacheTags([CACHE_TAGS.HOMEPAGE, CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS], ['/']);
}

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId } = params;
    const docSnap = await adminDB.collection('products').doc(String(productId)).get();
    if (!docSnap.exists) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    const rawData = { id: docSnap.id, ...docSnap.data() };
    const currentFp = getStripeAccountFingerprint();
    if (!rawData.stripeProductId || !rawData.stripePriceId || (currentFp && rawData.stripeAccountFingerprint !== currentFp)) {
      try {
        const healed = await ensureProductInStripe(String(productId), rawData);
        return NextResponse.json({ product: healed.product });
      } catch (hErr) {
        console.warn(`[Admin Product GET] Auto-heal notice for ${productId}:`, hErr.message);
      }
    }

    return NextResponse.json({ product: rawData });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Product Detail GET');
  }
}

export async function PUT(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId } = params;
    const body = await request.json().catch(() => ({}));
    const docRef = adminDB.collection('products').doc(String(productId));
    const docSnap = await docRef.get();
    if (!docSnap.exists) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    const existing = docSnap.data();
    const mergedData = {
      ...existing,
      ...body,
      id: String(productId),
    };

    const { stripeProductId, stripePriceId, stripeAccountFingerprint } = await syncProductToStripe(mergedData);
    const resolvedFingerprint = stripeAccountFingerprint || getStripeAccountFingerprint();
    const sendcloudData = await syncProductToSendcloud(mergedData).catch((err) => {
      console.warn(`[Admin Product PUT] Error sincronizando ${productId} con Sendcloud:`, err.message);
      return null;
    });

    const updatedData = {
      ...body,
      stripeProductId: stripeProductId || existing.stripeProductId || null,
      stripePriceId: stripePriceId || existing.stripePriceId || null,
      stripeAccountFingerprint: resolvedFingerprint,
      stripeSyncedAt: Timestamp.now(),
      stripeStatus: 'synced',
      sendcloudProductId: sendcloudData?.sendcloudProductId || existing.sendcloudProductId || `sc_prod_${productId}`,
      sendcloudSku: sendcloudData?.sendcloudSku || existing.sendcloudSku || String(mergedData.sku || productId).toUpperCase(),
      sendcloudEan: sendcloudData?.sendcloudEan || body.sendcloudEan || body.eanCode || existing.sendcloudEan || '',
      eanCode: sendcloudData?.eanCode || body.eanCode || body.sendcloudEan || existing.eanCode || '',
      sendcloudName: sendcloudData?.sendcloudName || body.sendcloudName || (body.name || existing.name || '').slice(0, 50),
      itemLocation: sendcloudData?.itemLocation || body.itemLocation || existing.itemLocation || '',
      weightKg: sendcloudData?.weightKg || body.weightKg || existing.weightKg || 0.35,
      weightGrams: sendcloudData?.weightGrams || existing.weightGrams || 350,
      hsCode: sendcloudData?.hsCode || body.hsCode || existing.hsCode || '620520',
      originCountry: sendcloudData?.originCountry || body.originCountry || existing.originCountry || 'ES',
      valueEur: sendcloudData?.valueEur ?? body.valueEur ?? existing.valueEur ?? 0,
      material: sendcloudData?.material || body.material || existing.material || '',
      sendcloudMaterial: sendcloudData?.material || body.sendcloudMaterial || existing.sendcloudMaterial || '',
      intendedUse: sendcloudData?.intendedUse || body.intendedUse || existing.intendedUse || '',
      midCode: sendcloudData?.midCode || body.midCode || existing.midCode || '',
      manufacturerIdentifier: sendcloudData?.manufacturerIdentifier || body.manufacturerIdentifier || existing.manufacturerIdentifier || { type: '', value: '' },
      manufacturerIdentifierType: sendcloudData?.manufacturerIdentifierType || body.manufacturerIdentifierType || existing.manufacturerIdentifierType || '',
      manufacturerIdentifierValue: sendcloudData?.manufacturerIdentifierValue || body.manufacturerIdentifierValue || existing.manufacturerIdentifierValue || '',
      eudrSubject: Boolean(sendcloudData?.eudrSubject ?? body.eudrSubject ?? existing.eudrSubject),
      cpscSubject: Boolean(sendcloudData?.cpscSubject ?? body.cpscSubject ?? existing.cpscSubject),
      sendcloudSynced: true,
      sendcloudSyncedAt: Timestamp.now(),
      sendcloudStatus: 'synced',
      updatedAt: Timestamp.now(),
    };

    await docRef.set(updatedData, { merge: true });
    revalidateProductsAndStats();
    const freshSnap = await docRef.get();
    const freshData = freshSnap.data() || {};
    return NextResponse.json({
      product: {
        id: String(productId),
        ...freshData,
        stripeSyncedInActiveAccount: Boolean(
          freshData.stripeProductId &&
          freshData.stripePriceId &&
          resolvedFingerprint &&
          freshData.stripeAccountFingerprint === resolvedFingerprint
        ),
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Product Detail PUT');
  }
}

export async function DELETE(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId } = params;
    const docRef = adminDB.collection('products').doc(String(productId));
    const docSnap = await docRef.get();
    if (docSnap.exists) {
      const data = docSnap.data();
      if (data.stripeProductId) {
        await archiveStripeProduct(data.stripeProductId);
      }
      await docRef.delete();
      revalidateProductsAndStats();
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Product Detail DELETE');
  }
}
