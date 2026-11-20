/**
 * @file lib/outlook/emailRules.js
 * Reglas deterministas (0 créditos de IA) del pipeline de correo universitario.
 *
 * NORMA DE AHORRO DE CRÉDITOS (orden estricto, nunca se salta un paso):
 *   1. Sin señal de correo nuevo (webhook de Microsoft Graph) → no se lee nada.
 *   2. Correo ya visto (ID en `seenIds`) → nunca se vuelve a leer ni analizar.
 *   3. Correo promocional / newsletter / masivo → se descarta sin llamar a la IA.
 *   4. Correo sin ninguna señal académica → se descarta sin llamar a la IA.
 *   5. Solo lo que sobrevive llega a Groq, en UNA llamada por lote.
 *
 * REGLA DE PRIORIDAD:
 *   Solo se notifica al móvil una alerta real (nota, entrega a punto de vencer,
 *   examen, aviso urgente) QUE ADEMÁS esté asignada a una subfaceta.
 *   Todo lo demás (incluida una tarea sin subfaceta) queda en estado "por leer".
 */

import crypto from 'node:crypto';

export const MAX_SEEN_IDS = 600;
export const MAX_AI_BATCH = 10;
export const DUE_SOON_WINDOW_MS = 72 * 60 * 60 * 1000;

export const ALERT_CATEGORIES = Object.freeze({
  GRADE: 'grade_alert',
  DUE_SOON: 'due_soon_alert',
  EXAM: 'exam_alert',
  URGENT: 'urgent_notice',
  INFO: 'academic_info',
  IGNORE: 'ignore',
});

const PRIORITY_CATEGORIES = new Set([
  ALERT_CATEGORIES.GRADE,
  ALERT_CATEGORIES.DUE_SOON,
  ALERT_CATEGORIES.EXAM,
  ALERT_CATEGORIES.URGENT,
]);

export const READ_STATE_POR_LEER = 'por_leer';
export const READ_STATE_LEIDO = 'leido';

export function normalizeForMatch(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9@.\s%-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Huella estable y corta de un mensaje (internetMessageId es estable entre carpetas). */
export function messageFingerprint(message = {}) {
  const raw = String(message.internetMessageId || message.id || '').trim();
  if (!raw) return '';
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 20);
}

function senderAddress(message = {}) {
  return String(
    message.from?.emailAddress?.address || message.sender?.emailAddress?.address || message.from || ''
  )
    .trim()
    .toLowerCase();
}

function senderDomain(message = {}) {
  const addr = senderAddress(message);
  const at = addr.lastIndexOf('@');
  return at >= 0 ? addr.slice(at + 1) : '';
}

/** Dominio raíz (ej. alumnos.uni.es → uni.es) para comparar remitentes universitarios. */
export function rootDomain(domain = '') {
  const parts = String(domain || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const sld = parts[parts.length - 2];
  if (['co', 'com', 'ac', 'edu', 'org', 'gob', 'gov'].includes(sld) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

function headerValue(message, name) {
  const list = Array.isArray(message.internetMessageHeaders) ? message.internetMessageHeaders : [];
  const found = list.find((h) => String(h?.name || '').toLowerCase() === name);
  return found ? String(found.value || '').toLowerCase() : '';
}

const ACADEMIC_RE =
  /\b(calificacion|calificaciones|nota|notas|calificado|evaluacion|examen|examenes|parcial|final|recuperacion|convocatoria|revision|entrega|entregas|tarea|tareas|practica|practicas|trabajo|plazo|vence|vencimiento|fecha limite|deadline|due|assignment|grade|graded|quiz|cuestionario|moodle|aula virtual|campus virtual|blackboard|canvas|classroom|teams|asignatura|profesor|profesora|docente|tutoria|clase|aula|acta|actas|matricula|secretaria)\b/;

const PROMO_SUBJECT_RE =
  /(\boferta|\bofertas|descuento|\d+\s?%\s?(dto|off|descuento)|rebajas|black friday|cyber monday|sorteo|gana un|gratis|promocion|promo\b|cupon|codigo promocional|ultima oportunidad|ultimas unidades|newsletter|boletin|suscribete|webinar|no te lo pierdas|exclusivo para ti|envio gratis|compra ya|black week|outlet|unsubscribe)/;

const PROMO_SENDER_RE =
  /^(newsletter|news|marketing|promo|promociones|ofertas|offers|deals|info|hello|hola|noreply-marketing|mailing|comunicacion|eventos)[@.+-]/;

const PROMO_BODY_RE = /(darse de baja|darte de baja|cancelar suscripcion|unsubscribe|ver en el navegador|view in browser)/;

/**
 * ¿El correo tiene alguna señal académica real? (asunto, remitente universitario o LMS).
 */
export function hasAcademicSignal(message = {}, { universityDomain = '' } = {}) {
  const text = normalizeForMatch(`${message.subject || ''} ${message.bodyPreview || ''}`);
  if (ACADEMIC_RE.test(text)) return true;
  const domain = senderDomain(message);
  if (universityDomain && domain && rootDomain(domain) === rootDomain(universityDomain)) return true;
  if (/moodle|blackboard|instructure|classroom\.google|aulavirtual|campusvirtual/.test(domain)) return true;
  return false;
}

/**
 * Filtro promocional determinista. Un correo con señales académicas fuertes desde el
 * dominio de la universidad nunca se descarta aunque lleve cabeceras de envío masivo
 * (Moodle suele enviar con `Precedence: bulk`).
 */
export function isPromotionalEmail(message = {}, { universityDomain = '' } = {}) {
  const subject = normalizeForMatch(message.subject);
  const preview = normalizeForMatch(message.bodyPreview);
  const sender = senderAddress(message);
  const domain = senderDomain(message);
  const fromUniversity =
    Boolean(universityDomain && domain) && rootDomain(domain) === rootDomain(universityDomain);
  const academicText = ACADEMIC_RE.test(`${subject} ${preview}`);

  if (fromUniversity && academicText) return false;

  let score = 0;
  if (PROMO_SUBJECT_RE.test(subject)) score += 2;
  if (PROMO_SENDER_RE.test(sender)) score += 1;
  if (PROMO_BODY_RE.test(preview)) score += 1;
  if (headerValue(message, 'list-unsubscribe')) score += 2;
  const precedence = headerValue(message, 'precedence');
  if (/bulk|list|junk/.test(precedence)) score += 1;
  if (headerValue(message, 'x-campaign') || headerValue(message, 'x-mailchimp-campaign')) score += 2;
  if (String(message.inferenceClassification || '').toLowerCase() === 'other') score += 1;

  if (academicText && !PROMO_SUBJECT_RE.test(subject)) score -= 2;
  return score >= 2;
}

/**
 * Puerta determinista previa a la IA. Devuelve qué mensajes necesitan análisis.
 */
export function gateMessagesForTriage(messages = [], { seenIds = [], universityDomain = '' } = {}) {
  const seen = new Set(Array.isArray(seenIds) ? seenIds : []);
  const result = {
    alreadySeen: 0,
    promo: [],
    nonAcademic: [],
    candidates: [],
    newFingerprints: [],
  };

  for (const msg of Array.isArray(messages) ? messages : []) {
    if (!msg || msg['@removed']) continue;
    const fp = messageFingerprint(msg);
    if (!fp) continue;
    if (seen.has(fp)) {
      result.alreadySeen += 1;
      continue;
    }
    seen.add(fp);
    result.newFingerprints.push(fp);
    const enriched = { ...msg, fingerprint: fp };
    if (isPromotionalEmail(msg, { universityDomain })) {
      result.promo.push(enriched);
    } else if (!hasAcademicSignal(msg, { universityDomain })) {
      result.nonAcademic.push(enriched);
    } else {
      result.candidates.push(enriched);
    }
  }
  return result;
}

/** Mantiene una ventana acotada de IDs vistos (los más recientes al final). */
export function mergeSeenIds(previous = [], fresh = [], max = MAX_SEEN_IDS) {
  const merged = [...(Array.isArray(previous) ? previous : []), ...(Array.isArray(fresh) ? fresh : [])];
  const unique = Array.from(new Set(merged));
  return unique.slice(Math.max(0, unique.length - max));
}

/**
 * REGLA DE PRIORIDAD. Una alerta solo es prioritaria (y se envía al móvil) si:
 *  - es una categoría de alerta real, y
 *  - está asignada a una subfaceta (`subfacetId`), y
 *  - si es "a punto de vencer", vence dentro de las próximas 72 h (o no se conoce la fecha).
 * Una tarea/alerta sin subfaceta NUNCA es prioritaria: queda "por leer".
 */
export function decideAlertPriority(alert = {}, nowMs = Date.now()) {
  const category = String(alert.category || '');
  const hasSubfacet = Boolean(String(alert.subfacetId || alert.elementId || '').trim());
  const isRealAlert = PRIORITY_CATEGORIES.has(category);

  let dueOk = true;
  if (category === ALERT_CATEGORIES.DUE_SOON && alert.dueIso) {
    const dueMs = Date.parse(alert.dueIso);
    if (Number.isFinite(dueMs)) {
      dueOk = dueMs >= nowMs - 60 * 60 * 1000 && dueMs - nowMs <= DUE_SOON_WINDOW_MS;
    }
  }

  const isPriority = Boolean(isRealAlert && hasSubfacet && dueOk);
  let reason = 'prioritaria';
  if (!isRealAlert) reason = 'informativa';
  else if (!hasSubfacet) reason = 'sin_subfaceta';
  else if (!dueOk) reason = 'fuera_de_ventana';

  return {
    isPriority,
    shouldPush: isPriority,
    readState: READ_STATE_POR_LEER,
    reason,
  };
}
