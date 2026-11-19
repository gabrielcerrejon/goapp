/**
 * @file lib/settings/returnsPolicy.js
 * ==============================================================================
 * ÚNICA FUENTE DE VERDAD PARA LA POLÍTICA DE DEVOLUCIONES Y DESISTIMIENTO
 * ==============================================================================
 * Centraliza la lectura, normalización y validación de la política de devoluciones
 * conforme a la Directiva Europea (UE) 2023/2673 y a los Arts. 102 a 108 del
 * Texto Refundido de la Ley General para la Defensa de los Consumidores y Usuarios
 * (Real Decreto Legislativo 1/2007).
 *
 * Utilizado por:
 *  1. Documento oficial de devoluciones (/returns)
 *  2. Términos y Condiciones (/terms), Cancelaciones (/cancellations)
 *  3. Checkout, Carrito y Modal de Desistimiento en cuenta de usuario
 *  4. Asistente de IA (Pant): System Prompt y respuestas locales en tiempo real
 *  5. API de configuración del administrador (PUT /api/admin/settings)
 *
 * VERIFICAR CON ABOGADO: La plantilla y parámetros por defecto cumplen con
 * la normativa de consumo española y comunitaria vigente.
 * ==============================================================================
 */

export const DEFAULT_RETURNS_POLICY = {
  withdrawalDays: 14, // Mínimo legal imperativo de 14 días naturales (Art. 102 TRLGDCU)
  returnCostPolicy: 'customer', // 'customer' (comprador según Art. 108.1 TRLGDCU) o 'store' (tienda)
  itemConditions: 'Prendas no lavadas ni usadas más allá de la mera comprobación de talla, con todas sus etiquetas y precintos originales intactos, preferiblemente en su embalaje protector.',
  refundTimeframeDays: 14, // Máximo legal de 14 días naturales (Art. 107.1 TRLGDCU)
  refundMethod: 'Mismo medio de pago utilizado en la transacción original (Stripe)',
  returnAddress: 'C/ ROBLE, 15, LOECHES, 28890, Madrid',
  contactEmail: 'info@puroreset.com',
  contactPhone: '+34 910 000 000',
  customOrdersExcluded: true, // Art. 103.c TRLGDCU: exclusión legal para prendas por encargo o personalizadas
  requestProcess: 'A través de la función en línea en el Historial de Pedidos de tu cuenta o enviando un correo con el formulario modelo normalizado.',
  legalUpdatedAt: '2026-10-23T00:00:00.000Z',
};

function cleanPlaceholder(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const upper = s.toUpperCase();
  if (upper === '[PENDIENTE]' || upper === 'PENDIENTE' || upper === 'POR ESTABLECER') {
    return '';
  }
  return s;
}

/**
 * Normaliza y extrae la política estructurada de devoluciones desde cualquier objeto de configuración.
 * Garantiza retrocompatibilidad total con propiedades existentes a nivel de raíz.
 *
 * @param {Object} config - Configuración de tienda (Firestore store_config o storeConfig en memoria)
 * @returns {Object} Política normalizada con todos sus campos garantizados
 */
export function getReturnsPolicy(config = {}) {
  const p = config?.returnsPolicy || {};

  // 1. Plazo de desistimiento: nunca inferior al mínimo legal de 14 días
  const rawWithdrawal = p.withdrawalDays ?? config?.withdrawalDays;
  const parsedWithdrawal = Number(rawWithdrawal);
  const withdrawalDays = !isNaN(parsedWithdrawal) && parsedWithdrawal >= 14
    ? parsedWithdrawal
    : DEFAULT_RETURNS_POLICY.withdrawalDays;

  // 2. Quién asume los portes de devolución
  const rawCostPolicy = p.returnCostPolicy ?? config?.returnCostPolicy;
  const returnCostPolicy = rawCostPolicy === 'store' || rawCostPolicy === 'free' ? 'store' : 'customer';

  // 3. Condiciones exigidas de la prenda
  const itemConditions = String(p.itemConditions ?? config?.itemConditions ?? DEFAULT_RETURNS_POLICY.itemConditions).trim();

  // 4. Plazo máximo de reembolso (máximo legal 14 días) y método
  const rawRefundDays = p.refundTimeframeDays ?? config?.refundTimeframeDays;
  const parsedRefundDays = Number(rawRefundDays);
  const refundTimeframeDays = !isNaN(parsedRefundDays) && parsedRefundDays > 0 && parsedRefundDays <= 14
    ? parsedRefundDays
    : DEFAULT_RETURNS_POLICY.refundTimeframeDays;

  const refundMethod = String(p.refundMethod ?? config?.refundMethod ?? DEFAULT_RETURNS_POLICY.refundMethod).trim();

  // 5. Dirección y contactos de devoluciones (nunca mezclar con fiscalAddress ni publicar "[PENDIENTE]")
  const hasExplicitReturnAddr = p.returnAddress !== undefined || config?.returnAddress !== undefined;
  const rawReturnAddr = hasExplicitReturnAddr
    ? (p.returnAddress ?? config?.returnAddress ?? '')
    : DEFAULT_RETURNS_POLICY.returnAddress;
  const returnAddress = cleanPlaceholder(rawReturnAddr) || DEFAULT_RETURNS_POLICY.returnAddress;
  const contactEmail = cleanPlaceholder(p.contactEmail ?? config?.legalEmail ?? config?.contactEmail) || DEFAULT_RETURNS_POLICY.contactEmail;
  const contactPhone = cleanPlaceholder(p.contactPhone ?? config?.contactPhone) || '';

  // 6. Excepciones: prendas por encargo y personalizadas (Art. 103.c TRLGDCU)
  const customOrdersExcluded = p.customOrdersExcluded !== undefined
    ? Boolean(p.customOrdersExcluded)
    : (config?.customOrdersExcluded !== undefined ? Boolean(config.customOrdersExcluded) : DEFAULT_RETURNS_POLICY.customOrdersExcluded);

  // 7. Procedimiento para solicitar la devolución
  const requestProcess = String(p.requestProcess ?? config?.returnsRequestProcess ?? DEFAULT_RETURNS_POLICY.requestProcess).trim();

  // 8. Fecha de última actualización automática
  const legalUpdatedAt = p.legalUpdatedAt || config?.legalUpdatedAt || config?.updatedAt || DEFAULT_RETURNS_POLICY.legalUpdatedAt;

  return {
    withdrawalDays,
    returnCostPolicy,
    itemConditions,
    refundTimeframeDays,
    refundMethod,
    returnAddress,
    contactEmail,
    contactPhone,
    customOrdersExcluded,
    requestProcess,
    legalUpdatedAt,
  };
}

export const normalizeReturnsPolicy = getReturnsPolicy;

/**
 * Valida de forma estricta los campos de la política de devoluciones.
 * Rechaza cualquier valor que viole la legislación de consumo (ej. menos de 14 días naturales).
 *
 * @param {Object} data - Datos a validar (formulario de admin o payload de API)
 * @returns {{ valid: boolean, errors: string[], error: string|null }}
 */
export function validateReturnsPolicy(data = {}) {
  const errors = [];
  const p = data?.returnsPolicy || data;

  if (p?.withdrawalDays !== undefined && p?.withdrawalDays !== null && p?.withdrawalDays !== '') {
    const days = Number(p.withdrawalDays);
    if (isNaN(days) || days < 14) {
      errors.push('El plazo de desistimiento no puede ser inferior al mínimo legal de 14 días naturales (Art. 102 TRLGDCU).');
    }
  }

  if (p?.refundTimeframeDays !== undefined && p?.refundTimeframeDays !== null && p?.refundTimeframeDays !== '') {
    const days = Number(p.refundTimeframeDays);
    if (isNaN(days) || days > 14 || days < 1) {
      errors.push('El plazo máximo de reembolso debe situarse entre 1 y 14 días naturales (Art. 107.1 TRLGDCU).');
    }
  }

  if (p?.returnCostPolicy !== undefined && p?.returnCostPolicy !== null) {
    if (p.returnCostPolicy !== 'customer' && p.returnCostPolicy !== 'store' && p.returnCostPolicy !== 'free') {
      errors.push('El coste de devolución debe ser "customer" (a cargo del cliente) o "store" (asumido por la tienda).');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    error: errors[0] || null,
  };
}

/**
 * Ensambla el bloque de conocimiento e instrucciones oficiales de devoluciones
 * para inyectar en el System Prompt de la IA en tiempo real.
 *
 * @param {Object} policy - Política devuelta por getReturnsPolicy()
 * @param {string} locale - Idioma activo ('es-ES', 'en-US', 'fr-FR')
 * @returns {string} Texto formateado con directivas inquebrantables para el modelo
 */
export function formatReturnsPolicyPrompt(policy, locale = 'es-ES') {
  const pol = policy || DEFAULT_RETURNS_POLICY;
  const returnsPath = locale === 'en-US' ? '/en-US/returns' : locale === 'fr-FR' ? '/fr-FR/returns' : '/returns';

  const payerDesc = pol.returnCostPolicy === 'store'
    ? 'Los gastos de envío de la devolución son 100% GRATUITOS y asumidos por la tienda.'
    : 'Los costes directos del envío de la devolución corren a cargo del comprador (Art. 108.1 TRLGDCU), salvo tara o defecto de fábrica, en cuyo caso la tienda asume el 100%.';

  const exceptionsDesc = pol.customOrdersExcluded
    ? 'Las prendas confeccionadas por encargo, a medida o claramente personalizadas están estrictamente EXCLUIDAS del derecho de desistimiento (Art. 103.c TRLGDCU).'
    : 'Consultar condiciones de devolución para prendas por encargo con el equipo de soporte.';

  return `================================================================================
POLÍTICA OFICIAL DE DEVOLUCIONES Y DESISTIMIENTO (ÚNICA FUENTE DE VERDAD):
================================================================================
• Plazo oficial de desistimiento: EXACTAMENTE ${pol.withdrawalDays} DÍAS NATURALES desde la entrega del paquete.
• Quién asume los gastos de envío: ${payerDesc}
• Estado exigido de la prenda: ${pol.itemConditions}
• Plazo y medio de reembolso: Máximo ${pol.refundTimeframeDays} días naturales tras la recepción o comprobante, mediante ${pol.refundMethod}.
• Dirección física de devolución: ${pol.returnAddress}
• Excepciones legales: ${exceptionsDesc}
• Procedimiento oficial: ${pol.requestProcess}
• Enlace oficial en la tienda: [Política de Devoluciones](${returnsPath})

🔒 REGLAS INQUEBRANTABLES PARA LA IA SOBRE DEVOLUCIONES:
1. Responde sobre devoluciones, cambios y reembolsos ÚNICA Y EXCLUSIVAMENTE con estos datos oficiales.
2. NUNCA inventes plazos distintos a ${pol.withdrawalDays} días (prohibido decir 30 días si el plazo es ${pol.withdrawalDays}, o viceversa).
3. Si el usuario pregunta algo no contemplado o solicita una excepción especial, DI CLARAMENTE que tú no estás facultado para autorizar excepciones y remítelo a [Política de Devoluciones](${returnsPath}) y al correo ${pol.contactEmail}.
4. JAMÁS prometas aprobaciones de reembolsos concretas ("te devolveremos el dinero seguro", etc.) ni aceptes devoluciones directamente por el chat. Indica el procedimiento oficial.
5. Incluye SIEMPRE el enlace a la [Política de Devoluciones](${returnsPath}) en tu respuesta.`;
}

/**
 * Carga directa en servidor (Node / Edge / API Route) desde Firestore con fallback en memoria.
 *
 * @returns {Promise<Object>} Política de devoluciones actualizada en tiempo real
 */
export async function getReturnsPolicyServer() {
  try {
    if (typeof window === 'undefined') {
      try {
        const { adminDB } = await import('@/lib/firebase/admin');
        if (adminDB) {
          const snap = await adminDB.collection('settings').doc('store_config').get();
          if (snap.exists) {
            return getReturnsPolicy(snap.data());
          }
        }
      } catch (err) {
        // En caso de que adminDB no esté configurado o falle la conexión
      }
    }
  } catch (e) {}

  try {
    const storeConfigMod = await import('@/config/store.config');
    const storeConfig = storeConfigMod.default || storeConfigMod;
    return getReturnsPolicy(storeConfig);
  } catch (e) {
    return getReturnsPolicy(DEFAULT_RETURNS_POLICY);
  }
}

export default getReturnsPolicy;
