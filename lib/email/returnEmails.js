/**
 * @file lib/email/returnEmails.js
 * Plantillas y Despachadores de Correo para el Proceso Completo de Devoluciones y Retornos.
 *
 * Sucesos cubiertos:
 * 1. return_requested: Solicitud de devolución registrada por el usuario (en revisión).
 * 2. return_approved: Devolución aprobada por el admin (incluye enlace de pago si el coste es del cliente).
 * 3. return_rejected: Devolución rechazada con motivo.
 * 4. return_label_ready: Etiqueta de Sendcloud disponible con enlace directo de descarga y tracking.
 * 5. return_received: Paquete de devolución recogido / recibido por la logística.
 * 6. return_refunded: Reembolso emitido con importe y plazo de 14 días.
 */

import {
  getResendClient,
  buildEmailLayoutHtml,
  getStoreContactInfo,
  escapeHtml,
  formatPriceEur,
  shouldSendEmailToUser,
} from './resend.js';
import { getReturnsPolicy } from '../settings/returnsPolicy.js';

/**
 * 1. Solicitud de Devolución Recibida (Acuse y puesta en revisión)
 */
export async function sendReturnRequestedEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  returnId,
  items = [],
  reason = '',
  locale = 'es-ES',
  uid = null,
}) {
  if (uid && !(await shouldSendEmailToUser(uid))) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const safeName = escapeHtml(customerName);
  const safeOrderId = escapeHtml(orderId);
  const safeReturnId = escapeHtml(returnId || `RET-${orderId}`);
  const safeReason = escapeHtml(reason || 'No especificado');

  const i18n = {
    'es-ES': {
      badge: 'DEVOLUCIÓN // SOLICITUD RECIBIDA',
      title: `Solicitud de devolución para el pedido #${safeOrderId}`,
      hello: `Hola <strong>${safeName}</strong>, hemos recibido tu solicitud de devolución para el pedido <strong>#${safeOrderId}</strong>.`,
      intro: `Tu solicitud (Ref: <strong>#${safeReturnId}</strong>) está siendo revisada por nuestro equipo para verificar los datos y las prendas. Te notificaremos en cuanto sea aprobada.`,
      reasonTitle: 'Motivo indicado:',
      itemsTitle: 'Prendas a devolver:',
      nextStepsTitle: '¿Qué ocurre ahora?',
      nextStepsText: 'Nuestro equipo validará la solicitud en un plazo habitual de 24-48 horas. Una vez aprobada, recibirás las instrucciones y la etiqueta de envío correspondiente para entregar el paquete.',
      viewBtn: 'Ver Estado en tu Cuenta',
      subject: `Solicitud de devolución recibida: Pedido #${orderId} - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'RETURN // REQUEST RECEIVED',
      title: `Return request for order #${safeOrderId}`,
      hello: `Hello <strong>${safeName}</strong>, we have received your return request for order <strong>#${safeOrderId}</strong>.`,
      intro: `Your request (Ref: <strong>#${safeReturnId}</strong>) is now being reviewed by our team. We will notify you as soon as it is approved.`,
      reasonTitle: 'Reason specified:',
      itemsTitle: 'Items to return:',
      nextStepsTitle: 'What happens next?',
      nextStepsText: 'Our team will review your request within 24-48 hours. Once approved, you will receive shipping instructions and the return label.',
      viewBtn: 'View Status in Your Account',
      subject: `Return request received: Order #${orderId} - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'RETOUR // DEMANDE REÇUE',
      title: `Demande de retour pour la commande #${safeOrderId}`,
      hello: `Bonjour <strong>${safeName}</strong>, nous avons bien reçu votre demande de retour pour la commande <strong>#${safeOrderId}</strong>.`,
      intro: `Votre demande (Réf : <strong>#${safeReturnId}</strong>) est en cours de révision par notre équipe. Nous vous avertirons dès validation.`,
      reasonTitle: 'Motif indiqué :',
      itemsTitle: 'Articles à retourner :',
      nextStepsTitle: 'Que se passe-t-il ensuite ?',
      nextStepsText: 'Notre équipe valide la demande sous 24-48h. Dès approbation, vous recevrez les instructions et votre étiquette de retour.',
      viewBtn: 'Voir le statut sur votre compte',
      subject: `Demande de retour reçue : Commande #${orderId} - ${contactInfo.storeName}`,
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];
  const userOrderUrl = `${contactInfo.siteUrl}/${locale}/account/orders/${orderId}`;

  let itemsHtml = '';
  if (Array.isArray(items) && items.length > 0) {
    itemsHtml = `
      <div style="margin: 18px 0; padding: 14px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
        <h4 style="margin: 0 0 10px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #94a3b8;">${copy.itemsTitle}</h4>
        <ul style="margin: 0; padding-left: 18px; color: #f1f5f9; font-size: 13px;">
          ${items.map(it => `<li>${escapeHtml(it.name || 'Prenda')} ${it.quantity ? `(x${it.quantity})` : ''} ${it.size ? `· Talla ${it.size}` : ''}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">${copy.hello}</p>
    <p style="margin: 0 0 16px 0; font-size: 14px; color: #cbd5e1; line-height: 1.6;">${copy.intro}</p>

    <div style="margin: 16px 0; padding: 14px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0; font-size: 13px; color: #94a3b8;">
        <strong style="color: #ffffff;">${copy.reasonTitle}</strong> ${safeReason}
      </p>
    </div>

    ${itemsHtml}

    <div style="margin: 18px 0; padding: 14px; background-color: #08101e; border-left: 3px solid #FF5E00; border-radius: 4px;">
      <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.05em;">${copy.nextStepsTitle}</p>
      <p style="margin: 0; font-size: 13px; color: #94a3b8; line-height: 1.5;">${copy.nextStepsText}</p>
    </div>

    <div style="margin: 26px 0 10px 0; text-align: center;">
      <a href="${userOrderUrl}" target="_blank" style="display: inline-block; padding: 12px 26px; background: linear-gradient(90deg, #FF5E00 0%, #FF7700 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 12px; border-radius: 8px; text-transform: uppercase; letter-spacing: 0.08em;">
        ${copy.viewBtn} &rarr;
      </a>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: `Solicitud de devolución registrada para el pedido #${orderId}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 2. Solicitud de Devolución Aprobada
 * Si los portes son a cargo del cliente, incluye botón para abonar la etiqueta.
 */
export async function sendReturnApprovedEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  returnId,
  returnCostPolicy = 'store',
  labelCost = 4.95,
  paymentUrl = '',
  locale = 'es-ES',
  uid = null,
}) {
  if (uid && !(await shouldSendEmailToUser(uid))) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const safeName = escapeHtml(customerName);
  const safeOrderId = escapeHtml(orderId);
  const isStorePayer = returnCostPolicy === 'store' || returnCostPolicy === 'free';
  const userOrderUrl = `${contactInfo.siteUrl}/${locale}/account/orders/${orderId}`;
  const checkoutUrl = paymentUrl || userOrderUrl;

  const i18n = {
    'es-ES': {
      badge: 'DEVOLUCIÓN // APROBADA',
      title: `Tu devolución del pedido #${safeOrderId} ha sido aprobada`,
      hello: `Hola <strong>${safeName}</strong>, nos complace informarte de que tu solicitud de devolución para el pedido <strong>#${safeOrderId}</strong> ha sido aprobada.`,
      storePayerNotice: 'Los gastos de envío de la devolución son asumidos por la tienda. En breve recibirás tu etiqueta de envío para imprimir y pegar en el paquete.',
      customerPayerNotice: `Conforme a nuestra política de devoluciones, los gastos de transporte de retorno corresponden al cliente (${formatPriceEur(labelCost)}). Ya puedes abonar la etiqueta de forma segura mediante tarjeta o Bizum para recibirla al instante.`,
      payBtn: `Abonar Etiqueta (${formatPriceEur(labelCost)})`,
      viewBtn: 'Ver Devolución en tu Cuenta',
      subject: `Devolución aprobada: Pedido #${orderId} - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'RETURN // APPROVED',
      title: `Your return for order #${safeOrderId} has been approved`,
      hello: `Hello <strong>${safeName}</strong>, we are pleased to inform you that your return request for order <strong>#${safeOrderId}</strong> has been approved.`,
      storePayerNotice: 'Return shipping costs are fully covered by the store. You will receive your prepaid shipping label shortly.',
      customerPayerNotice: `In accordance with our return policy, return shipping is paid by the customer (${formatPriceEur(labelCost)}). You can now pay for the label online to generate it immediately.`,
      payBtn: `Pay for Label (${formatPriceEur(labelCost)})`,
      viewBtn: 'View Return in Your Account',
      subject: `Return approved: Order #${orderId} - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'RETOUR // APPROUVÉ',
      title: `Votre retour pour la commande #${safeOrderId} a été approuvé`,
      hello: `Bonjour <strong>${safeName}</strong>, nous vous confirmons que votre demande de retour pour la commande <strong>#${safeOrderId}</strong> a été approuvée.`,
      storePayerNotice: 'Les frais de retour sont intégralement pris en charge par notre boutique. Votre étiquette d\'expédition vous sera envoyée d\'ici peu.',
      customerPayerNotice: `Conformément à nos conditions, les frais de port de retour sont à la charge du client (${formatPriceEur(labelCost)}). Vous pouvez désormais régler l'étiquette en ligne pour l'obtenir immédiatement.`,
      payBtn: `Régler l'étiquette (${formatPriceEur(labelCost)})`,
      viewBtn: 'Voir le retour sur votre compte',
      subject: `Retour approuvé : Commande #${orderId} - ${contactInfo.storeName}`,
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">${copy.hello}</p>

    <div style="margin: 20px 0; padding: 18px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0; font-size: 13px; color: #cbd5e1; line-height: 1.6;">
        ${isStorePayer ? copy.storePayerNotice : copy.customerPayerNotice}
      </p>
    </div>

    <div style="margin: 26px 0 10px 0; text-align: center;">
      ${
        !isStorePayer
          ? `
        <a href="${checkoutUrl}" target="_blank" style="display: inline-block; padding: 14px 30px; background: linear-gradient(90deg, #FF5E00 0%, #FF7700 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px; border-radius: 8px; text-transform: uppercase; letter-spacing: 0.08em; box-shadow: 0 4px 14px rgba(255, 94, 0, 0.3);">
          ${copy.payBtn} &rarr;
        </a>
        <div style="margin-top: 14px;">
          <a href="${userOrderUrl}" target="_blank" style="font-size: 12px; color: #94a3b8; text-decoration: underline;">
            ${copy.viewBtn}
          </a>
        </div>
      `
          : `
        <a href="${userOrderUrl}" target="_blank" style="display: inline-block; padding: 12px 26px; background: linear-gradient(90deg, #FF5E00 0%, #FF7700 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 12px; border-radius: 8px; text-transform: uppercase; letter-spacing: 0.08em;">
          ${copy.viewBtn} &rarr;
        </a>
      `
      }
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: `Devolución aprobada para el pedido #${orderId}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 3. Solicitud de Devolución Rechazada
 */
export async function sendReturnRejectedEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  returnId,
  reason = '',
  locale = 'es-ES',
  uid = null,
}) {
  if (uid && !(await shouldSendEmailToUser(uid))) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const safeName = escapeHtml(customerName);
  const safeOrderId = escapeHtml(orderId);
  const safeReason = escapeHtml(reason || 'No cumple las condiciones de devolución requeridas');

  const i18n = {
    'es-ES': {
      badge: 'DEVOLUCIÓN // DENEGADA',
      title: `Actualización sobre tu devolución del pedido #${safeOrderId}`,
      hello: `Hola <strong>${safeName}</strong>, lamentamos comunicarte que tras revisar tu solicitud de devolución para el pedido <strong>#${safeOrderId}</strong>, esta no ha podido ser admitida.`,
      reasonTitle: 'Motivo de la resolución:',
      legalHelp: `Si consideras que ha habido un error o deseas resolver cualquier duda sobre esta resolución, contacta directamente con nuestro equipo de soporte en <a href="mailto:${contactInfo.contactEmail}" style="color: #FF5E00; text-decoration: underline;">${contactInfo.contactEmail}</a>.`,
      viewBtn: 'Ver Detalles en tu Cuenta',
      subject: `Actualización sobre tu devolución: Pedido #${orderId} - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'RETURN // DECLINED',
      title: `Update on your return for order #${safeOrderId}`,
      hello: `Hello <strong>${safeName}</strong>, we regret to inform you that your return request for order <strong>#${safeOrderId}</strong> could not be approved.`,
      reasonTitle: 'Reason for denial:',
      legalHelp: `If you have questions or believe this decision was made in error, please contact our support team at <a href="mailto:${contactInfo.contactEmail}" style="color: #FF5E00; text-decoration: underline;">${contactInfo.contactEmail}</a>.`,
      viewBtn: 'View Details in Your Account',
      subject: `Update regarding your return: Order #${orderId} - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'RETOUR // REFUSÉ',
      title: `Mise à jour concernant votre retour : Commande #${safeOrderId}`,
      hello: `Bonjour <strong>${safeName}</strong>, nous regrettons de vous informer que votre demande de retour pour la commande <strong>#${safeOrderId}</strong> n'a pas pu être acceptée.`,
      reasonTitle: 'Motif du refus :',
      legalHelp: `Pour toute contestation ou question, vous pouvez contacter notre service client à <a href="mailto:${contactInfo.contactEmail}" style="color: #FF5E00; text-decoration: underline;">${contactInfo.contactEmail}</a>.`,
      viewBtn: 'Voir sur votre compte',
      subject: `Mise à jour de votre retour : Commande #${orderId} - ${contactInfo.storeName}`,
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];
  const userOrderUrl = `${contactInfo.siteUrl}/${locale}/account/orders/${orderId}`;

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">${copy.hello}</p>

    <div style="margin: 18px 0; padding: 16px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #ef4444; text-transform: uppercase;">${copy.reasonTitle}</p>
      <p style="margin: 0; font-size: 13px; color: #f1f5f9; line-height: 1.5;">${safeReason}</p>
    </div>

    <p style="margin: 16px 0; font-size: 13px; color: #94a3b8; line-height: 1.6;">${copy.legalHelp}</p>

    <div style="margin: 24px 0 10px 0; text-align: center;">
      <a href="${userOrderUrl}" target="_blank" style="display: inline-block; padding: 12px 26px; background: #1e293b; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 12px; border-radius: 8px; text-transform: uppercase;">
        ${copy.viewBtn} &rarr;
      </a>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: `Resolución sobre tu solicitud de devolución para el pedido #${orderId}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 4. Etiqueta de Devolución Disponible para Descarga (Sendcloud)
 */
export async function sendReturnLabelReadyEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  returnId,
  labelUrl,
  trackingNumber = null,
  trackingUrl = null,
  carrier = 'Sendcloud',
  returnAddress = '',
  returnDeadline = null,
  locale = 'es-ES',
  uid = null,
}) {
  if (uid && !(await shouldSendEmailToUser(uid))) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const safeName = escapeHtml(customerName);
  const safeOrderId = escapeHtml(orderId);
  const safeCarrier = escapeHtml(carrier || 'Sendcloud');
  const safeTracking = escapeHtml(trackingNumber || 'Generado');
  const safeAddress = escapeHtml(returnAddress || contactInfo.returnAddress || contactInfo.fullAddress || 'Almacén Central Madrid');

  const absoluteLabelUrl = labelUrl?.startsWith('http')
    ? labelUrl
    : `${contactInfo.siteUrl}${labelUrl || `/api/sendcloud/label/${returnId}`}`;

  const i18n = {
    'es-ES': {
      badge: 'ETIQUETA // LISTA PARA ENVIAR',
      title: `Tu etiqueta de devolución está lista (Pedido #${safeOrderId})`,
      hello: `Hola <strong>${safeName}</strong>, ya dispones de la etiqueta oficial de transporte para devolver las prendas de tu pedido <strong>#${safeOrderId}</strong>.`,
      instructionsTitle: 'Instrucciones para preparar el paquete:',
      inst1: 'Introduce las prendas en su embalaje original o en una caja protectora bien cerrada.',
      inst2: 'Descarga e imprime la etiqueta de devolución oficial que adjuntamos o enlazas a continuación.',
      inst3: 'Pega la etiqueta visible en el exterior del paquete sin tapar los códigos de barras.',
      inst4: `Deposita el paquete en cualquier punto de entrega de <strong>${safeCarrier}</strong> o espera la recogida según corresponda.`,
      carrierLabel: 'Transportista:',
      trackingLabel: 'Número de seguimiento:',
      destLabel: 'Destino de entrega:',
      downloadBtn: 'Descargar Etiqueta de Envío (PDF)',
      trackBtn: 'Seguimiento del Envío',
      subject: `Etiqueta de devolución lista: Pedido #${orderId} - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'LABEL // READY TO SHIP',
      title: `Your return label is ready (Order #${safeOrderId})`,
      hello: `Hello <strong>${safeName}</strong>, your official shipping return label for order <strong>#${safeOrderId}</strong> is now available.`,
      instructionsTitle: 'Packaging instructions:',
      inst1: 'Place the garments in their original packaging or a well-sealed protective box.',
      inst2: 'Download and print the official return label attached or linked below.',
      inst3: 'Attach the label clearly onto the package without covering the barcodes.',
      inst4: `Drop off the parcel at any <strong>${safeCarrier}</strong> drop point or await collection.`,
      carrierLabel: 'Carrier:',
      trackingLabel: 'Tracking number:',
      destLabel: 'Delivery destination:',
      downloadBtn: 'Download Return Label (PDF)',
      trackBtn: 'Track Return Parcel',
      subject: `Return label ready: Order #${orderId} - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'ÉTIQUETTE // PRÊTE POUR ENVOI',
      title: `Votre étiquette de retour est prête (Commande #${safeOrderId})`,
      hello: `Bonjour <strong>${safeName}</strong>, votre étiquette d'expédition officielle pour la commande <strong>#${safeOrderId}</strong> est prête.`,
      instructionsTitle: 'Instructions de préparation :',
      inst1: 'Emballez soigneusement les articles dans leur emballage d\'origine.',
      inst2: 'Téléchargez et imprimez l\'étiquette de retour ci-dessous.',
      inst3: 'Collez l\'étiquette sur le colis sans recouvrir le code-barres.',
      inst4: `Déposez le colis dans un point relais <strong>${safeCarrier}</strong>.`,
      carrierLabel: 'Transporteur :',
      trackingLabel: 'Numéro de suivi :',
      destLabel: 'Destination :',
      downloadBtn: 'Télécharger l\'étiquette (PDF)',
      trackBtn: 'Suivi du retour',
      subject: `Étiquette de retour disponible : Commande #${orderId} - ${contactInfo.storeName}`,
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">${copy.hello}</p>

    <div style="margin: 20px 0; text-align: center;">
      <a href="${absoluteLabelUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 14px 32px; background: linear-gradient(90deg, #FF5E00 0%, #FF7700 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 13px; border-radius: 8px; text-transform: uppercase; letter-spacing: 0.08em; box-shadow: 0 4px 14px rgba(255, 94, 0, 0.35);">
        ${copy.downloadBtn}
      </a>
    </div>

    <div style="margin: 20px 0; padding: 16px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; color: #cbd5e1;">
        <tr>
          <td style="padding: 6px 0; color: #94a3b8;">${copy.carrierLabel}</td>
          <td align="right" style="padding: 6px 0; color: #ffffff; font-weight: 700;">${safeCarrier}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #94a3b8;">${copy.trackingLabel}</td>
          <td align="right" style="padding: 6px 0; color: #FF5E00; font-weight: 700; font-family: monospace;">${safeTracking}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; color: #94a3b8;">${copy.destLabel}</td>
          <td align="right" style="padding: 6px 0; color: #cbd5e1;">${safeAddress}</td>
        </tr>
      </table>
    </div>

    <div style="margin: 20px 0; padding: 16px; background-color: #08101e; border-left: 3px solid #FF5E00; border-radius: 4px;">
      <p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.05em;">${copy.instructionsTitle}</p>
      <ol style="margin: 0; padding-left: 18px; font-size: 13px; color: #cbd5e1; line-height: 1.6;">
        <li>${copy.inst1}</li>
        <li>${copy.inst2}</li>
        <li>${copy.inst3}</li>
        <li>${copy.inst4}</li>
        <li><strong>Plazo límite de entrega:</strong> Dispones de <strong>5 días hábiles</strong> para depositar el paquete en el transportista. Transcurrido este plazo, la devolución se cerrará definitivamente.</li>
      </ol>
    </div>

    ${
      trackingUrl
        ? `
      <div style="margin-top: 20px; text-align: center;">
        <a href="${trackingUrl}" target="_blank" style="font-size: 12px; color: #94a3b8; text-decoration: underline;">
          ${copy.trackBtn} &rarr;
        </a>
      </div>
    `
        : ''
    }
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: `Etiqueta de devolución lista para el pedido #${orderId}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 5. Devolución Recibida / Recogida por la Logística
 */
export async function sendReturnReceivedEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  returnId,
  carrier = 'Sendcloud',
  trackingNumber = null,
  locale = 'es-ES',
  uid = null,
}) {
  if (uid && !(await shouldSendEmailToUser(uid))) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const safeName = escapeHtml(customerName);
  const safeOrderId = escapeHtml(orderId);
  const safeCarrier = escapeHtml(carrier || 'Sendcloud');

  const i18n = {
    'es-ES': {
      badge: 'DEVOLUCIÓN // PAQUETE RECIBIDO',
      title: `Paquete de devolución en camino (Pedido #${safeOrderId})`,
      hello: `Hola <strong>${safeName}</strong>, te confirmamos que la empresa de transporte (<strong>${safeCarrier}</strong>) ha recogido tu paquete de devolución para el pedido <strong>#${safeOrderId}</strong>.`,
      body: 'Una vez completada la inspección física en nuestro almacén o registrada la constancia del envío, emitiremos automáticamente el reembolso correspondiente a través de tu método original de pago.',
      timeframe: 'Plazo legal máximo de reembolso: 14 días naturales (habitualmente disponible entre 3 y 5 días laborables tras la confirmación de la pasarela).',
      subject: `Paquete de devolución recogido: Pedido #${orderId} - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'RETURN // PARCEL COLLECTED',
      title: `Return parcel on the way (Order #${safeOrderId})`,
      hello: `Hello <strong>${safeName}</strong>, we confirm that <strong>${safeCarrier}</strong> has collected your return package for order <strong>#${safeOrderId}</strong>.`,
      body: 'Your refund will be automatically triggered to your original payment method once the handover is verified.',
      timeframe: 'Statutory refund timeframe: max 14 calendar days (usually processed in 3-5 business days).',
      subject: `Return package picked up: Order #${orderId} - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'RETOUR // COLIS PRIS EN CHARGE',
      title: `Colis de retour pris en charge (Commande #${safeOrderId})`,
      hello: `Bonjour <strong>${safeName}</strong>, nous vous confirmons que <strong>${safeCarrier}</strong> a pris en charge votre colis de retour pour la commande <strong>#${safeOrderId}</strong>.`,
      body: 'Le remboursement sera déclenché automatiquement sur votre moyen de paiement initial dès réception.',
      timeframe: 'Délai légal maximum : 14 jours calendaires (généralement 3 à 5 jours ouvrés).',
      subject: `Colis de retour pris en charge : Commande #${orderId} - ${contactInfo.storeName}`,
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">${copy.hello}</p>

    <div style="margin: 18px 0; padding: 16px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">${copy.body}</p>
      <p style="margin: 0; font-size: 12px; color: #10b981; line-height: 1.5;">${copy.timeframe}</p>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: `Paquete de devolución en curso para el pedido #${orderId}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 6. Reembolso Procesado con Éxito (Stripe)
 */
export async function sendReturnRefundedEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  returnId,
  refundAmount = 0,
  locale = 'es-ES',
  uid = null,
}) {
  if (uid && !(await shouldSendEmailToUser(uid))) {
    return { sent: false, reason: 'user_disabled_notifications' };
  }

  const { resend, fromEmail } = getResendClient();
  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const safeName = escapeHtml(customerName);
  const safeOrderId = escapeHtml(orderId);
  const formattedAmount = formatPriceEur(refundAmount);
  const userOrderUrl = `${contactInfo.siteUrl}/${locale}/account/orders/${orderId}`;

  const i18n = {
    'es-ES': {
      badge: 'REEMBOLSO // COMPLETADO',
      title: `Reembolso completado para el pedido #${safeOrderId}`,
      hello: `Hola <strong>${safeName}</strong>, te confirmamos que se ha procesado con éxito el reembolso de tu devolución por importe de <strong>${formattedAmount}</strong>.`,
      notice: 'La cantidad ha sido reembolsada a través del mismo método de pago utilizado en la compra (Stripe). De acuerdo con los plazos bancarios, lo verás reflejado en tu cuenta en un plazo de 3 a 5 días laborables (máximo legal de 14 días naturales).',
      amountLabel: 'Importe reintegrado:',
      viewBtn: 'Ver Pedido en tu Cuenta',
      subject: `Reembolso completado: Pedido #${orderId} - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'REFUND // COMPLETED',
      title: `Refund completed for order #${safeOrderId}`,
      hello: `Hello <strong>${safeName}</strong>, your return refund of <strong>${formattedAmount}</strong> has been successfully processed.`,
      notice: 'The refund has been issued to your original payment method (Stripe). Depending on your bank, it should reflect on your statement within 3 to 5 business days (statutory maximum 14 calendar days).',
      amountLabel: 'Refunded amount:',
      viewBtn: 'View Order in Your Account',
      subject: `Refund completed: Order #${orderId} - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'REMBOURSEMENT // TERMINÉ',
      title: `Remboursement effectué pour la commande #${safeOrderId}`,
      hello: `Bonjour <strong>${safeName}</strong>, le remboursement de votre retour d'un montant de <strong>${formattedAmount}</strong> a été traité avec succès.`,
      notice: 'Le montant a été crédité sur votre moyen de paiement d\'origine (Stripe). Vous le constaterez sur votre relevé sous 3 à 5 jours ouvrés (délai légal maximum 14 jours calendaires).',
      amountLabel: 'Montant remboursé :',
      viewBtn: 'Voir sur votre compte',
      subject: `Remboursement effectué : Commande #${orderId} - ${contactInfo.storeName}`,
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">${copy.hello}</p>

    <div style="margin: 20px 0; padding: 18px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #94a3b8;">
        ${copy.amountLabel} <strong style="color: #10b981; font-size: 18px;">${formattedAmount}</strong>
      </p>
      <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">${copy.notice}</p>
    </div>

    <div style="margin: 24px 0 10px 0; text-align: center;">
      <a href="${userOrderUrl}" target="_blank" style="display: inline-block; padding: 12px 26px; background: linear-gradient(90deg, #FF5E00 0%, #FF7700 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 12px; border-radius: 8px; text-transform: uppercase;">
        ${copy.viewBtn} &rarr;
      </a>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: `Reembolso de ${formattedAmount} completado para el pedido #${orderId}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}

/**
 * 7. Notificación al Administrador: Devolución Iniciada por Cliente
 */
export async function sendReturnRequestedAdminNotification({
  orderId,
  userOrderNumber,
  customerName = 'Cliente',
  customerEmail = '',
  returnId,
  items = [],
  reason = '',
  trackingNumber = null,
  labelUrl = null,
  carrier = 'Sendcloud',
  returnDeadline = null,
  locale = 'es-ES',
}) {
  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();
  const recipientAdminEmail = contactInfo.contactEmail;

  if (!recipientAdminEmail || !String(recipientAdminEmail).includes('@')) {
    return { sent: false, reason: 'missing_admin_email' };
  }

  const safeOrderId = escapeHtml(userOrderNumber || orderId);
  const safeCustomer = escapeHtml(customerName);
  const safeEmail = escapeHtml(customerEmail);
  const safeReason = escapeHtml(reason || 'No especificado');
  const safeTracking = escapeHtml(trackingNumber || 'Generado');
  const safeCarrier = escapeHtml(carrier || 'Sendcloud');

  const deadlineFormatted = returnDeadline
    ? new Date(returnDeadline).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : '5 días hábiles';

  const adminReturnUrl = `${contactInfo.siteUrl}/${locale}/admin/returns`;

  let itemsHtml = '';
  if (Array.isArray(items) && items.length > 0) {
    itemsHtml = `
      <div style="margin: 18px 0; padding: 14px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
        <h4 style="margin: 0 0 10px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #94a3b8;">Prendas a devolver:</h4>
        <ul style="margin: 0; padding-left: 18px; color: #f1f5f9; font-size: 13px;">
          ${items.map(it => `<li>${escapeHtml(it.name || 'Prenda')} ${it.quantity ? `(x${it.quantity})` : ''} ${it.size ? `· Talla ${it.size}` : ''}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  const contentHtml = `
    <p style="margin: 0 0 14px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">
      El cliente <strong>${safeCustomer}</strong> (${safeEmail}) ha iniciado el proceso de devolución para el pedido <strong>#${safeOrderId}</strong>.
    </p>

    <div style="margin: 16px 0; padding: 14px; background: #07090E; border: 1px solid #1f2937; border-radius: 8px; font-size: 13px; color: #cbd5e1; line-height: 1.6;">
      <p style="margin: 0 0 6px 0;"><strong>Ref. Devolución:</strong> ${escapeHtml(returnId)}</p>
      <p style="margin: 0 0 6px 0;"><strong>Motivo:</strong> ${safeReason}</p>
      <p style="margin: 0 0 6px 0;"><strong>Transportista:</strong> ${safeCarrier} (Tracking: ${safeTracking})</p>
      <p style="margin: 0;"><strong>Plazo límite de entrega (5 días hábiles):</strong> hasta el ${escapeHtml(deadlineFormatted)}</p>
    </div>

    ${itemsHtml}

    <p style="margin: 14px 0; font-size: 13px; color: #94a3b8; line-height: 1.6;">
      La etiqueta oficial de transporte ha sido emitida al cliente. Si el cliente no deposita el paquete en el transportista en el plazo establecido de 5 días hábiles, la devolución quedará anulada automáticamente.
    </p>

    <div style="margin: 24px 0 10px 0; text-align: center;">
      <a href="${adminReturnUrl}" target="_blank" style="display: inline-block; padding: 12px 28px; background: #FF5E00; color: #000000; text-decoration: none; font-weight: 800; font-size: 12px; border-radius: 8px; text-transform: uppercase;">
        Ver en Panel de Devoluciones &rarr;
      </a>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'ADMIN // DEVOLUCIÓN EN PROCESO',
    title: `Devolución iniciada: Pedido #${safeOrderId}`,
    contentHtml,
    contactInfo,
    previewText: `Nueva devolución iniciada para el pedido #${orderId} por ${customerName}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [recipientAdminEmail],
    subject: `[ADMIN] Devolución en proceso: Pedido #${orderId} (${customerName})`,
    html,
  });

  return { sent: true, id: response?.data?.id || null };
}
