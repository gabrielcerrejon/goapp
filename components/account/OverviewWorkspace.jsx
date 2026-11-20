"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import useFacets from "@/hooks/useFacets";
import useTasks from "@/hooks/useTasks";
import useMoments from "@/hooks/useMoments";
import CampusSyncPanel from "@/components/account/CampusSyncPanel";
import DashboardAssistantChat from "@/components/account/DashboardAssistantChat";
import { getTaskCompactPresentation } from "@/lib/campus/taskPresentation";
import { resolveTaskColor } from "@/lib/facets/colors";
import {
  Cyan3DCylinderBar,
  Cyan3DSphere,
  LevelShapeIcon,
  getLevelStageMeta,
} from "@/components/shared/Vector3DShapes";
import {
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  Minus,
  Plus,
  Star,
  X,
} from "lucide-react";

const GEOMETRIC_STAGES = [1, 2, 3, 4];

export default function OverviewWorkspace() {
  const locale = useLocale() || "es-ES";
  const { user } = useAuth();
  const { userData } = useUser(user?.uid);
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
  const { currentMonthMoments, MAX_MOMENTS_PER_MONTH } = useMoments();
  const [evaluatingId, setEvaluatingId] = useState(null);
  const [expandedAgendaIds, setExpandedAgendaIds] = useState({});

  const toggleAgendaInfo = (taskId) => {
    setExpandedAgendaIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const displayName =
    userData?.firstName ||
    user?.displayName?.split(" ")[0] ||
    user?.email?.split("@")[0] ||
    "Jugador";

  // Compute overall progress across facets (weighted by element levels or task completion)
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
      const progress =
        breakdown?.commitmentScore !== null &&
        breakdown?.commitmentScore !== undefined
          ? breakdown.commitmentScore
          : Math.min(100, Math.max(20, avgLevel * 20));

      return {
        id: facet.id,
        name: facet.name,
        description: facet.description || "Dimensión activa de seguimiento",
        levelNum: avgLevel,
        levelLabel: `LVL ${avgLevel}`,
        progress,
        elementsCount: elements.length,
        tasksCount: breakdown?.total || 0,
      };
    });
  }, [facets, stats.facetBreakdown]);

  const overallProgress = useMemo(() => {
    if (stats.evaluatedCount > 0) return stats.overallCommitmentScore;
    if (dimensionSummaries.length > 0) {
      return Math.round(
        dimensionSummaries.reduce((acc, d) => acc + d.progress, 0) /
          dimensionSummaries.length
      );
    }
    return 0;
  }, [stats, dimensionSummaries]);

  const overallLevelNum = useMemo(() => {
    if (dimensionSummaries.length === 0) return 1;
    return Math.max(
      1,
      Math.round(
        dimensionSummaries.reduce((acc, d) => acc + d.levelNum, 0) /
          dimensionSummaries.length
      )
    );
  }, [dimensionSummaries]);

  const overallLevel = `LVL ${overallLevelNum}`;
  const currentStageMeta = getLevelStageMeta(overallLevelNum);

  const pendingTasks = useMemo(
    () => tasks.filter((t) => t.status === "pending").slice(0, 5),
    [tasks]
  );

  const handleQuickEvaluate = async (taskId, status) => {
    if (evaluatingId) return;
    setEvaluatingId(taskId);
    try {
      const targetTask = tasks.find((t) => t.id === taskId);
      await updateTaskStatus(taskId, status);

      const feedback =
        status === "completed"
          ? "Tarea completada · Inercia positiva"
          : status === "half"
          ? "Tarea aplazada / parcial"
          : "Tarea marcada como no realizada";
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

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ─── CABECERA DE BIENVENIDA, BUSCADOR IA, MÉTRICAS Y EVOLUCIÓN (DOUBLE-BEZEL) ─── */}
      <section className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.5)]">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-8 space-y-6">
          {/* 1. Saludo creativo aleatorio + Buscador VAXUR AI */}
          <DashboardAssistantChat displayName={displayName} />

          {/* 2. Métricas Rápidas (Compromiso Real, Dimensiones, Pendientes, Momentos / Mes) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
            <div className="ygt-card-3d p-4 rounded-2xl bg-neutral-50/95 dark:bg-neutral-950/75 border border-neutral-200/80 dark:border-white/12 space-y-1">
              <span className="text-[11px] font-rounded font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Compromiso Real
              </span>
              <p className="text-2xl sm:text-3xl font-rounded font-black text-neutral-950 dark:text-white tabular-nums">
                {stats.evaluatedCount > 0 ? `${stats.overallCommitmentScore}%` : "0%"}
              </p>
              <p className="text-xs font-rounded font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums">
                {stats.completed} completadas
              </p>
            </div>

            <Link
              href={`/${locale}/account/facets`}
              className="ygt-card-3d p-4 rounded-2xl bg-neutral-50/95 dark:bg-neutral-950/75 border border-neutral-200/80 dark:border-white/12 hover:border-cyan-500/50 space-y-1 block"
            >
              <span className="text-[11px] font-rounded font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                <span>Dimensiones</span>
                <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              </span>
              <p className="text-2xl sm:text-3xl font-rounded font-black text-neutral-950 dark:text-white tabular-nums">
                {facets.length}
              </p>
              <p className="text-xs font-rounded font-bold text-cyan-600 dark:text-cyan-400">
                Áreas activas →
              </p>
            </Link>

            <Link
              href={`/${locale}/account/calendar`}
              className="ygt-card-3d p-4 rounded-2xl bg-neutral-50/95 dark:bg-neutral-950/75 border border-neutral-200/80 dark:border-white/12 hover:border-cyan-500/50 space-y-1 block"
            >
              <span className="text-[11px] font-rounded font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                <span>Pendientes</span>
                <Calendar className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              </span>
              <p className="text-2xl sm:text-3xl font-rounded font-black text-neutral-950 dark:text-white tabular-nums">
                {stats.pending}
              </p>
              <p className="text-xs font-rounded font-bold text-cyan-600 dark:text-cyan-400">
                Ver calendario →
              </p>
            </Link>

            <Link
              href={`/${locale}/account/moments`}
              className="ygt-card-3d p-4 rounded-2xl bg-neutral-50/95 dark:bg-neutral-950/75 border border-neutral-200/80 dark:border-white/12 hover:border-cyan-500/50 space-y-1 block"
            >
              <span className="text-[11px] font-rounded font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                <span>Momentos / Mes</span>
                <Camera className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              </span>
              <p className="text-2xl sm:text-3xl font-rounded font-black text-neutral-950 dark:text-white tabular-nums">
                {currentMonthMoments.length}{" "}
                <span className="text-xs font-rounded font-bold text-neutral-400">
                  / {MAX_MOMENTS_PER_MONTH}
                </span>
              </p>
              <p className="text-xs font-rounded font-bold text-cyan-600 dark:text-cyan-400">
                Abrir galería →
              </p>
            </Link>
          </div>

          {/* 3. Barra cilíndrica 3D global */}
          <Cyan3DCylinderBar
            progress={overallProgress}
            level={overallLevel}
            label="Nivel de Inercia Global"
            className="pt-1"
          />

          {/* 4. Strip de Progresión Geométrica de 4 Fases */}
          <div className="pt-1">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-rounded font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                Evolución Geométrica Actual: Fase {currentStageMeta.stage} ({currentStageMeta.name})
              </span>
              <span className="text-xs font-rounded font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 tabular-nums shrink-0 whitespace-nowrap">
                {overallLevel}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {GEOMETRIC_STAGES.map((stageNum) => {
                const meta = getLevelStageMeta(stageNum);
                const isCurrent = currentStageMeta.stage === stageNum;
                const isCompleted = currentStageMeta.stage > stageNum;

                return (
                  <div
                    key={stageNum}
                    className={`ygt-card-3d flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border ${
                      isCurrent
                        ? "bg-cyan-500/[0.09] dark:bg-cyan-400/15 border-cyan-500/45 dark:border-cyan-400/45 shadow-sm"
                        : isCompleted
                        ? "bg-neutral-50 dark:bg-neutral-950/75 border-neutral-200/90 dark:border-white/15"
                        : "bg-neutral-50/70 dark:bg-neutral-950/45 border-neutral-200/60 dark:border-white/[0.08] opacity-75"
                    }`}
                  >
                    <LevelShapeIcon level={stageNum} size={28} className="shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-rounded font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {stageNum === 4 ? "LVL 4+" : `LVL ${stageNum}`}
                      </p>
                      <p className="text-xs font-heading font-bold uppercase tracking-tight text-neutral-950 dark:text-white truncate">
                        {meta.name}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ─── UNIVERSIDAD · RESUMEN CAMPUS SYNC ─── */}
      <CampusSyncPanel variant="compact" />

      {/* ─── PROGRESO POR DIMENSIONES Y SUS FORMAS 3D DE NIVEL ─── */}
      <section className="ygt-enter ygt-stagger-1 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
              Avance por Dimensión
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Tu evolución geométrica desde el Nivel 1 (el punto de partida).
            </p>
          </div>
          <Link
            href={`/${locale}/account/facets`}
            className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white flex items-center gap-1 transition-colors duration-200 shrink-0 whitespace-nowrap"
          >
            <span>Detalle</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {facetsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/10"
              >
                <div className="ygt-bezel-core h-44 bg-white dark:bg-neutral-900/70 animate-pulse" />
              </div>
            ))}
          </div>
        ) : dimensionSummaries.length === 0 ? (
          <div className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-dashed border-neutral-300 dark:border-neutral-700">
            <div className="ygt-bezel-core bg-white dark:bg-neutral-900/90 p-8 sm:p-10 text-center space-y-4">
              <div className="flex justify-center">
                <Cyan3DSphere size={56} />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-base font-heading font-black uppercase text-neutral-950 dark:text-white">
                  Comienza desde el Punto (Nivel 1)
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Aún no has creado tu primera dimensión (Universidad, Negocios, Salud...). Créala ahora para empezar a subir de nivel.
                </p>
              </div>
              <Link
                href={`/${locale}/account/facets`}
                className="ygt-btn-bounce group inline-flex items-center gap-2.5 pl-5 pr-2 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider hover:opacity-95"
              >
                <span>Crear Primera Dimensión</span>
                <span className="w-6 h-6 rounded-full bg-white/15 dark:bg-neutral-950/10 flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dimensionSummaries.map((dim, idx) => {
              const stageMeta = getLevelStageMeta(dim.levelNum);
              const staggerClass = `ygt-stagger-${(idx % 6) + 1}`;
              return (
                <Link
                  key={dim.id}
                  href={`/${locale}/account/facets?dimension=${encodeURIComponent(
                    dim.id
                  )}`}
                  className={`ygt-enter ${staggerClass} ygt-card-3d ygt-bezel-shell group bg-neutral-100/80 dark:bg-neutral-800/45 border border-neutral-200/80 dark:border-white/10 hover:border-cyan-500/45 dark:hover:border-cyan-400/45 block`}
                >
                  <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/60 dark:border-white/[0.07] p-5 h-full flex flex-col justify-between space-y-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <LevelShapeIcon
                            level={dim.levelNum}
                            size={40}
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="block font-heading font-black text-sm uppercase tracking-wide text-neutral-950 dark:text-white truncate">
                              {dim.name}
                            </span>
                            <span className="block text-[11px] font-rounded font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
                              {stageMeta.name} ({dim.elementsCount} elem.)
                            </span>
                          </div>
                        </div>
                        <span className="ygt-glass-pill ygt-glass-pill-accent text-[11px] font-semibold px-2.5 py-0.5 shrink-0 tabular-nums">
                          {dim.levelLabel}
                        </span>
                      </div>
                      <p className="text-xs font-rounded text-neutral-600 dark:text-neutral-300 line-clamp-2">
                        {dim.description}
                      </p>
                    </div>

                    <Cyan3DCylinderBar
                      progress={dim.progress}
                      level={dim.levelLabel}
                      label="Inercia"
                      size="sm"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* ─── AGENDA PRÓXIMA (7 COLS) & MOMENTOS DEL MES (5 COLS) ─── */}
      <section className="ygt-enter ygt-stagger-2 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Tareas Pendientes / Evaluación Rápida Inline */}
        <div className="lg:col-span-7 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
          <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
                <h3 className="text-sm font-heading font-black uppercase tracking-wider text-neutral-950 dark:text-white">
                  En Tu Agenda
                </h3>
                {facetInboxTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent("ygt:open-facet-inbox"))}
                    className="ygt-glass-pill ygt-glass-pill-warn text-[10px] font-semibold px-2.5 py-0.5 cursor-pointer"
                  >
                    Buzón IA ({facetInboxTasks.length})
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Link
                  href={`/${locale}/account/calendar?view=agenda`}
                  className="text-xs font-heading font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 hover:opacity-80 transition-opacity"
                >
                  Ver Agenda →
                </Link>
                <Link
                  href={`/${locale}/account/calendar`}
                  className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 hover:opacity-80 transition-opacity"
                >
                  Calendario →
                </Link>
              </div>
            </div>

            {tasksLoading ? (
              <div className="space-y-2">
                <div className="h-14 rounded-2xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
                <div className="h-14 rounded-2xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
              </div>
            ) : pendingTasks.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-neutral-300 dark:text-neutral-700 mx-auto" />
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No tienes tareas pendientes en este momento.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingTasks.map((task) => {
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

                  return (
                    <div
                      key={task.id}
                      style={
                        taskColor
                          ? { borderLeftColor: taskColor.hex, borderLeftWidth: "4px" }
                          : undefined
                      }
                      className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/[0.07] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          {p ? (
                            <p className="text-xs sm:text-sm font-rounded font-semibold text-neutral-950 dark:text-white truncate">
                              <span
                                style={taskColor ? { color: taskColor.hex } : undefined}
                                className="font-bold text-cyan-700 dark:text-cyan-400"
                              >
                                {p.courseAbbr};
                              </span>{" "}
                              <span>{p.generalConcept}</span>
                            </p>
                          ) : (
                            <p className="text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white truncate">
                              {task.title}
                            </p>
                          )}
                          <p className="text-[11px] font-rounded text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
                            {p
                              ? p.dueFormatted
                              : `${task.facetName || "Dimensión general"}${
                                  task.dueDate ? ` · ${task.dueDate}` : ""
                                }`}
                          </p>
                        </div>

                        {/* Más info + Importante + Evaluación Rápida en un Toque */}
                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          role="group"
                          aria-label={`Evaluar ${task.title}`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              toggleTaskImportance(task.id, !task.isImportant)
                                .then(() =>
                                  toast.success(
                                    !task.isImportant
                                      ? "Marcada como ⭐ Importante"
                                      : "Marca de importante retirada"
                                  )
                                )
                                .catch(() => {})
                            }
                            title={
                              task.isImportant
                                ? "Quitar marca importante"
                                : "Marcar como importante (avisar al móvil)"
                            }
                            aria-pressed={Boolean(task.isImportant)}
                            className={`ygt-glass-icon-btn w-8 h-8 ${
                              task.isImportant
                                ? "text-amber-500 border-amber-400/50"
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
                              onClick={() => toggleAgendaInfo(task.id)}
                              className="ygt-glass-btn min-h-[28px] px-2.5 py-1 text-[11px] font-rounded font-semibold"
                            >
                              {isExpanded ? "Ocultar info" : "Más info"}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleQuickEvaluate(task.id, "completed")
                            }
                            title="Completada (100%)"
                            aria-label="Completada"
                            className="ygt-glass-icon-btn ygt-glass-pill-success w-8 h-8"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickEvaluate(task.id, "half")}
                            title="Aplazar / Parcial (50%)"
                            aria-label="Aplazar o parcial"
                            className="ygt-glass-icon-btn ygt-glass-pill-warn w-8 h-8"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickEvaluate(task.id, "missed")}
                            title="Fallida (0%)"
                            aria-label="Fallida"
                            className="ygt-glass-icon-btn ygt-glass-pill-danger w-8 h-8"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {p && isExpanded && (
                        <div className="pt-2.5 border-t border-neutral-200/70 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-rounded text-neutral-600 dark:text-neutral-300">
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
                          <div className="sm:col-span-2">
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
                            <div className="sm:col-span-2 pt-1 flex justify-end">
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Galería de Momentos del Mes */}
        <div className="lg:col-span-5 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
          <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Camera className="w-4 h-4 text-neutral-600 dark:text-neutral-300 shrink-0" />
                <h3 className="text-sm font-heading font-black uppercase tracking-wider text-neutral-950 dark:text-white truncate tabular-nums">
                  Momentos ({currentMonthMoments.length}/{MAX_MOMENTS_PER_MONTH})
                </h3>
              </div>
              <Link
                href={`/${locale}/account/moments`}
                className="text-xs font-heading font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 hover:opacity-80 transition-opacity shrink-0"
              >
                Ver Galería →
              </Link>
            </div>

            {currentMonthMoments.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Layers className="w-7 h-7 text-neutral-300 dark:text-neutral-700 mx-auto" />
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Registra hasta 15 hazañas o momentos destacados este mes.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
                {currentMonthMoments.slice(0, 4).map((m) => (
                  <Link
                    key={m.id}
                    href={`/${locale}/account/moments`}
                    className="ygt-card-interactive rounded-2xl overflow-hidden bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200/70 dark:border-white/10 flex flex-col"
                  >
                    {m.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.photoUrl}
                        alt={m.title}
                        className="w-full h-24 object-cover"
                      />
                    ) : (
                      <div className="w-full h-24 flex items-center justify-center bg-neutral-100/80 dark:bg-neutral-900">
                        <Cyan3DSphere size={22} />
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="text-[11px] font-heading font-bold uppercase text-neutral-950 dark:text-white truncate">
                        {m.title}
                      </p>
                      <p className="text-[11px] font-sans text-neutral-500 tabular-nums">
                        {m.date}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
