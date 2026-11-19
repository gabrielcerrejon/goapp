import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { syncProductToStripe } from '@/lib/stripe/productSync';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId } = await params;
    const snap = await adminDB
      .collection('products')
      .doc(productId)
      .collection('variants')
      .get();

    const variants = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    return NextResponse.json({ variants });
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/products/[productId]/variants');
  }
}

export async function POST(request, { params }) {
  try {
    await verifyAdmin(request);
    const { productId } = await params;
    const data = await request.json();

    const productRef = adminDB.collection('products').doc(productId);
    const productSnap = await productRef.get();
    const parentData = productSnap.exists ? productSnap.data() : {};

    const variantRef = productRef.collection('variants').doc();

    const variantData = {
      ...data,
      id: variantRef.id,
      productId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await variantRef.set(variantData);

    await productRef
      .update({
        hasVariants: true,
        updatedAt: Timestamp.now(),
      })
      .catch(() => productRef.set({ hasVariants: true }, { merge: true }));

    let stripeSync = null;
    try {
      const mergedForStripe = {
        ...parentData,
        ...variantData,
        name: `${parentData.name || 'Producto'} - ${variantData.title || variantData.sku || variantRef.id}`,
      };
      stripeSync = await syncProductToStripe(variantRef.id, mergedForStripe, variantRef);
    } catch (stripeErr) {
      console.warn('[Admin Product Variants POST] Aviso sincronizando con Stripe:', stripeErr.message);
    }

    return NextResponse.json({
      variant: {
        ...variantData,
        ...(stripeSync || {}),
      },
    });
  } catch (error) {
    return handleApiError(error, 'POST /api/admin/products/[productId]/variants');
  }
}
