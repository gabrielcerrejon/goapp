/**
 * @file lib/ear/storage.js
 * Persistencia estrictamente aislada por UID para sesiones de escucha "Ear":
 *   users/{uid}/earSessions/{sessionId}
 */

import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import {
  buildEarTxtFilename,
  countWords,
  getEarDateStrMadrid,
} from '@/lib/ear/transcript';

const MAX_TRANSCRIPT_CHARS = 500_000;
const MAX_LIST_LIMIT = 150;

function useAdmin() {
  return !isDevMode() && isFirebaseAdminConfigured() && Boolean(adminDB);
}

function devCol(uid) {
  return `earSessions_${uid}`;
}

export async function createEarSession(uid, payload = {}) {
  if (!uid) throw new Error('Usuario no autenticado.');

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const id = `ear_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

  const facetId = String(payload.facetId || '').trim().slice(0, 100);
  const facetName = String(payload.facetName || '').trim().slice(0, 150);
  const elementId = String(payload.elementId || '').trim().slice(0, 100);
  const elementName = String(payload.elementName || '').trim().slice(0, 150);

  if (!facetId || !elementId) {
    throw new Error('Selecciona una faceta y una subfaceta antes de guardar la escucha.');
  }

  const concept = String(payload.concept || '').trim().slice(0, 180) || 'Sesión de clase';
  const transcript = String(payload.transcript || '').trim().slice(0, MAX_TRANSCRIPT_CHARS);
  const durationMs = Math.max(0, Math.min(12 * 3600 * 1000, Math.round(Number(payload.durationMs) || 0)));
  const rawDate = String(payload.date || '').slice(0, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getEarDateStrMadrid(new Date(nowMs));
  const wordCount = countWords(transcript);
  const transcriptPreview = transcript.slice(0, 260);
  const filename = buildEarTxtFilename({ date, facetName, elementName, concept });

  const record = {
    id,
    uid,
    facetId,
    facetName: facetName || 'Faceta',
    elementId,
    elementName: elementName || 'Subfaceta',
    concept,
    transcript,
    transcriptPreview,
    wordCount,
    durationMs,
    date,
    filename,
    startedAt: String(payload.startedAt || nowIso),
    endedAt: String(payload.endedAt || nowIso),
    createdAt: nowIso,
    createdAtMs: nowMs,
  };

  if (!useAdmin()) {
    devAdapter.setDoc(devCol(uid), id, record);
    return record;
  }

  await adminDB
    .collection('users')
    .doc(uid)
    .collection('earSessions')
    .doc(id)
    .set(record);

  return record;
}

export async function listEarSessions(uid, { limitCount = MAX_LIST_LIMIT } = {}) {
  if (!uid) return [];
  const safeLimit = Math.max(1, Math.min(MAX_LIST_LIMIT, Number(limitCount) || MAX_LIST_LIMIT));

  let rows = [];
  if (!useAdmin()) {
    rows = devAdapter.getCollectionArray(devCol(uid));
  } else {
    const snap = await adminDB
      .collection('users')
      .doc(uid)
      .collection('earSessions')
      .orderBy('createdAtMs', 'desc')
      .limit(safeLimit)
      .get()
      .catch(() => null);
    rows = snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  }

  return rows
    .filter((r) => r && r.uid === uid)
    .sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0))
    .slice(0, safeLimit);
}

export async function getEarSessionById(uid, sessionId) {
  if (!uid || !sessionId) return null;
  const safeId = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!safeId) return null;

  if (!useAdmin()) {
    const doc = devAdapter.getDoc(devCol(uid), safeId);
    return doc && doc.uid === uid ? doc : null;
  }

  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('earSessions')
    .doc(safeId)
    .get()
    .catch(() => null);
  if (!snap?.exists) return null;
  const data = { id: snap.id, ...snap.data() };
  return data.uid === uid ? data : null;
}

export async function deleteEarSession(uid, sessionId) {
  if (!uid || !sessionId) return false;
  const safeId = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!safeId) return false;

  if (!useAdmin()) {
    const existing = devAdapter.getDoc(devCol(uid), safeId);
    if (!existing || existing.uid !== uid) return false;
    devAdapter.deleteDoc(devCol(uid), safeId);
    return true;
  }

  const ref = adminDB.collection('users').doc(uid).collection('earSessions').doc(safeId);
  const snap = await ref.get().catch(() => null);
  if (!snap?.exists || snap.data()?.uid !== uid) return false;
  await ref.delete();
  return true;
}
