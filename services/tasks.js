import { db } from '@/lib/firebase/client';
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

  const tasksColRef = collection(db, 'users', uid, 'tasks');
  const q = query(tasksColRef, limit(boundedLimit));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const tasks = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      tasks.sort((a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0));
      if (typeof callback === 'function') callback(tasks);
    },
    (error) => {
      console.warn('[Tasks Service] onSnapshot error:', error.message);
      if (typeof onError === 'function') onError(error);
    }
  );

  return () => {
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

  const taskDoc = {
    id: taskId,
    userId: uid,
    title: taskData.title.trim(),
    description: taskData.description ? taskData.description.trim() : '',
    status: ['completed', 'half', 'missed'].includes(taskData.status) ? taskData.status : 'pending',
    date: taskData.date || now,
    facetId: taskData.facetId || '',
    facetName: taskData.facetName || '',
    elementId: taskData.elementId || '',
    elementName: taskData.elementName || '',
    source: taskData.source || 'manual', // 'calendar' | 'manual'
    aiAnalysis: taskData.aiAnalysis || null,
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

  const docRef = doc(db, 'users', uid, 'tasks', taskId);
  await setDoc(docRef, {
    ...taskDoc,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  notifyTasksUpdated();
  return taskDoc;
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

  const docRef = doc(db, 'users', uid, 'tasks', taskId);
  await updateDoc(docRef, {
    ...cleanUpdate,
    updatedAt: serverTimestamp(),
  });
  notifyTasksUpdated();
  return { id: taskId, ...cleanUpdate };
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

  const docRef = doc(db, 'users', uid, 'tasks', taskId);
  await deleteDoc(docRef);
  notifyTasksUpdated();
  return true;
}
