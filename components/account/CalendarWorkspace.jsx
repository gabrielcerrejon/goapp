"use client";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useLocale } from "next-intl";
import useTasks from "@/hooks/useTasks";
import useFacets from "@/hooks/useFacets";
import { useAuth } from "@/contexts/AuthContext";
import CampusSyncPanel from "@/components/account/CampusSyncPanel";
import DayAgendaDetailedView from "@/components/account/DayAgendaDetailedView";
import MobilePushSettingsModal from "@/components/account/MobilePushSettingsModal";
import { resolveFacetColor, resolveTaskColor } from "@/lib/facets/colors";
import { getTaskCompactPresentation } from "@/lib/campus/taskPresentation";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  ListTodo,
  Plus,
  RefreshCw,
  Star,
  Check,
  Minus,
  X,
  Trash2,
} from "lucide-react";

const MONTH_NAMES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEKDAYS_ES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CalendarWorkspace() {
  const locale = useLocale() || "es-ES";
  const { user } = useAuth();
  const uid = user?.uid || null;
  const { facets } = useFacets();
  const {
    tasks,
    facetInboxTasks,
    importantTasks,
    isLoading,
    isSyncingCalendar,
    calendarSyncState,
    createTask,
    updateTaskStatus,
    toggleTaskImportance,
    deleteTask,
    processTaskWithGroq,
    syncCalendarEvents,
    getCalendarConfig,
    saveCalendarConfig,
  } = useTasks();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(toDateStr(today));
  const [viewMode, setViewMode] = useState("calendar"); // 'calendar' | 'agenda'
  const [pushModalOpen, setPushModalOpen] = useState(false);

  // Sync deep-link ?view=agenda&date=YYYY-MM-DD
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "agenda") {
      setViewMode("agenda");
    }
    const qDate = params.get("date");
    if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) {
      setSelectedDate(qDate);
    }
  }, []);

  // New task inline form
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newIsImportant, setNewIsImportant] = useState(false);
  const [newFacetId, setNewFacetId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [evaluatingTaskId, setEvaluatingTaskId] = useState(null);
  const [expandedTaskIds, setExpandedTaskIds] = useState({});

  // Optional .ics bridge settings panel
  const [icalPanelOpen, setIcalPanelOpen] = useState(false);
  const [icalInputUrl, setIcalInputUrl] = useState("");
  const [feedExportUrl, setFeedExportUrl] = useState("");
  const [savingIcal, setSavingIcal] = useState(false);

  const autoSyncLockRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);

  const toggleExpandTask = (taskId) => {
    setExpandedTaskIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  // Load iCal bridge config once per UID
  useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    getCalendarConfig()
      .then((cfg) => {
        if (!active || !cfg) return;
        setIcalInputUrl(cfg.privateIcalUrl || "");
        setFeedExportUrl(cfg.feedUrl || "");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid, getCalendarConfig]);

  // Keep facets in a ref so re-renders never restart the sync effect or trigger extra Firestore reads
  const facetsRef = useRef(facets);
  useEffect(() => {
    facetsRef.current = facets;
  }, [facets]);

  // Passive Two-Way Sync with Google Calendar (on open, every 10 min, and on focus with 3 min cooldown)
  const runSilentTwoWaySync = useCallback(
    async (forceCooldownSkip = false) => {
      if (!uid || autoSyncLockRef.current) return;
      const now = Date.now();
      if (!forceCooldownSkip && now - lastAutoSyncAtRef.current < 3 * 60 * 1000) return;

      autoSyncLockRef.current = true;
      lastAutoSyncAtRef.current = now;
      try {
        await syncCalendarEvents(facetsRef.current, { silent: true });
      } catch {
        // Silent background sync handles UI status through calendarSyncState
      } finally {
        autoSyncLockRef.current = false;
      }
    },
    [uid, syncCalendarEvents]
  );

  useEffect(() => {
    if (!uid || typeof window === "undefined") return undefined;

    runSilentTwoWaySync(true);

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        runSilentTwoWaySync(false);
      }
    }, 10 * 60 * 1000);

    const onWake = () => {
      if (document.visibilityState === "visible") {
        runSilentTwoWaySync(false);
      }
    };

    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
    };
  }, [uid, runSilentTwoWaySync]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Group tasks by YYYY-MM-DD
  const tasksByDate = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      let dStr = t.dueDate || t.date || "";
      if (!dStr && t.start?.dateTime) dStr = t.start.dateTime.slice(0, 10);
      if (!dStr && t.start?.date) dStr = t.start.date.slice(0, 10);
      if (!dStr && t.createdAtMs) dStr = toDateStr(new Date(t.createdAtMs));
      if (!dStr) dStr = toDateStr(new Date());
      const key = String(dStr).slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return map;
  }, [tasks]);

  // Calendar grid cells (Monday-first)
  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const lastDay = new Date(viewYear, viewMonth + 1, 0);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const cells = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dt = new Date(viewYear, viewMonth, d);
      cells.push({
        day: d,
        dateStr: toDateStr(dt),
        isToday: toDateStr(dt) === toDateStr(new Date()),
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDayTasks = tasksByDate[selectedDate] || [];

  const createTaskWithDetails = async ({
    title,
    description = "",
    dueDate,
    startTime = "",
    facetId = "",
    isImportant = false,
  }) => {
    const matchedFacet = facets.find((f) => f.id === facetId);
    const facetColor = resolveFacetColor(matchedFacet);
    const targetDay = dueDate || selectedDate;

    let dateIso = targetDay;
    let startIso = "";
    let endIso = "";

    if (startTime && /^\d{2}:\d{2}$/.test(startTime)) {
      const [hh, mm] = startTime.split(":").map(Number);
      const [yy, mo, dd] = targetDay.split("-").map(Number);
      const startDt = new Date(yy, mo - 1, dd, hh, mm, 0);
      const endDt = new Date(startDt.getTime() + 60 * 60 * 1000);
      dateIso = startDt.toISOString();
      startIso = startDt.toISOString();
      endIso = endDt.toISOString();
    }

    const createdTask = await createTask({
      title: title.trim(),
      description: description ? description.trim() : "",
      date: dateIso,
      dueDate: targetDay,
      ...(startIso ? { startIso, endIso } : {}),
      facetId: matchedFacet?.id || "",
      facetName: matchedFacet?.name || "",
      ...(facetColor?.colorId ? { colorId: facetColor.colorId, colorHex: facetColor.hex } : {}),
      isImportant: Boolean(isImportant),
      status: "pending",
    });

    if (!matchedFacet) {
      processTaskWithGroq(createdTask, facets)
        .then((res) => {
          if (res?.connected && res.matched && res.primary?.facetName) {
            toast.success(
              `IA asociada a ${res.primary.facetName}${
                res.primary.elementName ? ` > ${res.primary.elementName}` : ""
              }`
            );
          } else if (res?.connected && res.needsFacetInbox) {
            toast(
              `Sin colección compatible · Enviada al buzón IA (sugerencia: "${
                res.suggestion?.name || "Nueva colección"
              }")`
            );
          }
        })
        .catch(() => {});
    }

    return createdTask;
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSubmitting(true);
    try {
      await createTaskWithDetails({
        title: newTitle.trim(),
        dueDate: selectedDate,
        startTime: newTime,
        facetId: newFacetId,
        isImportant: newIsImportant,
      });
      setNewTitle("");
      setNewTime("");
      setNewIsImportant(false);
      toast.success("Bloque agendado para " + selectedDate);
    } catch (err) {
      toast.error("No se pudo crear la tarea.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAgendaTask = async (payload) => {
    try {
      await createTaskWithDetails(payload);
      toast.success("Bloque añadido a tu agenda (" + (payload?.dueDate || selectedDate) + ")");
    } catch {
      toast.error("No se pudo crear la tarea en la agenda.");
    }
  };

  const handleToggleImportantTask = async (taskId, nextImportant) => {
    try {
      await toggleTaskImportance(taskId, nextImportant);
      toast.success(
        nextImportant
          ? "Marcada como ⭐ Importante para avisos móviles"
          : "Marca de importante retirada"
      );
    } catch {
      toast.error("No se pudo actualizar la importancia.");
    }
  };

  const handleEvaluateCalendarTask = async (task, status) => {
    if (!task?.id || evaluatingTaskId) return;
    setEvaluatingTaskId(task.id);
    try {
      await updateTaskStatus(task.id, status);
      const statusLabel =
        status === "completed"
          ? "Completada"
          : status === "half"
          ? "Aplazada / Parcial"
          : "Omitida";
      toast.success(`Tarea marcada como ${statusLabel}`);

      const res = await processTaskWithGroq({ ...task, status }, facets).catch(() => null);
      if (res?.connected) {
        if (res.matched && res.primary?.facetName) {
          toast.success(
            `IA asociada: ${res.primary.facetName}${
              res.primary.elementName ? ` > ${res.primary.elementName}` : ""
            }`
          );
        } else if (res.needsFacetInbox) {
          toast(
            `Sin colección compatible · Enviada al buzón IA ("${
              res.suggestion?.name || "Nueva colección"
            }")`
          );
        }
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo actualizar la tarea.");
    } finally {
      setEvaluatingTaskId(null);
    }
  };

  const handleConnectGoogleInteractive = async () => {
    try {
      const res = await syncCalendarEvents(facets, { silent: false });
      toast.success(
        res?.count || res?.exportedCount
          ? `Sincronizado · ${res.count || 0} importados · ${res.exportedCount || 0} enviados a Google Calendar`
          : "Google Calendar conectado y sincronizado automáticamente"
      );
    } catch (err) {
      toast.error(err?.message || "No se pudo conectar Google Calendar");
    }
  };

  const handleSaveIcalUrl = async (e) => {
    e.preventDefault();
    setSavingIcal(true);
    try {
      const saved = await saveCalendarConfig(icalInputUrl);
      if (saved?.feedUrl) setFeedExportUrl(saved.feedUrl);
      toast.success("Enlace iCal guardado · Sincronizando eventos...");
      await syncCalendarEvents(facets, { silent: true });
    } catch (err) {
      toast.error(err?.message || "No se pudo guardar el enlace .ics");
    } finally {
      setSavingIcal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera (Double-Bezel) */}
      <section className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.5)]">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-6 sm:p-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-500">
                <CalendarIcon className="w-3.5 h-3.5" />
                <span>Agenda Bidireccional Automática</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Calendario
              </h1>
              <p className="text-xs sm:text-sm font-sans text-neutral-500 dark:text-neutral-400">
                Todo lo que añadas en Google Calendar o en tu agenda se refleja automáticamente en ambos sentidos.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
              <div
                role="tablist"
                aria-label="Modo de visualización de calendario"
                className="inline-flex p-1 rounded-full bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200/80 dark:border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "calendar"}
                  onClick={() => setViewMode("calendar")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-heading font-bold uppercase tracking-wider cursor-pointer ${
                    viewMode === "calendar"
                      ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-xs"
                      : "text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span>Calendario</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "agenda"}
                  data-testid="toggle-agenda-view-btn"
                  onClick={() => setViewMode("agenda")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-heading font-bold uppercase tracking-wider cursor-pointer ${
                    viewMode === "agenda"
                      ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-xs"
                      : "text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
                  }`}
                >
                  <ListTodo className="w-3.5 h-3.5" />
                  <span>Ver Agenda</span>
                </button>
              </div>

              <button
                type="button"
                data-testid="open-mobile-push-btn"
                onClick={() => setPushModalOpen(true)}
                className="ygt-glass-btn min-h-[36px] px-3.5 py-2 text-xs font-rounded font-semibold gap-1.5"
                title="Configurar notificaciones push en tu móvil para tareas importantes"
              >
                <Bell className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Avisos Móvil</span>
                {importantTasks.length > 0 && (
                  <span className="inline-flex items-center justify-center rounded-full bg-amber-500 text-white px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                    {importantTasks.length}
                  </span>
                )}
              </button>

              {calendarSyncState.status === "connected" ? (
                <span className="ygt-glass-pill ygt-glass-pill-success px-3.5 py-2 text-xs font-rounded font-semibold gap-2">
                  <span
                    className={`w-2 h-2 rounded-full bg-emerald-500 ${
                      isSyncingCalendar ? "animate-pulse" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {isSyncingCalendar
                      ? "Sincronizando..."
                      : "Google Calendar · Auto-sync activo"}
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectGoogleInteractive}
                  disabled={isSyncingCalendar}
                  className="group inline-flex items-center justify-between gap-3 pl-5 pr-2 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-[transform,opacity] duration-200 cursor-pointer"
                >
                  <span>
                    {isSyncingCalendar
                      ? "Conectando..."
                      : "Conectar Google Calendar"}
                  </span>
                  <span className="w-7 h-7 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingCalendar ? "animate-spin" : ""}`}
                    />
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIcalPanelOpen((v) => !v)}
                aria-expanded={icalPanelOpen}
                className="ygt-glass-btn min-h-[36px] px-3.5 py-2 text-xs font-rounded font-semibold gap-1.5"
                title="Enlace automático .ics para Google Calendar"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Suscripción .ics</span>
              </button>
            </div>
          </div>

          {/* Aviso claro si Google Calendar API sigue deshabilitada en Google Cloud */}
          {calendarSyncState.apiDisabled && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-rounded text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    Falta habilitar Google Calendar API en tu proyecto de Google Cloud
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90 leading-snug">
                    Pulsa el botón para activarla en Google Cloud (una sola vez) o usa el puente automático por URL <code className="font-mono">.ics</code>.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={
                    calendarSyncState.activationUrl ||
                    "https://console.developers.google.com/apis/api/calendar-json.googleapis.com/overview?project=326938899964"
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ygt-glass-btn min-h-[32px] px-3.5 py-1.5 text-xs font-rounded font-semibold gap-1.5"
                >
                  <span>Activar en Google Cloud</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => runSilentTwoWaySync(true)}
                  className="ygt-glass-btn min-h-[32px] px-3 py-1.5 text-xs font-rounded font-semibold"
                >
                  Reintentar
                </button>
              </div>
            </div>
          )}

          {/* Panel opcional de enlace bidireccional .ics (funciona aunque la API REST no esté activada) */}
          {icalPanelOpen && (
            <div className="pt-3 border-t border-neutral-200/70 dark:border-white/[0.08] grid grid-cols-1 md:grid-cols-2 gap-4 font-rounded text-xs">
              <div className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-white/10 space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  App → Google Calendar (Suscripción .ics)
                </span>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  En Google Calendar pulsa <strong>Otros calendarios (+) → Desde URL</strong> y pega este enlace para recibir todas tus tareas:
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={feedExportUrl}
                    className="flex-1 min-h-[34px] px-3 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 font-mono text-[11px] text-neutral-800 dark:text-neutral-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!feedExportUrl) return;
                      navigator.clipboard?.writeText(feedExportUrl);
                      toast.success("Enlace .ics copiado");
                    }}
                    className="ygt-glass-btn min-h-[34px] px-3 text-xs font-semibold gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleSaveIcalUrl}
                className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-white/10 space-y-2"
              >
                <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Google Calendar → App (Dirección secreta .ics)
                </span>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Copia tu <strong>Dirección secreta en formato iCal</strong> desde Ajustes de Google Calendar para auto-importarlo cada minuto:
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={icalInputUrl}
                    onChange={(e) => setIcalInputUrl(e.target.value)}
                    placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                    className="flex-1 min-h-[34px] px-3 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingIcal}
                    className="ygt-glass-btn min-h-[34px] px-3 text-xs font-semibold"
                  >
                    {savingIcal ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>

      {viewMode === "agenda" ? (
        <DayAgendaDetailedView
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          tasks={selectedDayTasks}
          facets={facets}
          isLoading={isLoading}
          evaluatingTaskId={evaluatingTaskId}
          onEvaluateTask={handleEvaluateCalendarTask}
          onToggleImportant={handleToggleImportantTask}
          onDeleteTask={deleteTask}
          onCreateAgendaTask={handleCreateAgendaTask}
          onOpenPushSettings={() => setPushModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ─── CALENDARIO MENSUAL (7 COLS) ─── */}
          <div className="lg:col-span-7 ygt-enter ygt-stagger-1 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
            <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white tabular-nums">
                  {MONTH_NAMES_ES[viewMonth]} {viewYear}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="ygt-glass-icon-btn w-9 h-9"
                    aria-label="Mes anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      setViewYear(now.getFullYear());
                      setViewMonth(now.getMonth());
                      setSelectedDate(toDateStr(now));
                    }}
                    className="ygt-glass-btn px-3.5 py-1.5 text-xs font-sans font-semibold"
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="ygt-glass-icon-btn w-9 h-9"
                    aria-label="Mes siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-sans font-semibold uppercase text-neutral-400">
                {WEEKDAYS_ES.map((w) => (
                  <div key={w} className="py-1.5">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="aspect-square" />;
                  }
                  const dayTasks = tasksByDate[cell.dateStr] || [];
                  const isSelected = selectedDate === cell.dateStr;

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateStr)}
                      className={`aspect-square rounded-2xl flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-[transform,background-color,color,border-color] duration-150 active:scale-[0.96] cursor-pointer relative ${
                        isSelected
                          ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-sm"
                          : cell.isToday
                          ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/35"
                          : "bg-neutral-50/80 dark:bg-neutral-950/60 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      }`}
                    >
                      <span className="font-sans tabular-nums">{cell.day}</span>
                      {dayTasks.length > 0 && (
                        <div className="flex items-center gap-0.5">
                          {dayTasks.slice(0, 3).map((t, i) => {
                            const taskColor = resolveTaskColor(t, facets);
                            const customStyle =
                              taskColor && t.status !== "missed"
                                ? { backgroundColor: taskColor.hex }
                                : undefined;
                            return (
                              <span
                                key={i}
                                style={customStyle}
                                className={`w-1.5 h-1.5 rounded-full ${
                                  customStyle
                                    ? ""
                                    : t.status === "completed"
                                    ? "bg-emerald-500"
                                    : t.status === "half"
                                    ? "bg-amber-500"
                                    : t.status === "missed"
                                    ? "bg-red-500"
                                    : isSelected
                                    ? "bg-white/70 dark:bg-neutral-900/60"
                                    : "bg-cyan-500"
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ─── AGENDA DEL DÍA SELECCIONADO (5 COLS) ─── */}
          <div className="lg:col-span-5 ygt-enter ygt-stagger-2 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
            <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-6 space-y-5 flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200/70 dark:border-white/10 gap-2">
                <div>
                  <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-400">
                    Día Seleccionado
                  </span>
                  <h3 className="text-base font-heading font-black uppercase text-neutral-950 dark:text-white tabular-nums">
                    {selectedDate}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {facetInboxTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent("ygt:open-facet-inbox"))}
                      className="ygt-glass-pill ygt-glass-pill-warn text-[11px] font-semibold px-2.5 py-1 cursor-pointer tabular-nums"
                    >
                      Buzón IA ({facetInboxTasks.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewMode("agenda")}
                    className="ygt-glass-btn px-2.5 py-1 text-[11px] font-semibold gap-1"
                  >
                    <ListTodo className="w-3 h-3" />
                    <span>Ver Agenda</span>
                  </button>
                  <span className="ygt-glass-pill text-xs font-medium px-3 py-1 tabular-nums">
                    {selectedDayTasks.length}{" "}
                    {selectedDayTasks.length === 1 ? "bloque" : "bloques"}
                  </span>
                </div>
              </div>

              {/* Formulario rápido para añadir bloque al día */}
              <form onSubmit={handleCreateTask} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Añadir objetivo o bloque para este día..."
                    className="flex-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2.5 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !newTitle.trim()}
                    className="px-3.5 py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 active:scale-[0.96] disabled:opacity-40 transition-[transform,opacity] duration-150 cursor-pointer"
                    aria-label="Añadir bloque"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {facets.length > 0 && (
                    <select
                      value={newFacetId}
                      onChange={(e) => setNewFacetId(e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 focus:outline-none"
                    >
                      <option value="">Dimensión auto (VAXUR AI)</option>
                      {facets.map((f) => {
                        const fc = resolveFacetColor(f);
                        return (
                          <option key={f.id} value={f.id}>
                            {fc ? `● ${f.name} (${fc.label})` : f.name}
                          </option>
                        );
                      })}
                    </select>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      title="Hora opcional"
                      className="flex-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-2.5 py-2 text-xs font-mono text-neutral-700 dark:text-neutral-300"
                    />
                    <button
                      type="button"
                      onClick={() => setNewIsImportant((v) => !v)}
                      aria-pressed={newIsImportant}
                      title="Marcar como importante (notificar al móvil)"
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        newIsImportant
                          ? "border-amber-400 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                          : "border-neutral-200 dark:border-white/10 text-neutral-500 hover:text-amber-500"
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${newIsImportant ? "fill-current" : ""}`} />
                    </button>
                  </div>
                </div>
              </form>

              {/* Lista de bloques/tareas del día (con crossfade al cambiar día) */}
              <div
                key={selectedDate}
                className="ygt-enter flex-1 space-y-2.5 overflow-y-auto max-h-[380px]"
              >
                {isLoading ? (
                  <div className="space-y-2">
                    <div className="h-14 rounded-2xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
                    <div className="h-14 rounded-2xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
                  </div>
                ) : selectedDayTasks.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      No hay bloques agendados para este día.
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Añade uno arriba o sincroniza tu Google Calendar.
                    </p>
                  </div>
                ) : (
                  selectedDayTasks.map((task) => {
                    const isCampusTask = Boolean(
                      task.campusTaskKey ||
                        task.moodleUrl ||
                        task.professor ||
                        task.courseName ||
                        /^\[[^\]]+\]/.test(String(task.title || ""))
                    );
                    const p = isCampusTask ? getTaskCompactPresentation(task) : null;
                    const isExpanded = Boolean(expandedTaskIds[task.id]);
                    const taskColor = resolveTaskColor(task, facets);

                    return (
                      <div
                        key={task.id}
                        style={
                          taskColor
                            ? { borderLeftColor: taskColor.hex, borderLeftWidth: "4px" }
                            : undefined
                        }
                        className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            {p ? (
                              <p
                                className={`text-xs font-rounded font-semibold ${
                                  task.status === "completed"
                                    ? "line-through text-neutral-400"
                                    : "text-neutral-900 dark:text-white"
                                }`}
                              >
                                <span
                                  style={taskColor ? { color: taskColor.hex } : undefined}
                                  className="font-bold text-cyan-700 dark:text-cyan-400"
                                >
                                  {p.courseAbbr};
                                </span>{" "}
                                <span>{p.generalConcept}</span>
                              </p>
                            ) : (
                              <p
                                className={`text-xs font-semibold ${
                                  task.status === "completed"
                                    ? "line-through text-neutral-400"
                                    : "text-neutral-900 dark:text-white"
                                }`}
                              >
                                {task.title}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              {p ? (
                                <span className="text-[11px] font-rounded text-neutral-500 dark:text-neutral-400 tabular-nums inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 opacity-60" aria-hidden="true" />
                                  {p.dueFormatted}
                                </span>
                              ) : (
                                <>
                                  {task.date && String(task.date).includes("T") && (
                                    <span className="text-[11px] font-rounded text-neutral-500 dark:text-neutral-400 tabular-nums inline-flex items-center gap-1">
                                      <Clock className="w-3 h-3 opacity-60" aria-hidden="true" />
                                      {new Date(task.date).toLocaleTimeString("es-ES", {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  )}
                                  {task.facetName && (
                                    <span
                                      style={taskColor ? { color: taskColor.hex } : undefined}
                                      className="inline-flex items-center gap-1 text-[11px] font-sans font-semibold uppercase text-cyan-600 dark:text-cyan-400"
                                    >
                                      {taskColor && (
                                        <span
                                          className="w-2 h-2 rounded-full shrink-0"
                                          style={{ backgroundColor: taskColor.hex }}
                                        />
                                      )}
                                      {task.facetName}
                                    </span>
                                  )}
                                </>
                              )}
                              {(task.source === "google_calendar" || task.googleEventId) && (
                                <span className="ygt-glass-pill ygt-glass-pill-accent text-[10px] font-semibold px-2 py-0.5">
                                  Google Calendar
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleImportantTask(task.id, !task.isImportant)}
                              title={
                                task.isImportant
                                  ? "Importante activo (notificar al móvil)"
                                  : "Marcar como importante"
                              }
                              aria-pressed={Boolean(task.isImportant)}
                              className={`p-1 transition-colors cursor-pointer ${
                                task.isImportant
                                  ? "text-amber-500"
                                  : "text-neutral-400 hover:text-amber-500"
                              }`}
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${task.isImportant ? "fill-current" : ""}`}
                              />
                            </button>

                            {p && (
                              <button
                                type="button"
                                onClick={() => toggleExpandTask(task.id)}
                                className="ygt-glass-btn min-h-[26px] px-2.5 py-1 text-[11px] font-rounded font-semibold"
                              >
                                {isExpanded ? "Ocultar info" : "Más info"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              className="p-1 text-neutral-400 hover:text-red-500 transition-colors cursor-pointer"
                              aria-label="Eliminar tarea"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {p && isExpanded && (
                          <div className="pt-2.5 border-t border-neutral-200/70 dark:border-white/[0.08] space-y-2 text-[11px] font-rounded text-neutral-600 dark:text-neutral-300">
                            <div>
                              <span className="font-bold uppercase tracking-wider text-[10px] text-neutral-400 block">
                                Asignatura en el Aula
                              </span>
                              <p className="font-medium text-neutral-900 dark:text-white">
                                {p.rawCourseName}
                              </p>
                            </div>
                            <div>
                              <span className="font-bold uppercase tracking-wider text-[10px] text-neutral-400 block">
                                Profesorado
                              </span>
                              <p className="font-medium text-neutral-900 dark:text-white">
                                {p.professor}
                              </p>
                            </div>
                            <div>
                              <span className="font-bold uppercase tracking-wider text-[10px] text-neutral-400 block">
                                Tarea y detalles del Aula
                              </span>
                              <p className="font-semibold text-neutral-900 dark:text-white">
                                {p.rawTaskTitle}
                              </p>
                              {p.rawDetails && (
                                <p className="text-neutral-500 dark:text-neutral-400 leading-relaxed mt-0.5">
                                  {p.rawDetails}
                                </p>
                              )}
                            </div>
                            {p.moodleUrl && (
                              <div className="pt-1 flex justify-end">
                                <a
                                  href={p.moodleUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ygt-glass-btn min-h-[30px] px-3 py-1 text-[11px] font-rounded font-semibold gap-1.5 text-neutral-900 dark:text-white"
                                >
                                  <span>Ir a la tarea</span>
                                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                </a>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Controles rápidos de auditoría */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={evaluatingTaskId === task.id}
                            onClick={() => handleEvaluateCalendarTask(task, "completed")}
                            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer ${
                              task.status === "completed"
                                ? "bg-emerald-500 text-white"
                                : "bg-white dark:bg-neutral-900 text-neutral-500 hover:text-emerald-600 border border-neutral-200 dark:border-white/10"
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            <span>Hecho</span>
                          </button>
                          <button
                            type="button"
                            disabled={evaluatingTaskId === task.id}
                            onClick={() => handleEvaluateCalendarTask(task, "half")}
                            title="Aplazar / Parcial (50%)"
                            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer ${
                              task.status === "half"
                                ? "bg-amber-500 text-white"
                                : "bg-white dark:bg-neutral-900 text-neutral-500 hover:text-amber-600 border border-neutral-200 dark:border-white/10"
                            }`}
                          >
                            <Minus className="w-3 h-3" />
                            <span>Aplazar</span>
                          </button>
                          <button
                            type="button"
                            disabled={evaluatingTaskId === task.id}
                            onClick={() => handleEvaluateCalendarTask(task, "missed")}
                            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer ${
                              task.status === "missed"
                                ? "bg-red-500 text-white"
                                : "bg-white dark:bg-neutral-900 text-neutral-500 hover:text-red-600 border border-neutral-200 dark:border-white/10"
                            }`}
                          >
                            <X className="w-3 h-3" />
                            <span>Omitido</span>
                          </button>
                        </div>

                        {task.needsFacetInbox && !task.facetId && (
                          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-sans text-amber-700 dark:text-amber-300">
                            <span className="truncate">
                              En buzón IA · Sugerencia: &ldquo;{task.facetSuggestion?.name || "Nueva colección"}&rdquo;
                            </span>
                            <button
                              type="button"
                              onClick={() => window.dispatchEvent(new CustomEvent("ygt:open-facet-inbox"))}
                              className="font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
                            >
                              Resolver
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── UNIVERSIDAD · CAMPUS SYNC & GOOGLE CALENDAR ─── */}
      <CampusSyncPanel variant="full" />

      {/* ─── MODAL DE NOTIFICACIONES AL MÓVIL (WEB PUSH PWA) ─── */}
      <MobilePushSettingsModal
        open={pushModalOpen}
        onClose={() => setPushModalOpen(false)}
        importantTasks={importantTasks}
        locale={locale}
      />
    </div>
  );
}
