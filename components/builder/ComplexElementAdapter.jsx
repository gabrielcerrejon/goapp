"use client";

import React from "react";
import { getComplexComponent } from "@/lib/complex/registry";
import { ensureBuiltinComplexComponents } from "@/lib/complex/initBuiltins";
import { Sparkles, Code, EyeOff } from "lucide-react";

ensureBuiltinComplexComponents();

/**
 * ComplexElementAdapter
 * Adaptador del Builder para Elementos Complejos de Código (Tipo B).
 *
 * Actúa como punto de montaje opaco:
 * - Aísla el interior del componente del editor (caja negra).
 * - Garantiza la visibilidad por dispositivo (desktop, tablet, mobile).
 * - Proporciona selección segura en el canvas sin romper eventos internos.
 */
export default function ComplexElementAdapter({
  element,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  sharedData = {},
}) {
  if (!element) return null;

  const isEditMode = mode === "edit";
  const complexType = element.complexType || element.metadata?.complexType;
  const definition = getComplexComponent(complexType);

  const { visibility = {}, responsive = {}, viewports = {} } = element;
  const deskVp = viewports.desktop || {};
  const tabVp = viewports.tablet || {};
  const mobVp = viewports.mobile || {};

  // Comprobación canónica de visibilidad por viewport
  const isHiddenGlobally = visibility.active === false;
  const isHiddenOnAll =
    isHiddenGlobally ||
    (visibility.desktop === false && visibility.tablet === false && visibility.mobile === false) ||
    (responsive.hideOnDesktop === true && responsive.hideOnTablet === true && responsive.hideOnMobile === true) ||
    (deskVp.hidden === true && tabVp.hidden === true && mobVp.hidden === true);

  const showOnDesktop = !isHiddenOnAll && visibility.desktop !== false && responsive.hideOnDesktop !== true && deskVp.hidden !== true;
  const showOnTablet = !isHiddenOnAll && visibility.tablet !== false && responsive.hideOnTablet !== true && tabVp.hidden !== true;
  const showOnMobile = !isHiddenOnAll && visibility.mobile !== false && responsive.hideOnMobile !== true && mobVp.hidden !== true;

  const isVisibleForCurrentViewport =
    viewport === "mobile" ? showOnMobile : viewport === "tablet" ? showOnTablet : showOnDesktop;

  // En storefront vivo:
  if (!isEditMode) {
    if (isHiddenOnAll || !isVisibleForCurrentViewport) {
      return null;
    }
  }

  // En modo canvas del editor:
  if (isEditMode) {
    if (!isVisibleForCurrentViewport && !isSelected) {
      return null;
    }
  }

  // Si no está registrado en el registro seguro:
  if (!definition || !definition.component) {
    if (isEditMode) {
      return (
        <div
          onClick={(e) => {
            e.stopPropagation();
            onSelect("element", element.id);
          }}
          className={`p-4 my-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/70 text-amber-900 text-xs flex items-center justify-between cursor-pointer transition-all ${
            isSelected ? "ring-2 ring-amber-500 shadow-md" : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <Code className="w-4 h-4 text-amber-600" />
            <span>
              <strong>Elemento Complejo no encontrado:</strong> {complexType || "desconocido"}
            </span>
          </div>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-200/60">
            No Registrado
          </span>
        </div>
      );
    }
    return null;
  }

  const Component = definition.component;

  // Render en storefront vivo: salida limpia sin sobrecoste
  if (!isEditMode) {
    return (
      <div className="w-full relative complex-element-mount" data-complex-type={complexType}>
        <Component
          element={element}
          mode={mode}
          viewport={viewport}
          isSelected={false}
          sharedData={sharedData}
          {...(element.metadata || {})}
        />
      </div>
    );
  }

  // Render en canvas del editor: envoltorio seguro de selección
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onSelect("element", element.id);
      }}
      className={`group relative w-full transition-all cursor-pointer select-none ${
        isSelected
          ? "ring-2 ring-emerald-500 rounded-xl shadow-lg ring-offset-2"
          : "hover:ring-1 hover:ring-emerald-400/50 rounded-xl"
      } ${!isVisibleForCurrentViewport ? "opacity-40" : ""}`}
    >
      {/* Badge de identificación en modo editor */}
      <div
        className={`absolute -top-3 left-4 z-30 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider transition-all pointer-events-none ${
          isSelected
            ? "bg-emerald-600 text-white shadow-sm font-semibold"
            : "bg-neutral-900/80 text-emerald-300 opacity-0 group-hover:opacity-100"
        }`}
      >
        <Sparkles className="w-2.5 h-2.5" />
        <span>COMPLEJO: {definition.name}</span>
        {!isVisibleForCurrentViewport && (
          <span className="ml-1 text-[9px] text-amber-300 font-bold">(Oculto en {viewport})</span>
        )}
      </div>

      {/* Capa de protección para que canvas/Three.js no capture el puntero durante la edición */}
      <div className="relative pointer-events-auto">
        <Component
          element={element}
          mode={mode}
          viewport={viewport}
          isSelected={isSelected}
          sharedData={sharedData}
          {...(element.metadata || {})}
        />
      </div>
    </div>
  );
}
