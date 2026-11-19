import crypto from 'node:crypto';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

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

export function computeLiveStaleness(syncStatus = {}, maxAgeMinutes = 45) {
  const status = syncStatus?.status || 'NEVER_SYNCED';
  const lastSuccessAt = syncStatus?.lastSuccessAt || null;

  if (status !== 'OK') {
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

  if (lastSuccessAt) {
    const ms = new Date(lastSuccessAt).getTime();
    if (!Number.isNaN(ms)) {
      const ageMin = (Date.now() - ms) / 60000;
      if (ageMin > maxAgeMinutes) {
        return {
          ...syncStatus,
          status: 'STALE_TIMEOUT',
          isStale: true,
          lastSuccessAt,
          reason: `Resultados desactualizados: sin sincronizar desde hace ${Math.round(ageMin)} min (posible sesión cerrada o navegador apagado).`,
        };
      }
    }
  }

  return {
    ...syncStatus,
    status: 'OK',
    isStale: false,
    lastSuccessAt,
    reason: null,
  };
}

/**
 * Generate or rotate a per-user sync token for the browser extension.
 */
export async function generateAndStoreSyncToken(uid) {
  if (!uid) throw new Error('UID requerido');

  const rawToken = `ygt_cs_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashSyncToken(rawToken);
  const tokenPrefix = `${rawToken.slice(0, 12)}...`;
  const now = new Date().toISOString();

  if (!useFirestoreAdmin()) {
    const prevCfg = devAdapter.getDoc(`campusSync_${uid}`, 'config');
    if (prevCfg?.tokenHash) {
      devAdapter.deleteDoc('campusSyncTokens', prevCfg.tokenHash);
    }
    devAdapter.setDoc(`campusSync_${uid}`, 'config', {
      tokenHash,
      tokenPrefix,
      createdAt: prevCfg?.createdAt || now,
      updatedAt: now,
    });
    devAdapter.setDoc('campusSyncTokens', tokenHash, { uid, createdAt: now });
    return { token: rawToken, tokenPrefix, updatedAt: now };
  }

  const configRef = adminDB.collection('users').doc(uid).collection('campusSync').doc('config');
  const prevSnap = await configRef.get();
  const prevHash = prevSnap.exists ? prevSnap.data()?.tokenHash : null;

  const batch = adminDB.batch();
  if (prevHash && prevHash !== tokenHash) {
    batch.delete(adminDB.collection('campusSyncTokens').doc(prevHash));
  }
  batch.set(configRef, {
    tokenHash,
    tokenPrefix,
    createdAt: prevSnap.exists ? prevSnap.data()?.createdAt || now : now,
    updatedAt: now,
  });
  batch.set(adminDB.collection('campusSyncTokens').doc(tokenHash), {
    uid,
    createdAt: now,
  });
  await batch.commit();

  return { token: rawToken, tokenPrefix, updatedAt: now };
}

export async function getSyncTokenMeta(uid) {
  if (!uid) return { hasToken: false };

  if (!useFirestoreAdmin()) {
    const cfg = devAdapter.getDoc(`campusSync_${uid}`, 'config');
    return cfg?.tokenHash
      ? { hasToken: true, tokenPrefix: cfg.tokenPrefix, updatedAt: cfg.updatedAt }
      : { hasToken: false };
  }

  const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('config').get();
  if (!snap.exists || !snap.data()?.tokenHash) return { hasToken: false };
  const data = snap.data();
  return {
    hasToken: true,
    tokenPrefix: data.tokenPrefix || '',
    updatedAt: data.updatedAt || null,
  };
}

/**
 * Resolve UID from X-Campus-Sync-Token via O(1) document lookup.
 */
export async function resolveUidFromSyncToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSyncToken(rawToken.trim());

  if (!useFirestoreAdmin()) {
    const docData = devAdapter.getDoc('campusSyncTokens', tokenHash);
    return docData?.uid || null;
  }

  const snap = await adminDB.collection('campusSyncTokens').doc(tokenHash).get();
  return snap.exists ? snap.data()?.uid || null : null;
}

const DEFAULT_CAMPUS_SETTINGS = {
  autoAddToGoogleCalendar: true,
  preferredUniversityId: 'urjc',
  deliverableThreshold: 50,
  updatedAt: null,
};

export async function getCampusSyncSettings(uid) {
  if (!uid) return { ...DEFAULT_CAMPUS_SETTINGS };

  if (!useFirestoreAdmin()) {
    const docData = devAdapter.getDoc(`campusSync_${uid}`, 'settings');
    return { ...DEFAULT_CAMPUS_SETTINGS, ...(docData || {}) };
  }

  const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('settings').get();
  return snap.exists ? { ...DEFAULT_CAMPUS_SETTINGS, ...snap.data() } : { ...DEFAULT_CAMPUS_SETTINGS };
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
  return next;
}

export async function getRawCampusSnapshot(uid) {
  if (!uid) return null;
  if (!useFirestoreAdmin()) {
    return devAdapter.getDoc(`campusSync_${uid}`, 'snapshot') || null;
  }
  const snap = await adminDB.collection('users').doc(uid).collection('campusSync').doc('snapshot').get();
  return snap.exists ? snap.data() : null;
}

/**
 * Overwrite the user's live Campus Sync snapshot and reset syncStatus to OK.
 */
export async function saveCampusSnapshot(uid, normalized, rawMeta = {}) {
  const now = new Date().toISOString();
  const snapshotDoc = {
    university: normalized.university,
    student: normalized.student,
    courses: normalized.courses.slice(0, 60),
    notifications: normalized.notifications.slice(0, 80),
    tasksCount: normalized.tasks.length,
    syncedAt: rawMeta.syncedAt || now,
    updatedAt: now,
  };
  const statusDoc = {
    status: 'OK',
    isStale: false,
    reason: null,
    lastSuccessAt: snapshotDoc.syncedAt,
    lastAttemptAt: now,
    universityId: normalized.university?.id || 'urjc',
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
  return statusDoc;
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
    status: failure.status || 'AUTH_REQUIRED',
    isStale: true,
    reason: failure.reason || 'Sesión cerrada en el Aula Virtual: resultados desactualizados.',
    lastAttemptAt: failure.attempted_at || now,
    lastSuccessAt: prev.lastSuccessAt || null,
    universityId: failure.universityId || prev.universityId || 'urjc',
  };
  await statusRef.set(statusDoc);
  return statusDoc;
}

/**
 * Bounded read (limit 100) of persistent evaluated tasks map.
 */
export async function getEvaluatedTasksMap(uid) {
  if (!uid) return {};

  if (!useFirestoreAdmin()) {
    const arr = devAdapter.getCollectionArray(`campusEvaluatedTasks_${uid}`);
    const map = {};
    for (const item of arr.slice(0, MAX_EVALUATED_READ)) {
      const k = item.taskKey || item.id;
      if (k) map[k] = item;
    }
    return map;
  }

  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('campusEvaluatedTasks')
    .limit(MAX_EVALUATED_READ)
    .get();

  const map = {};
  for (const d of snap.docs) {
    map[d.id] = { taskKey: d.id, ...d.data() };
  }
  return map;
}

/**
 * Bounded read (limit 50) of user's facetas for Groq synthesis matching.
 */
export async function getUserFacetsForCampus(uid) {
  if (!uid) return [];

  if (!useFirestoreAdmin()) {
    return devAdapter
      .getCollectionArray(`facetas_${uid}`)
      .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments')
      .slice(0, 50);
  }

  const snap = await adminDB.collection('users').doc(uid).collection('facetas').limit(50).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments');
}

/**
 * Upsert newly evaluated or updated tasks into campusEvaluatedTasks and mirror into users/{uid}/tasks.
 */
export async function upsertEvaluatedTasks(uid, synthesizedEntries = [], existingMap = {}) {
  if (!uid || synthesizedEntries.length === 0) return [];
  const now = new Date().toISOString();
  const saved = [];

  if (!useFirestoreAdmin()) {
    for (const entry of synthesizedEntries) {
      const prev = existingMap[entry.taskKey] || {};
      const record = {
        ...entry,
        firstEvaluatedAt: prev.firstEvaluatedAt || now,
        lastEvaluatedAt: now,
        calendarEventId: prev.calendarEventId || null,
        calendarHtmlLink: prev.calendarHtmlLink || null,
        calendarSyncedHash: prev.calendarSyncedHash || null,
        calendarSyncedAt: prev.calendarSyncedAt || null,
      };
      devAdapter.setDoc(`campusEvaluatedTasks_${uid}`, entry.taskKey, record);

      const taskDocId = `campus_${entry.taskKey}`.slice(0, 120);
      const isDeliverable =
        typeof record.isDeliverable === 'boolean'
          ? record.isDeliverable
          : typeof record.deliverableProbability === 'number'
          ? record.deliverableProbability > 50
          : record.itemKind !== 'info_notification';
      const isSubmitted = record.status === 'entregada' || record.isSubmitted === true;
      const shouldMirrorToTasks = Boolean(
        record.calendarEvent?.endIso && isDeliverable && (!record.isPastDue || isSubmitted)
      );

      if (shouldMirrorToTasks) {
        const existingTask = devAdapter.getDoc(`tasks_${uid}`, taskDocId);
        const profStr = (record.teachers || []).map((t) => t.name).filter(Boolean).slice(0, 3).join(', ');
        devAdapter.setDoc(`tasks_${uid}`, taskDocId, {
          id: taskDocId,
          userId: uid,
          title: (record.calendarEvent.summary || record.title).slice(0, 200),
          description: (record.calendarEvent.description || record.description || '').slice(0, 2000),
          status: existingTask?.status === 'completed' || isSubmitted ? 'completed' : mapCampusStatusToTaskStatus(record.status),
          date: record.calendarEvent.endIso,
          dueDate: String(record.calendarEvent.endIso).slice(0, 10),
          facetId: String(record.facetAssociation?.facetId || '').slice(0, 100),
          facetName: String(record.facetAssociation?.facetName || record.courseShort || 'Universidad').slice(0, 150),
          elementId: String(record.facetAssociation?.elementId || '').slice(0, 100),
          elementName: String(record.facetAssociation?.elementName || '').slice(0, 150),
          source: 'calendar',
          campusTaskKey: record.taskKey,
          colorId: record.calendarEvent?.colorId || null,
          professor: profStr,
          moodleUrl: record.url || '',
          calendarEventId: record.calendarEventId || null,
          deliverableProbability: record.deliverableProbability ?? null,
          itemKind: record.itemKind || 'deliverable',
          classificationReason: record.classificationReason || '',
          isPastDue: Boolean(record.isPastDue),
          isSubmitted,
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

  const commitIfNeeded = async () => {
    if (opCount >= 400) {
      await batch.commit();
      batch = adminDB.batch();
      opCount = 0;
    }
  };

  for (const entry of synthesizedEntries) {
    const prev = existingMap[entry.taskKey] || {};
    const record = {
      ...entry,
      firstEvaluatedAt: prev.firstEvaluatedAt || now,
      lastEvaluatedAt: now,
      calendarEventId: prev.calendarEventId || null,
      calendarHtmlLink: prev.calendarHtmlLink || null,
      calendarSyncedHash: prev.calendarSyncedHash || null,
      calendarSyncedAt: prev.calendarSyncedAt || null,
    };
    batch.set(evalCol.doc(entry.taskKey), record, { merge: true });
    opCount++;

    const taskDocId = `campus_${entry.taskKey}`.slice(0, 120);
    const isDeliverable =
      typeof record.isDeliverable === 'boolean'
        ? record.isDeliverable
        : typeof record.deliverableProbability === 'number'
        ? record.deliverableProbability > 50
        : record.itemKind !== 'info_notification';
    const isSubmitted = record.status === 'entregada' || record.isSubmitted === true;
    const shouldMirrorToTasks = Boolean(
      record.calendarEvent?.endIso && isDeliverable && (!record.isPastDue || isSubmitted)
    );

    if (shouldMirrorToTasks) {
      const profStr = (record.teachers || []).map((t) => t.name).filter(Boolean).slice(0, 3).join(', ');
      batch.set(
        tasksCol.doc(taskDocId),
        {
          id: taskDocId,
          userId: uid,
          title: (record.calendarEvent.summary || record.title).slice(0, 200),
          description: (record.calendarEvent.description || record.description || '').slice(0, 2000),
          status: mapCampusStatusToTaskStatus(record.status),
          date: record.calendarEvent.endIso,
          dueDate: String(record.calendarEvent.endIso).slice(0, 10),
          facetId: String(record.facetAssociation?.facetId || '').slice(0, 100),
          facetName: String(record.facetAssociation?.facetName || record.courseShort || 'Universidad').slice(0, 150),
          elementId: String(record.facetAssociation?.elementId || '').slice(0, 100),
          elementName: String(record.facetAssociation?.elementName || '').slice(0, 150),
          source: 'calendar',
          campusTaskKey: record.taskKey,
          colorId: record.calendarEvent?.colorId || null,
          professor: profStr.slice(0, 200),
          moodleUrl: String(record.url || '').slice(0, 500),
          calendarEventId: record.calendarEventId || null,
          deliverableProbability: record.deliverableProbability ?? null,
          itemKind: record.itemKind || 'deliverable',
          classificationReason: String(record.classificationReason || '').slice(0, 200),
          isPastDue: Boolean(record.isPastDue),
          isSubmitted,
          groqStatus: record.aiSynthesized ? 'analyzed' : 'pending',
          groqMessage: String(record.summaryNote || '').slice(0, 300),
          updatedAt: now,
        },
        { merge: true }
      );
      opCount++;
    } else {
      batch.delete(tasksCol.doc(taskDocId));
      opCount++;
    }

    saved.push(record);
    await commitIfNeeded();
  }

  if (opCount > 0) {
    await batch.commit();
  }
  return saved;
}

/**
 * Mark an evaluated task as synced to Google Calendar without touching other fields.
 */
export async function markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo) {
  if (!uid || !taskKey) return;
  const patch = {
    calendarEventId: calInfo.calendarEventId,
    calendarHtmlLink: calInfo.calendarHtmlLink || null,
    calendarSyncedHash: calInfo.calendarSyncedHash,
    calendarSyncedAt: calInfo.calendarSyncedAt || new Date().toISOString(),
  };

  if (!useFirestoreAdmin()) {
    devAdapter.setDoc(`campusEvaluatedTasks_${uid}`, taskKey, patch);
    const taskDocId = `campus_${taskKey}`.slice(0, 120);
    if (devAdapter.getDoc(`tasks_${uid}`, taskDocId)) {
      devAdapter.setDoc(`tasks_${uid}`, taskDocId, {
        calendarEventId: calInfo.calendarEventId,
      });
    }
    return;
  }

  const evalRef = adminDB.collection('users').doc(uid).collection('campusEvaluatedTasks').doc(taskKey);
  await evalRef.set(patch, { merge: true });
}

function hydrateLiveTaskFlags(rawTask, nowMs = Date.now()) {
  const effectiveDueIso =
    rawTask.calendarEvent?.endIso || rawTask.lateDueIso || rawTask.dueIso || null;
  const dueMs = effectiveDueIso ? new Date(effectiveDueIso).getTime() : NaN;
  const isSubmitted = rawTask.status === 'entregada' || rawTask.isSubmitted === true;
  const isPastDue =
    Number.isFinite(dueMs) ? dueMs < nowMs : Boolean(rawTask.isPastDue || rawTask.status === 'vencida');
  const deliverableProbability =
    typeof rawTask.deliverableProbability === 'number'
      ? rawTask.deliverableProbability
      : rawTask.itemKind === 'info_notification'
      ? 25
      : rawTask.shouldAddToCalendar
      ? 90
      : 75;
  const isDeliverable = deliverableProbability > 50 && rawTask.itemKind !== 'info_notification';
  const itemKind = isDeliverable ? 'deliverable' : 'info_notification';
  const shouldAddToCalendar = Boolean(
    isDeliverable &&
      !isPastDue &&
      !isSubmitted &&
      rawTask.calendarEvent?.startIso &&
      rawTask.calendarEvent?.endIso
  );

  return {
    ...rawTask,
    deliverableProbability,
    itemKind,
    isDeliverable,
    isPastDue,
    isSubmitted,
    shouldAddToCalendar,
  };
}

/**
 * Read current syncStatus, settings, snapshot metadata, and bounded evaluatedTasks (limit 100).
 */
export async function getCampusStatusAndEvaluatedTasks(uid, maxAgeMinutes = 45) {
  if (!uid) return null;
  const nowMs = Date.now();

  if (!useFirestoreAdmin()) {
    const rawStatus = devAdapter.getDoc(`campusSync_${uid}`, 'syncStatus') || {};
    const snapshot = devAdapter.getDoc(`campusSync_${uid}`, 'snapshot') || null;
    const rawEvaluated = devAdapter
      .getCollectionArray(`campusEvaluatedTasks_${uid}`)
      .slice(0, MAX_EVALUATED_READ);
    const evaluatedTasks = rawEvaluated.map((t) => hydrateLiveTaskFlags(t, nowMs));
    const [tokenMeta, settings] = await Promise.all([
      getSyncTokenMeta(uid),
      getCampusSyncSettings(uid),
    ]);
    const syncStatus = computeLiveStaleness(rawStatus, maxAgeMinutes);

    return {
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
      notifications: (snapshot?.notifications || []).slice(0, 20),
    };
  }

  const syncCol = adminDB.collection('users').doc(uid).collection('campusSync');
  const [statusSnap, snapshotSnap, evalSnap, tokenMeta, settings] = await Promise.all([
    syncCol.doc('syncStatus').get(),
    syncCol.doc('snapshot').get(),
    adminDB.collection('users').doc(uid).collection('campusEvaluatedTasks').limit(MAX_EVALUATED_READ).get(),
    getSyncTokenMeta(uid),
    getCampusSyncSettings(uid),
  ]);

  const rawStatus = statusSnap.exists ? statusSnap.data() : {};
  const snapshot = snapshotSnap.exists ? snapshotSnap.data() : null;
  const evaluatedTasks = evalSnap.docs.map((d) =>
    hydrateLiveTaskFlags({ taskKey: d.id, ...d.data() }, nowMs)
  );
  const syncStatus = computeLiveStaleness(rawStatus, maxAgeMinutes);

  return {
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
    notifications: (snapshot?.notifications || []).slice(0, 20),
  };
}
