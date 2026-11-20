import Groq from 'groq-sdk';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { getMonthKey, MAX_MOMENTS_PER_MONTH } from '@/services/moments';
import { computeLiveStaleness, hydrateLiveTaskFlags } from '@/lib/campus/storage';
import { getTaskCompactPresentation } from '@/lib/campus/taskPresentation';
import {
  getUserCacheManifest,
  syncUserCollectionDelta,
  syncUserSingleDocCached,
} from '@/lib/cache/userDeltaCache';

const MADRID_TZ = 'Europe/Madrid';
const MAX_HISTORY_MESSAGES = 8;
const MAX_USER_MESSAGE_CHARS = 1500;
const MAX_HISTORY_ITEM_CHARS = 1200;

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
  let completed = 0;
  let half = 0;
  let missed = 0;
  let pending = 0;
  let evaluatedCount = 0;
  let totalScoreSum = 0;

  for (const t of scopedTasks) {
    if (t.status === 'completed') {
      completed++;
      evaluatedCount++;
      totalScoreSum += 100;
    } else if (t.status === 'half') {
      half++;
      evaluatedCount++;
      totalScoreSum += 50;
    } else if (t.status === 'missed') {
      missed++;
      evaluatedCount++;
    } else {
      pending++;
    }
  }

  const overallCommitmentScore = evaluatedCount > 0 ? Math.round(totalScoreSum / evaluatedCount) : 0;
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
 * Builds an executive, per-user corporate assistant prompt locked to that user's scoped context.
 */
export function buildAssistantSystemPrompt(scopedContext, options = {}) {
  const name = scopedContext?.profile?.preferredName || 'Usuario';
  const uidTail = String(scopedContext?.scopeAudit?.uid || '').slice(-6);
  const university = String(scopedContext?.profile?.preferredUniversityId || 'urjc').toUpperCase();
  const dimensionsList = (scopedContext?.dimensions || []).map((d) => d.name).join(', ') || 'ninguna aún';
  const localeHint = options.locale === 'en' ? 'en' : 'es';

  return `Eres VAXUR AI, el asistente corporativo privado integrado en el panel principal de You Got This exclusivamente para ${name} (sesión aislada *${uidTail}).

REGLAS INQUEBRANTABLES DE PRIVACIDAD Y AISLAMIENTO:
1. Solo procesas información del usuario autenticado actualmente en esta sesión (${name}). Los únicos datos existentes para ti están dentro del bloque JSON "USER_SCOPED_DATA" inferior.
2. NUNCA reveles, busques, deduzcas ni menciones datos de otros usuarios, cuentas ajenas, claves privadas, tokens de sincronización ni colecciones globales de la plataforma. Si el usuario pide ver información de otra persona o cuenta, responde con claridad que esta instancia solo opera sobre su propia sesión privada por aislamiento criptográfico.
3. No inventes fechas, tareas, asignaturas, calificaciones ni porcentajes que no figuren explícitamente en USER_SCOPED_DATA. Si algún bloque está vacío (por ejemplo sin entregas universitarias sincronizadas o sin tareas pendientes), dilo con precisión.

PERFIL DE ASISTENCIA CORPORATIVA INTRÍNSECA A ${name.toUpperCase()}:
- Fecha y hora actual en Madrid: ${scopedContext?.scopeAudit?.generatedAtMadrid || ''}
- Universidad de referencia: ${university}
- Dimensiones activas del usuario: ${dimensionsList}
- Etapa geométrica actual: ${scopedContext?.overview?.stageName || 'Punto'} (${scopedContext?.overview?.overallLevel || 'LVL 1'}) · Compromiso Real: ${scopedContext?.overview?.commitmentScore ?? 0}%

ESTILO DE RESPUESTA:
- Minimalista, ejecutivo, directo y sereno (idioma principal: ${localeHint === 'en' ? 'English salvo que pregunte en español' : 'español, salvo que escriba en otro idioma'}).
- FORMATO OBLIGATORIO DE TAREAS Y ENTREGAS UNIVERSITARIAS: Cuando menciones tareas o entregas, escribe ÚNICAMENTE el formato compacto: \`**<courseAbbr>; <generalConcept>** — <dueFormatted>\` (por ejemplo: \`**Sist. Propulsión; Entrega Parcial · Trabajo en Equipo** — 01/12, 23:00\`). NUNCA escribas el nombre completo con código de la asignatura ni el nombre de los profesores en el cuerpo principal de tu respuesta (esos detalles del aula, profesorado y botón "Ir a la tarea" ya se muestran en la opción desplegable "Más info" debajo de tu respuesta).
- Usa viñetas breves o pasos accionables cuando ayude a organizar entregas, agenda o prioridades. Evita rodeos, frases vacías o halagos artificiales.
- Cierra solo cuando aporte valor con 1 siguiente paso concreto accionable dentro del dashboard.

USER_SCOPED_DATA (ÚNICA FUENTE DE VERDAD PARA ${name}):
${JSON.stringify(scopedContext)}`;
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

  const scopedContext = await fetchScopedUserDashboardContext(safeUid, {
    includeConfidential,
    authFallbackName,
    useAdmin,
  });

  const systemPrompt = buildAssistantSystemPrompt(scopedContext, {
    locale: String(locale || 'es').startsWith('en') ? 'en' : 'es',
  });
  const sanitizedHistory = sanitizeChatHistory(history);

  const client = groqClient || new Groq({ apiKey: resolvedApiKey });
  const completion = await client.chat.completions.create({
    model: 'openai/gpt-oss-20b',
    reasoning_effort: 'low',
    temperature: 0.25,
    max_tokens: 800,
    messages: [
      { role: 'system', content: systemPrompt },
      ...sanitizedHistory,
      { role: 'user', content: trimmedMessage },
    ],
  });

  const reply = String(completion?.choices?.[0]?.message?.content || '').trim();
  if (!reply) {
    throw new Error('El asistente no devolvió respuesta. Inténtalo de nuevo.');
  }

  const isDeliverablesQuery =
    /(?:entrega|tarea|pendiente|universidad|aula|asignatura|examen|pr[aá]ctica|cuestionario|agenda|prioridad|semana|falta)/i.test(
      trimmedMessage
    );

  return {
    ok: true,
    reply,
    scopeUid: safeUid,
    preferredName: scopedContext.profile.preferredName,
    deliverables: isDeliverablesQuery
      ? scopedContext.universityCampus.pendingDeliverables
      : [],
    contextSummary: {
      commitmentScore: scopedContext.overview.commitmentScore,
      pendingTasks: scopedContext.overview.tasksStats.pending,
      pendingDeliverables: scopedContext.universityCampus.pendingDeliverables.length,
      dimensionsCount: scopedContext.overview.dimensionsCount,
      currentMonthMoments: scopedContext.overview.currentMonthMoments.count,
    },
  };
}
