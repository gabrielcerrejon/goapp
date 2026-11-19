import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { syncProductToStripe, archiveStripeProduct } from '@/lib/stripe/productSync';
import { handleApiError } from '@/lib/security/validation';

export async function PUT(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId, variantId } = await params;
    const data = await request.json();

    const productRef = adminDB.collection('products').doc(productId);
    const variantRef = productRef.collection('variants').doc(variantId);

    const [productSnap, existingVariantSnap] = await Promise.all([
      productRef.get(),
      variantRef.get(),
    ]);

    const parentData = productSnap.exists ? productSnap.data() : {};
    const existingVariant = existingVariantSnap.exists ? existingVariantSnap.data() : {};

    const updatedData = {
      ...data,
      updatedAt: Timestamp.now(),
    };

    await variantRef.set(updatedData, { merge: true });

    let stripeSync = null;
    try {
      const mergedVariant = { ...existingVariant, ...updatedData };
      const mergedForStripe = {
        ...parentData,
        ...mergedVariant,
        name: `${parentData.name || 'Producto'} - ${mergedVariant.title || mergedVariant.sku || variantId}`,
      };
      stripeSync = await syncProductToStripe(variantId, mergedForStripe, variantRef);
    } catch (stripeErr) {
      console.warn('[Admin Variant PUT] Aviso sincronizando con Stripe:', stripeErr.message);
    }

    return NextResponse.json({
      success: true,
      variant: {
        id: variantId,
        ...existingVariant,
        ...updatedData,
        ...(stripeSync || {}),
      },
    });
  } catch (error) {
    return handleApiError(error, 'PUT /api/admin/products/[productId]/variants/[variantId]');
  }
}

export async function DELETE(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId, variantId } = await params;

    const variantRef = adminDB
      .collection('products')
      .doc(productId)
      .collection('variants')
      .doc(variantId);

    const existingSnap = await variantRef.get();
    if (existingSnap.exists) {
      const existingData = existingSnap.data();
      if (existingData?.stripeProductId) {
        await archiveStripeProduct(existingData.stripeProductId).catch(() => {});
      }
    }

    await variantRef.delete();

    const remainingSnap = await adminDB
      .collection('products')
      .doc(productId)
      .collection('variants')
      .limit(1)
      .get();

    if (remainingSnap.empty) {
      await adminDB
        .collection('products')
        .doc(productId)
        .update({
          hasVariants: false,
          updatedAt: Timestamp.now(),
        })
        .catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/admin/products/[productId]/variants/[variantId]');
  }
}
