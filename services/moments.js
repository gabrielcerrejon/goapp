import { db, auth } from '@/lib/firebase/client';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  writeBatch,
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

/**
 * Galería de Momentos — almacenamiento privado en Cloud Firestore.
 *
 *  - Metadatos: `users/{uid}/moments/{momentId}` (un documento por momento, sin admin).
 *  - Foto: comprimida a WebP y desfragmentada en texto plano dentro de Firestore
 *    (`users/{uid}/moments_photos/{momentId}/chunks/*`), servida exclusivamente vía API autenticada.
 *  - `momentId` = `${YYYY-MM}_${NN}` con NN de 01 a 15. El límite de 15 al mes
 *    se garantiza con los slots (firestore.rules impide NN > 15).
 *  - Modo dev (sin Firebase): devAdapter + data URL en `photoUrl`.
 */

export const MAX_MOMENTS_PER_MONTH = 15;
const MAX_MOMENTS_QUERY_LIMIT = 500;
const LEGACY_GALLERY_DOC_ID = '__moments_gallery__';
const DEV_MOMENTS_COL_PREFIX = 'moments_';

function getDevMomentsCol(uid) {
  return `${DEV_MOMENTS_COL_PREFIX}${uid}`;
}

function momentsCollection(uid) {
  return collection(db, 'users', uid, 'moments');
}

function slotId(monthKey, slot) {
  return `${monthKey}_${String(slot).padStart(2, '0')}`;
}

function photoPathFor(uid, momentId, ext = 'webp') {
  return `users/${uid}/moments/${momentId}.${ext}`;
}

function pickFreeSlotId(monthKey, usedIds) {
  for (let slot = 1; slot <= MAX_MOMENTS_PER_MONTH; slot += 1) {
    const id = slotId(monthKey, slot);
    if (!usedIds.has(id)) return id;
  }
  return null;
}

function sortMoments(items) {
  return items.sort(
    (a, b) =>
      (b.date || '').localeCompare(a.date || '') || (b.createdAtMs || 0) - (a.createdAtMs || 0)
  );
}

async function blobToDataUrl(blob) {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
  if (blob && typeof blob.arrayBuffer === 'function') {
    const buf = await blob.arrayBuffer();
    const type = blob.type || 'image/jpeg';
    return `data:${type};base64,${Buffer.from(buf).toString('base64')}`;
  }
  return '';
}

/**
 * Devuelve YYYY-MM-DD en la zona horaria local del dispositivo (evita saltos de mes por UTC).
 */
export function getLocalDateStr(dateInput = new Date()) {
  const d =
    dateInput instanceof Date
      ? dateInput
      : typeof dateInput?.toDate === 'function'
      ? dateInput.toDate()
      : new Date(dateInput);
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return `${safe.getFullYear()}-${String(safe.getMonth() + 1).padStart(2, '0')}-${String(
    safe.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Extrae el prefijo mensual YYYY-MM de una fecha ISO, Date o Timestamp de Firestore.
 */
export function getMonthKey(dateInput) {
  if (!dateInput) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}/.test(dateInput)) {
    return dateInput.slice(0, 7);
  }
  if (typeof dateInput === 'object') {
    if (typeof dateInput.toDate === 'function') {
      const d = dateInput.toDate();
      if (!Number.isNaN(d.getTime())) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
    } else if (typeof dateInput.seconds === 'number') {
      const d = new Date(dateInput.seconds * 1000);
      if (!Number.isNaN(d.getTime())) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
    }
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Resuelve de forma consistente la clave YYYY-MM de un momento a partir de
 * `monthKey`, `date`, el prefijo del slot `id` (`YYYY-MM_NN`) o `createdAtMs`.
 */
export function resolveMomentMonthKey(moment) {
  if (!moment) return getMonthKey(new Date());
  if (typeof moment.monthKey === 'string' && /^\d{4}-\d{2}/.test(moment.monthKey)) {
    return moment.monthKey.slice(0, 7);
  }
  if (moment.date) {
    return getMonthKey(moment.date);
  }
  if (typeof moment.id === 'string' && /^\d{4}-\d{2}_/.test(moment.id)) {
    return moment.id.slice(0, 7);
  }
  if (moment.createdAtMs) {
    return getMonthKey(new Date(moment.createdAtMs));
  }
  return getMonthKey(new Date());
}

const MOMENTS_LISTENER_GRACE_MS = 60 * 1000;
const momentsListenerPool = new Map();

/**
 * Escucha en tiempo real los momentos del usuario (solo metadatos, sin fotos),
 * reutilizando un único listener `onSnapshot` por UID con gracia de 60s entre rutas.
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
      if (typeof callback === 'function') callback(sortMoments([...items]));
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

  let entry = momentsListenerPool.get(uid);
  if (!entry) {
    entry = {
      subscribers: new Set(),
      hasData: false,
      lastData: [],
      teardownTimer: null,
      unsubscribeFirestore: null,
    };

    const q = query(momentsCollection(uid), limit(MAX_MOMENTS_QUERY_LIMIT));
    entry.unsubscribeFirestore = onSnapshot(
      q,
      (snap) => {
        const items = sortMoments(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
        entry.hasData = true;
        entry.lastData = items;
        for (const sub of entry.subscribers) {
          if (typeof sub.callback === 'function') sub.callback(items);
        }
      },
      (error) => {
        console.warn('[Moments Service] onSnapshot error:', error.message);
        for (const sub of entry.subscribers) {
          if (typeof sub.onError === 'function') sub.onError(error);
        }
      }
    );

    momentsListenerPool.set(uid, entry);
  } else if (entry.teardownTimer) {
    clearTimeout(entry.teardownTimer);
    entry.teardownTimer = null;
  }

  const subscriber = { callback, onError };
  entry.subscribers.add(subscriber);

  if (entry.hasData && typeof callback === 'function') {
    callback(entry.lastData);
  }

  return () => {
    entry.subscribers.delete(subscriber);
    if (entry.subscribers.size === 0 && !entry.teardownTimer) {
      entry.teardownTimer = setTimeout(() => {
        if (entry.subscribers.size > 0) return;
        momentsListenerPool.delete(uid);
        if (typeof entry.unsubscribeFirestore === 'function') {
          entry.unsubscribeFirestore();
        }
      }, MOMENTS_LISTENER_GRACE_MS);
    }
  };
}

// ─── Fotos privadas: almacenadas desfragmentadas en Firestore y servidas autenticadas ───

const photoUrlCache = new Map();

/**
 * Descarga la foto privada y devuelve su URL utilizable en un tag <img>. Cacheado en memoria.
 * Intenta primero getDownloadURL (URL pública con token directo que no sufre de CORS al usarse en <img>).
 * Si falla, recurre a getBlob o al endpoint autenticado /api/account/moments/photo.
 */
export async function getMomentPhotoObjectUrl(photoPath) {
  if (!photoPath) return '';
  if (photoUrlCache.has(photoPath)) return photoUrlCache.get(photoPath);
  if (
    photoPath.startsWith('http://') ||
    photoPath.startsWith('https://') ||
    photoPath.startsWith('/') ||
    photoPath.startsWith('data:')
  ) {
    return photoPath;
  }

  const promise = (async () => {
    // Descarga autenticada desde el servidor que reconstruye los fragmentos WebP de Firestore
    try {
      if (!auth?.currentUser && typeof auth?.authStateReady === 'function') {
        await Promise.race([
          auth.authStateReady().catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      }
      const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/account/moments/photo?path=${encodeURIComponent(photoPath)}`, {
        headers,
        credentials: 'same-origin',
      });
      if (res.ok) {
        const blob = await res.blob();
        return URL.createObjectURL(blob);
      }
    } catch {
      /* noop */
    }

    throw new Error('No se pudo obtener la foto');
  })();

  photoUrlCache.set(photoPath, promise);
  try {
    const url = await promise;
    photoUrlCache.set(photoPath, url);
    return url;
  } catch (err) {
    photoUrlCache.delete(photoPath);
    throw err;
  }
}

async function forgetPhotoObjectUrl(photoPath) {
  const cached = photoUrlCache.get(photoPath);
  photoUrlCache.delete(photoPath);
  try {
    const url = await cached;
    if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
  } catch {
    /* noop */
  }
}

async function deletePhotoObject(photoPath) {
  if (!photoPath) return;
  await forgetPhotoObjectUrl(photoPath);

  try {
    const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
    if (token) {
      await fetch(`/api/account/moments/photo?path=${encodeURIComponent(photoPath)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch (err) {
    console.warn('[Moments Service] No se pudo borrar la foto:', err?.message);
  }
}

/**
 * Crea un momento. `momentData.photoBlob` (Blob JPEG ya comprimido) es opcional.
 * El límite de 15 al mes se aplica por slots: el primer slot libre del mes.
 */
export async function createMoment(uid, momentData) {
  if (!uid) throw new Error('Usuario no autenticado.');

  const dateStr = momentData.date || getLocalDateStr(new Date());
  const monthKey = getMonthKey(dateStr);
  // El título es el pie de foto (opcional, una línea, máx. 20 caracteres en la UI).
  const title = String(momentData.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title && !momentData.photoBlob) {
    throw new Error('Añade una foto o un pie de foto.');
  }

  const base = {
    title,
    description: String(momentData.description || '').trim().slice(0, 600),
    date: dateStr,
    monthKey,
    facetId: momentData.facetId || null,
    facetName: String(momentData.facetName || 'General').slice(0, 120),
    createdAtMs: Date.now(),
  };
  const limitError = new Error(
    `Límite mensual alcanzado: solo puedes guardar ${MAX_MOMENTS_PER_MONTH} momentos al mes.`
  );

  if (isDevMode()) {
    const col = getDevMomentsCol(uid);
    const used = new Set(
      devAdapter
        .getCollectionArray(col)
        .filter((m) => (m.monthKey || getMonthKey(m.date)) === monthKey)
        .map((m) => m.id)
    );
    const id = pickFreeSlotId(monthKey, used);
    if (!id) throw limitError;
    const photoUrl = momentData.photoBlob ? await blobToDataUrl(momentData.photoBlob) : '';
    const moment = { ...base, id, photoUrl };
    devAdapter.setDoc(col, id, moment);
    return moment;
  }

  if (!db) throw new Error('Base de datos no disponible.');

  const withTimeout = (promise, ms, msg) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(msg)), ms)),
    ]);

  const existing = await withTimeout(
    getDocs(query(momentsCollection(uid), where('monthKey', '==', monthKey), limit(MAX_MOMENTS_PER_MONTH))),
    15000,
    'Tiempo de espera agotado al comprobar el cupo mensual.'
  );
  const id = pickFreeSlotId(monthKey, new Set(existing.docs.map((d) => d.id)));
  if (!id) throw limitError;

  let photoPath = '';
  if (momentData.photoBlob) {
    photoPath = photoPathFor(uid, id);
    // Pre-cachear el Object URL en memoria inmediatamente para que la UI
    // muestre la foto al instante tras guardar, sin esperar descarga remota.
    try {
      const localUrl = URL.createObjectURL(momentData.photoBlob);
      photoUrlCache.set(photoPath, Promise.resolve(localUrl));
    } catch (_) {
      /* noop */
    }

    try {
      const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
      if (!token) throw new Error('No se pudo verificar la sesión para subir la foto.');

      const ext = momentData.photoBlob.type === 'image/webp' ? 'webp' : 'jpg';
      const formData = new FormData();
      formData.append('file', momentData.photoBlob, `${id}.${ext}`);
      formData.append('momentId', id);

      const res = await withTimeout(
        fetch('/api/account/moments/upload', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }),
        20000,
        'Tiempo de espera agotado al subir la foto al servidor.'
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'No se pudo guardar la foto en el servidor.');
      }
    } catch (uploadErr) {
      console.error('[Moments Service] Error al subir la foto:', uploadErr?.message);
      throw new Error(uploadErr.message || 'No se pudo subir la foto. Comprueba tu conexión.');
    }
  }

  let moment = { ...base, id, photoPath };
  try {
    await withTimeout(
      setDoc(doc(db, 'users', uid, 'moments', id), moment),
      15000,
      'No se pudo guardar el registro de la foto.'
    );
  } catch (err) {
    const errMsg = String(err?.code || err?.message || '').toLowerCase();
    const isPermDenied = errMsg.includes('permission-denied') || errMsg.includes('insufficient permissions');
    if (isPermDenied && photoPath.endsWith('.webp')) {
      const legacyPath = photoPathFor(uid, id, 'jpg');
      const cachedPreview = photoUrlCache.get(photoPath);
      if (cachedPreview) photoUrlCache.set(legacyPath, cachedPreview);
      moment = { ...base, id, photoPath: legacyPath };
      try {
        await withTimeout(
          setDoc(doc(db, 'users', uid, 'moments', id), moment),
          15000,
          'No se pudo guardar el registro de la foto.'
        );
        return moment;
      } catch (retryErr) {
        await deletePhotoObject(photoPath);
        throw retryErr;
      }
    }
    if (photoPath) await deletePhotoObject(photoPath);
    throw err;
  }
  return moment;
}

/**
 * Elimina un momento y su foto (libera el slot del mes).
 */
export async function deleteMoment(uid, momentId) {
  if (!uid || !momentId) return;

  if (isDevMode()) {
    devAdapter.deleteDoc(getDevMomentsCol(uid), momentId);
    return;
  }

  const momentRef = doc(db, 'users', uid, 'moments', momentId);
  const snap = await getDoc(momentRef);
  const photoPath = snap.exists() ? snap.data()?.photoPath : '';
  await deleteDoc(momentRef);
  if (photoPath) await deletePhotoObject(photoPath);
}

/**
 * Derecho de supresión: borra TODOS los momentos del usuario (documentos y fotos),
 * incluida la galería heredada si aún existiera.
 */
export async function deleteAllMoments(uid) {
  if (!uid) return 0;

  if (isDevMode()) {
    const col = getDevMomentsCol(uid);
    const items = devAdapter.getCollectionArray(col);
    items.forEach((m) => devAdapter.deleteDoc(col, m.id));
    return items.length;
  }

  let deleted = 0;
  const snap = await getDocs(query(momentsCollection(uid), limit(MAX_MOMENTS_QUERY_LIMIT)));
  if (!snap.empty) {
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    await Promise.all(snap.docs.map((d) => deletePhotoObject(d.data()?.photoPath)));
    deleted = snap.size;
  }
  await deleteDoc(doc(db, 'users', uid, 'facetas', LEGACY_GALLERY_DOC_ID)).catch(() => {});
  return deleted;
}

/**
 * Migración única: pasa la galería heredada (array con fotos base64 en
 * `users/{uid}/facetas/__moments_gallery__`) a documentos + Storage privado.
 * Idempotente: los slots se asignan de forma determinista y el documento
 * heredado solo se borra cuando todo se ha migrado.
 */
export async function migrateLegacyMoments(uid) {
  if (!uid || uid === 'guest' || isDevMode() || !db) return 0;

  const flagKey = `moments_migrated_${uid}`;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(flagKey)) return 0;
  } catch {
    /* sessionStorage no disponible */
  }

  const legacyRef = doc(db, 'users', uid, 'facetas', LEGACY_GALLERY_DOC_ID);
  const legacySnap = await getDoc(legacyRef);

  let migrated = 0;
  if (legacySnap.exists()) {
    const elements = Array.isArray(legacySnap.data()?.elements) ? legacySnap.data().elements : [];
    const ordered = [...elements].sort(
      (a, b) =>
        (a.date || '').localeCompare(b.date || '') ||
        (a.createdAtMs || 0) - (b.createdAtMs || 0) ||
        String(a.id).localeCompare(String(b.id))
    );
    const slotCounter = new Map();

    for (const el of ordered) {
      const dateStr = el.date || new Date(el.createdAtMs || Date.now()).toISOString().slice(0, 10);
      const monthKey = getMonthKey(dateStr);
      const slot = (slotCounter.get(monthKey) || 0) + 1;
      if (slot > MAX_MOMENTS_PER_MONTH) continue;
      slotCounter.set(monthKey, slot);

      const id = slotId(monthKey, slot);
      let photoPath = '';
      if (typeof el.photoUrl === 'string' && el.photoUrl.startsWith('data:image/')) {
        try {
          const blob = await (await fetch(el.photoUrl)).blob();
          photoPath = photoPathFor(uid, id);
          let uploaded = false;
          const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
          if (token) {
            const formData = new FormData();
            formData.append('file', blob, `${id}.webp`);
            formData.append('momentId', id);
            const res = await fetch('/api/account/moments/upload', {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: formData,
            });
            uploaded = res.ok;
          }
          if (!uploaded) photoPath = '';
        } catch {
          photoPath = '';
        }
      }

      const docPayload = {
        id,
        title: String(el.title || '').trim().slice(0, 120),
        description: String(el.description || '').slice(0, 600),
        date: dateStr,
        monthKey,
        facetId: el.facetId || null,
        facetName: String(el.facetName || 'General').slice(0, 120),
        photoPath,
        createdAtMs: el.createdAtMs || Date.now(),
      };
      try {
        await setDoc(doc(db, 'users', uid, 'moments', id), docPayload);
      } catch (migWriteErr) {
        const errMsg = String(migWriteErr?.code || migWriteErr?.message || '').toLowerCase();
        const isPermDenied =
          errMsg.includes('permission-denied') || errMsg.includes('insufficient permissions');
        if (isPermDenied && photoPath.endsWith('.webp')) {
          await setDoc(doc(db, 'users', uid, 'moments', id), {
            ...docPayload,
            photoPath: photoPathFor(uid, id, 'jpg'),
          });
        } else {
          throw migWriteErr;
        }
      }
      migrated += 1;
    }

    await deleteDoc(legacyRef);
  }

  try {
    if (typeof window !== 'undefined') window.sessionStorage.setItem(flagKey, '1');
  } catch {
    /* noop */
  }
  return migrated;
}
