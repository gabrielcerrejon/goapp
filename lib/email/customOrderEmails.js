/**
 * @file lib/email/customOrderEmails.js
 * Plantillas y Despachadores de Correo Transaccional para Prendas por Encargo y Solicitudes de Talla.
 *
 * [LEGAL: VERIFICAR CON ABOGADO]
 * Todos los correos son 100% transaccionales (sin prospección comercial ni marketing).
 * Informan sobre la recepción, presupuesto, enlace seguro de pago en Stripe, exclusión
 * legal del desistimiento para prendas a medida (art. 103.c TRLGDCU), confirmación de pago y tracking.
 */

import {
  getResendClient,
  getStoreContactInfo,
  buildEmailLayoutHtml,
  escapeHtml,
  formatPriceEur,
  shouldSendEmailToUser,
} from './resend.js';
import { LEGAL_DESISTIMIENTO_NOTICE, LEGAL_SIZE_NOTICE } from '../validations/customOrders.js';

/**
 * 1. Email de confirmación de recepción de solicitud para el cliente.
 */
export async function sendCustomOrderReceivedEmail({
  toEmail,
  customerName = 'Cliente',
  customOrder,
  locale = 'es-ES',
}) {
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'invalid_recipient_email' };
  }
  const canSend = await shouldSendEmailToUser(toEmail);
  if (!canSend) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const safeId = escapeHtml(customOrder.id || 'N/A');
  const safeProduct = escapeHtml(customOrder.productTitle || 'Prenda solicitada');
  const safeSize = escapeHtml(customOrder.size || 'A convenir');
  const safeColor = escapeHtml(customOrder.color || 'Estándar / A convenir');
  const safeNotes = escapeHtml(customOrder.notes || 'Sin especificaciones adicionales');
  const isCustomTailored = customOrder.type === 'custom_tailored';

  const typeLabel = isCustomTailored
    ? 'Confección Exclusiva / Encargo a Medida'
    : 'Solicitud de Talla Agotada (Catálogo)';

  const contentHtml = `
    <div style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f8fafc;">
        Hola <strong style="color: #ffffff;">${escapeHtml(customerName)}</strong>,
      </p>
      <p style="margin: 0 0 16px 0;">
        Hemos recibido correctamente tu solicitud en el atelier de <strong>${escapeHtml(contactInfo.storeName)}</strong>. Nuestro equipo de diseño y patronaje ya está revisando la viabilidad técnica y disponibilidad de tejidos y hormas.
      </p>

      <div style="background-color: #0b111e; border: 1px solid #1e293b; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
        <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #FF5E00; margin-bottom: 12px;">
          Ficha de la Solicitud #${safeId}
        </div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px;">
          <tr>
            <td style="padding: 4px 0; color: #94a3b8; width: 35%;">Tipo de solicitud:</td>
            <td style="padding: 4px 0; color: #f1f5f9; font-weight: 600;">${typeLabel}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Prenda / Modelo:</td>
            <td style="padding: 4px 0; color: #f1f5f9; font-weight: 600;">${safeProduct}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Talla requerida:</td>
            <td style="padding: 4px 0; color: #f1f5f9; font-weight: 600;">${safeSize}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Color / Acabado:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${safeColor}</td>
          </tr>
          ${
            customOrder.notes
              ? `<tr>
                  <td style="padding: 4px 0; color: #94a3b8; vertical-align: top;">Notas:</td>
                  <td style="padding: 4px 0; color: #f1f5f9;">${safeNotes}</td>
                </tr>`
              : ''
          }
        </table>
      </div>

      <div style="background-color: rgba(255, 94, 0, 0.08); border-left: 3px solid #FF5E00; padding: 14px 16px; border-radius: 4px; margin: 20px 0; font-size: 12px; color: #e2e8f0;">
        <strong style="color: #FF5E00;">¿Cuáles son los siguientes pasos?</strong><br/>
        1. <strong>Revisión (24-48h laborables):</strong> Comprobamos el patrón y plazos de elaboración.<br/>
        2. <strong>Presupuesto sin compromiso:</strong> Te enviaremos un correo con el precio cerrado y un enlace directo de pago con Stripe.<br/>
        3. <strong>Pago y producción:</strong> No se realiza ningún cobro hasta que decidas abonarlo a través de la pasarela de Stripe.
      </div>

      <p style="font-size: 11px; color: #94a3b8; margin: 24px 0 0 0; border-top: 1px solid #1e293b; pt: 14px;">
        ${escapeHtml(isCustomTailored ? LEGAL_DESISTIMIENTO_NOTICE : LEGAL_SIZE_NOTICE)}
      </p>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'SOLICITUD EN REVISIÓN',
    title: `Hemos recibido tu solicitud #${safeId}`,
    contentHtml,
    contactInfo,
    previewText: `Tu solicitud de encargo #${safeId} ha sido recibida y está en revisión.`,
  });

  const subject = {
    'en-US': `Custom Request Received #${safeId} - ${contactInfo.storeName}`,
    'fr-FR': `Demande sur mesure reçue #${safeId} - ${contactInfo.storeName}`,
    'es-ES': `Solicitud de encargo recibida #${safeId} - ${contactInfo.storeName}`,
  }[locale] || `Solicitud de encargo recibida #${safeId} - ${contactInfo.storeName}`;

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject,
    html,
  });

  if (response?.error) {
    console.error('[sendCustomOrderReceivedEmail] Error de Resend:', response.error);
    throw new Error(`Error Resend: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 2. Notificación interna para el Administrador al entrar una nueva solicitud.
 */
export async function sendAdminNewCustomOrderEmail({
  customOrder,
  toEmail = null,
}) {
  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const adminTarget = toEmail || contactInfo.contactEmail;
  const safeId = escapeHtml(customOrder.id || 'N/A');
  const safeProduct = escapeHtml(customOrder.productTitle || 'Prenda solicitada');
  const adminLink = `${contactInfo.siteUrl}/es-ES/admin/custom-orders?id=${encodeURIComponent(customOrder.id)}`;

  const contentHtml = `
    <div style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f8fafc;">
        Nueva solicitud de encargo recibida en la web:
      </p>

      <div style="background-color: #0b111e; border: 1px solid #1e293b; border-radius: 12px; padding: 18px 20px; margin: 16px 0; font-size: 13px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding: 4px 0; color: #94a3b8; width: 35%;">ID Solicitud:</td>
            <td style="padding: 4px 0; color: #f1f5f9; font-weight: bold;">#${safeId}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Cliente:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${escapeHtml(customOrder.customerName)} (${escapeHtml(customOrder.customerEmail)})</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Teléfono:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${escapeHtml(customOrder.customerPhone || 'No indicado')}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Tipo:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${escapeHtml(customOrder.type)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Prenda:</td>
            <td style="padding: 4px 0; color: #f1f5f9; font-weight: 600;">${safeProduct}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Talla solicitada:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${escapeHtml(customOrder.size)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Color:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${escapeHtml(customOrder.color || 'N/A')}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #94a3b8;">Notas del cliente:</td>
            <td style="padding: 4px 0; color: #f1f5f9;">${escapeHtml(customOrder.notes || 'Ninguna')}</td>
          </tr>
        </table>
      </div>

      <div style="text-align: center; margin: 28px 0;">
        <a href="${adminLink}" target="_blank" style="display: inline-block; background-color: #FF5E00; color: #000000; font-weight: 800; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; padding: 14px 28px; border-radius: 8px;">
          Abrir en Panel de Administración →
        </a>
      </div>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'ADMIN // NUEVO ENCARGO',
    title: `Nueva solicitud de encargo #${safeId}`,
    contentHtml,
    contactInfo,
    previewText: `Solicitud #${safeId} de ${escapeHtml(customOrder.customerName)}.`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(adminTarget).trim()],
    subject: `[NUEVO ENCARGO] #${safeId} - ${customOrder.customerName} (${safeProduct})`,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 3. Presupuesto listo con enlace de pago seguro de Stripe para el cliente.
 */
export async function sendCustomOrderQuoteEmail({
  toEmail,
  customerName = 'Cliente',
  customOrder,
  quoteAmount,
  quoteTimeframe = '7-12 días laborables',
  quoteNotes = '',
  paymentUrl,
  accountCustomOrdersUrl = null,
  locale = 'es-ES',
}) {
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'invalid_recipient_email' };
  }
  const canSend = await shouldSendEmailToUser(toEmail);
  if (!canSend) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const safeId = escapeHtml(customOrder.id || 'N/A');
  const safeProduct = escapeHtml(customOrder.productTitle || 'Prenda solicitada');
  const safeSize = escapeHtml(customOrder.size || 'N/A');
  const formattedPrice = formatPriceEur(quoteAmount);
  const isCustomTailored = customOrder.type === 'custom_tailored';
  const targetAccountUrl = accountCustomOrdersUrl || `${contactInfo.siteUrl}/${locale}/account/custom-orders`;

  const contentHtml = `
    <div style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f8fafc;">
        Hola <strong style="color: #ffffff;">${escapeHtml(customerName)}</strong>,
      </p>
      <p style="margin: 0 0 16px 0;">
        ¡Buenas noticias! Hemos confirmado tu encargo para <strong>${safeProduct}</strong> (Talla: ${safeSize}) y el presupuesto ya está listo.
      </p>

      <div style="background-color: #0b111e; border: 2px solid #FF5E00; border-radius: 12px; padding: 22px 24px; margin: 24px 0;">
        <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase; color: #FF5E00; margin-bottom: 12px;">
          Encargo Confirmado · Presupuesto Oficial
        </div>

        <div style="font-size: 32px; font-weight: 900; color: #ffffff; margin-bottom: 8px;">
          ${formattedPrice}
        </div>
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 16px;">
          IVA 21% incluido · Envío asegurado con seguimiento
        </div>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; border-top: 1px solid #1e293b; padding-top: 12px;">
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; width: 40%;">Plazo estimado de entrega:</td>
            <td style="padding: 6px 0; color: #f1f5f9; font-weight: bold;">${escapeHtml(quoteTimeframe)}</td>
          </tr>
          ${
            quoteNotes
              ? `<tr>
                  <td style="padding: 6px 0; color: #94a3b8; vertical-align: top;">Desglose y notas:</td>
                  <td style="padding: 6px 0; color: #cbd5e1;">${escapeHtml(quoteNotes)}</td>
                </tr>`
              : ''
          }
        </table>
      </div>

      <div style="text-align: center; margin: 32px 0;">
        <a href="${escapeHtml(targetAccountUrl)}" target="_blank" style="display: inline-block; background-color: #FF5E00; color: #000000; font-weight: 900; font-size: 14px; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; padding: 16px 36px; border-radius: 8px; box-shadow: 0 4px 14px rgba(255, 94, 0, 0.35); margin-bottom: 12px;">
          Ver Encargo y Pagar en tu Cuenta →
        </a>
        <div>
          <a href="${escapeHtml(paymentUrl)}" target="_blank" style="color: #f1f5f9; font-size: 12px; text-decoration: underline;">
            O pagar directamente con pasarela segura Stripe →
          </a>
        </div>
        <p style="margin: 10px 0 0 0; font-size: 11px; color: #94a3b8;">
          Pasarela segura cifrada SSL de Stripe · Tarjetas, Apple Pay, Google Pay
        </p>
      </div>

      ${
        isCustomTailored
          ? `
        <div style="background-color: #111827; border: 1px solid #374151; border-radius: 8px; padding: 14px 16px; margin: 20px 0; font-size: 11px; color: #9ca3af; line-height: 1.5;">
          <strong style="color: #f3f4f6;">Aviso legal de desistimiento (art. 103.c TRLGDCU):</strong><br/>
          ${escapeHtml(LEGAL_DESISTIMIENTO_NOTICE)}
        </div>
      `
          : ''
      }
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'ENCARGO CONFIRMADO',
    title: `Hemos confirmado tu encargo #${safeId}`,
    contentHtml,
    contactInfo,
    previewText: `Tu encargo #${safeId} ha sido confirmado: ${formattedPrice}. Entra para revisarlo y abonarlo.`,
  });

  const subject = {
    'en-US': `Custom order confirmed #${safeId} - View and pay in your account (${formattedPrice})`,
    'fr-FR': `Commande sur mesure confirmée #${safeId} - Voir et payer (${formattedPrice})`,
    'es-ES': `Hemos confirmado tu encargo #${safeId} - Ver y pagar en tu cuenta (${formattedPrice})`,
  }[locale] || `Hemos confirmado tu encargo #${safeId} - Ver y pagar en tu cuenta (${formattedPrice})`;

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 4. Confirmación de pago recibido y comienzo de producción.
 */
export async function sendCustomOrderPaidEmail({
  toEmail,
  customerName = 'Cliente',
  customOrder,
  orderId,
  locale = 'es-ES',
}) {
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'invalid_recipient_email' };
  }
  const canSend = await shouldSendEmailToUser(toEmail);
  if (!canSend) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const safeId = escapeHtml(customOrder.id || 'N/A');
  const safeOrderId = escapeHtml(orderId || 'N/A');
  const safeProduct = escapeHtml(customOrder.productTitle || 'Prenda');

  const contentHtml = `
    <div style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f8fafc;">
        ¡Pago confirmado, <strong style="color: #ffffff;">${escapeHtml(customerName)}</strong>!
      </p>
      <p style="margin: 0 0 16px 0;">
        Stripe ha procesado correctamente el pago de tu encargo <strong>#${safeId}</strong>. Hemos generado tu pedido formal <strong>#${safeOrderId}</strong> y tu prenda pasa de inmediato a fase de taller y confección.
      </p>

      <div style="background-color: #0b111e; border: 1px solid #10b981; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
        <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #10b981; margin-bottom: 8px;">
          Estado: En Producción
        </div>
        <p style="margin: 0; font-size: 13px; color: #f1f5f9;">
          Prenda: <strong>${safeProduct}</strong> (Talla: ${escapeHtml(customOrder.size)})<br/>
          Plazo estimado: <strong>${escapeHtml(customOrder.quoteTimeframe || '7-12 días laborables')}</strong>
        </p>
      </div>

      <p style="margin: 0 0 16px 0;">
        Tan pronto como la prenda finalice el control de calidad y sea empaquetada, recibirás un nuevo correo con el número de seguimiento de tu envío.
      </p>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'PAGO CONFIRMADO // EN TALLER',
    title: `Encargo en producción: Pedido #${safeOrderId}`,
    contentHtml,
    contactInfo,
    previewText: `Pago confirmado para el encargo #${safeId}. Pasa a confección.`,
  });

  const subject = {
    'en-US': `Payment Confirmed: Custom Order #${safeId} in Production - ${contactInfo.storeName}`,
    'fr-FR': `Paiement confirmé : Commande sur mesure #${safeId} en production - ${contactInfo.storeName}`,
    'es-ES': `Pago confirmado: Tu encargo #${safeId} entra en producción - ${contactInfo.storeName}`,
  }[locale] || `Pago confirmado: Tu encargo #${safeId} entra en producción - ${contactInfo.storeName}`;

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 5. Notificación de envío y seguimiento.
 */
export async function sendCustomOrderShippedEmail({
  toEmail,
  customerName = 'Cliente',
  customOrder,
  trackingNumber,
  carrier = 'InPost / Correos Express',
  locale = 'es-ES',
}) {
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'invalid_recipient_email' };
  }
  const canSend = await shouldSendEmailToUser(toEmail);
  if (!canSend) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const safeId = escapeHtml(customOrder.id || 'N/A');
  const safeTracking = escapeHtml(trackingNumber || 'En trámite');

  const contentHtml = `
    <div style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f8fafc;">
        Hola <strong style="color: #ffffff;">${escapeHtml(customerName)}</strong>,
      </p>
      <p style="margin: 0 0 16px 0;">
        ¡Tu prenda confeccionada por encargo ha superado el control de calidad del taller y ya está en camino!
      </p>

      <div style="background-color: #0b111e; border: 1px solid #1e293b; border-radius: 12px; padding: 18px 20px; margin: 20px 0; font-size: 13px;">
        <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #FF5E00; margin-bottom: 8px;">
          Datos de la Expedición
        </div>
        <p style="margin: 0 0 6px 0;"><strong>Transportista:</strong> ${escapeHtml(carrier)}</p>
        <p style="margin: 0;"><strong>Código de seguimiento:</strong> <span style="font-family: monospace; color: #FF5E00; font-weight: bold;">${safeTracking}</span></p>
      </div>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'EXPEDICIÓN DESPACHADA',
    title: `Tu encargo #${safeId} está en camino`,
    contentHtml,
    contactInfo,
    previewText: `Tu encargo #${safeId} ha sido enviado con ${escapeHtml(carrier)}.`,
  });

  const subject = {
    'en-US': `Your Custom Order #${safeId} Has Shipped - ${contactInfo.storeName}`,
    'fr-FR': `Votre commande #${safeId} a été expédiée - ${contactInfo.storeName}`,
    'es-ES': `Tu encargo #${safeId} ha sido enviado - ${contactInfo.storeName}`,
  }[locale] || `Tu encargo #${safeId} ha sido enviado - ${contactInfo.storeName}`;

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 6. Notificación de cancelación de encargo.
 */
export async function sendCustomOrderCancelledEmail({
  toEmail,
  customerName = 'Cliente',
  customOrder,
  reason = 'Cancelación solicitada',
  locale = 'es-ES',
}) {
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'invalid_recipient_email' };
  }
  const canSend = await shouldSendEmailToUser(toEmail);
  if (!canSend) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const safeId = escapeHtml(customOrder.id || 'N/A');

  const contentHtml = `
    <div style="font-size: 14px; line-height: 1.6; color: #cbd5e1;">
      <p style="margin: 0 0 16px 0; font-size: 16px; color: #f8fafc;">
        Hola <strong style="color: #ffffff;">${escapeHtml(customerName)}</strong>,
      </p>
      <p style="margin: 0 0 16px 0;">
        Te confirmamos que la solicitud de encargo <strong>#${safeId}</strong> ha sido cancelada.
      </p>
      ${
        reason
          ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: #94a3b8;">
              Motivo: ${escapeHtml(reason)}
            </p>`
          : ''
      }
      <p style="margin: 0;">
        Si tienes cualquier duda o deseas plantear una nueva propuesta en el futuro, estamos a tu entera disposición.
      </p>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'SOLICITUD CANCELADA',
    title: `Solicitud #${safeId} cancelada`,
    contentHtml,
    contactInfo,
    previewText: `Actualización sobre tu solicitud #${safeId}: cancelada.`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: `Actualización sobre tu solicitud de encargo #${safeId} - ${contactInfo.storeName}`,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}
