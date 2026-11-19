import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { handleApiError } from '@/lib/security/validation';
import { generateSendcloudProductsCsv } from '@/lib/shipping/sendcloudProductSync';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/shipping/sendcloud-products/csv
 * Descarga el archivo CSV oficial formateado para Sendcloud:
 * "SKU","Item Location","EAN Code","Name","HS Code","Country Code","Weight","Value","Material","Intended Use","MID","EUDR","CPSC"
 */
export async function GET(request) {
  try {
    await verifyAdmin(request);

    if (!adminDB) {
      return new Response('Firestore no disponible', { status: 500 });
    }

    const snap = await adminDB.collection('products').get();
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
  } catch (error) {
    if (error instanceof AuthError) {
      return new Response(error.message, { status: error.status || 403 });
    }
    return new Response('Error generando CSV de Sendcloud: ' + error.message, { status: 500 });
  }
}
