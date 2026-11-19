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

function getMadridOffsetForParts(year, month, day, hour = 12, minute = 0) {
  try {
    const probe = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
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
  const offset = getMadridOffsetForParts(year, month, day, hour, minute);

  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${offset}`;
}

export function formatMadridIsoFromParts(year, month, day, hour = 23, minute = 59) {
  const offset = getMadridOffsetForParts(year, month, day, hour, minute);
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:00${offset}`;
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

  // Check relative words: Hoy, Mañana, Ayer
  const relMatch = text.match(RELATIVE_DATE_RE);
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
    const fallbackParsed = parseSpanishMoodleDate(text, referenceNow);
    if (fallbackParsed) {
      dueIso = fallbackParsed;
      const mMatch = text.match(FULL_DATE_RE) || text.match(RELATIVE_DATE_RE);
      dueText = mMatch ? mMatch[0].trim() : text;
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

/**
 * Clean Moodle activity title noise (e.g. " se cierra").
 */
export function cleanActivityTitle(title) {
  return stripHtml(title)
    .replace(/\s+se\s+cierra$/i, '')
    .replace(/^(?:Vencida:\s*|Vence[^:]*:\s*|Usted ha realizado su entrega en la tarea\s*)/i, '')
    .trim();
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
    task.status || '',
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

function classifyTaskStatus(submissionStatus, rawTitle, dueIso, referenceNow, lateDueIso = null) {
  const sub = String(submissionStatus || '').toLowerCase();
  const title = String(rawTitle || '').toLowerCase();

  if (/(enviado|entregado|submitted|calificado|graded|realizado su entrega)/i.test(`${sub} ${title}`)) {
    return 'entregada';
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
 * Deterministic fallback scorer estimating probability (0-100) that a Moodle item is an actionable deliverable.
 */
export function computeDeterministicDeliverableScore(task = {}) {
  let score = 35;
  const url = String(task.url || '');
  const sources = Array.isArray(task.sources) ? task.sources : [];
  const sub = String(task.submissionStatus || '');
  const text = `${task.title || ''} ${task.description || ''} ${sub}`;

  if (/\/mod\/(?:assign|quiz|workshop)\//i.test(url)) {
    score += 45;
  }
  if (sources.some((s) => s === 'course_index' || s === 'timeline' || s === 'calendar')) {
    score += 20;
  }
  if (/(agregar entrega|sin entregar|no entregado|borrador|pendiente|entregado|enviado|calificado|submitted|graded)/i.test(sub)) {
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
    /(cambio de aula|no hay clase|clase cancelada|tutor[ií]a|foro de|nuevo mensaje en|calificaci[oó]n publicada|notas publicadas|revisi[oó]n de examen|bienvenida|material disponible|diapositivas|apuntes subidos|grabaci[oó]n de clase|enlace zoom|enlace teams|encuesta|aviso informativo|recordatorio general)/i.test(text)
  ) {
    score -= 45;
  }

  const deliverableProbability = Math.max(0, Math.min(100, Math.round(score)));
  return {
    deliverableProbability,
    itemKind: deliverableProbability > 50 ? 'deliverable' : 'info_notification',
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
    const mergedStatus = prev.status === 'entregada' ? 'entregada' : status;
    const merged = {
      taskKey: finalKey,
      universityId,
      universityName,
      type: raw.type || prev.type || 'assign',
      title: title || prev.title,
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
      sources: Array.from(new Set([...(prev.sources || []), sourceTag])),
    };
    merged.contentHash = computeTaskContentHash(merged);
    tasksMap.set(finalKey, merged);
  };

  for (const t of payload.courseTasks || []) mergeTask(t, 'course_index');
  for (const ev of payload.timelineEvents || []) mergeTask(ev, 'timeline');
  for (const ev of payload.upcomingCalendarEvents || []) mergeTask(ev, 'calendar');

  let notifTaskCandidates = 0;
  const notifications = (payload.notifications || []).map((n) => {
    const fulltext = stripHtml(n.fulltext || n.fullmessagehtml || n.smallmessage || '');
    const combined = `${n.subject || ''} ${fulltext}`;
    const matchedCourse = matchCourseFromHint(courses, null, combined);
    const extracted = extractDeadlineDetails(combined, referenceNow);

    // Enrich or register task/notification candidate (capped at 20 recent academic notices for Groq triage)
    const isAcademicOrDeadline =
      Boolean(extracted.dueIso || extracted.lateDueIso) ||
      /\/mod\/(?:assign|quiz|workshop)\//i.test(n.contexturl || '') ||
      /(venc|entrega|tarea|prueba|proyecto|examen|cuestionario|pr[aá]ctica|aviso|aula|clase|nota)/i.test(combined);

    if (notifTaskCandidates < 20 && isAcademicOrDeadline && (n.subject || fulltext)) {
      notifTaskCandidates++;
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
 * Synthesize a normalized Moodle task using Groq AI (with deterministic deliverable-probability fallback).
 */
export async function synthesizeTaskWithGroq(task, userFacets = [], options = {}) {
  const referenceNow = options.referenceNow instanceof Date ? options.referenceNow : new Date();
  const apiKey = (options.apiKey ?? process.env.GROQ_API_KEY ?? '').trim();
  const baseEvent = buildDeterministicCalendarEvent(task);
  const fallbackScore = computeDeterministicDeliverableScore(task);
  const baseIsSubmitted = task.status === 'entregada';
  const baseEffectiveDueIso = baseEvent.endIso || task.lateDueIso || task.dueIso;
  const baseIsPastDue = isEffectiveDeadlinePast(baseEffectiveDueIso, null, referenceNow);
  const baseIsDeliverable = fallbackScore.deliverableProbability > 50;
  const baseClassificationReason = baseIsDeliverable
    ? 'Actividad o entrega académica con plazo asociado.'
    : 'Notificación o aviso informativo sin entrega requerida.';
  const baseShouldAdd = Boolean(
    baseIsDeliverable && !baseIsPastDue && !baseIsSubmitted && baseEvent.startIso && baseEvent.endIso
  );

  if (!apiKey && !options.groqClient) {
    return {
      ...task,
      itemKind: fallbackScore.itemKind,
      deliverableProbability: fallbackScore.deliverableProbability,
      isDeliverable: baseIsDeliverable,
      isPastDue: baseIsPastDue,
      isSubmitted: baseIsSubmitted,
      classificationReason: baseClassificationReason,
      shouldAddToCalendar: baseShouldAdd,
      priority: task.status === 'vencida' ? 'high' : 'medium',
      category: baseIsDeliverable ? (task.type === 'quiz' ? 'examen' : 'entrega') : 'aviso',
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
Debes distinguir rigurosamente entre:
1) "deliverable": una entrega de verdad, práctica, cuestionario evaluable, examen o trabajo con acción real del alumno.
2) "info_notification": un aviso informativo o sin importancia (cambio de aula, apuntes subidos, clase cancelada, foro general, mensaje informativo, notas publicadas).

Calcula deliverableProbability (entero de 0 a 100) según las características de la tarea (si tiene módulo assign/quiz, estado de entrega, fecha límite, descripción): solo >50 se considera entregable real.
Devuelve ÚNICAMENTE un objeto JSON válido con estas claves exactas:
{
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
- Título original: ${task.title}
- Tipo/Origen: ${task.type || 'assign'} (${(task.sources || []).join(', ') || 'moodle'})
- URL: ${task.url || 'Sin enlace'}
- Asignatura: ${task.courseName}
- Profesorado: ${(task.teachers || []).map((t) => t.name).join(', ') || 'Desconocido'}
- Fecha límite detectada: ${task.dueIso || 'Sin fecha'} (${task.dueText || ''})
- Entrega tardía: ${task.lateDueIso || 'No'} (${task.lateDueText || ''})
- Estado actual: ${task.status} (${task.submissionStatus || ''})
- Descripción: ${task.description || 'Sin descripción'}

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

    const rawProb = Number(parsed.deliverableProbability);
    let deliverableProbability;
    if (Number.isFinite(rawProb)) {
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

    const isDeliverable = deliverableProbability > 50;
    const itemKind = isDeliverable ? 'deliverable' : 'info_notification';

    const dueIsoOverride =
      typeof parsed.dueIsoOverride === 'string' && !Number.isNaN(new Date(parsed.dueIsoOverride).getTime())
        ? parsed.dueIsoOverride
        : null;

    const calendarEvent = buildDeterministicCalendarEvent(task, {
      shortTitle: parsed.shortTitle || task.title,
      courseShort: parsed.courseShort || task.courseShort,
      summaryNote: parsed.summaryNote || '',
      dueIsoOverride,
    });

    const effectiveDueIso = calendarEvent.endIso || dueIsoOverride || task.lateDueIso || task.dueIso;
    const isSubmitted = task.status === 'entregada';
    const isPastDue = isEffectiveDeadlinePast(effectiveDueIso, null, referenceNow);

    let facetAssociation = null;
    if (parsed.facetRaw && Array.isArray(userFacets) && userFacets.length > 0) {
      const pairs = parseGroqString(String(parsed.facetRaw));
      const matched = matchAssociations(pairs, userFacets);
      facetAssociation = matched[0] || null;
    }

    const shouldAddToCalendar = Boolean(
      isDeliverable && !isPastDue && !isSubmitted && calendarEvent.startIso && calendarEvent.endIso
    );

    return {
      ...task,
      itemKind,
      deliverableProbability,
      isDeliverable,
      isPastDue,
      isSubmitted,
      classificationReason: String(
        parsed.classificationReason || parsed.summaryNote || baseClassificationReason
      ).slice(0, 140),
      shouldAddToCalendar,
      priority: ['high', 'medium', 'low'].includes(parsed.priority) ? parsed.priority : 'medium',
      category: !isDeliverable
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
      ...task,
      itemKind: fallbackScore.itemKind,
      deliverableProbability: fallbackScore.deliverableProbability,
      isDeliverable: baseIsDeliverable,
      isPastDue: baseIsPastDue,
      isSubmitted: baseIsSubmitted,
      classificationReason: baseClassificationReason,
      shouldAddToCalendar: baseShouldAdd,
      priority: task.status === 'vencida' ? 'high' : 'medium',
      category: baseIsDeliverable ? (task.type === 'quiz' ? 'examen' : 'entrega') : 'aviso',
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
 * Classify normalized tasks against the persistent evaluatedTasks registry to prevent duplicates across PCs.
 */
export function diffAgainstEvaluatedRegistry(normalizedTasks = [], evaluatedMap = {}) {
  const toCreate = [];
  const toUpdate = [];
  const unchanged = [];

  for (const task of normalizedTasks) {
    const existing = evaluatedMap[task.taskKey];
    if (!existing) {
      toCreate.push(task);
    } else if (existing.contentHash !== task.contentHash) {
      toUpdate.push({ task, existing });
    } else {
      unchanged.push(existing);
    }
  }

  return { toCreate, toUpdate, unchanged };
}
