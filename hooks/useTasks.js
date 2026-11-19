"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { 
  getTasksRealtime, 
  createTask as apiCreateTask, 
  updateTaskStatus as apiUpdateTaskStatus, 
  updateTask as apiUpdateTask, 
  deleteTask as apiDeleteTask,
  isDevMode
} from '@/services/tasks';
import { DEV_USERS } from '@/lib/dev/adapter';

export default function useTasks() {
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(uid));
  const [isProcessingGroq, setIsProcessingGroq] = useState(false);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [error, setError] = useState(null);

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
        body: JSON.stringify({ task, facets })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al conectar con el servicio de IA');
      }

      if (!data.connected) {
        // Estado estricto requerido: No se ha conectado el agente de IA
        const updatePayload = {
          groqStatus: 'not_connected',
          groqMessage: 'No se ha conectado el agente de IA.',
          groqOutputRaw: null
        };
        await apiUpdateTask(uid, task.id, updatePayload);
        return {
          connected: false,
          status: 'not_connected',
          message: 'No se ha conectado el agente de IA.'
        };
      }

      // Si está conectado, procesar las asociaciones y el string de Groq
      const { rawOutput, associations = [], progressDelta = 0 } = data;
      const primary = associations[0] || null;

      const updatePayload = {
        groqStatus: 'analyzed',
        groqMessage: 'Asociación conceptual e interpretativa completada.',
        groqOutputRaw: rawOutput,
        associations,
        progressDelta,
        facetId: primary?.facetId || task.facetId || null,
        facetName: primary?.facetName || task.facetName || null,
        elementId: primary?.elementId || task.elementId || null,
        elementName: primary?.elementName || task.elementName || null,
      };

      await apiUpdateTask(uid, task.id, updatePayload);
      return {
        connected: true,
        rawOutput,
        associations,
        progressDelta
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
   * Sincroniza eventos de Google Calendar e importa aquellos que aún no existan como tareas.
   * Automáticamente los enruta con Groq AI a la faceta correspondiente.
   */
  const syncCalendarEvents = useCallback(async (facets = []) => {
    if (!uid) return { count: 0 };
    setIsSyncingCalendar(true);
    try {
      const res = await fetch('/api/calendar/events');
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Error al consultar Google Calendar');
      }

      const events = data.events || [];
      const existingTitles = new Set(tasks.map(t => (t.title || '').trim().toLowerCase()));

      let importedCount = 0;
      for (const evt of events) {
        const titleClean = (evt.title || '').trim().toLowerCase();
        if (!existingTitles.has(titleClean)) {
          // Crear la tarea en Firebase
          const newTask = await apiCreateTask(uid, {
            title: evt.title,
            description: evt.description || '',
            status: 'pending',
            source: 'google_calendar',
            date: evt.start || new Date().toISOString()
          });

          // Enrutar automáticamente con Groq AI
          try {
            await fetch('/api/groq/analyze-task', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ task: newTask, facets })
            }).then(r => r.json()).then(async (aiRes) => {
              if (aiRes.success && aiRes.analysis) {
                await apiUpdateTask(uid, newTask.id, {
                  groqAnalysis: aiRes.analysis,
                  commitmentScore: aiRes.analysis.commitmentScore,
                  facetId: aiRes.analysis.facetId || null,
                  facetName: aiRes.analysis.facetName || null,
                  elementId: aiRes.analysis.elementId || null,
                  elementName: aiRes.analysis.elementName || null
                });
              }
            });
          } catch (aiErr) {
            console.warn('[useTasks] Fallo clasificación Groq en evento individual:', aiErr);
          }

          importedCount++;
        }
      }

      return { count: importedCount, totalInCalendar: events.length };
    } catch (err) {
      console.error('[useTasks] Error al sincronizar Google Calendar:', err);
      setError(err);
      throw err;
    } finally {
      setIsSyncingCalendar(false);
    }
  }, [uid, tasks]);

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
    isSyncingCalendar,
    error,
    stats,
    createTask,
    updateTaskStatus,
    updateTask,
    deleteTask,
    processTaskWithGroq,
    syncCalendarEvents,
  };
}
