/**
 * @file lib/ear/transcript.js
 * Utilidades puras para la sección "Ear":
 *  - Generación de archivo .txt descargable (sin consumo de IA)
 *  - Formato de fechas (Europe/Madrid) y duraciones de clases largas (~2h)
 *  - Filtrado de historial por faceta, subfaceta, día y búsqueda
 *  - Serie temporal para la gráfica de escuchas a lo largo del tiempo
 */

const MADRID_TZ = 'Europe/Madrid';

export const EAR_AI_SHORTCUTS = Object.freeze([
  {
    id: 'gemini',
    name: 'Gemini',
    href: 'https://gemini.google.com/app',
  },
  {
    id: 'claude',
    name: 'Claude',
    href: 'https://claude.ai/new',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    href: 'https://chatgpt.com/',
  },
]);

export function getEarDateStrMadrid(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: MADRID_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now instanceof Date ? now : new Date(now));
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatEarClock(ms = 0) {
  const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatEarDurationShort(ms = 0) {
  const totalMinutes = Math.max(0, Math.round((Number(ms) || 0) / 60000));
  if (totalMinutes < 1) {
    const secs = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    return `${secs}s`;
  }
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function countWords(text = '') {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function slugPart(str = '', maxLen = 40) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

export function buildEarTxtFilename(session = {}) {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(String(session.date || ''))
    ? session.date
    : getEarDateStrMadrid();
  const subPart = slugPart(session.elementName || session.facetName || 'clase', 32);
  const conceptPart = slugPart(session.concept || 'sesion', 36);
  return [datePart, subPart, conceptPart].filter(Boolean).join('_') + '.txt';
}

export function buildEarTxtContent(session = {}) {
  const dateStr = session.date || getEarDateStrMadrid();
  const facet = String(session.facetName || 'Sin faceta').trim();
  const subfacet = String(session.elementName || 'Sin subfaceta').trim();
  const concept = String(session.concept || 'Sesión de escucha').trim();
  const duration = formatEarClock(session.durationMs || 0);
  const body = String(session.transcript || '').trim();
  const words = countWords(body);

  return [
    `============================================================`,
    `EAR · TRANSCRIPCIÓN DE CLASE`,
    `============================================================`,
    `Fecha:      ${dateStr}`,
    `Faceta:     ${facet}`,
    `Subfaceta:  ${subfacet}`,
    `Concepto:   ${concept}`,
    `Duración:   ${duration}`,
    `Palabras:   ${words}`,
    `============================================================`,
    ``,
    body || '(Sin texto transcrito)',
    ``,
  ].join('\n');
}

export function filterEarSessions(
  sessions = [],
  { facetId = 'all', elementId = 'all', date = '', query = '' } = {}
) {
  const normQuery = String(query || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return (Array.isArray(sessions) ? sessions : []).filter((s) => {
    if (!s) return false;
    if (facetId && facetId !== 'all' && s.facetId !== facetId) return false;
    if (elementId && elementId !== 'all' && s.elementId !== elementId) return false;
    if (date && String(s.date || '').slice(0, 10) !== date) return false;
    if (normQuery) {
      const hay = `${s.concept || ''} ${s.facetName || ''} ${s.elementName || ''} ${s.transcriptPreview || ''}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (!hay.includes(normQuery)) return false;
    }
    return true;
  });
}

function shiftMadridDate(dateStr, deltaDays) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

/**
 * Construye una serie diaria continua para la gráfica de escuchas a lo largo del tiempo,
 * filtrable por faceta y subfaceta.
 */
export function buildEarTimelineSeries(
  sessions = [],
  { facetId = 'all', elementId = 'all', rangeDays = 14, now = new Date() } = {}
) {
  const safeDays = Math.max(7, Math.min(90, Math.round(Number(rangeDays) || 14)));
  const todayStr = getEarDateStrMadrid(now);
  const startStr = shiftMadridDate(todayStr, -(safeDays - 1));

  const filtered = filterEarSessions(sessions, { facetId, elementId });
  const byDate = new Map();

  for (let i = 0; i < safeDays; i += 1) {
    const dayStr = shiftMadridDate(startStr, i);
    byDate.set(dayStr, {
      date: dayStr,
      shortLabel: `${dayStr.slice(8, 10)}/${dayStr.slice(5, 7)}`,
      durationMs: 0,
      minutes: 0,
      sessionsCount: 0,
      wordCount: 0,
    });
  }

  let totalDurationMs = 0;
  let totalSessions = 0;
  let totalWords = 0;

  for (const s of filtered) {
    const dayStr = String(s.date || '').slice(0, 10);
    const bucket = byDate.get(dayStr);
    if (!bucket) continue;
    const ms = Math.max(0, Number(s.durationMs) || 0);
    const words = Math.max(0, Number(s.wordCount) || countWords(s.transcript || ''));
    bucket.durationMs += ms;
    bucket.minutes = Math.round(bucket.durationMs / 60000);
    bucket.sessionsCount += 1;
    bucket.wordCount += words;
    totalDurationMs += ms;
    totalSessions += 1;
    totalWords += words;
  }

  const points = Array.from(byDate.values());
  const maxMinutes = points.reduce((acc, p) => Math.max(acc, p.minutes), 0);

  return {
    points,
    rangeDays: safeDays,
    startDate: startStr,
    endDate: todayStr,
    maxMinutes: Math.max(10, maxMinutes),
    totalDurationMs,
    totalMinutes: Math.round(totalDurationMs / 60000),
    totalSessions,
    totalWords,
  };
}
