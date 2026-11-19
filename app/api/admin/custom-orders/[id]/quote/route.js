/**
 * @file app/api/admin/custom-orders/[id]/quote/route.js
 * Emisión de Presupuesto y Generación de Enlace Seguro de Pago de Stripe para Encargos.
 *
 * PRINCIPIO: El dinero lo controla Stripe. La solicitud no genera cobro alguno hasta que
 * el administrador presupuesta la prenda, Stripe genera la sesión oficial y el cliente
 * abona el importe mediante la pasarela segura.
 */

import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { getStripe } from '@/lib/stripe/server';
import { sanitizeInput } from '@/lib/security/sanitize';
import { sendCustomOrderQuoteEmail } from '@/lib/email/customOrderEmails';
import defaultStoreConfig from '@/config/store.config';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request, { params }) {
  try {
    await verifyAdmin(request);
    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const sanitized = sanitizeInput(body);

    const quoteAmount = Number(sanitized.quoteAmount);
    if (isNaN(quoteAmount) || quoteAmount <= 0) {
      return NextResponse.json(
        { error: 'El importe del presupuesto debe ser un número positivo en euros.' },
        { status: 400 }
      );
    }

    const quoteTimeframe = typeof sanitized.quoteTimeframe === 'string' && sanitized.quoteTimeframe.trim()
      ? sanitized.quoteTimeframe.trim()
      : '7-12 días laborables';
    const quoteNotes = typeof sanitized.quoteNotes === 'string' ? sanitized.quoteNotes.trim() : '';

    const docRef = adminDB.collection('custom_orders').doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: 'Encargo no encontrado.' }, { status: 404 });
    }

    const customOrder = docSnap.data();

    // Inmutabilidad estricta: un encargo cancelado no admite presupuestos ni pagos
    if (customOrder.status === 'cancelada') {
      return NextResponse.json(
        { error: 'No se puede emitir presupuesto ni cobro para un encargo que ya ha sido cancelado.' },
        { status: 400 }
      );
    }

    // 1. Obtener URL base de la web
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || defaultStoreConfig?.siteUrl || 'https://puroreset-ty.vercel.app').replace(/\/$/, '');
    const locale = customOrder.locale && ['es-ES', 'en-US', 'fr-FR'].includes(customOrder.locale) ? customOrder.locale : 'es-ES';
    const checkoutUrl = `${siteUrl}/${locale}/checkout?customOrderId=${encodeURIComponent(id)}`;

    // 2. Conectar opcionalmente con Stripe para sesión directa como fallback
    let stripeSessionId = null;
    let stripePaymentUrl = null;

    try {
      const stripe = getStripe();
      if (stripe) {
        const amountInCents = Math.round(quoteAmount * 100);
        const safeTitle = (customOrder.productTitle || customOrder.description || 'Prenda por encargo').slice(0, 150);
        const safeDesc = [
          `Talla: ${customOrder.size || 'A medida'}`,
          customOrder.color ? `Color: ${customOrder.color}` : null,
          `Ref: #${id}`,
        ].filter(Boolean).join(' · ');

        const lineItemData = {
          price_data: {
            currency: 'eur',
            unit_amount: amountInCents,
            product_data: {
              name: `Encargo Atelier: ${safeTitle}`,
              description: safeDesc,
            },
          },
          quantity: 1,
        };

        if (customOrder.productImage && customOrder.productImage.startsWith('http')) {
          lineItemData.price_data.product_data.images = [customOrder.productImage];
        }

        const resolvedUserId = customOrder.userId || customOrder.uid || null;

        const session = await stripe.checkout.sessions.create({
          payment_method_types: ['card'],
          mode: 'payment',
          line_items: [lineItemData],
          customer_email: customOrder.customerEmail,
          client_reference_id: id,
          shipping_address_collection: {
            allowed_countries: ['ES', 'PT', 'FR', 'IT', 'DE', 'AD'],
          },
          metadata: {
            customOrderId: id,
            isCustomOrder: 'true',
            userId: resolvedUserId || '',
            uid: resolvedUserId || '',
            customerEmail: customOrder.customerEmail,
            customerName: customOrder.customerName,
            size: customOrder.size || '',
            type: customOrder.type || 'custom_tailored',
          },
          payment_intent_data: {
            metadata: {
              customOrderId: id,
              isCustomOrder: 'true',
              userId: resolvedUserId || '',
              uid: resolvedUserId || '',
              customerEmail: customOrder.customerEmail,
            },
          },
          success_url: `${siteUrl}/${locale}/checkout?success=true&customOrderId=${encodeURIComponent(id)}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${siteUrl}/${locale}/account/custom-orders`,
        });

        stripeSessionId = session.id;
        stripePaymentUrl = session.url;
      }
    } catch (stripeErr) {
      console.warn('[CustomOrders Quote API] Aviso generando sesión Stripe fallback:', stripeErr?.message);
    }

    const now = Timestamp.now();
    const updatePayload = {
      status: 'presupuestada',
      quoteAmount,
      quoteCurrency: 'EUR',
      quoteTimeframe,
      quoteNotes: quoteNotes || null,
      checkoutUrl,
      stripeSessionId: stripeSessionId || null,
      stripePaymentUrl: stripePaymentUrl || checkoutUrl,
      quotedAt: now,
      updatedAt: now,
    };

    await docRef.update(updatePayload);

    // 3. Envío de correo transaccional al cliente con el aviso de confirmación y enlace directo al checkout de la tienda
    const accountCustomOrdersUrl = `${siteUrl}/${locale}/account/custom-orders`;
    try {
      await sendCustomOrderQuoteEmail({
        toEmail: customOrder.customerEmail,
        customerName: customOrder.customerName,
        customOrder: { ...customOrder, ...updatePayload },
        quoteAmount,
        quoteTimeframe,
        quoteNotes,
        paymentUrl: checkoutUrl,
        accountCustomOrdersUrl,
        locale,
      });
    } catch (emailErr) {
      console.warn('[CustomOrders Quote API] Aviso al enviar correo con presupuesto:', emailErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Presupuesto emitido y enlace al checkout generado correctamente.',
      quote: {
        quoteAmount,
        quoteTimeframe,
        quoteNotes,
        checkoutUrl,
        stripeSessionId,
        stripePaymentUrl: stripePaymentUrl || checkoutUrl,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[Admin CustomOrders Quote API] Error al generar presupuesto:', error);
    return NextResponse.json(
      { error: `Error al generar presupuesto con Stripe: ${error.message || 'Error desconocido'}` },
      { status: 500 }
    );
  }
}
