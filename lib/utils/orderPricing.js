/**
 * Utilidades para cálculo de tarifas de procesamiento y gestión de pago
 * (Sin mención comercial a la marca de la pasarela)
 */

// Porcentaje de gestión y tramitación de pago seguro (eliminado / 0% a petición del usuario)
export const PAYMENT_PROCESSING_FEE_PERCENTAGE = 0;

/**
 * Calcula la tasa de gestión de procesamiento de pago (0 céntimos / sin recargo)
 * @param {number} subtotalAfterDiscount - Importe neto de los artículos en céntimos
 * @returns {number} Coste de gestión en céntimos (0)
 */
export function calculatePaymentProcessingFee(subtotalAfterDiscount) {
  return 0;
}

/**
 * Etiqueta amigable y transparente para mostrar al comprador
 */
export function getPaymentProcessingFeeLabel(locale = 'es-ES') {
  if (locale === 'fr-FR') return `Frais de gestion (0%)`;
  if (locale === 'en-US' || locale === 'en') return `Payment processing fee (0%)`;
  return `Gastos de gestión de pago (0%)`;
}
