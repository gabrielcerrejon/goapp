"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { auth } from '@/lib/firebase/client';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { 
  getTasksRealtime, 
  createTask as apiCreateTask, 
  updateTaskStatus as apiUpdateTaskStatus, 
  updateTask as apiUpdateTask, 
  deleteTask as apiDeleteTask,
  isDevMode
} from '@/services/tasks';
import { applyProgressionToUserFacets } from '@/services/facets';

export default function useTasks() {
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(uid));
  const [isProcessingGroq, setIsProcessingGroq] = useState(false);
  const [isGroqConnected, setIsGroqConnected] = useState(true);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [isPushingCampusCalendar, setIsPushingCampusCalendar] = useState(false);
  const [error, setError] = useState(null);
  const campusStatusCacheRef = useRef({ uid: null, fetchedAt: 0, data: null });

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
        setTasks(data || []);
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

  const createTask = useCallback(async (taskData) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiCreateTask(uid, taskData);
  }, [uid]);

  const updateTaskStatus = useCallback(async (taskId, status) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiUpdateTaskStatus(uid, taskId, status);
  }, [uid]);

  const updateTask = useCallback(async (taskId, updateData) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiUpdateTask(uid, taskId, updateData);
  }, [uid]);

  const deleteTask = useCallback(async (taskId) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiDeleteTask(uid, taskId);
  }, [uid]);

  /**
   * Procesa una tarea con Groq AI para analizar la asociación conceptual
   * con las facetas visibles y calcular el progreso o caída del nivel.
   * Si no hay clave de Groq configurada, reporta exactamente:
   * "No se ha conectado el agente de IA."
   */
  const processTaskWithGroq = useCallback(async (task, facets = []) => {
    if (!uid || !task?.id) return null;
    setIsProcessingGroq(true);
    try {
      const res = await fetch('/api/groq/analyze-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, facets, uid })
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
          groqOutputRaw: ''
        };
        await apiUpdateTask(uid, task.id, updatePayload);
        return {
          connected: false,
          status: 'not_connected',
          message: 'No se ha conectado el agente de IA.'
        };
      }

      setIsGroqConnected(true);

      // Si está conectado, procesar las asociaciones y el string en minúsculas de Groq
      const { rawOutput, associations = [], progressDelta = 0 } = data;
      const primary = associations[0] || null;
      const prevAppliedDelta = Number(task.appliedDelta) || 0;
      const deltaToApply = progressDelta - prevAppliedDelta;

      let appliedChanges = [];
      if (deltaToApply !== 0 && associations.length > 0) {
        appliedChanges = await applyProgressionToUserFacets(uid, associations, deltaToApply);
      }

      const updatePayload = {
        groqStatus: 'analyzed',
        groqMessage: 'Asociación conceptual e interpretativa completada.',
        groqOutputRaw: rawOutput || '',
        associations,
        progressDelta,
        appliedDelta: associations.length > 0 ? progressDelta : prevAppliedDelta,
        facetId: primary?.facetId || task.facetId || '',
        facetName: primary?.facetName || task.facetName || '',
        elementId: primary?.elementId || task.elementId || '',
        elementName: primary?.elementName || task.elementName || '',
      };

      await apiUpdateTask(uid, task.id, updatePayload);
      return {
        connected: true,
        rawOutput,
        associations,
        progressDelta,
        appliedChanges,
      };
    } catch (err) {
      console.error('[useTasks] Error en processTaskWithGroq:', err);
      setError(err);
      throw err;
    } finally {
      setIsProcessingGroq(false);
    }
  }, [uid]);

  /**
   * Sincroniza eventos de Google Calendar del usuario autenticado con Google
   * e importa aquellos que aún no existan en `users/{uid}/tasks`, clasificándolos con Groq AI.
   */
  const syncCalendarEvents = useCallback(async (facets = []) => {
    if (!uid) return { count: 0 };
    setIsSyncingCalendar(true);
    try {
      let accessToken = null;
      if (typeof window !== 'undefined') {
        accessToken =
          localStorage.getItem(`ygt_google_calendar_token_${uid}`) ||
          localStorage.getItem('ygt_google_calendar_token') ||
          null;
      }

      const requestGoogleCalendarToken = async () => {
        if (!auth) return null;
        const provider = new GoogleAuthProvider();
        provider.addScope('https://www.googleapis.com/auth/calendar.events');
        provider.addScope('https://www.googleapis.com/auth/calendar.readonly');
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const newToken = credential?.accessToken || null;
        if (newToken && typeof window !== 'undefined') {
          localStorage.setItem(`ygt_google_calendar_token_${uid}`, newToken);
          localStorage.setItem('ygt_google_calendar_token', newToken);
        }
        return newToken;
      };

      // Si no tenemos token guardado y no estamos en modo dev, solicitar permiso OAuth de Google Calendar
      if (!accessToken && !isDevMode()) {
        accessToken = await requestGoogleCalendarToken();
      }

      let res = await fetch('/api/calendar/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, accessToken, facets }),
      });

      // Si el token había caducado (401), renovarlo mediante popup de Google y reintentar
      if (res.status === 401 && !isDevMode()) {
        accessToken = await requestGoogleCalendarToken();
        if (accessToken) {
          res = await fetch('/api/calendar/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid, accessToken, facets }),
          });
        }
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Error al sincronizar con Google Calendar');
      }

      return {
        count: data.importedCount ?? 0,
        totalInCalendar: data.totalEvents ?? 0,
        source: data.source,
      };
    } catch (err) {
      console.error('[useTasks] Error al sincronizar Google Calendar:', err);
      setError(err);
      throw err;
    } finally {
      setIsSyncingCalendar(false);
    }
  }, [uid]);

  const getFirebaseAuthHeaders = useCallback(async () => {
    const headers = { 'Content-Type': 'application/json' };
    if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
    }
    return headers;
  }, []);

  /**
   * Consulta estado de Campus Sync (staleness, tareas universitarias evaluadas) con caché de 60s.
   */
  const getCampusSyncStatus = useCallback(async (force = false) => {
    if (!uid) return null;
    const cached = campusStatusCacheRef.current;
    if (!force && cached.uid === uid && cached.data && Date.now() - cached.fetchedAt < 60000) {
      return cached.data;
    }
    const headers = await getFirebaseAuthHeaders();
    const res = await fetch(`/api/campus/sync-status?uid=${encodeURIComponent(uid)}`, {
      method: 'GET',
      headers,
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'No se pudo consultar el estado de Campus Sync');
    }
    campusStatusCacheRef.current = { uid, fetchedAt: Date.now(), data };
    return data;
  }, [uid, getFirebaseAuthHeaders]);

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
      campusStatusCacheRef.current = {
        uid,
        fetchedAt: Date.now(),
        data,
      };
      return data;
    },
    [uid, getFirebaseAuthHeaders]
  );

  const pushCampusTasksToGoogleCalendar = useCallback(async ({ silent = false } = {}) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    setIsPushingCampusCalendar(true);
    try {
      let accessToken = null;
      if (typeof window !== 'undefined') {
        accessToken =
          localStorage.getItem(`ygt_google_calendar_token_${uid}`) ||
          localStorage.getItem('ygt_google_calendar_token') ||
          null;
      }

      const requestWriteToken = async () => {
        if (!auth) return null;
        const provider = new GoogleAuthProvider();
        provider.addScope('https://www.googleapis.com/auth/calendar.events');
        provider.addScope('https://www.googleapis.com/auth/calendar.readonly');
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const newToken = credential?.accessToken || null;
        if (newToken && typeof window !== 'undefined') {
          localStorage.setItem(`ygt_google_calendar_token_${uid}`, newToken);
          localStorage.setItem('ygt_google_calendar_token', newToken);
        }
        return newToken;
      };

      if (!accessToken && !isDevMode()) {
        if (silent) {
          return { ok: false, skipped: true, needsGoogleAuth: true };
        }
        accessToken = await requestWriteToken();
      }

      const headers = await getFirebaseAuthHeaders();
      let res = await fetch('/api/campus/push-calendar', {
        method: 'POST',
        headers,
        body: JSON.stringify({ uid, googleAccessToken: accessToken }),
      });

      if ((res.status === 401 || res.status === 400) && !isDevMode()) {
        if (silent) {
          return { ok: false, skipped: true, needsGoogleAuth: true };
        }
        const freshToken = await requestWriteToken();
        if (freshToken) {
          res = await fetch('/api/campus/push-calendar', {
            method: 'POST',
            headers,
            body: JSON.stringify({ uid, googleAccessToken: freshToken }),
          });
        }
      }

      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'No se pudieron enviar las tareas a Google Calendar');
      }

      campusStatusCacheRef.current = { uid: null, fetchedAt: 0, data: null };
      return data;
    } finally {
      setIsPushingCampusCalendar(false);
    }
  }, [uid, getFirebaseAuthHeaders]);

  /**
   * Métricas y estadísticas consolidadas de compromiso (Commitment Metrics)
   */
  const stats = useMemo(() => {
    const total = tasks.length;
    let completed = 0;
    let half = 0;
    let missed = 0;
    let pending = 0;

    let evaluatedCount = 0;
    let totalScoreSum = 0;

    const breakdown = {};

    for (const t of tasks) {
      const fId = t.facetId || 'unassigned';
      const fName = t.facetName || 'Sin Asignar';

      if (!breakdown[fId]) {
        breakdown[fId] = {
          facetId: fId,
          facetName: fName,
          total: 0,
          completed: 0,
          half: 0,
          missed: 0,
          pending: 0,
          scoreSum: 0,
          evaluated: 0
        };
      }

      breakdown[fId].total++;

      if (t.status === 'completed') {
        completed++;
        evaluatedCount++;
        totalScoreSum += 100;
        breakdown[fId].completed++;
        breakdown[fId].evaluated++;
        breakdown[fId].scoreSum += 100;
      } else if (t.status === 'half') {
        half++;
        evaluatedCount++;
        totalScoreSum += 50;
        breakdown[fId].half++;
        breakdown[fId].evaluated++;
        breakdown[fId].scoreSum += 50;
      } else if (t.status === 'missed') {
        missed++;
        evaluatedCount++;
        totalScoreSum += 0;
        breakdown[fId].missed++;
        breakdown[fId].evaluated++;
      } else {
        pending++;
        breakdown[fId].pending++;
      }
    }

    const overallCommitmentScore = evaluatedCount > 0 
      ? Math.round(totalScoreSum / evaluatedCount) 
      : 0;

    // Calcular score porcentual por faceta
    const facetBreakdown = Object.values(breakdown).map(item => ({
      ...item,
      commitmentScore: item.evaluated > 0 ? Math.round(item.scoreSum / item.evaluated) : null
    }));

    return {
      total,
      completed,
      half,
      missed,
      pending,
      evaluatedCount,
      overallCommitmentScore,
      facetBreakdown
    };
  }, [tasks]);

  return {
    tasks,
    isLoading,
    isProcessingGroq,
    isGroqConnected,
    isSyncingCalendar,
    isPushingCampusCalendar,
    error,
    stats,
    createTask,
    updateTaskStatus,
    updateTask,
    deleteTask,
    processTaskWithGroq,
    syncCalendarEvents,
    getCampusSyncStatus,
    generateCampusSyncToken,
    updateCampusSyncSettings,
    reevaluateCampusTasks,
    pushCampusTasksToGoogleCalendar,
  };
}
