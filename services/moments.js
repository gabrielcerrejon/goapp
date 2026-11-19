import { db } from '@/lib/firebase/client';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export const MAX_MOMENTS_PER_MONTH = 15;
const MOMENTS_DOC_ID = '__moments_gallery__';
const DEV_MOMENTS_COL_PREFIX = 'moments_';

function getDevMomentsCol(uid) {
  return `${DEV_MOMENTS_COL_PREFIX}${uid}`;
}

function generateId() {
  return `moment_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Extrae el prefijo mensual YYYY-MM de una fecha ISO o Date.
 */
export function getMonthKey(dateInput) {
  if (!dateInput) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}/.test(dateInput)) {
    return dateInput.slice(0, 7);
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Escucha en tiempo real los momentos registrados por el usuario.
 */
export function getMomentsRealtime(uid, callback, onError) {
  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  if (isDevMode()) {
    const col = getDevMomentsCol(uid);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      items.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAtMs || 0) - (a.createdAtMs || 0));
      if (typeof callback === 'function') callback(items);
    };
    fetchAndCall();
    const unsub = devAdapter.subscribe(col, fetchAndCall);
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }

  if (!db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const galleryRef = doc(db, 'users', uid, 'facetas', MOMENTS_DOC_ID);
  const unsubscribe = onSnapshot(
    galleryRef,
    (snap) => {
      const data = snap.exists() ? snap.data() : null;
      const items = Array.isArray(data?.elements) ? [...data.elements] : [];
      items.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAtMs || 0) - (a.createdAtMs || 0));
      if (typeof callback === 'function') callback(items);
    },
    (error) => {
      console.warn('[Moments Service] onSnapshot error:', error.message);
      if (typeof onError === 'function') onError(error);
    }
  );

  return unsubscribe;
}

/**
 * Crea un nuevo momento validando el límite estricto de 15 momentos al mes.
 */
export async function createMoment(uid, momentData) {
  if (!uid) throw new Error('Usuario no autenticado.');

  const dateStr = momentData.date || new Date().toISOString().slice(0, 10);
  const monthKey = getMonthKey(dateStr);

  const newMoment = {
    id: generateId(),
    title: String(momentData.title || '').trim().slice(0, 120),
    description: String(momentData.description || '').trim().slice(0, 600),
    date: dateStr,
    monthKey,
    facetId: momentData.facetId || null,
    facetName: momentData.facetName || 'General',
    photoUrl: momentData.photoUrl || '',
    createdAtMs: Date.now(),
  };

  if (!newMoment.title) {
    throw new Error('El título de tu hazaña o momento es obligatorio.');
  }

  if (isDevMode()) {
    const col = getDevMomentsCol(uid);
    const existing = devAdapter.getCollectionArray(col);
    const monthCount = existing.filter((m) => (m.monthKey || getMonthKey(m.date)) === monthKey).length;
    if (monthCount >= MAX_MOMENTS_PER_MONTH) {
      throw new Error(`Límite mensual alcanzado: solo puedes guardar ${MAX_MOMENTS_PER_MONTH} momentos al mes.`);
    }
    devAdapter.setDoc(col, newMoment.id, newMoment);
    return newMoment;
  }

  const galleryRef = doc(db, 'users', uid, 'facetas', MOMENTS_DOC_ID);
  const snap = await getDoc(galleryRef);
  const currentElements = snap.exists() && Array.isArray(snap.data()?.elements) ? snap.data().elements : [];

  const monthCount = currentElements.filter((m) => (m.monthKey || getMonthKey(m.date)) === monthKey).length;
  if (monthCount >= MAX_MOMENTS_PER_MONTH) {
    throw new Error(`Límite mensual alcanzado: solo puedes guardar ${MAX_MOMENTS_PER_MONTH} momentos al mes.`);
  }

  const nextElements = [newMoment, ...currentElements].slice(0, 300);

  await setDoc(galleryRef, {
    name: MOMENTS_DOC_ID,
    description: 'Galería de Momentos y Hazañas',
    order: 9999,
    userId: uid,
    kind: 'moments',
    elements: nextElements,
    updatedAt: serverTimestamp(),
  });

  return newMoment;
}

/**
 * Elimina un momento de la galería (liberando un cupo en ese mes).
 */
export async function deleteMoment(uid, momentId) {
  if (!uid || !momentId) return;

  if (isDevMode()) {
    const col = getDevMomentsCol(uid);
    devAdapter.deleteDoc(col, momentId);
    return;
  }

  const galleryRef = doc(db, 'users', uid, 'facetas', MOMENTS_DOC_ID);
  const snap = await getDoc(galleryRef);
  if (!snap.exists()) return;

  const currentElements = Array.isArray(snap.data()?.elements) ? snap.data().elements : [];
  const nextElements = currentElements.filter((m) => m.id !== momentId);

  await setDoc(galleryRef, {
    name: MOMENTS_DOC_ID,
    description: 'Galería de Momentos y Hazañas',
    order: 9999,
    userId: uid,
    kind: 'moments',
    elements: nextElements,
    updatedAt: serverTimestamp(),
  });
}
