"use client";

import { isDevMode as usingLocalTasks } from '@/lib/dev/isDevMode';
import * as campusLocalStore from '@/lib/dev/adapter';
import { taskProgress } from '@/lib/facets/taskProgress';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { auth } from '@/lib/firebase/client';
import {
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
} from 'firebase/auth';
import {
  getTasksRealtime,
  createTask as apiCreateTask,
  updateTaskStatus as apiUpdateTaskStatus,
  updateTask as apiUpdateTask,
  deleteTask as apiDeleteTask,
  isDevMode,
} from '@/services/tasks';
import { applyProgressionToUserFacets, createFacet as apiCreateFacet } from '@/services/facets';
import { calculateProgressionDelta } from '@/lib/groq/facetParser';

const GOOGLE_CAL_TOKEN_TTL_MS = 50 * 60 * 1000;
let groqStatusProbePromise = null;

function readStoredGoogleCalToken(uid, { requireWrite = false } = {}) {
  if (typeof window === 'undefined' || !uid) return null;
  const token = localStorage.getItem(`ygt_google_calendar_token_${uid}`) || null;
  if (!token) return null;

  const metaRaw = localStorage.getItem(`ygt_google_calendar_token_meta_${uid}`);
  if (!metaRaw) {
    if (requireWrite) {
      clearStoredGoogleCalToken(uid);
      return null;
    }
    return token;
  }

  try {
    const meta = JSON.parse(metaRaw);
    const expired =
      !meta?.grantedAt || Date.now() - Number(meta.grantedAt) > GOOGLE_CAL_TOKEN_TTL_MS;
    if (expired || (requireWrite && !meta?.hasWriteScope)) {
      clearStoredGoogleCalToken(uid);
      return null;
    }
    return token;
  } catch {
    clearStoredGoogleCalToken(uid);
    return null;
  }
}

function saveStoredGoogleCalToken(uid, token, hasWriteScope = true) {
  if (typeof window === 'undefined' || !uid || !token) return;
  const meta = JSON.stringify({ hasWriteScope: Boolean(hasWriteScope), grantedAt: Date.now() });
  localStorage.setItem(`ygt_google_calendar_token_${uid}`, token);
  localStorage.setItem(`ygt_google_calendar_token_meta_${uid}`, meta);
  localStorage.removeItem('ygt_google_calendar_token');
  localStorage.removeItem('ygt_google_calendar_token_meta');
}

function clearStoredGoogleCalToken(uid) {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('ygt_google_calendar_token');
  localStorage.removeItem('ygt_google_calendar_token_meta');
  if (uid) {
    localStorage.removeItem(`ygt_google_calendar_token_${uid}`);
    localStorage.removeItem(`ygt_google_calendar_token_meta_${uid}`);
  }
}

function formatGooglePopupError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes e inténtalo de nuevo.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Se cerró la ventana de autorización de Google antes de completar el permiso.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Dominio no autorizado en Firebase Authentication para el flujo de Google Calendar.';
  }
  return err?.message || 'No se pudo obtener autorización de Google Calendar.';
}

export default function useTasks() {
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(uid));
  const [isProcessingGroq, setIsProcessingGroq] = useState(false);
  const [isGroqConnected, setIsGroqConnected] = useState(true);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [isPushingCampusCalendar, setIsPushingCampusCalendar] = useState(false);
  const [calendarSyncState, setCalendarSyncState] = useState({
    status: 'idle', // 'idle' | 'syncing' | 'connected' | 'needs_auth' | 'api_disabled' | 'error'
    lastSyncedAt: null,
    importedCount: 0,
    exportedCount: 0,
    source: null,
    apiDisabled: false,
    activationUrl: null,
    error: '',
  });
  const [error, setError] = useState(null);
  const campusStatusCacheRef = useRef({ uid: null, fetchedAt: 0, data: null });
  const tasksRef = useRef([]);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  // Verificar estado real de conexión del agente de IA (Groq) en el servidor
  useEffect(() => {
    let active = true;
    fetch('/api/groq/analyze-task')
      .then((r) => r.json())
      .then((data) => {
        if (active && typeof data?.connected === 'boolean') {
          setIsGroqConnected(data.connected);
        }
      })
      .catch(() => {
        if (active) setIsGroqConnected(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!uid) {
      setTasks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const unsubscribe = getTasksRealtime(
      uid,
      (data) => {
        setTasks(
          (data || []).filter(
            (t) => !t?.isFacultyInternal && t?.audience !== 'faculty_internal'
          )
        );
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[useTasks] Error listening to tasks:', err);
        setError(err);
        setIsLoading(false);
      },
      50
    );

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [uid]);

  const getFirebaseAuthHeaders = useCallback(async () => {
    const headers = { 'Content-Type': 'application/json' };
    if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
    }
    return headers;
  }, []);

  const mirrorSingleTaskToGoogle = useCallback(
    async (action, payload) => {
      if (!uid || isDevMode()) return;
      const accessToken = readStoredGoogleCalToken(uid, { requireWrite: true });
      try {
        const headers = await getFirebaseAuthHeaders();
        await fetch('/api/calendar/events', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            uid,
            action,
            ...(accessToken ? { accessToken } : {}),
            ...payload,
          }),
        });
      } catch {
        // Non-blocking mirror sync
      }
    },
    [uid, getFirebaseAuthHeaders]
  );

  const createTask = useCallback(
    async (taskData) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const created = await apiCreateTask(uid, taskData);
      mirrorSingleTaskToGoogle('upsert_event', { task: created });
      return created;
    },
    [uid, mirrorSingleTaskToGoogle]
  );

  const updateTaskStatus = useCallback(
    async (taskId, status) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const res = await apiUpdateTaskStatus(uid, taskId, status);
      const existing = tasksRef.current.find((t) => t.id === taskId);
      if (existing) {
        mirrorSingleTaskToGoogle('upsert_event', { task: { ...existing, status } });
      }
      return res;
    },
    [uid, mirrorSingleTaskToGoogle]
  );

  const updateTask = useCallback(
    async (taskId, updateData) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const res = await apiUpdateTask(uid, taskId, updateData);
      const existing = tasksRef.current.find((t) => t.id === taskId);
      if (existing) {
        mirrorSingleTaskToGoogle('upsert_event', { task: { ...existing, ...updateData } });
      }
      return res;
    },
    [uid, mirrorSingleTaskToGoogle]
  );

  const toggleTaskImportance = useCallback(
    async (taskId, nextImportant) => {
      if (!uid || !taskId) throw new Error('Usuario no autenticado.');
      const existing = tasksRef.current.find((t) => t.id === taskId);
      const targetVal =
        typeof nextImportant === 'boolean' ? nextImportant : !Boolean(existing?.isImportant);
      return updateTask(taskId, { isImportant: targetVal });
    },
    [uid, updateTask]
  );

  const deleteTask = useCallback(
    async (taskId) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const existing = tasksRef.current.find((t) => t.id === taskId);
      const res = await apiDeleteTask(uid, taskId);
      if (existing?.googleEventId) {
        mirrorSingleTaskToGoogle('delete_event', { googleEventId: existing.googleEventId });
      }
      return res;
    },
    [uid, mirrorSingleTaskToGoogle]
  );

  /**
   * Procesa una tarea con VAXUR AI para analizar la asociación conceptual
   * con las facetas visibles y calcular el progreso o caída del nivel.
   * Si no existe una faceta/colección compatible, deja la tarea en el buzón
   * de notificaciones del usuario (`needsFacetInbox: true`) con sugerencia de nueva colección.
   */
  const processTaskWithGroq = useCallback(async (task, facets = [], options = {}) => {
    if (!uid || !task?.id) return null;
    const forceFreshFacets = Boolean(options?.forceFreshFacets);
    setIsProcessingGroq(true);
    try {
      const latestTask = tasksRef.current.find((t) => t.id === task.id) || task;
      const effectiveTask = {
        ...latestTask,
        ...task,
      };

      const res = await fetch('/api/groq/analyze-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: effectiveTask,
          facets,
          uid,
          forceFreshFacets,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setIsGroqConnected(false);
        throw new Error(data.error || 'No se ha conectado el agente de IA.');
      }

      if (!data.connected) {
        setIsGroqConnected(false);
        // Estado estricto requerido: No se ha conectado el agente de IA.
        const updatePayload = {
          groqStatus: 'not_connected',
          groqMessage: 'No se ha conectado el agente de IA.',
          groqOutputRaw: '',
        };
        await apiUpdateTask(uid, task.id, updatePayload);
        return {
          connected: false,
          matched: false,
          needsFacetInbox: false,
          status: 'not_connected',
          message: 'No se ha conectado el agente de IA.',
        };
      }

      setIsGroqConnected(true);

      const {
        rawOutput = '',
        associations = [],
        progressDelta = 0,
        needsFacetInbox = false,
        suggestion = null,
      } = data;

      const primary = associations[0] || null;
      const prevAppliedDelta = Number(effectiveTask.appliedDelta) || 0;

      // Caso A: Existe al menos una subfaceta coincidente -> asociar y aplicar delta (+1 / 0 / -1)
      if (associations.length > 0 && primary?.facetId && primary?.elementId) {
        const deltaToApply = progressDelta - prevAppliedDelta;
        let appliedChanges = [];
        if (deltaToApply !== 0) {
          appliedChanges = await applyProgressionToUserFacets(uid, associations, deltaToApply, {
            taskId: effectiveTask.id,
            concept: effectiveTask.title,
          });
        }

        const primaryApplied = appliedChanges[0] || null;
        const resolvedElementId = primary.elementId || primaryApplied?.elementId || '';
        const resolvedElementName = primary.elementName || primaryApplied?.elementName || '';

        const updatePayload = {
          groqStatus: 'analyzed',
          groqMessage: 'Asociación conceptual e interpretativa completada.',
          groqOutputRaw: rawOutput || `${String(primary.facetName).toLowerCase()}, ${String(resolvedElementName || 'general').toLowerCase()}.`,
          associations,
          progressDelta,
          appliedDelta: progressDelta,
          facetId: String(primary.facetId),
          facetName: String(primary.facetName || ''),
          elementId: String(resolvedElementId || ''),
          elementName: String(resolvedElementName || ''),
          needsFacetInbox: false,
          readState: 'leido',
          facetSuggestion: null,
        };

        await apiUpdateTask(uid, task.id, updatePayload);
        mirrorSingleTaskToGoogle('upsert_event', {
          task: { ...effectiveTask, ...updatePayload },
          facets,
        });
        return {
          connected: true,
          matched: true,
          needsFacetInbox: false,
          suggestion: null,
          rawOutput: updatePayload.groqOutputRaw,
          associations,
          primary: {
            ...primary,
            elementId: resolvedElementId || null,
            elementName: resolvedElementName || null,
          },
          progressDelta,
          appliedChanges,
        };
      }

      // Caso B: No existe ninguna faceta compatible -> guardar en el buzón de notificaciones del usuario
      const cleanSuggestion = {
        name: String(suggestion?.name || effectiveTask.title || 'Nueva Colección').trim().slice(0, 120),
        subfacetName: String(suggestion?.subfacetName || effectiveTask.title || 'General').trim().slice(0, 120),
        reason: String(
          suggestion?.reason ||
            'No hay ninguna colección compatible para esta tarea. Puedes crear una nueva o rebuscar si ya la creaste.'
        )
          .trim()
          .slice(0, 300),
        suggestedAt: new Date().toISOString(),
      };

      const updatePayload = {
        groqStatus: 'needs_facet',
        groqMessage: cleanSuggestion.reason,
        groqOutputRaw: rawOutput || '',
        associations: [],
        progressDelta,
        appliedDelta: 0,
        facetId: '',
        facetName: '',
        elementId: '',
        elementName: '',
        needsFacetInbox: Boolean(needsFacetInbox || true),
        readState: 'por_leer',
        facetSuggestion: cleanSuggestion,
      };

      await apiUpdateTask(uid, task.id, updatePayload);
      return {
        connected: true,
        matched: false,
        needsFacetInbox: true,
        suggestion: cleanSuggestion,
        rawOutput,
        associations: [],
        primary: null,
        progressDelta,
        appliedChanges: [],
      };
    } catch (err) {
      console.error('[useTasks] Error en processTaskWithGroq:', err);
      setError(err);
      throw err;
    } finally {
      setIsProcessingGroq(false);
    }
  }, [uid, mirrorSingleTaskToGoogle]);

  /**
   * Crea una nueva colección/faceta directamente desde el buzón de notificaciones
   * con su primera subfaceta, aplica el progreso pendiente de la tarea y la asocia al instante.
   */
  const createFacetFromNotification = useCallback(
    async (task, { name, subfacetName = '', description = '' } = {}, currentFacets = []) => {
      if (!uid || !task?.id) throw new Error('Tarea inválida.');
      const cleanFacetName = String(name || task?.facetSuggestion?.name || task?.title || '')
        .trim()
        .slice(0, 150);
      if (!cleanFacetName) {
        throw new Error('Escribe un nombre para la nueva colección.');
      }

      const cleanSubName = String(
        subfacetName || task?.facetSuggestion?.subfacetName || task?.title || 'General'
      )
        .trim()
        .slice(0, 150);

      const nowIso = new Date().toISOString();
      const elementId = `elem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const progressDelta = calculateProgressionDelta(task.status);
      const prevAppliedDelta = Number(task.appliedDelta) || 0;
      const effectiveDelta = progressDelta - prevAppliedDelta;
      const initialLevel = Math.max(1, 1 + effectiveDelta);

      const initialElement = {
        id: elementId,
        name: cleanSubName,
        photo: '',
        level: initialLevel,
        characteristics: {},
        notes: description ? String(description).trim().slice(0, 1000) : '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const existingFacet = (Array.isArray(currentFacets) ? currentFacets : []).find(
        (f) => String(f?.name || '').trim().toLowerCase() === cleanFacetName.toLowerCase()
      );

      let createdFacet;
      if (existingFacet?.id) {
        const nextElements = [...(Array.isArray(existingFacet.elements) ? existingFacet.elements : []), initialElement];
        await apiUpdateFacet(uid, existingFacet.id, { elements: nextElements });
        createdFacet = { ...existingFacet, elements: nextElements };
      } else {
        createdFacet = await apiCreateFacet(uid, {
          name: cleanFacetName,
          description: description ? String(description).trim().slice(0, 1000) : '',
          order: Array.isArray(currentFacets) ? currentFacets.length : 0,
          elements: [initialElement],
        });
      }

      const canonicalRaw = `${cleanFacetName.toLowerCase()}, ${cleanSubName.toLowerCase()}.`;
      const association = {
        facetId: createdFacet.id,
        facetName: createdFacet.name,
        elementId: initialElement.id,
        elementName: initialElement.name,
        rawFacetName: cleanFacetName.toLowerCase(),
        rawSubfacetName: cleanSubName.toLowerCase(),
        rawMatch: `${cleanFacetName.toLowerCase()}, ${cleanSubName.toLowerCase()}`,
      };

      await apiUpdateTask(uid, task.id, {
        facetId: String(createdFacet.id),
        facetName: String(createdFacet.name),
        elementId: String(initialElement.id),
        elementName: String(initialElement.name),
        groqStatus: 'analyzed',
        groqMessage: 'Colección creada desde el buzón y tarea asociada.',
        groqOutputRaw: canonicalRaw,
        associations: [association],
        progressDelta,
        appliedDelta: progressDelta,
        needsFacetInbox: false,
        facetSuggestion: null,
      });

      return {
        facet: createdFacet,
        element: initialElement,
        association,
        progressDelta,
      };
    },
    [uid]
  );

  /**
   * Botón "Rebuscar" junto a la notificación: re-evalúa la tarea contra las facetas actuales
   * (incluidas las creadas aparte en Mi Progreso) y la asocia + aplica el progreso pendiente.
   */
  const recheckTaskFacet = useCallback(
    async (task, latestFacets = []) => {
      if (!uid || !task?.id) return null;
      return processTaskWithGroq(task, latestFacets, { forceFreshFacets: true });
    },
    [uid, processTaskWithGroq]
  );

  /**
   * Descarta manualmente una notificación del buzón sin asociar faceta.
   */
  const dismissFacetNotification = useCallback(
    async (taskId) => {
      if (!uid || !taskId) return;
      await apiUpdateTask(uid, taskId, {
        needsFacetInbox: false,
        facetSuggestion: null,
      });
    },
    [uid]
  );

  const acquireGoogleCalendarToken = useCallback(
    async ({ forceConsent = false } = {}) => {
      if (!auth) return null;
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.events');
      provider.addScope('https://www.googleapis.com/auth/calendar.readonly');

      const params = {
        include_granted_scopes: 'true',
      };
      if (forceConsent) {
        params.prompt = auth.currentUser?.email ? 'consent' : 'select_account consent';
      }
      if (auth.currentUser?.email) {
        params.login_hint = auth.currentUser.email;
      }
      provider.setCustomParameters(params);

      let result;
      try {
        const hasGoogleProvider = Boolean(
          auth.currentUser?.providerData?.some((p) => p.providerId === 'google.com')
        );
        if (auth.currentUser && hasGoogleProvider) {
          try {
            result = await reauthenticateWithPopup(auth.currentUser, provider);
          } catch (reauthErr) {
            if (reauthErr?.code === 'auth/user-mismatch') {
              result = await signInWithPopup(auth, provider);
            } else {
              throw reauthErr;
            }
          }
        } else {
          result = await signInWithPopup(auth, provider);
        }
      } catch (popupErr) {
        throw new Error(formatGooglePopupError(popupErr));
      }

      const credential = GoogleAuthProvider.credentialFromResult(result);
      const newToken = credential?.accessToken || null;
      if (!newToken) {
        throw new Error(
          'Google no devolvió un token OAuth para Calendar. Marca la casilla de permisos de Google Calendar e inténtalo de nuevo.'
        );
      }

      saveStoredGoogleCalToken(uid || result?.user?.uid, newToken, true);
      return newToken;
    },
    [uid]
  );

  /**
   * Sincronización bidireccional automática con Google Calendar (Google <-> App).
   * Por defecto (`silent: true`) nunca abre ventanas de auth; usa token del usuario en cliente o Firestore.
   */
  const syncCalendarEvents = useCallback(
    async (facets = [], options = {}) => {
      if (!uid) return { count: 0 };
      const silent = options?.silent !== false;
      const interactive = !silent;

      setIsSyncingCalendar(true);
      setCalendarSyncState((prev) => ({ ...prev, status: 'syncing', error: '' }));

      try {
        let accessToken = readStoredGoogleCalToken(uid, { requireWrite: true });

        if (!accessToken && !isDevMode() && interactive) {
          accessToken = await acquireGoogleCalendarToken({ forceConsent: false });
        }

        const headers = await getFirebaseAuthHeaders();
        let res = await fetch('/api/calendar/events', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            uid,
            action: 'two_way_sync',
            ...(accessToken ? { accessToken } : {}),
            providerEmail: auth?.currentUser?.email || '',
            facets,
          }),
        });

        if (res.status === 401 && !isDevMode()) {
          clearStoredGoogleCalToken(uid);
          if (interactive) {
            accessToken = await acquireGoogleCalendarToken({ forceConsent: true });
            if (accessToken) {
              res = await fetch('/api/calendar/events', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  uid,
                  action: 'two_way_sync',
                  accessToken,
                  providerEmail: auth?.currentUser?.email || '',
                  facets,
                }),
              });
            }
          } else {
            const errData = await res.json().catch(() => ({}));
            setCalendarSyncState((prev) => ({
              ...prev,
              status: 'needs_auth',
              error: errData?.error || 'Autoriza Google Calendar para sincronización automática.',
            }));
            return { ok: false, needsGoogleAuth: true, count: 0 };
          }
        }

        const data = await res.json().catch(() => ({}));

        if (data?.apiDisabled) {
          setCalendarSyncState((prev) => ({
            ...prev,
            status: 'api_disabled',
            apiDisabled: true,
            activationUrl: data.activationUrl || null,
            error: data.error || 'Google Calendar API deshabilitada en Google Cloud.',
          }));
          if (!silent) {
            throw new Error(data.error || 'Google Calendar API deshabilitada en Google Cloud.');
          }
          return {
            ok: false,
            apiDisabled: true,
            activationUrl: data.activationUrl || null,
            count: 0,
          };
        }

        if (!res.ok || !data?.success) {
          if (res.status === 401) clearStoredGoogleCalToken(uid);
          if (silent && !accessToken) {
            setCalendarSyncState((prev) => ({ ...prev, status: 'needs_auth' }));
            return { ok: false, needsGoogleAuth: true, count: 0 };
          }
          throw new Error(data?.error || 'Error al sincronizar con Google Calendar');
        }

        const nextState = {
          status:
            data.source === 'none' && !accessToken && !isDevMode()
              ? 'needs_auth'
              : 'connected',
          lastSyncedAt: data.syncedAt || new Date().toISOString(),
          importedCount: data.importedCount ?? 0,
          exportedCount: data.exportedCount ?? 0,
          source: data.source || null,
          apiDisabled: Boolean(data.apiDisabled),
          activationUrl: data.activationUrl || null,
          error: '',
        };
        setCalendarSyncState(nextState);

        return {
          ok: true,
          count: data.importedCount ?? 0,
          updatedCount: data.updatedCount ?? 0,
          exportedCount: data.exportedCount ?? 0,
          totalInCalendar: data.totalEvents ?? 0,
          source: data.source,
        };
      } catch (err) {
        if (!silent) {
          console.error('[useTasks] Error al sincronizar Google Calendar:', err);
          setError(err);
          setCalendarSyncState((prev) => ({
            ...prev,
            status: 'error',
            error: err?.message || 'Error al sincronizar Google Calendar',
          }));
          throw err;
        }
        return { ok: false, error: err?.message || '', count: 0 };
      } finally {
        setIsSyncingCalendar(false);
      }
    },
    [uid, acquireGoogleCalendarToken, getFirebaseAuthHeaders]
  );

  const getCalendarConfig = useCallback(async () => {
    if (!uid) return null;
    const headers = await getFirebaseAuthHeaders();
    const res = await fetch('/api/calendar/config', { method: 'GET', headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) throw new Error(data?.error || 'No se pudo cargar configuración');
    return data;
  }, [uid, getFirebaseAuthHeaders]);

  const saveCalendarConfig = useCallback(
    async (privateIcalUrl) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const headers = await getFirebaseAuthHeaders();
      const res = await fetch('/api/calendar/config', {
        method: 'POST',
        headers,
        body: JSON.stringify({ privateIcalUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'No se pudo guardar URL .ics');
      return data;
    },
    [uid, getFirebaseAuthHeaders]
  );

  /**
   * Consulta estado de Campus Sync con caché persistente compartida (localStorage + memoria)
   * y negociación incremental `knownVersion` (0 lecturas de colecciones si no hubo cambios).
   */
  const applyCampusStatus = useCallback(data => {
    if (usingLocalTasks() && data.devMirror) {
      const store = campusLocalStore.getStore();
      const tasks = { ...(store['tasks_' + uid] || {}) };
      for (const [id, task] of Object.entries(tasks)) if (task.campusTaskKey) delete tasks[id];
      for (const task of data.devMirror.tasks) tasks[task.id] = task;
      store['tasks_' + uid] = tasks;
      const facets = store['facetas_' + uid] ||= {};
      for (const { facetId, facetName, elementId, elementName } of data.devMirror.associations) {
        if (!facetId || !elementId) continue;
        const facet = facets[facetId] ||= { id: facetId, userId: uid, name: facetName, elements: [] };
        if (!facet.elements.some(e => e.id === elementId)) facet.elements.push({ id: elementId, name: elementName, level: 1 });
      }
      campusLocalStore.saveStore(store);
      campusLocalStore.emit('tasks_' + uid);
      campusLocalStore.emit('facetas_' + uid);
    }
    campusStatusCacheRef.current = { uid, fetchedAt: Date.now(), data };
    try {
      localStorage.setItem('ygt_campus_status_cache_' + uid, JSON.stringify(campusStatusCacheRef.current));
    } catch { /* Cache is optional. */ }
    return data;
  }, [uid]);

  const getCampusSyncStatus = useCallback(async (force = false) => {
    if (!uid) return null;
    const storageKey = `ygt_campus_status_cache_${uid}`;
    let cached = campusStatusCacheRef.current;

    if ((!cached || cached.uid !== uid || !cached.data) && typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.data?.ok) {
            cached = { uid, fetchedAt: Number(parsed.fetchedAt) || 0, data: parsed.data };
            campusStatusCacheRef.current = cached;
          }
        }
      } catch {
        // Ignore storage read issues
      }
    }

    const lastSuccess = Date.parse(cached?.data?.syncStatus?.lastSuccessAt);
    const expired = cached?.data?.syncStatus?.status === 'OK' && Date.now() - lastSuccess > 45 * 60000;
    if (expired) force = true;
    const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 min en memoria/localStorage antes de consultar versión
    if (!force && cached?.uid === uid && cached.data && Date.now() - cached.fetchedAt < CLIENT_CACHE_TTL_MS) {
      return cached.data;
    }

    const knownVersion =
      !force && cached?.uid === uid && typeof cached?.data?.cacheVersion === 'number' && cached.data.cacheVersion > 0
        ? cached.data.cacheVersion
        : null;

    const headers = await getFirebaseAuthHeaders();
    const qs = new URLSearchParams({ uid });
    if (knownVersion !== null) qs.set('knownVersion', String(knownVersion));
    if (force) qs.set('force', '1');

    const res = await fetch(`/api/campus/sync-status?${qs.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      headers,
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'No se pudo consultar el estado de Campus Sync');
    }

    const effectiveData =
      data.notModified && cached?.data
        ? { ...cached.data, cacheVersion: data.cacheVersion ?? cached.data.cacheVersion }
        : data;

    const previous = campusStatusCacheRef.current;
    if (previous?.uid === uid && Date.parse(previous.data?.syncStatus?.lastAttemptAt) > Date.parse(effectiveData.syncStatus?.lastAttemptAt)) return previous.data;
    return applyCampusStatus(effectiveData);
  }, [uid, getFirebaseAuthHeaders, applyCampusStatus]);

  /**
   * Genera o rota el token de vinculación para la extensión de navegador (Chrome/Edge/Opera).
   */
  const generateCampusSyncToken = useCallback(async () => {
    if (!uid) throw new Error('Usuario no autenticado.');
    const headers = await getFirebaseAuthHeaders();
    const res = await fetch('/api/campus/token', {
      method: 'POST',
      headers,
      body: JSON.stringify({ uid }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'No se pudo generar el token de Campus Sync');
    }
    campusStatusCacheRef.current = { uid: null, fetchedAt: 0, data: null };
    return data;
  }, [uid, getFirebaseAuthHeaders]);

  const revealCampusSyncToken = useCallback(async () => {
    if (!uid) throw new Error('Usuario no autenticado.');
    const headers = await getFirebaseAuthHeaders();
    const res = await fetch('/api/campus/token?reveal=1', {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'No se pudo obtener la clave activa de Campus Sync');
    }
    return data;
  }, [uid, getFirebaseAuthHeaders]);

  /**
   * Añade o actualiza en Google Calendar las tareas evaluadas sin duplicar.
   */
  const updateCampusSyncSettings = useCallback(
    async (partialSettings = {}) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const headers = await getFirebaseAuthHeaders();
      const res = await fetch('/api/campus/settings', {
        method: 'POST',
        headers,
        body: JSON.stringify({ uid, ...partialSettings }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'No se pudo guardar la configuración del campus');
      }
      campusStatusCacheRef.current = { uid: null, fetchedAt: 0, data: null };
      return data.settings;
    },
    [uid, getFirebaseAuthHeaders]
  );

  const reevaluateCampusTasks = useCallback(
    async (forceAll = false) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const headers = await getFirebaseAuthHeaders();
      const res = await fetch('/api/campus/sync-status', {
        method: 'POST',
        headers,
        body: JSON.stringify({ uid, action: 'reevaluate', forceAll: Boolean(forceAll) }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'No se pudieron reevaluar las tareas con IA');
      }
      return applyCampusStatus(data);
    },
    [uid, getFirebaseAuthHeaders, applyCampusStatus]
  );

  const pushCampusTasksToGoogleCalendar = useCallback(async ({ silent = false } = {}) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    setIsPushingCampusCalendar(true);
    try {
      let accessToken = readStoredGoogleCalToken(uid, { requireWrite: true });

      const headers = await getFirebaseAuthHeaders();
      let res = await fetch('/api/campus/push-calendar', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          uid,
          ...(accessToken ? { googleAccessToken: accessToken } : {}),
        }),
      });

      if ((res.status === 401 || res.status === 400) && !isDevMode()) {
        clearStoredGoogleCalToken(uid);
        if (silent) {
          return { ok: false, skipped: true, needsGoogleAuth: true };
        }
        const freshToken = await acquireGoogleCalendarToken({ forceConsent: false });
        if (freshToken) {
          res = await fetch('/api/campus/push-calendar', {
            method: 'POST',
            headers,
            body: JSON.stringify({ uid, googleAccessToken: freshToken }),
          });
        }
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        if (res.status === 401 || data?.insufficientScope) {
          clearStoredGoogleCalToken(uid);
        }
        if (silent) {
          return {
            ok: false,
            skipped: true,
            needsGoogleAuth: res.status === 401 || Boolean(data?.insufficientScope),
            apiDisabled: Boolean(data?.apiDisabled),
          };
        }
        const detail = data?.details ? ` (${data.details})` : '';
        throw new Error(
          (data?.error || 'No se pudieron enviar las tareas a Google Calendar') + detail
        );
      }

      campusStatusCacheRef.current = { uid: null, fetchedAt: 0, data: null };
      return data;
    } catch (err) {
      if (silent) {
        return { ok: false, skipped: true, error: err?.message || '' };
      }
      throw err;
    } finally {
      setIsPushingCampusCalendar(false);
    }
  }, [uid, getFirebaseAuthHeaders, acquireGoogleCalendarToken]);

  const connectGoogleCalendar = useCallback(async () => {
    if (!uid) throw new Error('Usuario no autenticado.');
    clearStoredGoogleCalToken(uid);
    return acquireGoogleCalendarToken({ forceConsent: true });
  }, [uid, acquireGoogleCalendarToken]);

  const getConfidentialCampusTasks = useCallback(async () => {
    if (!uid) return { ok: true, unlocked: false, tasks: [], summary: { total: 0 } };
    const headers = await getFirebaseAuthHeaders();
    const res = await fetch(`/api/campus/confidential?uid=${encodeURIComponent(uid)}`, {
      method: 'GET',
      headers,
      credentials: 'same-origin',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'No se pudo consultar el Área Confidencial');
    }
    return data;
  }, [uid, getFirebaseAuthHeaders]);

  const unlockConfidentialCampusArea = useCallback(
    async (password) => {
      if (!uid) throw new Error('Usuario no autenticado.');
      const headers = await getFirebaseAuthHeaders();
      const res = await fetch('/api/campus/confidential', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({ uid, password }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Contraseña incorrecta.');
      }
      return data;
    },
    [uid, getFirebaseAuthHeaders]
  );

  const lockConfidentialCampusArea = useCallback(async () => {
    if (!uid) return { ok: true, unlocked: false, tasks: [], summary: { total: 0 } };
    const headers = await getFirebaseAuthHeaders();
    const res = await fetch(`/api/campus/confidential?uid=${encodeURIComponent(uid)}`, {
      method: 'DELETE',
      headers,
      credentials: 'same-origin',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'No se pudo bloquear el Área Confidencial');
    }
    return data;
  }, [uid, getFirebaseAuthHeaders]);

  /**
   * Métricas y estadísticas consolidadas de compromiso (Commitment Metrics)
   */
  const stats = useMemo(() => taskProgress(tasks), [tasks]);

  const facetInboxTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (Boolean(t.needsFacetInbox) && (!t.facetId || !t.elementId)) ||
          (Boolean(t.facetId) && !t.elementId)
      ),
    [tasks]
  );

  const importantTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          Boolean(t.isImportant) &&
          t.status !== 'completed' &&
          t.status !== 'missed'
      ),
    [tasks]
  );

  return {
    tasks,
    facetInboxTasks,
    importantTasks,
    isLoading,
    isProcessingGroq,
    isGroqConnected,
    isSyncingCalendar,
    calendarSyncState,
    isPushingCampusCalendar,
    error,
    stats,
    createTask,
    updateTaskStatus,
    updateTask,
    toggleTaskImportance,
    deleteTask,
    processTaskWithGroq,
    createFacetFromNotification,
    recheckTaskFacet,
    dismissFacetNotification,
    syncCalendarEvents,
    getCalendarConfig,
    saveCalendarConfig,
    getCampusSyncStatus,
    generateCampusSyncToken,
    revealCampusSyncToken,
    updateCampusSyncSettings,
    reevaluateCampusTasks,
    pushCampusTasksToGoogleCalendar,
    connectGoogleCalendar,
    getConfidentialCampusTasks,
    unlockConfidentialCampusArea,
    lockConfidentialCampusArea,
  };
}
