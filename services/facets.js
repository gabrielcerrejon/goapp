import { auth, db } from '@/lib/firebase/client';
import { 
  collection, 
  query, 
  limit, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  onSnapshot, 
  orderBy, 
  serverTimestamp 
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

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

/**
 * Escucha en tiempo real las facetas del usuario.
 * Cumple con FIRESTORE_STANDARDS.md:
 * - Query acotada con limit()
 * - Desuscripción limpia obligatoria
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

  let active = true;
  let usingApiFallback = false;

  const fetchViaServerApi = () => {
    callFacetsServerApi('GET')
      .then((json) => {
        if (!active) return;
        const list = Array.isArray(json.facets) ? json.facets.slice(0, boundedLimit) : [];
        if (typeof callback === 'function') callback(list);
      })
      .catch((apiErr) => {
        if (active && typeof onError === 'function') onError(apiErr);
      });
  };

  const handleUpdatedEvent = () => {
    if (active && usingApiFallback) {
      fetchViaServerApi();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('facetas_updated', handleUpdatedEvent);
  }

  const facetsColRef = collection(db, 'users', uid, 'facetas');
  const q = query(facetsColRef, orderBy('order', 'asc'), limit(boundedLimit));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      if (!active) return;
      const facets = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      if (typeof callback === 'function') callback(facets);
    },
    (error) => {
      console.warn('[Facets Service] onSnapshot error:', error.message);
      if (isPermissionDeniedError(error)) {
        usingApiFallback = true;
        fetchViaServerApi();
        return;
      }
      // Fallback a getDocs sin orderBy si falta índice compuesto
      if (error?.code === 'failed-precondition' || String(error?.message).includes('index')) {
        const fallbackQ = query(facetsColRef, limit(boundedLimit));
        getDocs(fallbackQ)
          .then((fallbackSnap) => {
            if (!active) return;
            const fallbackList = fallbackSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
            fallbackList.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            if (typeof callback === 'function') callback(fallbackList);
          })
          .catch((e) => {
            if (isPermissionDeniedError(e)) {
              usingApiFallback = true;
              fetchViaServerApi();
            } else if (active && typeof onError === 'function') {
              onError(e);
            }
          });
      } else if (active && typeof onError === 'function') {
        onError(error);
      }
    }
  );

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('facetas_updated', handleUpdatedEvent);
    }
    if (typeof unsubscribe === 'function') unsubscribe();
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
export async function createFacet(uid, { name, description = '', order = 0, elements = [] }) {
  if (!uid || !name) throw new Error('UserId and Name are required to create a Facet.');

  const facetId = generateId('facet');
  const now = new Date().toISOString();

  const facetDoc = {
    id: facetId,
    userId: uid,
    name: name.trim(),
    description: description ? description.trim() : '',
    order: Number(order) || 0,
    elements: Array.isArray(elements) ? elements : [],
    createdAt: now,
    updatedAt: now,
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
        elements: facetDoc.elements,
      });
      notifyFacetsUpdated();
      return json.facet || facetDoc;
    }
    throw err;
  }
}

/**
 * Actualiza los metadatos de una Faceta (nombre, descripción, orden)
 */
export async function updateFacet(uid, facetId, updateData) {
  if (!uid || !facetId) throw new Error('UserId and FacetId are required.');

  const cleanUpdate = { ...updateData, updatedAt: new Date().toISOString() };
  delete cleanUpdate.id;
  delete cleanUpdate.userId;

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const existing = devAdapter.getDoc(col, facetId);
    if (!existing) throw new Error(`Facet ${facetId} not found.`);
    const updated = { ...existing, ...cleanUpdate };
    devAdapter.setDoc(col, facetId, updated);
    notifyFacetsUpdated();
    return updated;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    await updateDoc(docRef, {
      ...cleanUpdate,
      updatedAt: serverTimestamp(),
    });
    notifyFacetsUpdated();
    return { id: facetId, ...cleanUpdate };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callFacetsServerApi('PUT', {
        action: 'update_facet',
        facetId,
        updateData: cleanUpdate,
      });
      notifyFacetsUpdated();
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
  const now = new Date().toISOString();

  const newElement = {
    id: elementId,
    name: String(elementData.name).trim(),
    photo: elementData.photo ? String(elementData.photo).trim() : '',
    level: Number(elementData.level) || 1,
    characteristics: elementData.characteristics && typeof elementData.characteristics === 'object'
      ? elementData.characteristics
      : {},
    notes: elementData.notes ? String(elementData.notes).trim() : '',
    createdAt: now,
    updatedAt: now,
  };

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const facet = devAdapter.getDoc(col, facetId);
    if (!facet) throw new Error(`Facet ${facetId} not found.`);
    const elements = Array.isArray(facet.elements) ? [...facet.elements, newElement] : [newElement];
    const updatedFacet = { ...facet, elements, updatedAt: now };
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
    const currentElements = Array.isArray(data.elements) ? data.elements : [];
    const nextElements = [...currentElements, newElement];

    await updateDoc(docRef, {
      elements: nextElements,
      updatedAt: serverTimestamp(),
    });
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

  const now = new Date().toISOString();

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const facet = devAdapter.getDoc(col, facetId);
    if (!facet) throw new Error(`Facet ${facetId} not found.`);
    const elements = Array.isArray(facet.elements) ? [...facet.elements] : [];
    const idx = elements.findIndex((el) => el.id === elementId);
    if (idx === -1) throw new Error(`Element ${elementId} not found in facet.`);

    elements[idx] = {
      ...elements[idx],
      ...updatedFields,
      id: elementId,
      updatedAt: now,
    };

    const updatedFacet = { ...facet, elements, updatedAt: now };
    devAdapter.setDoc(col, facetId, updatedFacet);
    notifyFacetsUpdated();
    return elements[idx];
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'facetas', facetId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error(`Facet ${facetId} not found.`);
    const data = snap.data();
    const elements = Array.isArray(data.elements) ? [...data.elements] : [];
    const idx = elements.findIndex((el) => el.id === elementId);
    if (idx === -1) throw new Error(`Element ${elementId} not found in facet.`);

    elements[idx] = {
      ...elements[idx],
      ...updatedFields,
      id: elementId,
      updatedAt: now,
    };

    await updateDoc(docRef, {
      elements,
      updatedAt: serverTimestamp(),
    });
    notifyFacetsUpdated();
    return elements[idx];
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

  const now = new Date().toISOString();

  if (isDevMode()) {
    const col = getDevFacetCol(uid);
    const facet = devAdapter.getDoc(col, facetId);
    if (!facet) throw new Error(`Facet ${facetId} not found.`);
    const elements = (facet.elements || []).filter((el) => el.id !== elementId);
    const updatedFacet = { ...facet, elements, updatedAt: now };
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
    const elements = (data.elements || []).filter((el) => el.id !== elementId);

    await updateDoc(docRef, {
      elements,
      updatedAt: serverTimestamp(),
    });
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

/**
 * Aplica un delta de progreso (+1) o caída (-1) en las facetas/subfacetas del usuario
 * en Firebase (`users/{uid}/facetas/{facetId}`) a partir de las asociaciones obtenidas de Groq.
 */
export async function applyProgressionToUserFacets(uid, associations = [], delta = 0) {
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
      if (!targetEl && elements.length > 0) {
        targetEl = elements[0];
      }

      if (targetEl) {
        const currentLvl = Number(targetEl.level) || 1;
        const newLvl = Math.max(1, currentLvl + delta);
        await updateElementInFacet(uid, assoc.facetId, targetEl.id, { level: newLvl });
        appliedChanges.push({
          facetId: assoc.facetId,
          facetName: facetData.name,
          elementId: targetEl.id,
          elementName: targetEl.name,
          previousLevel: currentLvl,
          newLevel: newLvl,
          delta,
        });
      } else if (assoc.rawSubfacetName) {
        // Si la faceta aún no tenía sub-elementos creados, crear la subfaceta asociada con el nivel resultante
        const initialLvl = Math.max(1, 1 + delta);
        const createdEl = await addElementToFacet(uid, assoc.facetId, {
          name: assoc.rawSubfacetName,
          level: initialLvl,
        });
        appliedChanges.push({
          facetId: assoc.facetId,
          facetName: facetData.name,
          elementId: createdEl.id,
          elementName: createdEl.name,
          previousLevel: 1,
          newLevel: initialLvl,
          delta,
        });
      }
    } catch (err) {
      console.warn('[Facets Service] Error aplicando progresión en faceta:', err.message);
    }
  }

  return appliedChanges;
}
export const addElementToFaceta = addElementToFacet;
export const updateElementInFaceta = updateElementInFacet;
export const removeElementFromFaceta = removeElementFromFacet;
