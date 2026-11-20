"use client";

import React, { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import useTasks from "@/hooks/useTasks";
import useFacets from "@/hooks/useFacets";
import {
  Check,
  Inbox,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";

function getStatusBadge(status) {
  if (status === "completed") {
    return {
      label: "Completada · +1",
      pillClass: "ygt-glass-pill-success",
      Icon: Check,
    };
  }
  if (status === "half") {
    return {
      label: "Aplazada · 0",
      pillClass: "ygt-glass-pill-warn",
      Icon: Minus,
    };
  }
  if (status === "missed") {
    return {
      label: "No hecha · -1",
      pillClass: "ygt-glass-pill-danger",
      Icon: X,
    };
  }
  return {
    label: "Pendiente",
    pillClass: "",
    Icon: Sparkles,
  };
}

export default function FacetNotificationInbox() {
  const { facets } = useFacets();
  const {
    facetInboxTasks,
    createFacetFromNotification,
    recheckTaskFacet,
    dismissFacetNotification,
  } = useTasks();

  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [creatingId, setCreatingId] = useState(null);
  const [recheckingId, setRecheckingId] = useState(null);
  const [recheckingAll, setRecheckingAll] = useState(false);

  const containerRef = useRef(null);
  const count = facetInboxTasks.length;

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onOpenEvent = () => {
      if (containerRef.current && containerRef.current.offsetParent !== null) {
        setOpen(true);
      }
    };
    window.addEventListener("ygt:open-facet-inbox", onOpenEvent);
    return () => window.removeEventListener("ygt:open-facet-inbox", onOpenEvent);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const getDraftFor = (task) => {
    const existing = drafts[task.id];
    if (existing) return existing;
    return {
      name: task?.facetSuggestion?.name || "",
      subfacetName: task?.facetSuggestion?.subfacetName || task?.title || "",
    };
  };

  const setDraftField = (taskId, field, value, fallbackTask) => {
    setDrafts((prev) => {
      const base = prev[taskId] || {
        name: fallbackTask?.facetSuggestion?.name || "",
        subfacetName:
          fallbackTask?.facetSuggestion?.subfacetName || fallbackTask?.title || "",
      };
      return {
        ...prev,
        [taskId]: {
          ...base,
          [field]: value,
        },
      };
    });
  };

  const handleCreateFromInbox = async (task) => {
    const draft = getDraftFor(task);
    const facetName = (draft.name || "").trim();
    const subfacetName = (draft.subfacetName || "").trim();
    if (!facetName) {
      toast.error("Indica un nombre para la nueva colección.");
      return;
    }

    setCreatingId(task.id);
    try {
      const res = await createFacetFromNotification(
        task,
        {
          name: facetName,
          subfacetName: subfacetName || task.title,
        },
        facets
      );
      toast.success(
        `Colección "${res.facet.name}" creada y tarea asociada`
      );
    } catch (err) {
      toast.error(err?.message || "No se pudo crear la colección.");
    } finally {
      setCreatingId(null);
    }
  };

  const handleRecheck = async (task) => {
    setRecheckingId(task.id);
    try {
      const res = await recheckTaskFacet(task, facets);
      if (res?.matched && res?.primary?.facetName) {
        toast.success(
          `Asociada a ${res.primary.facetName}${
            res.primary.elementName ? ` > ${res.primary.elementName}` : ""
          }`
        );
      } else {
        toast("Aún no coincide con ninguna colección. Puedes crearla desde aquí.");
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo rebuscar la faceta.");
    } finally {
      setRecheckingId(null);
    }
  };

  const handleRecheckAll = async () => {
    if (recheckingAll || count === 0) return;
    setRecheckingAll(true);
    let matchedCount = 0;
    try {
      for (const task of facetInboxTasks) {
        const res = await recheckTaskFacet(task, facets).catch(() => null);
        if (res?.matched) matchedCount++;
      }
      if (matchedCount > 0) {
        toast.success(
          `${matchedCount} ${matchedCount === 1 ? "tarea asociada" : "tareas asociadas"} automáticamente.`
        );
      } else {
        toast("Ninguna tarea coincidió todavía con tus colecciones actuales.");
      }
    } finally {
      setRecheckingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={
          count > 0
            ? `Buzón IA (${count} ${count === 1 ? "notificación" : "notificaciones"})`
            : "Buzón de clasificación IA"
        }
        title="Buzón de clasificación de facetas"
        className={`relative min-w-[44px] min-h-[44px] md:min-w-[36px] md:min-h-[36px] px-2.5 py-1.5 rounded-full inline-flex items-center justify-center gap-1.5 ring-1 active:scale-[0.97] cursor-pointer ${
          open
            ? "ring-neutral-950 dark:ring-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950"
            : count > 0
            ? "ring-amber-500/45 bg-amber-500/[0.08] text-neutral-900 dark:text-white hover:ring-amber-500/70"
            : "ring-neutral-200/80 dark:ring-white/10 bg-white/70 dark:bg-neutral-900/50 text-neutral-600 dark:text-neutral-300 hover:ring-neutral-400 dark:hover:ring-white/25"
        }`}
        style={{
          transition:
            "transform 160ms cubic-bezier(0.23, 1, 0.32, 1), background-color 180ms ease, color 180ms ease",
        }}
      >
        <Inbox className="w-4 h-4 shrink-0" aria-hidden="true" />
        {count > 0 && (
          <span
            className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-rounded font-bold tabular-nums inline-flex items-center justify-center ${
              open
                ? "bg-white/20 dark:bg-neutral-950/15 text-current"
                : "bg-amber-500 text-neutral-950"
            }`}
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Buzón de sugerencias de colecciones"
          className="ygt-modal-enter fixed md:absolute inset-x-3 md:inset-x-auto md:right-0 top-16 md:top-[calc(100%+10px)] md:w-[430px] z-50 rounded-2xl p-1.5 bg-neutral-200/75 dark:bg-white/[0.08] ring-1 ring-black/[0.08] dark:ring-white/[0.12] backdrop-blur-xl origin-top-right shadow-[0_14px_38px_-14px_rgba(15,23,42,0.18)] dark:shadow-[0_18px_46px_-16px_rgba(0,0,0,0.6)]"
        >
          <div className="rounded-[calc(1rem-0.25rem)] bg-white dark:bg-neutral-950 border border-neutral-200/70 dark:border-white/[0.08] p-4 space-y-3.5 max-h-[75dvh] overflow-y-auto">
            {/* Cabecera del Buzón */}
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-neutral-200/70 dark:border-white/[0.08]">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-heading font-black uppercase tracking-wider text-neutral-950 dark:text-white">
                    Buzón de Colecciones IA
                  </h3>
                  {count > 0 && (
                    <span className="ygt-glass-pill ygt-glass-pill-warn text-[10px] font-semibold px-2 py-0.5 tabular-nums">
                      {count} pendiente{count === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-sans text-neutral-500 dark:text-neutral-400 leading-snug">
                  Tareas evaluadas sin colección coincidente. Crea la colección sugerida o rebusca si ya la creaste.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar buzón"
                className="ygt-glass-icon-btn w-8 h-8 shrink-0 text-neutral-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Acción masiva opcional si hay más de 1 notificación */}
            {count > 1 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRecheckAll}
                  disabled={recheckingAll}
                  className="ygt-glass-btn min-h-[30px] px-3 py-1 text-[11px] font-sans font-semibold gap-1.5"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${recheckingAll ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{recheckingAll ? "Rebuscando..." : "Rebuscar todas"}</span>
                </button>
              </div>
            )}

            {/* Lista de notificaciones */}
            {count === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <Inbox
                  className="w-6 h-6 mx-auto text-neutral-300 dark:text-neutral-700"
                  aria-hidden="true"
                />
                <p className="text-xs font-sans font-medium text-neutral-600 dark:text-neutral-300">
                  No tienes tareas pendientes de asignar.
                </p>
                <p className="text-[11px] font-sans text-neutral-400 leading-relaxed max-w-xs mx-auto">
                  Cuando marques una tarea como hecha, aplazada u omitida y no encaje con ninguna faceta, aparecerá aquí con una propuesta.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {facetInboxTasks.map((task) => {
                  const draft = getDraftFor(task);
                  const badge = getStatusBadge(task.status);
                  const StatusIcon = badge.Icon;
                  const isCreating = creatingId === task.id;
                  const isRechecking = recheckingId === task.id;
                  const isBusy = isCreating || isRechecking || recheckingAll;

                  return (
                    <div
                      key={task.id}
                      className="rounded-xl p-3 bg-neutral-50/90 dark:bg-neutral-900/75 border border-neutral-200/80 dark:border-white/10 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-sans font-semibold text-neutral-950 dark:text-white leading-snug">
                            {task.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`ygt-glass-pill ${badge.pillClass} text-[10px] font-semibold px-2 py-0.5 inline-flex items-center gap-1`}
                            >
                              <StatusIcon className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>{badge.label}</span>
                            </span>
                            {task.dueDate && (
                              <span className="text-[10px] font-sans text-neutral-400 tabular-nums">
                                {task.dueDate}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => dismissFacetNotification(task.id)}
                          disabled={isBusy}
                          aria-label="Descartar notificación"
                          title="Descartar aviso"
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {task.facetSuggestion?.reason && (
                        <p className="text-[11px] font-sans text-neutral-500 dark:text-neutral-400 leading-relaxed">
                          {task.facetSuggestion.reason}
                        </p>
                      )}

                      {/* Sugerencia editable de nueva colección + subfaceta */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-neutral-500">
                            Nueva colección
                          </span>
                          <input
                            type="text"
                            value={draft.name}
                            onChange={(e) =>
                              setDraftField(task.id, "name", e.target.value, task)
                            }
                            placeholder="Ej: Salud y Deporte"
                            className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-950 text-xs font-sans text-neutral-950 dark:text-white focus:outline-none focus:border-neutral-900 dark:focus:border-white"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="block text-[10px] font-sans font-semibold uppercase tracking-wider text-neutral-500">
                            Subfaceta inicial
                          </span>
                          <input
                            type="text"
                            value={draft.subfacetName}
                            onChange={(e) =>
                              setDraftField(task.id, "subfacetName", e.target.value, task)
                            }
                            placeholder="Ej: Entrenamiento"
                            className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-950 text-xs font-sans text-neutral-950 dark:text-white focus:outline-none focus:border-neutral-900 dark:focus:border-white"
                          />
                        </label>
                      </div>

                      {/* Acciones: Crear y asociar + Rebuscar si se creó aparte */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleCreateFromInbox(task)}
                          disabled={isBusy}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-heading font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {isCreating ? "Creando..." : "Crear y asociar"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRecheck(task)}
                          disabled={isBusy}
                          title="Volver a buscar entre tus colecciones actuales"
                          className="ygt-glass-btn min-h-[36px] px-3 py-1.5 text-[11px] font-sans font-semibold gap-1.5 shrink-0 disabled:opacity-50"
                        >
                          <Search
                            className={`w-3.5 h-3.5 ${isRechecking ? "animate-spin" : ""}`}
                            aria-hidden="true"
                          />
                          <span>{isRechecking ? "Buscando..." : "Rebuscar"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
