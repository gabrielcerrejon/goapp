import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { handleApiError } from '@/lib/security/validation';
import { checkSendcloudParcelStatus, isProcessedWithOtherSendcloudApi } from '@/lib/shipping/sendcloud';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/returns
 * Lista todas las solicitudes de devolución con opción de filtrado por estado.
 */
export async function GET(request) {
  try {
    await verifyAdmin(request);

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const orderId = searchParams.get('orderId');

    let query = adminDB.collection('returns');

    if (orderId) {
      query = query.where('orderId', '==', String(orderId));
    } else if (status && status !== 'all') {
      query = query.where('status', '==', status);
    }

    const snap = await query.get();
    const returns = [];

    for (const doc of snap.docs) {
      const data = { id: doc.id, ...doc.data() };
      if (!isProcessedWithOtherSendcloudApi(data) && data.returnParcelId) {
        try {
          const parcelCheck = await checkSendcloudParcelStatus(data.returnParcelId);
          if (parcelCheck?.isDifferentApi) {
            data.isDifferentSendcloudApi = true;
            data.sendcloudApiMismatch = true;
            data.sendcloudApiNote = 'procesado con otra api de sendcloud';
            // Guardar en Firestore para acelerar consultas subsecuentes
            doc.ref.update({
              isDifferentSendcloudApi: true,
              sendcloudApiMismatch: true,
              sendcloudApiNote: 'procesado con otra api de sendcloud',
            }).catch(() => {});
          }
        } catch (_) {}
      }
      returns.push(data);
    }

    // Ordenar descendente por fecha de creación
    returns.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    return NextResponse.json({
      success: true,
      returns,
      total: returns.length,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Admin Returns GET');
  }
}
