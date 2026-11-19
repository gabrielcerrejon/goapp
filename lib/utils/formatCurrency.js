// Valor medio del dólar frente al euro este año (1 EUR = 1.08 USD)
export const USD_EXCHANGE_RATE = 1.08;

/**
 * Convierte un importe en céntimos base (EUR) a la divisa objetivo
 * @param {number} amountCents - Importe en céntimos base EUR
 * @param {string} targetCurrency - 'EUR' | 'USD'
 * @returns {number} Céntimos convertidos
 */
export function convertPrice(amountCents, targetCurrency = 'EUR') {
  if (amountCents == null) return 0;
  const num = Number(amountCents) || 0;
  const curr = String(targetCurrency || 'EUR').toUpperCase();
  if (curr === 'USD') {
    return Math.round(num * USD_EXCHANGE_RATE);
  }
  return num;
}

/**
 * Formatea una cantidad en céntimos (base EUR) a la moneda indicada con su símbolo correspondiente
 * adaptado al idioma y convención regional (es-ES, en-US, fr-FR).
 * @param {number} amountCents - Importe en céntimos
 * @param {string} currency - 'EUR' | 'USD'
 * @param {string} [locale='es-ES'] - Locale activo
 * @returns {string} Texto formateado (ej: "44,00 €", "€44.00" o "$47.52")
 */
export function formatCurrency(amountCents, currency = 'EUR', locale = 'es-ES') {
  if (amountCents == null) return '';
  const curr = String(currency || 'EUR').toUpperCase();
  const baseCents = Number(amountCents) || 0;
  const activeLocale = locale && ['es-ES', 'en-US', 'fr-FR'].includes(locale) ? locale : 'es-ES';

  if (curr === 'USD') {
    const dollars = (baseCents / 100) * USD_EXCHANGE_RATE;
    return new Intl.NumberFormat(activeLocale, {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(dollars);
  }

  // Por defecto Euro (EUR con formato regional adaptado)
  const euros = baseCents / 100;
  return new Intl.NumberFormat(activeLocale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(euros);
}
