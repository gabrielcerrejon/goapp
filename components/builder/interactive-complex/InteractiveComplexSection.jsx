"use client";

import React from "react";
import ExperienceOrbitVariant from "./ExperienceOrbitVariant";
import AboutHaloVariant from "./AboutHaloVariant";
import AntigravityBentoSection from "@/components/builder/AntigravityBentoSection";
import JaguarPawVariant from "./JaguarPawVariant";
import BlackFridaySection from "@/components/builder/BlackFridaySection";
import { Sparkles, Lock, Eye, EyeOff, Copy, Trash2, Plus } from "lucide-react";

/**
 * InteractiveComplexSection
 * Architectural dispatcher for specialized high-end interactive experiences.
 * Enforces separation: Protected presentation/physics vs. clean content binding.
 */
export default function InteractiveComplexSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onQuickAction = () => {},
  sharedData = {},
}) {
  if (!section) return null;

  const isEditMode = mode === "edit";
  const { content = {}, variant = "experience-orbit", visibility = {}, responsive = {} } = section;

  // Visibility checks
  const isExplicitlyHidden = section.visible === false || visibility.active === false;
  const isHiddenOnAll =
    isExplicitlyHidden ||
    (visibility.desktop === false && visibility.tablet === false && visibility.mobile === false) ||
    (responsive.hideOnDesktop === true && responsive.hideOnTablet === true && responsive.hideOnMobile === true);

  const showOnDesktop = !isHiddenOnAll && visibility.desktop !== false && responsive.hideOnDesktop !== true;
  const showOnTablet = !isHiddenOnAll && visibility.tablet !== false && responsive.hideOnTablet !== true;
  const showOnMobile = !isHiddenOnAll && visibility.mobile !== false && responsive.hideOnMobile !== true;

  if (mode === "live") {
    if (isHiddenOnAll) return null;
    if (viewport === "mobile" && !showOnMobile) return null;
    if (viewport === "tablet" && !showOnTablet) return null;
    if (viewport === "desktop" && !showOnDesktop) return null;
  }

  if (isEditMode) {
    if (viewport === "mobile" && !showOnMobile && !isSelected) return null;
    if (viewport === "tablet" && !showOnTablet && !isSelected) return null;
    if (viewport === "desktop" && !showOnDesktop && !isSelected) return null;
  }

  const effectiveVariant =
    (section.type === "jaguar_paw" || section.type === "JAGUAR_PAW" || section.id === "sec_jaguar_paw_canonical")
      ? "jaguar-paw"
      : (section.type === "black_friday" || section.type === "BLACK_FRIDAY" || section.id === "sec_black_friday_canonical" || section.variant === "black-friday")
        ? "black-friday"
        : (variant || "experience-orbit");

  // Variant resolution
  const renderVariant = () => {
    switch (effectiveVariant) {
      case "about-halo-3d":
      case "about-hero-complex":
        return (
          <AboutHaloVariant
            section={section}
            content={content}
            viewport={viewport}
            mode={mode}
            isSelected={isSelected}
          />
        );

      case "bento-editorial":
      case "bento_grid":
        return (
          <AntigravityBentoSection
            section={section}
            mode={mode}
            viewport={viewport}
            isSelected={isSelected}
            onSelect={onSelect}
          />
        );

      case "jaguar-paw":
      case "jaguar_paw":
        return (
          <JaguarPawVariant
            section={section}
            content={content}
            sharedData={sharedData}
            viewport={viewport}
            mode={mode}
            isSelected={isSelected}
            onSelect={onSelect}
          />
        );

      case "black-friday":
      case "black_friday":
        return (
          <BlackFridaySection
            section={section}
            sharedData={sharedData}
            viewport={viewport}
            mode={mode}
            isSelected={isSelected}
            onSelect={onSelect}
          />
        );

      case "experience-orbit":
      default:
        return (
          <ExperienceOrbitVariant
            section={section}
            content={content}
            viewport={viewport}
            mode={mode}
            isSelected={isSelected}
          />
        );
    }
  };

  return (
    <div
      onClick={(e) => {
        if (isEditMode) {
          e.stopPropagation();
          onSelect("section", section.id);
        }
      }}
      className={`relative w-full h-full transition-all ${
        isEditMode
          ? isSelected
            ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-black z-30"
            : "hover:outline-dashed hover:outline-1 hover:outline-emerald-400/60 cursor-pointer"
          : ""
      } ${isHiddenOnAll && isEditMode ? "opacity-50" : ""}`}
    >
      {/* Floating Header Tag in Edit Mode when selected */}
      {isEditMode && isSelected && (
        <div className="absolute top-3 left-4 right-4 z-40 flex items-center justify-between pointer-events-auto">
          <div className="flex items-center gap-2 bg-neutral-950/95 text-emerald-300 text-[10px] font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full shadow-2xl border border-emerald-500/40 backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>INTERACTIVE COMPLEX: {variant.toUpperCase()}</span>
            <span className="text-neutral-400 text-[9px] font-normal font-mono border-l border-white/20 pl-2">
              DIRECCIÓN ARTÍSTICA PROTEGIDA
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-950/95 p-1 rounded-full border border-white/20 shadow-xl backdrop-blur-md">
            <button
              type="button"
              title="Añadir Elemento a esta Sección"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("add_element", section.id, "section");
              }}
              className="px-2.5 py-1 bg-emerald-600/80 hover:bg-emerald-500 text-white rounded-full text-xs font-semibold flex items-center gap-1 transition-colors shadow-md"
            >
              <Plus className="w-3 h-3" />
              <span>+ Elemento</span>
            </button>
            <button
              type="button"
              title="Duplicar sección"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("duplicate", section.id, "section");
              }}
              className="p-1 hover:bg-white/20 text-neutral-200 rounded-full text-xs transition-colors"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={isHiddenOnAll ? "Mostrar sección" : "Ocultar sección"}
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("hide", section.id, "section");
              }}
              className="p-1 hover:bg-white/20 text-neutral-200 rounded-full text-xs transition-colors"
            >
              {isHiddenOnAll ? <EyeOff className="w-3 h-3 text-amber-400" /> : <Eye className="w-3 h-3" />}
            </button>
            <button
              type="button"
              title="Eliminar sección"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("delete", section.id, "section");
              }}
              className="p-1 hover:bg-red-500/20 text-red-400 rounded-full text-xs transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Hidden Overlay notice in Edit Mode */}
      {isEditMode && isHiddenOnAll && (
        <div className="absolute inset-0 bg-neutral-950/80 z-20 flex items-center justify-center backdrop-blur-xs pointer-events-none">
          <div className="bg-neutral-900 border border-neutral-700 text-white text-xs px-4 py-2 rounded-xl flex items-center gap-2 shadow-xl">
            <EyeOff className="w-4 h-4 text-amber-400" />
            <span>Esta experiencia interactiva está oculta en la tienda</span>
          </div>
        </div>
      )}

      {/* Render Specialized Experience */}
      {renderVariant()}
    </div>
  );
}
