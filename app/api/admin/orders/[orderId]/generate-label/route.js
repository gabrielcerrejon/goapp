import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { createShipment } from '@/services/shipping.server';
import { isSendcloudConfigured, hasSendcloudTakenControl } from '@/lib/shipping/sendcloud';
import { decryptOrderPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request, { params }) {
  try {
    await verifyAdmin(request);
    const { orderId } = params;

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 });
    }

    const orderRef = adminDB.collection('orders').doc(String(orderId));
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
    }

    // Descifrar en memoria el pedido (AES-256-GCM) para enviar los datos reales a Sendcloud
    if (!isSendcloudConfigured()) {
      return NextResponse.json(
        { error: 'Sendcloud no conectado. No data.' },
        { status: 400 }
      );
    }

    const decryptedOrder = decryptOrderPII({ id: orderSnap.id, ...orderSnap.data() });

    const isOrderRefundedOrLocked =
      decryptedOrder.status === 'refunded' ||
      decryptedOrder.status === 'reembolsado' ||
      decryptedOrder.status === 'cancelled' ||
      decryptedOrder.status === 'cancelado' ||
      decryptedOrder.paymentStatus === 'refunded' ||
      decryptedOrder.stripePaymentStatus === 'refunded' ||
      decryptedOrder.isLocked === true ||
      decryptedOrder.locked === true ||
      decryptedOrder.cannotBeModified === true;

    if (isOrderRefundedOrLocked) {
      return NextResponse.json(
        { error: 'El pedido se encuentra cancelado o reembolsado y es estrictamente inmutable. No se permite generar etiquetas para este pedido.' },
        { status: 409 }
      );
    }

    if (hasSendcloudTakenControl(decryptedOrder)) {
      return NextResponse.json(
        { error: 'El paquete ya ha sido recogido por el transportista (Sendcloud).' },
        { status: 403 }
      );
    }

    const shipmentResult = await createShipment({
      orderId: String(orderId),
      customer: {
        name:
          decryptedOrder.customer?.name ||
          decryptedOrder.shippingAddress?.recipientName ||
          decryptedOrder.shippingAddress?.name ||
          [decryptedOrder.shippingAddress?.firstName, decryptedOrder.shippingAddress?.lastName].filter(Boolean).join(' ') ||
          '',
        email:
          decryptedOrder.customerEmail ||
          decryptedOrder.customer?.email ||
          decryptedOrder.shippingAddress?.email ||
          '',
        phone:
          decryptedOrder.customerPhone ||
          decryptedOrder.customer?.phone ||
          decryptedOrder.shippingAddress?.phone ||
          '',
      },
      shippingAddress: decryptedOrder.shippingAddress || null,
      pickupPoint: decryptedOrder.pickupPoint || null,
      shippingMethod:
        decryptedOrder.shippingMethod || (decryptedOrder.pickupPoint ? 'inpost_pudo' : 'home_delivery'),
      items: decryptedOrder.items || [],
      orderData: decryptedOrder,
    });

    const labelEntry = {
      status: 'preparando',
      code: 'label_created',
      title: 'Etiqueta de Envío Generada',
      description: `Envío registrado en Sendcloud con ${shipmentResult.carrier} (${shipmentResult.trackingNumber})`,
      message: `Envío registrado en Sendcloud con ${shipmentResult.carrier}`,
      timestamp: new Date().toISOString(),
    };

    const existingEvents = Array.isArray(decryptedOrder.trackingEvents)
      ? [...decryptedOrder.trackingEvents, labelEntry]
      : [labelEntry];
    const existingHistory = Array.isArray(decryptedOrder.trackingHistory)
      ? [...decryptedOrder.trackingHistory, labelEntry]
      : [labelEntry];

    const updateData = {
      shippingStatus: 'preparando',
      trackingNumber: shipmentResult.trackingNumber,
      shippingLabelUrl: shipmentResult.shippingLabelUrl,
      parcelId: shipmentResult.parcelId,
      sendcloud_parcel_id: shipmentResult.parcelId,
      carrier: shipmentResult.carrier,
      trackingUrl: shipmentResult.trackingUrl || null,
      trackingEvents: existingEvents,
      trackingHistory: existingHistory,
      updatedAt: Timestamp.now(),
    };

    await orderRef.update(updateData);

    return NextResponse.json({
      success: true,
      message: 'Etiqueta generada con éxito en Sendcloud',
      ...updateData,
    });
  } catch (error) {
    if (error.orderCancelled || error.code === 'SENDCLOUD_LABEL_FAILED' || error.code === 'PRODUCT_NOT_IN_SENDCLOUD') {
      return NextResponse.json(
        {
          success: false,
          code: error.code || 'SENDCLOUD_LABEL_FAILED',
          orderCancelled: true,
          error: error.message,
          missingItem: error.missingItem || null,
        },
        { status: 400 }
      );
    }

    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }

    if (
      error.code === 'no_valid_payment_method' ||
      error.message?.includes('no tienes un método de pago válido') ||
      error.message?.includes('no_valid_payment_method')
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'no_valid_payment_method',
          error:
            'Error de Sendcloud: No tienes un método de pago válido configurado en tu cuenta de Sendcloud. Añade una tarjeta o cuenta bancaria en Configuración > Facturación de Sendcloud para poder emitir etiquetas.',
        },
        { status: 400 }
      );
    }

    return handleApiError(error, 'Admin Generate Label POST');
  }
}
