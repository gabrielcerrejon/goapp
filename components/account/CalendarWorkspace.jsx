"use client";

import React, { useState, useMemo } from "react";
import useTasks from "@/hooks/useTasks";
import useFacets from "@/hooks/useFacets";
import CampusSyncPanel from "@/components/account/CampusSyncPanel";
import toast from "react-hot-toast";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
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
  const { facets } = useFacets();
  const {
    tasks,
    isLoading,
    isSyncingCalendar,
    createTask,
    updateTaskStatus,
    deleteTask,
    processTaskWithGroq,
    syncCalendarEvents,
  } = useTasks();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(toDateStr(today));

  // New task inline form
  const [newTitle, setNewTitle] = useState("");
  const [newFacetId, setNewFacetId] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSubmitting(true);
    try {
      const matchedFacet = facets.find((f) => f.id === newFacetId);
      const createdTask = await createTask({
        title: newTitle.trim(),
        dueDate: selectedDate,
        facetId: matchedFacet?.id || '',
        facetName: matchedFacet?.name || '',
        status: "pending",
      });
      if (facets.length > 0) {
        processTaskWithGroq(createdTask, facets).catch(() => {});
      }
      setNewTitle("");
      toast.success("Bloque agendado para " + selectedDate);
    } catch (err) {
      toast.error("No se pudo crear la tarea.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncCalendar = async () => {
    try {
      const res = await syncCalendarEvents(facets);
      toast.success(
        res?.count
          ? `Se importaron ${res.count} eventos de Google Calendar`
          : "Calendario sincronizado y al día"
      );
    } catch (err) {
      toast.error(err?.message || "No se pudo sincronizar Google Calendar");
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera (Double-Bezel) */}
      <section className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.5)]">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-neutral-500">
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Agenda y Bloques Diarios</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
              Calendario
            </h1>
            <p className="text-xs sm:text-sm font-sans text-neutral-500 dark:text-neutral-400">
              Organiza tus días, sincroniza con Google Calendar y evalúa lo que cumpliste.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSyncCalendar}
            disabled={isSyncingCalendar}
            className="group inline-flex items-center justify-between gap-3 pl-5 pr-2 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-[transform,opacity] duration-200 cursor-pointer shrink-0 self-start sm:self-center"
          >
            <span>
              {isSyncingCalendar ? "Sincronizando..." : "Sincronizar Google Calendar"}
            </span>
            <span className="w-7 h-7 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingCalendar ? "animate-spin" : ""}`}
              />
            </span>
          </button>
        </div>
      </section>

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
                  className="p-2 rounded-full border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.95] transition-[transform,background-color] duration-150 cursor-pointer"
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
                  className="px-3 py-1.5 rounded-full text-[11px] font-heading font-bold uppercase tracking-wider border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.96] transition-[transform,background-color] duration-150 cursor-pointer"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-2 rounded-full border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.95] transition-[transform,background-color] duration-150 cursor-pointer"
                  aria-label="Mes siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-mono uppercase text-neutral-400">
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
                    <span className="font-mono tabular-nums">{cell.day}</span>
                    {dayTasks.length > 0 && (
                      <div className="flex items-center gap-0.5">
                        {dayTasks.slice(0, 3).map((t, i) => (
                          <span
                            key={i}
                            className={`w-1.5 h-1.5 rounded-full ${
                              t.status === "completed"
                                ? "bg-emerald-500"
                                : t.status === "half"
                                ? "bg-amber-500"
                                : t.status === "missed" || t.colorId === "11" || t.campusTaskKey
                                ? "bg-red-500"
                                : isSelected
                                ? "bg-white/70 dark:bg-neutral-900/60"
                                : "bg-cyan-500"
                            }`}
                          />
                        ))}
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
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200/70 dark:border-white/10">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                  Día Seleccionado
                </span>
                <h3 className="text-base font-heading font-black uppercase text-neutral-950 dark:text-white tabular-nums">
                  {selectedDate}
                </h3>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 tabular-nums">
                {selectedDayTasks.length}{" "}
                {selectedDayTasks.length === 1 ? "bloque" : "bloques"}
              </span>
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
              {facets.length > 0 && (
                <select
                  value={newFacetId}
                  onChange={(e) => setNewFacetId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 focus:outline-none"
                >
                  <option value="">Dimensión general (sin asignar)</option>
                  {facets.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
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
                selectedDayTasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold ${
                            task.status === "completed"
                              ? "line-through text-neutral-400"
                              : "text-neutral-900 dark:text-white"
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.facetName && (
                          <span
                            className={`text-[10px] font-mono uppercase ${
                              task.colorId === "11" || task.campusTaskKey
                                ? "text-red-600 dark:text-red-400"
                                : "text-cyan-600 dark:text-cyan-400"
                            }`}
                          >
                            {task.facetName}
                            {task.professor ? ` · ${task.professor}` : ""}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        className="p-1 text-neutral-400 hover:text-red-500 transition-colors cursor-pointer"
                        aria-label="Eliminar tarea"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Controles rápidos de auditoría */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateTaskStatus(task.id, "completed");
                          processTaskWithGroq({ ...task, status: "completed" }, facets).catch(() => {});
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-[background-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer ${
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
                        onClick={async () => {
                          await updateTaskStatus(task.id, "half");
                          processTaskWithGroq({ ...task, status: "half" }, facets).catch(() => {});
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-[background-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer ${
                          task.status === "half"
                            ? "bg-amber-500 text-white"
                            : "bg-white dark:bg-neutral-900 text-neutral-500 hover:text-amber-600 border border-neutral-200 dark:border-white/10"
                        }`}
                      >
                        <Minus className="w-3 h-3" />
                        <span>Medio</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateTaskStatus(task.id, "missed");
                          processTaskWithGroq({ ...task, status: "missed" }, facets).catch(() => {});
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1 transition-[background-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer ${
                          task.status === "missed"
                            ? "bg-red-500 text-white"
                            : "bg-white dark:bg-neutral-900 text-neutral-500 hover:text-red-600 border border-neutral-200 dark:border-white/10"
                        }`}
                      >
                        <X className="w-3 h-3" />
                        <span>Omitido</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── UNIVERSIDAD · CAMPUS SYNC & GOOGLE CALENDAR ROJO ─── */}
      <CampusSyncPanel variant="full" />
    </div>
  );
}
