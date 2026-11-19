"use client";

import React, { useRef, useEffect } from "react";
import useI18n from "@/hooks/useI18n";
import gsap from "gsap";
import MobileCardCarousel from "@/components/builder/MobileCardCarousel";
import {
  Cyan3DCapsule,
  Cyan3DHelix,
  Cyan3DTorus,
} from "@/components/shared/Vector3DShapes";

export default function HabitArchitectureSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
}) {
  const { translate } = useI18n();
  const containerRef = useRef(null);
  const isEditMode = mode === "edit";

  const content = section?.content || {};
  const rawEyebrow = content.eyebrow ?? section?.eyebrow ?? "Arquitectura del Hábito";
  const rawTitle = content.title ?? section?.title ?? "Tres pilares fundamentales";

  const eyebrow = translate(rawEyebrow);
  const title = translate(rawTitle);

  const rawPillars = content.pillars || [
    {
      num: "01",
      title: "Colecciones Intrínsecas",
      desc: "Crea tus dimensiones y proyectos (Universidad, Negocios, Salud...) y añade sub-apartados con nivel, fotos y notas. Todo queda vinculado a tu UID privado de Firebase. Nadie más puede ver tus áreas ni tus niveles.",
      tag: "Aislamiento por usuario",
    },
    {
      num: "02",
      title: "Sincronización Google Calendar",
      desc: "Al iniciar sesión con Google se importan automáticamente tus tareas y bloques agendados. Convierte lo que te propusiste hacer en un registro vivo, accionable y evaluable día a día.",
      tag: "OAuth 2.0 automático",
    },
    {
      num: "03",
      title: "Groq AI & Compromiso Real",
      desc: "Evalúa tus tareas con 3 estados claros: ✓ Completado, ➖ Medio (Línea Naranja), o ✗ Omitido. Groq AI analiza semánticamente la tarea y actualiza el nivel de la dimensión correspondiente.",
      tag: "Auditoría sin simulación",
    },
  ];

  const pillars = rawPillars.map((p) => ({
    ...p,
    title: translate(p.title),
    desc: translate(p.desc),
    tag: translate(p.tag),
  }));

  // GSAP animation in live mode
  useEffect(() => {
    if (isEditMode || typeof window === "undefined" || !containerRef.current) return;
    const anim = gsap.from(".ygt-pillar-card", {
      y: 20,
      opacity: 0,
      stagger: 0.1,
      duration: 0.8,
      ease: "power3.out",
      clearProps: "all",
    });
    return () => {
      anim.kill();
    };
  }, [isEditMode]);

  const renderPillarCard = (pillar, idx) => {
    const ShapeIcon = idx === 0 ? Cyan3DTorus : idx === 1 ? Cyan3DHelix : Cyan3DCapsule;

    return (
      <div
        key={idx}
        className="group/pillar ygt-pillar-card rounded-[2.25rem] p-2 sm:p-2.5 bg-gradient-to-b from-neutral-200/70 via-neutral-100/40 to-neutral-200/20 dark:from-neutral-800/60 dark:via-neutral-900/30 dark:to-neutral-950/20 border border-neutral-300/50 dark:border-white/10 shadow-[0_16px_36px_-12px_rgba(0,0,0,0.06)] dark:shadow-[0_20px_45px_-12px_rgba(0,0,0,0.6)] hover:border-cyan-500/40 hover:shadow-[0_20px_45px_-12px_rgba(14,165,233,0.2)] transition-all duration-300 backdrop-blur-xl h-full"
      >
        <div className="rounded-[1.75rem] p-6 sm:p-7 bg-white/95 dark:bg-neutral-950/90 border border-neutral-200/70 dark:border-white/[0.06] space-y-4 sm:space-y-5 h-full flex flex-col justify-between">
          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex items-center justify-center font-sans font-bold text-xs text-neutral-950 dark:text-white shadow-sm">
                {pillar.num}
              </div>
              <ShapeIcon size={40} className="group-hover/pillar:scale-115 transition-transform duration-300" />
            </div>
            <h3 className="text-base sm:text-lg font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
              {pillar.title}
            </h3>
            <p className="text-xs sm:text-sm font-sans text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {pillar.desc}
            </p>
          </div>
          <div className="pt-2 border-t border-neutral-200/60 dark:border-neutral-800/60 font-sans text-[11px] font-medium uppercase tracking-wider text-neutral-400 flex items-center justify-between">
            <span>{pillar.tag}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 opacity-60 group-hover/pillar:opacity-100 transition-opacity" />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      id="como-funciona"
      onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section.id); } : undefined}
      className={`w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex flex-col justify-center py-4 sm:py-10 transition-all ${
        isEditMode && isSelected
          ? "ring-2 ring-neutral-950 dark:ring-white rounded-3xl"
          : isEditMode
          ? "hover:ring-1 hover:ring-neutral-400/50 cursor-pointer rounded-3xl"
          : ""
      }`}
    >
      <div className="space-y-1.5 mb-4 sm:mb-8">
        <span className="font-sans text-xs font-semibold uppercase tracking-wider text-neutral-500">
          {eyebrow}
        </span>
        <h2 className="text-xl sm:text-4xl lg:text-5xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
          {title}
        </h2>
      </div>

      {/* Desktop Grid: 3 columnas */}
      <div ref={containerRef} className="hidden md:grid md:grid-cols-3 gap-6 sm:gap-8">
        {pillars.map((pillar, idx) => renderPillarCard(pillar, idx))}
      </div>

      {/* Mobile Swipeable Bento Grid: Carrusel horizontal con 120Hz Scroll-Snap y Peek */}
      <div className="md:hidden -mx-2 px-1">
        <MobileCardCarousel
          itemCount={pillars.length}
          showArrows={true}
          showDots={true}
          peek={true}
          className="py-1"
        >
          {pillars.map((pillar, idx) => renderPillarCard(pillar, idx))}
        </MobileCardCarousel>
      </div>

    </div>
  );
}
