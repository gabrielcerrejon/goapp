/**
 * @file lib/outlook/outlookStore.js
 * Persistencia estrictamente aislada por UID de la integración de correo universitario.
 *
 *   users/{uid}/integrations/outlookUniversity   tokens cifrados AES-256-GCM + estado delta
 *   users/{uid}/outlookAlerts/{alertId}          alertas (prioritarias y "por leer")
 *   outlookSubscriptions/{subscriptionId}        índice webhook → uid (+ hash de clientState)
 */

import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { encryptField, decryptField } from '@/lib/security/crypto';

export const INTEGRATION_DOC = 'outlookUniversity';
const MAX_ALERTS_READ = 40;

function useAdmin() {
  return !isDevMode() && isFirebaseAdminConfigured() && Boolean(adminDB);
}

function enc(value) {
  const s = String(value || '');
  if (!s) return '';
  try {
    return encryptField(s);
  } catch {
    return '';
  }
}

function dec(value) {
  const s = String(value || '');
  if (!s) return '';
  try {
    return decryptField(s);
  } catch {
    return '';
  }
}

export async function readOutlookIntegration(uid) {
  if (!uid) return null;
  if (!useAdmin()) return devAdapter.getDoc(`integrations_${uid}`, INTEGRATION_DOC) || null;
  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('integrations')
    .doc(INTEGRATION_DOC)
    .get()
    .catch(() => null);
  return snap?.exists ? snap.data() || null : null;
}

export async function writeOutlookIntegration(uid, patch = {}) {
  if (!uid) return;
  const data = { ...patch, uid, provider: INTEGRATION_DOC, updatedAtMs: Date.now() };
  if (!useAdmin()) {
    const existing = devAdapter.getDoc(`integrations_${uid}`, INTEGRATION_DOC) || {};
    devAdapter.setDoc(`integrations_${uid}`, INTEGRATION_DOC, { ...existing, ...data });
    return;
  }
  await adminDB
    .collection('users')
    .doc(uid)
    .collection('integrations')
    .doc(INTEGRATION_DOC)
    .set(data, { merge: true });
}

export async function saveOutlookTokens(uid, { accessToken, refreshToken, expiresAtMs }) {
  await writeOutlookIntegration(uid, {
    accessTokenEnc: enc(accessToken),
    ...(refreshToken ? { refreshTokenEnc: enc(refreshToken) } : {}),
    expiresAtMs: Number(expiresAtMs) || 0,
  });
}

export function readDecryptedTokens(integration = {}) {
  return {
    accessToken: dec(integration.accessTokenEnc),
    refreshToken: dec(integration.refreshTokenEnc),
    expiresAtMs: Number(integration.expiresAtMs) || 0,
  };
}

export async function clearOutlookIntegration(uid) {
  await writeOutlookIntegration(uid, {
    connected: false,
    accessTokenEnc: '',
    refreshTokenEnc: '',
    expiresAtMs: 0,
    deltaLink: '',
    subscriptionId: '',
    subscriptionExpiresAtMs: 0,
    clientStateHash: '',
    pendingSignal: false,
    disconnectedAtMs: Date.now(),
  });
}

/* ─── Índice de suscripciones (webhook) ─── */

export async function saveSubscriptionIndex(subscriptionId, { uid, clientStateHash }) {
  if (!subscriptionId || !uid) return;
  const data = { uid, clientStateHash, updatedAtMs: Date.now() };
  if (!useAdmin()) {
    devAdapter.setDoc('outlookSubscriptions', subscriptionId, data);
    return;
  }
  await adminDB.collection('outlookSubscriptions').doc(subscriptionId).set(data, { merge: true });
}

export async function readSubscriptionIndex(subscriptionId) {
  if (!subscriptionId) return null;
  if (!useAdmin()) return devAdapter.getDoc('outlookSubscriptions', subscriptionId) || null;
  const snap = await adminDB.collection('outlookSubscriptions').doc(subscriptionId).get().catch(() => null);
  return snap?.exists ? snap.data() || null : null;
}

export async function deleteSubscriptionIndex(subscriptionId) {
  if (!subscriptionId) return;
  if (!useAdmin()) {
    devAdapter.deleteDoc('outlookSubscriptions', subscriptionId);
    return;
  }
  await adminDB.collection('outlookSubscriptions').doc(subscriptionId).delete().catch(() => {});
}

/* ─── Alertas ─── */

export async function saveOutlookAlerts(uid, alerts = []) {
  if (!uid || alerts.length === 0) return;
  if (!useAdmin()) {
    for (const a of alerts) devAdapter.setDoc(`outlookAlerts_${uid}`, a.id, { ...a, uid });
    return;
  }
  const col = adminDB.collection('users').doc(uid).collection('outlookAlerts');
  const batch = adminDB.batch();
  for (const a of alerts) batch.set(col.doc(a.id), { ...a, uid }, { merge: true });
  await batch.commit();
}

export async function listOutlookAlerts(uid, limit = MAX_ALERTS_READ) {
  if (!uid) return [];
  let items;
  if (!useAdmin()) {
    items = devAdapter.getCollectionArray(`outlookAlerts_${uid}`);
  } else {
    const snap = await adminDB
      .collection('users')
      .doc(uid)
      .collection('outlookAlerts')
      .orderBy('receivedAtMs', 'desc')
      .limit(limit)
      .get()
      .catch(() => null);
    items = snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  }
  return items
    .filter((a) => a && a.uid === uid)
    .sort((a, b) => (b.receivedAtMs || 0) - (a.receivedAtMs || 0))
    .slice(0, limit);
}

export async function updateOutlookAlert(uid, alertId, patch = {}) {
  if (!uid || !alertId) return null;
  const safeId = String(alertId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!safeId) return null;
  const data = { ...patch, updatedAtMs: Date.now() };
  if (!useAdmin()) {
    const existing = devAdapter.getDoc(`outlookAlerts_${uid}`, safeId);
    if (!existing) return null;
    const next = { ...existing, ...data };
    devAdapter.setDoc(`outlookAlerts_${uid}`, safeId, next);
    return next;
  }
  const ref = adminDB.collection('users').doc(uid).collection('outlookAlerts').doc(safeId);
  const snap = await ref.get().catch(() => null);
  if (!snap?.exists) return null;
  await ref.set(data, { merge: true });
  return { id: safeId, ...snap.data(), ...data };
}
