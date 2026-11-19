"use client";

import { useRef, useState } from "react";
import Link from "@/components/shared/LocalizedLink";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Heart, ArrowRight, Sparkles, Feather } from "lucide-react";
import useI18n from "@/hooks/useI18n";
import { getDevicePerformanceTier } from "@/lib/motion/performance";

export default function EditorialLetterSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
  sharedData = {},
}) {
  const containerRef = useRef(null);
  const cardRef = useRef(null);
  const isEditMode = mode === "edit";
  const { translate } = useI18n();

  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });

  const eyebrow = section?.eyebrow ?? "Carta del Equipo • Con Gratitud";
  const title = section?.title ?? "Vestir a vuestra pantera interior y resetear vuestros armarios.";
  const subtitle = section?.subtitle ?? 
    "Esperamos que nuestro proyecto sea de vuestro agrado y pueda ser nuestro medio de vida gracias a vuestras compras.\n\nY recordar que vestir a vuestra pantera interior así cómo resetear vuestros armarios es más fácil y económico de lo que creíais.\n\nMil gracias por leernos y dedicarnos unos minutos de ese poco tiempo del que disponemos a día de hoy.";
  const signature = section?.signature ?? "El equipo de Puro Reset.";
  const signatureRole = section?.signatureRole ?? "Fundadores & Equipo • De Noxa a Puro Reset";
  const buttonText = section?.buttonText ?? "Explorar Toda la Colección";
  const buttonUrl = section?.buttonUrl ?? "/categories";

  const handleTextUpdate = (field, newText) => {
    const trimmed = (newText || "").trim();
    onUpdateSection(section?.id, { [field]: trimmed });
  };

  const handleMouseMove = (e) => {
    if (isEditMode || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setMousePos({ x, y });
  };

  useGSAP(
    () => {
      if (typeof window === "undefined" || !containerRef.current) return;
      const isSimulator = Boolean(
        window.__ANTIGRAVITY_SIMULATOR__ ||
          containerRef.current.closest("[data-simulator='true']") ||
          containerRef.current.closest(".builder-mobile-canvas")
      );
      const isEditorOrPreview = isEditMode || mode === "preview" || isSimulator;
      const perfTier = getDevicePerformanceTier();
      const isLowTier = perfTier === "low";
      const isReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isMobileMode = viewport === "mobile" || window.innerWidth < 768;

      if (isEditorOrPreview || isLowTier || isReduced || isMobileMode) {
        gsap.set(".editorial-letter-anim", {
          clearProps: "all",
          opacity: 1,
          y: 0,
          scale: 1,
          visibility: "visible",
        });
        return;
      }

      gsap.registerPlugin(ScrollTrigger);
      const scroller = containerRef.current.closest("[data-simulator='true']") || window;

      gsap.fromTo(
        cardRef.current,
        { y: 40, opacity: 0, scale: 0.98 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 1.0,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: containerRef.current,
            scroller,
            start: "top 85%",
            once: true,
          },
        }
      );
    },
    {
      scope: containerRef,
      dependencies: [isEditMode, mode, viewport],
    }
  );

  const paddingY = section?.style?.paddingY || "py-1 sm:py-2";

  const maxWidthRaw = section?.style?.maxWidth || sharedData?.sectionMaxWidth || "max-w-7xl";
  const isCustomWidth = maxWidthRaw && !maxWidthRaw.startsWith("max-w-");
  const maxWidthClass = isCustomWidth ? "" : maxWidthRaw;
  const maxWidthStyle = isCustomWidth ? { maxWidth: maxWidthRaw } : {};

  return (
    <section
      id={section?.id || "editorial-letter-section"}
      ref={containerRef}
      data-editable="block"
      data-editable-type="container"
      onClick={
        isEditMode
          ? (e) => {
              e.stopPropagation();
              onSelect("section", section?.id);
            }
          : undefined
      }
      style={maxWidthStyle}
      className={`w-full ${paddingY} px-4 sm:px-6 md:px-8 ${maxWidthClass} mx-auto transition-all relative ${
        isEditMode
          ? isSelected
            ? "ring-2 ring-emerald-500 rounded-3xl"
            : "hover:outline-dashed hover:outline-1 hover:outline-neutral-300 rounded-3xl"
          : ""
      }`}
    >
      {/* Badge identificativo en modo editor */}
      {isEditMode && isSelected && (
        <span className="absolute -top-3 left-6 z-30 bg-emerald-950 text-emerald-300 text-[9px] font-bold uppercase tracking-wider px-2.5 py-1 rounded shadow-md border border-emerald-600/50 flex items-center gap-1.5">
          <Heart className="w-3 h-3 text-emerald-400" />
          <span>CARTA DEL EQUIPO • CIERRE EDITORIAL</span>
        </span>
      )}

      {/* ELEMENTO INTERACTIVO DE FONDO NO MODIFICABLE: Aura translúcida y resplandor ambiental */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none -z-10" aria-hidden="true">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] rounded-full blur-[130px] opacity-25"
          style={{
            background: "radial-gradient(circle, rgba(16, 185, 129, 0.35) 0%, rgba(99, 102, 241, 0.2) 40%, rgba(255, 94, 0, 0.15) 70%, transparent 80%)",
          }}
        />
      </div>

      {/* TARJETA GLASSMORPHIC EDITORIAL CENTRADA */}
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        className="editorial-letter-anim relative max-w-4xl mx-auto rounded-3xl p-8 sm:p-14 md:p-16 border border-neutral-200/80 dark:border-white/10 bg-white/70 dark:bg-neutral-900/80 backdrop-blur-2xl shadow-2xl overflow-hidden transition-all duration-300"
        style={{
          boxShadow: "0 25px 60px -15px rgba(0, 0, 0, 0.15), inset 0 1px 1px rgba(255, 255, 255, 0.4)",
        }}
      >
        {/* Spotlight dinámico bajo el cursor */}
        <div
          className="pointer-events-none absolute inset-0 opacity-40 transition-opacity duration-500"
          style={{
            background: `radial-gradient(600px circle at ${mousePos.x}% ${mousePos.y}%, rgba(255, 255, 255, 0.12), transparent 40%)`,
          }}
        />

        {/* Marca de agua sutil de la pantera / icono en el fondo */}
        <div className="absolute -bottom-10 -right-10 pointer-events-none select-none opacity-[0.03] dark:opacity-[0.05] text-neutral-900 dark:text-white">
          <Feather className="w-80 h-80" />
        </div>

        {/* Eyebrow Pill Badge */}
        {eyebrow && (
          <div
            onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
            className={`mb-6 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 dark:bg-emerald-400/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 backdrop-blur-xl ${
              isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500" : ""
            }`}
          >
            <Heart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-emerald-500/20" />
            <span
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onBlur={(e) => handleTextUpdate("eyebrow", e.currentTarget.innerText)}
              className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase outline-none"
            >
              {isEditMode ? eyebrow : translate(eyebrow)}
            </span>
          </div>
        )}

        {/* Titular Potente de la Carta */}
        {title && (
          <h2
            onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
            contentEditable={isEditMode}
            suppressContentEditableWarning={true}
            onBlur={(e) => handleTextUpdate("title", e.currentTarget.innerText)}
            className={`text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.14] text-neutral-900 dark:text-white mb-8 outline-none ${
              isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1" : ""
            }`}
          >
            {isEditMode ? title : translate(title)}
          </h2>
        )}

        {/* Cuerpo de la Carta (Texto Íntegro del Usuario) */}
        {subtitle && (
          <div
            onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
            contentEditable={isEditMode}
            suppressContentEditableWarning={true}
            onBlur={(e) => handleTextUpdate("subtitle", e.currentTarget.innerText)}
            className={`text-base sm:text-lg lg:text-xl leading-relaxed text-neutral-700 dark:text-neutral-300 font-light space-y-4 whitespace-pre-line mb-10 max-w-3xl outline-none ${
              isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded p-1 -m-1" : ""
            }`}
          >
            {isEditMode ? subtitle : translate(subtitle)}
          </div>
        )}

        {/* Separador sutil */}
        <div className="w-full h-px bg-gradient-to-r from-neutral-200 via-neutral-300 to-transparent dark:from-white/10 dark:via-white/20 dark:to-transparent mb-8" />

        {/* Bloque de Firma y Botón de Acción */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <p
              onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onBlur={(e) => handleTextUpdate("signature", e.currentTarget.innerText)}
              className={`font-serif italic text-2xl sm:text-3xl text-neutral-900 dark:text-white font-medium tracking-wide outline-none ${
                isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1" : ""
              }`}
            >
              {isEditMode ? signature : translate(signature)}
            </p>
            <p
              onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onBlur={(e) => handleTextUpdate("signatureRole", e.currentTarget.innerText)}
              className={`text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 font-mono uppercase tracking-wider outline-none ${
                isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1" : ""
              }`}
            >
              {isEditMode ? signatureRole : translate(signatureRole)}
            </p>
          </div>

          {buttonText && (
            <div>
              {mode !== "live" ? (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect("section", section?.id);
                  }}
                  className="tactile-btn inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-100 font-semibold text-sm transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                >
                  <span
                    contentEditable={isEditMode}
                    suppressContentEditableWarning={true}
                    onBlur={(e) => handleTextUpdate("buttonText", e.currentTarget.innerText)}
                    className="outline-none"
                  >
                    {isEditMode ? buttonText : translate(buttonText)}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </span>
              ) : (
                <Link
                  href={buttonUrl || "/categories"}
                  className="tactile-btn group inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-100 font-semibold text-sm transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98]"
                >
                  <span>{translate(buttonText)}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
