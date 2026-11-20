/**
 * Frases sutiles y editoriales para el asistente corporativo del dashboard principal.
 * Se alternan en cada entrada a la web e integran el nombre del usuario autenticado.
 */

export const DASHBOARD_GREETING_PROMPTS = [
  '¿Qué quieres saber hoy, {name}?',
  '¿Qué te falta, {name}?',
  'Tú pide, yo te lo organizo.',
  'Mejor que ayer, peor que mañana.',
  'Todo en orden, {name}. ¿Por dónde empezamos?',
  'Poco ruido, foco claro. ¿Qué revisamos, {name}?',
  'Ponemos orden en tus frentes de hoy, {name}.',
  'Cada entrega cuenta, {name}. ¿Qué priorizamos?',
  'Tu inercia habla por ti, {name}. ¿Qué toca ahora?',
  'Mira el panorama completo antes de mover ficha.',
  'Un paso limpio hoy pesa más que diez mañana.',
  '¿Revisamos tus entregas o ajustamos tus dimensiones, {name}?',
  'Menos fricción, más criterio. Dime qué necesitas.',
  'Tu panel está listo, {name}. ¿Qué quieres consultar?',
  'Lo importante primero, {name}. ¿Qué despejamos?',
  'Disciplina tranquila. ¿En qué te ayudo hoy?',
  'Tus datos, tu ritmo, {name}. ¿Cuál es el siguiente paso?',
  'Despeja lo urgente para proteger lo importante.',
  'Una consulta rápida y seguimos avanzando, {name}.',
  'Aquí tienes tu sistema en claro, {name}. ¿Qué analizamos?',
];

export function resolveShortDisplayName(rawName) {
  const cleaned = String(rawName || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.split(' ')[0];
}

export function formatDashboardGreeting(template, rawName) {
  const tpl = String(template || DASHBOARD_GREETING_PROMPTS[0]);
  const shortName = resolveShortDisplayName(rawName);
  if (!shortName) {
    return tpl
      .replace(/,\s*\{name\}/g, '')
      .replace(/\{name\}\s*,?\s*/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return tpl.replace(/\{name\}/g, shortName);
}

/**
 * Picks a new greeting index guaranteed to differ from `previousIndex`
 * so every visit/reload feels fresh without repeating back-to-back.
 */
export function pickNextGreetingIndex(previousIndex, total = DASHBOARD_GREETING_PROMPTS.length, randomValue = Math.random()) {
  if (!Number.isInteger(total) || total <= 1) return 0;
  const normalizedPrev =
    Number.isInteger(previousIndex) && previousIndex >= 0 && previousIndex < total
      ? previousIndex
      : -1;

  const clampedRand = Number.isFinite(randomValue) ? Math.min(0.999999, Math.max(0, randomValue)) : 0;
  if (normalizedPrev === -1) {
    return Math.floor(clampedRand * total);
  }
  const step = 1 + Math.floor(clampedRand * (total - 1));
  return (normalizedPrev + step) % total;
}
