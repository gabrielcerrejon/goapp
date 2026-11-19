/**
 * @file lib/validations/customOrders.js
 * Validaciones, Esquema Determinista y Aspectos Legales de Prendas por Encargo y Solicitud de Tallas.
 *
 * [LEGAL: VERIFICAR CON ABOGADO]
 * Marco normativo aplicable:
 * 1. Exclusión del derecho de desistimiento: Conforme al artículo 103.c) del Real Decreto
 *    Legislativo 1/2007 (TRLGDCU), el derecho de desistimiento no es aplicable a los contratos
 *    que se refieran al suministro de bienes confeccionados conforme a las especificaciones
 *    del consumidor y usuario o claramente personalizados.
 *    - 'custom_tailored' (A medida / Confección exclusiva): Excluido por ley con aviso previo
 *      y casilla expresa no premarcada.
 *    - 'size_request' (Talla de catálogo estándar): NO es un producto a medida; si se produce
 *      la compra mediante reposición, conserva el derecho general de desistimiento de 14 días.
 * 2. Protección de datos (RGPD): La información recabada se destina exclusivamente a la
 *    gestión de la solicitud de encargo o aviso de disponibilidad de la talla solicitada.
 * 3. Plazos de conservación:
 *    - Solicitudes no aceptadas / canceladas: Conservación máxima de 6 meses desde el último contacto.
 *    - Solicitudes pagadas: Conservación durante el plazo legal de prescripción fiscal (4 a 5 años).
 */

export const CUSTOM_ORDER_STATUSES = [
  'nueva',           // Solicitud recién enviada por el cliente
  'en_revision',     // En estudio de viabilidad técnica y disponibilidad de tejidos/proveedores
  'presupuestada',   // Presupuesto emitido y enlace de pago de Stripe generado
  'aceptada',        // Aceptada por el cliente (pendiente de confirmación de pago)
  'pagada',          // Pago confirmado de forma irrevocable mediante webhook de Stripe
  'en_produccion',   // Confección o adquisición en marcha en taller
  'enviada',         // Paquete despachado con número de tracking
  'cancelada',       // Cancelada por inviabilidad técnica o a petición del cliente
];

export const CUSTOM_ORDER_TYPES = [
  'custom_tailored', // Prenda confeccionada por encargo / a medida (excluye desistimiento)
  'size_request',    // Solicitud de talla no disponible de producto de catálogo (mantiene desistimiento)
];

/** Plazo de conservación para solicitudes no convertidas (meses) */
export const DATA_RETENTION_UNCONVERTED_MONTHS = 6;

/** Plazo de conservación legal para encargos facturados (años) */
export const DATA_RETENTION_PAID_YEARS = 5;

/** Cláusula legal oficial sobre exclusión de desistimiento (art. 103.c TRLGDCU) */
export const LEGAL_DESISTIMIENTO_NOTICE =
  'Reconozco expresamente que esta prenda se confeccionará bajo mis especificaciones personalizadas o por encargo exclusivo, por lo que de conformidad con el artículo 103.c) del Real Decreto Legislativo 1/2007 (TRLGDCU), una vez confirmado el pago y comenzada la producción, NO será aplicable el derecho de desistimiento de 14 días.';

/** Cláusula de información sobre finalidad para avisos de talla de catálogo */
export const LEGAL_SIZE_NOTICE =
  'Tus datos de contacto se utilizarán exclusivamente para informarte sobre la disponibilidad y tramitación de la talla o producto solicitado, sin envíos de publicidad no solicitada.';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Valida los datos recibidos en una solicitud de encargo o talla no disponible.
 *
 * @param {Record<string, any>} body
 * @returns {{ valid: boolean, errors: string[], sanitized: Record<string, any> }}
 */
export function validateCustomOrderInput(body = {}) {
  const errors = [];

  // 1. Anti-spam: Honeypot check
  if (body.website || body.b_check || body.company_fax) {
    return {
      valid: false,
      errors: ['Solicitud rechazada por detección de bot (honeypot activado).'],
      sanitized: null,
    };
  }

  // 2. Anti-spam: Time-to-submit check (mínimo 1.2 segundos para humanos)
  if (body.formStartedAt) {
    const started = Number(body.formStartedAt);
    if (!isNaN(started) && Date.now() - started < 1200) {
      return {
        valid: false,
        errors: ['Envío excesivamente rápido detectado. Por favor, tómate unos segundos para verificar los datos.'],
        sanitized: null,
      };
    }
  }

  // 3. Tipo de solicitud
  const type = CUSTOM_ORDER_TYPES.includes(body.type) ? body.type : 'custom_tailored';

  // 4. Nombre del cliente
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  if (!customerName || customerName.length < 2) {
    errors.push('El nombre completo es obligatorio (mínimo 2 caracteres).');
  } else if (customerName.length > 100) {
    errors.push('El nombre no puede superar los 100 caracteres.');
  }

  // 5. Email de contacto
  const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim().toLowerCase() : '';
  if (!customerEmail || !EMAIL_REGEX.test(customerEmail)) {
    errors.push('Debes proporcionar un correo electrónico válido para recibir el presupuesto y seguimiento.');
  }

  // 6. Teléfono opcional
  const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
  if (customerPhone && customerPhone.length > 25) {
    errors.push('El teléfono de contacto no debe superar los 25 caracteres.');
  }

  // 7. Producto / Descripción
  const productTitle = typeof body.productTitle === 'string' ? body.productTitle.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!productTitle && !description) {
    errors.push('Debes indicar el producto o describir la prenda deseada.');
  }

  // 8. Talla solicitada
  const size = typeof body.size === 'string' ? body.size.trim() : '';
  if (!size) {
    errors.push('Debes especificar la talla que necesitas.');
  } else if (size.length > 30) {
    errors.push('La talla no puede superar los 30 caracteres.');
  }

  // 9. Color / Acabado preferente
  const color = typeof body.color === 'string' ? body.color.trim() : '';
  if (color.length > 50) {
    errors.push('El color no puede superar los 50 caracteres.');
  }

  // 10. Notas especiales o medidas
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  if (notes.length > 2000) {
    errors.push('Las notas adicionales no pueden exceder los 2000 caracteres.');
  }

  // 11. Imágenes de referencia opcionales
  const referenceImages = Array.isArray(body.referenceImages)
    ? body.referenceImages.filter((img) => typeof img === 'string' && img.trim().length > 0).slice(0, 5)
    : [];

  // 12. Cumplimiento legal y consentimientos
  if (!body.consentPrivacy) {
    errors.push('Debes aceptar la política de privacidad para tramitar tu solicitud.');
  }

  // Si es un encargo confeccionado a medida, se requiere aceptación expresa de la exclusión de desistimiento
  if (type === 'custom_tailored' && !body.consentDesistimiento) {
    errors.push(
      'Para prendas por encargo o confección personalizada es necesario aceptar expresamente la información sobre el derecho de desistimiento.'
    );
  }

  const sanitized = {
    type,
    userId: body.userId && typeof body.userId === 'string' ? body.userId.trim() : null,
    customerName,
    customerEmail,
    customerPhone: customerPhone || null,
    productId: body.productId ? String(body.productId) : null,
    productTitle: productTitle || description.slice(0, 80),
    productPrice: body.productPrice && !isNaN(Number(body.productPrice)) ? Number(body.productPrice) : null,
    description: description || productTitle,
    productImage: body.productImage ? String(body.productImage) : null,
    size,
    color: color || null,
    notes: notes || null,
    referenceImages,
    consentPrivacy: Boolean(body.consentPrivacy),
    consentDesistimiento: Boolean(body.consentDesistimiento),
    locale: body.locale && ['es-ES', 'en-US', 'fr-FR'].includes(body.locale) ? body.locale : 'es-ES',
    retentionUntilMonths: DATA_RETENTION_UNCONVERTED_MONTHS,
  };

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

/**
 * Valida la actualización de estado de un encargo.
 *
 * @param {string} currentStatus
 * @param {string} newStatus
 * @returns {{ allowed: boolean, reason?: string }}
 */
export function validateCustomOrderStatusTransition(currentStatus, newStatus) {
  if (!CUSTOM_ORDER_STATUSES.includes(newStatus)) {
    return { allowed: false, reason: `Estado '${newStatus}' no reconocido.` };
  }

  // Una vez cancelada, el expediente queda definitivamente cerrado e inmutable ("una vez se cancela no se puede modificar")
  if (currentStatus === 'cancelada') {
    return {
      allowed: false,
      reason: 'El encargo está cancelado y su expediente es definitivo e inmutable.',
    };
  }

  // Una vez pagada, no puede volver a 'nueva', 'en_revision' o 'presupuestada'
  if (['pagada', 'en_produccion', 'enviada'].includes(currentStatus)) {
    if (['nueva', 'en_revision', 'presupuestada'].includes(newStatus)) {
      return {
        allowed: false,
        reason: `Un encargo en estado '${currentStatus}' ya tiene cobro confirmado y no puede regresar a fase previa.`,
      };
    }
  }

  // Una vez enviada, no puede cancelarse sin trámite específico
  if (currentStatus === 'enviada' && newStatus === 'cancelada') {
    return {
      allowed: false,
      reason: 'El encargo ya ha sido expedido y enviado al cliente.',
    };
  }

  return { allowed: true };
}
