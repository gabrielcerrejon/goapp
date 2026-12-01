"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import useFacets from "@/hooks/useFacets";
import useTasks from "@/hooks/useTasks";
import useMoments from "@/hooks/useMoments";
import { useLockInCrono } from "@/contexts/LockInCronoContext";
import { getLocalDateStr } from "@/services/moments";
import {
  LOCKIN_RECENT_EVENT,
  buildLockInAutostartHref,
  getLockInRecentMeta,
  readRecentLockInUsage,
  saveRecentLockInUsage,
} from "@/lib/lockin/recent";
import CampusSyncPanel from "@/components/account/CampusSyncPanel";
import DashboardAssistantChat from "@/components/account/DashboardAssistantChat";
import EarAiShortcuts, {
  OVERVIEW_EXTRA_SHORTCUTS,
} from "@/components/account/EarAiShortcuts";
import {
  FlatStopwatchIcon,
  FlatTomatoIcon,
  MinimalHourglassMark,
} from "@/components/account/LockInIcons";
import MomentPhoto from "@/components/account/MomentPhoto";
import FacetVisualIcon from "@/components/shared/FacetVisualIcon";
import { getTaskCompactPresentation } from "@/lib/campus/taskPresentation";
import { resolveFacetColor, resolveTaskColor } from "@/lib/facets/colors";
import {
  Camera,
  Check,
  Clock,
  ExternalLink,
  Info,
  Play,
  Plus,
  Star,
  X,
} from "lucide-react";

const MAX_TODAY_ITEMS = 5;
const MAX_UPCOMING_FALLBACK_ITEMS = 3;
const MAX_OVERVIEW_MOMENTS = 8;

function getTaskDateKey(task) {
  if (!task) return "";
  let raw = task.dueDate || task.date || "";
  if (!raw && task.startIso) raw = task.startIso;
  if (!raw && task.start?.dateTime) raw = task.start.dateTime;
  if (!raw && task.start?.date) raw = task.start.date;
  return String(raw || "").slice(0, 10);
}

function getTaskTimeDisplay(task, isUpcomingFallback = false) {
  const isoCandidate = task?.startIso || task?.start?.dateTime || task?.date || "";
  if (typeof isoCandidate === "string" && isoCandidate.includes("T")) {
    const dt = new Date(isoCandidate);
    if (!Number.isNaN(dt.getTime())) {
      const hm = dt.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });
      if (isUpcomingFallback) {
        const dayMonth = dt.toLocaleDateString("es-ES", {
          day: "numeric",
          month: "short",
        });
        return { sortMinutes: dt.getHours() * 60 + dt.getMinutes(), label: `${dayMonth} · ${hm}` };
      }
      return { sortMinutes: dt.getHours() * 60 + dt.getMinutes(), label: hm };
    }
  }

  if (isUpcomingFallback) {
    const key = getTaskDateKey(task);
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      const [y, m, d] = key.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      const dayMonth = dt.toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
      });
      return { sortMinutes: 1440, label: dayMonth };
    }
    return { sortMinutes: 1440, label: "Próxima" };
  }

  return { sortMinutes: 1440, label: "Todo el día" };
}

function formatTodayCalendarLabel(date = new Date()) {
  const raw = date.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
}

function LockInModeIcon({ mode }) {
  if (mode === "tempo") {
    return <MinimalHourglassMark className="w-4 h-4 shrink-0" />;
  }
  if (mode === "pomo") {
    return <FlatTomatoIcon className="w-4 h-4 shrink-0" />;
  }
  return <FlatStopwatchIcon className="w-4 h-4 shrink-0" />;
}

export default function OverviewWorkspace() {
  const locale = useLocale() || "es-ES";
  const router = useRouter();
  const { user } = useAuth();
  const uid = user?.uid || null;
  const { userData } = useUser(uid);
  const { facets, isLoading: facetsLoading } = useFacets();
  const {
    tasks,
    facetInboxTasks,
    stats,
    isLoading: tasksLoading,
    updateTaskStatus,
    toggleTaskImportance,
    processTaskWithGroq,
  } = useTasks();
  const {
    moments,
    currentMonthMoments,
    isLoading: momentsLoading,
    MAX_MOMENTS_PER_MONTH,
  } = useMoments();
  const lockInCrono = useLockInCrono();

  const [evaluatingId, setEvaluatingId] = useState(null);
  const [expandedAgendaIds, setExpandedAgendaIds] = useState({});
  const [recentLockInTick, setRecentLockInTick] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onRecentUpdate = () => setRecentLockInTick((t) => t + 1);
    window.addEventListener(LOCKIN_RECENT_EVENT, onRecentUpdate);
    window.addEventListener("storage", onRecentUpdate);
    return () => {
      window.removeEventListener(LOCKIN_RECENT_EVENT, onRecentUpdate);
      window.removeEventListener("storage", onRecentUpdate);
    };
  }, []);

  const toggleAgendaInfo = (taskId) => {
    setExpandedAgendaIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const displayName =
    userData?.firstName ||
    user?.displayName?.split(" ")[0] ||
    user?.email?.split("@")[0] ||
    "Jugador";

  const todayStr = useMemo(() => getLocalDateStr(new Date()), []);
  const todayLabel = useMemo(() => formatTodayCalendarLabel(new Date()), []);

  const dimensionSummaries = useMemo(() => {
    return facets.map((facet) => {
      const elements = Array.isArray(facet.elements) ? facet.elements : [];
      const avgLevel =
        elements.length > 0
          ? Math.max(
              1,
              Math.round(
                elements.reduce((acc, el) => acc + (Number(el.level) || 1), 0) /
                  elements.length
              )
            )
          : 1;

      const breakdown = stats.facetBreakdown.find((b) => b.facetId === facet.id);
      const progress = Math.min(100, Math.max(0, Number(breakdown?.commitmentScore) || 0));
      const facetColor = resolveFacetColor(facet);

      return {
        id: facet.id,
        name: facet.name,
        photo: facet.photo || "",
        levelNum: avgLevel,
        progress,
        barGradient: facetColor
          ? `linear-gradient(90deg, ${facetColor.softStart}, ${facetColor.softEnd})`
          : null,
        accentHex: facetColor?.hex || null,
      };
    });
  }, [facets, stats.facetBreakdown]);

  const recentLockIn = useMemo(() => {
    void recentLockInTick;
    return readRecentLockInUsage(uid, facets);
  }, [uid, facets, recentLockInTick]);

  const recentLockInMeta = useMemo(
    () => getLockInRecentMeta(recentLockIn),
    [recentLockIn]
  );

  const isCronoActive =
    recentLockInMeta.mode === "crono" &&
    Boolean(lockInCrono?.swRunning || (lockInCrono?.swElapsedMs || 0) > 0);

  const handleLaunchRecentLockIn = () => {
    if (recentLockInMeta.mode === "crono") {
      if (recentLockIn.target && lockInCrono?.setSessionTarget && !lockInCrono?.sessionTarget) {
        lockInCrono.setSessionTarget(recentLockIn.target);
      }
      saveRecentLockInUsage(uid, recentLockIn);
      if (lockInCrono?.startStopwatch && !lockInCrono.swRunning) {
        lockInCrono.startStopwatch();
      }
    }
    router.push(buildLockInAutostartHref(locale, recentLockIn));
  };

  const { agendaItems, showingUpcomingFallback } = useMemo(() => {
    const actionable = tasks.filter(
      (t) => t.status === "pending" || t.status === "half"
    );

    const todayOnly = actionable
      .filter((t) => getTaskDateKey(t) === todayStr)
      .sort(
        (a, b) =>
          getTaskTimeDisplay(a, false).sortMinutes -
          getTaskTimeDisplay(b, false).sortMinutes
      );

    if (todayOnly.length > 0) {
      return {
        agendaItems: todayOnly.slice(0, MAX_TODAY_ITEMS),
        showingUpcomingFallback: false,
      };
    }

    const upcoming = actionable
      .filter((t) => {
        const key = getTaskDateKey(t);
        return !key || key > todayStr;
      })
      .sort((a, b) => {
        const ka = getTaskDateKey(a) || "9999-12-31";
        const kb = getTaskDateKey(b) || "9999-12-31";
        return ka.localeCompare(kb);
      })
      .slice(0, MAX_UPCOMING_FALLBACK_ITEMS);

    return {
      agendaItems: upcoming,
      showingUpcomingFallback: true,
    };
  }, [tasks, todayStr]);

  const { displayedMoments, isShowingRecentFallback } = useMemo(() => {
    if (currentMonthMoments.length > 0) {
      return {
        displayedMoments: currentMonthMoments.slice(0, MAX_OVERVIEW_MOMENTS),
        isShowingRecentFallback: false,
      };
    }
    if (moments.length > 0) {
      return {
        displayedMoments: moments.slice(0, MAX_OVERVIEW_MOMENTS),
        isShowingRecentFallback: true,
      };
    }
    return {
      displayedMoments: [],
      isShowingRecentFallback: false,
    };
  }, [currentMonthMoments, moments]);

  const handleQuickEvaluate = async (taskId, status) => {
    if (evaluatingId) return;
    setEvaluatingId(taskId);
    try {
      const targetTask = tasks.find((t) => t.id === taskId);
      await updateTaskStatus(taskId, status);

      const feedback =
        status === "completed"
          ? "Tarea completada"
          : status === "half"
          ? "Tarea pospuesta"
          : "Tarea descartada";
      toast.success(feedback);

      if (targetTask) {
        processTaskWithGroq({ ...targetTask, status }, facets)
          .then((res) => {
            if (!res?.connected) return;
            if (res.matched && res.primary?.facetName) {
              toast.success(
                `IA asociada: ${res.primary.facetName}${
                  res.primary.elementName ? ` > ${res.primary.elementName}` : ""
                }`
              );
            } else if (res.needsFacetInbox) {
              toast(
                `Sin colección compatible · Enviada al buzón IA (sugerencia: "${
                  res.suggestion?.name || "Nueva colección"
                }")`
              );
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo actualizar la tarea.");
    } finally {
      setEvaluatingId(null);
    }
  };

  const dimensionGridCols =
    dimensionSummaries.length === 1
      ? "grid-cols-1"
      : dimensionSummaries.length === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : dimensionSummaries.length === 3
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className="w-full max-w-6xl mx-auto pb-14 space-y-7 sm:space-y-9">
      {/* ─── BLOQUE 1: CHAT COMO PROTAGONISTA ─── */}
      <section aria-label="Asistente personal" className="w-full">
        <DashboardAssistantChat displayName={displayName} />
      </section>

      {/* ─── BLOQUE 2: DIMENSIONES EN COLUMNAS + RESUMEN SUTIL DE PENDIENTES ─── */}
      <section
        aria-labelledby="overview-dimensions-heading"
        className="pt-6 border-t border-neutral-200/75 dark:border-white/[0.08] space-y-5"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="overview-dimensions-heading"
            className="text-lg font-heading font-semibold tracking-tight text-neutral-950 dark:text-white"
          >
            Dimensiones
          </h2>
          <Link
            href={`/${locale}/account/facets`}
            className="inline-flex items-center min-h-[44px] px-2 -mr-2 rounded-lg text-sm font-medium text-[var(--accent-strong)] hover:underline shrink-0"
          >
            Mi progreso
          </Link>
        </div>

        {facetsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-3 motion-safe:animate-pulse">
                <div className="h-9 w-36 rounded bg-neutral-200/70 dark:bg-white/10" />
                <div className="h-2 w-full rounded-full bg-neutral-200/70 dark:bg-white/10" />
              </div>
            ))}
          </div>
        ) : dimensionSummaries.length === 0 ? (
          <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Aún no tienes dimensiones activas. Crea la primera para seguir tu avance.
            </p>
            <Link
              href={`/${locale}/account/facets`}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--accent-strong)] text-white dark:text-neutral-950 text-sm font-medium hover:opacity-90 active:scale-[0.97] transition-[opacity,transform] duration-150 shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Crear dimensión</span>
            </Link>
          </div>
        ) : (
          <div
            className={`grid ${dimensionGridCols} gap-y-7 gap-x-8 lg:gap-x-0 lg:divide-x lg:divide-neutral-200/70 dark:lg:divide-white/[0.08]`}
          >
            {dimensionSummaries.map((dim) => (
              <Link
                key={dim.id}
                href={`/${locale}/account/facets?dimension=${encodeURIComponent(
                  dim.id
                )}`}
                className="group block min-h-[44px] py-1 lg:px-6 first:lg:pl-0 last:lg:pr-0 rounded-lg transition-colors"
              >
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FacetVisualIcon
                      facet={dim}
                      level={dim.levelNum}
                      size={40}
                      className="shrink-0"
                    />
                    <span className="text-base font-semibold text-neutral-950 dark:text-white group-hover:text-[var(--accent-strong)] transition-colors truncate">
                      {dim.name}
                    </span>
                  </div>
                  <span className="text-sm font-medium text-neutral-600 dark:text-neutral-400 tabular-nums shrink-0">
                    Nivel {dim.levelNum}
                  </span>
                </div>

                {/* Thin soft progress bar derived from the dimension's chosen color (or global accent fallback) */}
                <div
                  role="progressbar"
                  aria-valuenow={dim.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuetext={`${dim.progress}%`}
                  aria-label={`${dim.name}, nivel ${dim.levelNum}, ${dim.progress}% de progreso`}
                  className="relative h-2 w-full rounded-full overflow-hidden bg-[var(--accent-bar-track)]"
                >
                  <div
                    className="ygt-progress-bar-fill h-full w-full rounded-full"
                    style={{
                      transform: `scaleX(${dim.progress / 100})`,
                      ...(dim.barGradient ? { background: dim.barGradient } : {}),
                    }}
                  />
                </div>

                {/* Exact percentage revealed only on hover or keyboard focus */}
                <div className="mt-1.5 flex justify-end">
                  <span
                    aria-hidden="true"
                    className="text-sm font-medium text-neutral-800 dark:text-neutral-200 tabular-nums opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 motion-reduce:transition-none"
                  >
                    {dim.progress}%
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Single subtle task summary line underneath */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-neutral-600 dark:text-neutral-400">
          <span className="tabular-nums">
            {stats.pending} {stats.pending === 1 ? "pendiente" : "pendientes"}
          </span>
          <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">
            ·
          </span>
          <Link
            href={`/${locale}/account/calendar`}
            className="inline-flex items-center min-h-[44px] font-medium text-[var(--accent-strong)] hover:underline"
          >
            Ver calendario
          </Link>
          {facetInboxTasks.length > 0 && (
            <>
              <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">
                ·
              </span>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("ygt:open-facet-inbox"))
                }
                className="inline-flex items-center min-h-[44px] font-medium text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                Buzón IA ({facetInboxTasks.length})
              </button>
            </>
          )}
        </div>
      </section>

      {/* ─── BLOQUE 3: HOY (IZQUIERDA) + IAS DE /EAR, FXREPLAY, DRIVE Y LOCK IN RECIENTE (DERECHA) ─── */}
      <section
        aria-label="Agenda de hoy y accesos rápidos"
        className="pt-6 border-t border-neutral-200/75 dark:border-white/[0.08] grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start"
      >
        {/* Izquierda: Mini agenda de HOY */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
              <h2
                id="overview-today-heading"
                className="text-lg font-heading font-semibold tracking-tight text-neutral-950 dark:text-white"
              >
                Hoy
              </h2>
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                {todayLabel}
              </span>
              <CampusSyncPanel variant="indicator" />
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                href={`/${locale}/account/calendar?view=agenda`}
                className="inline-flex items-center min-h-[44px] text-sm font-medium text-[var(--accent-strong)] hover:underline"
              >
                Ver agenda
              </Link>
              <Link
                href={`/${locale}/account/calendar`}
                className="inline-flex items-center min-h-[44px] text-sm text-neutral-600 dark:text-neutral-400 hover:text-[var(--accent-strong)] hover:underline"
              >
                Calendario
              </Link>
            </div>
          </div>

          {tasksLoading ? (
            <div className="divide-y divide-neutral-200/70 dark:divide-white/[0.08]">
              {[1, 2, 3].map((i) => (
                <div key={i} className="py-4 flex items-center gap-4 motion-safe:animate-pulse">
                  <div className="h-4 w-16 rounded bg-neutral-200/70 dark:bg-white/10" />
                  <div className="h-4 flex-1 rounded bg-neutral-200/70 dark:bg-white/10" />
                </div>
              ))}
            </div>
          ) : agendaItems.length === 0 ? (
            <p className="py-6 text-sm text-neutral-600 dark:text-neutral-400">
              Sin tareas pendientes para hoy.
            </p>
          ) : (
            <div>
              {showingUpcomingFallback && (
                <p className="pb-2 text-sm text-neutral-600 dark:text-neutral-400">
                  Sin entregas hoy · Próximas
                </p>
              )}

              <ul
                aria-labelledby="overview-today-heading"
                className="divide-y divide-neutral-200/70 dark:divide-white/[0.08]"
              >
                {agendaItems.map((task) => {
                  const isBusy = evaluatingId === task.id;
                  const isCampusTask = Boolean(
                    task.campusTaskKey ||
                      task.moodleUrl ||
                      task.professor ||
                      task.courseName ||
                      /^\[[^\]]+\]/.test(String(task.title || ""))
                  );
                  const p = isCampusTask ? getTaskCompactPresentation(task) : null;
                  const isExpanded = Boolean(expandedAgendaIds[task.id]);
                  const taskColor = resolveTaskColor(task, facets);
                  const timeMeta = getTaskTimeDisplay(task, showingUpcomingFallback);
                  const subjectName = p
                    ? p.courseAbbr
                    : task.facetName || "General";
                  const mainTitle = p ? p.generalConcept : task.title;

                  return (
                    <li
                      key={task.id}
                      className="ygt-agenda-row ygt-mobile-flat group py-3.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <span className="text-sm tabular-nums text-neutral-500 dark:text-neutral-400 w-24 shrink-0 pt-0.5">
                            {timeMeta.label}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-[15px] font-medium text-neutral-950 dark:text-white leading-snug break-words">
                              {mainTitle}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor:
                                    taskColor?.hex || "rgb(163 163 163)",
                                }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{subjectName}</span>
                              {task.isImportant && (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                  <Star
                                    className="w-3.5 h-3.5 fill-current"
                                    aria-hidden="true"
                                  />
                                  <span className="sr-only">Importante</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Quick actions: hidden until hover/focus-within on desktop */}
                        <div
                          className="ygt-agenda-actions flex items-center gap-0.5 shrink-0 self-end sm:self-center"
                          role="group"
                          aria-label={`Acciones para ${mainTitle}`}
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleQuickEvaluate(task.id, "completed")
                            }
                            title="Completar"
                            aria-label={`Completar ${mainTitle}`}
                            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl inline-flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-emerald-500/12 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickEvaluate(task.id, "half")}
                            title="Posponer"
                            aria-label={`Posponer ${mainTitle}`}
                            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl inline-flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-amber-500/12 hover:text-amber-800 dark:hover:text-amber-300 disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <Clock className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleQuickEvaluate(task.id, "missed")
                            }
                            title="Descartar"
                            aria-label={`Descartar ${mainTitle}`}
                            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl inline-flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-red-500/12 hover:text-red-700 dark:hover:text-red-300 disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              toggleTaskImportance(task.id, !task.isImportant)
                                .then(() =>
                                  toast.success(
                                    !task.isImportant
                                      ? "Marcada como importante"
                                      : "Marca de importante retirada"
                                  )
                                )
                                .catch(() => {})
                            }
                            title={
                              task.isImportant
                                ? "Quitar marca importante"
                                : "Marcar como importante"
                            }
                            aria-label={
                              task.isImportant
                                ? `Quitar importante en ${mainTitle}`
                                : `Marcar ${mainTitle} como importante`
                            }
                            aria-pressed={Boolean(task.isImportant)}
                            className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl inline-flex items-center justify-center cursor-pointer transition-colors ${
                              task.isImportant
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-neutral-500 dark:text-neutral-400 hover:bg-[var(--accent-surface)] hover:text-[var(--accent-strong)]"
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                task.isImportant ? "fill-current" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          {p && (
                            <button
                              type="button"
                              onClick={() => toggleAgendaInfo(task.id)}
                              title={isExpanded ? "Ocultar info" : "Más info"}
                              aria-label={
                                isExpanded
                                  ? `Ocultar detalles de ${mainTitle}`
                                  : `Más información de ${mainTitle}`
                              }
                              aria-expanded={isExpanded}
                              className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl inline-flex items-center justify-center cursor-pointer transition-colors ${
                                isExpanded
                                  ? "bg-[var(--accent-surface)] text-[var(--accent-strong)]"
                                  : "text-neutral-600 dark:text-neutral-300 hover:bg-[var(--accent-surface)] hover:text-[var(--accent-strong)]"
                              }`}
                            >
                              <Info className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {p && isExpanded && (
                        <div className="mt-3 sm:ml-[6.875rem] pl-3.5 border-l-2 border-neutral-200 dark:border-white/10 space-y-1.5 text-sm text-neutral-600 dark:text-neutral-300">
                          <p>
                            <span className="font-medium text-neutral-900 dark:text-white">
                              Asignatura:
                            </span>{" "}
                            {p.rawCourseName}
                          </p>
                          <p>
                            <span className="font-medium text-neutral-900 dark:text-white">
                              Profesorado:
                            </span>{" "}
                            {p.professor}
                          </p>
                          <p>
                            <span className="font-medium text-neutral-900 dark:text-white">
                              Detalle:
                            </span>{" "}
                            {p.rawTaskTitle}
                            {p.dueFormatted ? ` · ${p.dueFormatted}` : ""}
                          </p>
                          {p.rawDetails && (
                            <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                              {p.rawDetails}
                            </p>
                          )}
                          {p.moodleUrl && (
                            <div className="pt-1">
                              <a
                                href={p.moodleUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[var(--accent-strong)] hover:underline"
                              >
                                <span>Ir a la tarea</span>
                                <ExternalLink
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Derecha: Iconos de las IAs de /ear + FXReplay + Google Drive + Acceso directo reciente a Lock in */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="overview-tools-heading"
                className="text-lg font-heading font-semibold tracking-tight text-neutral-950 dark:text-white"
              >
                IAs y accesos
              </h2>
              <Link
                href={`/${locale}/account/ear`}
                className="inline-flex items-center min-h-[44px] px-2 -mr-2 rounded-lg text-sm font-medium text-[var(--accent-strong)] hover:underline shrink-0"
              >
                Abrir Ear
              </Link>
            </div>

            <EarAiShortcuts
              variant="grid"
              extraShortcuts={OVERVIEW_EXTRA_SHORTCUTS}
            />
          </div>

          {/* Acceso directo sutil al instrumento más reciente de Lock in */}
          <div className="pt-4 border-t border-neutral-200/70 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <Link
              href={`/${locale}/account/lock-in`}
              className="group flex items-center gap-3 min-w-0 min-h-[44px] rounded-lg transition-colors"
            >
              <span className="w-9 h-9 rounded-xl bg-neutral-100/80 dark:bg-white/[0.05] text-neutral-700 dark:text-neutral-200 group-hover:bg-[var(--accent-surface)] group-hover:text-[var(--accent-strong)] inline-flex items-center justify-center shrink-0 transition-colors">
                <LockInModeIcon mode={recentLockInMeta.mode} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-neutral-950 dark:text-white group-hover:text-[var(--accent-strong)] transition-colors truncate">
                    {recentLockInMeta.title}
                  </span>
                  {isCronoActive && (
                    <span className="inline-flex items-center gap-1 text-sm text-[var(--accent-strong)] shrink-0">
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[var(--accent-strong)] motion-safe:animate-pulse"
                        aria-hidden="true"
                      />
                      <span>{lockInCrono?.swRunning ? "En curso" : "Pausado"}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 truncate">
                  {recentLockIn.target
                    ? `${recentLockIn.target.facetName} · ${recentLockIn.target.elementName}`
                    : "Último en Lock in"}
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleLaunchRecentLockIn}
              data-testid="overview-lockin-recent-start"
              aria-label={`Iniciar ${recentLockInMeta.title} en Lock in`}
              className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-sm font-medium bg-[var(--accent-surface)] text-[var(--accent-strong)] hover:opacity-90 active:scale-[0.97] transition-[opacity,transform] duration-150 shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>{isCronoActive ? "Abrir" : "Iniciar"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ─── BLOQUE 4: GALERÍA DE MOMENTOS ─── */}
      <section
        aria-labelledby="overview-moments-heading"
        className="pt-6 border-t border-neutral-200/75 dark:border-white/[0.08] space-y-5"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
            <h2
              id="overview-moments-heading"
              className="text-lg font-heading font-semibold tracking-tight text-neutral-950 dark:text-white"
            >
              Momentos
            </h2>
            {!momentsLoading && displayedMoments.length > 0 && (
              <span className="text-sm text-neutral-600 dark:text-neutral-400 tabular-nums">
                {isShowingRecentFallback
                  ? `Recientes · ${currentMonthMoments.length}/${MAX_MOMENTS_PER_MONTH} este mes`
                  : `${currentMonthMoments.length}/${MAX_MOMENTS_PER_MONTH} este mes`}
              </span>
            )}
          </div>

          <Link
            href={`/${locale}/account/moments`}
            className="inline-flex items-center min-h-[44px] px-2 -mr-2 rounded-lg text-sm font-medium text-[var(--accent-strong)] hover:underline shrink-0"
          >
            Ver galería
          </Link>
        </div>

        {momentsLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="aspect-[4/3] rounded-xl bg-neutral-100 dark:bg-white/[0.05] motion-safe:animate-pulse"
              />
            ))}
          </div>
        ) : displayedMoments.length === 0 ? (
          <div className="py-10 px-6 rounded-2xl bg-neutral-50/75 dark:bg-white/[0.02] border border-dashed border-neutral-200/90 dark:border-white/10 flex flex-col items-center justify-center text-center gap-4">
            <Camera
              className="w-6 h-6 text-neutral-400 dark:text-neutral-500"
              aria-hidden="true"
            />
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-sm">
              Aún no has guardado fotos en tu galería de momentos.
            </p>
            <Link
              href={`/${locale}/account/moments`}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl bg-[var(--accent-strong)] text-white dark:text-neutral-950 text-sm font-medium hover:opacity-90 active:scale-[0.97] transition-[opacity,transform] duration-150"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Añadir foto</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
            {displayedMoments.map((m) => {
              const hasPhoto = Boolean(m.photoUrl || m.photoPath);
              return (
                <Link
                  key={m.id}
                  href={`/${locale}/account/moments`}
                  aria-label={
                    m.title
                      ? `${m.title} (${m.date || ""})`
                      : `Momento del ${m.date || ""}`
                  }
                  className="group relative block aspect-[4/3] overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-900"
                >
                  {hasPhoto ? (
                    <MomentPhoto
                      moment={m}
                      alt={m.title || `Momento del ${m.date || ""}`}
                      compactError
                      className="w-full h-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-[1.03] motion-reduce:transform-none"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                      <span className="text-sm font-medium text-neutral-700 dark:text-neutral-200 line-clamp-2">
                        {m.title || "Momento"}
                      </span>
                    </div>
                  )}

                  {(m.title || m.date) && hasPhoto && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-3 py-2.5 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 motion-reduce:transition-none">
                      <p className="text-sm font-medium text-white truncate">
                        {m.title || m.date}
                      </p>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
