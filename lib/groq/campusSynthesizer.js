import crypto from 'node:crypto';
import Groq from 'groq-sdk';
import {
  parseGroqString,
  matchAssociations,
} from '@/lib/groq/facetParser';

const MADRID_TZ = 'Europe/Madrid';

const SPANISH_MONTHS = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

const FULL_DATE_RE =
  /(?:(?:lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo),?\s*)?(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)(?:\s+de\s+(\d{4}))?(?:\s*,?\s*(?:a\s+las\s+)?(\d{1,2}):(\d{2}))?/i;

const RELATIVE_DATE_RE =
  /(hoy|mañana|manana|ayer)(?:\s*,?\s*(?:a\s+las\s+)?(\d{1,2}):(\d{2}))?/i;

/**
 * Strip HTML tags and collapse whitespace cleanly.
 */
export function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function madridOffsetAt(probe) {
  try {

    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: MADRID_TZ,
      timeZoneName: 'shortOffset',
    }).formatToParts(probe);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT+1';
    const m = tzPart.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (!m) return '+01:00';
    const sign = m[1];
    const hh = pad2(Number(m[2]));
    const mm = pad2(Number(m[3] || 0));
    return `${sign}${hh}:${mm}`;
  } catch {
    return '+01:00';
  }
}

export function formatMadridIsoFromDate(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MADRID_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (t) => parts.find((p) => p.type === t)?.value;
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  const offset = madridOffsetAt(date);

  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${offset}`;
}

export function formatMadridIsoFromParts(year, month, day, hour = 23, minute = 59) {
  const civil = `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:00`;
  // Test the two Madrid offsets at the actual instant, including transition nights.
  for (const offset of ['+02:00', '+01:00']) {
    if (madridOffsetAt(new Date(civil + offset)) === offset) return civil + offset;
  }
  return null;
}

function getMadridCalendarDate(referenceNow) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MADRID_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceNow);
  return {
    year: Number(parts.find((p) => p.type === 'year')?.value),
    month: Number(parts.find((p) => p.type === 'month')?.value),
    day: Number(parts.find((p) => p.type === 'day')?.value),
  };
}

/**
 * Strip academic shift/group markers (e.g. "- MAÑANA A - 1Q", "turno de mañana")
 * so relative-date parsing does not mistake a course shift for tomorrow's date.
 */
function stripCourseShiftWords(text) {
  return String(text || '')
    .replace(/-\s*MAÑANA\b(?:\s+[A-Z0-9]{1,3})?/gi, ' ')
    .replace(/\b(?:turno|grupo|horario|clase)\s+(?:de\s+)?(?:la\s+)?mañana\b/gi, ' ')
    .replace(/\b(?:por\s+la|de)\s+mañana\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse Spanish Moodle dates (full, year-less, relative, or unix timestamp) into Europe/Madrid ISO-8601.
 */
export function parseSpanishMoodleDate(input, referenceNow = new Date()) {
  if (input === null || input === undefined || input === '') return null;

  if (typeof input === 'number' && Number.isFinite(input) && input > 100000000) {
    const ms = input > 1e12 ? input : input * 1000;
    return formatMadridIsoFromDate(new Date(ms));
  }

  const text = stripHtml(String(input));
  if (!text) return null;

  // Check if ISO string already
  if (/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      return formatMadridIsoFromDate(parsed);
    }
  }

  // Check relative words: Hoy, Mañana, Ayer (ignoring course shift tokens like "- MAÑANA A")
  const relText = stripCourseShiftWords(text);
  const relMatch = relText.match(RELATIVE_DATE_RE);
  if (relMatch) {
    const word = relMatch[1].toLowerCase();
    const base = getMadridCalendarDate(referenceNow);
    const dt = new Date(Date.UTC(base.year, base.month - 1, base.day));
    if (word === 'mañana' || word === 'manana') dt.setUTCDate(dt.getUTCDate() + 1);
    if (word === 'ayer') dt.setUTCDate(dt.getUTCDate() - 1);

    const hour = relMatch[2] !== undefined ? Number(relMatch[2]) : 23;
    const minute = relMatch[3] !== undefined ? Number(relMatch[3]) : 59;
    return formatMadridIsoFromParts(
      dt.getUTCFullYear(),
      dt.getUTCMonth() + 1,
      dt.getUTCDate(),
      hour,
      minute
    );
  }

  // Check full or year-less Spanish date
  const m = text.match(FULL_DATE_RE);
  if (!m) return null;

  const day = Number(m[1]);
  const monthWord = m[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const month = SPANISH_MONTHS[monthWord];
  if (!month || day < 1 || day > 31) return null;

  const refDate = getMadridCalendarDate(referenceNow);
  let year = m[3] ? Number(m[3]) : refDate.year;
  if (!m[3] && month < refDate.month - 4) {
    // Academic semester wrap-around (e.g., syncing in November for January/February deadline)
    year = refDate.year + 1;
  }

  const hour = m[4] !== undefined ? Number(m[4]) : 23;
  const minute = m[5] !== undefined ? Number(m[5]) : 59;

  return formatMadridIsoFromParts(year, month, day, hour, minute);
}

/**
 * Extract primary and optional late-submission deadlines from Spanish notification text.
 */
export function extractDeadlineDetails(rawText, referenceNow = new Date()) {
  const text = stripHtml(rawText);
  let dueText = '';
  let dueIso = null;
  let lateDueText = '';
  let lateDueIso = null;

  const mPrimary = text.match(
    /(?:venci[oó]|vence|fecha\s+l[ií]mite(?:\s+de\s+entrega)?)\s*(?:el)?\s*([^.\n]+)/i
  );
  if (mPrimary) {
    const candidate = mPrimary[1].trim();
    const parsed = parseSpanishMoodleDate(candidate, referenceNow);
    if (parsed) {
      dueText = candidate;
      dueIso = parsed;
    }
  }

  const mLate = text.match(
    /(?:entregarla|entrega\s+tard[ií]a|ampliaci[oó]n)[^.\n]*?(?:el\s+)?([^.\n]+)/i
  );
  if (mLate) {
    const candidate = mLate[1].trim();
    const parsed = parseSpanishMoodleDate(candidate, referenceNow);
    if (parsed && parsed !== dueIso) {
      lateDueText = candidate;
      lateDueIso = parsed;
    }
  }

  if (!dueIso) {
    // Only extract explicit calendar dates from unstructured body prose (never bare relative words)
    const mMatch = text.match(FULL_DATE_RE);
    if (mMatch) {
      const fallbackParsed = parseSpanishMoodleDate(mMatch[0], referenceNow);
      if (fallbackParsed) {
        dueIso = fallbackParsed;
        dueText = mMatch[0].trim();
      }
    }
  }

  return { dueText, dueIso, lateDueText, lateDueIso };
}

/**
 * Clean subject names like "2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q" -> "Sistemas de Propulsión" / readable short name.
 */
export function formatCourseShortName(courseName) {
  if (!courseName) return 'Universidad';
  let s = String(courseName).trim();
  // Strip leading numeric course code ("2356 - ") and trailing campus/group markers (" - MAÑANA A - 1Q")
  s = s.replace(/^\d{3,6}\s*-\s*/, '');
  s = s.replace(/\s*-\s*(?:MAÑANA|TARDE|GRUPO|TURNO)\b.*$/i, '');
  s = s.replace(/\s*-\s*[12]Q\s*$/i, '').trim();

  if (s === s.toUpperCase() && s.length > 4) {
    const minorWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'para']);
    s = s
      .toLowerCase()
      .split(/\s+/)
      .map((word, idx) =>
        idx > 0 && minorWords.has(word)
          ? word
          : word.charAt(0).toUpperCase() + word.slice(1)
      )
      .join(' ');
  }
  return s.slice(0, 60) || 'Universidad';
}

const ACCENT_WORD_MAP = {
  propulsion: 'Propulsión',
  aerodinamica: 'Aerodinámica',
  subsonica: 'Subsónica',
  supersonica: 'Supersónica',
  electronica: 'Electrónica',
  mecanica: 'Mecánica',
  solidos: 'Sólidos',
  aeronautica: 'Aeronáutica',
  aeronauticas: 'Aeronáuticas',
  algebra: 'Álgebra',
  calculo: 'Cálculo',
  fisica: 'Física',
  quimica: 'Química',
  estadistica: 'Estadística',
  informatica: 'Informática',
  automatica: 'Automática',
  matematica: 'Matemática',
  matematicas: 'Matemáticas',
  tecnologia: 'Tecnología',
  tecnologias: 'Tecnologías',
  ingenieria: 'Ingeniería',
  practica: 'Práctica',
  practicas: 'Prácticas',
  evaluacion: 'Evaluación',
  tematica: 'Temática',
  presentacion: 'Presentación',
  eleccion: 'Elección',
  realizacion: 'Realización',
};

function restoreSpanishAccentsInTitle(str) {
  return String(str || '').replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g, (word) => {
    const lower = word
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (ACCENT_WORD_MAP[lower]) {
      return ACCENT_WORD_MAP[lower];
    }
    return word;
  });
}

/**
 * Produces a 100% deterministic, constant, simplified abbreviated subject nomenclature
 * so all tasks belonging to the same course always share the exact same short label.
 * Examples:
 * - "2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q" -> "Sist. Propulsión"
 * - "2356 - FUNDAMENTOS DE ELECTRONICA AEROESPACIAL - MAÑANA A - 1Q" -> "Electrónica"
 * - "2356 - AERODINAMICA SUBSONICA Y SUPERSONICA - MAÑANA A - 1Q" -> "Aerodinámica"
 * - "2356 - MECANICA DE SOLIDOS Y ESTRUCTURAS AERONAUTICAS - MAÑANA A - 1Q" -> "Mec. Sólidos"
 * - "2356 - ALEACIONES AEROESPACIALES - MAÑANA A - 1Q" -> "Aleaciones"
 */
export function formatCourseAbbreviation(courseName) {
  if (!courseName) return 'Universidad';
  let base = formatCourseShortName(courseName);
  base = base.replace(/^\[[^\]]+\]\s*/, '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  base = restoreSpanishAccentsInTitle(base);

  // Strip verbose academic wrapper prefixes when followed by discipline noun
  base = base.replace(
    /^(?:Fundamentos|Introducci[oó]n|Principios|Bases|Elementos|Teor[ií]a)\s+(?:de\s+la\s+|del\s+|de\s+los\s+|de\s+las\s+|de\s+|a\s+la\s+|al\s+|a\s+)/i,
    ''
  );

  // Abbreviate structural prefixes consistently
  base = base
    .replace(/^Sistemas\s+(?:de\s+)?/i, 'Sist. ')
    .replace(/^Mec[aá]nica\s+(?:de\s+los\s+|de\s+)?/i, 'Mec. ')
    .replace(/^Ingenier[ií]a\s+(?:de\s+la\s+|del\s+|de\s+)?/i, 'Ing. ')
    .replace(/^Estructuras?\s+(?:de\s+)?/i, 'Estr. ')
    .replace(/^Arquitectura\s+(?:de\s+)?/i, 'Arq. ')
    .replace(/^Programaci[oó]n\s+(?:de\s+|en\s+)?/i, 'Prog. ')
    .replace(/^Laboratorio\s+(?:de\s+)?/i, 'Lab. ')
    .replace(/^Direcci[oó]n\s+(?:de\s+)?/i, 'Dir. ')
    .replace(/^Gesti[oó]n\s+(?:de\s+)?/i, 'Gest. ')
    .replace(/^Tecnolog[ií]as?\s+(?:de\s+la\s+|del\s+|de\s+)?/i, 'Tecn. ')
    .replace(/^Matem[aá]ticas?\s+(?:para\s+)?/i, 'Mat. ')
    .replace(/^Estad[ií]stica\s+(?:aplicada\s+)?/i, 'Estad. ');

  // Strip secondary compound clauses ("y Supersónica", "y Estructuras Aeronáuticas", "Subsónica y Supersónica")
  base = base
    .replace(/\s+Subs[oó]nica\s+y\s+Supers[oó]nica.*$/i, '')
    .replace(/\s+y\s+Estructuras\s+Aeron[aá]uticas.*$/i, '')
    .replace(/\s+(?:Aeroespacial(?:es)?|Aeron[aá]utica(?:s)?|Aplicada(?:s)?|General(?:es)?)\b/gi, '')
    .replace(/\s+[yYeE]\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]{4,}.*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return base.slice(0, 26) || formatCourseShortName(courseName).slice(0, 26) || 'Universidad';
}

/**
 * Clean Moodle activity title noise (e.g. " se cierra", "00: ", "Abre en ...:").
 */
export function cleanActivityTitle(title) {
  let s = stripHtml(title)
    .replace(/^\[ENTREGADA\]\s*/i, '')
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(/^\d{3,6}\s*-\s*[^:]+:\s*/i, '')
    .replace(/^(?:Abre|Cierra|Disponible|Vence|Vencida)\s+en\s+.*?\d{1,2}:\d{2}:\s*/i, '')
    .replace(/^(?:Abre|Cierra|Disponible|Vence|Vencida)\s+en\s+[^:]+:\s*/i, '')
    .replace(/^(?:Vencida:\s*|Vence[^:]*:\s*|Usted ha realizado su entrega en la tarea\s*|Re:\s*)/i, '')
    .replace(/^\d{1,2}:\s+/, '')
    .replace(/\s+se\s+cierra$/i, '')
    .replace(/\s*_+\s*Individualizado\b/i, ' (Individual)')
    .replace(/Problema\/s\b/gi, 'Problemas')
    .trim();

  if (s === s.toUpperCase() && s.length > 5) {
    const minorWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'para', 'por']);
    s = s
      .toLowerCase()
      .split(/\s+/)
      .map((word, idx) =>
        idx > 0 && minorWords.has(word)
          ? word
          : word.charAt(0).toUpperCase() + word.slice(1)
      )
      .join(' ');
  }

  return restoreSpanishAccentsInTitle(s);
}

/**
 * Synthesizes a concise, clean general concept for a task (stripping course repetition, raw noise, and verbose suffixes).
 */
export function formatTaskGeneralConcept(task = {}) {
  const rawBase =
    (task.generalConcept && String(task.generalConcept).trim()) ||
    (task.shortTitle && String(task.shortTitle).trim()) ||
    cleanActivityTitle(task.title || task.calendarEvent?.summary || 'Entrega');

  let concept = cleanActivityTitle(rawBase);

  // Transform common university deliverable phrasing into concise concepts
  concept = concept
    .replace(/^Trabajo\s+por\s+Equipos\s+Entrega\s+Parcial$/i, 'Entrega Parcial · Trabajo en Equipo')
    .replace(/^Memoria\s+del\s+Trabajo\s+por\s+Equipos$/i, 'Memoria · Trabajo en Equipo')
    .replace(/^Trabajo\s+por\s+Equipos\s+Presentaci[oó]n$/i, 'Presentación · Trabajo en Equipo')
    .replace(
      /^Evaluaci[oó]n\s+del\s+trabajo\s+por\s+parte\s+de\s+los\s+compa[ñn]eros(?:\s+de\s+equipo)?\s*(?:\(Individual\))?$/i,
      'Evaluación por Compañeros (Individual)'
    )
    .replace(
      /^Elecci[oó]n\s+de\s+grupos\s+para\s+realizaci[oó]n\s+del\s+proyecto$/i,
      'Elección de Grupos de Proyecto'
    )
    .replace(/^Entrega\s+de\s+Grupos\s+y\s+Tem[aá]tica\s+del\s+Trabajo$/i, 'Entrega de Grupos y Temática')
    .replace(/^Tem[aá]tica\s+trabajo\s+asignatura$/i, 'Temática del Trabajo')
    .replace(/\s+-\s+([A-Za-z0-9\s]{1,18})$/, ' ($1)');

  if (
    task.type === 'quiz' &&
    !/^(?:Cuestionario|Test|Examen|Evaluaci[oó]n|Prueba|Parcial)\b/i.test(concept)
  ) {
    concept = `Cuestionario: ${concept}`;
  }

  return concept.slice(0, 58) || 'Entrega académica';
}

/**
 * Build a deterministic, cross-PC stable taskKey from canonical Moodle URL or course+title.
 */
export function buildDeterministicTaskKey(universityId = 'urjc', rawTask = {}) {
  const uni = String(universityId || 'urjc').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const url = String(rawTask.url || rawTask.contexturl || '');
  const modMatch = url.match(/\/mod\/([a-z0-9_]+)\/view\.php\?[^#]*\bid=(\d+)/i);
  if (modMatch) {
    return `${uni}_${modMatch[1].toLowerCase()}_${modMatch[2]}`;
  }
  const calMatch = url.match(/\/calendar\/view\.php\?[^#]*\bevent=(\d+)/i);
  if (calMatch) {
    return `${uni}_cal_${calMatch[1]}`;
  }
  const courseId = rawTask.courseId ? `c${rawTask.courseId}` : 'gen';
  const slug = cleanActivityTitle(rawTask.title || 'tarea')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  return `${uni}_${courseId}_${slug || 'item'}`;
}

/**
 * Deterministic short hash used to detect meaningful task changes across syncs/devices.
 */
export function computeTaskContentHash(task) {
  const canonical = [
    task.title || '',
    task.courseName || '',
    task.dueIso || '',
    task.lateDueIso || '',
    task.status || '', task.submissionStatus || '', task.type || '', Boolean(task.hiddenFromStudents),
    (task.description || '').slice(0, 240),
  ].join('|');

  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

/**
 * Semantic hash covering ONLY fields that affect Groq AI classification (course/title/description/url).
 * If only status (e.g. pending -> entregada) or deadline changed, we avoid spending an AI call.
 */
export function computeSemanticTaskHash(task) {
  const canonical = [
    cleanActivityTitle(task.title || ''),
    task.courseName || '',
    task.url || '', task.type || '', Boolean(task.hiddenFromStudents), task.eventtype || '',
    (task.description || '').slice(0, 240),
  ].join('|');

  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

/**
 * Determine whether the effective deadline (preferring open late-submission window if present) is already past.
 */
export function isEffectiveDeadlinePast(dueIso, lateDueIso = null, referenceNow = new Date()) {
  const effective = lateDueIso || dueIso;
  if (!effective) return false;
  const ms = new Date(effective).getTime();
  if (Number.isNaN(ms)) return false;
  return ms < referenceNow.getTime();
}

const NEGATIVE_SUBMISSION_RE =
  /(?:no\s+se\s+ha\s+enviado|no\s+se\s+han\s+realizado\s+env[ií]os|todav[ií]a\s+no\s+se\s+han\s+realizado|sin\s+entregar|sin\s+entrega|no\s+entregado|no\s+enviado|nothing\s+has\s+been\s+submitted|no\s+submissions?\s+have\s+been\s+made|not\s+submitted|no\s+attempt|agregar\s+entrega|add\s+submission|intenta\s+resolver|attempt\s+quiz|borrador|draft)/i;

const POSITIVE_SUBMISSION_RE =
  /(?:enviado\s+para\s+calificar|submitted\s+for\s+grading|usted\s+ha\s+realizado\s+su\s+entrega|ha\s+realizado\s+su\s+entrega|\bentregado\b|\bentregada\b|\bcalificado\b|\bgraded\b|\bsubmitted\b)/i;

const HIDDEN_FACULTY_TEXT_RE =
  /(?:no\s+mostrado\s+a\s+los\s+estudiantes|oculto\s+para\s+(?:los\s+)?estudiantes|hidden\s+from\s+students|disponible\s+pero\s+no\s+visible|s[oó]lo\s+profesor(?:es|ado)?|s[oó]lo\s+docentes|uso\s+interno(?:\s+docente)?|interno\s+(?:de\s+)?profesor(?:es|ado)?|[aá]rea\s+docente|coordinaci[oó]n\s+docente|reuni[oó]n\s+(?:de\s+)?(?:departamento|claustro|profesorado|[aá]rea|comisi[oó]n)|pendientes?\s+de\s+calificar|requiere\s+calificaci[oó]n|needs\s+grading)/i;

const FACULTY_ACTION_RE =
  /(?:\b(?:subir|publicar|cargar|preparar|actualizar|colgar|compartir|elaborar|redactar|maquetar)\s+(?:las?\s+|los?\s+|el\s+|un[oa]?\s+)?(?:diapositivas?|transparencias?|apuntes|temario|gu[ií]a\s+docente|enunciados?|r[uú]bricas?|ex[aá]menes|calificaciones|notas|actas|material(?:es)?\s+docente|material\s+de\s+clase|archivo\s+['"]?[^'"]{2,40}['"]?\s+antes\s+del)\b|\b(?:corregir|calificar)\s+(?:las?\s+|los?\s+)?(?:entregas?|pr[aá]cticas?|ex[aá]menes|trabajos?|parcial(?:es)?)\b|\bsubir\s+diapositivas?\b|\bpublicar\s+notas\b|\bcerrar\s+actas\b|\bactas\s+de\s+evaluaci[oó]n\b)/i;

export function isNegativeSubmissionStatus(text) {
  return NEGATIVE_SUBMISSION_RE.test(String(text || ''));
}

export function isPositiveSubmissionStatus(text) {
  const value = String(text || '');
  if (!value.trim() || NEGATIVE_SUBMISSION_RE.test(value)) return false;
  return POSITIVE_SUBMISSION_RE.test(value);
}

export function classifyTaskStatus(submissionStatus, rawTitle, dueIso, referenceNow, lateDueIso = null) {
  const sub = String(submissionStatus || '').toLowerCase().trim();
  const title = String(rawTitle || '').toLowerCase();

  // Check explicit non-submitted phrasing BEFORE positive keywords (e.g. "No se ha enviado nada" contains "enviado")
  const hasExplicitNegativeSub = Boolean(sub && NEGATIVE_SUBMISSION_RE.test(sub));
  if (!hasExplicitNegativeSub) {
    if (
      POSITIVE_SUBMISSION_RE.test(sub) ||
      /(?:usted\s+ha\s+realizado\s+su\s+entrega|ha\s+realizado\s+su\s+entrega)/i.test(title)
    ) {
      return 'entregada';
    }
  }

  if (lateDueIso) {
    const lateMs = new Date(lateDueIso).getTime();
    if (!Number.isNaN(lateMs) && lateMs >= referenceNow.getTime()) {
      return 'pendiente';
    }
  }
  if (dueIso) {
    const dueMs = new Date(dueIso).getTime();
    if (!Number.isNaN(dueMs)) {
      return dueMs < referenceNow.getTime() ? 'vencida' : 'pendiente';
    }
  }
  if (title.startsWith('vencida:') || /venci[oó]/i.test(title)) {
    return 'vencida';
  }
  return 'pendiente';
}

/**
 * Determine whether a Moodle item is an internal faculty/teacher task (hidden from students).
 */
export function detectFacultyInternalTask(task = {}) {
  const url = String(task.url || task.contexturl || '');
  const sub = String(task.submissionStatus || task.actionName || '');
  const title = String(task.title || task.subject || '');
  const description = String(task.description || task.fulltext || '');
  const summaryNote = String(task.summaryNote || '');
  const sources = Array.isArray(task.sources) ? task.sources : [];
  const combined = `${title} ${description} ${summaryNote} ${sub}`;

  if (
    task.hiddenFromStudents === true ||
    task.visible === false ||
    task.visible === 0 ||
    task.eventtype === 'gradingdue' ||
    /^(?:calificar|grade)\b/i.test(sub.trim()) ||
    HIDDEN_FACULTY_TEXT_RE.test(combined)
  ) {
    return {
      isFacultyInternal: true,
      audience: 'faculty_internal',
      reason: 'Actividad interna docente u oculta para estudiantes.',
    };
  }

  if (/\/mod\/(?:resource|folder|page|book)\//i.test(url)) {
    return {
      isFacultyInternal: true,
      audience: 'faculty_internal',
      reason: 'Gestión docente de material o diapositivas en Aula Virtual.',
    };
  }

  if (FACULTY_ACTION_RE.test(`${title} ${description} ${summaryNote}`)) {
    return {
      isFacultyInternal: true,
      audience: 'faculty_internal',
      reason: 'Tarea interna docente (gestión de materiales, evaluación o coordinación).',
    };
  }

  const isCalendarOnly =
    task.type === 'calendar_event' ||
    (sources.length > 0 && sources.every((s) => s === 'calendar'));
  if (
    isCalendarOnly &&
    !/\/mod\/(?:assign|quiz|workshop|lti)\//i.test(url) &&
    !isNegativeSubmissionStatus(sub) &&
    !isPositiveSubmissionStatus(sub) &&
    !/\b(?:entrega\s+final|examen\s+final|parcial\s+[ivx1-9]|prueba\s+evaluable)\b/i.test(title)
  ) {
    return {
      isFacultyInternal: true,
      audience: 'faculty_internal',
      reason: 'Planificación docente en calendario sin buzón de entrega para alumnos.',
    };
  }

  return {
    isFacultyInternal: false,
    audience: 'student',
    reason: '',
  };
}

/**
 * Deterministic fallback scorer estimating probability (0-100) that a Moodle item is an actionable deliverable.
 */
export function computeDeterministicDeliverableScore(task = {}) {
  const facultyCheck = detectFacultyInternalTask(task);
  if (facultyCheck.isFacultyInternal) {
    return {
      deliverableProbability: 0,
      itemKind: 'faculty_internal',
      isFacultyInternal: true,
      audience: 'faculty_internal',
      facultyReason: facultyCheck.reason,
    };
  }

  let score = 35;
  const url = String(task.url || '');
  const sources = Array.isArray(task.sources) ? task.sources : [];
  const sub = String(task.submissionStatus || '');
  const text = `${task.title || ''} ${task.description || ''} ${sub}`;

  if (/\/mod\/(?:assign|quiz|workshop)\//i.test(url)) {
    score += 45;
  }
  if (/\/mod\/(?:forum|resource|folder|page|book)\//i.test(url)) {
    score -= 35;
  }
  if (sources.some((s) => s === 'course_index' || s === 'timeline' || s === 'calendar')) {
    score += 20;
  }
  if (/(agregar entrega|sin entregar|no entregado|borrador|pendiente|entregado|enviado|calificado|submitted|graded|intenta resolver|no se ha enviado)/i.test(sub)) {
    score += 20;
  }
  if (/(entrega|entregable|pr[aá]ctica|trabajo|proyecto|examen|cuestionario|parcial|memoria|informe|subir archivo|tarea evaluable|actividad evaluable)/i.test(text)) {
    score += 15;
  }
  if (task.dueIso || task.lateDueIso) {
    score += 10;
  }
  if (
    task.type === 'notification' &&
    !sources.some((s) => s === 'course_index' || s === 'timeline' || s === 'calendar') &&
    !/\/mod\/(?:assign|quiz|workshop)\//i.test(url)
  ) {
    score -= 25;
  }
  if (
    /(cambio de aula|no hay clase|clase cancelada|clase de mañana suspendida|reprogramaci[oó]n|recuperaci[oó]n de la clase|tutor[ií]a|foro de|foros » novedades|nuevo mensaje en|calificaci[oó]n publicada|notas publicadas|revisi[oó]n de examen|revisi[oó]n examen|bienvenida|material disponible|diapositivas|apuntes subidos|grabaci[oó]n de clase|enlace zoom|enlace teams|encuesta|aviso informativo|recordatorio general|jornadas|seminario|oportunidades laborales|archivo .+ (?:se ha cambiado|es nuevo))/i.test(text)
  ) {
    score -= 45;
  }

  const deliverableProbability = Math.max(0, Math.min(100, Math.round(score)));
  return {
    deliverableProbability,
    itemKind: deliverableProbability > 50 ? 'deliverable' : 'info_notification',
    isFacultyInternal: false,
    audience: 'student',
    facultyReason: '',
  };
}

function matchCourseFromHint(coursesList, courseId, textHint) {
  if (courseId) {
    const exact = coursesList.find((c) => Number(c.id) === Number(courseId));
    if (exact) return exact;
  }
  if (!textHint) return null;
  const normHint = stripHtml(textHint).toLowerCase();
  for (const c of coursesList) {
    const full = String(c.fullname || '').trim().toLowerCase();
    if (full && normHint.includes(full)) return c;
  }
  const m = textHint.match(/del curso\s+([^\n.]+?)(?:\s+venci[oó]|\s+vence|\s+se\s+|$)/i);
  if (m) {
    const frag = m[1].trim().toLowerCase();
    return coursesList.find((c) => {
      const full = String(c.fullname || '').toLowerCase();
      return full.includes(frag) || frag.includes(full);
    }) || null;
  }
  return null;
}

/**
 * Normalize raw extension payload into deduplicated courses, notifications, and normalized tasks.
 */
export function normalizeExtensionPayload(payload = {}, referenceNow = new Date()) {
  const universityId = payload.university?.id || 'urjc';
  const universityName = payload.university?.shortName || payload.university?.name || 'URJC';

  const courses = (payload.courses || []).map((c) => ({
    id: c.id,
    fullname: stripHtml(c.fullname || `Curso ${c.id}`),
    shortName: formatCourseShortName(c.fullname),
    shortname: c.shortname || '',
    viewurl: c.viewurl || '',
    teachers: Array.isArray(c.teachers) ? c.teachers : [],
  }));

  const detailsByKey = new Map();
  for (const d of payload.assignmentDetails || []) {
    const k = buildDeterministicTaskKey(universityId, { url: d.url, title: d.title, courseId: d.courseId });
    detailsByKey.set(k, d);
  }

  const tasksMap = new Map();

  const mergeTask = (raw, sourceTag) => {
    const rawTitle = stripHtml(raw.title || '');
    const url = raw.url || raw.contexturl || '';
    if (!rawTitle && !url) return;

    const preliminaryKey = buildDeterministicTaskKey(universityId, {
      url,
      title: rawTitle,
      courseId: raw.courseId,
    });
    const detail = detailsByKey.get(preliminaryKey) || {};
    const matchedCourse = matchCourseFromHint(
      courses,
      raw.courseId || detail.courseId,
      raw.courseName || detail.courseName || rawTitle
    );

    const courseId = matchedCourse?.id ?? raw.courseId ?? detail.courseId ?? null;
    const courseName = matchedCourse?.fullname || raw.courseName || detail.courseName || 'Universidad';
    const courseShort = matchedCourse?.shortName || formatCourseShortName(courseName);
    const teachers = (matchedCourse?.teachers?.length ? matchedCourse.teachers : raw.teachers) || [];

    const title = cleanActivityTitle(rawTitle || detail.title || 'Tarea universitaria');
    const finalKey = buildDeterministicTaskKey(universityId, { url, title, courseId });

    const dueText = stripHtml(
      detail.dueDateText || raw.dueDateText || raw.dueDateFormatted || ''
    );
    const dueIso =
      parseSpanishMoodleDate(dueText, referenceNow) ||
      parseSpanishMoodleDate(raw.timesort, referenceNow) ||
      null;
    const lateDueIso = raw.lateDueIso || null;

    const submissionStatus = stripHtml(
      detail.submissionStatus || raw.submissionStatus || raw.actionName || ''
    );
    const description = stripHtml(detail.description || raw.description || '');
    const status = classifyTaskStatus(submissionStatus, rawTitle, dueIso, referenceNow, lateDueIso);

    const prev = tasksMap.get(finalKey) || {};
    const mergedDueIso = dueIso || prev.dueIso || null;
    const mergedLateDueIso = lateDueIso || prev.lateDueIso || null;
    const mergedStatus =
      prev.status === 'entregada' && !isNegativeSubmissionStatus(submissionStatus)
        ? 'entregada'
        : status;
    const merged = {
      taskKey: finalKey,
      universityId,
      universityName,
      type: prev.type || raw.type || 'assign',
      title: prev.title || title,
      courseId: courseId ?? prev.courseId ?? null,
      courseName: courseName !== 'Universidad' ? courseName : (prev.courseName || courseName),
      courseShort: courseShort !== 'Universidad' ? courseShort : (prev.courseShort || courseShort),
      teachers: teachers.length > 0 ? teachers : (prev.teachers || []),
      dueText: dueText || prev.dueText || '',
      dueIso: mergedDueIso,
      lateDueText: raw.lateDueText || prev.lateDueText || '',
      lateDueIso: mergedLateDueIso,
      submissionStatus: submissionStatus || prev.submissionStatus || '',
      gradingStatus: detail.gradingStatus || raw.grade || prev.gradingStatus || '',
      description: description || prev.description || '',
      url: url || prev.url || '',
      status: mergedStatus,
      isSubmitted: mergedStatus === 'entregada',
      isPastDue: isEffectiveDeadlinePast(mergedDueIso, mergedLateDueIso, referenceNow),
      hiddenFromStudents: Boolean(raw.hiddenFromStudents || detail.hiddenFromStudents || prev.hiddenFromStudents),
      eventtype: raw.eventtype || prev.eventtype || '',
      sources: Array.from(new Set([...(prev.sources || []), sourceTag])),
    };
    merged.contentHash = computeTaskContentHash(merged);
    tasksMap.set(finalKey, merged);
  };

  for (const t of payload.courseTasks || []) mergeTask(t, 'course_index');
  for (const ev of payload.timelineEvents || []) mergeTask(ev, 'timeline');
  for (const ev of payload.upcomingCalendarEvents || []) mergeTask(ev, 'calendar');


  const notifications = (payload.notifications || []).map((n) => {
    const fulltext = stripHtml(n.fulltext || n.fullmessagehtml || n.smallmessage || '');
    const combined = `${n.subject || ''} ${fulltext}`;
    const matchedCourse = matchCourseFromHint(courses, null, combined);
    const extracted = extractDeadlineDetails(combined, referenceNow);

    // Enrich module records and register notices with their own deadlines.
    const isAcademicOrDeadline =
      Boolean(extracted.dueIso || extracted.lateDueIso) ||
      /\/mod\/(?:assign|quiz|workshop)\//i.test(n.contexturl || '') ||
      /(venc|entrega|tarea|prueba|proyecto|examen|cuestionario|pr[aá]ctica|aviso|aula|clase|nota)/i.test(combined);

    if (isAcademicOrDeadline && (n.subject || fulltext)) {
      mergeTask(
        {
          type: 'notification',
          title: n.subject || 'Aviso universitario',
          courseId: matchedCourse?.id || null,
          courseName: matchedCourse?.fullname || '',
          teachers: matchedCourse?.teachers || [],
          url: n.contexturl || '',
          dueDateText: extracted.dueText || '',
          lateDueText: extracted.lateDueText || '',
          lateDueIso: extracted.lateDueIso || null,
          submissionStatus: /realizado su entrega/i.test(combined) ? 'Entregado' : '',
          description: fulltext,
        },
        'notification'
      );
    }

    return {
      id: String(n.id),
      subject: stripHtml(n.subject || 'Notificación'),
      fulltext,
      sender: stripHtml(n.userfromfullname || ''),
      courseId: matchedCourse?.id || null,
      courseName: matchedCourse?.fullname || '',
      courseShort: matchedCourse?.shortName || '',
      teachers: matchedCourse?.teachers || [],
      dueText: extracted.dueText,
      dueIso: extracted.dueIso,
      lateDueText: extracted.lateDueText,
      lateDueIso: extracted.lateDueIso,
      contexturl: n.contexturl || '',
      timecreatedIso: parseSpanishMoodleDate(n.timecreated, referenceNow),
      timeago: n.timeago || '',
      read: Boolean(n.read),
    };
  });

  return {
    university: { id: universityId, name: universityName },
    student: payload.student || {},
    courses,
    notifications,
    tasks: Array.from(tasksMap.values()),
  };
}

/**
 * Build deterministic Google Calendar event object (uses the user's chosen Google Calendar color unless overridden).
 */
export function buildDeterministicCalendarEvent(task, overrides = {}) {
  const effectiveDueIso = overrides.dueIsoOverride || task.lateDueIso || task.dueIso;
  const courseShort = overrides.courseShort || task.courseShort || 'Universidad';
  const shortTitle = overrides.shortTitle || task.title || 'Tarea';
  const prefix = task.status === 'entregada' ? '[ENTREGADA] ' : '';
  const summary = `${prefix}[${courseShort}] ${shortTitle}`.slice(0, 120);

  let startIso = null;
  let endIso = null;
  if (effectiveDueIso) {
    const endDate = new Date(effectiveDueIso);
    if (!Number.isNaN(endDate.getTime())) {
      const startDate = new Date(endDate.getTime() - 60 * 60 * 1000);
      startIso = formatMadridIsoFromDate(startDate);
      endIso = formatMadridIsoFromDate(endDate);
    }
  }

  const profNames = (task.teachers || [])
    .map((t) => t?.name)
    .filter(Boolean)
    .slice(0, 5)
    .join(', ');

  const descLines = [
    `Asignatura: ${task.courseName || courseShort}`,
    `Profesorado: ${profNames || 'No especificado'}`,
    `Estado: ${task.submissionStatus || task.status || 'pendiente'}`,
  ];
  if (task.dueText) descLines.push(`Fecha límite: ${task.dueText}`);
  if (task.lateDueText) descLines.push(`Entrega tardía hasta: ${task.lateDueText}`);
  if (overrides.summaryNote) descLines.push(`Resumen IA: ${overrides.summaryNote}`);
  if (task.description) descLines.push(`Detalles: ${task.description.slice(0, 500)}`);
  if (task.url) descLines.push(`Enlace Moodle: ${task.url}`);
  descLines.push(`[CAMPUS_SYNC_KEY:${task.taskKey}]`);

  const explicitColorId = overrides.colorId || task.colorId;

  return {
    ...(explicitColorId ? { colorId: String(explicitColorId) } : {}),
    summary,
    description: descLines.join('\n'),
    startIso,
    endIso,
    timeZone: MADRID_TZ,
  };
}

/**
 * Synthesize a normalized Moodle task using Groq AI (with deterministic deliverable-probability & faculty-audience fallback).
 */
export async function synthesizeTaskWithGroq(task, userFacets = [], options = {}) {
  const referenceNow = options.referenceNow instanceof Date ? options.referenceNow : new Date();
  const apiKey = (options.apiKey ?? process.env.GROQ_API_KEY ?? '').trim();

  const normalizedTask =
    task?.status === 'entregada' && isNegativeSubmissionStatus(task.submissionStatus)
      ? {
          ...task,
          status: isEffectiveDeadlinePast(task.dueIso, task.lateDueIso, referenceNow)
            ? 'vencida'
            : 'pendiente',
          isSubmitted: false,
        }
      : task;

  const baseEvent = buildDeterministicCalendarEvent(normalizedTask);
  const facultyCheck = detectFacultyInternalTask(normalizedTask);
  const fallbackScore = computeDeterministicDeliverableScore(normalizedTask);
  const baseIsSubmitted =
    !isNegativeSubmissionStatus(normalizedTask.submissionStatus) &&
    (normalizedTask.status === 'entregada' || normalizedTask.isSubmitted === true);
  const baseEffectiveDueIso = baseEvent.endIso || normalizedTask.lateDueIso || normalizedTask.dueIso;
  const baseIsPastDue = isEffectiveDeadlinePast(baseEffectiveDueIso, null, referenceNow);
  const baseIsFacultyInternal = facultyCheck.isFacultyInternal;
  const baseAudience = baseIsFacultyInternal ? 'faculty_internal' : 'student';
  const baseFacultyReason = facultyCheck.reason || '';
  const baseIsDeliverable = !baseIsFacultyInternal && fallbackScore.deliverableProbability > 50;
  const baseClassificationReason = baseIsFacultyInternal
    ? baseFacultyReason
    : baseIsDeliverable
    ? 'Actividad o entrega académica con plazo asociado.'
    : 'Notificación o aviso informativo sin entrega requerida.';
  const baseShouldAdd = Boolean(
    !baseIsFacultyInternal &&
      baseIsDeliverable &&
      !baseIsPastDue &&
      !baseIsSubmitted &&
      baseEvent.startIso &&
      baseEvent.endIso
  );

  if (!apiKey && !options.groqClient) {
    return {
      ...normalizedTask,
      semanticHash: normalizedTask.semanticHash || computeSemanticTaskHash(normalizedTask),
      originalTitle: normalizedTask.originalTitle || normalizedTask.title || '',
      courseAbbr: formatCourseAbbreviation(normalizedTask.courseName || normalizedTask.courseShort),
      generalConcept: formatTaskGeneralConcept(normalizedTask),
      audience: baseAudience,
      isFacultyInternal: baseIsFacultyInternal,
      facultyReason: baseFacultyReason,
      itemKind: fallbackScore.itemKind,
      deliverableProbability: fallbackScore.deliverableProbability,
      isDeliverable: baseIsDeliverable,
      isPastDue: baseIsPastDue,
      isSubmitted: baseIsSubmitted,
      classificationReason: baseClassificationReason,
      shouldAddToCalendar: baseShouldAdd,
      priority: normalizedTask.status === 'vencida' ? 'high' : 'medium',
      category: baseIsFacultyInternal
        ? 'docente'
        : baseIsDeliverable
        ? normalizedTask.type === 'quiz'
          ? 'examen'
          : 'entrega'
        : 'aviso',
      summaryNote: '',
      facetAssociation: null,
      calendarEvent: baseEvent,
      aiSynthesized: false,
      aiStatus: 'fallback_no_key',
    };
  }

  const facetsList = (userFacets || [])
    .map((f) => {
      const subs = (f.elements || []).map((e) => e.name).join(', ');
      return `- ${f.name}${subs ? ` (subfacetas: ${subs})` : ''}`;
    })
    .join('\n');

  const systemPrompt = `Eres un auditor académico que clasifica elementos extraídos de Moodle (tareas y notificaciones) para Google Calendar.
Debes distinguir rigurosamente entre dos ejes:

Eje 1 — Audiencia ("audience"):
- "student": actividad o entrega publicada y enviada para los alumnos en el Aula Virtual.
- "faculty_internal": tarea interna o exclusiva de profesores/docentes que NO debe ver un alumno normal (ej.: "subir diapositivas antes de x fecha", actualizar apuntes/materiales en /mod/resource/, corregir o calificar entregas, publicar notas/actas, actividades ocultas para estudiantes, reuniones de departamento/claustro, o bloques internos de planificación del temario en calendario sin buzón de entrega).
NUNCA inventes una tarea de profesorado (como "Subir diapositivas...") como si fuera una entrega para alumnos.

Eje 2 — Tipo ("itemKind"):
1) "deliverable": una entrega de verdad, práctica, cuestionario evaluable, examen o trabajo con acción real del alumno.
2) "info_notification": un aviso informativo o sin importancia (cambio de aula, apuntes subidos, clase cancelada, foro general, mensaje informativo, notas publicadas) o tarea interna docente.

Calcula deliverableProbability (entero de 0 a 100): solo >50 se considera entregable real de estudiante (si es "faculty_internal", debe ser <= 10).
Devuelve ÚNICAMENTE un objeto JSON válido con estas claves exactas:
{
  "audience": "student" | "faculty_internal",
  "itemKind": "deliverable" | "info_notification",
  "deliverableProbability": number,
  "classificationReason": "razón breve en español <= 140 caracteres",
  "shouldAddToCalendar": boolean,
  "shortTitle": "string corto <= 70 caracteres sin ruido como 'se cierra' o 'Vencida:'",
  "courseShort": "nombre corto legible de la asignatura <= 35 caracteres",
  "summaryNote": "síntesis accionable en 1 frase <= 160 caracteres",
  "priority": "high" | "medium" | "low",
  "category": "entrega" | "examen" | "practica" | "aviso",
  "dueIsoOverride": "ISO-8601 con offset Europe/Madrid solo si detectas una fecha límite más precisa que la dada, o null",
  "facetRaw": "string '<faceta>, <subfaceta>.' o '' si no hay facetas"
}`;

  const userPrompt = `Elemento de Moodle:
- Título original: ${normalizedTask.title}
- Tipo/Origen: ${normalizedTask.type || 'assign'} (${(normalizedTask.sources || []).join(', ') || 'moodle'})
- URL: ${normalizedTask.url || 'Sin enlace'}
- Oculto a estudiantes / evento docente: ${normalizedTask.hiddenFromStudents ? 'Sí' : 'No'}
- Asignatura: ${normalizedTask.courseName}
- Profesorado: ${(normalizedTask.teachers || []).map((t) => t.name).join(', ') || 'Desconocido'}
- Fecha límite detectada: ${normalizedTask.dueIso || 'Sin fecha'} (${normalizedTask.dueText || ''})
- Entrega tardía: ${normalizedTask.lateDueIso || 'No'} (${normalizedTask.lateDueText || ''})
- Estado actual: ${normalizedTask.status} (${normalizedTask.submissionStatus || ''})
- Descripción: ${normalizedTask.description || 'Sin descripción'}

Facetas del usuario:
${facetsList || '(Sin facetas definidas)'}`;

  try {
    const groq = options.groqClient || new Groq({ apiKey });
    const completion = await groq.chat.completions.create({
      model: 'openai/gpt-oss-20b',
      reasoning_effort: 'low',
      temperature: 0.1,
      max_tokens: 750,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const content = completion.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(content);

    const isStudentModuleUrl = /\/mod\/(?:assign|quiz|workshop)\//i.test(String(normalizedTask.url || ''));
    const subText = String(normalizedTask.submissionStatus || normalizedTask.actionName || '');
    const isCanonicalStudentActivity =
      isStudentModuleUrl &&
      !facultyCheck.isFacultyInternal &&
      (isNegativeSubmissionStatus(subText) || isPositiveSubmissionStatus(subText));

    const isFacultyInternal = isCanonicalStudentActivity
      ? false
      : Boolean(
          facultyCheck.isFacultyInternal ||
            parsed.audience === 'faculty_internal' ||
            parsed.isFacultyInternal === true
        );
    const audience = isFacultyInternal ? 'faculty_internal' : 'student';
    const facultyReason = isFacultyInternal
      ? facultyCheck.reason ||
        String(parsed.classificationReason || '').slice(0, 140) ||
        'Tarea interna docente reservada al Área Confidencial.'
      : '';

    const rawProb = Number(parsed.deliverableProbability);
    let deliverableProbability;
    if (isFacultyInternal) {
      deliverableProbability = facultyCheck.isFacultyInternal
        ? 0
        : Math.min(10, Number.isFinite(rawProb) ? Math.max(0, Math.round(rawProb)) : 0);
    } else if (Number.isFinite(rawProb)) {
      deliverableProbability = Math.max(0, Math.min(100, Math.round(rawProb)));
      if (parsed.itemKind === 'info_notification' && deliverableProbability > 50) {
        deliverableProbability = 45;
      }
    } else if (parsed.itemKind === 'info_notification') {
      deliverableProbability = Math.min(45, fallbackScore.deliverableProbability);
    } else if (parsed.itemKind === 'deliverable') {
      deliverableProbability = Math.max(55, fallbackScore.deliverableProbability);
    } else {
      deliverableProbability = fallbackScore.deliverableProbability;
    }

    if (!isFacultyInternal && normalizedTask.sources?.includes('course_index') && ['assign', 'quiz', 'workshop'].includes(normalizedTask.type)) {
      deliverableProbability = Math.max(55, deliverableProbability);
    }
    const isDeliverable = !isFacultyInternal && deliverableProbability > 50;
    const itemKind = isFacultyInternal
      ? 'faculty_internal'
      : isDeliverable
      ? 'deliverable'
      : 'info_notification';

    const dueIsoOverride =
      typeof parsed.dueIsoOverride === 'string' && !Number.isNaN(new Date(parsed.dueIsoOverride).getTime())
        ? parsed.dueIsoOverride
        : null;

    const calendarEvent = buildDeterministicCalendarEvent(normalizedTask, {
      shortTitle: parsed.shortTitle || normalizedTask.title,
      courseShort: parsed.courseShort || normalizedTask.courseShort,
      summaryNote: parsed.summaryNote || '',
      dueIsoOverride,
    });

    const effectiveDueIso =
      calendarEvent.endIso || dueIsoOverride || normalizedTask.lateDueIso || normalizedTask.dueIso;
    const isSubmitted =
      !isNegativeSubmissionStatus(normalizedTask.submissionStatus) &&
      (normalizedTask.status === 'entregada' || normalizedTask.isSubmitted === true);
    const isPastDue = isEffectiveDeadlinePast(effectiveDueIso, null, referenceNow);

    let facetAssociation = null;
    if (!isFacultyInternal && parsed.facetRaw && Array.isArray(userFacets) && userFacets.length > 0) {
      const pairs = parseGroqString(String(parsed.facetRaw));
      const matched = matchAssociations(pairs, userFacets);
      facetAssociation = matched[0] || null;
    }

    const shouldAddToCalendar = Boolean(
      !isFacultyInternal &&
        isDeliverable &&
        !isPastDue &&
        !isSubmitted &&
        calendarEvent.startIso &&
        calendarEvent.endIso
    );

    return {
      ...normalizedTask,
      semanticHash: normalizedTask.semanticHash || computeSemanticTaskHash(normalizedTask),
      originalTitle: normalizedTask.originalTitle || normalizedTask.title || '',
      courseAbbr: formatCourseAbbreviation(normalizedTask.courseName || normalizedTask.courseShort),
      generalConcept: formatTaskGeneralConcept({
        ...normalizedTask,
        shortTitle: parsed.shortTitle || normalizedTask.title,
      }),
      audience,
      isFacultyInternal,
      facultyReason,
      itemKind,
      deliverableProbability,
      isDeliverable,
      isPastDue,
      isSubmitted,
      classificationReason: String(
        isFacultyInternal
          ? facultyReason
          : parsed.classificationReason || parsed.summaryNote || baseClassificationReason
      ).slice(0, 140),
      shouldAddToCalendar,
      priority: ['high', 'medium', 'low'].includes(parsed.priority) ? parsed.priority : 'medium',
      category: isFacultyInternal
        ? 'docente'
        : !isDeliverable
        ? 'aviso'
        : ['entrega', 'examen', 'practica', 'aviso'].includes(parsed.category)
        ? parsed.category
        : 'entrega',
      summaryNote: String(parsed.summaryNote || '').slice(0, 220),
      facetAssociation,
      calendarEvent,
      aiSynthesized: true,
      aiStatus: 'synthesized',
    };
  } catch (err) {
    return {
      ...normalizedTask,
      semanticHash: normalizedTask.semanticHash || computeSemanticTaskHash(normalizedTask),
      originalTitle: normalizedTask.originalTitle || normalizedTask.title || '',
      courseAbbr: formatCourseAbbreviation(normalizedTask.courseName || normalizedTask.courseShort),
      generalConcept: formatTaskGeneralConcept(normalizedTask),
      audience: baseAudience,
      isFacultyInternal: baseIsFacultyInternal,
      facultyReason: baseFacultyReason,
      itemKind: fallbackScore.itemKind,
      deliverableProbability: fallbackScore.deliverableProbability,
      isDeliverable: baseIsDeliverable,
      isPastDue: baseIsPastDue,
      isSubmitted: baseIsSubmitted,
      classificationReason: baseClassificationReason,
      shouldAddToCalendar: baseShouldAdd,
      priority: normalizedTask.status === 'vencida' ? 'high' : 'medium',
      category: baseIsFacultyInternal
        ? 'docente'
        : baseIsDeliverable
        ? normalizedTask.type === 'quiz'
          ? 'examen'
          : 'entrega'
        : 'aviso',
      summaryNote: '',
      facetAssociation: null,
      calendarEvent: baseEvent,
      aiSynthesized: false,
      aiStatus: 'fallback_error',
      aiError: err?.message || String(err),
    };
  }
}

/**
 * Updates an already AI-evaluated task when only deadline/status changed (0 AI calls needed).
 */
export function applyDeterministicTaskStateUpdate(existing = {}, nextTask = {}, referenceNow = new Date()) {
  const merged = {
    ...existing,
    ...nextTask,
    aiSynthesized: existing.aiSynthesized,
    aiStatus: existing.aiStatus,
    deliverableProbability: existing.deliverableProbability,
    itemKind: existing.itemKind,
    isDeliverable: existing.isDeliverable,
    audience: existing.audience,
    isFacultyInternal: existing.isFacultyInternal,
    facultyReason: existing.facultyReason,
    classificationReason: existing.classificationReason,
    facetAssociation: existing.facetAssociation,
    summaryNote: existing.summaryNote,
    courseAbbr: existing.courseAbbr || formatCourseAbbreviation(nextTask.courseName || nextTask.courseShort),
    generalConcept:
      existing.generalConcept ||
      formatTaskGeneralConcept({ ...existing, ...nextTask }),
    semanticHash: nextTask.semanticHash || computeSemanticTaskHash(nextTask),
    contentHash: nextTask.contentHash || computeTaskContentHash(nextTask),
  };

  const isSubmitted =
    !isNegativeSubmissionStatus(merged.submissionStatus) &&
    (merged.status === 'entregada' || merged.isSubmitted === true);
  const effectiveDueIso = merged.lateDueIso || merged.dueIso;
  const isPastDue = isEffectiveDeadlinePast(effectiveDueIso, null, referenceNow);
  const calendarEvent = buildDeterministicCalendarEvent(
    { ...merged, status: isSubmitted ? 'entregada' : isPastDue ? 'vencida' : 'pendiente' },
    {
      shortTitle: merged.generalConcept,
      courseShort: merged.courseAbbr || merged.courseShort,
      summaryNote: merged.summaryNote || '',
    }
  );

  return {
    ...merged,
    isSubmitted,
    isPastDue,
    status: isSubmitted ? 'entregada' : isPastDue ? 'vencida' : 'pendiente',
    shouldAddToCalendar: Boolean(
      !merged.isFacultyInternal &&
        merged.isDeliverable &&
        !isPastDue &&
        !isSubmitted &&
        calendarEvent?.startIso &&
        calendarEvent?.endIso
    ),
    calendarEvent,
  };
}

/**
 * Classify normalized tasks against the persistent evaluatedTasks registry (set subtraction A - B)
 * so ONLY new or semantically altered elements consume Groq AI tokens.
 */
export function diffAgainstEvaluatedRegistry(normalizedTasks = [], evaluatedMap = {}, options = {}) {
  const toCreate = [];
  const toUpdate = [];
  const toUpdateSemantic = [];
  const toUpdateStateOnly = [];
  const unchanged = [];
  const nextKeys = new Set();

  for (const task of normalizedTasks) {
    nextKeys.add(task.taskKey);
    const nextSemanticHash = task.semanticHash || computeSemanticTaskHash(task);
    const enrichedTask = task.semanticHash ? task : { ...task, semanticHash: nextSemanticHash };
    const existing = evaluatedMap[enrichedTask.taskKey];

    if (!existing) {
      toCreate.push(enrichedTask);
    } else if (existing.contentHash !== enrichedTask.contentHash) {
      toUpdate.push({ task: enrichedTask, existing });

      const existingSemanticHash = existing.semanticHash || computeSemanticTaskHash(existing);
      const hasPriorAiEval =
        existing.aiSynthesized === true &&
        typeof existing.deliverableProbability === 'number' &&
        Boolean(existing.audience);

      if (hasPriorAiEval && existingSemanticHash === nextSemanticHash) {
        toUpdateStateOnly.push({ task: enrichedTask, existing });
      } else {
        toUpdateSemantic.push({ task: enrichedTask, existing });
      }
    } else {
      unchanged.push(existing);
    }
  }

  // Optional removal detection strictly for courses that were completely scraped in this snapshot
  const scrapedCourseIds = options?.scrapedCourseIds instanceof Set ? options.scrapedCourseIds : null;
  const removedKeys = [];
  if (scrapedCourseIds && scrapedCourseIds.size > 0) {
    for (const [taskKey, existing] of Object.entries(evaluatedMap)) {
      if (nextKeys.has(taskKey)) continue;
      if (existing?.isSubmitted || existing?.status === 'entregada') continue;
      if (existing?.courseId && scrapedCourseIds.has(Number(existing.courseId))) {
        removedKeys.push(taskKey);
      }
    }
  }

  return {
    toCreate,
    toUpdate,
    toUpdateSemantic,
    toUpdateStateOnly,
    unchanged,
    removedKeys,
    diffStats: {
      totalScanned: normalizedTasks.length,
      added: toCreate.length,
      updatedSemantic: toUpdateSemantic.length,
      updatedStateOnly: toUpdateStateOnly.length,
      unchanged: unchanged.length,
      removed: removedKeys.length,
      aiCallsRequired: toCreate.length + toUpdateSemantic.length,
      aiCallsSaved: unchanged.length + toUpdateStateOnly.length,
    },
  };
}
