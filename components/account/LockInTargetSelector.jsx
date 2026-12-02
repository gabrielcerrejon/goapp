"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Folder, Layers, Plus, X } from "lucide-react";

export function isValidLockInTarget(target, facets = []) {
  if (!target?.facetId || !target?.elementId) return false;
  const facet = facets.find((f) => f.id === target.facetId);
  if (!facet) return false;
  const elements = Array.isArray(facet.elements) ? facet.elements : [];
  return elements.some((el) => el.id === target.elementId);
}

export function resolveLockInTarget(target, facets = []) {
  if (!target?.facetId || !target?.elementId) return null;
  const facet = facets.find((f) => f.id === target.facetId);
  if (!facet) return null;
  const elements = Array.isArray(facet.elements) ? facet.elements : [];
  const element = elements.find((el) => el.id === target.elementId);
  if (!element) return null;
  return {
    facetId: facet.id,
    facetName: facet.name || "Faceta",
    elementId: element.id,
    elementName: element.name || "Subfaceta",
  };
}

export default function LockInTargetSelector({
  facets = [],
  target = null,
  onSelectTarget,
  onCreateFacet,
  onAddElement,
  isLoadingFacets = false,
  compact = false,
  confirmLabel = null,
  onConfirm = null,
}) {
  const [selectedFacetId, setSelectedFacetId] = useState(
    target?.facetId || facets[0]?.id || ""
  );
  const [creatingFacet, setCreatingFacet] = useState(false);
  const [newFacetName, setNewFacetName] = useState("");
  const [newInitialSubfacetName, setNewInitialSubfacetName] = useState("");
  const [creatingSubfacet, setCreatingSubfacet] = useState(false);
  const [newSubfacetName, setNewSubfacetName] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (target?.facetId && facets.some((f) => f.id === target.facetId)) {
      setSelectedFacetId(target.facetId);
    } else if (
      (!selectedFacetId || !facets.some((f) => f.id === selectedFacetId)) &&
      facets.length > 0
    ) {
      setSelectedFacetId(facets[0].id);
    }
  }, [target?.facetId, facets, selectedFacetId]);

  const activeFacet = useMemo(
    () => facets.find((f) => f.id === selectedFacetId) || facets[0] || null,
    [facets, selectedFacetId]
  );

  const subfacets = useMemo(
    () => (Array.isArray(activeFacet?.elements) ? activeFacet.elements : []),
    [activeFacet]
  );

  const resolvedTarget = useMemo(
    () => resolveLockInTarget(target, facets),
    [target, facets]
  );

  const handleFacetChange = (nextFacetId) => {
    setSelectedFacetId(nextFacetId);
    setErrorMsg("");
    const nextFacet = facets.find((f) => f.id === nextFacetId);
    const nextElements = Array.isArray(nextFacet?.elements)
      ? nextFacet.elements
      : [];
    if (nextElements.length > 0) {
      onSelectTarget?.({
        facetId: nextFacet.id,
        facetName: nextFacet.name || "Faceta",
        elementId: nextElements[0].id,
        elementName: nextElements[0].name || "Subfaceta",
      });
    } else {
      onSelectTarget?.(null);
    }
  };

  const handleSubfacetChange = (nextElementId) => {
    setErrorMsg("");
    if (!activeFacet || !nextElementId) {
      onSelectTarget?.(null);
      return;
    }
    const elem = subfacets.find((el) => el.id === nextElementId);
    if (!elem) {
      onSelectTarget?.(null);
      return;
    }
    onSelectTarget?.({
      facetId: activeFacet.id,
      facetName: activeFacet.name || "Faceta",
      elementId: elem.id,
      elementName: elem.name || "Subfaceta",
    });
  };

  const handleCreateFacetAndSubfacet = async (e) => {
    e.preventDefault();
    const facetTitle = newFacetName.trim();
    const subTitle = newInitialSubfacetName.trim();
    if (!facetTitle || !subTitle) {
      setErrorMsg("Indica el nombre de la carpeta (faceta) y de la subfaceta.");
      return;
    }
    if (!onCreateFacet) return;
    setBusy(true);
    setErrorMsg("");
    try {
      const created = await onCreateFacet({
        name: facetTitle,
        description: "",
        order: facets.length,
        elements: [
          {
            id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: subTitle,
            level: 1,
            characteristics: {},
          },
        ],
      });
      const createdElements = Array.isArray(created?.elements)
        ? created.elements
        : [];
      const firstElem = createdElements[0];
      if (created?.id) {
        setSelectedFacetId(created.id);
      }
      if (created?.id && firstElem?.id) {
        onSelectTarget?.({
          facetId: created.id,
          facetName: created.name || facetTitle,
          elementId: firstElem.id,
          elementName: firstElem.name || subTitle,
        });
      }
      setNewFacetName("");
      setNewInitialSubfacetName("");
      setCreatingFacet(false);
    } catch (err) {
      setErrorMsg(err?.message || "No se pudo crear la carpeta.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubfacet = async (e) => {
    e.preventDefault();
    const subTitle = newSubfacetName.trim();
    if (!activeFacet?.id || !subTitle) {
      setErrorMsg("Escribe un nombre para la subfaceta.");
      return;
    }
    if (!onAddElement) return;
    setBusy(true);
    setErrorMsg("");
    try {
      const createdElem = await onAddElement(activeFacet.id, {
        name: subTitle,
        level: 1,
        characteristics: {},
      });
      if (createdElem?.id) {
        onSelectTarget?.({
          facetId: activeFacet.id,
          facetName: activeFacet.name || "Faceta",
          elementId: createdElem.id,
          elementName: createdElem.name || subTitle,
        });
      }
      setNewSubfacetName("");
      setCreatingSubfacet(false);
    } catch (err) {
      setErrorMsg(err?.message || "No se pudo crear la subfaceta.");
    } finally {
      setBusy(false);
    }
  };

  const hasValidTarget = Boolean(resolvedTarget);

  return (
    <div
      className={
        compact
          ? "space-y-3"
          : "rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white/85 dark:bg-[#141518]/90 px-4 py-3.5 shadow-sm"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400">
          <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
          <span>Destino Lock In (Subfaceta obligatoria)</span>
        </div>

        <div className="flex items-center gap-1.5">
          {onCreateFacet && (
            <button
              type="button"
              onClick={() => {
                setCreatingFacet((prev) => !prev);
                setCreatingSubfacet(false);
                setErrorMsg("");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2 py-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Plus className="h-3 w-3" />
              <span>Nueva faceta</span>
            </button>
          )}
          {activeFacet && onAddElement && (
            <button
              type="button"
              onClick={() => {
                setCreatingSubfacet((prev) => !prev);
                setCreatingFacet(false);
                setErrorMsg("");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2 py-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Plus className="h-3 w-3" />
              <span>Nueva subfaceta</span>
            </button>
          )}
        </div>
      </div>

      {/* Selectores Faceta (carpeta) + Subfaceta */}
      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="block">
          <span className="mb-1 flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <Folder className="h-3 w-3" />
            Faceta (Carpeta)
          </span>
          <select
            value={activeFacet?.id || ""}
            disabled={isLoadingFacets || facets.length === 0 || busy}
            onChange={(e) => handleFacetChange(e.target.value)}
            className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs font-medium text-neutral-900 dark:text-neutral-100 outline-none focus:border-cyan-500"
          >
            {facets.length === 0 ? (
              <option value="">Sin facetas creadas</option>
            ) : (
              facets.map((facet) => (
                <option key={facet.id} value={facet.id}>
                  {facet.name || "Faceta sin título"}
                </option>
              ))
            )}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <Layers className="h-3 w-3" />
            Subfaceta (Estadísticas)
          </span>
          <select
            value={resolvedTarget?.facetId === activeFacet?.id ? resolvedTarget?.elementId || "" : ""}
            disabled={isLoadingFacets || !activeFacet || subfacets.length === 0 || busy}
            onChange={(e) => handleSubfacetChange(e.target.value)}
            className={`w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none focus:border-cyan-500 ${
              hasValidTarget
                ? "border-cyan-500/60 bg-cyan-50/40 dark:bg-cyan-950/20 text-neutral-900 dark:text-neutral-100"
                : "border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/20 text-neutral-900 dark:text-neutral-100"
            }`}
          >
            {subfacets.length === 0 ? (
              <option value="">Esta carpeta no tiene subfacetas</option>
            ) : (
              <>
                <option value="">Selecciona una subfaceta...</option>
                {subfacets.map((el) => (
                  <option key={el.id} value={el.id}>
                    {el.name || "Subfaceta"}
                  </option>
                ))}
              </>
            )}
          </select>
        </label>
      </div>

      {/* Aviso si la carpeta elegida esta vacia */}
      {!isLoadingFacets && (facets.length === 0 || (activeFacet && subfacets.length === 0)) && !creatingFacet && !creatingSubfacet && (
        <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
          {facets.length === 0
            ? "Crea una faceta con su primera subfaceta para poder iniciar una sesión con tiempo."
            : `La carpeta "${activeFacet.name}" necesita al menos una subfaceta para registrar tiempo y estadísticas.`}
        </p>
      )}

      {/* Creacion rapida de nueva Faceta + Subfaceta inicial */}
      {creatingFacet && (
        <form
          onSubmit={handleCreateFacetAndSubfacet}
          className="mt-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 p-3 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={newFacetName}
              onChange={(e) => setNewFacetName(e.target.value)}
              placeholder="Nombre faceta (carpeta)..."
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-cyan-500"
            />
            <input
              type="text"
              value={newInitialSubfacetName}
              onChange={(e) => setNewInitialSubfacetName(e.target.value)}
              placeholder="Primera subfaceta obligatoria..."
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-cyan-500"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreatingFacet(false)}
              className="rounded-lg px-2.5 py-1 text-[11px] text-neutral-500 hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50"
            >
              <Check className="h-3 w-3" />
              <span>{busy ? "Creando..." : "Crear y seleccionar"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Creacion rapida de nueva Subfaceta en la carpeta seleccionada */}
      {creatingSubfacet && activeFacet && (
        <form
          onSubmit={handleCreateSubfacet}
          className="mt-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 p-3 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={newSubfacetName}
            onChange={(e) => setNewSubfacetName(e.target.value)}
            placeholder={`Nueva subfaceta en ${activeFacet.name}...`}
            className="flex-1 min-w-[180px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-cyan-500"
          />
          <button
            type="button"
            onClick={() => setCreatingSubfacet(false)}
            className="rounded-lg px-2.5 py-1 text-[11px] text-neutral-500 hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50"
          >
            <Check className="h-3 w-3" />
            <span>{busy ? "Añadiendo..." : "Añadir subfaceta"}</span>
          </button>
        </form>
      )}

      {errorMsg && (
        <p className="mt-2 text-[11px] font-medium text-red-600 dark:text-red-400">
          {errorMsg}
        </p>
      )}

      {confirmLabel && onConfirm && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            disabled={!hasValidTarget || busy}
            onClick={() => onConfirm(resolvedTarget)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function LockInTargetGateModal({
  open,
  facets = [],
  target = null,
  isLoadingFacets = false,
  onSelectTarget,
  onCreateFacet,
  onAddElement,
  onConfirm,
  onClose,
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar faceta y subfaceta para Lock In"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111214] p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-cyan-600 dark:text-cyan-400">
              Antes de empezar
            </p>
            <h3 className="mt-0.5 text-base font-semibold text-neutral-950 dark:text-neutral-50">
              Asigna una subfaceta a esta sesión
            </h3>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              La faceta organiza como carpeta y la subfaceta acumula tu tiempo invertido y productividad.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Cerrar selector"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <LockInTargetSelector
          facets={facets}
          target={target}
          isLoadingFacets={isLoadingFacets}
          onSelectTarget={onSelectTarget}
          onCreateFacet={onCreateFacet}
          onAddElement={onAddElement}
          compact
          confirmLabel="Iniciar sesión"
          onConfirm={(resolved) => onConfirm?.(resolved)}
        />
      </div>
    </div>,
    document.body
  );
}
