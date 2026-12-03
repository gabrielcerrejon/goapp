"use client";

import { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import useFacets from '@/hooks/useFacets';
import useTasks from '@/hooks/useTasks';
import CampusSyncPanel from '@/components/account/CampusSyncPanel';
import SubfacetLockInTimeSection from '@/components/account/SubfacetLockInTimeSection';
import {
  LevelShapeIcon,
  Cyan3DCylinderBar,
  getLevelStageMeta,
} from '@/components/shared/Vector3DShapes';
import FacetVisualIcon from '@/components/shared/FacetVisualIcon';
import { 
  Plus, 
  Trash2, 
  Edit3, 
  Layers, 
  ChevronRight, 
  Image as ImageIcon, 
  Upload,
  TrendingUp, 
  Award,
  Sparkles,
  X,
  Check,
  Calendar,
  RefreshCw,
  Activity,
  Sliders,
  ArrowRight,
  Clock,
  Palette
} from 'lucide-react';
import {
  FACET_COLOR_PALETTE,
  getFacetAccentCssVars,
  resolveFacetColor,
} from '@/lib/facets/colors';
import { validateAndPrepareFacetImageFile } from '@/lib/facets/media';
import {
  formatInvestedTime,
  getProductivityBarGradient,
  getProductivityBlueColor,
  aggregateFacetLockInStats,
} from '@/lib/lockin/stats';
import {
  getSubfacetTicketProgress,
  LOCKIN_MS_PER_TICKET,
} from '@/lib/facets/tickets';
import toast from 'react-hot-toast';
import useI18n from '@/hooks/useI18n';

function getFacetAvgLevel(facet) {
  const elems = Array.isArray(facet?.elements) ? facet.elements : [];
  if (elems.length === 0) return 1;
  return Math.max(
    1,
    Math.round(
      elems.reduce((sum, el) => sum + (Number(el.level) || 1), 0) / elems.length
    )
  );
}

export default function FacetsWorkspace() {
  const { translate } = useI18n();
  const {
    uid,
    facets,
    isLoading: isFacetsLoading,
    error: facetsError,
    createFacet,
    updateFacet,
    deleteFacet,
    addElement,
    updateElement,
    removeElement,
    tareLockInTime,
    updateLockInGoal,
    addManualTicket,
  } = useFacets();

  const {
    tasks,
    isLoading: isTasksLoading,
    isProcessingGroq,
    isGroqConnected,
    isSyncingCalendar,
    error: tasksError,
    stats,
    createTask,
    updateTaskStatus,
    updateTask,
    deleteTask,
    processTaskWithGroq,
    syncCalendarEvents,
  } = useTasks();

  // Active Main View Tab: 'facets' | 'progress' | 'time'
  const [activeTab, setActiveTab] = useState('facets');

  // Dual-layer clip-path indicator measurement for primary tabs
  const tabsContainerRef = useRef(null);
  const tabBtnRefs = useRef({});
  const [tabClipInset, setTabClipInset] = useState('inset(4px 66% 4px 4px round 9999px)');

  const updateTabIndicator = useCallback(() => {
    const container = tabsContainerRef.current;
    const activeEl = tabBtnRefs.current[activeTab];
    if (!container || !activeEl) return;
    const cw = container.clientWidth;
    if (!cw) return;
    const left = activeEl.offsetLeft;
    const right = Math.max(0, cw - (left + activeEl.offsetWidth));
    setTabClipInset(
      `inset(4px ${Math.round(right)}px 4px ${Math.round(left)}px round 9999px)`
    );
  }, [activeTab]);

  useLayoutEffect(() => {
    updateTabIndicator();
    const container = tabsContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updateTabIndicator());
    ro.observe(container);
    return () => ro.disconnect();
  }, [updateTabIndicator, facets.length, tasks.length]);

  // Facet Selection State
  const [activeFacetId, setActiveFacetId] = useState(null);
  const didApplyUrlDimRef = useRef(false);

  // Sync deep-linked ?dimension=<id> or ?tab=time query parameter without Suspense
  useEffect(() => {
    if (
      didApplyUrlDimRef.current ||
      typeof window === 'undefined' ||
      facets.length === 0
    ) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const dimId = params.get('dimension');
    const tabParam = params.get('tab');
    if (dimId && facets.some((f) => f.id === dimId)) {
      setActiveFacetId(dimId);
      setActiveTab('facets');
    } else if (tabParam === 'time' || tabParam === 'progress' || tabParam === 'facets') {
      setActiveTab(tabParam);
    }
    didApplyUrlDimRef.current = true;
  }, [facets]);

  // Modals state for Facets & Elements
  const [isFacetModalOpen, setIsFacetModalOpen] = useState(false);
  const [facetFormName, setFacetFormName] = useState('');
  const [facetFormDesc, setFacetFormDesc] = useState('');
  const [facetFormColorId, setFacetFormColorId] = useState('7');
  const [facetFormPhoto, setFacetFormPhoto] = useState('');
  const [facetPhotoError, setFacetPhotoError] = useState('');
  const [facetPhotoLoading, setFacetPhotoLoading] = useState(false);
  const facetPhotoInputRef = useRef(null);
  const [editingFacetId, setEditingFacetId] = useState(null);

  const [isElementModalOpen, setIsElementModalOpen] = useState(false);
  const [elementFormName, setElementFormName] = useState('');
  const [elementFormPhoto, setElementFormPhoto] = useState('');
  const [elementFormLevel, setElementFormLevel] = useState(1);
  const [elementFormNotes, setElementFormNotes] = useState('');
  const [editingElementId, setEditingElementId] = useState(null);

  // Modals state for Tasks
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskFormTitle, setTaskFormTitle] = useState('');
  const [taskFormDesc, setTaskFormDesc] = useState('');
  const [taskFormFacetId, setTaskFormFacetId] = useState('');
  const [taskFormElementId, setTaskFormElementId] = useState('');
  const [taskFormStatus, setTaskFormStatus] = useState('pending');

  // Edit Task Modal State
  const [isEditTaskModalOpen, setIsEditTaskModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskDesc, setEditTaskDesc] = useState('');
  const [editTaskFacetId, setEditTaskFacetId] = useState('');
  const [editTaskElementId, setEditTaskElementId] = useState('');
  const [editTaskStatus, setEditTaskStatus] = useState('pending');

  // Task filter state
  const [taskFilter, setTaskFilter] = useState('all'); // 'all' | 'pending' | 'completed' | 'half' | 'missed'
  const [selectedTaskFacetFilter, setSelectedTaskFacetFilter] = useState('all');

  const [submitting, setSubmitting] = useState(false);
  const [groqProcessingTaskId, setGroqProcessingTaskId] = useState(null);

  // Selected facet
  const selectedFacet = facets.find((f) => f.id === activeFacetId) || facets[0] || null;
  const selectedAvgLevel = getFacetAvgLevel(selectedFacet);
  const selectedStageMeta = getLevelStageMeta(selectedAvgLevel);
  const selectedFacetColor = resolveFacetColor(selectedFacet);
  const selectedFacetCssVars = getFacetAccentCssVars(selectedFacetColor);
  const selectedProductivityColor = selectedFacetColor || 'accent';

  // Global inertia & geometric evolution (moved from Resumen to Mi Progreso)
  const overallLevelNum =
    facets.length > 0
      ? Math.max(
          1,
          Math.round(
            facets.reduce((acc, f) => acc + getFacetAvgLevel(f), 0) / facets.length
          )
        )
      : 1;
  const overallLevel = `LVL ${overallLevelNum}`;
  const overallStageMeta = getLevelStageMeta(overallLevelNum);

  // Handlers for Facets
  const handleOpenCreateFacet = () => {
    setEditingFacetId(null);
    setFacetFormName('');
    setFacetFormDesc('');
    setFacetFormColorId('7');
    setFacetFormPhoto('');
    setFacetPhotoError('');
    setIsFacetModalOpen(true);
  };

  const handleOpenEditFacet = (facet) => {
    const resolvedColor = resolveFacetColor(facet);
    setEditingFacetId(facet.id);
    setFacetFormName(facet.name || '');
    setFacetFormDesc(facet.description || '');
    setFacetFormColorId(resolvedColor?.colorId || '');
    setFacetFormPhoto(facet.photo || '');
    setFacetPhotoError('');
    setIsFacetModalOpen(true);
  };

  const handleFacetPhotoFileChange = async (e) => {
    const file = e.target?.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    setFacetPhotoError('');
    setFacetPhotoLoading(true);
    try {
      const preparedDataUrl = await validateAndPrepareFacetImageFile(file);
      setFacetFormPhoto(preparedDataUrl);
      toast.success('Imagen de sección lista.');
    } catch (err) {
      const msg =
        err?.message ||
        'Solo se permiten archivos .png sin fondo (transparente) o .svg.';
      setFacetPhotoError(msg);
      toast.error(msg);
    } finally {
      setFacetPhotoLoading(false);
    }
  };

  const handleSaveFacet = async (e) => {
    e.preventDefault();
    if (!facetFormName.trim()) {
      toast.error('El nombre de la dimensión es obligatorio.');
      return;
    }
    const chosenColor = FACET_COLOR_PALETTE.find((c) => c.colorId === facetFormColorId) || null;
    setSubmitting(true);
    try {
      if (editingFacetId) {
        await updateFacet(editingFacetId, {
          name: facetFormName.trim(),
          description: facetFormDesc.trim(),
          colorId: chosenColor ? chosenColor.colorId : '',
          colorHex: chosenColor ? chosenColor.hex : '',
          photo: facetFormPhoto || '',
        });
        toast.success(
          chosenColor
            ? `Dimensión actualizada (${chosenColor.name} para Google Calendar).`
            : 'Dimensión actualizada.'
        );
      } else {
        const created = await createFacet({
          name: facetFormName.trim(),
          description: facetFormDesc.trim(),
          colorId: chosenColor ? chosenColor.colorId : '',
          colorHex: chosenColor ? chosenColor.hex : '',
          photo: facetFormPhoto || '',
          order: facets.length,
          elements: [],
        });
        setActiveFacetId(created.id);
        toast.success('Dimensión creada correctamente.');
      }
      setIsFacetModalOpen(false);
      setFacetFormName('');
      setFacetFormDesc('');
      setFacetFormColorId('7');
      setFacetFormPhoto('');
      setFacetPhotoError('');
      setEditingFacetId(null);
    } catch (err) {
      toast.error(err.message || 'Error al guardar la dimensión.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFacet = async (facetId) => {
    if (!window.confirm('¿Seguro que deseas eliminar esta dimensión y todos sus elementos?')) return;
    try {
      await deleteFacet(facetId);
      toast.success('Dimensión eliminada.');
      if (activeFacetId === facetId) {
        const remaining = facets.filter((f) => f.id !== facetId);
        setActiveFacetId(remaining[0]?.id || null);
      }
    } catch (err) {
      toast.error(err.message || 'Error al eliminar la dimensión.');
    }
  };

  // Handlers for Elements
  const handleOpenCreateElement = () => {
    if (!selectedFacet) return;
    setEditingElementId(null);
    setElementFormName('');
    setElementFormPhoto('');
    setElementFormLevel(1);
    setElementFormNotes('');
    setIsElementModalOpen(true);
  };

  const handleOpenEditElement = (elem) => {
    setEditingElementId(elem.id);
    setElementFormName(elem.name || '');
    setElementFormPhoto(elem.photo || '');
    setElementFormLevel(elem.level || 1);
    setElementFormNotes(elem.notes || '');
    setIsElementModalOpen(true);
  };

  const handleSaveElement = async (e) => {
    e.preventDefault();
    if (!elementFormName.trim()) {
      toast.error('El nombre del elemento es obligatorio.');
      return;
    }
    if (!selectedFacet) return;

    setSubmitting(true);
    try {
      const payload = {
        name: elementFormName.trim(),
        photo: (elementFormPhoto || '').trim(),
        level: Math.max(1, Number(elementFormLevel) || 1),
        notes: (elementFormNotes || '').trim(),
      };
      if (editingElementId) {
        await updateElement(selectedFacet.id, editingElementId, payload);
        toast.success('Elemento actualizado.');
      } else {
        await addElement(selectedFacet.id, payload);
        toast.success('Elemento añadido a la dimensión.');
      }
      setIsElementModalOpen(false);
      setElementFormName('');
      setElementFormPhoto('');
      setElementFormLevel(1);
      setElementFormNotes('');
      setEditingElementId(null);
    } catch (err) {
      toast.error(err.message || 'Error al guardar el elemento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteElement = async (elementId) => {
    if (!selectedFacet) return;
    if (!window.confirm('¿Eliminar este elemento?')) return;
    try {
      await removeElement(selectedFacet.id, elementId);
      toast.success('Elemento eliminado.');
    } catch (err) {
      toast.error(err.message || 'Error al eliminar el elemento.');
    }
  };

  const [ticketComposerElemId, setTicketComposerElemId] = useState(null);
  const [ticketConceptInput, setTicketConceptInput] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);

  const handleQuickTicketDelta = async (elementId, deltaTickets, conceptText = '') => {
    if (!selectedFacet || savingTicket) return;
    setSavingTicket(true);
    try {
      const res = await addManualTicket(selectedFacet.id, elementId, {
        tickets: deltaTickets,
        concept: conceptText,
      });
      if (res?.ticketResult?.leveledUp) {
        toast.success(`¡Subfaceta subió a LVL ${res.ticketResult.level}!`);
      } else if (deltaTickets > 0) {
        toast.success('+1 ticket registrado');
      } else {
        toast.success('-1 ticket ajustado');
      }
      setTicketComposerElemId(null);
      setTicketConceptInput('');
    } catch (err) {
      toast.error(err?.message || 'No se pudo registrar el ticket.');
    } finally {
      setSavingTicket(false);
    }
  };

  // Handlers for Tasks & 3-State Controls
  const handleSetTaskStatus = async (task, newStatus) => {
    try {
      await updateTaskStatus(task.id, newStatus);
      
      const statusLabels = {
        completed: '✓ Marcada como Completada (100% compromiso)',
        half: '➖ Marcada como Parcial / Media (50% compromiso)',
        missed: '✗ Marcada como Omitida (0% compromiso)',
        pending: 'Marcada como Pendiente'
      };
      toast.success(statusLabels[newStatus] || 'Estado actualizado');

      // Re-evaluar con Groq AI para aplicar progreso (+1), neutro (0) o caída (-1),
      // o dejar la tarea en el buzón si no existe una colección compatible
      const updatedTask = { ...task, status: newStatus };
      processTaskWithGroq(updatedTask, facets)
        .then((res) => {
          if (!res?.connected) return;
          if (res?.appliedChanges?.length > 0) {
            for (const chg of res.appliedChanges) {
              if (chg.delta > 0) {
                toast.success(`+${chg.delta} Progreso en ${chg.elementName} (LVL ${chg.newLevel})`);
              } else if (chg.delta < 0) {
                toast.error(`${chg.delta} Caída en ${chg.elementName} (LVL ${chg.newLevel})`);
              }
            }
          } else if (res.matched && res.primary?.facetName) {
            toast.success(
              `IA asociada: ${res.primary.facetName}${
                res.primary.elementName ? ` > ${res.primary.elementName}` : ''
              }`
            );
          } else if (res.needsFacetInbox) {
            toast(
              `Sin colección compatible · Enviada al buzón IA (sugerencia: "${
                res.suggestion?.name || 'Nueva colección'
              }")`
            );
          }
        })
        .catch(() => {});
    } catch (err) {
      toast.error('Error al actualizar el estado de la tarea.');
    }
  };

  const handleRunGroqAnalysis = async (task) => {
    setGroqProcessingTaskId(task.id);
    try {
      const res = await processTaskWithGroq(task, facets, { forceFreshFacets: true });
      if (!res || !res.connected) {
        toast.error('No se ha conectado el agente de IA.');
        return;
      }

      if (res.needsFacetInbox) {
        toast(
          `Sin colección compatible · Guardada en el buzón IA (sugerencia: "${
            res.suggestion?.name || 'Nueva colección'
          }")`
        );
        return;
      }

      toast.success(`VAXUR AI: ${res.rawOutput}`);

      if (Array.isArray(res.appliedChanges) && res.appliedChanges.length > 0) {
        for (const chg of res.appliedChanges) {
          if (chg.delta > 0) {
            toast.success(`+${chg.delta} Progreso en ${chg.elementName} (LVL ${chg.newLevel})`);
          } else if (chg.delta < 0) {
            toast.error(`${chg.delta} Caída en ${chg.elementName} (LVL ${chg.newLevel})`);
          }
        }
      }
    } catch (err) {
      toast.error('No se ha conectado el agente de IA.');
    } finally {
      setGroqProcessingTaskId(null);
    }
  };

  const handleSyncCalendar = async () => {
    try {
      const res = await syncCalendarEvents(facets);
      if (res.count > 0) {
        toast.success(`Sincronizadas ${res.count} tareas nuevas desde Google Calendar.`);
      } else {
        toast.success('Calendario al día. No hay tareas nuevas por importar.');
      }
    } catch (err) {
      toast.error(err.message || 'Error al sincronizar con Google Calendar.');
    }
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!taskFormTitle.trim()) {
      toast.error('El título de la tarea es obligatorio.');
      return;
    }

    setSubmitting(true);
    try {
      const targetFacet = facets.find(f => f.id === taskFormFacetId);
      const targetElement = targetFacet?.elements?.find(el => el.id === taskFormElementId);
      const newTask = await createTask({
        title: taskFormTitle.trim(),
        description: taskFormDesc.trim(),
        status: taskFormStatus,
        facetId: targetFacet?.id || '',
        facetName: targetFacet?.name || '',
        elementId: targetElement?.id || '',
        elementName: targetElement?.name || '',
        source: 'manual',
        date: new Date().toISOString()
      });

      // Procesar automáticamente con Groq AI usando las facetas visibles si no se eligió manualmente
      if (!targetFacet) {
        processTaskWithGroq(newTask, facets)
          .then((res) => {
            if (res?.connected && res.needsFacetInbox) {
              toast(
                `Sin colección compatible · Guardada en el buzón IA ("${
                  res.suggestion?.name || 'Nueva colección'
                }")`
              );
            }
          })
          .catch(() => {});
      }

      toast.success('Tarea creada correctamente.');
      setIsTaskModalOpen(false);
      setTaskFormTitle('');
      setTaskFormDesc('');
      setTaskFormFacetId('');
      setTaskFormElementId('');
      setTaskFormStatus('pending');
    } catch (err) {
      toast.error(err.message || 'Error al crear la tarea.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEditTask = (task) => {
    setEditingTaskId(task.id);
    setEditTaskTitle(task.title || '');
    setEditTaskDesc(task.description || '');
    setEditTaskFacetId(task.facetId || '');
    setEditTaskElementId(task.elementId || '');
    setEditTaskStatus(task.status || 'pending');
    setIsEditTaskModalOpen(true);
  };

  const handleSaveEditTask = async (e) => {
    e.preventDefault();
    if (!editTaskTitle.trim()) {
      toast.error('El título de la tarea es obligatorio.');
      return;
    }
    setSubmitting(true);
    try {
      const targetFacet = facets.find(f => f.id === editTaskFacetId);
      const targetElement = targetFacet?.elements?.find(el => el.id === editTaskElementId);
      await updateTask(editingTaskId, {
        title: editTaskTitle.trim(),
        description: editTaskDesc.trim(),
        status: editTaskStatus,
        facetId: targetFacet?.id || '',
        facetName: targetFacet?.name || '',
        elementId: targetElement?.id || '',
        elementName: targetElement?.name || '',
      });
      toast.success('Tarea y asignación de dimensión actualizadas.');
      setIsEditTaskModalOpen(false);
      setEditingTaskId(null);
    } catch (err) {
      toast.error(err.message || 'Error al actualizar la tarea.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('¿Eliminar esta tarea de tu registro?')) return;
    try {
      await deleteTask(taskId);
      toast.success('Tarea eliminada.');
    } catch (err) {
      toast.error('Error al eliminar la tarea.');
    }
  };

  // Filtered Tasks
  const filteredTasks = tasks.filter((t) => {
    if (taskFilter !== 'all' && t.status !== taskFilter) return false;
    if (selectedTaskFacetFilter !== 'all' && t.facetId !== selectedTaskFacetFilter) return false;
    return true;
  });

  const selectedBreakdown = stats.facetBreakdown?.find(
    (b) => b.facetId === selectedFacet?.id
  );
  const selectedDimProgress = selectedBreakdown?.commitmentScore ?? 0;

  if (!uid && !isFacetsLoading) {
    return (
      <div className="w-full max-w-4xl mx-auto py-16 px-4 text-center">
        <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200 dark:border-neutral-800">
          <div className="ygt-bezel-core p-8 bg-white dark:bg-neutral-900/95">
            <Layers className="w-10 h-10 mx-auto text-neutral-400 mb-3" />
            <h2 className="text-base font-heading font-bold uppercase tracking-wider text-neutral-900 dark:text-white">
              Autenticación Requerida
            </h2>
            <p className="mt-2 text-xs font-sans text-neutral-500 max-w-md mx-auto">
              Las dimensiones, tareas y métricas de compromiso son datos privados e intrínsecos de cada usuario en Firebase.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-10">
      {/* Barra de Navegación Principal del Espacio de Trabajo */}
      <div className="ygt-enter flex flex-col sm:flex-row sm:items-center justify-between pb-8 border-b border-neutral-200/80 dark:border-neutral-800/80 gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
            {activeTab === 'facets'
              ? translate('Áreas & Elementos')
              : activeTab === 'time'
              ? translate('Tiempo en Lock in')
              : translate('Progreso & Compromiso Real')}
          </h1>
        </div>

        {/* Selector de Pestaña Principal Dual-Layer Clip-Path & Acciones */}
        <div className="flex items-center gap-3 flex-wrap sm:justify-end w-full sm:w-auto">
          <div
            ref={tabsContainerRef}
            className="relative inline-flex w-full sm:w-auto p-1 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800"
          >
            <button
              ref={(el) => {
                tabBtnRefs.current.facets = el;
              }}
              type="button"
              onClick={() => setActiveTab('facets')}
              className="no-tactile-transform relative z-10 flex-1 sm:flex-initial text-center px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors duration-200 cursor-pointer tabular-nums"
            >
              {translate('Áreas')} ({facets.length})
            </button>
            <button
              ref={(el) => {
                tabBtnRefs.current.progress = el;
              }}
              type="button"
              onClick={() => setActiveTab('progress')}
              className="no-tactile-transform relative z-10 flex-1 sm:flex-initial text-center px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors duration-200 cursor-pointer tabular-nums"
            >
              {translate('Progreso')} ({tasks.length})
            </button>
            <button
              ref={(el) => {
                tabBtnRefs.current.time = el;
              }}
              type="button"
              onClick={() => setActiveTab('time')}
              data-testid="facets-time-tab-btn"
              className="no-tactile-transform relative z-10 flex-1 sm:flex-initial text-center px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors duration-200 cursor-pointer tabular-nums"
            >
              {translate('Tiempo')}
            </button>

            <div
              aria-hidden="true"
              style={{ clipPath: tabClipInset }}
              className="ygt-clip-indicator pointer-events-none absolute inset-0 z-20 inline-flex p-1 rounded-full bg-neutral-950 dark:bg-white shadow-sm"
            >
              <span className="flex-1 sm:flex-initial text-center px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider text-white dark:text-neutral-950 tabular-nums whitespace-nowrap">
                {translate('Áreas')} ({facets.length})
              </span>
              <span className="flex-1 sm:flex-initial text-center px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider text-white dark:text-neutral-950 tabular-nums whitespace-nowrap">
                {translate('Progreso')} ({tasks.length})
              </span>
              <span className="flex-1 sm:flex-initial text-center px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider text-white dark:text-neutral-950 tabular-nums whitespace-nowrap">
                {translate('Tiempo')}
              </span>
            </div>
          </div>

          {activeTab === 'facets' ? (
            <button
              type="button"
              onClick={handleOpenCreateFacet}
              className="group inline-flex items-center justify-center gap-2.5 pl-5 pr-2 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-200 shadow-sm w-full sm:w-auto cursor-pointer"
            >
              <span>{translate('Nueva Área')}</span>
              <span className="w-6 h-6 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                <Plus className="w-3.5 h-3.5" />
              </span>
            </button>
          ) : activeTab === 'progress' ? (
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleSyncCalendar}
                disabled={isSyncingCalendar}
                className="ygt-glass-btn flex-1 sm:flex-initial gap-2 px-4 py-2 text-xs font-heading font-semibold uppercase tracking-wider"
                title="Sincronizar eventos de Google Calendar"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`} />
                <span>Calendar</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTaskModalOpen(true)}
                className="group flex-1 sm:flex-initial inline-flex items-center justify-center gap-2.5 pl-5 pr-2 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-200 shadow-sm cursor-pointer"
              >
                <span>Nueva Tarea</span>
                <span className="w-6 h-6 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* ============================================================== */}
      {/* VISTA 1: COLECCIONES Y DIMENSIONES (Universidad, Negocios, Gimnasio) */}
      {/* ============================================================== */}
      {activeTab === 'facets' && (
        <>
          {isFacetsLoading && facets.length === 0 ? (
            <div className="py-20 text-center font-sans text-xs text-neutral-500">
              Cargando dimensiones desde Firebase...
            </div>
          ) : (
            <div className="space-y-6 lg:space-y-0">
              {/* Selector Rápido Horizontal para Móviles */}
              <div className="lg:hidden w-full overflow-x-auto pb-2 scrollbar-none flex items-center gap-2 -mx-1 px-1">
                {facets.map((facet) => {
                  const isSelected = selectedFacet?.id === facet.id;
                  const elementsCount = Array.isArray(facet.elements) ? facet.elements.length : 0;
                  const avgLvl = getFacetAvgLevel(facet);
                  const facetColor = resolveFacetColor(facet);
                  return (
                    <button
                      key={`mob-${facet.id}`}
                      type="button"
                      onClick={() => setActiveFacetId(facet.id)}
                      className={`flex items-center gap-2 px-3.5 min-h-[42px] py-2 rounded-full whitespace-nowrap text-xs font-heading font-bold uppercase tracking-wider shrink-0 transition-[transform,background-color,color,border-color] duration-150 active:scale-[0.97] cursor-pointer ${
                        isSelected
                          ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-sm'
                          : 'bg-neutral-100/90 dark:bg-neutral-900 border border-neutral-200/80 dark:border-white/10 text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {facet.photo ? (
                        <FacetVisualIcon facet={facet} level={avgLvl} size={20} className="shrink-0" />
                      ) : facetColor ? (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15"
                          style={{ backgroundColor: facetColor.hex }}
                          title={`Color: ${facetColor.name}`}
                        />
                      ) : (
                        <LevelShapeIcon level={avgLvl} size={18} className="shrink-0" />
                      )}
                      <span>{facet.name}</span>
                      <span
                        className={`text-[11px] font-sans font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                          isSelected
                            ? 'bg-white/20 dark:bg-neutral-950/20 text-white dark:text-neutral-950'
                            : 'ygt-glass-pill'
                        }`}
                      >
                        {elementsCount}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleOpenCreateFacet}
                  className="flex items-center gap-1.5 px-4 min-h-[42px] py-2 rounded-full border border-dashed border-neutral-300 dark:border-neutral-700 text-xs font-heading uppercase text-neutral-600 dark:text-neutral-400 shrink-0 active:scale-[0.97] transition-transform cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Columna Lateral Desktop (solo visible en pantallas grandes) */}
                <div className="hidden lg:block lg:col-span-4 space-y-2.5">
                  <div className="flex items-center justify-between pb-2 mb-3 border-b border-neutral-200 dark:border-neutral-800">
                    <span className="text-xs font-sans font-semibold uppercase tracking-wider text-neutral-500 tabular-nums">
                      Áreas de Vida ({facets.length})
                    </span>
                  </div>

                  {facets.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center">
                      <p className="text-xs font-sans text-neutral-500 mb-3">
                        No hay áreas creadas todavía.
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenCreateFacet}
                        className="text-xs font-heading font-bold uppercase underline underline-offset-4 text-neutral-900 dark:text-white cursor-pointer"
                      >
                        Crear mi primera área
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {facets.map((facet) => {
                        const isSelected = selectedFacet?.id === facet.id;
                        const elementsCount = Array.isArray(facet.elements) ? facet.elements.length : 0;
                        const avgLvl = getFacetAvgLevel(facet);
                        const facetColor = resolveFacetColor(facet);

                        return (
                          <div
                            key={facet.id}
                            onClick={() => setActiveFacetId(facet.id)}
                            style={
                              isSelected && facetColor
                                ? {
                                    borderColor: facetColor.borderHex,
                                    backgroundColor: facetColor.softBg,
                                  }
                                : isSelected
                                ? {
                                    borderColor: 'var(--accent-border)',
                                    backgroundColor: 'var(--accent-surface)',
                                  }
                                : undefined
                            }
                            className={`ygt-card-interactive group flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer ${
                              isSelected
                                ? 'shadow-xs'
                                : 'border-neutral-200/80 dark:border-neutral-800/80 hover:border-neutral-400 dark:hover:border-neutral-600 bg-white dark:bg-neutral-900/50'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-2">
                              <FacetVisualIcon facet={facet} level={avgLvl} size={30} className="shrink-0" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  {facetColor && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15"
                                      style={{ backgroundColor: facetColor.hex }}
                                      title={`Google Calendar: ${facetColor.name}`}
                                    />
                                  )}
                                  <span className="font-heading font-bold text-xs uppercase tracking-tight text-neutral-950 dark:text-white truncate">
                                    {facet.name}
                                  </span>
                                  <span className="ygt-glass-pill text-[11px] px-2 py-0.5 font-semibold tabular-nums shrink-0">
                                    {elementsCount}
                                  </span>
                                </div>
                                {facet.description && (
                                  <p className="text-[11px] font-sans text-neutral-500 truncate mt-0.5">
                                    {facet.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditFacet(facet);
                                }}
                                className="p-1.5 hover:text-neutral-950 dark:hover:text-white text-neutral-400 rounded-lg transition-colors cursor-pointer"
                                title="Editar sección y foto"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteFacet(facet.id);
                                }}
                                className="p-1.5 hover:text-red-600 text-neutral-400 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar dimensión"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Área Principal: Elementos de la Dimensión Seleccionada */}
                <div className="lg:col-span-8">
                  {selectedFacet ? (
                    <div
                      key={selectedFacet.id}
                      style={selectedFacetCssVars}
                      className="ygt-enter space-y-6"
                    >
                      {/* Cabecera de la Dimensión Activa */}
                      <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
                        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-6 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-4 min-w-0">
                              <button
                                type="button"
                                onClick={() => handleOpenEditFacet(selectedFacet)}
                                title="Cambiar imagen (.png sin fondo o .svg) o editar sección"
                                className="shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
                              >
                                <FacetVisualIcon
                                  facet={selectedFacet}
                                  level={selectedAvgLevel}
                                  size={48}
                                />
                              </button>
                              <div className="min-w-0">
                                <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 tabular-nums">
                                  Fase {selectedStageMeta.stage}: {selectedStageMeta.name} · LVL {selectedAvgLevel}
                                </span>
                                <h2 className="text-xl sm:text-2xl font-heading font-black uppercase text-neutral-950 dark:text-white truncate">
                                  {selectedFacet.name}
                                </h2>
                                {selectedFacet.description && (
                                  <p className="text-xs font-sans text-neutral-500 mt-0.5 line-clamp-2">
                                    {selectedFacet.description}
                                  </p>
                                )}
                                {(() => {
                                  const folderStats = aggregateFacetLockInStats(selectedFacet);
                                  if (!folderStats.sessionCount && !folderStats.totalMs) return null;
                                  return (
                                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                      <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/70 px-2.5 py-0.5 text-neutral-700 dark:text-neutral-200">
                                        <Clock className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                                        <span>{formatInvestedTime(folderStats.totalMs)}</span>
                                      </span>
                                      <span className="rounded-full border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/70 px-2.5 py-0.5 text-neutral-600 dark:text-neutral-300">
                                        {folderStats.sessionCount}{" "}
                                        {folderStats.sessionCount === 1 ? "sesión" : "sesiones"}
                                      </span>
                                      {folderStats.avgProductivity !== null && (
                                        <span
                                          className="rounded-full px-2.5 py-0.5 font-semibold text-white"
                                          style={{
                                            backgroundColor: getProductivityBlueColor(
                                              folderStats.avgProductivity,
                                              selectedProductivityColor
                                            ),
                                          }}
                                        >
                                          {folderStats.avgProductivity}% prod.
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                              <button
                                type="button"
                                onClick={() => handleOpenEditFacet(selectedFacet)}
                                title="Editar sección y foto"
                                className="ygt-glass-btn min-h-[38px] px-3 py-2 text-xs font-heading font-bold uppercase tracking-wider gap-1.5 cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleOpenCreateElement}
                                className="group inline-flex items-center justify-center gap-2.5 pl-4 pr-2 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] duration-150 shrink-0 shadow-sm cursor-pointer"
                              >
                                <span>Añadir Elemento</span>
                                <span className="w-6 h-6 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                                  <Plus className="w-3.5 h-3.5" />
                                </span>
                              </button>
                            </div>
                          </div>

                          <Cyan3DCylinderBar
                            progress={selectedDimProgress}
                            level={`LVL ${selectedAvgLevel}`}
                            label="Progreso de Dimensión"
                            size="sm"
                          />
                        </div>
                      </div>

                      {/* Grid de Elementos (Subfacetas) */}
                      {(!selectedFacet.elements || selectedFacet.elements.length === 0) ? (
                        <div className="py-20 rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-800 text-center">
                          <p className="text-xs font-sans text-neutral-500 mb-3">
                            Esta dimensión aún no tiene elementos.
                          </p>
                          <button
                            type="button"
                            onClick={handleOpenCreateElement}
                            className="text-xs font-heading font-bold uppercase underline underline-offset-4 text-neutral-950 dark:text-white cursor-pointer"
                          >
                            Añadir el primer elemento
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                          {selectedFacet.elements.map((elem, idx) => {
                            const ticketInfo = getSubfacetTicketProgress(elem);
                            const elemLvl = ticketInfo.level;
                            const elemPct = ticketInfo.pct;
                            const isComposingTicket = ticketComposerElemId === elem.id;
                            const lockInMinuteProgress = Math.floor(
                              ((Number(elem?.lockInCreditMs) || 0) % LOCKIN_MS_PER_TICKET) / 60000
                            );
                            const recentTicketLog = ticketInfo.history.slice(0, 4);
                            const staggerClass = `ygt-stagger-${(idx % 6) + 1}`;

                            return (
                              <div
                                key={elem.id}
                                className={`ygt-enter ${staggerClass} ygt-card-interactive ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-cyan-500/35 dark:hover:border-cyan-400/35`}
                              >
                                <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.07] p-5 h-full flex flex-col justify-between gap-4">
                                  <div>
                                    {elem.photo && (
                                      <div className="w-full h-32 mb-3 bg-neutral-100 dark:bg-neutral-950 rounded-xl overflow-hidden border border-neutral-200/70 dark:border-white/5">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={elem.photo}
                                          alt={elem.name}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                          }}
                                        />
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <span className="block text-[11px] font-sans font-medium text-neutral-500 dark:text-neutral-400 truncate">
                                          {selectedFacet.name}
                                        </span>
                                        <h3 className="font-sans font-semibold text-sm text-neutral-950 dark:text-white leading-snug truncate">
                                          {elem.name}
                                        </h3>
                                      </div>

                                      {/* Badge de Nivel & +1 Ticket */}
                                      <div className="flex items-center rounded-xl border border-neutral-300/80 dark:border-white/15 overflow-hidden shrink-0 font-sans text-xs shadow-xs">
                                        <span className="px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-800 font-bold text-neutral-950 dark:text-white tabular-nums">
                                          LVL {elemLvl}{ticketInfo.isMaxLevel ? ' MAX' : ''}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={savingTicket}
                                          onClick={() => handleQuickTicketDelta(elem.id, -1, 'Ajuste manual (-1)')}
                                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-[0.93] border-l border-neutral-300/80 dark:border-white/15 transition-[background-color,transform] duration-150 text-base sm:text-xs font-bold cursor-pointer disabled:opacity-40"
                                          title="Restar 1 ticket"
                                        >
                                          -
                                        </button>
                                        <button
                                          type="button"
                                          disabled={savingTicket}
                                          onClick={() => {
                                            setTicketComposerElemId((prev) => (prev === elem.id ? null : elem.id));
                                            setTicketConceptInput('');
                                          }}
                                          className={`w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border-l border-neutral-300/80 dark:border-white/15 transition-[background-color,transform] duration-150 text-base sm:text-xs font-bold cursor-pointer disabled:opacity-40 ${
                                            isComposingTicket
                                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                                              : 'hover:bg-neutral-200 dark:hover:bg-neutral-700'
                                          }`}
                                          title="Añadir +1 ticket con concepto"
                                          aria-label="Añadir ticket"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>

                                    {isComposingTicket && (
                                      <form
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          handleQuickTicketDelta(elem.id, 1, ticketConceptInput);
                                        }}
                                        className="mt-3 p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-white/10 space-y-2"
                                      >
                                        <label className="block text-[11px] font-sans font-semibold text-neutral-700 dark:text-neutral-300">
                                          Concepto del ticket (+1)
                                        </label>
                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="text"
                                            value={ticketConceptInput}
                                            onChange={(e) => setTicketConceptInput(e.target.value)}
                                            placeholder="Ej. Tema 3 repasado / Práctica extra"
                                            maxLength={140}
                                            autoFocus
                                            className="flex-1 min-w-0 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-950 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white"
                                          />
                                          <button
                                            type="submit"
                                            disabled={savingTicket}
                                            className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                                          >
                                            +1
                                          </button>
                                        </div>
                                      </form>
                                    )}

                                    {elem.notes && (
                                      <p className="mt-2 text-xs font-sans text-neutral-500 leading-relaxed">
                                        {elem.notes}
                                      </p>
                                    )}

                                    {elem.characteristics && Object.keys(elem.characteristics).length > 0 && (
                                      <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex flex-wrap gap-1.5">
                                        {Object.entries(elem.characteristics).map(([key, val]) => (
                                          <span
                                            key={key}
                                            className="ygt-glass-pill text-[11px] font-medium px-2.5 py-0.5"
                                          >
                                            {key}: {String(val)}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <div className="space-y-3 pt-1">
                                    {(() => {
                                      const lStats = elem?.lockInStats || null;
                                      const lSessions = Array.isArray(elem?.lockInSessions)
                                        ? elem.lockInSessions
                                        : [];
                                      const totalMs = Number(lStats?.totalMs) || 0;
                                      const sessionCount = Number(lStats?.sessionCount) || 0;
                                      const avgProd = Number(lStats?.avgProductivity) || 0;
                                      const lastProd = lStats?.lastProductivity ?? null;
                                      const bestProd = lStats?.bestProductivity ?? null;
                                      const byMode = lStats?.byMode || {};
                                      const recentSessions = lSessions.slice(0, 3);

                                      return (
                                        <div
                                          data-testid={`subfacet-lockin-stats-${elem.id}`}
                                          className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/75 dark:bg-neutral-950/50 p-3 space-y-2.5"
                                        >
                                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                                            <span className="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                                              <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                                              <span>Tiempo invertido</span>
                                            </span>
                                            <span className="font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                                              {formatInvestedTime(totalMs)} · {lockInMinuteProgress}/60 min p/ ticket
                                            </span>
                                          </div>

                                          {sessionCount > 0 ? (
                                            <>
                                              <div className="space-y-1">
                                                <div className="flex items-center justify-between text-[11px] font-mono">
                                                  <span className="text-neutral-500 dark:text-neutral-400">
                                                    Productividad media ({sessionCount}{" "}
                                                    {sessionCount === 1 ? "ses." : "ses."})
                                                  </span>
                                                  <span
                                                    className="font-bold tabular-nums"
                                                    style={{
                                                      color: getProductivityBlueColor(
                                                        avgProd,
                                                        selectedProductivityColor
                                                      ),
                                                    }}
                                                  >
                                                    {avgProd}%
                                                  </span>
                                                </div>
                                                <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                                                  <div
                                                    className="h-full rounded-full"
                                                    style={{
                                                      width: `${Math.max(4, Math.min(100, avgProd))}%`,
                                                      background: getProductivityBarGradient(
                                                        avgProd,
                                                        selectedProductivityColor
                                                      ),
                                                      transition: "none",
                                                    }}
                                                  />
                                                </div>
                                              </div>

                                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                                                <span>
                                                  {lastProd !== null ? `Última: ${lastProd}%` : ""}
                                                  {lastProd !== null && bestProd !== null ? " · " : ""}
                                                  {bestProd !== null ? `Máx: ${bestProd}%` : ""}
                                                </span>
                                                <span className="flex items-center gap-1.5">
                                                  {byMode.cronoMs > 0 && (
                                                    <span>Crono {formatInvestedTime(byMode.cronoMs)}</span>
                                                  )}
                                                  {byMode.tempoMs > 0 && (
                                                    <span>Tempo {formatInvestedTime(byMode.tempoMs)}</span>
                                                  )}
                                                  {byMode.pomoMs > 0 && (
                                                    <span>Pomo {formatInvestedTime(byMode.pomoMs)}</span>
                                                  )}
                                                </span>
                                              </div>

                                              {recentSessions.length > 0 && (
                                                <div className="pt-1.5 border-t border-neutral-200/70 dark:border-neutral-800/80 space-y-1">
                                                  {recentSessions.map((sess) => (
                                                    <div
                                                      key={sess.id}
                                                      className="flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400"
                                                    >
                                                      <span className="uppercase tracking-wider">
                                                        {sess.mode} · {formatInvestedTime(sess.durationMs)}
                                                      </span>
                                                      <span
                                                        className="font-semibold tabular-nums"
                                                        style={{
                                                          color: getProductivityBlueColor(
                                                            sess.productivity,
                                                            selectedProductivityColor
                                                          ),
                                                        }}
                                                      >
                                                        {sess.productivity}%
                                                      </span>
                                                    </div>
                                                  ))}
                                                </div>
                                              )}
                                            </>
                                          ) : (
                                            <p className="text-[10px] font-mono text-neutral-400 dark:text-neutral-500">
                                              Sin sesiones de Lock in registradas aún.
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })()}

                                    <div className="flex items-end gap-2.5">
                                      <LevelShapeIcon
                                        key={`bar-icon-${elem.id}-${elemLvl}`}
                                        level={elemLvl}
                                        size={20}
                                        className="shrink-0 mb-0.5"
                                      />
                                      <div className="flex-1 min-w-0">
                                        <Cyan3DCylinderBar
                                          progress={elemPct}
                                          level={`LVL ${elemLvl}`}
                                          label={
                                            ticketInfo.isMaxLevel
                                              ? `Nivel máximo (${ticketInfo.totalTicketsEarned} tickets totales)`
                                              : `${ticketInfo.tickets} / ${ticketInfo.target} tickets para LVL ${elemLvl + 1}`
                                          }
                                          size="sm"
                                        />
                                      </div>
                                    </div>

                                    {/* Registro con fechas en el panel de avances */}
                                    {recentTicketLog.length > 0 && (
                                      <div className="ygt-mobile-flat rounded-xl border border-neutral-200/70 dark:border-white/10 bg-neutral-50/60 dark:bg-neutral-950/40 p-2.5 space-y-1.5">
                                        <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                                          Registro de avances ({ticketInfo.totalTicketsEarned} tickets)
                                        </p>
                                        <ul className="space-y-1">
                                          {recentTicketLog.map((item) => (
                                            <li
                                              key={item.id}
                                              className="flex items-center justify-between gap-2 text-[11px] font-sans text-neutral-700 dark:text-neutral-300"
                                            >
                                              <span className="truncate">
                                                <span className="font-mono text-[10px] text-neutral-400 mr-1.5">
                                                  {item.date}
                                                </span>
                                                {item.concept}
                                              </span>
                                              <span className="font-mono text-[10px] font-bold shrink-0 tabular-nums text-cyan-700 dark:text-cyan-400">
                                                {item.tickets > 0 ? `+${item.tickets}` : item.tickets}
                                              </span>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}

                                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-xs font-mono">
                                      <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                                        {getLevelStageMeta(elemLvl).name}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEditElement(elem)}
                                          className="p-1.5 hover:text-neutral-950 dark:hover:text-white text-neutral-400 rounded-md transition-colors cursor-pointer"
                                          title="Editar elemento"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteElement(elem.id)}
                                          className="p-1.5 hover:text-red-600 text-neutral-400 rounded-md transition-colors cursor-pointer"
                                          title="Eliminar elemento"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/universidad|\buni\b|campus|facultad|grado|estudios/i.test(
                        selectedFacet.name || ''
                      ) && <CampusSyncPanel variant="university" />}
                    </div>
                  ) : (
                    <div className="p-12 rounded-3xl border border-neutral-200 dark:border-neutral-800 text-center font-mono text-xs text-neutral-500">
                      Selecciona o crea una dimensión para ver sus elementos.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ============================================================== */}
      {/* VISTA 2: PROGRESO, GOOGLE CALENDAR Y COMPROMISO CON VAXUR AI */}
      {/* ============================================================== */}
      {activeTab === 'progress' && (
        <div className="ygt-enter space-y-6">
          {/* Aviso Explícito de Conexión del Agente IA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-100/80 dark:bg-neutral-900/80 font-mono text-xs gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span
                className={`w-2 h-2 rounded-full ${
                  isGroqConnected
                    ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse'
                    : 'bg-neutral-400 dark:bg-neutral-500 animate-pulse'
                }`}
              />
              <span className="font-heading font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Agente de IA:
              </span>
              <span className="text-neutral-600 dark:text-neutral-400">
                {isGroqConnected
                  ? 'VAXUR AI conectado · Clasificación de facetas y subfacetas activa.'
                  : 'No se ha conectado el agente de IA.'}
              </span>
            </div>
            <div className="text-[10px] text-neutral-500 rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3 py-1 self-start sm:self-auto">
              Patrón interpretativo: <code className="text-neutral-900 dark:text-neutral-100 font-bold">&lt;faceta&gt;, &lt;subfaceta&gt;.</code>
            </div>
          </div>

          {/* Nivel de Inercia Global + Evolución Geométrica (trasladados desde Resumen) */}
          <div className="rounded-2xl bg-white dark:bg-neutral-900/95 border border-neutral-200/80 dark:border-white/10 p-5 sm:p-6 space-y-5">
            <Cyan3DCylinderBar
              progress={stats.overallCommitmentScore}
              level={overallLevel}
              label="Nivel de Inercia Global"
            />

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">
                  Evolución geométrica actual: Fase {overallStageMeta.stage} ({overallStageMeta.name})
                </span>
                <span className="text-sm font-semibold text-[var(--accent-strong)] tabular-nums shrink-0 whitespace-nowrap">
                  {overallLevel}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((stageNum) => {
                  const meta = getLevelStageMeta(stageNum);
                  const isCurrent = overallStageMeta.stage === stageNum;
                  const isCompleted = overallStageMeta.stage > stageNum;

                  return (
                    <div
                      key={stageNum}
                      className={`ygt-mobile-flat flex items-center gap-3 px-3.5 py-3 rounded-xl border transition-colors ${
                        isCurrent
                          ? "bg-[var(--accent-surface)] border-[var(--accent-border)]"
                          : isCompleted
                          ? "bg-neutral-50 dark:bg-neutral-950/75 border-neutral-200/80 dark:border-white/15"
                          : "bg-neutral-50/70 dark:bg-neutral-950/45 border-neutral-200/60 dark:border-white/[0.08] opacity-75"
                      }`}
                    >
                      <LevelShapeIcon level={stageNum} size={28} className="shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums">
                          {stageNum === 4 ? "LVL 4+" : `LVL ${stageNum}`}
                        </p>
                        <p className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                          {meta.name}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Panel de Compromiso Global (Commitment Score & KPI Cards) */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Score Principal */}
            <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-300/80 dark:border-white/15">
              <div className="ygt-bezel-core p-5 bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.08] h-full flex flex-col justify-between">
                <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  {translate("Índice de Compromiso Real")}
                </span>
                <div className="my-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-4xl sm:text-5xl font-heading font-black tracking-tight text-neutral-950 dark:text-white tabular-nums">
                    {stats.overallCommitmentScore}%
                  </span>
                  <span className="text-xs font-sans text-neutral-500 tabular-nums whitespace-nowrap">
                    ({stats.total} tareas)
                  </span>
                </div>
                <Cyan3DCylinderBar
                  progress={stats.overallCommitmentScore}
                  level={`${stats.overallCommitmentScore}%`}
                  showHeader={false}
                  size="sm"
                />
              </div>
            </div>

            {/* Contador: Completadas (✓) */}
            <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
              <div className="ygt-bezel-core p-5 bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.08] h-full flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    Completadas
                  </span>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-sans text-xs font-bold">
                    ✓
                  </span>
                </div>
                <div className="my-2">
                  <span className="text-3xl font-heading font-black text-neutral-950 dark:text-white tabular-nums">
                    {stats.completed}
                  </span>
                </div>
                <span className="text-[11px] font-sans text-neutral-500">
                  100% impacto de compromiso
                </span>
              </div>
            </div>

            {/* Contador: Parciales / Medias (➖ Línea Naranja) */}
            <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
              <div className="ygt-bezel-core p-5 bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.08] h-full flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    En Progreso / Medio
                  </span>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-orange-500/30 bg-orange-500/10">
                    <span className="w-3 h-1 bg-[#f97316] rounded-xs inline-block" />
                  </span>
                </div>
                <div className="my-2">
                  <span className="text-3xl font-heading font-black text-[#f97316] tabular-nums">
                    {stats.half}
                  </span>
                </div>
                <span className="text-[11px] font-sans text-neutral-500">
                  50% impacto de compromiso
                </span>
              </div>
            </div>

            {/* Contador: Omitidas / Incumplidas (✗) */}
            <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
              <div className="ygt-bezel-core p-5 bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.08] h-full flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    Omitidas / No
                  </span>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 font-sans text-xs font-bold">
                    ✗
                  </span>
                </div>
                <div className="my-2">
                  <span className="text-3xl font-heading font-black text-neutral-500 tabular-nums">
                    {stats.missed}
                  </span>
                </div>
                <span className="text-[11px] font-sans text-neutral-500">
                  0% compromiso (fricción)
                </span>
              </div>
            </div>
          </div>

          {/* Progreso Conectado por Dimensiones */}
          {stats.facetBreakdown && stats.facetBreakdown.length > 0 && (
            <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
              <div className="ygt-bezel-core p-5 sm:p-6 bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.08] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-neutral-200/70 dark:border-neutral-800/70 pb-3 gap-2">
                  <span className="font-heading font-bold text-xs uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Progreso Conectado por Dimensión
                  </span>
                  <span className="font-sans text-[11px] text-neutral-500">
                    Clasificación y enrutamiento automático mediante VAXUR AI
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  {stats.facetBreakdown.map((item) => {
                    const matchedFacet = facets.find((f) => f.id === item.facetId);
                    const dimColorVars = getFacetAccentCssVars(resolveFacetColor(matchedFacet));
                    return (
                    <div
                      key={item.facetId}
                      style={dimColorVars}
                      className="p-4 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-heading font-bold text-xs uppercase text-neutral-950 dark:text-white truncate">
                          {item.facetName}
                        </span>
                        <span className="font-mono text-xs font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                          {item.commitmentScore !== null ? `${item.commitmentScore}%` : 'S/D'}
                        </span>
                      </div>

                      <Cyan3DCylinderBar
                        progress={item.commitmentScore || 0}
                        level={item.commitmentScore !== null ? `${item.commitmentScore}%` : 'S/D'}
                        showHeader={false}
                        size="sm"
                      />

                      <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 pt-1 tabular-nums">
                        <span>✓ {item.completed}</span>
                        <span className="text-[#f97316] font-bold">➖ {item.half}</span>
                        <span>✗ {item.missed}</span>
                        <span>⌛ {item.pending}</span>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Barra de Filtros de Tareas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-mono font-bold uppercase text-neutral-500 mr-1">
                Filtro:
              </span>
              {[
                { id: 'all', label: `Todas (${tasks.length})` },
                { id: 'pending', label: `Pendientes (${stats.pending})` },
                { id: 'completed', label: `✓ (${stats.completed})` },
                { id: 'half', label: `➖ (${stats.half})` },
                { id: 'missed', label: `✗ (${stats.missed})` },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setTaskFilter(btn.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-mono uppercase border transition-[background-color,color,border-color] duration-150 cursor-pointer tabular-nums ${
                    taskFilter === btn.id
                      ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-bold'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Filtro por Dimensión */}
            {facets.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-neutral-500 uppercase">Dimensión:</span>
                <select
                  value={selectedTaskFacetFilter}
                  onChange={(e) => setSelectedTaskFacetFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl text-xs font-mono border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                >
                  <option value="all">Todas las dimensiones</option>
                  {facets.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Feed de Tareas & Estados Interactivos */}
          {filteredTasks.length === 0 ? (
            <div className="py-16 rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-800 text-center space-y-3">
              <p className="text-xs font-sans text-neutral-500">
                No hay tareas en esta vista.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSyncCalendar}
                  className="text-xs font-sans font-bold uppercase underline underline-offset-4 text-neutral-900 dark:text-white cursor-pointer"
                >
                  Sincronizar Google Calendar
                </button>
                <span className="text-neutral-400">o</span>
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(true)}
                  className="text-xs font-sans font-bold uppercase underline underline-offset-4 text-neutral-900 dark:text-white cursor-pointer"
                >
                  Añadir tarea manual
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTasks.map((task) => {
                const isGroqRunning = groqProcessingTaskId === task.id;

                return (
                  <div
                    key={task.id}
                    className="ygt-card-interactive ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-neutral-300 dark:hover:border-white/20"
                  >
                    <div className="ygt-bezel-core p-5 bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.08] space-y-4">
                    {/* Fila Superior: Título, Fuente y Botones de Estado */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-heading font-bold text-sm sm:text-base uppercase tracking-tight text-neutral-950 dark:text-white">
                            {task.title}
                          </h3>

                          {/* Badge de Fuente */}
                          <span className="ygt-glass-pill text-[11px] font-medium px-2.5 py-0.5">
                            {task.source === 'google_calendar' || task.source === 'calendar'
                              ? 'Google Calendar'
                              : 'Manual'}
                          </span>

                          {/* Badge de Dimensión / Elemento Asignado */}
                          {task.facetName ? (
                            <span className="ygt-glass-pill ygt-glass-pill-accent text-[11px] font-semibold px-2.5 py-0.5">
                              {task.facetName}
                              {task.elementName ? ` > ${task.elementName}` : ''}
                            </span>
                          ) : (
                            <span className="ygt-glass-pill text-[11px] font-medium px-2.5 py-0.5 opacity-75">
                              Sin asignar a dimensión
                            </span>
                          )}
                        </div>

                        {task.description && (
                          <p className="text-xs font-sans text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-2xl">
                            {task.description}
                          </p>
                        )}
                      </div>

                      {/* Selector Interactivo de los 3 Estados (Tick, Línea Naranja, X) */}
                      <div className="flex items-center gap-1.5 rounded-full border border-neutral-200/80 dark:border-white/10 p-1 bg-neutral-100/80 dark:bg-neutral-950/60 shrink-0">
                        {/* Estado 1: Tick (✓) - Completada */}
                        <button
                          type="button"
                          onClick={() => handleSetTaskStatus(task, 'completed')}
                          className={`flex items-center justify-center w-7 h-7 rounded-full font-sans font-bold text-xs transition-colors ${
                            task.status === 'completed'
                              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-sm'
                              : 'text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                          }`}
                          title="Marcar como Completado (✓ - 100% compromiso)"
                        >
                          ✓
                        </button>

                        {/* Estado 2: Línea Horizontal Naranja (➖) - Medio */}
                        <button
                          type="button"
                          onClick={() => handleSetTaskStatus(task, 'half')}
                          className={`flex items-center justify-center w-7 h-7 rounded-full transition-colors ${
                            task.status === 'half'
                              ? 'border border-[#f97316] bg-[#f97316]/20'
                              : 'hover:bg-neutral-200 dark:hover:bg-neutral-800'
                          }`}
                          title="Marcar como Medio / En Progreso (Línea Naranja - 50% compromiso)"
                        >
                          <span className="w-3.5 h-1 bg-[#f97316] rounded-xs inline-block" />
                        </button>

                        {/* Estado 3: X (✗) - No completada */}
                        <button
                          type="button"
                          onClick={() => handleSetTaskStatus(task, 'missed')}
                          className={`flex items-center justify-center w-7 h-7 rounded-full font-sans font-bold text-xs transition-colors ${
                            task.status === 'missed'
                              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-sm'
                              : 'text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                          }`}
                          title="Marcar como No / Omitido (✗ - 0% compromiso)"
                        >
                          ✗
                        </button>
                      </div>
                    </div>

                    {/* Fila Inferior: Análisis de VAXUR AI & Acciones */}
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-sans">
                      {/* Estado del Agente VAXUR AI */}
                      {task.groqOutputRaw ? (
                        <div className="flex-1 bg-neutral-100/70 dark:bg-neutral-900/50 p-3 rounded-xl border border-neutral-200/80 dark:border-neutral-800 space-y-1">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-3 h-3 text-neutral-500" />
                            <span className="font-heading font-bold uppercase tracking-wider text-[10px] text-neutral-600 dark:text-neutral-400">
                              VAXUR AI Asociación
                            </span>
                            {task.status === 'completed' && (
                              <span className="ygt-glass-pill ygt-glass-pill-success text-[10px] px-2 py-0.5 font-semibold">
                                +1 Progreso
                              </span>
                            )}
                            {task.status === 'half' && (
                              <span className="ygt-glass-pill ygt-glass-pill-warn text-[10px] px-2 py-0.5 font-semibold">
                                0 Neutro
                              </span>
                            )}
                            {task.status === 'missed' && (
                              <span className="ygt-glass-pill ygt-glass-pill-danger text-[10px] px-2 py-0.5 font-semibold">
                                -1 Caída
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-sans font-semibold text-neutral-900 dark:text-white">
                            {task.groqOutputRaw}
                          </p>
                        </div>
                      ) : task.needsFacetInbox || task.groqStatus === 'needs_facet' ? (
                        <div className="flex-1 bg-amber-500/[0.07] dark:bg-amber-400/[0.08] p-3 rounded-xl border border-amber-500/30 space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-heading font-bold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-300">
                              Pendiente en Buzón IA · Sugerida: &ldquo;{task.facetSuggestion?.name || 'Nueva colección'}&rdquo;
                            </span>
                            <button
                              type="button"
                              onClick={() => window.dispatchEvent(new CustomEvent('ygt:open-facet-inbox'))}
                              className="text-[11px] font-semibold underline underline-offset-2 text-neutral-900 dark:text-white cursor-pointer"
                            >
                              Crear desde buzón
                            </button>
                          </div>
                          {task.facetSuggestion?.reason && (
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              {task.facetSuggestion.reason}
                            </p>
                          )}
                        </div>
                      ) : !isGroqConnected || task.groqStatus === 'not_connected' ? (
                        <div className="flex items-center gap-2 text-neutral-500 font-sans text-[11px] py-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 dark:bg-neutral-600" />
                          <span>No se ha conectado el agente de IA.</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-neutral-500 font-sans text-[11px] py-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                          <span>Listo para asociar faceta y subfaceta con VAXUR AI.</span>
                        </div>
                      )}

                      {/* Botones de Acción de la Tarea */}
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleRunGroqAnalysis(task)}
                          disabled={isGroqRunning}
                          className="ygt-glass-btn gap-1.5 px-3.5 py-1.5 text-[11px] font-heading font-bold uppercase tracking-wider"
                        >
                          <Sparkles className={`w-3 h-3 ${isGroqRunning ? 'animate-spin' : ''}`} />
                          {isGroqRunning
                            ? 'Buscando...'
                            : task.needsFacetInbox || task.groqStatus === 'needs_facet'
                            ? 'Rebuscar faceta'
                            : 'Analizar con VAXUR AI'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditTask(task)}
                          className="p-1 hover:text-cyan-600 dark:hover:text-cyan-400 text-neutral-400 transition-colors cursor-pointer"
                          title="Editar tarea y dimensión / colección"
                          aria-label="Editar tarea"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task.id)}
                          className="p-1 hover:text-red-600 text-neutral-400 transition-colors cursor-pointer"
                          title="Eliminar tarea"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* VISTA 3: CONTADOR EXCLUSIVO DE TIEMPO LOCK IN POR SUBFACETA    */}
      {/* ============================================================== */}
      {activeTab === 'time' && (
        <div className="ygt-enter">
          <SubfacetLockInTimeSection
            facets={facets}
            onTareTime={tareLockInTime}
            onUpdateGoal={updateLockInGoal}
            isLoadingFacets={isFacetsLoading}
          />
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CREAR / EDITAR DIMENSIÓN */}
      {/* ============================================================== */}
      {isFacetModalOpen && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="ygt-modal-enter ygt-bezel-shell w-full max-w-md bg-neutral-100/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-white/15 shadow-2xl">
            <div className="ygt-bezel-core bg-background p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="font-heading text-sm font-black uppercase tracking-wider text-neutral-950 dark:text-white">
                  {editingFacetId ? 'Editar Dimensión' : 'Nueva Dimensión'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFacetModalOpen(false)}
                  className="ygt-glass-icon-btn w-8 h-8 text-neutral-500 dark:text-neutral-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveFacet} className="space-y-4 font-sans text-xs">
                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Nombre de la Dimensión *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Universidad, Negocios, Gimnasio..."
                    value={facetFormName}
                    onChange={(e) => setFacetFormName(e.target.value)}
                    required
                    autoFocus
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Descripción (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Asignaturas y proyectos formativos..."
                    value={facetFormDesc}
                    onChange={(e) => setFacetFormDesc(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                </div>

                <div data-testid="facet-photo-picker" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-neutral-500 uppercase tracking-wider">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Foto / Icono (.png sin fondo o .svg)</span>
                    </label>
                    {facetFormPhoto && (
                      <button
                        type="button"
                        onClick={() => {
                          setFacetFormPhoto('');
                          setFacetPhotoError('');
                        }}
                        className="text-[11px] font-sans text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Quitar
                      </button>
                    )}
                  </div>

                  <input
                    ref={facetPhotoInputRef}
                    type="file"
                    accept=".png,.svg,image/png,image/svg+xml"
                    onChange={handleFacetPhotoFileChange}
                    className="hidden"
                  />

                  <div className="flex items-center gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/50">
                    <div
                      className="w-12 h-12 rounded-lg border border-neutral-200 dark:border-white/10 flex items-center justify-center shrink-0 overflow-hidden"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.16) 75%)',
                        backgroundSize: '12px 12px',
                        backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                      }}
                    >
                      <FacetVisualIcon
                        facet={{ name: facetFormName || 'Sección', photo: facetFormPhoto }}
                        level={1}
                        size={36}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <button
                        type="button"
                        disabled={facetPhotoLoading}
                        onClick={() => facetPhotoInputRef.current?.click()}
                        className="ygt-glass-btn px-3 py-1.5 text-[11px] font-heading font-bold uppercase tracking-wider gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {facetPhotoLoading
                            ? 'Validando...'
                            : facetFormPhoto
                            ? 'Cambiar imagen'
                            : 'Elegir .png o .svg'}
                        </span>
                      </button>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
                        Solo <strong>.png sin fondo</strong> (transparente) o <strong>.svg</strong>.
                      </p>
                    </div>
                  </div>

                  {facetPhotoError && (
                    <p role="alert" className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {facetPhotoError}
                    </p>
                  )}
                </div>

                <div data-testid="facet-color-picker">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label className="inline-flex items-center gap-1.5 text-neutral-500 uppercase tracking-wider">
                      <Palette className="w-3.5 h-3.5" />
                      <span>Color en Agenda y Google Calendar</span>
                    </label>
                    <span className="text-[11px] font-mono text-neutral-500">
                      {FACET_COLOR_PALETTE.find((c) => c.colorId === facetFormColorId)?.name || 'Sin color'}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {FACET_COLOR_PALETTE.map((c) => {
                      const active = facetFormColorId === c.colorId;
                      return (
                        <button
                          key={c.colorId}
                          type="button"
                          onClick={() => setFacetFormColorId(active ? '' : c.colorId)}
                          title={`${c.name} (${c.label}) · Google Calendar`}
                          aria-label={`Color ${c.name}`}
                          aria-pressed={active}
                          style={{ backgroundColor: c.hex }}
                          className={`h-8 rounded-xl flex items-center justify-center cursor-pointer transition-transform ${
                            active
                              ? 'ring-2 ring-neutral-950 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-neutral-900 scale-105'
                              : 'opacity-85 hover:opacity-100'
                          }`}
                        >
                          {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsFacetModalOpen(false)}
                    className="ygt-glass-btn px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold uppercase hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-[transform,opacity] cursor-pointer"
                  >
                    {submitting ? 'Guardando...' : 'Guardar Dimensión'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: AÑADIR / EDITAR ELEMENTO DE DIMENSIÓN */}
      {/* ============================================================== */}
      {isElementModalOpen && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="ygt-modal-enter ygt-bezel-shell w-full max-w-lg bg-neutral-100/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-white/15 shadow-2xl">
            <div className="ygt-bezel-core bg-background p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="font-heading text-sm font-black uppercase tracking-wider text-neutral-950 dark:text-white">
                  {editingElementId ? 'Editar Elemento' : `Añadir Elemento a ${selectedFacet?.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsElementModalOpen(false)}
                  className="ygt-glass-icon-btn w-8 h-8 text-neutral-500 dark:text-neutral-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveElement} className="space-y-4 font-sans text-xs">
                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Nombre del Elemento *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Álgebra Lineal, Estrategia Comercial, Press Banca..."
                    value={elementFormName}
                    onChange={(e) => setElementFormName(e.target.value)}
                    required
                    autoFocus
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                      Nivel Inicial
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={elementFormLevel}
                      onChange={(e) => setElementFormLevel(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                      URL de Foto (Opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="https://..."
                      value={elementFormPhoto}
                      onChange={(e) => setElementFormPhoto(e.target.value)}
                      className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Notas / Detalles (Opcional)
                  </label>
                  <textarea
                    rows="3"
                    placeholder="Ej: Créditos, horario, fase del proyecto, objetivos..."
                    value={elementFormNotes}
                    onChange={(e) => setElementFormNotes(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsElementModalOpen(false)}
                    className="ygt-glass-btn px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold uppercase hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-[transform,opacity] cursor-pointer"
                  >
                    {submitting ? 'Guardando...' : 'Guardar Elemento'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CREAR TAREA MANUAL */}
      {/* ============================================================== */}
      {isTaskModalOpen && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="ygt-modal-enter ygt-bezel-shell w-full max-w-md bg-neutral-100/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-white/15 shadow-2xl">
            <div className="ygt-bezel-core bg-background p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="font-heading text-sm font-black uppercase tracking-wider text-neutral-950 dark:text-white">
                  Nueva Tarea / Compromiso
                </h3>
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="ygt-glass-icon-btn w-8 h-8 text-neutral-500 dark:text-neutral-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTask} className="space-y-4 font-sans text-xs">
                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Título de la Tarea *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Entrega de Práctica 3, Llamada cliente, Rutina Pierna..."
                    value={taskFormTitle}
                    onChange={(e) => setTaskFormTitle(e.target.value)}
                    required
                    autoFocus
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Descripción (Opcional)
                  </label>
                  <textarea
                    rows="2"
                    placeholder="Detalles sobre lo que te propones lograr..."
                    value={taskFormDesc}
                    onChange={(e) => setTaskFormDesc(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                      Asignar Dimensión
                    </label>
                    <select
                      value={taskFormFacetId}
                      onChange={(e) => {
                        setTaskFormFacetId(e.target.value);
                        setTaskFormElementId('');
                      }}
                      className="w-full rounded-xl px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                    >
                      <option value="">Auto (VAXUR AI)</option>
                      {facets.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const chosenFacet = facets.find((f) => f.id === taskFormFacetId);
                    const facetElems = Array.isArray(chosenFacet?.elements) ? chosenFacet.elements : [];
                    if (!taskFormFacetId || facetElems.length === 0) return null;
                    return (
                      <div>
                        <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                          Colección / Elemento
                        </label>
                        <select
                          value={taskFormElementId}
                          onChange={(e) => setTaskFormElementId(e.target.value)}
                          className="w-full rounded-xl px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                        >
                          <option value="">Sin elemento específico</option>
                          {facetElems.map((el) => (
                            <option key={el.id} value={el.id}>{el.name}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}

                  <div>
                    <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                      Estado Inicial
                    </label>
                    <select
                      value={taskFormStatus}
                      onChange={(e) => setTaskFormStatus(e.target.value)}
                      className="w-full rounded-xl px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                    >
                      <option value="pending">Pendiente</option>
                      <option value="completed">✓ Completada</option>
                      <option value="half">➖ Medio / Naranja</option>
                      <option value="missed">✗ Omitida / No</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsTaskModalOpen(false)}
                    className="ygt-glass-btn px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold uppercase hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-[transform,opacity] cursor-pointer"
                  >
                    {submitting ? 'Creando...' : 'Crear Tarea'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* ============================================================== */}
      {/* MODAL: EDITAR TAREA & ASIGNACIÓN DE DIMENSIÓN / COLECCIÓN */}
      {/* ============================================================== */}
      {isEditTaskModalOpen && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="ygt-modal-enter ygt-bezel-shell w-full max-w-md bg-neutral-100/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-white/15 shadow-2xl">
            <div className="ygt-bezel-core bg-background p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="font-heading text-sm font-black uppercase tracking-wider text-neutral-950 dark:text-white">
                  Editar Tarea
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditTaskModalOpen(false)}
                  className="ygt-glass-icon-btn w-8 h-8 text-neutral-500 dark:text-neutral-300"
                  aria-label="Cerrar modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditTask} className="space-y-4 font-sans text-xs">
                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Título de la Tarea *
                  </label>
                  <input
                    type="text"
                    value={editTaskTitle}
                    onChange={(e) => setEditTaskTitle(e.target.value)}
                    required
                    autoFocus
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                    Descripción (Opcional)
                  </label>
                  <textarea
                    rows="2"
                    value={editTaskDesc}
                    onChange={(e) => setEditTaskDesc(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-950/60 text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                      Dimensión / Faceta
                    </label>
                    <select
                      value={editTaskFacetId}
                      onChange={(e) => {
                        setEditTaskFacetId(e.target.value);
                        setEditTaskElementId('');
                      }}
                      className="w-full rounded-xl px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                    >
                      <option value="">Sin dimensión</option>
                      {facets.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const chosenFacet = facets.find((f) => f.id === editTaskFacetId);
                    const facetElems = Array.isArray(chosenFacet?.elements) ? chosenFacet.elements : [];
                    if (!editTaskFacetId || facetElems.length === 0) return null;
                    return (
                      <div>
                        <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                          Colección / Elemento
                        </label>
                        <select
                          value={editTaskElementId}
                          onChange={(e) => setEditTaskElementId(e.target.value)}
                          className="w-full rounded-xl px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                        >
                          <option value="">Sin elemento específico</option>
                          {facetElems.map((el) => (
                            <option key={el.id} value={el.id}>{el.name}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}

                  <div>
                    <label className="block text-neutral-500 uppercase tracking-wider mb-1.5">
                      Estado
                    </label>
                    <select
                      value={editTaskStatus}
                      onChange={(e) => setEditTaskStatus(e.target.value)}
                      className="w-full rounded-xl px-3 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-background text-neutral-900 dark:text-white"
                    >
                      <option value="pending">Pendiente</option>
                      <option value="completed">✓ Completada</option>
                      <option value="half">➖ Medio / Naranja</option>
                      <option value="missed">✗ Omitida / No</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditTaskModalOpen(false)}
                    className="ygt-glass-btn px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold uppercase hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-[transform,opacity] cursor-pointer"
                  >
                    {submitting ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
