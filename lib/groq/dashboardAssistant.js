import Groq from 'groq-sdk';
import { taskProgress } from '@/lib/facets/taskProgress';
import { formatMadridIsoFromParts } from '@/lib/groq/campusSynthesizer';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { getMonthKey, MAX_MOMENTS_PER_MONTH } from '@/services/moments';
import { computeLiveStaleness, hydrateLiveTaskFlags } from '@/lib/campus/storage';
import { getTaskCompactPresentation } from '@/lib/campus/taskPresentation';
import {
  buildSuggestedFacetFallback,
  calculateProgressionDelta,
  matchAssociations,
  normalizeText,
} from '@/lib/groq/facetParser';
import {
  getUserCacheManifest,
  recordUserDomainMutation,
  syncUserCollectionDelta,
  syncUserSingleDocCached,
} from '@/lib/cache/userDeltaCache';

const MADRID_TZ = 'Europe/Madrid';
const MAX_HISTORY_MESSAGES = 4;
const MAX_USER_MESSAGE_CHARS = 1200;
const MAX_HISTORY_ITEM_CHARS = 400;
const MAX_PROMPT_DATA_CHARS = 6500;
const MIN_REQUEST_GAP_MS = 1500;
const lastRequestByUid = new Map();

function formatMadridDateIso(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: MADRID_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return now.toISOString().slice(0, 10);
}

function useFirestoreAdmin(options = {}) {
  if (typeof options.useAdmin === 'boolean') return options.useAdmin;
  return !isDevMode() && isFirebaseAdminConfigured();
}

function getStageName(levelNum) {
  const lvl = Math.max(1, Number(levelNum) || 1);
  if (lvl >= 4) return 'Volumen';
  if (lvl === 3) return 'Plano';
  if (lvl === 2) return 'Línea';
  return 'Punto';
}

function formatMadridNowLabel(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: MADRID_TZ,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now);
  } catch {
    return now.toISOString();
  }
}

function isConfidentialTask(task) {
  return Boolean(task?.isFacultyInternal || task?.audience === 'faculty_internal');
}

/**
 * Sanitizes incoming chat history so only valid user/assistant turns of bounded size reach the LLM.
 */
export function sanitizeChatHistory(rawHistory = []) {
  if (!Array.isArray(rawHistory)) return [];
  const cleaned = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_MESSAGES * 2)) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
    if (!role) continue;
    const content = String(item.content || '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, MAX_HISTORY_ITEM_CHARS);
    if (!content) continue;
    cleaned.push({ role, content });
  }
  return cleaned.slice(-MAX_HISTORY_MESSAGES);
}

async function readUserCollections(uid, useAdmin) {
  if (!useAdmin) {
    const profileDoc = devAdapter.getDoc('users', uid) || {};
    const facetsRaw = devAdapter.getCollectionArray(`facetas_${uid}`);
    const tasksRaw = devAdapter.getCollectionArray(`tasks_${uid}`);
    const momentsRaw = devAdapter.getCollectionArray(`moments_${uid}`);
    const syncStatusRaw = devAdapter.getDoc(`campusSync_${uid}`, 'syncStatus') || {};
    const campusSettings = devAdapter.getDoc(`campusSync_${uid}`, 'settings') || {};
    const campusSnapshot = devAdapter.getDoc(`campusSync_${uid}`, 'snapshot') || {};
    const campusEvalRaw = devAdapter.getCollectionArray(`campusEvaluatedTasks_${uid}`);

    return {
      profileDoc,
      facetsRaw,
      tasksRaw,
      momentsRaw,
      syncStatusRaw,
      campusSettings,
      campusSnapshot,
      campusEvalRaw,
    };
  }

  // All Firestore reads are strictly rooted under `users/{uid}` and gated by the
  // 1-doc revision manifest (`_meta/cacheVersions`) + incremental delta queries (`updatedAtMs > watermark`).
  const userRef = adminDB.collection('users').doc(uid);
  const manifest = await getUserCacheManifest(uid);

  const [
    profileDoc,
    facetsRaw,
    tasksRaw,
    momentsRaw,
    syncStatusRaw,
    campusSettings,
    campusSnapshot,
    campusEvalRaw,
  ] = await Promise.all([
    syncUserSingleDocCached(
      uid,
      'profile',
      'profile',
      async () => {
        const snap = await userRef.get();
        return snap.exists ? snap.data() || {} : {};
      },
      { manifest }
    ),
    syncUserCollectionDelta(uid, 'facets', {
      collectionName: 'facetas',
      idKey: 'id',
      limitCount: 50,
      deltaField: 'updatedAtMs',
      clientWritable: true,
      manifest,
    }),
    syncUserCollectionDelta(uid, 'tasks', {
      collectionName: 'tasks',
      idKey: 'id',
      limitCount: 100,
      deltaField: 'updatedAtMs',
      clientWritable: true,
      manifest,
    }),
    syncUserCollectionDelta(uid, 'moments', {
      collectionName: 'moments',
      idKey: 'id',
      limitCount: 50,
      deltaField: 'createdAtMs',
      clientWritable: true,
      manifest,
    }),
    syncUserSingleDocCached(
      uid,
      'campusSyncStatus',
      'campus',
      async () => {
        const snap = await userRef.collection('campusSync').doc('syncStatus').get();
        return snap.exists ? snap.data() || {} : {};
      },
      { manifest }
    ),
    syncUserSingleDocCached(
      uid,
      'campusSettings',
      'campus',
      async () => {
        const snap = await userRef.collection('campusSync').doc('settings').get();
        return snap.exists ? snap.data() || {} : {};
      },
      { manifest }
    ),
    syncUserSingleDocCached(
      uid,
      'campusSnapshot',
      'campus',
      async () => {
        const snap = await userRef.collection('campusSync').doc('snapshot').get();
        return snap.exists ? snap.data() || {} : {};
      },
      { manifest }
    ),
    syncUserCollectionDelta(uid, 'campus', {
      collectionName: 'campusEvaluatedTasks',
      idKey: 'taskKey',
      limitCount: 100,
      deltaField: 'updatedAtMs',
      manifest,
    }),
  ]);

  return {
    profileDoc: profileDoc || {},
    facetsRaw: facetsRaw || [],
    tasksRaw: tasksRaw || [],
    momentsRaw: momentsRaw || [],
    syncStatusRaw: syncStatusRaw || {},
    campusSettings: campusSettings || {},
    campusSnapshot: campusSnapshot || {},
    campusEvalRaw: campusEvalRaw || [],
  };
}

/**
 * Fetches and shapes ONLY the authenticated user's dashboard & Firebase records.
 * Never accepts or scans external UIDs, billing tokens, or other tenants' records.
 */
export async function fetchScopedUserDashboardContext(uid, options = {}) {
  const safeUid = String(uid || '').trim();
  if (!safeUid) {
    throw new Error('UID autenticado requerido para construir el contexto del asistente.');
  }

  const includeConfidential = Boolean(options.includeConfidential);
  const now = options.now instanceof Date ? options.now : new Date();
  const nowMs = now.getTime();
  const useAdmin = useFirestoreAdmin(options);

  const {
    profileDoc,
    facetsRaw,
    tasksRaw,
    momentsRaw,
    syncStatusRaw,
    campusSettings,
    campusSnapshot,
    campusEvalRaw,
  } = await readUserCollections(safeUid, useAdmin);

  const firstName = String(profileDoc.firstName || '').trim();
  const lastName = String(profileDoc.lastName || '').trim();
  const displayName = String(profileDoc.displayName || '').trim();
  const fallbackName = String(options.authFallbackName || '').trim();
  const preferredName =
    firstName ||
    (displayName ? displayName.split(/\s+/)[0] : '') ||
    (fallbackName ? fallbackName.split(/\s+/)[0] : '') ||
    'Usuario';

  // Dimensions & elements (exclude legacy __moments_gallery__ doc)
  const dimensions = facetsRaw
    .filter((f) => f && f.id !== '__moments_gallery__' && f.kind !== 'moments' && f.name !== '__moments_gallery__')
    .map((f) => {
      const elements = (Array.isArray(f.elements) ? f.elements : []).map((el) => ({
        name: String(el?.name || '').slice(0, 80),
        level: Math.max(1, Number(el?.level) || 1),
        investedMinutes: Math.round((Number(el?.lockInStats?.totalMs) || 0) / 60000),
        avgProductivity:
          typeof el?.lockInStats?.avgProductivity === 'number'
            ? el.lockInStats.avgProductivity
            : null,
      }));
      const avgLevel =
        elements.length > 0
          ? Math.max(1, Math.round(elements.reduce((acc, el) => acc + el.level, 0) / elements.length))
          : 1;
      return {
        id: f.id,
        name: String(f.name || '').slice(0, 80),
        description: String(f.description || '').slice(0, 160),
        averageLevel: avgLevel,
        stageName: getStageName(avgLevel),
        elements,
      };
    });

  // Tasks & commitment stats matching useTasks.js
  const scopedTasks = tasksRaw.filter((t) => includeConfidential || !isConfidentialTask(t));
  const { completed, half, missed, pending, evaluatedCount, overallCommitmentScore } = taskProgress(scopedTasks);
  const sortByDue = (a, b) =>
    String(a?.dueDate || a?.date || '9999').localeCompare(String(b?.dueDate || b?.date || '9999'));

  const pendingTasks = scopedTasks
    .filter((t) => t.status === 'pending')
    .sort(sortByDue)
    .slice(0, 25)
    .map((t) => ({
      title: String(t.title || '').slice(0, 140),
      facetName: String(t.facetName || 'General').slice(0, 80),
      elementName: String(t.elementName || '').slice(0, 80),
      dueDate: String(t.dueDate || t.date || '').slice(0, 25),
      source: String(t.source || 'manual'),
      isPastDue: Boolean(t.isPastDue),
    }));

  const recentEvaluatedTasks = scopedTasks
    .filter((t) => t.status !== 'pending')
    .slice(0, 15)
    .map((t) => ({
      title: String(t.title || '').slice(0, 140),
      status: t.status,
      facetName: String(t.facetName || 'General').slice(0, 80),
      dueDate: String(t.dueDate || t.date || '').slice(0, 25),
    }));

  // Moments (text metadata only, never image binaries)
  const currentMonthKey = getMonthKey(now);
  const sortedMoments = [...momentsRaw].sort(
    (a, b) =>
      String(b?.date || '').localeCompare(String(a?.date || '')) ||
      (Number(b?.createdAtMs) || 0) - (Number(a?.createdAtMs) || 0)
  );
  const currentMonthMomentsCount = sortedMoments.filter(
    (m) => (m?.monthKey || getMonthKey(m?.date)) === currentMonthKey
  ).length;
  const recentMoments = sortedMoments.slice(0, 10).map((m) => ({
    title: String(m?.title || '').slice(0, 100),
    date: String(m?.date || '').slice(0, 20),
    note: String(m?.note || m?.description || '').slice(0, 140),
  }));

  // Campus Sync (strictly scoped to this UID; confidential faculty tasks excluded unless unlocked)
  const liveSyncStatus = computeLiveStaleness(syncStatusRaw || {}, 45);
  const hydratedCampus = campusEvalRaw.map((item) => hydrateLiveTaskFlags(item, nowMs));
  const studentCampusItems = hydratedCampus.filter((t) => !isConfidentialTask(t));

  const pendingDeliverables = studentCampusItems
    .filter((t) => t.isDeliverable && !t.isSubmitted && !t.isPastDue)
    .sort((a, b) => String(a.dueIso || '9999').localeCompare(String(b.dueIso || '9999')))
    .slice(0, 20)
    .map((t) => {
      const p = getTaskCompactPresentation(t);
      return {
        taskKey: t.taskKey,
        courseAbbr: p.courseAbbr,
        generalConcept: p.generalConcept,
        compactHeadline: p.compactHeadline,
        dueFormatted: p.dueFormatted,
        fullDueText: p.fullDueText,
        rawCourseName: p.rawCourseName,
        rawTaskTitle: p.rawTaskTitle,
        professor: p.professor,
        submissionStatus: p.submissionStatus,
        rawDetails: p.rawDetails,
        moodleUrl: p.moodleUrl,
        dueIso: t.dueIso || null,
        probability: t.deliverableProbability ?? null,
        facet: t.facetAssociation?.facetName || null,
      };
    });

  const overdueDeliverables = studentCampusItems
    .filter((t) => t.isDeliverable && !t.isSubmitted && t.isPastDue)
    .slice(0, 10)
    .map((t) => ({
      title: String(t.title || '').slice(0, 140),
      courseShort: String(t.courseShort || 'Universidad').slice(0, 40),
      dueText: String(t.dueText || t.dueIso || '').slice(0, 60),
    }));

  const submittedDeliverablesCount = studentCampusItems.filter(
    (t) => t.isDeliverable && t.isSubmitted
  ).length;

  const confidentialFacultyTasks = includeConfidential
    ? hydratedCampus
        .filter((t) => isConfidentialTask(t))
        .slice(0, 15)
        .map((t) => ({
          title: String(t.title || '').slice(0, 140),
          courseShort: String(t.courseShort || 'Universidad').slice(0, 40),
          dueText: String(t.dueText || t.dueIso || '').slice(0, 60),
          reason: String(t.facultyReason || '').slice(0, 120),
        }))
    : undefined;

  const avgLevelOverall =
    dimensions.length > 0
      ? Math.max(
          1,
          Math.round(dimensions.reduce((acc, d) => acc + d.averageLevel, 0) / dimensions.length)
        )
      : 1;

  const courses = (Array.isArray(campusSnapshot?.courses) ? campusSnapshot.courses : [])
    .slice(0, 15)
    .map((c) => ({
      shortName: String(c?.shortName || '').slice(0, 30),
      fullname: String(c?.fullname || '').slice(0, 90),
    }));

  return {
    scopeAudit: {
      uid: safeUid,
      isolatedToUid: true,
      confidentialIncluded: includeConfidential,
      todayIso: formatMadridDateIso(now),
      generatedAtMadrid: formatMadridNowLabel(now),
    },
    profile: {
      preferredName,
      fullName: [firstName, lastName].filter(Boolean).join(' ') || displayName || preferredName,
      language: String(profileDoc.language || 'es-ES'),
      country: String(profileDoc.country || ''),
      role: profileDoc.role === 'admin' || profileDoc.isAdmin ? 'admin' : 'user',
      preferredUniversityId: String(campusSettings?.preferredUniversityId || 'urjc'),
    },
    overview: {
      overallLevel: `LVL ${avgLevelOverall}`,
      stageName: getStageName(avgLevelOverall),
      commitmentScore: overallCommitmentScore,
      dimensionsCount: dimensions.length,
      tasksStats: {
        total: scopedTasks.length,
        pending,
        completed,
        half,
        missed,
        evaluatedCount,
      },
      currentMonthMoments: {
        count: currentMonthMomentsCount,
        maxPerMonth: MAX_MOMENTS_PER_MONTH,
      },
    },
    dimensions,
    agenda: {
      pendingTasks,
      recentEvaluatedTasks,
    },
    moments: recentMoments,
    universityCampus: {
      syncStatus: liveSyncStatus.status,
      isStale: Boolean(liveSyncStatus.isStale),
      lastSuccessAt: liveSyncStatus.lastSuccessAt || null,
      courses,
      pendingDeliverables,
      overdueDeliverables,
      submittedDeliverablesCount,
      ...(confidentialFacultyTasks ? { confidentialFacultyTasks } : {}),
    },
  };
}

/**
 * Parses and strips optional `<YGT_ACTION>{...}</YGT_ACTION>` directives emitted by the assistant.
 */
export function extractAssistantActions(rawReply = '') {
  const actions = [];
  const cleanReply = String(rawReply || '')
    .replace(/<YGT_ACTION>\s*([\s\S]*?)\s*<\/YGT_ACTION>/gi, (_, jsonText) => {
      try {
        const parsed = JSON.parse(String(jsonText || '').trim());
        if (parsed && typeof parsed === 'object' && parsed.type) {
          actions.push(parsed);
        }
      } catch {
        // Ignore malformed directive
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanReply, actions };
}

// Use calendar-day arithmetic on Madrid's civil date, even across midnight or DST.
export function requestedCalendarDay(message, now) {
  const today = formatMadridDateIso(now);
  const words = normalizeText(message).replace(/\b(?:por|de) la manana\b/g, '');
  const iso = words.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso) return iso[0];
  const numeric = words.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (numeric) return numeric[3] + '-' + numeric[2].padStart(2, '0') + '-' + numeric[1].padStart(2, '0');
  const day = new Date(today + 'T12:00:00Z');
  const weekdayNames = ['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];
  if (/\b(?:semana|mes|ano|pasado|anterior)\b/.test(words.replace(/pasado manana/g, '')) ||
      /\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+\d/.test(words)) return null;
  const matches = [...words.matchAll(/\b(pasado manana|manana|hoy|domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/g)];
  if (matches.length !== 1) return null;
  const word = matches[0][0];
  const target = weekdayNames.indexOf(word);
  const offset = target >= 0 ? ((target - day.getUTCDay() + 7) % 7 || 7)
    : word === 'hoy' ? 0 : word === 'manana' ? 1 : 2;
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

function buildActionTaskDates(dueDateRaw, startTimeRaw, endTimeRaw, now = new Date()) {
  const fallbackDue = formatMadridDateIso(now);
  const dueDate = String(dueDateRaw || '').trim() || fallbackDue;

  const civilDay = new Date(dueDate + 'T12:00:00Z');
  if (!Number.isFinite(civilDay.getTime()) || civilDay.toISOString().slice(0, 10) !== dueDate)
    throw new Error('Fecha de calendario no válida: ' + dueDate);
  const normalizeHHMM = (val) => {
    const m = String(val || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const hh = Math.min(23, Math.max(0, Number(m[1])));
    const mm = Math.min(59, Math.max(0, Number(m[2])));
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  const startTime = normalizeHHMM(startTimeRaw);
  const endTime = normalizeHHMM(endTimeRaw);
  const [year, month, day] = dueDate.split('-').map(Number);
  const atMadridTime = time => formatMadridIsoFromParts(year, month, day, ...time.split(':').map(Number));
  const startIso = startTime ? atMadridTime(startTime) : dueDate;
  const endIso = endTime ? atMadridTime(endTime) : startIso;
  if (!startIso || !endIso) throw new Error('La hora indicada no existe en Madrid el día del cambio horario.');

  return {
    dueDate,
    startTime,
    endTime,
    startIso,
    endIso,
    date: startIso,
  };
}

async function applyAssistantElementDelta(uid, associations = [], delta = 0, useAdmin = true) {
  if (!uid || !Array.isArray(associations) || associations.length === 0 || !delta) {
    return [];
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const applied = [];

  for (const assoc of associations) {
    if (!assoc?.facetId) continue;
    try {
      let facetData = null;
      if (!useAdmin) {
        facetData = devAdapter.getDoc(`facetas_${uid}`, assoc.facetId);
      } else {
        const snap = await adminDB
          .collection('users')
          .doc(uid)
          .collection('facetas')
          .doc(assoc.facetId)
          .get();
        if (snap.exists) facetData = { id: snap.id, ...snap.data() };
      }
      if (!facetData) continue;

      const elements = Array.isArray(facetData.elements) ? [...facetData.elements] : [];
      let targetIdx = assoc.elementId
        ? elements.findIndex((e) => e.id === assoc.elementId)
        : -1;
      if (targetIdx === -1 && assoc.rawSubfacetName) {
        const normSub = normalizeText(assoc.rawSubfacetName);
        targetIdx = elements.findIndex((e) => normalizeText(e.name) === normSub);
      }
      if (targetIdx === -1 && elements.length > 0) {
        targetIdx = 0;
      }

      if (targetIdx !== -1) {
        const targetEl = elements[targetIdx];
        const previousLevel = Number(targetEl.level) || 1;
        const newLevel = Math.max(1, previousLevel + delta);
        elements[targetIdx] = { ...targetEl, level: newLevel, updatedAt: nowIso };

        if (!useAdmin) {
          devAdapter.setDoc(`facetas_${uid}`, assoc.facetId, {
            ...facetData,
            elements,
            updatedAt: nowIso,
            updatedAtMs: nowMs,
          });
        } else {
          await adminDB
            .collection('users')
            .doc(uid)
            .collection('facetas')
            .doc(assoc.facetId)
            .update({ elements, updatedAt: Timestamp.now(), updatedAtMs: nowMs });
          await recordUserDomainMutation(uid, 'facets', {
            upsertedDocs: [{ ...facetData, id: assoc.facetId, elements, updatedAt: nowIso, updatedAtMs: nowMs }],
            idKey: 'id',
          });
        }

        applied.push({
          facetId: assoc.facetId,
          facetName: facetData.name,
          elementId: targetEl.id,
          elementName: targetEl.name,
          previousLevel,
          newLevel,
          delta,
        });
      } else if (assoc.rawSubfacetName) {
        const newEl = {
          id: `elem_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
          name: String(assoc.rawSubfacetName).trim().slice(0, 150),
          photo: '',
          level: Math.max(1, 1 + delta),
          characteristics: {},
          notes: '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const nextElements = [...elements, newEl];
        if (!useAdmin) {
          devAdapter.setDoc(`facetas_${uid}`, assoc.facetId, {
            ...facetData,
            elements: nextElements,
            updatedAt: nowIso,
            updatedAtMs: nowMs,
          });
        } else {
          await adminDB
            .collection('users')
            .doc(uid)
            .collection('facetas')
            .doc(assoc.facetId)
            .update({ elements: nextElements, updatedAt: Timestamp.now(), updatedAtMs: nowMs });
          await recordUserDomainMutation(uid, 'facets', {
            upsertedDocs: [{ ...facetData, id: assoc.facetId, elements: nextElements, updatedAt: nowIso, updatedAtMs: nowMs }],
            idKey: 'id',
          });
        }
        applied.push({
          facetId: assoc.facetId,
          facetName: facetData.name,
          elementId: newEl.id,
          elementName: newEl.name,
          previousLevel: 1,
          newLevel: newEl.level,
          delta,
        });
      }
    } catch (err) {
      console.warn('[Assistant] Error updating facet progression:', err?.message);
    }
  }
  return applied;
}

async function executeAssistantActions(uid, actions = [], { facetsRaw = [], tasksRaw = [], useAdmin = true, now = new Date() } = {}) {
  if (!Array.isArray(actions) || actions.length === 0) return [];
  const executed = [];

  for (const act of actions.slice(0, 3)) {
    if (!act || typeof act !== 'object') continue;

    if (act.type === 'create_task') {
      const title = String(act.title || '').trim().slice(0, 200);
      if (!title) continue;

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const taskId = `task_${nowMs}_${Math.random().toString(36).slice(2, 9)}`;
      const safeStatus = ['pending', 'completed', 'half', 'missed'].includes(act.status)
        ? act.status
        : 'pending';
      const dates = buildActionTaskDates(act.dueDate, act.startTime, act.endTime, now);

      const descParts = [];
      if (dates.startTime && dates.endTime) {
        descParts.push(`Horario: ${dates.startTime}–${dates.endTime}`);
      } else if (dates.startTime) {
        descParts.push(`Hora: ${dates.startTime}`);
      }
      if (act.description) {
        const cleanDesc = String(act.description).trim();
        if (cleanDesc && !descParts.some((p) => p.includes(cleanDesc))) {
          descParts.push(cleanDesc);
        }
      }
      const description = descParts.join(' · ').slice(0, 2000);

      const rawFacetName = String(act.matchedFacetName || '').trim().toLowerCase();
      const rawSubfacetName = String(act.matchedSubfacetName || '').trim().toLowerCase();
      const associations = rawFacetName
        ? matchAssociations([{ rawFacetName, rawSubfacetName }], facetsRaw)
        : [];
      const primary = associations[0] || null;
      const progressDelta = calculateProgressionDelta(safeStatus);

      const hasSubfacet = Boolean(primary?.facetId && (primary?.elementId || primary?.elementName));

      let appliedChanges = [];
      let needsFacetInbox = false;
      let facetSuggestion = null;

      if (hasSubfacet) {
        if (progressDelta !== 0) {
          appliedChanges = await applyAssistantElementDelta(uid, associations, progressDelta, useAdmin);
        }
      } else {
        needsFacetInbox = true;
        facetSuggestion = buildSuggestedFacetFallback(
          { title, description },
          {
            noMatch: true,
            pairs: [],
            suggestion: act.suggestedNewFacet
              ? {
                  name: String(act.suggestedNewFacet).trim().slice(0, 120),
                  subfacetName: String(act.suggestedNewSubfacet || title).trim().slice(0, 120),
                  reason: String(
                    act.reason ||
                      'No se encontró una colección compatible; puedes crearla o rebuscarla desde el buzón.'
                  )
                    .trim()
                    .slice(0, 260),
                }
              : null,
          }
        );
      }

      const matchedFacetObj = hasSubfacet
        ? facetsRaw.find((f) => f && f.id === primary.facetId) || null
        : null;
      const primaryApplied = appliedChanges[0] || null;
      const resolvedElementId = hasSubfacet ? (primary?.elementId || primaryApplied?.elementId || '') : '';
      const resolvedElementName = hasSubfacet ? (primary?.elementName || primaryApplied?.elementName || '') : '';
      const canonicalRaw = hasSubfacet && primary?.facetName
        ? `${String(primary.facetName).toLowerCase()}, ${String(resolvedElementName || 'general').toLowerCase()}.`
        : '';
      const inferredImportant =
        Boolean(act.isImportant) ||
        /\b(importante|urgente|prioritari[oa]|cr[ií]tic[oa]|examen|imprescindible)\b/i.test(
          `${title} ${description}`
        );

      const taskDoc = {
        id: taskId,
        userId: uid,
        title,
        description,
        status: safeStatus,
        date: dates.date,
        dueDate: dates.dueDate,
        startIso: dates.startIso,
        endIso: dates.endIso,
        facetId: hasSubfacet ? String(primary.facetId) : '',
        facetName: hasSubfacet ? String(primary.facetName || '') : '',
        elementId: String(resolvedElementId || ''),
        elementName: String(resolvedElementName || ''),
        ...(matchedFacetObj?.colorId ? { colorId: String(matchedFacetObj.colorId) } : {}),
        ...(matchedFacetObj?.colorHex ? { colorHex: String(matchedFacetObj.colorHex) } : {}),
        isImportant: inferredImportant,
        source: 'manual',
        groqStatus: hasSubfacet ? 'analyzed' : 'needs_facet',
        groqMessage: hasSubfacet
          ? 'Creada y asociada por VAXUR AI.'
          : facetSuggestion?.reason || 'Sin subfaceta compatible; enviada al buzón IA.',
        groqOutputRaw: canonicalRaw,
        associations: hasSubfacet ? associations : [],
        progressDelta,
        appliedDelta: hasSubfacet ? progressDelta : 0,
        needsFacetInbox,
        readState: hasSubfacet ? 'leido' : 'por_leer',
        facetSuggestion,
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      };

      if (!useAdmin) {
        devAdapter.setDoc(`tasks_${uid}`, taskId, taskDoc);
      } else {
        await adminDB
          .collection('users')
          .doc(uid)
          .collection('tasks')
          .doc(taskId)
          .set({
            ...taskDoc,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
            updatedAtMs: nowMs,
          });
        await recordUserDomainMutation(uid, 'tasks', {
          upsertedDocs: [taskDoc],
          idKey: 'id',
        });
      }

      executed.push({
        type: 'create_task',
        task: taskDoc,
        matchedFacet: hasSubfacet,
        facetName: taskDoc.facetName,
        elementName: taskDoc.elementName,
        needsFacetInbox: Boolean(taskDoc.needsFacetInbox),
        suggestion: taskDoc.facetSuggestion,
        appliedChanges,
      });
    } else if (act.type === 'update_task_status') {
      const safeStatus = ['completed', 'half', 'missed'].includes(act.status) ? act.status : null;
      if (!safeStatus) continue;

      const normQuery = normalizeText(act.titleQuery || '');
      const targetTask = tasksRaw.find(
        (t) =>
          (act.taskId && t.id === act.taskId) ||
          (normQuery && normalizeText(t.title).includes(normQuery))
      );
      if (!targetTask) continue;

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const progressDelta = calculateProgressionDelta(safeStatus);
      const prevAppliedDelta = Number(targetTask.appliedDelta) || 0;

      let associations = [];
      if (targetTask.facetId && (targetTask.elementId || targetTask.elementName)) {
        associations = [
          {
            facetId: targetTask.facetId,
            facetName: targetTask.facetName || '',
            elementId: targetTask.elementId || null,
            elementName: targetTask.elementName || null,
            rawFacetName: String(targetTask.facetName || '').toLowerCase(),
            rawSubfacetName: String(targetTask.elementName || '').toLowerCase(),
          },
        ];
      } else if (act.matchedFacetName) {
        associations = matchAssociations(
          [
            {
              rawFacetName: String(act.matchedFacetName || '').toLowerCase(),
              rawSubfacetName: String(act.matchedSubfacetName || '').toLowerCase(),
            },
          ],
          facetsRaw
        );
      }

      const primary = associations[0] || null;
      const hasSubfacet = Boolean(primary?.facetId && (primary?.elementId || primary?.elementName));
      let appliedChanges = [];
      let needsFacetInbox = false;
      let facetSuggestion = null;

      if (hasSubfacet) {
        const deltaToApply = progressDelta - prevAppliedDelta;
        if (deltaToApply !== 0) {
          appliedChanges = await applyAssistantElementDelta(uid, associations, deltaToApply, useAdmin);
        }
      } else {
        needsFacetInbox = true;
        facetSuggestion = buildSuggestedFacetFallback(targetTask, {
          noMatch: true,
          pairs: [],
          suggestion: act.suggestedNewFacet
            ? {
                name: String(act.suggestedNewFacet).trim().slice(0, 120),
                subfacetName: String(act.suggestedNewSubfacet || targetTask.title).trim().slice(0, 120),
                reason: String(
                  act.reason || 'Ninguna subfaceta actual encaja con esta tarea.'
                )
                  .trim()
                  .slice(0, 260),
              }
            : null,
        });
      }

      const primaryApplied = appliedChanges[0] || null;
      const resolvedElementId = hasSubfacet ? (primary?.elementId || primaryApplied?.elementId || '') : '';
      const resolvedElementName = hasSubfacet ? (primary?.elementName || primaryApplied?.elementName || '') : '';
      const patch = {
        status: safeStatus,
        facetId: hasSubfacet ? String(primary.facetId) : '',
        facetName: hasSubfacet ? String(primary.facetName || '') : '',
        elementId: String(resolvedElementId || ''),
        elementName: String(resolvedElementName || ''),
        groqStatus: hasSubfacet ? 'analyzed' : 'needs_facet',
        groqMessage: hasSubfacet
          ? 'Estado y asociación actualizados por VAXUR AI.'
          : facetSuggestion?.reason || 'Enviada al buzón IA.',
        groqOutputRaw: hasSubfacet && primary?.facetName
          ? `${String(primary.facetName).toLowerCase()}, ${String(resolvedElementName || 'general').toLowerCase()}.`
          : '',
        associations: hasSubfacet ? associations : [],
        progressDelta,
        appliedDelta: hasSubfacet ? progressDelta : 0,
        needsFacetInbox,
        readState: hasSubfacet ? 'leido' : 'por_leer',
        facetSuggestion,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      };

      const mergedDoc = { ...targetTask, ...patch, id: targetTask.id };

      if (!useAdmin) {
        devAdapter.setDoc(`tasks_${uid}`, targetTask.id, mergedDoc);
      } else {
        await adminDB
          .collection('users')
          .doc(uid)
          .collection('tasks')
          .doc(targetTask.id)
          .set({ ...patch, updatedAt: Timestamp.now() }, { merge: true });
        await recordUserDomainMutation(uid, 'tasks', {
          upsertedDocs: [mergedDoc],
          idKey: 'id',
        });
      }

      executed.push({
        type: 'update_task_status',
        task: mergedDoc,
        matchedFacet: Boolean(primary?.facetId),
        facetName: mergedDoc.facetName,
        elementName: mergedDoc.elementName,
        needsFacetInbox: Boolean(mergedDoc.needsFacetInbox),
        suggestion: mergedDoc.facetSuggestion,
        appliedChanges,
      });
    }
  }

  return executed;
}

function compactContextForPrompt(scopedContext = {}) {
  const campus = scopedContext?.universityCampus || {};
  const deliverables = (Array.isArray(campus.pendingDeliverables) ? campus.pendingDeliverables : [])
    .slice(0, 12)
    .map((d) => ({
      c: d.courseAbbr || '',
      t: String(d.generalConcept || d.compactHeadline || '').slice(0, 80),
      due: d.dueFormatted || '',
      ...(d.submissionStatus ? { st: String(d.submissionStatus).slice(0, 40) } : {}),
      ...(d.facet ? { f: d.facet } : {}),
    }));

  const pendingTasks = (Array.isArray(scopedContext?.agenda?.pendingTasks) ? scopedContext.agenda.pendingTasks : [])
    .slice(0, 14)
    .map((t) => ({
      t: String(t.title || '').slice(0, 80),
      f: t.facetName || 'General',
      ...(t.elementName ? { s: t.elementName } : {}),
      due: String(t.dueDate || '').slice(0, 16),
      ...(t.isPastDue ? { late: true } : {}),
    }));

  const recentTasks = (Array.isArray(scopedContext?.agenda?.recentEvaluatedTasks) ? scopedContext.agenda.recentEvaluatedTasks : [])
    .slice(0, 5)
    .map((t) => ({
      t: String(t.title || '').slice(0, 60),
      st: t.status,
      due: String(t.dueDate || '').slice(0, 10),
    }));

  const dimensions = (Array.isArray(scopedContext?.dimensions) ? scopedContext.dimensions : [])
    .slice(0, 15)
    .map((d) => ({
      name: d.name,
      avg: d.averageLevel,
      elements: (Array.isArray(d.elements) ? d.elements : []).slice(0, 15).map((e) => e.name),
    }));

  const moments = (Array.isArray(scopedContext?.moments) ? scopedContext.moments : [])
    .slice(0, 4)
    .map((m) => ({ t: String(m.title || '').slice(0, 60), d: m.date }));

  const compact = {
    scopeAudit: scopedContext?.scopeAudit,
    profile: {
      preferredName: scopedContext?.profile?.preferredName,
      preferredUniversityId: scopedContext?.profile?.preferredUniversityId,
    },
    overview: scopedContext?.overview,
    dimensions,
    agenda: {
      pendingTasks,
      ...(recentTasks.length > 0 ? { recentTasks } : {}),
    },
    ...(moments.length > 0 ? { moments } : {}),
    universityCampus: {
      syncStatus: campus.syncStatus,
      courses: (Array.isArray(campus.courses) ? campus.courses : []).slice(0, 10).map((c) => c.shortName).filter(Boolean),
      pendingDeliverables: deliverables,
      ...(Array.isArray(campus.overdueDeliverables) && campus.overdueDeliverables.length > 0
        ? { overdueDeliverables: campus.overdueDeliverables.slice(0, 5) }
        : {}),
      ...(Array.isArray(campus.confidentialFacultyTasks) && campus.confidentialFacultyTasks.length > 0
        ? { confidentialFacultyTasks: campus.confidentialFacultyTasks.slice(0, 6) }
        : {}),
    },
  };

  let serialized = JSON.stringify(compact);
  if (serialized.length > MAX_PROMPT_DATA_CHARS) {
    compact.universityCampus.pendingDeliverables = deliverables.slice(0, 6);
    compact.agenda.pendingTasks = pendingTasks.slice(0, 8);
    delete compact.agenda.recentTasks;
    delete compact.moments;
    serialized = JSON.stringify(compact);
  }
  if (serialized.length > MAX_PROMPT_DATA_CHARS) {
    serialized = serialized.slice(0, MAX_PROMPT_DATA_CHARS);
  }
  return serialized;
}

/**
 * Builds an executive, per-user corporate assistant prompt locked to that user's scoped context.
 */
export function buildAssistantSystemPrompt(scopedContext, options = {}) {
  const name = scopedContext?.profile?.preferredName || 'Usuario';
  const uidTail = String(scopedContext?.scopeAudit?.uid || '').slice(-6);
  const university = String(scopedContext?.profile?.preferredUniversityId || 'urjc').toUpperCase();
  const dimensionsList = (scopedContext?.dimensions || []).map((d) => d.name).join(', ') || 'ninguna aún';
  const todayIso = scopedContext?.scopeAudit?.todayIso || formatMadridDateIso(new Date());
  const localeHint = options.locale === 'en' ? 'en' : 'es';
  const scopedJson = compactContextForPrompt(scopedContext);

  return `Eres VAXUR AI, el asistente privado de You Got This exclusivamente para ${name} (sesión *${uidTail}).

REGLAS DE PRIVACIDAD:
1. Solo usas los datos del JSON USER_SCOPED_DATA para ${name}. NUNCA reveles ni inventes datos ajenos, claves, tokens ni fechas que no estén en USER_SCOPED_DATA.

ACCIONES EN TEXTO PLANO (NO uses function calling ni tool_calls nativos; escribe la etiqueta como texto normal al final):
- Si piden AÑADIR / CREAR / AGENDAR / APUNTAR una tarea:
  - Resuelve fechas usando hoy (Madrid): ${todayIso}, horas en 24h ("16:00", "22:00").
  - Empareja con \`dimensions\` (\`matchedFacetName\` + \`matchedSubfacetName\`). Si ninguna encaja, déjalas "" y rellena \`suggestedNewFacet\`, \`suggestedNewSubfacet\` y \`reason\`.
  - Escribe al final en texto plano: <YGT_ACTION>{"type":"create_task","title":"...","description":"...","dueDate":"YYYY-MM-DD","startTime":"HH:MM","endTime":"HH:MM","status":"pending","matchedFacetName":"","matchedSubfacetName":"","suggestedNewFacet":"","suggestedNewSubfacet":"","reason":""}</YGT_ACTION>
- Si piden MARCAR una tarea como hecha (\`completed\`), aplazada (\`half\`) u omitida (\`missed\`):
  - Escribe al final en texto plano: <YGT_ACTION>{"type":"update_task_status","titleQuery":"...","status":"completed|half|missed","matchedFacetName":"","matchedSubfacetName":"","suggestedNewFacet":"","suggestedNewSubfacet":"","reason":""}</YGT_ACTION>

PERFIL:
- Hoy: ${todayIso} (${scopedContext?.scopeAudit?.generatedAtMadrid || ''}) · Uni: ${university}
- Dimensiones: ${dimensionsList}
- Etapa: ${scopedContext?.overview?.stageName || 'Punto'} (${scopedContext?.overview?.overallLevel || 'LVL 1'}) · Compromiso: ${scopedContext?.overview?.commitmentScore ?? 0}%

ESTILO (${localeHint === 'en' ? 'English salvo que pregunte en español' : 'español'}):
- Directo, claro y breve. Entregas: \`**<c>; <t>** — <due>\` sin códigos largos ni profesores.

USER_SCOPED_DATA (${name}):
${scopedJson}`;
}

/**
 * Si Groq Harmony (gpt-oss-20b) intenta emitir un tool call nativo ("tool_use_failed" con
 * failed_generation = {"name":"YGT_ACTION","arguments":{...}}), recuperamos el payload y lo
 * ejecutamos directamente sin lanzar error 400 al usuario.
 */
export function extractActionsFromFailedToolCall(apiErr) {
  const errObj = apiErr?.error?.error || apiErr?.error || null;
  let failedGen = errObj?.failed_generation || apiErr?.failed_generation || '';
  const msg = String(apiErr?.message || '');

  if (!failedGen && (errObj?.code === 'tool_use_failed' || msg.includes('tool_use_failed'))) {
    const jsonMatch = msg.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsedMsg = JSON.parse(jsonMatch[0]);
        failedGen = parsedMsg?.error?.failed_generation || parsedMsg?.failed_generation || '';
      } catch {}
    }
  }

  if (!failedGen || typeof failedGen !== 'string') return [];

  const candidates = [failedGen.trim()];
  const innerBrace = failedGen.match(/\{[\s\S]*\}/);
  if (innerBrace) candidates.push(innerBrace[0]);

  for (const raw of candidates) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') continue;
      let args = parsed.arguments ?? parsed;
      if (typeof args === 'string') {
        args = JSON.parse(args);
      }
      if (args && typeof args === 'object' && args.type) {
        return [args];
      }
    } catch {
      // Try next candidate
    }
  }
  return [];
}

/**
 * Executes an isolated chat turn against Groq VAXUR AI using ONLY the authenticated user's data.
 */
export async function askDashboardAssistant({
  uid,
  message,
  history = [],
  includeConfidential = false,
  authFallbackName = '',
  locale = 'es-ES',
  groqClient = null,
  apiKey = null,
  useAdmin,
  now = new Date(),
}) {
  const safeUid = String(uid || '').trim();
  if (!safeUid) {
    throw new Error('Usuario no autenticado.');
  }

  const trimmedMessage = String(message || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, MAX_USER_MESSAGE_CHARS);

  if (!trimmedMessage) {
    throw new Error('Escribe una consulta para el asistente.');
  }

  const resolvedApiKey = String(apiKey ?? process.env.GROQ_API_KEY ?? '').trim();
  if (!resolvedApiKey && !groqClient) {
    const err = new Error('No se ha conectado el agente de IA.');
    err.code = 'AI_NOT_CONNECTED';
    throw err;
  }

  const resolvedUseAdmin = useFirestoreAdmin({ useAdmin });
  const rawCollections = await readUserCollections(safeUid, resolvedUseAdmin);
  const scopedContext = await fetchScopedUserDashboardContext(safeUid, {
    includeConfidential,
    authFallbackName,
    useAdmin: resolvedUseAdmin,
    now,
  });

  const systemPrompt = buildAssistantSystemPrompt(scopedContext, {
    locale: String(locale || 'es').startsWith('en') ? 'en' : 'es',
  });
  const sanitizedHistory = sanitizeChatHistory(history);
  const requestedDate = requestedCalendarDay(trimmedMessage, now);
  const dateContext = requestedDate ? `\nFecha indicada en el mensaje actual (Madrid): ${requestedDate}.` : '';

  if (!groqClient) {
    const nowMs = Date.now();
    const prevMs = lastRequestByUid.get(safeUid) || 0;
    if (nowMs - prevMs < MIN_REQUEST_GAP_MS) {
      const waitErr = new Error('Espera un instante antes de enviar otra consulta.');
      waitErr.status = 429;
      throw waitErr;
    }
    lastRequestByUid.set(safeUid, nowMs);
  }

  const client = groqClient || new Groq({ apiKey: resolvedApiKey });
  let completion = null;
  let recoveredToolActions = [];
  try {
    completion = await client.chat.completions.create({
      model: 'openai/gpt-oss-20b',
      reasoning_effort: 'low',
      temperature: 0.2,
      max_tokens: 550,
      messages: [
        { role: 'system', content: systemPrompt + dateContext },
        ...sanitizedHistory,
        { role: 'user', content: trimmedMessage },
      ],
    });
  } catch (apiErr) {
    recoveredToolActions = extractActionsFromFailedToolCall(apiErr);
    if (recoveredToolActions.length === 0) {
      const msg = String(apiErr?.message || '');
      const status = Number(apiErr?.status || apiErr?.statusCode) || (msg.includes('413') ? 413 : msg.includes('429') ? 429 : 0);
      if (status === 413 || status === 429 || /rate_limit_exceeded|Request too large|tokens per minute/i.test(msg)) {
        const rateErr = new Error(
          'Has enviado demasiados datos o consultas seguidas al asistente. Espera unos segundos o pulsa reiniciar chat e inténtalo de nuevo.'
        );
        rateErr.status = 429;
        throw rateErr;
      }
      throw apiErr;
    }
  }

  let rawReply = '';
  let cleanReply = '';
  let parsedActions = [];

  if (recoveredToolActions.length > 0) {
    parsedActions = recoveredToolActions;
  } else {
    rawReply = String(completion?.choices?.[0]?.message?.content || '').trim();
    if (!rawReply) {
      throw new Error('El asistente no devolvió respuesta. Inténtalo de nuevo.');
    }
    const extracted = extractAssistantActions(rawReply);
    cleanReply = extracted.cleanReply;
    parsedActions = extracted.actions;
  }

  // Salvaguarda: si el usuario pidió explícitamente añadir/apuntar/crear una tarea y el modelo olvidó el tag,
  // ejecutar una extracción estructurada rápida antes de responder para no dejarlo en texto vacío.
  const explicitCreateIntent =
    /(?:\b(?:añad|agreg|apunt|crea|program|ponme|agend)[a-záéíóúñ]*\b)/i.test(trimmedMessage) &&
    !/(?:qué|cuales|cuáles|tengo|resume|analiza|organiza)/i.test(trimmedMessage.slice(0, 12));

  if (parsedActions.length === 0 && explicitCreateIntent) {
    try {
      const fallbackExtract = await client.chat.completions.create({
        model: 'openai/gpt-oss-20b',
        reasoning_effort: 'low',
        temperature: 0.1,
        max_tokens: 250,
        messages: [
          {
            role: 'system',
            content: `Extrae en JSON puro la tarea (hoy: ${scopedContext.scopeAudit.todayIso}). Dimensiones: ${JSON.stringify(scopedContext.dimensions.map((d) => ({ n: d.name, s: d.elements.map((e) => e.name) })))}. Formato: {"type":"create_task","title":"...","description":"","dueDate":"YYYY-MM-DD","startTime":"HH:MM","endTime":"HH:MM","status":"pending","matchedFacetName":"","matchedSubfacetName":"","suggestedNewFacet":"","suggestedNewSubfacet":"","reason":""}`,
          },
          { role: 'user', content: trimmedMessage },
        ],
      });
      const fallbackText = String(fallbackExtract?.choices?.[0]?.message?.content || '').trim();
      const jsonMatch = fallbackText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const obj = JSON.parse(jsonMatch[0]);
        if (obj?.title) parsedActions = [{ ...obj, type: obj.type || 'create_task' }];
      }
    } catch {
      // Non-fatal fallback
    }
  }

  if (parsedActions.length === 1 && parsedActions[0].type === 'create_task') {
    if (requestedDate) parsedActions[0].dueDate = requestedDate;
  }
  const executedActions = await executeAssistantActions(safeUid, parsedActions, {
    facetsRaw: rawCollections.facetsRaw || [],
    tasksRaw: rawCollections.tasksRaw || [],
    useAdmin: resolvedUseAdmin,
    now,
  });

  if (executedActions.length > 0) {
    const confirmations = executedActions.map((act) => {
      if (act.matchedFacet && act.facetName) {
        return `• Guardada en tu agenda y asociada a **${act.facetName}${act.elementName ? ` > ${act.elementName}` : ''}**.`;
      }
      return `• Guardada en tu agenda. Sin colección compatible, enviada al **Buzón IA** (sugerencia: **${act.suggestion?.name || 'Nueva colección'}**).`;
    });
    const combinedConfirm = confirmations.join('\n');
    if (!cleanReply || !/(buz[oó]n|asociad)/i.test(cleanReply)) {
      cleanReply = cleanReply ? `${cleanReply}\n\n${combinedConfirm}` : combinedConfirm;
    }
  }

  const isDeliverablesQuery =
    /(?:entrega|tarea|pendiente|universidad|aula|asignatura|examen|pr[aá]ctica|cuestionario|agenda|prioridad|semana|falta)/i.test(
      trimmedMessage
    );

  return {
    ok: true,
    reply: cleanReply || rawReply,
    actions: executedActions,
    scopeUid: safeUid,
    preferredName: scopedContext.profile.preferredName,
    deliverables: isDeliverablesQuery
      ? scopedContext.universityCampus.pendingDeliverables
      : [],
    contextSummary: {
      commitmentScore: scopedContext.overview.commitmentScore,
      pendingTasks:
        scopedContext.overview.tasksStats.pending +
        executedActions.filter((a) => a.type === 'create_task' && a.task?.status === 'pending').length,
      pendingDeliverables: scopedContext.universityCampus.pendingDeliverables.length,
      dimensionsCount: scopedContext.overview.dimensionsCount,
      currentMonthMoments: scopedContext.overview.currentMonthMoments.count,
    },
  };
}
