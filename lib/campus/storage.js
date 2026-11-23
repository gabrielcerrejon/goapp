import crypto from 'node:crypto';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { encryptField, decryptField } from '@/lib/security/crypto';
import {
  computeDeterministicDeliverableScore,
  detectFacultyInternalTask,
  formatCourseAbbreviation,
  formatTaskGeneralConcept,
  isNegativeSubmissionStatus,
} from '@/lib/groq/campusSynthesizer';
import {
  getUserCacheManifest,
  invalidateCachedSyncToken,
  recordUserDomainMutation,
  resolveCachedSyncTokenUid,
  syncUserCollectionDelta,
  syncUserSingleDocCached,
} from '@/lib/cache/userDeltaCache';

const MAX_EVALUATED_READ = 100;

function useFirestoreAdmin() {
  return !isDevMode() && isFirebaseAdminConfigured();
}

function hashSyncToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function mapCampusStatusToTaskStatus(campusStatus) {
  if (campusStatus === 'entregada') return 'completed';
  if (campusStatus === 'vencida') return 'missed';
  return 'pending';
}

export const DEFAULT_CAMPUS_STALE_MINUTES = 72 * 60;

function formatStaleAgeLabel(ageMin) {
  if (ageMin >= 120) {
    const hours = Math.round(ageMin / 60);
    return `${hours} h`;
  }
  return `${Math.max(1, Math.round(ageMin))} min`;
}

export function computeLiveStaleness(
  syncStatus = {},
  maxAgeMinutes = DEFAULT_CAMPUS_STALE_MINUTES
) {
  const status = syncStatus?.status || 'NEVER_SYNCED';
  const lastSuccessAt = syncStatus?.lastSuccessAt || null;
  const lastSuccessMs = lastSuccessAt ? new Date(lastSuccessAt).getTime() : NaN;
  const hasValidSuccess = Number.isFinite(lastSuccessMs);
  const ageMin = hasValidSuccess ? (Date.now() - lastSuccessMs) / 60000 : Infinity;

  if (status === 'OK') {
    if (hasValidSuccess && ageMin > maxAgeMinutes) {
      return {
        ...syncStatus,
        status: 'STALE_TIMEOUT',
        isStale: true,
        lastSuccessAt,
        reason: `Resultados desactualizados: sin sincronizar desde hace ${formatStaleAgeLabel(ageMin)}.`,
      };
    }
    return {
      ...syncStatus,
      status: 'OK',
      isStale: false,
      lastSuccessAt,
      reason: null,
    };
  }

  // Passive Moodle session timeout or older stale flag: if we already have a fresh sync within maxAgeMinutes,
  // keep the panel synchronized instead of flashing false "desactualizado" warnings.
  if (
    (status === 'AUTH_REQUIRED' || status === 'STALE_TIMEOUT') &&
    hasValidSuccess &&
    ageMin <= maxAgeMinutes
  ) {
    return {
      ...syncStatus,
      status: 'OK',
      isStale: false,
      lastSuccessAt,
      reason: null,
      backgroundAuthExpired: status === 'AUTH_REQUIRED',
    };
  }

  // If a real error was already followed by a newer successful sync, treat as OK.
  if (status === 'ERROR' && hasValidSuccess && syncStatus?.lastAttemptAt) {
    const attemptMs = new Date(syncStatus.lastAttemptAt).getTime();
    if (Number.isFinite(attemptMs) && lastSuccessMs >= attemptMs && ageMin <= maxAgeMinutes) {
      return {
        ...syncStatus,
        status: 'OK',
        isStale: false,
        lastSuccessAt,
        reason: null,
      };
    }
  }

  return {
    ...syncStatus,
    status,
    isStale: true,
    lastSuccessAt,
    reason:
      syncStatus?.reason ||
      (status === 'NEVER_SYNCED'
        ? 'Todavía no se ha sincronizado el Aula Virtual.'
        : 'La última actualización falló: los resultados están desactualizados.'),
  };
}

function safeEncryptSyncToken(rawToken) {
  try {
    return encryptField(String(rawToken || ''));
  } catch {
    return '';
  }
}

function safeDecryptSyncToken(encValue) {
  const s = String(encValue || '').trim();
  if (!s) return '';
  try {
    return decryptField(s);
  } catch {
    return '';
  }
}

/**
 * Generate or rotate a per-user sync token for the browser extension.
 */
export async function generateAndStoreSyncToken(uid) {
  if (!uid) throw new Error('UID requerido');

  const rawToken = `ygt_cs_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashSyncToken(rawToken);
  const tokenPrefix = `${rawToken.slice(0, 12)}...`;
  const tokenEncrypted = safeEncryptSyncToken(rawToken);
  const now = new Date().toISOString();

  if (!useFirestoreAdmin()) {
    const prevCfg = devAdapter.getDoc(`campusSync_${uid}`, 'config');
    if (prevCfg?.tokenHash) {
      devAdapter.deleteDoc('campusSyncTokens', prevCfg.tokenHash);
      invalidateCachedSyncToken(prevCfg.tokenHash);
    }
    devAdapter.setDoc(`campusSync_${uid}`, 'config', {
      tokenHash,
      tokenPrefix,
      tokenEncrypted,
      createdAt: prevCfg?.createdAt || now,
      updatedAt: now,
    });
    devAdapter.setDoc('campusSyncTokens', tokenHash, { uid, createdAt: now });
    return { token: rawToken, tokenPrefix, canReveal: Boolean(tokenEncrypted), updatedAt: now };
  }

  const configRef = adminDB.collection('users').doc(uid).collection('campusSync').doc('config');
  const prevSnap = await configRef.get();
  const prevHash = prevSnap.exists ? prevSnap.data()?.tokenHash : null;

  const batch = adminDB.batch();
  if (prevHash && prevHash !== tokenHash) {
    batch.delete(adminDB.collection('campusSyncTokens').doc(prevHash));
    invalidateCachedSyncToken(prevHash);
  }
  batch.set(configRef, {
    tokenHash,
    tokenPrefix,
    tokenEncrypted,
    createdAt: prevSnap.exists ? prevSnap.data()?.createdAt || now : now,
    updatedAt: now,
  });
  batch.set(adminDB.collection('campusSyncTokens').doc(tokenHash), {
    uid,
    createdAt: now,
  });
  await batch.commit();

  await recordUserDomainMutation(uid, 'campus', {
    docPatches: {
      campusTokenMeta: {
        hasToken: true,
        canReveal: Boolean(tokenEncrypted),
        tokenPrefix,
        updatedAt: now,
      },
    },
  });

  return { token: rawToken, tokenPrefix, canReveal: Boolean(tokenEncrypted), updatedAt: now };
}

export async function getSyncTokenMeta(uid, manifest = null) {
  if (!uid) return { hasToken: false, canReveal: false };

  if (!useFirestoreAdmin()) {
    const cfg = devAdapter.getDoc(`campusSync_${uid}`, 'config');
    return cfg?.tokenHash
      ? {
          hasToken: true,
          canReveal: Boolean(cfg.tokenEncrypted),
          tokenPrefix: cfg.tokenPrefix,
          updatedAt: cfg.updatedAt,
        }
      : { hasToken: false, canReveal: false };
  }

  return syncUserSingleDocCached(
    uid,
    'campusTokenMeta',
    'campus',
    async () => {
      const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('config').get();
      if (!snap.exists || !snap.data()?.tokenHash) return { hasToken: false, canReveal: false };
      const data = snap.data();
      return {
        hasToken: true,
        canReveal: Boolean(data.tokenEncrypted),
        tokenPrefix: data.tokenPrefix || '',
        updatedAt: data.updatedAt || null,
      };
    },
    { manifest }
  );
}

/**
 * Reveal the active Campus Sync token for this UID WITHOUT rotating or invalidating it.
 */
export async function revealExistingSyncToken(uid) {
  if (!uid) return { hasToken: false, canReveal: false, token: null };

  if (!useFirestoreAdmin()) {
    const cfg = devAdapter.getDoc(`campusSync_${uid}`, 'config');
    if (!cfg?.tokenHash) return { hasToken: false, canReveal: false, token: null };
    const token = safeDecryptSyncToken(cfg.tokenEncrypted);
    return {
      hasToken: true,
      canReveal: Boolean(token),
      token: token || null,
      tokenPrefix: cfg.tokenPrefix || '',
      updatedAt: cfg.updatedAt || null,
    };
  }

  const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('config').get();
  if (!snap.exists || !snap.data()?.tokenHash) {
    return { hasToken: false, canReveal: false, token: null };
  }
  const data = snap.data() || {};
  const token = safeDecryptSyncToken(data.tokenEncrypted);
  return {
    hasToken: true,
    canReveal: Boolean(token),
    token: token || null,
    tokenPrefix: data.tokenPrefix || '',
    updatedAt: data.updatedAt || null,
  };
}

/**
 * Resolve UID from X-Campus-Sync-Token via O(1) cached lookup (15 min TTL, 0 repeated Firestore reads).
 */
export async function resolveUidFromSyncToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSyncToken(rawToken.trim());

  if (!useFirestoreAdmin()) {
    const docData = devAdapter.getDoc('campusSyncTokens', tokenHash);
    return docData?.uid || null;
  }

  return resolveCachedSyncTokenUid(tokenHash, async () => {
    const snap = await adminDB.collection('campusSyncTokens').doc(tokenHash).get();
    return snap.exists ? snap.data()?.uid || null : null;
  });
}

const DEFAULT_CAMPUS_SETTINGS = {
  autoAddToGoogleCalendar: true,
  preferredUniversityId: 'urjc',
  deliverableThreshold: 50,
  updatedAt: null,
};

export async function getCampusSyncSettings(uid, manifest = null) {
  if (!uid) return { ...DEFAULT_CAMPUS_SETTINGS };

  if (!useFirestoreAdmin()) {
    const docData = devAdapter.getDoc(`campusSync_${uid}`, 'settings');
    return { ...DEFAULT_CAMPUS_SETTINGS, ...(docData || {}) };
  }

  const cached = await syncUserSingleDocCached(
    uid,
    'campusSettings',
    'campus',
    async () => {
      const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('settings').get();
      return snap.exists ? { ...DEFAULT_CAMPUS_SETTINGS, ...snap.data() } : { ...DEFAULT_CAMPUS_SETTINGS };
    },
    { manifest }
  );
  return cached || { ...DEFAULT_CAMPUS_SETTINGS };
}

export async function saveCampusSyncSettings(uid, partialSettings = {}) {
  if (!uid) throw new Error('UID requerido');
  const current = await getCampusSyncSettings(uid);
  const next = {
    autoAddToGoogleCalendar:
      typeof partialSettings.autoAddToGoogleCalendar === 'boolean'
        ? partialSettings.autoAddToGoogleCalendar
        : current.autoAddToGoogleCalendar,
    preferredUniversityId:
      typeof partialSettings.preferredUniversityId === 'string' && partialSettings.preferredUniversityId.trim()
        ? partialSettings.preferredUniversityId.trim().slice(0, 40)
        : current.preferredUniversityId,
    deliverableThreshold: 50,
    updatedAt: new Date().toISOString(),
  };

  if (!useFirestoreAdmin()) {
    devAdapter.setDoc(`campusSync_${uid}`, 'settings', next);
    return next;
  }

  await adminDB
    .collection('users')
    .doc(uid)
    .collection('campusSync')
    .doc('settings')
    .set(next, { merge: true });

  await recordUserDomainMutation(uid, 'campus', {
    docPatches: { campusSettings: next },
  });
  return next;
}

export async function getRawCampusSnapshot(uid, manifest = null) {
  if (!uid) return null;
  if (!useFirestoreAdmin()) {
    return devAdapter.getDoc(`campusSync_${uid}`, 'snapshot') || null;
  }
  return syncUserSingleDocCached(
    uid,
    'campusSnapshot',
    'campus',
    async () => {
      const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('snapshot').get();
      return snap.exists ? snap.data() : null;
    },
    { manifest }
  );
}

/**
 * Overwrite the user's live Campus Sync snapshot and reset syncStatus to OK.
 */
export async function saveCampusSnapshot(uid, normalized, rawMeta = {}) {
  const now = new Date().toISOString();
  const snapshotDoc = {
    university: normalized.university,
    student: normalized.student,
    courses: normalized.courses,
    notifications: normalized.notifications.slice(0, 80),
    tasksCount: normalized.tasks.length,
    syncedAt: rawMeta.syncedAt || now,
    updatedAt: now,
  };
  const statusDoc = {
    status: 'OK',
    isStale: false,
    reason: null,
    lastSuccessAt: now,
    lastAttemptAt: now,
    universityId: normalized.university?.id || 'urjc',
    ...(rawMeta.lastDiff ? { lastDiff: rawMeta.lastDiff } : {}),
    ...(rawMeta.summary ? { cachedSummary: rawMeta.summary } : {}),
  };

  if (!useFirestoreAdmin()) {
    devAdapter.setDoc(`campusSync_${uid}`, 'snapshot', snapshotDoc);
    devAdapter.setDoc(`campusSync_${uid}`, 'syncStatus', statusDoc);
    return statusDoc;
  }

  const colRef = adminDB.collection('users').doc(uid).collection('campusSync');
  const batch = adminDB.batch();
  batch.set(colRef.doc('snapshot'), snapshotDoc); // Authoritative overwrite across devices
  batch.set(colRef.doc('syncStatus'), statusDoc);
  await batch.commit();

  await recordUserDomainMutation(uid, 'campus', {
    docPatches: {
      campusSnapshot: snapshotDoc,
      campusSyncStatus: statusDoc,
    },
    ...(rawMeta.summary ? { campusSummary: rawMeta.summary } : {}),
  });
  return statusDoc;
}

/**
 * Lightweight heartbeat when extension local delta subtraction detects 0 changes,
 * keeping syncStatus alive with zero Groq AI calls, zero full-snapshot writes, and zero collection scans.
 */
export async function saveCampusDeltaHeartbeat(uid, meta = {}) {
  if (!uid) throw new Error('UID requerido');
  const now = new Date().toISOString();
  const syncedAt = now;
  const lastDiff = meta.lastDiff || {
    added: 0,
    updatedSemantic: 0,
    updatedStateOnly: 0,
    unchanged: Number(meta.unchangedCount || 0),
    removed: 0,
    aiCallsMade: 0,
    aiCallsSaved: Number(meta.unchangedCount || 0),
    syncedAt,
  };

  if (!useFirestoreAdmin()) {
    const existingSnap = devAdapter.getDoc(`campusSync_${uid}`, 'snapshot');
    if (!existingSnap) return null;
    const prevStatus = devAdapter.getDoc(`campusSync_${uid}`, 'syncStatus') || {};
    const statusDoc = {
      ...prevStatus,
      status: 'OK',
      isStale: false,
      reason: null,
      lastSuccessAt: syncedAt,
      lastAttemptAt: now,
      universityId: meta.universityId || existingSnap.university?.id || 'urjc',
      lastDiff,
    };
    devAdapter.setDoc(`campusSync_${uid}`, 'syncStatus', statusDoc);
    return statusDoc;
  }

  const manifest = await getUserCacheManifest(uid);
  const existingSnap = await getRawCampusSnapshot(uid, manifest);
  if (!existingSnap) return null;

  const syncCol = adminDB.collection('users').doc(uid).collection('campusSync');
  const prevStatus =
    (await syncUserSingleDocCached(
      uid,
      'campusSyncStatus',
      'campus',
      async () => {
        const s = await syncCol.doc('syncStatus').get();
        return s.exists ? s.data() : {};
      },
      { manifest }
    )) || {};

  const statusDoc = {
    ...prevStatus,
    status: 'OK',
    isStale: false,
    reason: null,
    lastSuccessAt: syncedAt,
    lastAttemptAt: now,
    universityId: meta.universityId || existingSnap.university?.id || 'urjc',
    lastDiff,
  };
  await syncCol.doc('syncStatus').set(statusDoc, { merge: true });

  // Actualizar solo el slot de syncStatus en L1 sin forzar relectura de `campusEvaluatedTasks`
  await recordUserDomainMutation(uid, 'campus', {
    docPatches: { campusSyncStatus: statusDoc },
    persistManifest: true,
  });
  return statusDoc;
}

export async function saveCampusDiffStats(uid, lastDiff = {}, summary = null) {
  if (!uid) return;
  const patch = { lastDiff, ...(summary ? { cachedSummary: summary } : {}) };
  if (!useFirestoreAdmin()) {
    const prev = devAdapter.getDoc(`campusSync_${uid}`, 'syncStatus') || {};
    devAdapter.setDoc(`campusSync_${uid}`, 'syncStatus', { ...prev, ...patch });
    return;
  }
  await adminDB
    .collection('users')
    .doc(uid)
    .collection('campusSync')
    .doc('syncStatus')
    .set(patch, { merge: true });
}

/**
 * Record failed or stale sync attempt WITHOUT erasing snapshot or evaluatedTasks.
 */
export async function saveCampusSyncFailure(uid, failure = {}) {
  const now = new Date().toISOString();

  if (!useFirestoreAdmin()) {
    const prev = devAdapter.getDoc(`campusSync_${uid}`, 'syncStatus') || {};
    const statusDoc = {
      status: failure.status || 'AUTH_REQUIRED',
      isStale: true,
      reason: failure.reason || 'Sesión cerrada en el Aula Virtual: resultados desactualizados.',
      lastAttemptAt: failure.attempted_at || now,
      lastSuccessAt: prev.lastSuccessAt || null,
      universityId: failure.universityId || prev.universityId || 'urjc',
    };
    devAdapter.setDoc(`campusSync_${uid}`, 'syncStatus', statusDoc);
    return statusDoc;
  }

  const statusRef = adminDB.collection('users').doc(uid).collection('campusSync').doc('syncStatus');
  const prevSnap = await statusRef.get();
  const prev = prevSnap.exists ? prevSnap.data() : {};

  const statusDoc = {
    ...prev,
    status: failure.status || 'AUTH_REQUIRED',
    isStale: true,
    reason: failure.reason || 'Sesión cerrada en el Aula Virtual: resultados desactualizados.',
    lastAttemptAt: failure.attempted_at || now,
    lastSuccessAt: prev.lastSuccessAt || null,
    universityId: failure.universityId || prev.universityId || 'urjc',
  };
  await statusRef.set(statusDoc);
  await recordUserDomainMutation(uid, 'campus', {
    docPatches: { campusSyncStatus: statusDoc },
  });
  return statusDoc;
}

/**
 * Incremental delta-cached read (limit 100) of persistent evaluated tasks map.
 */
export async function getEvaluatedTasksMap(uid, manifest = null) {
  if (!uid) return {};

  if (!useFirestoreAdmin()) {
    const arr = devAdapter.getCollectionArray(`campusEvaluatedTasks_${uid}`);
    const map = {};
    for (const item of arr) {
      const k = item.taskKey || item.id;
      if (k) map[k] = item;
    }
    return map;
  }

  const items = await syncUserCollectionDelta(uid, 'campus', {
    collectionName: 'campusEvaluatedTasks',
    idKey: 'taskKey',
    limitCount: MAX_EVALUATED_READ,
    deltaField: 'updatedAtMs',
    manifest,
  });

  const map = {};
  for (const item of items) {
    const k = item.taskKey || item.id;
    if (k) map[k] = item;
  }
  return map;
}

/**
 * Incremental delta-cached read (limit 50) of user's facetas for Groq synthesis matching.
 */
export async function getUserFacetsForCampus(uid, manifest = null) {
  if (!uid) return [];

  if (!useFirestoreAdmin()) {
    return devAdapter
      .getCollectionArray(`facetas_${uid}`)
      .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments')
      .slice(0, 50);
  }

  const items = await syncUserCollectionDelta(uid, 'facets', {
    collectionName: 'facetas',
    idKey: 'id',
    limitCount: 50,
    deltaField: 'updatedAtMs',
    manifest,
  });
  return items.filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments');
}

/**
 * Upsert newly evaluated or updated tasks into campusEvaluatedTasks and mirror into users/{uid}/tasks.
 */
function courseLabelKey(name) {
  return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function associateCampusCourses(uid, entries, facets) {
  const university = facets.find(f => courseLabelKey(f.name) === 'universidad')
    || facets.find(f => /universidad|facultad|estudios|campus/.test(courseLabelKey(f.name)));
  const facetId = university?.id || 'campus_universidad';
  const requests = entries.filter(t => !t.isFacultyInternal && t.audience !== 'faculty_internal' && t.isDeliverable);
  if (!requests.length) return entries;
  const assign = current => {
    const now = new Date().toISOString();
    const facet = current || { id: facetId, userId: uid, name: 'Universidad', description: '', order: 0, createdAt: now };
    const elements = [...(facet.elements || [])];
    let changed = false;
    const associations = new Map();
    for (const task of requests) {
      const name = String(task.courseShort || task.courseName || 'Actividades generales').slice(0, 150);
      const key = courseLabelKey(task.courseName || name);
      const id = 'campus_' + crypto.createHash('sha256').update(JSON.stringify([task.universityId, task.courseId || key])).digest('hex').slice(0, 20);
      let element = elements.find(e => e.id === id) || elements.find(e => {
        const label = courseLabelKey(e.name);
        return label && (label === courseLabelKey(name) || label === key ||
          (label.length > 4 && (' ' + key + ' ').includes(' ' + label + ' ')));
      });
      if (!element) {
        element = { id, name, level: 1, notes: '', photo: '', characteristics: {}, createdAt: now, updatedAt: now };
        elements.push(element);
        changed = true;
      }
      associations.set(task.taskKey, { facetId, facetName: facet.name, elementId: element.id, elementName: element.name });
    }
    return { associations, changed, facet: { ...facet, elements, updatedAt: now, updatedAtMs: Date.now() } };
  };
  let result = assign(university);
  if (result.changed && useFirestoreAdmin()) {
    const ref = adminDB.collection('users').doc(uid).collection('facetas').doc(facetId);
    result = await adminDB.runTransaction(async transaction => {
      const snapshot = await transaction.get(ref);
      const next = assign(snapshot.exists ? snapshot.data() : null);
      if (next.changed) transaction.set(ref, next.facet, { merge: true });
      return next;
    });
    if (result.changed) await recordUserDomainMutation(uid, 'facets', { upsertedDocs: [result.facet] });
  } else if (result.changed) {
    devAdapter.setDoc('facetas_' + uid, facetId, result.facet);
  }
  return entries.map(task => result.associations.has(task.taskKey)
    ? { ...task, courseMappingVersion: 1, facetAssociation: result.associations.get(task.taskKey) } : task);
}

export async function upsertEvaluatedTasks(uid, synthesizedEntries = [], existingMap = {}, userFacets = null) {
  if (!uid || synthesizedEntries.length === 0) return [];
  synthesizedEntries = await associateCampusCourses(uid, synthesizedEntries, userFacets || await getUserFacetsForCampus(uid));
  const now = new Date().toISOString();
  const nowMs = Date.now();
  const saved = [];

  if (!useFirestoreAdmin()) {
    for (const entry of synthesizedEntries) {
      const prev = existingMap[entry.taskKey] || {};
      const record = hydrateLiveTaskFlags(
        {
          ...entry,
          firstEvaluatedAt: prev.firstEvaluatedAt || now,
          lastEvaluatedAt: now,
          calendarEventId: prev.calendarEventId || null,
          calendarHtmlLink: prev.calendarHtmlLink || null,
          calendarSyncedHash: prev.calendarSyncedHash || null,
          calendarSyncedAt: prev.calendarSyncedAt || null,
        },
        nowMs
      );
      devAdapter.setDoc(`campusEvaluatedTasks_${uid}`, entry.taskKey, record);

      const taskDocId = `campus_${entry.taskKey}`.slice(0, 120);
      const shouldMirrorToTasks = Boolean(
        !record.isFacultyInternal &&
          record.isDeliverable
      );

      if (shouldMirrorToTasks) {
        const existingTask = devAdapter.getDoc(`tasks_${uid}`, taskDocId);
        const profStr = (record.teachers || []).map((t) => t.name).filter(Boolean).slice(0, 3).join(', ');
        const compactLabel = `${record.courseAbbr}; ${record.generalConcept}`.slice(0, 200);
        const hasSubfacet = Boolean(record.facetAssociation?.elementId);
        const suggestedSubfacet = String(record.courseName || record.courseAbbr || '').slice(0, 120);
        devAdapter.setDoc(`tasks_${uid}`, taskDocId, {
          id: taskDocId,
          userId: uid,
          title: compactLabel,
          courseAbbr: record.courseAbbr,
          generalConcept: record.generalConcept,
          courseName: record.courseName || record.courseShort || 'Universidad',
          originalTitle: record.originalTitle || record.title || '',
          submissionStatus: record.submissionStatus || '',
          dueText: record.dueText || '',
          rawDescription: (record.description || '').slice(0, 1500),
          description: (record.calendarEvent?.description || record.description || '').slice(0, 2000),
          status: mapCampusStatusToTaskStatus(record.status),
          date: record.calendarEvent?.endIso || '',
          dueDate: String(record.calendarEvent?.endIso || '').slice(0, 10),
          facetId: hasSubfacet ? String(record.facetAssociation.facetId || '').slice(0, 100) : '',
          facetName: hasSubfacet ? String(record.facetAssociation.facetName || '').slice(0, 150) : '',
          elementId: hasSubfacet ? String(record.facetAssociation.elementId || '').slice(0, 100) : '',
          elementName: hasSubfacet ? String(record.facetAssociation.elementName || '').slice(0, 150) : '',
          needsFacetInbox: !hasSubfacet,
          readState: hasSubfacet ? 'leido' : 'por_leer',
          facetSuggestion: hasSubfacet
            ? null
            : {
                name: 'Universidad',
                subfacetName: suggestedSubfacet || compactLabel,
                reason: `La subfaceta "${suggestedSubfacet || compactLabel}" aún no existe.`,
              },
          source: 'calendar',
          campusTaskKey: record.taskKey,
          colorId: record.calendarEvent?.colorId || null,
          professor: profStr,
          moodleUrl: record.url || '',
          calendarEventId: record.calendarEventId || null,
          deliverableProbability: record.deliverableProbability ?? null,
          itemKind: record.itemKind || 'deliverable',
          audience: record.audience || 'student',
          isFacultyInternal: false,
          classificationReason: record.classificationReason || '',
          isPastDue: Boolean(record.isPastDue),
          isSubmitted: record.isSubmitted,
          groqStatus: record.aiSynthesized ? 'analyzed' : 'pending',
          groqMessage: record.summaryNote || '',
          createdAt: existingTask?.createdAt || now,
          updatedAt: now,
        });
      } else if (devAdapter.getDoc(`tasks_${uid}`, taskDocId)) {
        devAdapter.deleteDoc(`tasks_${uid}`, taskDocId);
      }
      saved.push(record);
    }
    return saved;
  }

  const evalCol = adminDB.collection('users').doc(uid).collection('campusEvaluatedTasks');
  const tasksCol = adminDB.collection('users').doc(uid).collection('tasks');

  // Batch writes (max 450 operations per batch)
  let batch = adminDB.batch();
  let opCount = 0;
  const mirroredTaskUpserts = [];
  const mirroredTaskDeletes = [];

  const commitIfNeeded = async () => {
    if (opCount >= 400) {
      await batch.commit();
      batch = adminDB.batch();
      opCount = 0;
    }
  };

  for (const entry of synthesizedEntries) {
    const prev = existingMap[entry.taskKey] || {};
    const record = hydrateLiveTaskFlags(
      {
        ...entry,
        firstEvaluatedAt: prev.firstEvaluatedAt || now,
        lastEvaluatedAt: now,
        updatedAtMs: nowMs,
        calendarEventId: prev.calendarEventId || null,
        calendarHtmlLink: prev.calendarHtmlLink || null,
        calendarSyncedHash: prev.calendarSyncedHash || null,
        calendarSyncedAt: prev.calendarSyncedAt || null,
      },
      nowMs
    );
    batch.set(evalCol.doc(entry.taskKey), record, { merge: true });
    opCount++;

    const taskDocId = `campus_${entry.taskKey}`.slice(0, 120);
    const shouldMirrorToTasks = Boolean(
      !record.isFacultyInternal &&
        record.isDeliverable
    );

    if (shouldMirrorToTasks) {
      const profStr = (record.teachers || []).map((t) => t.name).filter(Boolean).slice(0, 3).join(', ');
      const compactLabel = `${record.courseAbbr}; ${record.generalConcept}`.slice(0, 200);
      const hasSubfacet = Boolean(record.facetAssociation?.elementId);
      const suggestedSubfacet = String(record.courseName || record.courseAbbr || '').slice(0, 120);
      const taskMirrorDoc = {
        id: taskDocId,
        userId: uid,
        title: compactLabel,
        courseAbbr: String(record.courseAbbr || '').slice(0, 60),
        generalConcept: String(record.generalConcept || '').slice(0, 120),
        courseName: String(record.courseName || record.courseShort || 'Universidad').slice(0, 200),
        originalTitle: String(record.originalTitle || record.title || '').slice(0, 220),
        submissionStatus: String(record.submissionStatus || '').slice(0, 160),
        dueText: String(record.dueText || '').slice(0, 120),
        rawDescription: String(record.description || '').slice(0, 1500),
        description: (record.calendarEvent?.description || record.description || '').slice(0, 2000),
        status: mapCampusStatusToTaskStatus(record.status),
        date: record.calendarEvent?.endIso || '',
        dueDate: String(record.calendarEvent?.endIso || '').slice(0, 10),
        facetId: hasSubfacet ? String(record.facetAssociation.facetId || '').slice(0, 100) : '',
        facetName: hasSubfacet ? String(record.facetAssociation.facetName || '').slice(0, 150) : '',
        elementId: hasSubfacet ? String(record.facetAssociation.elementId || '').slice(0, 100) : '',
        elementName: hasSubfacet ? String(record.facetAssociation.elementName || '').slice(0, 150) : '',
        needsFacetInbox: !hasSubfacet,
        readState: hasSubfacet ? 'leido' : 'por_leer',
        facetSuggestion: hasSubfacet
          ? null
          : {
              name: 'Universidad',
              subfacetName: suggestedSubfacet || compactLabel,
              reason: `La subfaceta "${suggestedSubfacet || compactLabel}" aún no existe.`,
            },
        source: 'calendar',
        campusTaskKey: record.taskKey,
        colorId: record.calendarEvent?.colorId || null,
        professor: profStr.slice(0, 200),
        moodleUrl: String(record.url || '').slice(0, 500),
        calendarEventId: record.calendarEventId || null,
        deliverableProbability: record.deliverableProbability ?? null,
        itemKind: record.itemKind || 'deliverable',
        audience: record.audience || 'student',
        isFacultyInternal: false,
        classificationReason: String(record.classificationReason || '').slice(0, 200),
        isPastDue: Boolean(record.isPastDue),
        isSubmitted: record.isSubmitted,
        groqStatus: record.aiSynthesized ? 'analyzed' : 'pending',
        groqMessage: String(record.summaryNote || '').slice(0, 300),
        updatedAt: now,
        updatedAtMs: nowMs,
      };
      batch.set(tasksCol.doc(taskDocId), taskMirrorDoc, { merge: true });
      mirroredTaskUpserts.push(taskMirrorDoc);
      opCount++;
    } else {
      batch.delete(tasksCol.doc(taskDocId));
      mirroredTaskDeletes.push(taskDocId);
      opCount++;
    }

    saved.push(record);
    await commitIfNeeded();
  }

  if (opCount > 0) {
    await batch.commit();
  }

  await recordUserDomainMutation(uid, 'campus', {
    upsertedDocs: saved,
    idKey: 'taskKey',
  });
  if (mirroredTaskUpserts.length > 0 || mirroredTaskDeletes.length > 0) {
    await recordUserDomainMutation(uid, 'tasks', {
      upsertedDocs: mirroredTaskUpserts,
      deletedIds: mirroredTaskDeletes,
      idKey: 'id',
    });
  }
  return saved;
}

/**
 * Mark an evaluated task as synced to Google Calendar without touching other fields.
 */
export async function markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo) {
  if (!uid || !taskKey || !calInfo?.calendarEventId) return;
  const nowMs = Date.now();
  const patch = {
    calendarEventId: calInfo.calendarEventId,
    calendarHtmlLink: calInfo.calendarHtmlLink || null,
    ...(calInfo.calendarSyncedHash !== undefined
      ? { calendarSyncedHash: calInfo.calendarSyncedHash }
      : {}),
    calendarSyncedAt: calInfo.calendarSyncedAt || new Date().toISOString(),
    updatedAtMs: nowMs,
  };

  if (!useFirestoreAdmin()) {
    const prevEval = devAdapter.getDoc(`campusEvaluatedTasks_${uid}`, taskKey) || {};
    devAdapter.setDoc(`campusEvaluatedTasks_${uid}`, taskKey, { ...prevEval, ...patch });
    const taskDocId = `campus_${taskKey}`.slice(0, 120);
    const prevTask = devAdapter.getDoc(`tasks_${uid}`, taskDocId);
    if (prevTask) {
      devAdapter.setDoc(`tasks_${uid}`, taskDocId, {
        ...prevTask,
        calendarEventId: calInfo.calendarEventId,
        googleEventId: prevTask.googleEventId || calInfo.calendarEventId,
        googleHtmlLink: prevTask.googleHtmlLink || calInfo.calendarHtmlLink || null,
      });
    }
    return;
  }

  const evalRef = adminDB.collection('users').doc(uid).collection('campusEvaluatedTasks').doc(taskKey);
  await evalRef.set(patch, { merge: true });
  await recordUserDomainMutation(uid, 'campus', {
    upsertedDocs: [{ taskKey, ...patch }],
    idKey: 'taskKey',
  });
}

export function hydrateLiveTaskFlags(rawTask = {}, nowMs = Date.now()) {
  const effectiveDueIso =
    rawTask.calendarEvent?.endIso || rawTask.lateDueIso || rawTask.dueIso || null;
  const dueMs = effectiveDueIso ? new Date(effectiveDueIso).getTime() : NaN;
  const hasNegativeSub = isNegativeSubmissionStatus(rawTask.submissionStatus);
  const isSubmitted =
    !hasNegativeSub && (rawTask.status === 'entregada' || rawTask.isSubmitted === true);
  const isPastDue =
    Number.isFinite(dueMs) ? dueMs < nowMs : Boolean(rawTask.isPastDue || rawTask.status === 'vencida');
  const status = isSubmitted ? 'entregada' : isPastDue ? 'vencida' : 'pendiente';

  let calendarEvent = rawTask.calendarEvent || null;
  if (
    !isSubmitted &&
    calendarEvent &&
    typeof calendarEvent.summary === 'string' &&
    calendarEvent.summary.startsWith('[ENTREGADA] ')
  ) {
    calendarEvent = {
      ...calendarEvent,
      summary: calendarEvent.summary.replace(/^\[ENTREGADA\]\s+/, ''),
    };
  }

  const facultyCheck = detectFacultyInternalTask(rawTask);
  const isFacultyInternal = Boolean(
    rawTask.isFacultyInternal === true ||
      rawTask.audience === 'faculty_internal' ||
      facultyCheck.isFacultyInternal
  );
  const audience = isFacultyInternal ? 'faculty_internal' : 'student';
  const facultyReason = isFacultyInternal
    ? rawTask.facultyReason || facultyCheck.reason || 'Tarea interna docente reservada al Área Confidencial.'
    : '';

  let deliverableProbability;
  if (isFacultyInternal) {
    deliverableProbability = facultyCheck.isFacultyInternal
      ? 0
      : typeof rawTask.deliverableProbability === 'number'
      ? Math.min(10, Math.max(0, Math.round(rawTask.deliverableProbability)))
      : 0;
  } else if (typeof rawTask.deliverableProbability === 'number') {
    deliverableProbability = rawTask.deliverableProbability;
  } else if (rawTask.itemKind === 'info_notification') {
    deliverableProbability = 25;
  } else {
    deliverableProbability = computeDeterministicDeliverableScore(rawTask).deliverableProbability;
  }

  const isDeliverable =
    !isFacultyInternal && deliverableProbability > 50 && rawTask.itemKind !== 'info_notification';
  const itemKind = isFacultyInternal
    ? 'faculty_internal'
    : isDeliverable
    ? 'deliverable'
    : 'info_notification';
  const shouldAddToCalendar = Boolean(
    !isFacultyInternal &&
      isDeliverable &&
      !isPastDue &&
      !isSubmitted &&
      calendarEvent?.startIso &&
      calendarEvent?.endIso
  );

  return {
    ...rawTask,
    ...(calendarEvent ? { calendarEvent } : {}),
    originalTitle: rawTask.originalTitle || rawTask.title || '',
    courseAbbr: formatCourseAbbreviation(rawTask.courseName || rawTask.courseShort),
    generalConcept: formatTaskGeneralConcept(rawTask),
    status,
    audience,
    isFacultyInternal,
    facultyReason,
    deliverableProbability,
    itemKind,
    isDeliverable,
    isPastDue,
    isSubmitted,
    shouldAddToCalendar,
  };
}

function isVisibleNotification(n = {}) {
  return !detectFacultyInternalTask({
    title: n.subject,
    description: n.fulltext,
    url: n.contexturl,
    type: 'notification',
  }).isFacultyInternal;
}

/**
 * Purge stale or confidential campus_* mirrors from users/{uid}/tasks and fix corrected statuses.
 * Reuses `providedEvaluatedMap` and delta-cached tasks to eliminate redundant collection scans.
 */
export async function cleanupStaleCampusTasksMirror(uid, providedEvaluatedMap = null) {
  if (!uid) return { deleted: 0, updated: 0 };
  const nowMs = Date.now();
  const evaluatedMap = providedEvaluatedMap || (await getEvaluatedTasksMap(uid));
  let deleted = 0;
  let updated = 0;

  if (!useFirestoreAdmin()) {
    const existingTasks = devAdapter.getCollectionArray(`tasks_${uid}`);
    for (const t of existingTasks) {
      if (!String(t.id || '').startsWith('campus_')) continue;
      const key = t.campusTaskKey || String(t.id).replace(/^campus_/, '');
      const evalDoc = evaluatedMap[key];
      const hydrated = evalDoc ? hydrateLiveTaskFlags(evalDoc, nowMs) : null;
      const shouldKeep = Boolean(
        hydrated &&
          !hydrated.isFacultyInternal &&
          hydrated.isDeliverable
      );
      if (!shouldKeep) {
        devAdapter.deleteDoc(`tasks_${uid}`, t.id);
        deleted++;
      } else {
        const expectedStatus = mapCampusStatusToTaskStatus(hydrated.status);
        const expectedTitle = (hydrated.courseAbbr + '; ' + hydrated.generalConcept).slice(0, 200);
        if (t.status !== expectedStatus || t.title !== expectedTitle || t.isSubmitted !== hydrated.isSubmitted) {
          devAdapter.setDoc(`tasks_${uid}`, t.id, {
            ...t,
            title: expectedTitle,
            status: expectedStatus,
            isSubmitted: hydrated.isSubmitted,
            audience: 'student',
            isFacultyInternal: false,
            updatedAt: new Date().toISOString(),
          });
          updated++;
        }
      }
    }
    return { deleted, updated };
  }

  const cachedTasks = await syncUserCollectionDelta(uid, 'tasks', {
    collectionName: 'tasks',
    idKey: 'id',
    limitCount: 150,
    deltaField: 'updatedAtMs',
  });

  const tasksCol = adminDB.collection('users').doc(uid).collection('tasks');
  let batch = adminDB.batch();
  let opCount = 0;
  const deletedIds = [];
  const updatedDocs = [];

  for (const data of cachedTasks) {
    const docId = String(data.id || '');
    if (!docId.startsWith('campus_')) continue;
    const key = data.campusTaskKey || docId.replace(/^campus_/, '');
    const evalDoc = evaluatedMap[key];
    const hydrated = evalDoc ? hydrateLiveTaskFlags(evalDoc, nowMs) : null;
    const shouldKeep = Boolean(
      hydrated &&
        !hydrated.isFacultyInternal &&
        hydrated.isDeliverable
    );
    if (!shouldKeep) {
      batch.delete(tasksCol.doc(docId));
      deletedIds.push(docId);
      deleted++;
      opCount++;
    } else {
      const expectedStatus = mapCampusStatusToTaskStatus(hydrated.status);
      const expectedTitle = (hydrated.courseAbbr + '; ' + hydrated.generalConcept).slice(0, 200);
      if (
        data.status !== expectedStatus ||
        data.title !== expectedTitle ||
        data.isSubmitted !== hydrated.isSubmitted
      ) {
        const patch = {
          ...data,
          id: docId,
          title: expectedTitle,
          status: expectedStatus,
          isSubmitted: hydrated.isSubmitted,
          audience: 'student',
          isFacultyInternal: false,
          updatedAt: new Date().toISOString(),
          updatedAtMs: nowMs,
        };
        batch.set(tasksCol.doc(docId), patch, { merge: true });
        updatedDocs.push(patch);
        updated++;
        opCount++;
      }
    }
    if (opCount >= 400) {
      await batch.commit();
      batch = adminDB.batch();
      opCount = 0;
    }
  }
  if (opCount > 0) {
    await batch.commit();
  }
  if (updatedDocs.length || deletedIds.length) {
    await recordUserDomainMutation(uid, 'tasks', {
      upsertedDocs: updatedDocs,
      deletedIds,
      idKey: 'id',
    });
  }
  return { deleted, updated };
}

function normalizeCalendarMatchTitle(raw = '') {
  return String(raw || '')
    .replace(/^\[(ENTREGADA|COMPLETADA)\]\s*/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractTaskDateKey(task = {}) {
  const candidates = [
    task.dueDate,
    task.calendarEvent?.endIso,
    task.calendarEvent?.startIso,
    task.lateDueIso,
    task.dueIso,
    task.endIso,
    task.startIso,
    task.date,
  ];
  for (const val of candidates) {
    const s = String(val || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  }
  return '';
}

/**
 * Reconcile campusEvaluatedTasks against users/{uid}/tasks so any deliverable synced via
 * two-way Google Calendar sync (`googleEventId` on mirrored `campus_*` tasks or imported events)
 * accurately exposes `calendarEventId` and `calendarHtmlLink`.
 */
export function reconcileEvaluatedTasksWithMirroredTasks(evaluatedTasks = [], mirroredTasks = []) {
  if (!Array.isArray(evaluatedTasks) || evaluatedTasks.length === 0) return [];
  if (!Array.isArray(mirroredTasks) || mirroredTasks.length === 0) return evaluatedTasks;

  const syncedByCampusKey = new Map();
  const syncedByTitleDate = new Map();

  for (const t of mirroredTasks) {
    if (!t) continue;
    const eventId = t.googleEventId || t.calendarEventId || null;
    if (!eventId) continue;
    const htmlLink = t.googleHtmlLink || t.calendarHtmlLink || null;
    const entry = { eventId, htmlLink };

    const cKey =
      t.campusTaskKey ||
      (String(t.id || '').startsWith('campus_') ? String(t.id).replace(/^campus_/, '') : '');
    if (cKey && !syncedByCampusKey.has(cKey)) {
      syncedByCampusKey.set(cKey, entry);
    }

    const dateKey = extractTaskDateKey(t);
    if (dateKey) {
      const titleCandidates = [t.title, t.originalTitle, t.generalConcept];
      for (const rawTitle of titleCandidates) {
        const normTitle = normalizeCalendarMatchTitle(rawTitle);
        if (normTitle) {
          const composite = `${normTitle}|${dateKey}`;
          if (!syncedByTitleDate.has(composite)) {
            syncedByTitleDate.set(composite, entry);
          }
        }
      }
    }
  }

  return evaluatedTasks.map((task) => {
    const existingId = task.calendarEventId || task.googleEventId || null;
    if (existingId) {
      return existingId === task.calendarEventId
        ? task
        : { ...task, calendarEventId: existingId };
    }

    let match = task.taskKey ? syncedByCampusKey.get(task.taskKey) : null;
    if (!match) {
      const dateKey = extractTaskDateKey(task);
      if (dateKey) {
        const compactLabel =
          task.courseAbbr && task.generalConcept
            ? `${task.courseAbbr}; ${task.generalConcept}`
            : '';
        const candidateTitles = [
          compactLabel,
          task.calendarEvent?.summary,
          task.originalTitle,
          task.title,
          task.generalConcept,
        ];
        for (const rawTitle of candidateTitles) {
          const normTitle = normalizeCalendarMatchTitle(rawTitle);
          if (!normTitle) continue;
          const found = syncedByTitleDate.get(`${normTitle}|${dateKey}`);
          if (found) {
            match = found;
            break;
          }
        }
      }
    }

    if (!match) return task;
    return {
      ...task,
      calendarEventId: match.eventId,
      calendarHtmlLink: task.calendarHtmlLink || match.htmlLink || null,
    };
  });
}

/**
 * Read current syncStatus, settings, snapshot metadata, and student-visible evaluatedTasks (limit 100)
 * using the 1-doc revision manifest + incremental delta cache.
 * When `knownVersion` matches the combined `campusVer` + `tasksVer`, returns `{ notModified: true }` with 0 collection reads.
 */
export async function getCampusStatusAndEvaluatedTasks(
  uid,
  maxAgeMinutes = DEFAULT_CAMPUS_STALE_MINUTES,
  { knownVersion = null, forceManifestCheck = false } = {}
) {
  if (!uid) return null;
  const nowMs = Date.now();

  if (!useFirestoreAdmin()) {
    const rawStatus = devAdapter.getDoc(`campusSync_${uid}`, 'syncStatus') || {};
    const snapshot = devAdapter.getDoc(`campusSync_${uid}`, 'snapshot') || null;
    const rawEvaluated = devAdapter
      .getCollectionArray(`campusEvaluatedTasks_${uid}`);
    const mirroredTasks = devAdapter.getCollectionArray(`tasks_${uid}`);
    const hydratedEvaluated = rawEvaluated
      .map((t) => hydrateLiveTaskFlags(t, nowMs))
      .filter((t) => !t.isFacultyInternal && t.audience !== 'faculty_internal');
    const evaluatedTasks = reconcileEvaluatedTasksWithMirroredTasks(
      hydratedEvaluated,
      mirroredTasks
    );
    const [tokenMeta, settings] = await Promise.all([
      getSyncTokenMeta(uid),
      getCampusSyncSettings(uid),
    ]);
    const syncStatus = computeLiveStaleness(rawStatus, maxAgeMinutes);

    return {
      cacheVersion: 0,
      devMirror: {
        tasks: mirroredTasks.filter(t => t.campusTaskKey && !t.isFacultyInternal && t.audience !== 'faculty_internal'),
        associations: evaluatedTasks.filter(t => t.isDeliverable).map(t => t.facetAssociation).filter(Boolean),
      },
      syncStatus,
      settings,
      tokenMeta,
      snapshotMeta: snapshot
        ? {
            university: snapshot.university,
            student: snapshot.student,
            coursesCount: snapshot.courses?.length || 0,
            notificationsCount: snapshot.notifications?.length || 0,
            tasksCount: snapshot.tasksCount || 0,
            syncedAt: snapshot.syncedAt,
          }
        : null,
      evaluatedTasks,
      courses: snapshot?.courses || [],
      notifications: (snapshot?.notifications || []).filter(isVisibleNotification).slice(0, 20),
    };
  }

  const manifest = await getUserCacheManifest(uid, { forceRefresh: forceManifestCheck });
  const campusVer = Number(manifest?.campusVer) || 0;
  const tasksVer = Number(manifest?.tasksVer) || 0;
  const currentVersion = campusVer * 100000 + tasksVer;

  if (
    knownVersion !== null &&
    knownVersion !== '' &&
    currentVersion > 0 &&
    Number(knownVersion) === currentVersion
  ) {
    return {
      notModified: true,
      cacheVersion: currentVersion,
    };
  }

  const syncCol = adminDB.collection('users').doc(uid).collection('campusSync');
  const [rawStatus, snapshot, evalItems, mirroredTasks, tokenMeta, settings] = await Promise.all([
    syncUserSingleDocCached(
      uid,
      'campusSyncStatus',
      'campus',
      async () => {
        const snap = await syncCol.doc('syncStatus').get();
        return snap.exists ? snap.data() : {};
      },
      { manifest }
    ),
    getRawCampusSnapshot(uid, manifest),
    syncUserCollectionDelta(uid, 'campus', {
      collectionName: 'campusEvaluatedTasks',
      idKey: 'taskKey',
      limitCount: MAX_EVALUATED_READ,
      deltaField: 'updatedAtMs',
      manifest,
    }),
    syncUserCollectionDelta(uid, 'tasks', {
      collectionName: 'tasks',
      idKey: 'id',
      limitCount: 150,
      deltaField: 'updatedAtMs',
      manifest,
    }).catch(() => []),
    getSyncTokenMeta(uid, manifest),
    getCampusSyncSettings(uid, manifest),
  ]);

  const hydratedEvaluated = (evalItems || [])
    .map((d) => hydrateLiveTaskFlags(d, nowMs))
    .filter((t) => !t.isFacultyInternal && t.audience !== 'faculty_internal');
  const evaluatedTasks = reconcileEvaluatedTasksWithMirroredTasks(
    hydratedEvaluated,
    mirroredTasks || []
  );
  const syncStatus = computeLiveStaleness(rawStatus || {}, maxAgeMinutes);

  return {
    cacheVersion: currentVersion,
    syncStatus,
    settings,
    tokenMeta,
    snapshotMeta: snapshot
      ? {
          university: snapshot.university,
          student: snapshot.student,
          coursesCount: snapshot.courses?.length || 0,
          notificationsCount: snapshot.notifications?.length || 0,
          tasksCount: snapshot.tasksCount || 0,
          syncedAt: snapshot.syncedAt,
        }
      : null,
    evaluatedTasks,
    courses: snapshot?.courses || [],
    notifications: (snapshot?.notifications || []).filter(isVisibleNotification).slice(0, 20),
  };
}

/**
 * Read only internal faculty/teacher items reserved for the password-protected Confidential Area,
 * reusing the incremental delta cache (0 extra reads when warm).
 */
export async function getConfidentialFacultyTasks(uid) {
  if (!uid) return [];
  const nowMs = Date.now();
  const sortFn = (a, b) => String(a.dueIso || '9999').localeCompare(String(b.dueIso || '9999'));

  if (!useFirestoreAdmin()) {
    const rawEvaluated = devAdapter
      .getCollectionArray(`campusEvaluatedTasks_${uid}`)
      .slice(0, MAX_EVALUATED_READ);
    return rawEvaluated
      .map((t) => hydrateLiveTaskFlags(t, nowMs))
      .filter((t) => t.isFacultyInternal === true || t.audience === 'faculty_internal')
      .sort(sortFn);
  }

  const evalItems = await syncUserCollectionDelta(uid, 'campus', {
    collectionName: 'campusEvaluatedTasks',
    idKey: 'taskKey',
    limitCount: MAX_EVALUATED_READ,
    deltaField: 'updatedAtMs',
  });

  return (evalItems || [])
    .map((d) => hydrateLiveTaskFlags(d, nowMs))
    .filter((t) => t.isFacultyInternal === true || t.audience === 'faculty_internal')
    .sort(sortFn);
}
