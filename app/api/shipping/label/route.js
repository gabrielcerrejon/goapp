import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { downloadSendcloudLabelPdf } from '@/lib/shipping/sendcloud';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    // 1. Autenticación obligatoria en cualquier entorno
    const decoded = await verifyAuthToken(request);
    const { searchParams } = new URL(request.url);
    const parcelId = searchParams.get('parcelId');
    const orderId = searchParams.get('orderId');

    if (!parcelId && !orderId) {
      return NextResponse.json({ error: 'Se requiere parcelId u orderId' }, { status: 400 });
    }

    // 2. Verificar autorización (propietario del pedido o administrador)
    let resolvedParcelId = parcelId;
    const userSnap = await adminDB.collection('users').doc(decoded.uid).get();
    const isUserAdmin = decoded.admin === true || userSnap.data()?.role === 'admin';

    if (orderId) {
      const orderSnap = await adminDB.collection('orders').doc(String(orderId)).get();
      if (!orderSnap.exists) {
        return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
      }
      const order = orderSnap.data();
      if (order.uid !== decoded.uid && !isUserAdmin) {
        return NextResponse.json({ error: 'Acceso no autorizado a la etiqueta del pedido' }, { status: 403 });
      }
      if (!resolvedParcelId && order.parcelId) {
        resolvedParcelId = String(order.parcelId);
      }
    } else if (!isUserAdmin) {
      // Si solo se pasa parcelId, comprobar que pertenece a un pedido del usuario autenticado
      const snap = await adminDB
        .collection('orders')
        .where('parcelId', '==', String(parcelId))
        .limit(1)
        .get();
      if (snap.empty || snap.docs[0].data().uid !== decoded.uid) {
        return NextResponse.json({ error: 'Acceso no autorizado a la etiqueta solicitada' }, { status: 403 });
      }
    }

    if (!resolvedParcelId) {
      return NextResponse.json(
        { error: 'Este pedido aún no tiene un parcelId asignado en Sendcloud.' },
        { status: 404 }
      );
    }

    // 3. Descargar el PDF oficial desde Sendcloud usando las claves activas del .env
    const pdfBuffer = await downloadSendcloudLabelPdf(resolvedParcelId);

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="etiqueta-${encodeURIComponent(orderId || resolvedParcelId)}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'Sendcloud Label Download');
  }
}
