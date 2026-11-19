import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { getStripe } from '@/lib/stripe/server';
import { ensureProductInStripe, normalizePriceToCents } from '@/lib/stripe/productSync';
import { Timestamp } from 'firebase-admin/firestore';
import storeConfig from '@/config/store.config';
import { handleApiError } from '@/lib/security/validation';

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));
    const { productId, sku, options, price, compareAtPrice, originalPrice, stock, active, ...rest } = body;

    if (!productId) return NextResponse.json({ error: 'Missing product ID' }, { status: 400 });

    const productRef = adminDB.collection('products').doc(String(productId));
    const productSnap = await productRef.get();
    if (!productSnap.exists) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    const productData = productSnap.data();

    // Auto-Sync Just-In-Time: garantiza que el producto padre exista en la cuenta activa de Stripe (incluso tras rotar claves)
    const { stripeProductId } = await ensureProductInStripe(String(productId), productData);
    const stripe = getStripe();

    let stripePriceId = null;
    const unitAmountCents = normalizePriceToCents(price !== undefined ? price : productData.price || 0);
    if (stripeProductId && unitAmountCents > 0) {
      const stripePrice = await stripe.prices.create({
        product: stripeProductId,
        unit_amount: unitAmountCents,
        currency: (storeConfig.currency || 'eur').toLowerCase(),
        metadata: { productId: String(productId), sku: sku || '' },
      });
      stripePriceId = stripePrice.id;
    }

    const variantRef = productRef.collection('variants').doc();
    const variantData = {
      ...rest,
      sku: sku || '',
      options: options || {},
      price: typeof price === 'number' ? price : Number(price) || 0,
      compareAtPrice: typeof originalPrice === 'number' ? originalPrice : typeof compareAtPrice === 'number' ? compareAtPrice : Number(originalPrice || compareAtPrice) || 0,
      originalPrice: typeof originalPrice === 'number' ? originalPrice : typeof compareAtPrice === 'number' ? compareAtPrice : Number(originalPrice || compareAtPrice) || 0,
      stock: typeof stock === 'number' ? stock : Number(stock) || 0,
      active: active !== false,
      stripePriceId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await variantRef.set(variantData);
    await productRef.set({ hasVariants: true, updatedAt: Timestamp.now() }, { merge: true });

    return NextResponse.json({ success: true, variant: { id: variantRef.id, ...variantData } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Variants POST');
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));
    const { productId, variantId, ...updates } = body;

    if (!productId || !variantId) return NextResponse.json({ error: 'Missing IDs' }, { status: 400 });

    const productRef = adminDB.collection('products').doc(String(productId));
    const productSnap = await productRef.get();
    if (!productSnap.exists) return NextResponse.json({ error: 'Product not found' }, { status: 404 });

    const variantRef = productRef.collection('variants').doc(String(variantId));
    const variantSnap = await variantRef.get();
    if (!variantSnap.exists) return NextResponse.json({ error: 'Variant not found' }, { status: 404 });

    const variantData = variantSnap.data();

    // Auto-Sync Just-In-Time del producto padre en la cuenta activa de Stripe
    const { stripeProductId } = await ensureProductInStripe(String(productId), productSnap.data());
    const stripe = getStripe();

    let newStripePriceId = variantData.stripePriceId || null;
    let priceValidInActiveAccount = false;

    if (newStripePriceId) {
      try {
        const existingPrice = await stripe.prices.retrieve(newStripePriceId);
        if (existingPrice && existingPrice.active && existingPrice.product === stripeProductId) {
          priceValidInActiveAccount = true;
        }
      } catch {
        priceValidInActiveAccount = false;
      }
    }

    const targetPrice = updates.price !== undefined ? updates.price : variantData.price;
    const priceChanged = updates.price !== undefined && updates.price !== variantData.price;

    if ((!priceValidInActiveAccount || priceChanged) && stripeProductId) {
      if (priceValidInActiveAccount && newStripePriceId) {
        await stripe.prices.update(newStripePriceId, { active: false }).catch(() => {});
      }
      const unitAmountCents = normalizePriceToCents(targetPrice);
      if (unitAmountCents > 0) {
        const newPrice = await stripe.prices.create({
          product: stripeProductId,
          unit_amount: unitAmountCents,
          currency: (storeConfig.currency || 'eur').toLowerCase(),
          metadata: { productId: String(productId), sku: updates.sku || variantData.sku || '' },
        });
        newStripePriceId = newPrice.id;
      }
    }

    if (updates.originalPrice !== undefined || updates.compareAtPrice !== undefined) {
      const orig = updates.originalPrice !== undefined ? updates.originalPrice : updates.compareAtPrice;
      const numOrig = typeof orig === 'number' ? orig : (orig !== null && orig !== '') ? Number(orig) || 0 : 0;
      updates.originalPrice = numOrig;
      updates.compareAtPrice = numOrig;
    }

    const updatedData = {
      ...updates,
      ...(newStripePriceId ? { stripePriceId: newStripePriceId } : {}),
      updatedAt: Timestamp.now(),
    };
    await variantRef.set(updatedData, { merge: true });

    const freshSnap = await variantRef.get();
    return NextResponse.json({ success: true, variant: { id: String(variantId), ...freshSnap.data() } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Variants PUT');
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);
    const { productId, variantId } = await request.json().catch(() => ({}));

    if (!productId || !variantId) return NextResponse.json({ error: 'Missing IDs' }, { status: 400 });

    const productRef = adminDB.collection('products').doc(String(productId));
    const variantRef = productRef.collection('variants').doc(String(variantId));
    await variantRef.delete();

    const remaining = await productRef.collection('variants').limit(1).get();
    if (remaining.empty) {
      await productRef.set({ hasVariants: false, updatedAt: Timestamp.now() }, { merge: true });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Variants DELETE');
  }
}
