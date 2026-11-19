import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    const email = decodedToken.email ? decodedToken.email.toLowerCase() : null;

    const ordersMap = new Map();

    // 1. Consulta por userId
    try {
      const snap = await adminDB
        .collection('custom_orders')
        .where('userId', '==', uid)
        .get();
      snap.forEach((doc) => ordersMap.set(doc.id, { id: doc.id, ...doc.data() }));
    } catch (e) {
      console.warn('[user custom-orders] Error querying by userId:', e?.message);
    }

    // 2. Consulta por uid (compatibilidad)
    try {
      const snapUid = await adminDB
        .collection('custom_orders')
        .where('uid', '==', uid)
        .get();
      snapUid.forEach((doc) => ordersMap.set(doc.id, { id: doc.id, ...doc.data() }));
    } catch (e) {
      console.warn('[user custom-orders] Error querying by uid:', e?.message);
    }

    // 3. Consulta por email si está autenticado
    if (email) {
      try {
        const snapEmail = await adminDB
          .collection('custom_orders')
          .where('customerEmail', '==', email)
          .get();
        snapEmail.forEach((doc) => ordersMap.set(doc.id, { id: doc.id, ...doc.data() }));
      } catch (e) {
        console.warn('[user custom-orders] Error querying by email:', e?.message);
      }
    }

    const customOrders = Array.from(ordersMap.values()).map((data) => ({
      ...data,
      createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
      quotedAt: data.quotedAt?.toDate ? data.quotedAt.toDate().toISOString() : data.quotedAt,
      paidAt: data.paidAt?.toDate ? data.paidAt.toDate().toISOString() : data.paidAt,
    }));

    // Ordenar por fecha descendente
    customOrders.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    return NextResponse.json({
      success: true,
      customOrders,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('[User Custom Orders API] Error:', error);
    return NextResponse.json(
      { error: 'Error al obtener tus encargos.' },
      { status: 500 }
    );
  }
}
