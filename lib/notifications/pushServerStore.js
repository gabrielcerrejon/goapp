import crypto from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { syncUserCollectionDelta } from '@/lib/cache/userDeltaCache';
import {
  buildImportantTasksNotificationPayload,
  buildDailyAgendaNotificationPayload,
  generateVapidKeyPair,
  getDateStrInMadrid,
  selectImportantTasksForNotification,
  selectDailyAgendaTasksForNotification,
  sendWebPushNotification,
} from '@/lib/notifications/webPush';
import { ensureMorningDailyReportForUser } from '@/lib/notifications/dailyReport';

let cachedMemoryVapid = null;

function subIdFromEndpoint(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint || '')).digest('hex').slice(0, 32);
}

export async function getOrCreateVapidKeys() {
  const envPublic = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const envSubject = (process.env.VAPID_SUBJECT || 'mailto:notificaciones@yougotthis.app').trim();

  if (envPublic && envPrivate) {
    return {
      publicKey: envPublic,
      privateKey: envPrivate,
      subject: envSubject,
      source: 'env',
    };
  }

  if (cachedMemoryVapid) {
    return cachedMemoryVapid;
  }

  if (isDevMode() || !isFirebaseAdminConfigured()) {
    const existing = devAdapter.getDoc('settings', 'web_push_vapid');
    if (existing?.publicKey && existing?.privateKey) {
      cachedMemoryVapid = { ...existing, subject: envSubject, source: 'dev_store' };
      return cachedMemoryVapid;
    }
    const generated = generateVapidKeyPair();
    const record = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject: envSubject,
      createdAt: new Date().toISOString(),
    };
    devAdapter.setDoc('settings', 'web_push_vapid', record);
    cachedMemoryVapid = { ...record, source: 'dev_store' };
    return cachedMemoryVapid;
  }

  const ref = adminDB.collection('settings').doc('web_push_vapid');
  const snap = await ref.get().catch(() => null);
  if (snap?.exists) {
    const data = snap.data() || {};
    if (data.publicKey && data.privateKey) {
      cachedMemoryVapid = {
        publicKey: String(data.publicKey),
        privateKey: String(data.privateKey),
        subject: String(data.subject || envSubject),
        source: 'firestore',
      };
      return cachedMemoryVapid;
    }
  }

  const generated = generateVapidKeyPair();
  const payload = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: envSubject,
    createdAt: new Date().toISOString(),
  };
  await ref.set(payload, { merge: true }).catch(() => {});
  cachedMemoryVapid = { ...payload, source: 'firestore' };
  return cachedMemoryVapid;
}

const DEFAULT_PUSH_SETTINGS = {
  enabled: true,
  notifyImportantTasks: true,
  morningDigest: true,
  outlookAlerts: true,
  minutesBefore: 60,
  locale: 'es-ES',
};

export async function getUserPushSettings(uid) {
  if (!uid) return { ...DEFAULT_PUSH_SETTINGS };
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    const doc = devAdapter.getDoc(`pushSettings_${uid}`, 'config');
    return { ...DEFAULT_PUSH_SETTINGS, ...(doc || {}) };
  }
  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('pushSettings')
    .doc('config')
    .get()
    .catch(() => null);
  if (!snap?.exists) return { ...DEFAULT_PUSH_SETTINGS };
  return { ...DEFAULT_PUSH_SETTINGS, ...(snap.data() || {}) };
}

export async function saveUserPushSettings(uid, patch = {}) {
  const current = await getUserPushSettings(uid);
  const next = {
    ...current,
    ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
    ...(typeof patch.notifyImportantTasks === 'boolean'
      ? { notifyImportantTasks: patch.notifyImportantTasks }
      : {}),
    ...(typeof patch.morningDigest === 'boolean'
      ? { morningDigest: patch.morningDigest }
      : {}),
    ...(typeof patch.outlookAlerts === 'boolean'
      ? { outlookAlerts: patch.outlookAlerts }
      : {}),
    ...(Number.isFinite(Number(patch.minutesBefore))
      ? { minutesBefore: Math.max(5, Math.min(1440, Math.round(Number(patch.minutesBefore)))) }
      : {}),
    ...(typeof patch.locale === 'string' && patch.locale.trim()
      ? { locale: patch.locale.trim().slice(0, 12) }
      : {}),
    ...(typeof patch.lastDailyDigestDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.lastDailyDigestDate)
      ? { lastDailyDigestDate: patch.lastDailyDigestDate }
      : {}),
    uid,
    updatedAtMs: Date.now(),
    updatedAt: new Date().toISOString(),
  };

  if (isDevMode() || !isFirebaseAdminConfigured()) {
    devAdapter.setDoc(`pushSettings_${uid}`, 'config', next);
    return next;
  }

  await adminDB
    .collection('users')
    .doc(uid)
    .collection('pushSettings')
    .doc('config')
    .set(
      {
        ...next,
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );
  return next;
}

export async function listUserPushSubscriptions(uid) {
  if (!uid) return [];
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    return devAdapter.getCollectionArray(`pushSubscriptions_${uid}`);
  }
  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('pushSubscriptions')
    .limit(20)
    .get()
    .catch(() => null);
  if (!snap) return [];
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function saveUserPushSubscription(uid, subscription, meta = {}) {
  if (!uid || !subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    throw new Error('Suscripción push inválida: falta endpoint o claves de cifrado.');
  }

  const subId = subIdFromEndpoint(subscription.endpoint);
  const nowMs = Date.now();
  const docPayload = {
    id: subId,
    uid,
    endpoint: String(subscription.endpoint),
    keys: {
      p256dh: String(subscription.keys.p256dh),
      auth: String(subscription.keys.auth),
    },
    deviceLabel: String(meta.deviceLabel || 'Dispositivo').slice(0, 100),
    platform: String(meta.platform || 'web').slice(0, 40),
    updatedAt: new Date(nowMs).toISOString(),
    updatedAtMs: nowMs,
  };

  if (isDevMode() || !isFirebaseAdminConfigured()) {
    devAdapter.setDoc(`pushSubscriptions_${uid}`, subId, docPayload);
  } else {
    await adminDB
      .collection('users')
      .doc(uid)
      .collection('pushSubscriptions')
      .doc(subId)
      .set(docPayload, { merge: true });
  }

  await saveUserPushSettings(uid, { enabled: true });
  return docPayload;
}

export async function removeUserPushSubscription(uid, endpointOrId) {
  if (!uid || !endpointOrId) return;
  const subId = String(endpointOrId).startsWith('http')
    ? subIdFromEndpoint(endpointOrId)
    : String(endpointOrId);

  if (isDevMode() || !isFirebaseAdminConfigured()) {
    devAdapter.deleteDoc(`pushSubscriptions_${uid}`, subId);
    return;
  }
  await adminDB
    .collection('users')
    .doc(uid)
    .collection('pushSubscriptions')
    .doc(subId)
    .delete()
    .catch(() => {});
}

async function readUserTasksForPush(uid) {
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    return devAdapter.getCollectionArray(`tasks_${uid}`);
  }
  return syncUserCollectionDelta(uid, 'tasks', {
    collectionName: 'tasks',
    idKey: 'id',
    limitCount: 150,
    deltaField: 'updatedAtMs',
    clientWritable: true,
  });
}

export async function dispatchImportantTasksPushForUser(
  uid,
  {
    isTest = false,
    respectDailyDedupe = false,
    morningReport = false,
    locale = 'es-ES',
    fetchImpl = fetch,
  } = {}
) {
  const now = new Date();
  const todayStr = getDateStrInMadrid(now);
  const [vapid, subscriptions, tasks, settings] = await Promise.all([
    getOrCreateVapidKeys(),
    listUserPushSubscriptions(uid),
    readUserTasksForPush(uid),
    getUserPushSettings(uid),
  ]);

  const dailyTasks = selectDailyAgendaTasksForNotification(tasks, now);
  const importantTasks = selectImportantTasksForNotification(tasks, now);
  const targetLocale = locale || settings.locale || 'es-ES';

  let savedReport = null;
  if (!isTest && (morningReport || respectDailyDedupe) && settings.enabled) {
    savedReport = await ensureMorningDailyReportForUser(uid, {
      now,
      dateStr: todayStr,
      tasks,
    }).catch(() => null);
  }

  if (subscriptions.length === 0) {
    return {
      ok: false,
      reason: 'no_subscriptions',
      sentCount: 0,
      removedStaleCount: 0,
      importantCount: importantTasks.length,
      todayCount: dailyTasks.length,
      dailyReport: savedReport,
    };
  }

  if (!isTest && !settings.enabled) {
    return {
      ok: true,
      skipped: 'disabled',
      sentCount: 0,
      removedStaleCount: 0,
      importantCount: importantTasks.length,
      todayCount: dailyTasks.length,
    };
  }

  if (!isTest && respectDailyDedupe && settings.lastDailyDigestDate === todayStr) {
    return {
      ok: true,
      skipped: 'already_sent_today',
      sentCount: 0,
      removedStaleCount: 0,
      importantCount: importantTasks.length,
      todayCount: dailyTasks.length,
      dailyReport: savedReport,
    };
  }

  if (!isTest && dailyTasks.length === 0 && !(morningReport && savedReport?.reportText)) {
    return {
      ok: true,
      skipped: 'no_today_or_important_tasks',
      sentCount: 0,
      removedStaleCount: 0,
      importantCount: 0,
      todayCount: 0,
      dailyReport: savedReport,
    };
  }

  const agendaDateUrl = `/${targetLocale}/account/calendar?view=agenda&date=${todayStr}`;
  let payload;
  if (isTest && dailyTasks.length === 0) {
    payload = {
      title: '🔔 Avisos móviles activos · YOU GOT THIS',
      body: 'Recibirás aquí cada día lo que tienes en tu agenda de hoy y tus tareas importantes.',
      url: `/${targetLocale}/account/calendar?view=agenda`,
      tag: 'ygt-push-test',
    };
  } else if (dailyTasks.length === 0 && morningReport && savedReport?.reportText) {
    payload = {
      title: `Informe diario · ${todayStr}`,
      body: savedReport.reportText.slice(0, 180),
      url: agendaDateUrl,
      tag: `ygt-daily-report-${todayStr}`,
    };
  } else {
    const basePayload = buildDailyAgendaNotificationPayload(dailyTasks, targetLocale);
    payload = {
      ...basePayload,
      url: agendaDateUrl,
    };
  }

  let sentCount = 0;
  let removedStaleCount = 0;
  const errors = [];

  for (const sub of subscriptions) {
    try {
      const res = await sendWebPushNotification({
        subscription: sub,
        payload,
        vapidPublicKey: vapid.publicKey,
        vapidPrivateKey: vapid.privateKey,
        vapidSubject: vapid.subject,
        fetchImpl,
      });
      if (res.ok) {
        sentCount += 1;
      } else {
        if (res.gone) {
          await removeUserPushSubscription(uid, sub.id);
          removedStaleCount += 1;
        }
        errors.push(res.error || `HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(err?.message || 'Push send error');
    }
  }

  if (!isTest && sentCount > 0) {
    await saveUserPushSettings(uid, { lastDailyDigestDate: todayStr }).catch(() => {});
  }

  return {
    ok: sentCount > 0,
    sentCount,
    removedStaleCount,
    importantCount: importantTasks.length,
    todayCount: dailyTasks.length,
    dailyReport: savedReport,
    payload,
    errors,
  };
}

/**
 * Envía un payload concreto a todos los dispositivos del UID respetando sus preferencias.
 * `category: 'outlook'` exige además `settings.outlookAlerts !== false`.
 */
export async function sendPushPayloadToUser(uid, payload, { category = 'general', fetchImpl = fetch } = {}) {
  if (!uid || !payload) return { ok: false, reason: 'invalid', sentCount: 0 };
  const [settings, subscriptions] = await Promise.all([
    getUserPushSettings(uid),
    listUserPushSubscriptions(uid),
  ]);
  if (!settings.enabled) return { ok: true, skipped: 'disabled', sentCount: 0 };
  if (category === 'outlook' && settings.outlookAlerts === false) {
    return { ok: true, skipped: 'outlook_alerts_disabled', sentCount: 0 };
  }
  if (subscriptions.length === 0) return { ok: false, reason: 'no_subscriptions', sentCount: 0 };

  const vapid = await getOrCreateVapidKeys();
  let sentCount = 0;
  const errors = [];
  for (const sub of subscriptions) {
    if (sub.uid && sub.uid !== uid) continue;
    try {
      const res = await sendWebPushNotification({
        subscription: sub,
        payload,
        vapidPublicKey: vapid.publicKey,
        vapidPrivateKey: vapid.privateKey,
        vapidSubject: vapid.subject,
        topic: payload.tag,
        fetchImpl,
      });
      if (res.ok) sentCount += 1;
      else {
        if (res.gone) await removeUserPushSubscription(uid, sub.id);
        errors.push(res.error || `HTTP ${res.status}`);
      }
    } catch (err) {
      errors.push(err?.message || 'Push send error');
    }
  }
  return { ok: sentCount > 0, sentCount, errors };
}
