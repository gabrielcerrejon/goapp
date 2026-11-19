/**
 * @file lib/email/resend.js
 * Conector Oficial de Correo Transaccional mediante Resend para PURO RESET.
 *
 * REGLAS DE ARQUITECTURA & INTEGRACIÓN DE PLANTILLAS:
 * - Valida RESEND_API_KEY y RESEND_FROM_EMAIL mediante requireResendEnv() (Fail-Fast Env Guard).
 * - Remitente por defecto desde noreply oficial: "PuroReset <noreply@puroreset.com>".
 * - Carga e interpola las plantillas oficiales de 'correos/' mediante Handlebars:
 *     1. 'bienvenida.html' (Alta y bienvenida de usuario).
 *     2. 'confirmacion-pedido.html' (Confirmación de pedido para el cliente con enlace a estado).
 *     3. 'pedido-entregado-resena.html' (Entrega y solicitud de valoración con estrellas).
 *     4. 'admin-nuevo-pedido.html' (Notificación interna para administradores con picking y balance).
 * - Estética oficial de lujo streetwear adaptativa (PC 860px y móvil <680px).
 * - Asistencia y soporte al cliente explícito: "La asistencia se puede hacer por teléfono al ... o por correo electrónico a ...",
 *   donde el email y teléfono proceden dinámicamente de store_config en Firestore (o fallback de configuración).
 * - Master dispatcher `call_email` para disparo unificado de sucesos.
 */

import { Resend } from 'resend';
import fs from 'fs';
import path from 'path';
import Handlebars from 'handlebars';
import { requireResendEnv } from '../config/env.js';
import storeConfig from '../../config/store.config.js';
import { getReturnsPolicy } from '../settings/returnsPolicy.js';
import { getCarrierTrackingUrl, isUnstampedPost } from '../shipping/sendcloud.js';

let resendInstance = null;
let cachedApiKey = null;
const templateCache = new Map();

/**
 * Obtiene el cliente de Resend validando las credenciales en process.env.
 */
export function getResendClient() {
  const { apiKey, fromEmail } = requireResendEnv();

  if (!resendInstance || cachedApiKey !== apiKey) {
    resendInstance = new Resend(apiKey);
    cachedApiKey = apiKey;
  }

  return { resend: resendInstance, fromEmail };
}

/**
 * Resuelve y normaliza direcciones de imágenes para asegurar compatibilidad total con Google
 * (Google Drive, Google Cloud Storage, Firebase Storage) y clientes de correo (Gmail, Outlook).
 *
 * - Si es un enlace compartido de Google Drive (/file/d/ID/view o open?id=ID), lo convierte a
 *   `https://lh3.googleusercontent.com/d/ID` para servir los bytes directos de la imagen.
 * - Si es una ruta relativa (/brand/...), le antepone la URL base del sitio web.
 * - Si está vacío o es inválido, retorna el fallback oficial de alta resolución.
 */
export function resolveGoogleImageUrl(url, fallbackUrl, siteUrl = 'https://puroreset-ty.vercel.app') {
  const safeSite = (siteUrl || 'https://puroreset-ty.vercel.app').replace(/\/$/, '');
  const safeFallback = fallbackUrl || `${safeSite}/brand/puro-reset-logo.png`;

  if (!url || typeof url !== 'string' || !url.trim()) {
    return safeFallback;
  }

  const trimmed = url.trim();

  // 1. Detección y transformación de enlaces de Google Drive compartidos
  if (trimmed.includes('drive.google.com')) {
    const fileIdMatch =
      trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (fileIdMatch && fileIdMatch[1]) {
      return `https://lh3.googleusercontent.com/d/${fileIdMatch[1]}`;
    }
  }

  // 2. Si ya es una dirección de Google User Content (lh3.googleusercontent.com), Firebase o Cloud Storage
  if (
    trimmed.startsWith('https://lh3.googleusercontent.com') ||
    trimmed.startsWith('https://storage.googleapis.com') ||
    trimmed.startsWith('https://firebasestorage.googleapis.com')
  ) {
    return trimmed;
  }

  // 3. Si es una URL absoluta https:// o http://
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  // 4. Si es una ruta relativa local (/brand/..., /images/...)
  if (trimmed.startsWith('/')) {
    return `${safeSite}${trimmed}`;
  }

  return `${safeSite}/${trimmed}`;
}

/**
 * Comprueba si un usuario tiene activada la preferencia de notificaciones por email.
 * Si no está definida, por defecto es true. Si es false explícito, se bloquea el envío.
 */
export async function shouldSendEmailToUser(uid) {
  if (!uid || uid === 'guest') return true;
  try {
    let adminDB;
    try {
      const mod = await import('../firebase/admin.js');
      adminDB = mod?.adminDB;
    } catch {
      const mod = await import('@/lib/firebase/admin');
      adminDB = mod?.adminDB;
    }
    if (!adminDB) return true;
    const snap = await adminDB.collection('users').doc(String(uid)).get();
    if (!snap.exists) return true;
    const data = snap.data() || {};
    // Si notificaciones_email está explícitamente desactivado, no enviar
    if (data.notificaciones_email === false) return false;
    if (data.preferences?.notificaciones_email === false) return false;
    if (data.preferences?.notifications === false) return false;
    return true;
  } catch (err) {
    console.warn('[shouldSendEmailToUser] Error checking user preferences:', err?.message);
    return true;
  }
}

/**
 * Obtiene los datos de contacto y nombre de la tienda dinámicamente desde Firestore
 * (o fallback a storeConfig).
 */
export async function getStoreContactInfo() {
  const defaultSiteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://puroreset-ty.vercel.app';
  const defaultLogo = resolveGoogleImageUrl(
    storeConfig.logoUrl,
    `${defaultSiteUrl}/brand/puro-reset-logo.png`,
    defaultSiteUrl
  );

  try {
    let adminDB;
    try {
      const mod = await import('../firebase/admin.js');
      adminDB = mod?.adminDB;
    } catch {
      const mod = await import('@/lib/firebase/admin');
      adminDB = mod?.adminDB;
    }
    if (adminDB) {
      const snap = await adminDB.collection('settings').doc('store_config').get();
      if (snap.exists) {
        const data = snap.data() || {};
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://puroreset-ty.vercel.app';
        return {
          storeName: data.storeName || storeConfig.storeName || 'Puro Reset',
          legalName: data.legalName || storeConfig.legalName || 'SILVIA DE VEGA ARRIAGA',
          cif: data.cif || storeConfig.cif || '50898353C',
          fiscalAddress: data.fiscalAddress || storeConfig.fiscalAddress || '',
          returnAddress: data.returnAddress || storeConfig.returnAddress || '',
          withdrawalDays: data.withdrawalDays || data.returnsPolicy?.withdrawalDays || storeConfig.withdrawalDays || 14,
          refundTimeframeDays: data.refundTimeframeDays || data.returnsPolicy?.refundTimeframeDays || storeConfig.refundTimeframeDays || 14,
          deliveryTimeframe: data.deliveryTimeframe || storeConfig.deliveryTimeframe || '24-48 horas laborables',
          contactEmail: data.legalEmail || data.contactEmail || storeConfig.legalEmail || 'info@puroreset.com',
          contactPhone: data.contactPhone !== undefined ? String(data.contactPhone).trim() : (storeConfig.contactPhone || ''),
          socialMedia: data.socialMedia || storeConfig.socialMedia || { instagram: 'puroreset.atelier' },
          logoUrl: resolveGoogleImageUrl(
            data.logoUrl || storeConfig.logoUrl,
            `${siteUrl}/brand/puro-reset-logo.png`,
            siteUrl
          ),
          siteUrl,
        };
      }
    }
  } catch {
    // Si no está disponible adminDB o corre en cliente, usamos storeConfig
  }

  return {
    storeName: storeConfig.storeName || 'Puro Reset',
    legalName: storeConfig.legalName || 'SILVIA DE VEGA ARRIAGA',
    cif: storeConfig.cif || '50898353C',
    fiscalAddress: storeConfig.fiscalAddress || '',
    returnAddress: storeConfig.returnAddress || '',
    withdrawalDays: storeConfig.withdrawalDays || 14,
    refundTimeframeDays: storeConfig.refundTimeframeDays || 14,
    deliveryTimeframe: storeConfig.deliveryTimeframe || '24-48 horas laborables',
    contactEmail: storeConfig.legalEmail || storeConfig.contactEmail || 'info@puroreset.com',
    contactPhone: storeConfig.contactPhone || '',
    socialMedia: storeConfig.socialMedia || { instagram: 'puroreset.atelier' },
    logoUrl: defaultLogo,
    siteUrl: defaultSiteUrl,
  };
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatPriceEur(amount) {
  if (amount === undefined || amount === null || amount === '') return '0.00 €';
  const num = Number(amount);
  if (isNaN(num)) return '0.00 €';

  // Los importes monetarios del sistema (pedidos, subtotal, envío, total, prendas y reembolsos)
  // se gestionan internamente en CÉNTIMOS (ej. 7504 céntimos -> 75.04 €; 3500 -> 35.00 €; 399 -> 3.99 €).
  // Si viniera un valor ya decimalizado en euros (ej. 75.04), se formatea directo.
  const isAlreadyDecimalEuro = !Number.isInteger(num);
  const euros = isAlreadyDecimalEuro ? num : num / 100;
  return `${euros.toFixed(2)} €`;
}

export function formatAddressString(addr) {
  if (!addr) return 'Recogida en Atelier / Punto de entrega';
  if (typeof addr === 'string') return addr;
  const parts = [];
  if (addr.pointName) parts.push(addr.pointName);
  const street = addr.street || addr.address || addr.pointAddress;
  if (street) parts.push(street);
  const pc = addr.postalCode || addr.pointPostalCode || addr.zip;
  const city = addr.city || addr.pointCity;
  if (pc || city) parts.push([pc, city].filter(Boolean).join(' '));
  const province = addr.province || addr.state;
  if (province) parts.push(province);
  const country = addr.country || 'España';
  if (country) parts.push(country);
  return parts.filter(Boolean).join(', ') || 'Dirección no especificada';
}

/**
 * Carga el contenido fuente de una plantilla HTML desde 'correos/' con caché en memoria.
 */
function getTemplateSource(templateFileName) {
  if (templateCache.has(templateFileName)) {
    return templateCache.get(templateFileName);
  }

  const candidatePaths = [
    path.join(process.cwd(), 'correos', templateFileName),
    path.join(process.cwd(), 'correos', 'correos', templateFileName),
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      const content = fs.readFileSync(candidate, 'utf8');
      templateCache.set(templateFileName, content);
      return content;
    }
  }

  throw new Error(`[email/resend] No se encontró la plantilla '${templateFileName}' en 'correos/'.`);
}

/**
 * Renderiza una plantilla de correo transaccional compilándola con Handlebars.
 */
export function renderEmailTemplate(templateFileName, data = {}) {
  const source = getTemplateSource(templateFileName);
  const compiled = Handlebars.compile(source, { noEscape: false });
  return compiled(data);
}

/**
 * Plantilla base de compatibilidad (layout auxiliar).
 */
export function buildEmailLayoutHtml({
  badge = 'NOTIFICACIÓN OFICIAL',
  title = '',
  contentHtml = '',
  contactInfo,
  previewText = '',
}) {
  const storeName = escapeHtml(contactInfo?.storeName || 'Puro Reset');
  const contactEmail = escapeHtml(contactInfo?.contactEmail || 'info@puroreset.com');
  const contactPhone = escapeHtml(contactInfo?.contactPhone || '+34 910 000 000');
  const showFootprint = contactInfo?.showParentProjectFootprint !== false && contactInfo?.showByNoxa !== false;
  const siteUrl = contactInfo?.siteUrl || 'https://puroreset-ty.vercel.app';
  const logoUrl = resolveGoogleImageUrl(
    contactInfo?.logoUrl,
    `${siteUrl}/brand/puro-reset-emblem.webp`,
    siteUrl
  );

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark light">
  <meta name="supported-color-schemes" content="dark light">
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin:0; padding:0; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { border:0; height:auto; line-height:100%; outline:none; text-decoration:none; }
    @media only screen and (max-width: 620px) {
      .container-table { width: 100% !important; padding: 12px !important; }
      .content-cell { padding: 22px 18px !important; }
      .header-logo { max-height: 36px !important; }
      .hero-title { font-size: 22px !important; line-height: 1.25 !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 32px 0; background-color: #06090e; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  ${
    previewText
      ? `<div style="display:none; font-size:1px; color:#06090e; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden;">
          ${escapeHtml(previewText)}
        </div>`
      : ''
  }

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #06090e; width: 100%;">
    <tr>
      <td align="center" style="padding: 0 12px;">
        <table role="presentation" class="container-table" width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; margin: 0 auto;">
          <tr>
            <td style="height: 4px; background: linear-gradient(90deg, #FF5E00 0%, #FFC000 100%); border-top-left-radius: 12px; border-top-right-radius: 12px;"></td>
          </tr>
          <tr>
            <td align="center" style="background-color: #0d121e; padding: 28px 24px 20px 24px; border-left: 1px solid #1a2235; border-right: 1px solid #1a2235;">
              <a href="${siteUrl}" target="_blank" style="text-decoration: none; display: inline-block;">
                <img
                  src="${logoUrl}"
                  alt="${storeName}"
                  class="header-logo"
                  width="180"
                  style="display: block; width: 180px; max-height: 44px; object-fit: contain; margin: 0 auto;"
                />
              </a>
              <p style="margin: 10px 0 0 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 10px; font-weight: 800; letter-spacing: 0.18em; text-transform: uppercase; color: #FF5E00;">
                ${showFootprint ? 'CURATED STREETWEAR · BY NOXA' : 'CURATED STREETWEAR // PURO RESET'}
              </p>
            </td>
          </tr>
          <tr>
            <td class="content-cell" style="background-color: #0f1626; padding: 32px 30px; border-left: 1px solid #1a2235; border-right: 1px solid #1a2235; color: #f1f5f9;">
              ${
                badge
                  ? `
                <div style="margin-bottom: 16px;">
                  <span style="display: inline-block; padding: 5px 12px; background-color: rgba(255, 94, 0, 0.12); border: 1px solid rgba(255, 94, 0, 0.35); border-radius: 9999px; font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #FF5E00;">
                    ${escapeHtml(badge)}
                  </span>
                </div>
              `
                  : ''
              }

              ${
                title
                  ? `<h1 class="hero-title" style="margin: 0 0 16px 0; font-size: 24px; font-weight: 800; line-height: 1.3; color: #ffffff; letter-spacing: -0.02em;">${escapeHtml(
                      title
                    )}</h1>`
                  : ''
              }

              <div style="font-size: 14px; line-height: 1.65; color: #cbd5e1;">
                ${contentHtml}
              </div>

              <!-- Bloque Oficial de Asistencia y Atención al Cliente -->
              <div style="margin-top: 32px; padding: 20px; background-color: #090e1a; border: 1px solid #1e293b; border-radius: 10px; text-align: left;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding-bottom: 8px;">
                      <span style="display: inline-block; width: 8px; height: 8px; background-color: #FF5E00; border-radius: 50%; margin-right: 8px; vertical-align: middle;"></span>
                      <span style="font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #FF5E00; vertical-align: middle;">
                        Atención y Asistencia al Cliente
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; line-height: 1.6; color: #94a3b8;">
                      ¿Tienes alguna duda sobre tu cuenta, pedido o necesitas realizar cualquier gestión? Nuestro equipo está a tu entera disposición.
                      <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #182236; font-size: 13px; color: #f1f5f9;">
                        La asistencia se puede hacer por teléfono al
                        <strong style="color: #FFC000;"><a href="tel:${contactPhone}" style="color: #FFC000; text-decoration: none;">${contactPhone}</a></strong>
                        o por correo electrónico a
                        <strong style="color: #FF5E00;"><a href="mailto:${contactEmail}" style="color: #FF5E00; text-decoration: underline;">${contactEmail}</a></strong>.
                      </div>
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color: #0a0e17; padding: 24px; text-align: center; border-left: 1px solid #1a2235; border-right: 1px solid #1a2235; border-bottom: 1px solid #1a2235; border-bottom-left-radius: 12px; border-bottom-right-radius: 12px;">
              <p style="margin: 0 0 8px 0; font-size: 11px; color: #64748b; line-height: 1.5;">
                Este es un mensaje transaccional enviado de forma automática desde un remitente no atendido (<strong style="color: #94a3b8;">noreply</strong>). Por favor, para comunicarte con nosotros utiliza los canales oficiales de contacto indicados arriba.
              </p>
              <p style="margin: 0; font-size: 11px; color: #475569;">
                &copy; ${new Date().getFullYear()} ${storeName} &middot; Streetwear &amp; Performance Gear &middot;
                <a href="${siteUrl}/privacy" target="_blank" style="color: #64748b; text-decoration: underline;">Privacidad</a> &middot;
                <a href="${siteUrl}/terms" target="_blank" style="color: #64748b; text-decoration: underline;">Términos</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

/**
 * 1. Envía el correo de bienvenida al registrarse por primera vez (alta de usuario).
 *    Utiliza la plantilla oficial 'bienvenida.html' con diseño adaptativo e inline SVG.
 */
export async function sendWelcomeEmail({
  toEmail,
  customerName = 'Usuario',
  locale = 'es-ES',
  memberId = null,
  welcomeDiscountCode = null,
}) {
  const { resend, fromEmail } = getResendClient();

  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  let effectiveWelcomeCode = welcomeDiscountCode !== undefined ? welcomeDiscountCode : null;
  let effectiveWelcomePercentage = null;

  if (effectiveWelcomeCode === null) {
    try {
      let adminDB;
      try {
        const mod = await import('@/lib/firebase/admin');
        adminDB = mod?.adminDB;
      } catch {}
      if (adminDB) {
        const snap = await adminDB.collection('promotions').doc('first_order_discount').get();
        if (snap.exists) {
          const fo = snap.data();
          if (fo.enabled === true && fo.active !== false && fo.code) {
            effectiveWelcomeCode = String(fo.code).trim().toUpperCase();
            effectiveWelcomePercentage = Number(fo.percentage || 10);
          }
        }
      }
    } catch {}
  }

  const contactInfo = await getStoreContactInfo();
  const policy = getReturnsPolicy(contactInfo);
  const safeName = String(customerName || 'Usuario').trim();
  const safeEmail = String(toEmail).trim();
  const siteUrl = contactInfo.siteUrl.replace(/\/$/, '');

  const resolvedMemberId =
    memberId ||
    `PR-MEM-${new Date().getFullYear()}-${safeEmail.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;

  const registrationDate = new Date().toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const logoUrl = resolveGoogleImageUrl(
    contactInfo.logoUrl,
    `${siteUrl}/brand/puro-reset-logo.png`,
    siteUrl
  );
  const pantherUrl = resolveGoogleImageUrl(null, `${siteUrl}/brand/pantera-mascota.png`, siteUrl);
  const conjuntoUrl = resolveGoogleImageUrl(null, `${siteUrl}/brand/logo-conjunto.jpeg`, siteUrl);
  const noxaLogoUrl = resolveGoogleImageUrl(null, `${siteUrl}/brand/noxa-logo-orange.png`, siteUrl);

  const templateData = {
    store_name: contactInfo.storeName,
    logo_url: logoUrl,
    panther_url: pantherUrl,
    conjunto_url: conjuntoUrl,
    noxa_logo_url: noxaLogoUrl,
    nike_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/nike.png`, siteUrl),
    adidas_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/adidas.png`, siteUrl),
    puma_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/puma.png`, siteUrl),
    converse_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/converse.png`, siteUrl),
    lacoste_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/lacoste.png`, siteUrl),
    under_armour_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/under-armour.png`, siteUrl),
    noxa_brand_logo_url: resolveGoogleImageUrl(null, `${siteUrl}/brand/brands/noxa.png`, siteUrl),
    customer_name: safeName,
    customer_email: safeEmail,
    member_id: resolvedMemberId,
    registration_date: registrationDate,
    welcome_discount_code: effectiveWelcomeCode || '',
    welcome_discount_percentage: effectiveWelcomePercentage || '',
    shop_url: `${siteUrl}/${locale}`,
    catalog_url: `${siteUrl}/${locale}/products`,
    brands_url: `${siteUrl}/${locale}/brands`,
    noxa_url: `${siteUrl}/${locale}/marcas/noxa`,
    account_url: `${siteUrl}/${locale}/account/profile`,
    support_url: `${siteUrl}/${locale}/contacto`,
    privacy_url: `${siteUrl}/${locale}/privacy`,
    unsubscribe_url: `${siteUrl}/${locale}/unsubscribe?email=${encodeURIComponent(safeEmail)}`,
    contact_email: contactInfo.contactEmail,
    contact_phone: contactInfo.contactPhone,
  };

  const html = renderEmailTemplate('bienvenida.html', templateData);

  const response = await resend.emails.send({
    from: fromEmail,
    to: [safeEmail],
    subject: {
      'en-US': `Welcome to ${contactInfo.storeName}! Your account is active`,
      'fr-FR': `Bienvenue chez ${contactInfo.storeName} ! Votre compte est activé`,
      'es-ES': `¡Bienvenido a ${contactInfo.storeName}! Tu cuenta ha sido activada`,
    }[locale] || `¡Bienvenido a ${contactInfo.storeName}! Tu cuenta ha sido activada`,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar email de bienvenida: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 2. Envía el correo de confirmación cuando un usuario hace un pedido ("pedido recibido").
 *    Utiliza la plantilla oficial 'confirmacion-pedido.html' con diseño adaptativo,
 *    desglose financiero, desglose de prendas y enlace directo a su estado.
 */
export async function sendOrderConfirmationEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  items = [],
  subtotal = 0,
  shippingCost = 0,
  discount = 0,
  paymentFee = 0,
  total = 0,
  shippingInfo = null,
  shippingAddress = null,
  paymentMethod = null,
  paymentStatus = null,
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
  const safeName = String(customerName || 'Cliente').trim();
  const rawOrderId = String(orderId || 'S/R').trim();
  const formattedOrderNumber = rawOrderId.startsWith('#') ? rawOrderId : `#${rawOrderId}`;
  const cleanOrderId = rawOrderId.replace(/^#/, '');

  const siteUrl = contactInfo.siteUrl.replace(/\/$/, '');
  const orderUrl = `${siteUrl}/${locale}/account/orders?orderId=${encodeURIComponent(cleanOrderId)}`;

  const orderDate = new Date().toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const resolvedCarrier = shippingInfo?.carrier || 'InPost / Sendcloud';
  const resolvedMethod =
    shippingInfo?.shippingMethod ||
    (shippingInfo?.pickupPoint ? 'Locker / Punto Pack 24/7' : 'Entrega a Domicilio');

  const resolvedAddress = formatAddressString(
    shippingAddress || shippingInfo?.shippingAddress || shippingInfo?.pickupPoint
  );

  const logoUrl = resolveGoogleImageUrl(
    contactInfo.logoUrl,
    `${siteUrl}/brand/puro-reset-logo.png`,
    siteUrl
  );
  const pantherUrl = resolveGoogleImageUrl(null, `${siteUrl}/brand/pantera-mascota.png`, siteUrl);
  const conjuntoFallback = `${siteUrl}/brand/logo-conjunto.jpeg`;

  const mappedItems = (items || []).map((item) => {
    const qty = Number(item.quantity || 1);
    const unitPrice = Number(item.price || 0);
    const lineTotal = unitPrice * qty;
    const rawImage = item.imageUrl || item.image_url || item.image || item.images?.[0] || null;
    return {
      name: item.name || item.title || 'Prenda Puro Reset',
      brand: item.brand || 'PURO RESET',
      sku: item.sku || item.variantId || item.id || '',
      size: item.size || 'Única',
      quantity: qty,
      price: formatPriceEur(lineTotal),
      unit_price: formatPriceEur(unitPrice),
      image_url: resolveGoogleImageUrl(rawImage, conjuntoFallback, siteUrl),
    };
  });

  const templateData = {
    store_name: contactInfo.storeName,
    logo_url: logoUrl,
    panther_url: pantherUrl,
    order_number: formattedOrderNumber,
    order_url: orderUrl,
    shop_url: `${siteUrl}/${locale}`,
    customer_name: safeName,
    customer_email: String(toEmail).trim(),
    order_date: orderDate,
    payment_method: paymentMethod || 'Tarjeta (Stripe)',
    payment_status: paymentStatus || 'PAGADO / AUTORIZADO',
    estimated_delivery: '24 - 48 Horas',
    carrier: resolvedCarrier,
    shipping_method: resolvedMethod,
    shipping_address: resolvedAddress,
    tracking_number: shippingInfo?.trackingNumber || null,
    tracking_url: shippingInfo?.trackingUrl || null,
    items: mappedItems,
    subtotal: formatPriceEur(subtotal),
    shipping_cost: Number(shippingCost) === 0 ? 'GRATUITO' : formatPriceEur(shippingCost),
    discount_amount: Number(discount) > 0 ? formatPriceEur(discount) : null,
    tax_included: 'IVA incluido (21%)',
    total_amount: formatPriceEur(total),
    support_url: `${siteUrl}/${locale}/contacto`,
    contact_email: contactInfo.contactEmail,
    contact_phone: contactInfo.contactPhone,
  };

  const html = renderEmailTemplate('confirmacion-pedido.html', templateData);

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: {
      'en-US': `We received your order #${cleanOrderId} - ${contactInfo.storeName}`,
      'fr-FR': `Nous avons bien reçu votre commande #${cleanOrderId} - ${contactInfo.storeName}`,
      'es-ES': `Hemos recibido tu pedido #${cleanOrderId} - ${contactInfo.storeName}`,
    }[locale] || `Hemos recibido tu pedido #${cleanOrderId} - ${contactInfo.storeName}`,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar confirmación de pedido: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 3. Notificación interna para administradores cuando entra un nuevo pedido.
 *    Utiliza la plantilla oficial 'admin-nuevo-pedido.html' con hoja de picking,
 *    identificador de pago Stripe, desglose de comisión y balance neto.
 */
export async function sendAdminNewOrderEmail({
  orderId,
  customerName = 'Cliente',
  customerEmail = '',
  customerPhone = '',
  items = [],
  subtotal = 0,
  shippingCost = 0,
  discount = 0,
  total = 0,
  shippingInfo = null,
  shippingAddress = null,
  stripePaymentId = null,
  gatewayFee = null,
  toEmail = null,
}) {
  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();

  const recipientAdminEmail = toEmail || contactInfo.contactEmail;
  if (!recipientAdminEmail || !String(recipientAdminEmail).includes('@')) {
    return { sent: false, reason: 'missing_admin_email' };
  }

  const rawOrderId = String(orderId || 'S/R').trim();
  const formattedOrderNumber = rawOrderId.startsWith('#') ? rawOrderId : `#${rawOrderId}`;
  const cleanOrderId = rawOrderId.replace(/^#/, '');

  const siteUrl = contactInfo.siteUrl.replace(/\/$/, '');
  const now = new Date();
  const orderDatetime = `${now.toLocaleDateString('es-ES')} · ${now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}h`;

  const resolvedCarrier = shippingInfo?.carrier || 'InPost / Sendcloud';
  const resolvedMethod =
    shippingInfo?.shippingMethod ||
    (shippingInfo?.pickupPoint ? 'Locker / Punto Pack 24/7' : 'Entrega a Domicilio');

  const resolvedAddress = formatAddressString(
    shippingAddress || shippingInfo?.shippingAddress || shippingInfo?.pickupPoint
  );

  const logoUrl = resolveGoogleImageUrl(
    contactInfo.logoUrl,
    `${siteUrl}/brand/puro-reset-logo.png`,
    siteUrl
  );
  const pantherUrl = resolveGoogleImageUrl(null, `${siteUrl}/brand/pantera-mascota.png`, siteUrl);
  const conjuntoFallback = `${siteUrl}/brand/logo-conjunto.jpeg`;

  const mappedItems = (items || []).map((item) => {
    const qty = Number(item.quantity || 1);
    const unitPrice = Number(item.price || 0);
    const lineTotal = unitPrice * qty;
    const rawImage = item.imageUrl || item.image_url || item.image || item.images?.[0] || null;
    return {
      name: item.name || item.title || 'Prenda Puro Reset',
      brand: item.brand || 'PURO RESET',
      sku: item.sku || item.variantId || item.id || 'S/SKU',
      location: item.location || 'Almacén Central Madrid',
      size: item.size || 'Única',
      quantity: qty,
      price: formatPriceEur(lineTotal),
      image_url: resolveGoogleImageUrl(rawImage, conjuntoFallback, siteUrl),
    };
  });

  const numericTotal = Number(total) || 0;
  const estimatedTax = Math.round((numericTotal * 0.21) / 1.21);
  const resolvedGatewayFee =
    gatewayFee !== null && gatewayFee !== undefined
      ? formatPriceEur(gatewayFee)
      : formatPriceEur(Math.round(numericTotal * 0.015 + 25));

  const templateData = {
    store_name: contactInfo.storeName,
    logo_url: logoUrl,
    panther_url: pantherUrl,
    order_number: formattedOrderNumber,
    customer_name: customerName || 'Cliente',
    customer_email: customerEmail || 'No especificado',
    customer_phone: customerPhone || 'No especificado',
    total_amount: formatPriceEur(total),
    admin_dashboard_url: `${siteUrl}/admin`,
    admin_orders_url: `${siteUrl}/admin/orders`,
    admin_order_url: `${siteUrl}/admin/orders?orderId=${encodeURIComponent(cleanOrderId)}`,
    admin_stock_url: `${siteUrl}/admin/products`,
    order_datetime: orderDatetime,
    carrier: resolvedCarrier,
    shipping_method: resolvedMethod,
    shipping_address: resolvedAddress,
    shipping_label_status: shippingInfo?.shippingLabelUrl ? 'Generada Automática' : 'Pendiente de Generación',
    shipping_label_url: shippingInfo?.shippingLabelUrl || `${siteUrl}/admin/orders?orderId=${encodeURIComponent(cleanOrderId)}`,
    tracking_number: shippingInfo?.trackingNumber || 'Pendiente',
    items: mappedItems,
    subtotal: formatPriceEur(subtotal),
    shipping_cost: Number(shippingCost) === 0 ? '0,00 € (Gratuito)' : formatPriceEur(shippingCost),
    discount_amount: Number(discount) > 0 ? formatPriceEur(discount) : null,
    tax_amount: formatPriceEur(estimatedTax),
    gateway_fee: resolvedGatewayFee,
    stripe_payment_id: stripePaymentId || 'Stripe Checkout',
  };

  const html = renderEmailTemplate('admin-nuevo-pedido.html', templateData);

  const response = await resend.emails.send({
    from: fromEmail,
    to: [recipientAdminEmail],
    subject: `[NUEVA VENTA] Pedido #${cleanOrderId} - ${formatPriceEur(total)} (${customerName || 'Cliente'})`,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar alerta a admin: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 4. Notificación de pedido entregado y solicitud de reseña con estrellas.
 *    Utiliza la plantilla oficial 'pedido-entregado-resena.html'.
 */
export async function sendReviewRequestEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  carrier = 'Transportista oficial',
  deliveryDate = null,
  items = [],
  rewardCode = 'RESET-FEEDBACK-10',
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
  const safeName = String(customerName || 'Cliente').trim();
  const rawOrderId = String(orderId || 'S/R').trim();
  const formattedOrderNumber = rawOrderId.startsWith('#') ? rawOrderId : `#${rawOrderId}`;
  const cleanOrderId = rawOrderId.replace(/^#/, '');

  const siteUrl = contactInfo.siteUrl.replace(/\/$/, '');
  const orderUrl = `${siteUrl}/${locale}/account/orders?orderId=${encodeURIComponent(cleanOrderId)}`;
  const reviewBaseUrl = `${siteUrl}/${locale}/reviews/new?orderId=${encodeURIComponent(cleanOrderId)}`;

  const resolvedDeliveryDate =
    deliveryDate ||
    new Date().toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const logoUrl = resolveGoogleImageUrl(
    contactInfo.logoUrl,
    `${siteUrl}/brand/puro-reset-logo.png`,
    siteUrl
  );
  const pantherUrl = resolveGoogleImageUrl(null, `${siteUrl}/brand/pantera-mascota.png`, siteUrl);
  const conjuntoFallback = `${siteUrl}/brand/logo-conjunto.jpeg`;

  const mappedItems = (items || []).map((item) => {
    const rawImage = item.imageUrl || item.image_url || item.image || item.images?.[0] || null;
    return {
      name: item.name || item.title || 'Prenda Puro Reset',
      brand: item.brand || 'PURO RESET',
      size: item.size || 'Única',
      quantity: item.quantity || 1,
      image_url: resolveGoogleImageUrl(rawImage, conjuntoFallback, siteUrl),
    };
  });

  const rawIg = contactInfo.socialMedia?.instagram || storeConfig.socialMedia?.instagram || 'puroreset.atelier';
  const cleanIg = String(rawIg).trim().replace(/^@+/, '');
  const instagramUrl = cleanIg ? `https://instagram.com/${cleanIg}` : 'https://instagram.com/puroreset.atelier';

  const templateData = {
    store_name: contactInfo.storeName,
    logo_url: logoUrl,
    panther_url: pantherUrl,
    order_number: formattedOrderNumber,
    shop_url: `${siteUrl}/${locale}`,
    order_url: orderUrl,
    customer_name: safeName,
    rate_1_url: `${reviewBaseUrl}&rating=1`,
    rate_2_url: `${reviewBaseUrl}&rating=2`,
    rate_3_url: `${reviewBaseUrl}&rating=3`,
    rate_4_url: `${reviewBaseUrl}&rating=4`,
    rate_5_url: `${reviewBaseUrl}&rating=5`,
    review_url: reviewBaseUrl,
    delivery_date: resolvedDeliveryDate,
    carrier: carrier || 'InPost / Sendcloud',
    items: mappedItems,
    reward_code: rewardCode || 'RESET-FEEDBACK-10',
    support_url: `${siteUrl}/${locale}/contacto`,
    contact_email: contactInfo.contactEmail,
    contact_phone: contactInfo.contactPhone,
    instagram_handle: cleanIg || 'puroreset.atelier',
    instagram_url: instagramUrl,
    social_media: contactInfo.socialMedia || storeConfig.socialMedia || {},
  };

  const html = renderEmailTemplate('pedido-entregado-resena.html', templateData);

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: {
      'en-US': `Your order #${cleanOrderId} has been delivered! Rate your items - ${contactInfo.storeName}`,
      'fr-FR': `Votre commande #${cleanOrderId} a été livrée ! Donnez votre avis - ${contactInfo.storeName}`,
      'es-ES': `¡Tu pedido #${cleanOrderId} ha sido entregado! Valora tus prendas - ${contactInfo.storeName}`,
    }[locale] || `¡Tu pedido #${cleanOrderId} ha sido entregado! Valora tus prendas - ${contactInfo.storeName}`,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar petición de reseña: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 5. Notificación de actualización de estado logístico (Sendcloud / Resend).
 *    Informa al cliente de los estados clave:
 *    - 'en tránsito' / 'enviado': "Tu pedido está en camino"
 *    - 'entregado': "Tu pedido ha sido entregado"
 *    - 'preparando' / 'listo para enviar': "Tu pedido está listo para ser enviado"
 *    - 'cancelado': "El envío de tu pedido ha sido cancelado"
 *
 *    Incluye transportista, número de seguimiento, enlace real del transportista (no Sendcloud)
 *    formateado de forma limpia como botón, y resumen de artículos del pedido.
 */
export async function sendShippingStatusEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  shippingStatus,
  statusMessage,
  trackingNumber,
  trackingUrl,
  carrier,
  shippingMethod,
  isUnstampedPost: isUnstampedPostProp,
  items = [],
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
  const safeName = escapeHtml(customerName || 'Cliente');
  const rawOrderId = String(orderId || 'S/R').trim();
  const cleanOrderId = rawOrderId.replace(/^#/, '');

  const isUnstamped =
    isUnstampedPostProp === true ||
    isUnstampedPost({ shippingMethod, carrier, isUnstampedPost: isUnstampedPostProp }) ||
    String(carrier || '').toLowerCase().includes('unstamped') ||
    String(carrier || '').toLowerCase().includes('letter') ||
    String(carrier || '').toLowerCase().includes('sin franqueo');

  const safeCarrier = isUnstamped
    ? (locale === 'es-ES' ? 'Sin franqueo (Carta ordinaria)' : locale === 'fr-FR' ? 'Sans affranchissement' : 'Unstamped post')
    : escapeHtml(carrier || 'Transportista oficial');
  const safeTrackingNumber = isUnstamped ? null : (trackingNumber ? escapeHtml(trackingNumber) : null);

  const siteUrl = (contactInfo.siteUrl || 'https://puroreset-ty.vercel.app').replace(/\/$/, '');
  const orderStatusUrl = `${siteUrl}/${locale}/account/orders?orderId=${encodeURIComponent(cleanOrderId)}`;

  // Enlace real del transportista asignado o Sendcloud generado de forma limpia
  const resolvedCarrier = carrier || null;
  const directCarrierUrl = (trackingNumber && resolvedCarrier) ? getCarrierTrackingUrl(trackingNumber, resolvedCarrier) : null;
  const directTrackingLink = isUnstamped
    ? '#'
    : (trackingUrl ||
       (directCarrierUrl && directCarrierUrl !== '#' ? directCarrierUrl : null) ||
       (trackingNumber ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(trackingNumber)}` : orderStatusUrl));

  const normalizedStatus = String(shippingStatus || '').toLowerCase();
  const isDelivered = normalizedStatus === 'entregado' || normalizedStatus === 'delivered';
  const isCancelled = normalizedStatus === 'cancelado' || normalizedStatus === 'cancelled';
  const isReady =
    normalizedStatus === 'preparando' ||
    normalizedStatus === 'ready_to_send' ||
    normalizedStatus === 'listo para enviar' ||
    normalizedStatus === 'label_created';
  const isTransit =
    normalizedStatus === 'en tránsito' ||
    normalizedStatus === 'enviado' ||
    normalizedStatus === 'in_transit' ||
    normalizedStatus === 'shipped';

  const i18n = {
    'es-ES': {
      inTransit: {
        badge: 'EN REPARTO // EN TRÁNSITO',
        title: 'Tu pedido está en camino',
        subject: `¡Tu pedido #${cleanOrderId} va en camino! - ${contactInfo.storeName}`,
        intro: `Hola <strong>${safeName}</strong>, las prendas de tu pedido <strong>#${cleanOrderId}</strong> ya están en camino con el transportista:`,
      },
      delivered: {
        badge: 'ENTREGADO // COMPLETADO',
        title: 'Tu pedido ha sido entregado',
        subject: `¡Tu pedido #${cleanOrderId} ha sido entregado! - ${contactInfo.storeName}`,
        intro: `Hola <strong>${safeName}</strong>, tu pedido <strong>#${cleanOrderId}</strong> ha sido entregado con éxito:`,
      },
      ready: {
        badge: 'LISTO PARA ENVIAR // PREPARADO',
        title: 'Tu pedido está preparado para envío',
        subject: `¡Tu pedido #${cleanOrderId} está listo para ser enviado! - ${contactInfo.storeName}`,
        intro: `Hola <strong>${safeName}</strong>, tu pedido <strong>#${cleanOrderId}</strong> ya está preparado y etiquetado para su recogida:`,
      },
      cancelled: {
        badge: 'ENVÍO CANCELADO // AVISO',
        title: 'El envío de tu pedido ha sido cancelado',
        subject: `Aviso: El envío de tu pedido #${cleanOrderId} ha sido cancelado - ${contactInfo.storeName}`,
        intro: `Hola <strong>${safeName}</strong>, el envío asociado a tu pedido <strong>#${cleanOrderId}</strong> ha sido cancelado:`,
      },
      default: {
        badge: 'ACTUALIZACIÓN LOGÍSTICA // ENVÍO',
        title: `Tu pedido #${cleanOrderId} está en proceso`,
        subject: `Actualización de tu pedido #${cleanOrderId} - ${contactInfo.storeName}`,
        intro: `Hola <strong>${safeName}</strong>, el estado logístico de tu pedido <strong>#${cleanOrderId}</strong> se ha actualizado:`,
      },
      statusLabel: 'Estado del Envío:',
      carrierLabel: 'Transportista asignado:',
      trackingNumberLabel: 'Número de seguimiento:',
      trackBtn: isUnstamped ? 'Rastrear estado del envío (Sin seguimiento)' : 'Rastrear estado del envío ↗',
      viewAccountOrder: 'Ver mi pedido en la cuenta ↗',
      orderSummary: 'Resumen de Artículos',
    },
    'en-US': {
      inTransit: {
        badge: 'IN TRANSIT // ON THE WAY',
        title: 'Your order is on the way',
        subject: `Your order #${cleanOrderId} is on the way! - ${contactInfo.storeName}`,
        intro: `Hello <strong>${safeName}</strong>, the items in your order <strong>#${cleanOrderId}</strong> are on their way with the carrier:`,
      },
      delivered: {
        badge: 'DELIVERED // COMPLETED',
        title: 'Your order has been delivered',
        subject: `Your order #${cleanOrderId} has been delivered! - ${contactInfo.storeName}`,
        intro: `Hello <strong>${safeName}</strong>, your order <strong>#${cleanOrderId}</strong> has been successfully delivered:`,
      },
      ready: {
        badge: 'READY TO SHIP // LABEL CREATED',
        title: 'Your order is ready to ship',
        subject: `Your order #${cleanOrderId} is ready to ship! - ${contactInfo.storeName}`,
        intro: `Hello <strong>${safeName}</strong>, your order <strong>#${cleanOrderId}</strong> has been prepared and is ready for carrier pickup:`,
      },
      cancelled: {
        badge: 'SHIPMENT CANCELLED // NOTICE',
        title: 'Shipment for your order has been cancelled',
        subject: `Notice: Shipment for order #${cleanOrderId} has been cancelled - ${contactInfo.storeName}`,
        intro: `Hello <strong>${safeName}</strong>, the shipment associated with your order <strong>#${cleanOrderId}</strong> has been cancelled:`,
      },
      default: {
        badge: 'SHIPPING UPDATE // ORDER',
        title: `Your order #${cleanOrderId} is in progress`,
        subject: `Update on your order #${cleanOrderId} - ${contactInfo.storeName}`,
        intro: `Hello <strong>${safeName}</strong>, the shipping status for your order <strong>#${cleanOrderId}</strong> has been updated:`,
      },
      statusLabel: 'Shipping Status:',
      carrierLabel: 'Assigned carrier:',
      trackingNumberLabel: 'Tracking number:',
      trackBtn: isUnstamped ? 'Track shipment status (No tracking)' : 'Track shipment status ↗',
      viewAccountOrder: 'View order in your account ↗',
      orderSummary: 'Order Items Summary',
    },
    'fr-FR': {
      inTransit: {
        badge: 'EN TRANSIT // EN ROUTE',
        title: 'Votre commande est en route',
        subject: `Votre commande #${cleanOrderId} est en route ! - ${contactInfo.storeName}`,
        intro: `Bonjour <strong>${safeName}</strong>, les articles de votre commande <strong>#${cleanOrderId}</strong> sont en route avec le transporteur :`,
      },
      delivered: {
        badge: 'LIVRÉ // TERMINÉ',
        title: 'Votre commande a été livrée',
        subject: `Votre commande #${cleanOrderId} a été livrée ! - ${contactInfo.storeName}`,
        intro: `Bonjour <strong>${safeName}</strong>, votre commande <strong>#${cleanOrderId}</strong> a été livrée avec succès :`,
      },
      ready: {
        badge: 'PRÊT À L\'EXPÉDITION // PRÉPARÉ',
        title: 'Votre commande est prête à être expédiée',
        subject: `Votre commande #${cleanOrderId} est prête à être expédiée ! - ${contactInfo.storeName}`,
        intro: `Bonjour <strong>${safeName}</strong>, votre commande <strong>#${cleanOrderId}</strong> est prête et attend d'être remise au transporteur :`,
      },
      cancelled: {
        badge: 'EXPÉDITION ANNULÉE // AVIS',
        title: 'L\'expédition de votre commande a été annulée',
        subject: `Avis : L'expédition de votre commande #${cleanOrderId} a été annulée - ${contactInfo.storeName}`,
        intro: `Bonjour <strong>${safeName}</strong>, l'expédition associée à votre commande <strong>#${cleanOrderId}</strong> a été annulée :`,
      },
      default: {
        badge: 'SUIVI LOGISTIQUE // COMMANDE',
        title: `Votre commande #${cleanOrderId} est en cours`,
        subject: `Mise à jour de votre commande #${cleanOrderId} - ${contactInfo.storeName}`,
        intro: `Bonjour <strong>${safeName}</strong>, le statut de livraison de votre commande <strong>#${cleanOrderId}</strong> a été mis à jour :`,
      },
      statusLabel: 'État de la livraison :',
      carrierLabel: 'Transporteur assigné :',
      trackingNumberLabel: 'Numéro de suivi :',
      trackBtn: isUnstamped ? "Suivre l'état de l'envoi (Sans suivi)" : "Suivre l'état de l'envoi ↗",
      viewAccountOrder: 'Voir ma commande sur mon compte ↗',
      orderSummary: 'Résumé des Articles',
      reviewTitle: 'Satisfait de votre commande ? Donnez votre avis',
      reviewBtn: 'Laisser un avis ⭐⭐⭐⭐⭐',
    },
  };

  const copy = i18n[locale] || i18n['es-ES'];
  let statusBlock = copy.default;
  if (isDelivered) {
    statusBlock = copy.delivered;
  } else if (isCancelled) {
    statusBlock = copy.cancelled;
  } else if (isTransit) {
    statusBlock = copy.inTransit;
  } else if (isReady) {
    statusBlock = copy.ready;
  }

  // Resumen de artículos del pedido
  let itemsHtml = '';
  if (Array.isArray(items) && items.length > 0) {
    itemsHtml = `
      <div style="margin: 22px 0; padding: 16px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
        <h3 style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #94a3b8; margin: 0 0 12px 0;">
          ${copy.orderSummary}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; color: #cbd5e1; border-collapse: collapse;">
          ${items
            .map((item) => {
              const qty = Number(item.quantity || 1);
              const price = Number(item.price || 0);
              const lineTotal = price * qty;
              const sizeLabel = item.size ? ` (${escapeHtml(item.size)})` : '';
              return `
                <tr style="border-bottom: 1px solid #182236;">
                  <td style="padding: 10px 0; color: #f1f5f9; vertical-align: middle;">
                    <strong>${escapeHtml(item.name || item.title || 'Prenda Puro Reset')}</strong>${sizeLabel}
                    ${qty > 1 ? `<span style="color: #94a3b8; font-size: 12px; margin-left: 6px;">&times;${qty}</span>` : ''}
                  </td>
                  <td align="right" style="padding: 10px 0; color: #ffffff; font-weight: 700; vertical-align: middle;">
                    ${formatPriceEur(lineTotal)}
                  </td>
                </tr>
              `;
            })
            .join('')}
        </table>
      </div>
    `;
  }

  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">
      ${statusBlock.intro}
    </p>

    <div style="margin: 20px 0; padding: 20px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #FF5E00; font-weight: 800; margin-bottom: 6px;">
        ${copy.statusLabel}
      </div>
      <div style="font-size: 18px; font-weight: 800; color: #ffffff; margin-bottom: 14px;">
        ${escapeHtml(statusBlock.title)}
      </div>
      <div style="font-size: 13px; color: #94a3b8; margin-bottom: 6px;">
        ${copy.carrierLabel} <strong style="color: #ffffff;">${safeCarrier}</strong>
      </div>
      ${
        safeTrackingNumber
          ? `<div style="font-size: 13px; color: #94a3b8; margin-top: 8px; padding-top: 8px; border-top: 1px solid #162032;">
               ${copy.trackingNumberLabel} <strong style="color: #FFC000; font-family: monospace; font-size: 14px; letter-spacing: 0.05em;">${safeTrackingNumber}</strong>
             </div>`
          : ''
      }
    </div>

    ${itemsHtml}

    ${
      isDelivered
        ? `
      <div style="margin: 22px 0; padding: 18px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px; text-align: center;">
        <p style="margin: 0 0 12px 0; font-size: 14px; font-weight: 700; color: #ffffff;">
          ${copy.reviewTitle || '¿Te ha gustado tu pedido? Valora tus prendas'}
        </p>
        <a href="${siteUrl}/${locale}/reviews/new?orderId=${encodeURIComponent(cleanOrderId)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 10px 22px; background: linear-gradient(135deg, #FF5E00 0%, #FFC000 100%); color: #000000; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border-radius: 6px;">
          ${copy.reviewBtn || 'Dejar una reseña ⭐⭐⭐⭐⭐'}
        </a>
      </div>
    `
        : ''
    }

    <div style="margin: 28px 0; text-align: center;">
      ${
        isUnstamped
          ? `
        <span style="display: inline-block; padding: 14px 32px; background-color: #1e293b; color: #94a3b8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; border-radius: 6px; border: 1px solid #334155; cursor: default;">
          ${copy.trackBtn}
        </span>
      `
          : `
        <a href="${directTrackingLink}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #FF5E00 0%, #FFC000 100%); color: #000000; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border-radius: 6px; box-shadow: 0 4px 14px rgba(255, 94, 0, 0.25);">
          ${copy.trackBtn}
        </a>
      `
      }
      <div style="margin-top: 16px;">
        <a href="${orderStatusUrl}" target="_blank" style="font-size: 12px; color: #94a3b8; text-decoration: underline;">
          ${copy.viewAccountOrder}
        </a>
      </div>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: statusBlock.badge,
    title: statusBlock.title,
    contentHtml,
    contactInfo,
    previewText: `${statusBlock.title} · ${contactInfo.storeName}`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: statusBlock.subject,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar actualización de envío: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 6. Notificación de cancelación y reembolso de pedido.
 */
export async function sendOrderCancellationEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  refundAmount = 0,
  reason = '',
  locale = 'es-ES',
  items = [],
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
  const safeName = escapeHtml(customerName || 'Cliente');
  const safeOrderId = escapeHtml(orderId);
  const safeReason = escapeHtml(
    reason || (locale === 'en-US' ? 'Requested cancellation' : locale === 'fr-FR' ? 'Annulation demandée' : 'Cancelación tramitada')
  );

  const i18nTexts = {
    'es-ES': {
      badge: 'CANCELACIÓN // REEMBOLSO',
      title: `Cancelación del pedido #${safeOrderId}`,
      hello: `Hola <strong>${safeName}</strong>, te confirmamos que tu pedido <strong>#${safeOrderId}</strong> ha sido cancelado.`,
      statusLabel: 'Estado del pedido:',
      statusValue: 'Cancelado',
      reasonLabel: 'Motivo:',
      refundLabel: 'Importe reembolsado:',
      refundNotice: 'El reembolso será abonado a tu método de pago original en un plazo máximo legal de 14 días naturales (habitualmente disponible entre 3 y 5 días laborables según tu entidad bancaria).',
      orderSummary: 'Resumen del Pedido',
      viewOrderBtn: 'Ver Estado del Pedido en tu Cuenta',
      preview: `Confirmación de cancelación y reembolso para el pedido #${safeOrderId}.`,
      subject: `Pedido #${orderId} cancelado y reembolsado - ${contactInfo.storeName}`,
    },
    'en-US': {
      badge: 'CANCELLATION // REFUND',
      title: `Cancellation of Order #${safeOrderId}`,
      hello: `Hello <strong>${safeName}</strong>, we confirm that your order <strong>#${safeOrderId}</strong> has been cancelled.`,
      statusLabel: 'Order status:',
      statusValue: 'Cancelled',
      reasonLabel: 'Reason:',
      refundLabel: 'Refunded amount:',
      refundNotice: 'The refund will be credited to your original payment method within a statutory maximum of 14 calendar days (typically processed within 3-5 business days depending on your bank).',
      orderSummary: 'Order Summary',
      viewOrderBtn: 'View Order in Your Account',
      preview: `Confirmation of cancellation and refund for order #${safeOrderId}.`,
      subject: `Order #${orderId} cancelled and refunded - ${contactInfo.storeName}`,
    },
    'fr-FR': {
      badge: 'ANNULATION // REMBOURSEMENT',
      title: `Annulation de la commande #${safeOrderId}`,
      hello: `Bonjour <strong>${safeName}</strong>, nous vous confirmons que votre commande <strong>#${safeOrderId}</strong> a bien été annulée.`,
      statusLabel: 'État de la commande :',
      statusValue: 'Annulé',
      reasonLabel: 'Motif :',
      refundLabel: 'Montant remboursé :',
      refundNotice: 'Le remboursement sera crédité sur votre moyen de paiement d’origine dans un délai légal maximum de 14 jours calendaires (généralement disponible sous 3 à 5 jours ouvrés selon votre banque).',
      orderSummary: 'Résumé de la Commande',
      viewOrderBtn: 'Voir la Commande sur votre Compte',
      preview: `Confirmation d'annulation et de remboursement pour la commande #${safeOrderId}.`,
      subject: `Commande #${orderId} annulée et remboursée - ${contactInfo.storeName}`,
    },
  };

  const copy = i18nTexts[locale] || i18nTexts['es-ES'];

  let itemsHtml = '';
  if (Array.isArray(items) && items.length > 0) {
    itemsHtml = `
      <div style="margin: 22px 0; padding: 16px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
        <h3 style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: #94a3b8; margin: 0 0 12px 0;">
          ${copy.orderSummary}
        </h3>
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; color: #cbd5e1; border-collapse: collapse;">
          ${items.map(item => `
            <tr style="border-bottom: 1px solid #182236;">
              <td style="padding: 8px 0; color: #f1f5f9;">${escapeHtml(item.name || 'Prenda')} ${item.quantity ? `&times;${item.quantity}` : ''}</td>
              <td align="right" style="padding: 8px 0; color: #ffffff; font-weight: 600;">${formatPriceEur(item.price ? (item.price * (item.quantity || 1)) : 0)}</td>
            </tr>
          `).join('')}
        </table>
      </div>
    `;
  }

  const userOrderUrl = `${contactInfo.siteUrl}/${locale}/account/orders/${orderId}`;

  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #f1f5f9; line-height: 1.6;">
      ${copy.hello}
    </p>

    <div style="margin: 20px 0; padding: 18px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #94a3b8;">
        ${copy.statusLabel} <strong style="color: #ef4444; font-weight: 700;">${copy.statusValue}</strong>
      </p>
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #94a3b8;">
        ${copy.reasonLabel} <strong style="color: #ffffff;">${safeReason}</strong>
      </p>
      ${
        Number(refundAmount) > 0
          ? `
        <p style="margin: 0 0 6px 0; font-size: 13px; color: #94a3b8;">
          ${copy.refundLabel} <strong style="color: #10b981; font-size: 16px; font-weight: 700;">${formatPriceEur(refundAmount)}</strong>
        </p>
        <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
          ${copy.refundNotice}
        </p>
      `
          : ''
      }
    </div>

    ${itemsHtml}

    <div style="margin: 28px 0 12px 0; text-align: center;">
      <a href="${userOrderUrl}" target="_blank" style="display: inline-block; padding: 12px 24px; background: linear-gradient(90deg, #FF5E00 0%, #FF7700 100%); color: #ffffff; text-decoration: none; font-weight: 800; font-size: 12px; border-radius: 8px; text-transform: uppercase; letter-spacing: 0.1em; box-shadow: 0 4px 14px rgba(255, 94, 0, 0.3);">
        ${copy.viewOrderBtn} &rarr;
      </a>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: copy.badge,
    title: copy.title,
    contentHtml,
    contactInfo,
    previewText: copy.preview,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: copy.subject,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar cancelación: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * 7. Acuse de recibo de desistimiento en soporte duradero (Directiva UE 2023/2673 / Art. 11 bis Dir 2011/83/UE / Art. 102 TRLGDCU).
 */
export async function sendWithdrawalReceiptEmail({
  toEmail,
  customerName = 'Cliente',
  orderId,
  withdrawalDate = new Date().toISOString(),
  items = [],
  returnAddress = '',
}) {
  const { resend, fromEmail } = getResendClient();

  if (!toEmail || !String(toEmail).includes('@')) {
    return { sent: false, reason: 'missing_recipient_email' };
  }

  const contactInfo = await getStoreContactInfo();
  const policy = getReturnsPolicy();
  const safeName = escapeHtml(customerName || 'Cliente');
  const safeOrderId = escapeHtml(orderId);
  const safeReturnAddress = escapeHtml(returnAddress || contactInfo.returnAddress || contactInfo.fullAddress || 'Consultar con atención al cliente');
  const formattedDate = new Date(withdrawalDate).toLocaleString('es-ES', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  });

  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #f1f5f9;">
      Hola <strong>${safeName}</strong>,
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; color: #cbd5e1; line-height: 1.6;">
      Acusamos recibo formal de tu <strong>declaración de desistimiento</strong> respecto al pedido <strong>#${safeOrderId}</strong>, registrada con fecha y hora <strong>${formattedDate}</strong>, de conformidad con el artículo 11 bis de la Directiva 2011/83/UE (modificada por Directiva UE 2023/2673) y el Texto Refundido de la Ley General para la Defensa de los Consumidores y Usuarios (TRLGDCU).
    </p>

    <div style="margin: 20px 0; padding: 18px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <p style="margin: 0 0 10px 0; font-size: 13px; font-weight: bold; color: #ffffff; text-transform: uppercase; letter-spacing: 0.5px;">
        Instrucciones para la devolución de los bienes
      </p>
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #94a3b8; line-height: 1.5;">
        <strong>Dirección de entrega de la devolución:</strong><br />
        <span style="color: #f1f5f9;">${safeReturnAddress}</span>
      </p>
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #94a3b8; line-height: 1.5;">
        <strong>Plazo de remisión:</strong> Dispones de un plazo de <strong>14 días naturales</strong> a partir de hoy para enviar los artículos a la dirección indicada.
      </p>
      <p style="margin: 0; font-size: 13px; color: #94a3b8; line-height: 1.5;">
        <strong>Reembolso:</strong> Una vez recibido el paquete o facilitada prueba fehaciente de su devolución, procederemos al reembolso íntegro a través del mismo método de pago en un plazo máximo de ${policy.refundTimeframeDays || 14} días naturales.
      </p>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'DESISTIMIENTO // ACUSE DE RECIBO',
    title: `Acuse de recibo de desistimiento: Pedido #${safeOrderId}`,
    contentHtml,
    contactInfo,
    previewText: `Acuse formal de recibo de desistimiento para el pedido #${safeOrderId}.`,
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: [String(toEmail).trim()],
    subject: {
      'en-US': `Acknowledgement of receipt: Withdrawal for order #${orderId} - ${contactInfo.storeName}`,
      'fr-FR': `Accusé de réception : Rétractation de la commande #${orderId} - ${contactInfo.storeName}`,
      'es-ES': `Acuse de recibo: Desistimiento del pedido #${orderId} - ${contactInfo.storeName}`,
    }[locale] || `Acuse de recibo: Desistimiento del pedido #${orderId} - ${contactInfo.storeName}`,
    html,
  });

  if (response?.error) {
    throw new Error(`Error de Resend al enviar acuse de desistimiento: ${response.error.message || JSON.stringify(response.error)}`);
  }

  return { sent: true, id: response?.data?.id || null, html };
}

/**
 * MASTER DISPATCHER: call_email
 *
 * Permite invocar el envío de correos bajo sucesos determinados con firma flexible:
 *
 * 1) call_email({ event: 'user_registered', toEmail, data: { customerName } })
 * 2) call_email('user_registered', { toEmail, customerName })
 *
 * Sucesos soportados:
 * - 'user_registered' | 'welcome' | 'alta'
 * - 'order_placed' | 'order_confirmed' | 'pedido'
 * - 'admin_new_order' | 'admin_order_placed' | 'nueva_venta'
 * - 'review_request' | 'pedido_entregado' | 'order_delivered'
 * - 'shipping_status' | 'shipping_update'
 * - 'order_cancelled' | 'cancelado'
 */
export async function call_email(arg1, arg2) {
  let event = '';
  let toEmail = '';
  let payload = {};

  if (typeof arg1 === 'string') {
    event = arg1;
    payload = arg2 || {};
    toEmail = payload.toEmail || payload.email || '';
  } else if (arg1 && typeof arg1 === 'object') {
    event = arg1.event || arg1.type || '';
    payload = arg1.data || arg1.payload || arg1;
    toEmail = arg1.toEmail || arg1.email || payload.toEmail || payload.email || '';
  }

  const normalizedEvent = String(event || '').toLowerCase().trim();

  switch (normalizedEvent) {
    case 'user_registered':
    case 'welcome':
    case 'alta':
    case 'user_signup':
      return await sendWelcomeEmail({
        toEmail,
        customerName: payload.customerName || payload.name || payload.displayName,
        locale: payload.locale || 'es-ES',
        memberId: payload.memberId || null,
        welcomeDiscountCode: payload.welcomeDiscountCode || null,
      });

    case 'order_placed':
    case 'order_confirmed':
    case 'pedido':
    case 'pedido_recibido':
      return await sendOrderConfirmationEmail({
        toEmail,
        customerName: payload.customerName || payload.name || payload.recipientName,
        orderId: payload.orderId || payload.orderNumber || payload.id,
        items: payload.items || [],
        subtotal: payload.subtotal || payload.total || 0,
        shippingCost: payload.shippingCost || 0,
        discount: payload.discount || 0,
        paymentFee: payload.paymentFee || 0,
        total: payload.total || 0,
        shippingInfo: payload.shippingInfo || null,
        shippingAddress: payload.shippingAddress || null,
        paymentMethod: payload.paymentMethod || null,
        paymentStatus: payload.paymentStatus || null,
        locale: payload.locale || 'es-ES',
      });

    case 'admin_new_order':
    case 'admin_order_placed':
    case 'admin_alert':
    case 'nueva_venta':
      return await sendAdminNewOrderEmail({
        toEmail: toEmail || payload.toEmail,
        orderId: payload.orderId || payload.orderNumber || payload.id,
        customerName: payload.customerName || payload.name,
        customerEmail: payload.customerEmail || payload.email,
        customerPhone: payload.customerPhone || payload.phone,
        items: payload.items || [],
        subtotal: payload.subtotal || payload.total || 0,
        shippingCost: payload.shippingCost || 0,
        discount: payload.discount || 0,
        total: payload.total || 0,
        shippingInfo: payload.shippingInfo || null,
        shippingAddress: payload.shippingAddress || null,
        stripePaymentId: payload.stripePaymentId || payload.paymentIntentId,
        gatewayFee: payload.gatewayFee || payload.stripeFee,
      });

    case 'review_request':
    case 'pedido_entregado':
    case 'order_delivered':
      return await sendReviewRequestEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber || payload.id,
        carrier: payload.carrier,
        deliveryDate: payload.deliveryDate,
        items: payload.items || [],
        rewardCode: payload.rewardCode || 'RESET-FEEDBACK-10',
        locale: payload.locale || 'es-ES',
      });

    case 'shipping_status':
    case 'shipping_update':
      return await sendShippingStatusEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        shippingStatus: payload.shippingStatus,
        statusMessage: payload.statusMessage,
        trackingNumber: payload.trackingNumber,
        trackingUrl: payload.trackingUrl,
        carrier: payload.carrier,
        items: payload.items || [],
        locale: payload.locale || 'es-ES',
      });

    case 'order_cancelled':
    case 'order_cancellation':
    case 'order_refunded':
    case 'refund':
    case 'cancelado':
      return await sendOrderCancellationEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        refundAmount: payload.refundAmount || payload.amount || 0,
        reason: payload.reason || '',
        locale: payload.locale || 'es-ES',
        items: payload.items || [],
        uid: payload.uid || null,
      });

    case 'order_withdrawal':
    case 'withdrawal':
    case 'desistimiento':
    case 'devolucion':
      return await sendWithdrawalReceiptEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        withdrawalDate: payload.withdrawalDate || new Date().toISOString(),
        items: payload.items || [],
        returnAddress: payload.returnAddress || '',
      });

    case 'return_requested': {
      const { sendReturnRequestedEmail } = await import('./returnEmails.js');
      return await sendReturnRequestedEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        returnId: payload.returnId,
        items: payload.items || [],
        reason: payload.reason || '',
        locale: payload.locale || 'es-ES',
        uid: payload.uid || null,
      });
    }

    case 'return_created_admin': {
      const { sendReturnRequestedAdminNotification } = await import('./returnEmails.js');
      return await sendReturnRequestedAdminNotification(payload);
    }

    case 'return_approved': {
      const { sendReturnApprovedEmail } = await import('./returnEmails.js');
      return await sendReturnApprovedEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        returnId: payload.returnId,
        returnCostPolicy: payload.returnCostPolicy || 'store',
        labelCost: payload.labelCost || 4.95,
        paymentUrl: payload.paymentUrl || '',
        locale: payload.locale || 'es-ES',
        uid: payload.uid || null,
      });
    }

    case 'return_rejected': {
      const { sendReturnRejectedEmail } = await import('./returnEmails.js');
      return await sendReturnRejectedEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        returnId: payload.returnId,
        reason: payload.reason || '',
        locale: payload.locale || 'es-ES',
        uid: payload.uid || null,
      });
    }

    case 'return_label_ready': {
      const { sendReturnLabelReadyEmail } = await import('./returnEmails.js');
      return await sendReturnLabelReadyEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        returnId: payload.returnId,
        labelUrl: payload.labelUrl,
        trackingNumber: payload.trackingNumber,
        trackingUrl: payload.trackingUrl,
        carrier: payload.carrier,
        returnAddress: payload.returnAddress,
        locale: payload.locale || 'es-ES',
        uid: payload.uid || null,
      });
    }

    case 'return_received': {
      const { sendReturnReceivedEmail } = await import('./returnEmails.js');
      return await sendReturnReceivedEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        returnId: payload.returnId,
        carrier: payload.carrier,
        trackingNumber: payload.trackingNumber,
        locale: payload.locale || 'es-ES',
        uid: payload.uid || null,
      });
    }

    case 'return_refunded': {
      const { sendReturnRefundedEmail } = await import('./returnEmails.js');
      return await sendReturnRefundedEmail({
        toEmail,
        customerName: payload.customerName || payload.name,
        orderId: payload.orderId || payload.orderNumber,
        returnId: payload.returnId,
        refundAmount: payload.refundAmount || payload.amount || 0,
        locale: payload.locale || 'es-ES',
        uid: payload.uid || null,
      });
    }

    default:
      throw new Error(`[call_email] Suceso desconocido o no implementado: '${event}'. Sucesos válidos: user_registered, order_placed, admin_new_order, review_request, shipping_status, order_cancelled, order_withdrawal, return_requested, return_approved, return_rejected, return_label_ready, return_received, return_refunded.`);
  }
}

export const callEmail = call_email;
