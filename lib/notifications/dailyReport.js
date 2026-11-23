/**
 * @file lib/notifications/dailyReport.js
 * Informe diario matutino redactado por usuario (`users/{uid}/dailyReports/{YYYY-MM-DD}`),
 * pensado para guardarse cada mañana en la Agenda del Día y acompañarse de notificación móvil.
 */

import Groq from 'groq-sdk';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { getDateStrInMadrid, formatTaskWithSubfacet, isTaskWithoutSubfacet } from '@/lib/notifications/webPush';
import { syncUserCollectionDelta } from '@/lib/cache/userDeltaCache';

function useAdmin() {
  return !isDevMode() && isFirebaseAdminConfigured() && Boolean(adminDB);
}

function getPreviousDateStr(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export async function readDailyReport(uid, dateStr) {
  if (!uid || !dateStr) return null;
  if (!useAdmin()) {
    return devAdapter.getDoc(`dailyReports_${uid}`, dateStr) || null;
  }
  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('dailyReports')
    .doc(dateStr)
    .get()
    .catch(() => null);
  return snap?.exists ? { id: snap.id, ...snap.data() } : null;
}

export async function saveDailyReport(uid, dateStr, report) {
  if (!uid || !dateStr || !report) return report;
  const docData = { ...report, id: dateStr, uid, date: dateStr, updatedAtMs: Date.now() };
  if (!useAdmin()) {
    devAdapter.setDoc(`dailyReports_${uid}`, dateStr, docData);
    return docData;
  }
  await adminDB
    .collection('users')
    .doc(uid)
    .collection('dailyReports')
    .doc(dateStr)
    .set(docData, { merge: true });
  return docData;
}

async function readUserFacetsSafe(uid) {
  if (!useAdmin()) {
    return devAdapter
      .getCollectionArray(`facetas_${uid}`)
      .filter((f) => f && f.id !== '__moments_gallery__' && f.kind !== 'moments');
  }
  return syncUserCollectionDelta(uid, 'facets', {
    collectionName: 'facetas',
    idKey: 'id',
    limitCount: 40,
    deltaField: 'updatedAtMs',
  }).catch(() => []);
}

export function extractDailyReportMetrics({ tasks = [], facets = [], dateStr }) {
  const safeTasks = (Array.isArray(tasks) ? tasks : []).filter(
    (t) => t && !t.isFacultyInternal && t.audience !== 'faculty_internal'
  );
  const todayTasks = safeTasks.filter(
    (t) =>
      t.status !== 'completed' &&
      t.status !== 'missed' &&
      String(t.dueDate || t.startIso || t.date || '').slice(0, 10) === dateStr
  );
  const priorityToday = todayTasks.filter((t) => !isTaskWithoutSubfacet(t));
  const pendingUnassigned = todayTasks.filter((t) => isTaskWithoutSubfacet(t));
  const yesterdayStr = getPreviousDateStr(dateStr);

  const recentTickets = [];
  for (const facet of Array.isArray(facets) ? facets : []) {
    for (const el of Array.isArray(facet?.elements) ? facet.elements : []) {
      const log = Array.isArray(el?.ticketHistory) ? el.ticketHistory : [];
      for (const entry of log) {
        if (entry?.date === yesterdayStr || entry?.date === dateStr) {
          recentTickets.push({
            subfacet: el.name || '',
            facet: facet.name || '',
            concept: entry.concept || '',
            tickets: Number(entry.tickets) || 1,
            date: entry.date,
          });
        }
      }
    }
  }

  return {
    todayTasks,
    priorityToday,
    pendingUnassigned,
    recentTickets: recentTickets.slice(0, 6),
  };
}

export function buildDeterministicDailyReportText({ dateStr, preferredName = '', metrics }) {
  const { priorityToday = [], pendingUnassigned = [], recentTickets = [] } = metrics || {};
  const greeting = preferredName ? `Buenos días, ${preferredName}.` : 'Buenos días.';
  const parts = [];

  if (priorityToday.length > 0) {
    const names = priorityToday
      .slice(0, 4)
      .map((t) => formatTaskWithSubfacet(t))
      .join(', ');
    parts.push(
      `Hoy (${dateStr}) tienes ${priorityToday.length} ${
        priorityToday.length === 1 ? 'tarea prioritaria' : 'tareas prioritarias'
      } en tu agenda: ${names}${
        priorityToday.length > 4 ? ` y ${priorityToday.length - 4} más` : ''
      }.`
    );
  } else {
    parts.push(`Hoy (${dateStr}) no tienes entregas o bloques prioritarios con subfaceta programados en tu agenda.`);
  }

  if (recentTickets.length > 0) {
    const ticketsSum = recentTickets.reduce((s, r) => s + (r.tickets > 0 ? r.tickets : 0), 0);
    if (ticketsSum > 0) {
      const highlights = recentTickets
        .slice(0, 2)
        .map((r) => `${r.subfacet || r.concept}`)
        .join(' y ');
      parts.push(`Avances recientes registrados: +${ticketsSum} tickets (${highlights}).`);
    }
  }

  if (pendingUnassigned.length > 0) {
    parts.push(
      `Tienes ${pendingUnassigned.length} ${
        pendingUnassigned.length === 1 ? 'elemento pendiente' : 'elementos pendientes'
      } por leer sin subfaceta asignada en tu buzón.`
    );
  }

  const headline =
    priorityToday.length > 0
      ? formatTaskWithSubfacet(priorityToday[0])
      : `Informe diario · ${dateStr}`;

  return {
    headline,
    reportText: `${greeting} ${parts.join(' ')}`.trim(),
  };
}

async function generateGroqReportText({ dateStr, preferredName, metrics, apiKey, completeFn }) {
  const deterministic = buildDeterministicDailyReportText({ dateStr, preferredName, metrics });
  const key = String(apiKey ?? process.env.GROQ_API_KEY ?? '').trim();
  if (!key && !completeFn) return { ...deterministic, source: 'deterministic' };

  try {
    const compactInput = {
      fecha: dateStr,
      nombre: preferredName || 'Estudiante',
      prioritariasHoy: metrics.priorityToday.slice(0, 6).map((t) => formatTaskWithSubfacet(t)),
      avancesRecientes: metrics.recentTickets.slice(0, 4).map((r) => `${r.subfacet}: ${r.concept} (+${r.tickets})`),
      porLeerSinSubfaceta: metrics.pendingUnassigned.length,
    };
    const systemPrompt =
      'Redacta un informe diario matutino en español claro y sereno (máx. 3 frases, sin markdown, sin saludos artificiales largos) resumiendo qué hay hoy en la agenda y los avances recientes de tickets.';
    const userPrompt = JSON.stringify(compactInput);

    let text = '';
    if (completeFn) {
      text = await completeFn({ systemPrompt, userPrompt });
    } else {
      const groq = new Groq({ apiKey: key });
      const res = await groq.chat.completions.create({
        model: 'openai/gpt-oss-20b',
        reasoning_effort: 'low',
        temperature: 0.25,
        max_tokens: 220,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      text = String(res?.choices?.[0]?.message?.content || '').trim();
    }
    const cleaned = text.replace(/\s+/g, ' ').trim().slice(0, 420);
    if (!cleaned) return { ...deterministic, source: 'deterministic' };
    return {
      headline: deterministic.headline,
      reportText: cleaned,
      source: 'groq',
    };
  } catch {
    return { ...deterministic, source: 'deterministic' };
  }
}

/**
 * Asegura que el informe diario redactado de hoy existe guardado en la Agenda del Día del usuario.
 * Idempotente por `(uid, dateStr)` para evitar regenerarlo o gastar créditos duplicados.
 */
export async function ensureMorningDailyReportForUser(
  uid,
  {
    now = new Date(),
    dateStr: explicitDateStr = '',
    tasks = [],
    facets = null,
    preferredName = '',
    apiKey,
    completeFn,
    force = false,
  } = {}
) {
  if (!uid) return null;
  const dateStr = explicitDateStr || getDateStrInMadrid(now);
  if (!force) {
    const existing = await readDailyReport(uid, dateStr);
    if (existing?.reportText) return existing;
  }

  const resolvedFacets = Array.isArray(facets) ? facets : await readUserFacetsSafe(uid);
  const metrics = extractDailyReportMetrics({ tasks, facets: resolvedFacets, dateStr });
  const generated = await generateGroqReportText({
    dateStr,
    preferredName,
    metrics,
    apiKey,
    completeFn,
  });

  const reportDoc = {
    id: dateStr,
    uid,
    date: dateStr,
    headline: generated.headline,
    reportText: generated.reportText,
    todayTasksCount: metrics.priorityToday.length,
    unassignedCount: metrics.pendingUnassigned.length,
    recentTicketsCount: metrics.recentTickets.reduce((s, r) => s + (r.tickets > 0 ? r.tickets : 0), 0),
    source: generated.source,
    generatedAt: new Date(now).toISOString(),
  };

  return saveDailyReport(uid, dateStr, reportDoc);
}
