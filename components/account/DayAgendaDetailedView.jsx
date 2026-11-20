"use client";

import React, { useMemo, useState } from "react";
import { resolveTaskColor, resolveFacetColor } from "@/lib/facets/colors";
import { getTaskCompactPresentation } from "@/lib/campus/taskPresentation";
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Folder,
  Layers,
  MapPin,
  Minus,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";

function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  const dt = Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)
    ? new Date(y, m - 1, d)
    : new Date();
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatLongDateEs(dateStr) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function extractTimeMeta(task) {
  const startRaw = task.startIso || task.date || "";
  const endRaw = task.endIso || "";
  const hasClock =
    (typeof startRaw === "string" && startRaw.includes("T")) ||
    (typeof task.date === "string" && task.date.includes("T"));

  if (!hasClock) {
    return {
      isTimed: false,
      sortMinutes: -1,
      timeLabel: "Todo el día",
      hourBucket: null,
    };
  }

  const startDate = new Date(startRaw);
  if (Number.isNaN(startDate.getTime())) {
    return {
      isTimed: false,
      sortMinutes: -1,
      timeLabel: "Todo el día",
      hourBucket: null,
    };
  }

  const startLabel = startDate.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
  let rangeLabel = startLabel;
  if (endRaw) {
    const endDate = new Date(endRaw);
    if (!Number.isNaN(endDate.getTime()) && endDate.getTime() > startDate.getTime()) {
      const endLabel = endDate.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });
      rangeLabel = `${startLabel} – ${endLabel}`;
    }
  }

  return {
    isTimed: true,
    sortMinutes: startDate.getHours() * 60 + startDate.getMinutes(),
    timeLabel: rangeLabel,
    hourBucket: `${String(startDate.getHours()).padStart(2, "0")}:00`,
  };
}

export default function DayAgendaDetailedView({
  selectedDate,
  onSelectDate,
  tasks = [],
  facets = [],
  isLoading = false,
  evaluatingTaskId = null,
  onEvaluateTask,
  onToggleImportant,
  onDeleteTask,
  onCreateAgendaTask,
  onOpenPushSettings,
}) {
  const [facetFilterId, setFacetFilterId] = useState("all");
  const [onlyImportant, setOnlyImportant] = useState(false);

  // Detailed agenda quick-add form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [useAllDay, setUseAllDay] = useState(false);
  const [facetId, setFacetId] = useState("");
  const [isImportant, setIsImportant] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dayStats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === "completed").length;
    const important = tasks.filter(
      (t) => Boolean(t.isImportant) && t.status !== "completed" && t.status !== "missed"
    ).length;
    const pending = tasks.filter((t) => t.status === "pending").length;
    return { total, completed, important, pending };
  }, [tasks]);

  const facetsUsedToday = useMemo(() => {
    const seen = new Map();
    for (const t of tasks) {
      if (t.facetId && t.facetName && !seen.has(t.facetId)) {
        const matchedFacet = facets.find((f) => f.id === t.facetId);
        const colorMeta = resolveFacetColor(matchedFacet) || resolveTaskColor(t, facets);
        seen.set(t.facetId, {
          id: t.facetId,
          name: matchedFacet?.name || t.facetName,
          hex: colorMeta?.hex || "#039be5",
        });
      }
    }
    return Array.from(seen.values());
  }, [tasks, facets]);

  const enrichedSortedTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (facetFilterId !== "all" && t.facetId !== facetFilterId) return false;
        if (onlyImportant && !t.isImportant) return false;
        return true;
      })
      .map((t) => ({
        task: t,
        time: extractTimeMeta(t),
        color: resolveTaskColor(t, facets),
      }))
      .sort((a, b) => {
        if (a.time.isTimed !== b.time.isTimed) return a.time.isTimed ? 1 : -1;
        if (a.time.sortMinutes !== b.time.sortMinutes) {
          return a.time.sortMinutes - b.time.sortMinutes;
        }
        return Boolean(b.task.isImportant) - Boolean(a.task.isImportant);
      });
  }, [tasks, facetFilterId, onlyImportant, facets]);

  const allDayItems = useMemo(
    () => enrichedSortedTasks.filter((item) => !item.time.isTimed),
    [enrichedSortedTasks]
  );

  const timedItems = useMemo(
    () => enrichedSortedTasks.filter((item) => item.time.isTimed),
    [enrichedSortedTasks]
  );

  const handleSubmitNew = async (e) => {
    e.preventDefault();
    if (!title.trim() || !onCreateAgendaTask) return;
    setSubmitting(true);
    try {
      await onCreateAgendaTask({
        title: title.trim(),
        description: description.trim(),
        dueDate: selectedDate,
        startTime: useAllDay ? "" : startTime,
        facetId,
        isImportant,
      });
      setTitle("");
      setDescription("");
      setIsImportant(false);
    } finally {
      setSubmitting(false);
    }
  };

  const renderAgendaCard = ({ task, time, color }) => {
    const isCampusTask = Boolean(
      task.campusTaskKey ||
        task.moodleUrl ||
        task.professor ||
        task.courseName ||
        /^\[[^\]]+\]/.test(String(task.title || ""))
    );
    const p = isCampusTask ? getTaskCompactPresentation(task) : null;
    const accentHex = color?.hex || "#039be5";

    return (
      <article
        key={task.id}
        data-testid={`agenda-task-card-${task.id}`}
        style={{ borderLeftColor: accentHex, borderLeftWidth: "5px" }}
        className="rounded-2xl border border-neutral-200/90 dark:border-white/12 bg-white dark:bg-neutral-900/95 p-4 sm:p-5 shadow-xs space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 space-y-2 flex-1">
            {/* Top metadata badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold"
                style={{
                  backgroundColor: color?.softBg || "rgba(3, 155, 229, 0.12)",
                  color: accentHex,
                }}
              >
                <Clock className="w-3 h-3" />
                <span>{time.timeLabel}</span>
              </span>

              {task.facetName && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    borderColor: color?.borderHex || "rgba(3, 155, 229, 0.40)",
                    backgroundColor: color?.softBg || "rgba(3, 155, 229, 0.08)",
                    color: accentHex,
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: accentHex }}
                  />
                  <span>{task.facetName}</span>
                </span>
              )}

              {task.elementName && (
                <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
                  <Layers className="w-3 h-3 text-neutral-400" />
                  <span>{task.elementName}</span>
                </span>
              )}

              {(task.source === "google_calendar" || task.googleEventId) && (
                <span className="ygt-glass-pill ygt-glass-pill-accent text-[10px] font-semibold px-2 py-0.5">
                  Google Calendar
                </span>
              )}

              {task.isImportant && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Importante</span>
                </span>
              )}
            </div>

            {/* Task Title */}
            <div>
              {p ? (
                <h4
                  className={`text-sm sm:text-base font-heading font-bold tracking-tight ${
                    task.status === "completed"
                      ? "line-through text-neutral-400"
                      : "text-neutral-950 dark:text-white"
                  }`}
                >
                  <span style={{ color: accentHex }}>{p.courseAbbr};</span>{" "}
                  <span>{p.generalConcept}</span>
                </h4>
              ) : (
                <h4
                  className={`text-sm sm:text-base font-heading font-bold tracking-tight ${
                    task.status === "completed"
                      ? "line-through text-neutral-400"
                      : "text-neutral-950 dark:text-white"
                  }`}
                >
                  {task.title}
                </h4>
              )}
            </div>

            {/* Full detailed description / course / location */}
            {(task.description || p?.rawDetails || task.location || p?.professor) && (
              <div className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {p?.rawCourseName && (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    <strong className="text-neutral-700 dark:text-neutral-200">Asignatura:</strong>{" "}
                    {p.rawCourseName}
                    {p.professor ? ` · Prof. ${p.professor}` : ""}
                  </p>
                )}
                {p?.rawTaskTitle && (
                  <p className="font-medium text-neutral-800 dark:text-neutral-200">
                    {p.rawTaskTitle}
                  </p>
                )}
                {(p?.rawDetails || task.description) && (
                  <p className="whitespace-pre-line text-neutral-600 dark:text-neutral-300">
                    {p?.rawDetails || task.description}
                  </p>
                )}
                {task.location && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{task.location}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Action Controls (Importance star, External Link, Delete) */}
          <div className="flex items-center gap-1.5 shrink-0 self-start">
            <button
              type="button"
              onClick={() => onToggleImportant?.(task.id, !task.isImportant)}
              title={
                task.isImportant
                  ? "Quitar marca de importante"
                  : "Marcar como importante (notificar al móvil)"
              }
              aria-pressed={Boolean(task.isImportant)}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                task.isImportant
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : "border-neutral-200 dark:border-neutral-800 text-neutral-400 hover:text-amber-500"
              }`}
            >
              <Star className={`w-4 h-4 ${task.isImportant ? "fill-current" : ""}`} />
            </button>

            {(p?.moodleUrl || task.googleHtmlLink) && (
              <a
                href={p?.moodleUrl || task.googleHtmlLink}
                target="_blank"
                rel="noopener noreferrer"
                title={p?.moodleUrl ? "Abrir en Campus" : "Abrir en Google Calendar"}
                className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <button
              type="button"
              onClick={() => onDeleteTask?.(task.id)}
              title="Eliminar tarea"
              className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-400 hover:text-red-500 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom quick evaluation buttons */}
        <div className="flex items-center gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
          <button
            type="button"
            disabled={evaluatingTaskId === task.id}
            onClick={() => onEvaluateTask?.(task, "completed")}
            className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer ${
              task.status === "completed"
                ? "bg-emerald-500 text-white"
                : "bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 hover:text-emerald-600 border border-neutral-200 dark:border-white/10"
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Hecho</span>
          </button>
          <button
            type="button"
            disabled={evaluatingTaskId === task.id}
            onClick={() => onEvaluateTask?.(task, "half")}
            className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer ${
              task.status === "half"
                ? "bg-amber-500 text-white"
                : "bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 hover:text-amber-600 border border-neutral-200 dark:border-white/10"
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
            <span>Aplazar</span>
          </button>
          <button
            type="button"
            disabled={evaluatingTaskId === task.id}
            onClick={() => onEvaluateTask?.(task, "missed")}
            className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer ${
              task.status === "missed"
                ? "bg-red-500 text-white"
                : "bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 hover:text-red-600 border border-neutral-200 dark:border-white/10"
            }`}
          >
            <X className="w-3.5 h-3.5" />
            <span>Omitido</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <div data-testid="detailed-agenda-view" className="space-y-6">
      {/* Agenda Day Navigator & Metrics */}
      <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400">
                <CalendarIcon className="w-3.5 h-3.5" />
                <span>Agenda Detallada del Día</span>
              </span>
              <h2 className="text-xl sm:text-2xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white capitalize">
                {formatLongDateEs(selectedDate)}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectDate?.(shiftDateStr(selectedDate, -1))}
                className="ygt-glass-icon-btn w-9 h-9"
                aria-label="Día anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onSelectDate?.(e.target.value)}
                className="min-h-[36px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 text-xs font-mono text-neutral-900 dark:text-white"
              />

              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  const yy = now.getFullYear();
                  const mm = String(now.getMonth() + 1).padStart(2, "0");
                  const dd = String(now.getDate()).padStart(2, "0");
                  onSelectDate?.(`${yy}-${mm}-${dd}`);
                }}
                className="ygt-glass-btn min-h-[36px] px-3.5 text-xs font-semibold"
              >
                Hoy
              </button>

              <button
                type="button"
                onClick={() => onSelectDate?.(shiftDateStr(selectedDate, 1))}
                className="ygt-glass-icon-btn w-9 h-9"
                aria-label="Día siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {onOpenPushSettings && (
                <button
                  type="button"
                  onClick={onOpenPushSettings}
                  className="ygt-glass-btn min-h-[36px] px-3.5 text-xs font-semibold gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Avisos Móvil</span>
                </button>
              )}
            </div>
          </div>

          {/* Day Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/50 px-3.5 py-2.5">
              <span className="text-[10px] font-mono uppercase text-neutral-500">Total del día</span>
              <p className="text-lg font-heading font-black text-neutral-950 dark:text-white tabular-nums">
                {dayStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/50 px-3.5 py-2.5">
              <span className="text-[10px] font-mono uppercase text-neutral-500">Pendientes</span>
              <p className="text-lg font-heading font-black text-sky-600 dark:text-sky-400 tabular-nums">
                {dayStats.pending}
              </p>
            </div>
            <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/50 px-3.5 py-2.5">
              <span className="text-[10px] font-mono uppercase text-neutral-500">Completadas</span>
              <p className="text-lg font-heading font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {dayStats.completed}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5">
              <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-300">
                Importantes ⭐
              </span>
              <p className="text-lg font-heading font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {dayStats.important}
              </p>
            </div>
          </div>

          {/* Facet color & importance filter bar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setFacetFilterId("all")}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
                facetFilterId === "all"
                  ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-transparent"
                  : "border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300"
              }`}
            >
              Todas las facetas ({tasks.length})
            </button>

            {facetsUsedToday.map((f) => {
              const active = facetFilterId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFacetFilterId(active ? "all" : f.id)}
                  style={{
                    borderColor: f.hex,
                    backgroundColor: active ? f.hex : "transparent",
                    color: active ? "#ffffff" : f.hex,
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? "#ffffff" : f.hex }}
                  />
                  <span>{f.name}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setOnlyImportant((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                onlyImportant
                  ? "bg-amber-500 text-white border-amber-500"
                  : "border-neutral-200 dark:border-neutral-800 text-amber-600 dark:text-amber-400"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${onlyImportant ? "fill-current" : ""}`} />
              <span>Solo importantes</span>
            </button>
          </div>
        </div>
      </div>

      {/* Create detailed task form for this day */}
      <form
        onSubmit={handleSubmitNew}
        className="rounded-2xl border border-neutral-200/90 dark:border-white/10 bg-white dark:bg-neutral-900/95 p-4 sm:p-5 space-y-3 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
            Añadir bloque detallado a tu agenda ({selectedDate})
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 cursor-pointer">
            <input
              type="checkbox"
              checked={isImportant}
              onChange={(e) => setIsImportant(e.target.checked)}
              className="accent-amber-500 h-3.5 w-3.5"
            />
            <Star className={`w-3.5 h-3.5 ${isImportant ? "fill-current" : ""}`} />
            <span>Importante (avisar al móvil)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título de la tarea o bloque..."
            className="sm:col-span-5 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2 text-xs text-neutral-900 dark:text-white outline-none focus:border-sky-500"
          />

          <select
            value={facetId}
            onChange={(e) => setFacetId(e.target.value)}
            className="sm:col-span-3 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-800 dark:text-neutral-200 outline-none focus:border-sky-500"
          >
            <option value="">Faceta automática (IA)</option>
            {facets.map((f) => {
              const fc = resolveFacetColor(f);
              return (
                <option key={f.id} value={f.id}>
                  {fc ? `● ${f.name} (${fc.label})` : f.name}
                </option>
              );
            })}
          </select>

          <div className="sm:col-span-3 flex items-center gap-2">
            <input
              type="time"
              disabled={useAllDay}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="flex-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-2.5 py-2 text-xs font-mono text-neutral-900 dark:text-white disabled:opacity-40"
            />
            <label className="text-[11px] font-mono text-neutral-500 flex items-center gap-1 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={useAllDay}
                onChange={(e) => setUseAllDay(e.target.checked)}
                className="accent-sky-600"
              />
              <span>Día</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="sm:col-span-1 inline-flex items-center justify-center rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 py-2 px-3 hover:opacity-90 disabled:opacity-40 cursor-pointer"
            aria-label="Añadir bloque a la agenda"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Notas detalladas, subobjetivos o enlace (opcional)..."
          className="w-full rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 py-2 text-xs text-neutral-900 dark:text-white outline-none focus:border-sky-500"
        />
      </form>

      {/* Detailed Agenda Content */}
      {isLoading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-2xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
          <div className="h-24 rounded-2xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
        </div>
      ) : enrichedSortedTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 p-12 text-center space-y-2">
          <Folder className="w-8 h-8 mx-auto text-neutral-400" />
          <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">
            Tu agenda para este día está despejada.
          </p>
          <p className="text-xs text-neutral-500">
            Añade un bloque arriba o cambia los filtros para ver todas tus facetas.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {allDayItems.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                <span>Todo el día / Entregas ({allDayItems.length})</span>
              </div>
              <div className="space-y-3">{allDayItems.map(renderAgendaCard)}</div>
            </section>
          )}

          {timedItems.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                <Clock className="w-3.5 h-3.5" />
                <span>Cronología horaria del día ({timedItems.length})</span>
              </div>
              <div className="space-y-3">{timedItems.map(renderAgendaCard)}</div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
