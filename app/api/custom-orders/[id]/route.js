import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken } from '@/lib/utils/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/custom-orders/[id]
 * Permite al cliente autenticado o al flujo de checkout consultar los datos
 * de un encargo confirmado para proceder al pago.
 */
export async function GET(request, { params }) {
  try {
    const { id } = params;
    if (!id) {
      return NextResponse.json({ error: 'Falta identificador de encargo' }, { status: 400 });
    }

    const docSnap = await adminDB.collection('custom_orders').doc(id).get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Encargo no encontrado' }, { status: 404 });
    }

    const data = docSnap.data();

    // Verificación opcional de usuario si hay token de autenticación presente
    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = await verifyAuthToken(request);
        const uid = decoded?.uid;
        const email = decoded?.email ? decoded.email.toLowerCase() : null;
        const isOwner =
          (data.userId && data.userId === uid) ||
          (data.uid && data.uid === uid) ||
          (email && data.customerEmail && data.customerEmail.toLowerCase() === email);

        if (!isOwner && !decoded.admin) {
          return NextResponse.json({ error: 'No autorizado para ver este encargo' }, { status: 403 });
        }
      } catch (authErr) {
        // Fallback: el ID del encargo actúa como token de referencia para el pago en checkout
      }
    }

    const locale = data.locale || 'es-ES';
    const checkoutUrl = `/${locale}/checkout?customOrderId=${encodeURIComponent(id)}`;

    return NextResponse.json({
      success: true,
      customOrder: {
        id: docSnap.id,
        ...data,
        checkoutUrl,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
        quotedAt: data.quotedAt?.toDate ? data.quotedAt.toDate().toISOString() : data.quotedAt,
        paidAt: data.paidAt?.toDate ? data.paidAt.toDate().toISOString() : data.paidAt,
      },
    });
  } catch (error) {
    console.error('[API custom-orders/[id]] Error al obtener encargo:', error);
    return NextResponse.json({ error: 'Error al consultar el encargo' }, { status: 500 });
  }
}
