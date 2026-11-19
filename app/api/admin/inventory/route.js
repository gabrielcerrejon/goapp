import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { invalidateProductsCache } from '@/lib/cache/serverCache';
import { invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

const INVENTORY_PRODUCT_FIELDS = [
  'name',
  'sku',
  'stock',
  'totalStock',
  'reservedStock',
  'options',
  'price',
  'image',
  'images',
  'category',
  'categoryId',
];

export async function GET(request) {
  try {
    await verifyAdmin(request);
    const colRef = adminDB.collection('products');
    const projectedRef =
      typeof colRef.select === 'function' ? colRef.select(...INVENTORY_PRODUCT_FIELDS) : colRef;
    const prodSnap = await projectedRef.limit(200).get();
    const inventory = [];

    for (const doc of prodSnap.docs) {
      const p = { id: doc.id, ...doc.data() };
      const variantsSnap = await doc.ref.collection('variants').get();

      const totStock = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
      const resStock = typeof p.reservedStock === 'number' ? p.reservedStock : 0;
      const availStock = Math.max(0, totStock - resStock);

      if (!variantsSnap.empty) {
        variantsSnap.docs.forEach((vDoc) => {
          const v = vDoc.data();
          const vTot = Math.max(0, typeof v.totalStock === 'number' ? v.totalStock : (typeof v.stock === 'number' ? v.stock : 0));
          const vRes = typeof v.reservedStock === 'number' ? v.reservedStock : 0;
          const vAvail = Math.max(0, vTot - vRes);

          inventory.push({
            id: vDoc.id,
            productId: p.id,
            productName: p.name,
            sku: v.sku || p.sku || 'N/A',
            name: v.name || v.color || (v.options ? Object.values(v.options).join(' / ') : 'Variante'),
            stock: vAvail,
            reservedStock: vRes,
            totalStock: vTot,
            price: typeof v.price === 'number' ? v.price : (p.price || 0),
            images: p.images || [],
            category: p.category || '',
            categoryId: p.categoryId || '',
            isVariant: true
          });
        });
      } else {
        inventory.push({
          id: p.id,
          productId: p.id,
          productName: p.name,
          sku: p.sku || 'N/A',
          name: p.name,
          stock: availStock,
          reservedStock: resStock,
          totalStock: totStock,
          options: p.options || [],
          price: typeof p.price === 'number' ? p.price : 0,
          images: p.images || [],
          category: p.category || '',
          categoryId: p.categoryId || '',
          isVariant: false
        });
      }
    }

    return NextResponse.json({ inventory });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in GET /api/admin/inventory:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();
    const { productId, variantId, stock, options } = body;

    if (!productId) {
      return NextResponse.json({ error: 'Missing productId' }, { status: 400 });
    }

    const productRef = adminDB.collection('products').doc(productId);
    const currentDoc = await productRef.get();
    const currentData = currentDoc.exists ? currentDoc.data() : {};

    if (Array.isArray(options)) {
      const totStock = options.reduce((sum, o) => sum + (typeof o.stock === 'number' ? o.stock : 0), 0);
      const resStock = options.reduce((sum, o) => sum + (typeof o.reservedStock === 'number' ? o.reservedStock : 0), 0);
      const availStock = Math.max(0, totStock - resStock);

      const normalizedOptions = options.map(o => {
        const oPhys = typeof o.stock === 'number' ? o.stock : (typeof o.totalStock === 'number' ? o.totalStock : 0);
        const oRes = typeof o.reservedStock === 'number' ? o.reservedStock : 0;
        return {
          ...o,
          stock: oPhys, // Stock real físico garantizado
          reservedStock: oRes,
          totalStock: oPhys
        };
      });

      await productRef.set({
        options: normalizedOptions,
        stock: totStock, // Stock real físico garantizado
        reservedStock: resStock,
        totalStock: totStock,
        updatedAt: Timestamp.now()
      }, { merge: true });

      invalidateProductsCache();
      invalidateCacheTags([CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS]);

      return NextResponse.json({
        success: true,
        stock: availStock,
        reservedStock: resStock,
        totalStock: totStock,
        options: normalizedOptions
      });
    }

    const stockNum = parseInt(stock, 10) || 0;

    if (variantId && variantId !== productId && variantId !== 'main_stock') {
      const variantRef = productRef.collection('variants').doc(variantId);
      const vDoc = await variantRef.get();
      const vData = vDoc.exists ? vDoc.data() : {};
      const vRes = typeof vData.reservedStock === 'number' ? vData.reservedStock : 0;
      await variantRef.set({
        stock: stockNum,
        reservedStock: vRes,
        totalStock: stockNum + vRes,
        updatedAt: Timestamp.now()
      }, { merge: true });
    } else {
      const pRes = typeof currentData.reservedStock === 'number' ? currentData.reservedStock : 0;
      await productRef.set({
        stock: stockNum,
        reservedStock: pRes,
        totalStock: stockNum + pRes,
        updatedAt: Timestamp.now()
      }, { merge: true });
    }

    invalidateProductsCache();
    invalidateCacheTags([CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS]);

    return NextResponse.json({ success: true, stock: stockNum });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in PUT /api/admin/inventory:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
