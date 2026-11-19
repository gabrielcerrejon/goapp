/**
 * @file app/api/admin/custom-orders/[id]/route.js
 * Endpoint de Administración para Obtener y Actualizar un Encargo Individual.
 */

import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { sanitizeInput } from '@/lib/security/sanitize';
import { validateCustomOrderStatusTransition } from '@/lib/validations/customOrders';
import {
  sendCustomOrderShippedEmail,
  sendCustomOrderCancelledEmail,
} from '@/lib/email/customOrderEmails';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
  try {
    await verifyAdmin(request);
    const { id } = params;

    const docSnap = await adminDB.collection('custom_orders').doc(id).get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Encargo no encontrado.' }, { status: 404 });
    }

    const data = docSnap.data();
    let resolvedPrice = data.productPrice || null;
    if (!resolvedPrice && (data.productId || data.productTitle)) {
      try {
        if (data.productId) {
          const pSnap = await adminDB.collection('products').doc(data.productId).get();
          if (pSnap.exists) {
            const raw = Number(pSnap.data().price);
            if (!isNaN(raw) && raw > 0) resolvedPrice = raw > 500 ? raw / 100 : raw;
          }
        }
        if (!resolvedPrice && data.productTitle) {
          const nameSnap = await adminDB.collection('products').where('name', '==', data.productTitle).limit(1).get();
          if (!nameSnap.empty) {
            const raw = Number(nameSnap.docs[0].data().price);
            if (!isNaN(raw) && raw > 0) resolvedPrice = raw > 500 ? raw / 100 : raw;
          }
        }
      } catch {}
    }

    return NextResponse.json({
      success: true,
      order: {
        ...data,
        productPrice: resolvedPrice,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
        paidAt: data.paidAt?.toDate ? data.paidAt.toDate().toISOString() : data.paidAt,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[Admin CustomOrders ID API] Error en GET:', error);
    return NextResponse.json({ error: 'Error interno del servidor.' }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    await verifyAdmin(request);
    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const sanitized = sanitizeInput(body);

    const docRef = adminDB.collection('custom_orders').doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Encargo no encontrado.' }, { status: 404 });
    }

    const currentData = docSnap.data();

    // Inmutabilidad estricta: un encargo cancelado no puede ser modificado ni reactivado
    if (currentData.status === 'cancelada') {
      return NextResponse.json(
        { error: 'El encargo está cancelado y es inmutable. No se permite realizar modificaciones.' },
        { status: 400 }
      );
    }

    const updatePayload = {
      updatedAt: Timestamp.now(),
    };

    // 1. Transición de estado con validación
    if (sanitized.status && sanitized.status !== currentData.status) {
      const transition = validateCustomOrderStatusTransition(currentData.status, sanitized.status);
      if (!transition.allowed) {
        return NextResponse.json(
          { error: `Transición de estado no permitida: ${transition.reason}` },
          { status: 400 }
        );
      }
      updatePayload.status = sanitized.status;
    }

    // 2. Campos de envío y expedición
    if (sanitized.trackingNumber !== undefined) {
      updatePayload.trackingNumber = sanitized.trackingNumber;
    }
    if (sanitized.trackingCarrier !== undefined) {
      updatePayload.trackingCarrier = sanitized.trackingCarrier;
    }
    if (sanitized.adminNotes !== undefined) {
      updatePayload.adminNotes = sanitized.adminNotes;
    }

    await docRef.update(updatePayload);
    const updatedData = { ...currentData, ...updatePayload };

    // 3. Disparo de correos según cambio de estado
    if (updatePayload.status === 'enviada') {
      try {
        await sendCustomOrderShippedEmail({
          toEmail: currentData.customerEmail,
          customerName: currentData.customerName,
          customOrder: updatedData,
          trackingNumber: updatePayload.trackingNumber || currentData.trackingNumber,
          carrier: updatePayload.trackingCarrier || currentData.trackingCarrier || 'InPost / Correos Express',
          locale: currentData.locale || 'es-ES',
        });
      } catch (err) {
        console.warn('[Admin CustomOrders ID] Error al enviar email de envío:', err);
      }
    } else if (updatePayload.status === 'cancelada') {
      try {
        await sendCustomOrderCancelledEmail({
          toEmail: currentData.customerEmail,
          customerName: currentData.customerName,
          customOrder: updatedData,
          reason: sanitized.cancelReason || sanitized.adminNotes || 'Cancelación de encargo',
          locale: currentData.locale || 'es-ES',
        });
      } catch (err) {
        console.warn('[Admin CustomOrders ID] Error al enviar email de cancelación:', err);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Encargo actualizado correctamente.',
      order: updatedData,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[Admin CustomOrders ID API] Error en PATCH:', error);
    return NextResponse.json({ error: 'Error interno del servidor.' }, { status: 500 });
  }
}
