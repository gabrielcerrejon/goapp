import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { handleApiError } from '@/lib/security/validation';
import {
  syncProductToSendcloud,
  syncAllProductsToSendcloud,
  verifyProductInSendcloud,
  generateSendcloudProductsCsv,
  normalizeSendcloudProductSpecs,
} from '@/lib/shipping/sendcloudProductSync';
import { isSendcloudConfigured } from '@/lib/shipping/sendcloud';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);

    if (!adminDB) {
      return NextResponse.json({ error: 'Firestore no disponible' }, { status: 500 });
    }

    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format');

    // Exportación directa en formato CSV oficial para Sendcloud (Configuración > Productos)
    if (format === 'csv') {
      const snap = await adminDB.collection('products').limit(100).get();
      const products = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      const csvContent = generateSendcloudProductsCsv(products);

      return new Response(csvContent, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="sendcloud_products_export.csv"',
          'Cache-Control': 'no-store, max-age=0',
        },
      });
    }

    // Lectura acotada con límite para Sendcloud
    const prodSnap = await adminDB.collection('products').limit(100).get();
    const scSnap = await adminDB.collection('sendcloud_products').limit(100).get();
    const existingScMap = new Map(scSnap.docs.map((doc) => [doc.id, { id: doc.id, ...doc.data() }]));

    for (const prodDoc of prodSnap.docs) {
      if (!existingScMap.has(prodDoc.id)) {
        try {
          const synced = await syncProductToSendcloud({ id: prodDoc.id, ...prodDoc.data() });
          existingScMap.set(prodDoc.id, { id: prodDoc.id, ...synced });
        } catch {
          // Ignorar fallo puntual de auto-curación
        }
      }
    }

    const sendcloudProducts = Array.from(existingScMap.values());

    return NextResponse.json({
      success: true,
      configured: isSendcloudConfigured(),
      autoSyncActive: true,
      count: sendcloudProducts.length,
      products: sendcloudProducts,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Sendcloud Products GET');
  }
}

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));

    if (body.action === 'sync-all' || body.syncAll) {
      const syncResult = await syncAllProductsToSendcloud();
      return NextResponse.json(syncResult);
    }

    if (body.action === 'export-csv') {
      const snap = await adminDB.collection('products').limit(100).get();
      const products = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      const csv = generateSendcloudProductsCsv(products);
      return NextResponse.json({ success: true, count: products.length, csv });
    }

    const productId = body.productId || body.id;
    if (!productId) {
      return NextResponse.json(
        { error: 'Se requiere productId o action: "sync-all"' },
        { status: 400 }
      );
    }

    const doc = await adminDB.collection('products').doc(String(productId)).get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }

    const productData = { id: doc.id, ...doc.data() };
    const syncResult = await syncProductToSendcloud(productData);

    return NextResponse.json({
      success: true,
      productId,
      syncResult,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Sendcloud Products POST');
  }
}
