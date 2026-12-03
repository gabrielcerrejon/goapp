import { auth, db } from '@/lib/firebase/client';
import { 
  collection, 
  query, 
  where,
  limit, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  writeBatch,
  onSnapshot, 
  orderBy, 
  serverTimestamp 
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import {
  computeNextSubfacetStats,
  computeTareSubfacetStats,
  computeUpdateSubfacetTargetHours,
  normalizeLockInTargetHours,
} from '@/lib/lockin/stats';
import { sanitizeFacetColorInput } from '@/lib/facets/colors';
import { sanitizeFacetImageData } from '@/lib/facets/media';
import {
  applyLockInDurationTickets,
  applyTicketDeltaToElement,
  TICKET_SOURCES,
} from '@/lib/facets/tickets';

export { isDevMode };

export const DEV_FACET_COLLECTION_PREFIX = 'facetas_';

export function getDevFacetCol(uid) {
  return `${DEV_FACET_COLLECTION_PREFIX}${uid}`;
}

function generateId(prefix = 'facet') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function notifyFacetsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('facetas_updated'));
  }
}

function isPermissionDeniedError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission_denied')
  );
}

async function callFacetsServerApi(method, payload = null) {
  const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
  if (!currentUser || typeof currentUser.getIdToken !== 'function') {
    throw new Error('Debes iniciar sesión para gestionar tus dimensiones.');
  }
  const token = await currentUser.getIdToken();
  const res = await fetch('/api/account/facets', {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    cache: 'no-store',
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || 'No se pudo completar la operación en dimensiones.');
  }
  return json;
}

const LISTENER_TEARDOWN_GRACE_MS = 60 * 1000;
const facetsListenerPool = new Map();

/**
/**
 * Sanitiza objetos planos para Firestore eliminando cualquier valor `undefined`.
 */
function sanitizePlainObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      clean[String(k).slice(0, 50)] = typeof v === 'object' ? JSON.stringify(v).slice(0, 500) : v;
    }
  }
  return clean;
}

/**
 * Normaliza y sanitiza un elemento de faceta asegurando que no existan valores `undefined`
 * que rompan updateDoc en Firestore ni violen los tipos esperados por la regla de seguridad.
 */
function sanitizeElement(el, fallbackId = null) {
  const now = new Date().toISOString();
  const base = {
    id: String(el?.id || fallbackId || generateId('elem')).slice(0, 100),
    name: String(el?.name || '').trim().slice(0, 150),
    photo: el?.photo ? String(el.photo).trim().slice(0, 2048) : '',
    level: Math.max(1, Math.min(100, Number(el?.level) || 1)),
    characteristics: (el?.characteristics && typeof el.characteristics === 'object' && !Array.isArray(el.characteristics))
      ? sanitizePlainObject(el.characteristics)
      : {},
    notes: el?.notes ? String(el.notes).trim().slice(0, 1000) : '',
    createdAt: el?.createdAt || now,
    updatedAt: now,
  };

  if (el?.lockInStats && typeof el.lockInStats === 'object') {
    base.lockInStats = sanitizePlainObject(el.lockInStats);
  }
  if (Array.isArray(el?.lockInSessions)) {
    base.lockInSessions = el.lockInSessions.slice(0, 25);
  }
  if (el?.lockInTare && typeof el.lockInTare === 'object') {
    const normalizedHours = normalizeLockInTargetHours(el.lockInTare.targetHours);
    base.lockInTare = {
      taredAt: el.lockInTare.taredAt ? String(el.lockInTare.taredAt).slice(0, 64) : '',
      previousTotalMs: Math.max(0, Math.round(Number(el.lockInTare.previousTotalMs) || 0)),
      lifetimeMs: Math.max(0, Math.round(Number(el.lockInTare.lifetimeMs) || 0)),
      targetHours: normalizedHours,
      targetMs: normalizedHours
        ? Math.round(normalizedHours * 3_600_000)
        : Math.max(0, Math.round(Number(el.lockInTare.targetMs) || 0)),
    };
  }
  if (Number.isFinite(Number(el?.tickets))) {
    base.tickets = Math.max(0, Math.round(Number(el.tickets)));
  }
  if (Number.isFinite(Number(el?.totalTicketsEarned))) {
    base.totalTicketsEarned = Math.max(0, Math.round(Number(el.totalTicketsEarned)));
  }
  if (Number.isFinite(Number(el?.lockInCreditMs))) {
    base.lockInCreditMs = Math.max(0, Math.round(Number(el.lockInCreditMs)));
  }
  if (el?.ticketTargets && typeof el.ticketTargets === 'object') {
    base.ticketTargets = sanitizePlainObject(el.ticketTargets);
  }
  if (Array.isArray(el?.ticketHistory)) {
    base.ticketHistory = el.ticketHistory.slice(0, 120);
  }

  return base;
}

/**
 * Sincroniza en segundo plano las tareas del usuario cuando se actualiza el nombre de un elemento
 * para que las tareas que dependen de él queden correctamente establecidas.
 */
async function syncTasksWithElement(uid, facetId, facetName, elementId, newElementName) {
  if (!uid || !elementId) return;
  try {
    if (isDevMode()) {
      const col = `tasks_${uid}`;
      const allTasks = devAdapter.getCollectionArray(col);
      let changed = false;
      allTasks.forEach((t) => {
        if (t.elementId === elementId) {
          t.elementName = newElementName;
          if (facetName && !t.facetName) t.facetName = facetName;
          devAdapter.setDoc(col, t.id, t);
          changed = true;
        }
      });
      if (changed && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tasks_updated'));
      }
      return;
    }
    if (!db) return;
    const tasksRef = collection(db, 'users', uid, 'tasks');
    const q = query(tasksRef, where('elementId', '==', elementId), limit(50));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => {
        const patch = { elementName: newElementName, updatedAt: serverTimestamp() };
        if (facetName && !d.data()?.facetName) patch.facetName = facetName;
        batch.update(d.ref, patch);
      });
      await batch.commit();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tasks_updated'));
      }
    }
  } catch (err) {
    console.warn('[Facets Service] Error sincronizando tareas con elemento:', err.message);
  }
}

/**
 * Sincroniza en segundo plano las tareas del usuario cuando se actualiza el nombre de una faceta.
 */
async function syncTasksWithFacet(uid, facetId, newFacetName) {
  if (!uid || !facetId || !newFacetName) return;
  try {
    if (isDevMode()) {
      const col = `tasks_${uid}`;
      const allTasks = devAdapter.getCollectionArray(col);
      let changed = false;
      allTasks.forEach((t) => {
        if (t.facetId === facetId) {
          t.facetName = newFacetName;
          devAdapter.setDoc(col, t.id, t);
          changed = true;
        }
      });
      if (changed && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tasks_updated'));
      }
      return;
    }
    if (!db) return;
    const tasksRef = collection(db, 'users', uid, 'tasks');
    const q = query(tasksRef, where('facetId', '==', facetId), limit(50));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => {
        batch.update(d.ref, { facetName: newFacetName, updatedAt: serverTimestamp() });
      });
      await batch.commit();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tasks_updated'));
      }
    }
  } catch (err) {
    console.warn('[Facets Service] Error sincronizando tareas con faceta:', err.message);
  }
}

/**
 * Escucha en tiempo real las facetas del usuario usando un listener compartido por UID.
 * Evita duplicar `onSnapshot` cuando varios componentes montan `useFacets` o al navegar entre vistas.
 * Cumple con FIRESTORE_STANDARDS.md:
 * - Query acotada con limit()
 * - Desuscripción limpia obligatoria (con gracia de 60s para reutilización entre rutas)
 * - Dual-mode (devAdapter para modo local, Firestore para producción)
 */
export function getFacetsRealtime(uid, callback, onError, limitCount = 50) {
  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const boundedLimit = Math.min(Math.max(1, limitCount), 50);

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      if (typeof callback === 'function') {
        callback(items.slice(0, boundedLimit));
      }
    };
    fetchAndCall();
    const unsubAdapter = devAdapter.subscribe(col, fetchAndCall);
    return () => {
      if (typeof unsubAdapter === 'function') unsubAdapter();
    };
  }

  if (!db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const poolKey = `${uid}:${boundedLimit}`;
  let entry = facetsListenerPool.get(poolKey);

  if (!entry) {
    entry = {
      subscribers: new Set(),
      hasData: false,
      lastData: [],
      usingApiFallback: false,
      teardownTimer: null,
      unsubscribeFirestore: null,
      handleUpdatedEvent: null,
    };

    const broadcast = (list) => {
      entry.hasData = true;
      entry.lastData = list;
      for (const sub of entry.subscribers) {
        if (typeof sub.callback === 'function') sub.callback(list);
      }
    };

    const broadcastError = (err) => {
      for (const sub of entry.subscribers) {
        if (typeof sub.onError === 'function') sub.onError(err);
      }
    };

    const fetchViaServerApi = () => {
      callFacetsServerApi('GET')
        .then((json) => {
          if (!facetsListenerPool.has(poolKey)) return;
          const list = Array.isArray(json.facets) ? json.facets.slice(0, boundedLimit) : [];
          broadcast(list);
        })
        .catch((apiErr) => {
          broadcastError(apiErr);
        });
    };

    entry.handleUpdatedEvent = () => {
      if (entry.usingApiFallback && entry.subscribers.size > 0) {
        fetchViaServerApi();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('facetas_updated', entry.handleUpdatedEvent);
    }

    const facetsColRef = collection(db, 'users', uid, 'facetas');
    const q = query(facetsColRef, orderBy('order', 'asc'), limit(boundedLimit));

    entry.unsubscribeFirestore = onSnapshot(
      q,
      (snapshot) => {
        const facets = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        broadcast(facets);
      },
      (error) => {
        console.warn('[Facets Service] onSnapshot error:', error.message);
        if (isPermissionDeniedError(error)) {
          entry.usingApiFallback = true;
          fetchViaServerApi();
          return;
        }
        // Fallback a getDocs sin orderBy si falta índice compuesto
        if (error?.code === 'failed-precondition' || String(error?.message).includes('index')) {
          const fallbackQ = query(facetsColRef, limit(boundedLimit));
          getDocs(fallbackQ)
            .then((fallbackSnap) => {
              const fallbackList = fallbackSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
              fallbackList.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
              broadcast(fallbackList);
            })
            .catch((e) => {
              if (isPermissionDeniedError(e)) {
                entry.usingApiFallback = true;
                fetchViaServerApi();
              } else {
                broadcastError(e);
              }
            });
        } else {
          broadcastError(error);
        }
      }
    );

    facetsListenerPool.set(poolKey, entry);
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
        facetsListenerPool.delete(poolKey);
        if (typeof window !== 'undefined' && entry.handleUpdatedEvent) {
          window.removeEventListener('facetas_updated', entry.handleUpdatedEvent);
        }
        if (typeof entry.unsubscribeFirestore === 'function') {
          entry.unsubscribeFirestore();
        }
      }, LISTENER_TEARDOWN_GRACE_MS);
    }
  };
}

/**
 * Consulta puntual de facetas del usuario
 */
export async function getUserFacets(uid, limitCount = 50) {
  if (!uid || uid === 'guest') return [];
  const boundedLimit = Math.min(Math.max(1, limitCount), 50);

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const items = devAdapter.getCollectionArray(col);
    items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return items.slice(0, boundedLimit);
  }

  if (!db) return [];

  // Reutilizar caché activa del listener compartido si ya está hidratada (0 lecturas)
  const shared = facetsListenerPool.get(`${uid}:${boundedLimit}`) || facetsListenerPool.get(`${uid}:50`);
  if (shared?.hasData) {
    return shared.lastData.slice(0, boundedLimit);
  }

  try {
    const facetsColRef = collection(db, 'users', uid, 'facetas');
    const q = query(facetsColRef, limit(boundedLimit));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return list;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callFacetsServerApi('GET');
      return Array.isArray(json.facets) ? json.facets.slice(0, boundedLimit) : [];
    }
    throw err;
  }
}

/**
 * Crea una nueva Faceta para el usuario (ej: "Universidad", "Negocios", "Gimnasio")
 */
export async function createFacet(
  uid,
  { name, description = '', order = 0, elements = [], colorId = '', colorHex = '', photo = '' }
) {
  if (!uid || !name) throw new Error('UserId and Name are required to create a Facet.');

  const facetId = generateId('facet');
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const safeColor = sanitizeFacetColorInput({ colorId, colorHex });
  const safePhoto = sanitizeFacetImageData(photo);

  const facetDoc = {
    id: facetId,
    userId: uid,
    name: name.trim(),
    description: description ? description.trim() : '',
    order: Number(order) || 0,
    ...(safeColor.colorId ? { colorId: safeColor.colorId } : {}),
    ...(safeColor.colorHex ? { colorHex: safeColor.colorHex } : {}),
    ...(safePhoto ? { photo: safePhoto } : {}),
    elements: Array.isArray(elements) ? elements : [],
    createdAt: now,
    updatedAt: now,
    updatedAtMs: nowMs,
  };

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    devAdapter.setDoc(col, facetId, facetDoc);
    notifyFacetsUpdated();
    return facetDoc;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    await setDoc(docRef, {
      ...facetDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedAtMs: nowMs,
    });
    notifyFacetsUpdated();
    return facetDoc;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callFacetsServerApi('POST', {
        action: 'create_facet',
        id: facetId,
        name: facetDoc.name,
        description: facetDoc.description,
        order: facetDoc.order,
        colorId: facetDoc.colorId || '',
        colorHex: facetDoc.colorHex || '',
        photo: facetDoc.photo || '',
        elements: facetDoc.elements,
      });
      notifyFacetsUpdated();
      return json.facet || facetDoc;
    }
    throw err;
  }
}

/**
 * Actualiza los metadatos de una Faceta (nombre, descripción, orden, color, imagen)
 */
export async function updateFacet(uid, facetId, updateData) {
  if (!uid || !facetId) throw new Error('UserId and FacetId are required.');

  const nowMs = Date.now();
  const cleanUpdate = {};
  if ('name' in updateData && updateData.name) {
    cleanUpdate.name = String(updateData.name).trim().slice(0, 150);
  }
  if ('description' in updateData) {
    cleanUpdate.description = String(updateData.description || '').trim().slice(0, 1000);
  }
  if ('order' in updateData) {
    cleanUpdate.order = Number(updateData.order) || 0;
  }
  if ('colorId' in updateData || 'colorHex' in updateData) {
    const safeColor = sanitizeFacetColorInput({
      colorId: updateData.colorId,
      colorHex: updateData.colorHex,
    });
    cleanUpdate.colorId = safeColor.colorId;
    cleanUpdate.colorHex = safeColor.colorHex;
  }
  if ('photo' in updateData) {
    cleanUpdate.photo = sanitizeFacetImageData(updateData.photo);
  }
  cleanUpdate.updatedAt = new Date(nowMs).toISOString();
  cleanUpdate.updatedAtMs = nowMs;

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const existing = devAdapter.getDoc(col, facetId);
    if (!existing) throw new Error(`Facet ${facetId} not found.`);
    const updated = { ...existing, ...cleanUpdate };
    devAdapter.setDoc(col, facetId, updated);
    notifyFacetsUpdated();
    if (cleanUpdate.name) {
      syncTasksWithFacet(uid, facetId, cleanUpdate.name).catch(() => {});
    }
    return updated;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  const docRef = doc(db, 'users', uid, 'facetas', facetId);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error(`Facet ${facetId} not found.`);
    const data = snap.data();

    const payload = {
      ...cleanUpdate,
      updatedAt: serverTimestamp(),
      updatedAtMs: nowMs,
    };
    if (data.userId !== uid) {
      payload.userId = uid;
    }

    await updateDoc(docRef, payload);
    notifyFacetsUpdated();
    if (cleanUpdate.name) {
      syncTasksWithFacet(uid, facetId, cleanUpdate.name).catch(() => {});
    }
    return { id: facetId, ...cleanUpdate };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callFacetsServerApi('PUT', {
        action: 'update_facet',
        facetId,
        updateData: cleanUpdate,
      });
      notifyFacetsUpdated();
      if (cleanUpdate.name) {
        syncTasksWithFacet(uid, facetId, cleanUpdate.name).catch(() => {});
      }
      return json.facet || { id: facetId, ...cleanUpdate };
    }
    throw err;
  }
}

/**
 * Elimina una Faceta del usuario
 */
export async function deleteFacet(uid, facetId) {
  if (!uid || !facetId) throw new Error('UserId and FacetId are required.');

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const res = devAdapter.deleteDoc(col, facetId);
    notifyFacetsUpdated();
    return res;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    await deleteDoc(docRef);
    notifyFacetsUpdated();
    return true;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      await callFacetsServerApi('DELETE', { facetId });
      notifyFacetsUpdated();
      return true;
    }
    throw err;
  }
}

/**
 * Añade un elemento al array de elementos de una Faceta
 * Cada elemento contiene: id, name, photo, level, characteristics, notes, createdAt, updatedAt
 */
export async function addElementToFacet(uid, facetId, elementData) {
  if (!uid || !facetId || !elementData?.name) {
    throw new Error('UserId, FacetId, and Element Name are required.');
  }

  const elementId = generateId('elem');
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  const newElement = sanitizeElement({
    id: elementId,
    name: elementData.name,
    photo: elementData.photo,
    level: elementData.level,
    characteristics: elementData.characteristics,
    notes: elementData.notes,
    createdAt: now,
    updatedAt: now,
  }, elementId);

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const facet = devAdapter.getDoc(col, facetId);
    if (!facet) throw new Error(`Facet ${facetId} not found.`);
    const elements = Array.isArray(facet.elements) ? [...facet.elements, newElement] : [newElement];
    const updatedFacet = { ...facet, elements, updatedAt: now, updatedAtMs: nowMs };
    devAdapter.setDoc(col, facetId, updatedFacet);
    notifyFacetsUpdated();
    return newElement;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error(`Facet ${facetId} not found.`);
    const data = snap.data();
    const currentElements = (Array.isArray(data.elements) ? data.elements : []).map((el) => sanitizeElement(el, el.id));
    const nextElements = [...currentElements, newElement];

    const updatePayload = {
      elements: nextElements,
      updatedAt: serverTimestamp(),
      updatedAtMs: nowMs,
    };
    if (data.userId !== uid) {
      updatePayload.userId = uid;
    }

    await updateDoc(docRef, updatePayload);
    notifyFacetsUpdated();
    return newElement;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callFacetsServerApi('POST', {
        action: 'add_element',
        facetId,
        elementData: newElement,
      });
      notifyFacetsUpdated();
      return json.element || newElement;
    }
    throw err;
  }
}

/**
 * Actualiza un elemento específico dentro del array de una Faceta
 */
export async function updateElementInFacet(uid, facetId, elementId, updatedFields) {
  if (!uid || !facetId || !elementId) {
    throw new Error('UserId, FacetId, and ElementId are required.');
  }

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const facet = devAdapter.getDoc(col, facetId);
    if (!facet) throw new Error(`Facet ${facetId} not found.`);
    const elements = Array.isArray(facet.elements) ? [...facet.elements] : [];
    const idx = elements.findIndex((el) => el.id === elementId);
    if (idx === -1) throw new Error(`Element ${elementId} not found in facet.`);

    const existing = elements[idx];
    const merged = sanitizeElement({
      ...existing,
      ...updatedFields,
      id: elementId,
      updatedAt: now,
    }, elementId);
    elements[idx] = merged;

    const updatedFacet = { ...facet, elements, updatedAt: now, updatedAtMs: nowMs };
    devAdapter.setDoc(col, facetId, updatedFacet);
    notifyFacetsUpdated();

    syncTasksWithElement(uid, facetId, facet.name, elementId, merged.name).catch(() => {});
    return merged;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error(`Facet ${facetId} not found.`);
    const data = snap.data();
    const rawElements = Array.isArray(data.elements) ? [...data.elements] : [];
    const idx = rawElements.findIndex((el) => el.id === elementId);
    if (idx === -1) throw new Error(`Element ${elementId} not found in facet.`);

    const existing = rawElements[idx];
    const merged = sanitizeElement({
      ...existing,
      ...updatedFields,
      id: elementId,
      updatedAt: now,
    }, elementId);

    // Sanitizar todos los elementos para eliminar cualquier undefined que bloquee updateDoc
    const sanitizedElements = rawElements.map((el, i) => i === idx ? merged : sanitizeElement(el, el.id));

    const updatePayload = {
      elements: sanitizedElements,
      updatedAt: serverTimestamp(),
      updatedAtMs: nowMs,
    };
    if (data.userId !== uid) {
      updatePayload.userId = uid;
    }

    await updateDoc(docRef, updatePayload);
    notifyFacetsUpdated();

    syncTasksWithElement(uid, facetId, data.name, elementId, merged.name).catch(() => {});
    return merged;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callFacetsServerApi('PUT', {
        action: 'update_element',
        facetId,
        elementId,
        updatedFields,
      });
      notifyFacetsUpdated();
      return json.element || { id: elementId, ...updatedFields };
    }
    throw err;
  }
}

/**
 * Elimina un elemento del array de una Faceta
 */
export async function removeElementFromFacet(uid, facetId, elementId) {
  if (!uid || !facetId || !elementId) {
    throw new Error('UserId, FacetId, and ElementId are required.');
  }

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const facet = devAdapter.getDoc(col, facetId);
    if (!facet) throw new Error(`Facet ${facetId} not found.`);
    const elements = (facet.elements || []).filter((el) => el.id !== elementId);
    const updatedFacet = { ...facet, elements, updatedAt: now, updatedAtMs: nowMs };
    devAdapter.setDoc(col, facetId, updatedFacet);
    notifyFacetsUpdated();
    return true;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error(`Facet ${facetId} not found.`);
    const data = snap.data();
    const elements = (data.elements || [])
      .filter((el) => el.id !== elementId)
      .map((el) => sanitizeElement(el, el.id));

    const updatePayload = {
      elements,
      updatedAt: serverTimestamp(),
      updatedAtMs: nowMs,
    };
    if (data.userId !== uid) {
      updatePayload.userId = uid;
    }

    await updateDoc(docRef, updatePayload);
    notifyFacetsUpdated();
    return true;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      await callFacetsServerApi('DELETE', { facetId, elementId });
      notifyFacetsUpdated();
      return true;
    }
    throw err;
  }
}

// Aliases en español para máxima compatibilidad
export const getFacetasRealtime = getFacetsRealtime;
export const createFaceta = createFacet;
export const updateFaceta = updateFacet;
export const deleteFaceta = deleteFacet;

async function readSubfacetElement(uid, facetId, elementId) {
  if (isDevMode()) {
    const facet = devAdapter.getDoc(getDevFacetCol(uid), facetId);
    const elems = Array.isArray(facet?.elements) ? facet.elements : [];
    return {
      facetData: facet || null,
      element: elems.find((e) => e.id === elementId) || null,
    };
  }
  const shared = facetsListenerPool.get(`${uid}:50`);
  if (shared?.hasData) {
    const foundFacet = shared.lastData.find((f) => f.id === facetId);
    if (foundFacet) {
      const elems = Array.isArray(foundFacet.elements) ? foundFacet.elements : [];
      return {
        facetData: foundFacet,
        element: elems.find((e) => e.id === elementId) || null,
      };
    }
  }
  if (db) {
    const snap = await getDoc(doc(db, 'users', uid, 'facetas', facetId));
    if (snap.exists()) {
      const facetData = { id: snap.id, ...snap.data() };
      const elems = Array.isArray(facetData.elements) ? facetData.elements : [];
      return {
        facetData,
        element: elems.find((e) => e.id === elementId) || null,
      };
    }
  }
  return { facetData: null, element: null };
}

/**
 * Añade manualmente ticket(s) a una subfaceta con concepto y fecha en su historial.
 */
export async function addManualTicketToSubfacet(
  uid,
  facetId,
  elementId,
  { concept = '', tickets = 1 } = {}
) {
  if (!uid || !facetId || !elementId) {
    throw new Error('Se requiere una faceta y subfaceta válidas.');
  }
  const { element } = await readSubfacetElement(uid, facetId, elementId);
  if (!element) {
    throw new Error('Subfaceta no encontrada.');
  }
  const delta = Math.max(-50, Math.min(50, Math.round(Number(tickets) || 1)));
  if (delta === 0) return { element, ticketResult: null };

  const ticketResult = applyTicketDeltaToElement(element, {
    deltaTickets: delta,
    source: TICKET_SOURCES.MANUAL,
    concept: String(concept || '').trim() || 'Aporte manual',
  });

  const updated = await updateElementInFacet(uid, facetId, elementId, {
    level: ticketResult.level,
    tickets: ticketResult.tickets,
    totalTicketsEarned: ticketResult.totalTicketsEarned,
    ticketTargets: ticketResult.ticketTargets,
    ticketHistory: ticketResult.ticketHistory,
  });

  return {
    element: updated,
    ticketResult,
  };
}

/**
 * Aplica un delta de tickets (+1 al completar tarea del calendario, -1 al revertir/omitir)
 * en las subfacetas asociadas del usuario, respetando los umbrales 20/30/40/50 por nivel.
 */
export async function applyProgressionToUserFacets(uid, associations = [], delta = 0, meta = {}) {
  if (!uid || !Array.isArray(associations) || associations.length === 0 || !delta) {
    return [];
  }

  const appliedChanges = [];

  for (const assoc of associations) {
    if (!assoc?.facetId) continue;

    try {
      let facetData = null;
      if (isDevMode()) {
        facetData = devAdapter.getDoc(getDevFacetCol(uid), assoc.facetId);
      } else if (db) {
        const snap = await getDoc(doc(db, 'users', uid, 'facetas', assoc.facetId));
        if (snap.exists()) facetData = { id: snap.id, ...snap.data() };
      }

      if (!facetData) continue;

      const elements = Array.isArray(facetData.elements) ? [...facetData.elements] : [];
      let targetEl = null;

      if (assoc.elementId) {
        targetEl = elements.find((e) => e.id === assoc.elementId);
      }
      if (!targetEl && assoc.rawSubfacetName) {
        const normSub = String(assoc.rawSubfacetName).trim().toLowerCase();
        targetEl = elements.find((e) => String(e.name || '').trim().toLowerCase() === normSub);
      }

      if (!targetEl) continue;

      const ticketResult = applyTicketDeltaToElement(targetEl, {
        deltaTickets: delta,
        source: TICKET_SOURCES.CALENDAR_TASK,
        concept: String(meta?.concept || meta?.taskTitle || 'Tarea de calendario').slice(0, 140),
        taskId: meta?.taskId || null,
      });

      await updateElementInFacet(uid, assoc.facetId, targetEl.id, {
        level: ticketResult.level,
        tickets: ticketResult.tickets,
        totalTicketsEarned: ticketResult.totalTicketsEarned,
        ticketTargets: ticketResult.ticketTargets,
        ticketHistory: ticketResult.ticketHistory,
      });

      appliedChanges.push({
        facetId: assoc.facetId,
        facetName: facetData.name,
        elementId: targetEl.id,
        elementName: targetEl.name,
        previousLevel: ticketResult.previousLevel,
        newLevel: ticketResult.level,
        previousTickets: ticketResult.previousTickets,
        newTickets: ticketResult.tickets,
        targetTickets: ticketResult.targetAfter,
        leveledUp: ticketResult.leveledUp,
        delta,
      });
    } catch (err) {
      console.warn('[Facets Service] Error aplicando progresión en faceta:', err.message);
    }
  }

  return appliedChanges;
}
export const addElementToFaceta = addElementToFacet;
export const updateElementInFaceta = updateElementInFacet;
export const removeElementFromFaceta = removeElementFromFacet;

/**
 * Registra una sesión completada de Lock in (Crono, Tempo o Pomodoro) en la subfaceta elegida,
 * acumulando tiempo invertido, productividad y concediendo +1 ticket por cada hora completada.
 */
export async function recordSubfacetLockInSession(
  uid,
  { facetId, elementId, mode = 'crono', durationMs = 0, productivity = 50, elementSnapshot = null } = {}
) {
  if (!uid || !facetId || !elementId) {
    throw new Error('Se requiere una faceta y subfaceta válidas para registrar la sesión.');
  }

  let currentElement = elementSnapshot;

  if (!currentElement) {
    const resolved = await readSubfacetElement(uid, facetId, elementId).catch(() => ({ element: {} }));
    currentElement = resolved.element || {};
  }

  const recordedAt = new Date().toISOString();
  const next = computeNextSubfacetStats(currentElement || {}, {
    mode,
    durationMs,
    productivity,
    recordedAt,
  });

  const lockInTicketGain = applyLockInDurationTickets(currentElement || {}, durationMs, {
    mode,
    recordedAt,
    sessionId: next.sessionEntry?.id || null,
  });

  const updated = await updateElementInFacet(uid, facetId, elementId, {
    lockInStats: next.lockInStats,
    lockInSessions: next.lockInSessions,
    ...lockInTicketGain.patch,
  });

  return {
    element: updated,
    lockInStats: next.lockInStats,
    sessionEntry: next.sessionEntry,
    ticketsEarned: lockInTicketGain.ticketsEarned,
    leveledUp: lockInTicketGain.leveledUp,
    ticketEntry: lockInTicketGain.entry,
  };
}

/**
 * Tara (reinicia a 0) el contador de tiempo invertido en Lock in de una subfaceta concreta,
 * conservando niveles, tickets y el acumulado histórico en `lockInTare`,
 * y opcionalmente fijando un objetivo de horas de trabajo (`targetHours`).
 */
export async function tareSubfacetLockInTime(
  uid,
  { facetId, elementId, targetHours = null, elementSnapshot = null } = {}
) {
  if (!uid || !facetId || !elementId) {
    throw new Error('Se requiere una faceta y subfaceta válidas para tarar el tiempo de Lock in.');
  }

  let currentElement = elementSnapshot;

  if (!currentElement) {
    const resolved = await readSubfacetElement(uid, facetId, elementId).catch(() => ({ element: {} }));
    currentElement = resolved.element || {};
  }

  const taredAt = new Date().toISOString();
  const next = computeTareSubfacetStats(currentElement || {}, {
    taredAt,
    targetHours,
  });

  const updated = await updateElementInFacet(uid, facetId, elementId, {
    lockInStats: next.lockInStats,
    lockInSessions: next.lockInSessions,
    lockInTare: next.lockInTare,
  });

  return {
    element: updated,
    lockInStats: next.lockInStats,
    lockInTare: next.lockInTare,
  };
}

/**
 * Actualiza el objetivo de horas de Lock in de una subfaceta sin reiniciar a 0 su contador.
 */
export async function updateSubfacetLockInGoal(
  uid,
  { facetId, elementId, targetHours = null, elementSnapshot = null } = {}
) {
  if (!uid || !facetId || !elementId) {
    throw new Error('Se requiere una faceta y subfaceta válidas para fijar el objetivo de horas.');
  }

  let currentElement = elementSnapshot;

  if (!currentElement) {
    const resolved = await readSubfacetElement(uid, facetId, elementId).catch(() => ({ element: {} }));
    currentElement = resolved.element || {};
  }

  const next = computeUpdateSubfacetTargetHours(currentElement || {}, { targetHours });

  const updated = await updateElementInFacet(uid, facetId, elementId, {
    lockInTare: next.lockInTare,
  });

  return {
    element: updated,
    lockInTare: next.lockInTare,
  };
}


