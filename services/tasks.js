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

export const DEV_TASK_COLLECTION_PREFIX = 'tasks_';

export function getDevTaskCol(uid) {
  return `${DEV_TASK_COLLECTION_PREFIX}${uid}`;
}

function generateId(prefix = 'task') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function notifyTasksUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tasks_updated'));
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

async function callTasksServerApi(method, payload = null) {
  const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
  if (!currentUser || typeof currentUser.getIdToken !== 'function') {
    throw new Error('Debes iniciar sesión para gestionar tus tareas.');
  }
  const token = await currentUser.getIdToken();
  const res = await fetch('/api/account/tasks', {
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
    throw new Error(json.error || 'No se pudo completar la operación en tareas.');
  }
  return json;
}

/**
 * Escucha en tiempo real las tareas del usuario.
 * Cumple con FIRESTORE_STANDARDS.md:
 * - Query acotada con limit()
 * - Desuscripción limpia obligatoria
 * - Dual-mode (devAdapter para modo local, Firestore para producción)
 */
export function getTasksRealtime(uid, callback, onError, limitCount = 50) {
  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const boundedLimit = Math.min(Math.max(1, limitCount), 50);

  if (isDevMode()) {
    const col = getDevTaskCol(uid);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      items.sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0));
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
    callTasksServerApi('GET')
      .then((json) => {
        if (!active) return;
        const list = Array.isArray(json.tasks) ? json.tasks.slice(0, boundedLimit) : [];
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
    window.addEventListener('tasks_updated', handleUpdatedEvent);
  }

  const tasksColRef = collection(db, 'users', uid, 'tasks');
  const q = query(tasksColRef, limit(boundedLimit));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      if (!active) return;
      const tasks = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      tasks.sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0));
      if (typeof callback === 'function') callback(tasks);
    },
    (error) => {
      console.warn('[Tasks Service] onSnapshot error:', error.message);
      if (isPermissionDeniedError(error)) {
        usingApiFallback = true;
        fetchViaServerApi();
        return;
      }
      if (active && typeof onError === 'function') onError(error);
    }
  );

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('tasks_updated', handleUpdatedEvent);
    }
    if (typeof unsubscribe === 'function') unsubscribe();
  };
}

/**
 * Crea una nueva tarea (manual o procedente de Google Calendar)
 * Estados posibles: 'pending' | 'completed' (tick) | 'half' (línea naranja) | 'missed' (x)
 */
export async function createTask(uid, taskData) {
  if (!uid || !taskData?.title) throw new Error('UserId and Task Title are required.');

  const taskId = generateId('task');
  const now = new Date().toISOString();

  const validSources = ['calendar', 'manual', 'google_calendar'];
  const safeSource = validSources.includes(taskData.source) ? taskData.source : 'manual';

  const taskDoc = {
    id: taskId,
    userId: uid,
    title: taskData.title.trim().slice(0, 200),
    description: taskData.description ? String(taskData.description).trim().slice(0, 2000) : '',
    status: ['completed', 'half', 'missed'].includes(taskData.status) ? taskData.status : 'pending',
    date: taskData.date || taskData.dueDate || now,
    dueDate: taskData.dueDate || (taskData.date ? String(taskData.date).slice(0, 10) : now.slice(0, 10)),
    facetId: taskData.facetId ? String(taskData.facetId).slice(0, 100) : '',
    facetName: taskData.facetName ? String(taskData.facetName).slice(0, 150) : '',
    elementId: taskData.elementId ? String(taskData.elementId).slice(0, 100) : '',
    elementName: taskData.elementName ? String(taskData.elementName).slice(0, 150) : '',
    source: safeSource,
    groqStatus: taskData.groqStatus || 'pending',
    groqMessage: taskData.groqMessage || '',
    groqOutputRaw: taskData.groqOutputRaw || '',
    appliedDelta: Number(taskData.appliedDelta) || 0,
    createdAt: now,
    updatedAt: now,
  };

  if (isDevMode()) {
    const col = getDevTaskCol(uid);
    devAdapter.setDoc(col, taskId, taskDoc);
    notifyTasksUpdated();
    return taskDoc;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'tasks', taskId);
    await setDoc(docRef, {
      ...taskDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    notifyTasksUpdated();
    return taskDoc;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callTasksServerApi('POST', taskDoc);
      notifyTasksUpdated();
      return json.task || taskDoc;
    }
    throw err;
  }
}

/**
 * Actualiza el estado de una tarea
 * 'completed' (Tick ✓) | 'half' (Línea naranja ➖) | 'missed' (X ✗) | 'pending'
 */
export async function updateTaskStatus(uid, taskId, status) {
  if (!uid || !taskId) throw new Error('UserId and TaskId are required.');
  if (!['completed', 'half', 'missed', 'pending'].includes(status)) {
    throw new Error('Estado inválido. Debe ser: completed, half, missed o pending.');
  }

  return updateTask(uid, taskId, { status });
}

/**
 * Actualiza una tarea completa (incluyendo asignación de faceta o análisis de Groq)
 */
export async function updateTask(uid, taskId, updateData) {
  if (!uid || !taskId) throw new Error('UserId and TaskId are required.');

  const cleanUpdate = { ...updateData, updatedAt: new Date().toISOString() };
  delete cleanUpdate.id;
  delete cleanUpdate.userId;

  // Sanitizar campos tipados en firestore.rules (isValidTaskDoc exige string si están presentes)
  if ('facetId' in cleanUpdate) cleanUpdate.facetId = cleanUpdate.facetId ? String(cleanUpdate.facetId).slice(0, 100) : '';
  if ('facetName' in cleanUpdate) cleanUpdate.facetName = cleanUpdate.facetName ? String(cleanUpdate.facetName).slice(0, 150) : '';
  if ('elementId' in cleanUpdate) cleanUpdate.elementId = cleanUpdate.elementId ? String(cleanUpdate.elementId).slice(0, 100) : '';
  if ('elementName' in cleanUpdate) cleanUpdate.elementName = cleanUpdate.elementName ? String(cleanUpdate.elementName).slice(0, 150) : '';
  if ('description' in cleanUpdate) cleanUpdate.description = cleanUpdate.description ? String(cleanUpdate.description).slice(0, 2000) : '';
  if ('title' in cleanUpdate && cleanUpdate.title) cleanUpdate.title = String(cleanUpdate.title).trim().slice(0, 200);
  if ('source' in cleanUpdate && !['calendar', 'manual', 'google_calendar'].includes(cleanUpdate.source)) {
    cleanUpdate.source = 'manual';
  }

  if (isDevMode()) {
    const col = getDevTaskCol(uid);
    const existing = devAdapter.getDoc(col, taskId);
    if (!existing) throw new Error(`Task ${taskId} not found.`);
    const updated = { ...existing, ...cleanUpdate };
    devAdapter.setDoc(col, taskId, updated);
    notifyTasksUpdated();
    return updated;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'tasks', taskId);
    await updateDoc(docRef, {
      ...cleanUpdate,
      updatedAt: serverTimestamp(),
    });
    notifyTasksUpdated();
    return { id: taskId, ...cleanUpdate };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const json = await callTasksServerApi('PUT', { taskId, updateData: cleanUpdate });
      notifyTasksUpdated();
      return json.task || { id: taskId, ...cleanUpdate };
    }
    throw err;
  }
}

/**
 * Elimina una tarea
 */
export async function deleteTask(uid, taskId) {
  if (!uid || !taskId) throw new Error('UserId and TaskId are required.');

  if (isDevMode()) {
    const col = getDevTaskCol(uid);
    const res = devAdapter.deleteDoc(col, taskId);
    notifyTasksUpdated();
    return res;
  }

  if (!db) throw new Error('Firestore is not initialized.');

  try {
    const docRef = doc(db, 'users', uid, 'tasks', taskId);
    await deleteDoc(docRef);
    notifyTasksUpdated();
    return true;
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      await callTasksServerApi('DELETE', { taskId });
      notifyTasksUpdated();
      return true;
    }
    throw err;
  }
}
