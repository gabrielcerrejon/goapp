"use client";

import React, { useRef, useEffect } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import useI18n from "@/hooks/useI18n";
import { Activity } from "lucide-react";
import gsap from "gsap";
import MobileCardCarousel from "@/components/builder/MobileCardCarousel";
import {
  Cyan3DCylinderBar,
  Cyan3DSphere,
  Cyan3DTorus,
  Cyan3DHelix,
  Cyan3DCapsule,
} from "@/components/shared/Vector3DShapes";

export default function FacetsDashboardSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
}) {
  const locale = useLocale() || "es-ES";
  const { translate } = useI18n();
  const cardRef = useRef(null);
  const isEditMode = mode === "edit";

  const content = section?.content || {};
  const rawBadge = content.badge ?? section?.badge ?? "Tablero Personal de Niveles";
  const rawTitle = content.title ?? section?.title ?? "Tus Dimensiones & Niveles Reales";
  const commitment = content.commitment ?? section?.commitment ?? "88%";

  const badge = translate(rawBadge);
  const title = translate(rawTitle);

  const rawFacets = content.facets || [
    { name: "Universidad", level: "LVL 4", progress: 80, color: "blue", desc: "Álgebra Lineal, Algoritmos & Concurrencia." },
    { name: "Negocios", level: "LVL 3", progress: 65, color: "amber", desc: "Validación de clientes, prospección B2B & propuesta de valor." },
    { name: "Gimnasio", level: "LVL 2", progress: 45, color: "emerald", desc: "Rutina de empuje, sentadillas pesadas & movilidad articular." },
  ];

  const facets = rawFacets.map((facet) => ({
    ...facet,
    name: translate(facet.name),
    desc: translate(facet.desc),
  }));

  // GSAP animation in live mode
  useEffect(() => {
    if (isEditMode || typeof window === "undefined" || !cardRef.current) return;
    const anim = gsap.from(cardRef.current, {
      y: 20,
      opacity: 0,
      duration: 0.8,
      ease: "power3.out",
      clearProps: "all",
    });
    return () => {
      anim.kill();
    };
  }, [isEditMode]);

  const renderCard = (facet, idx) => {
    const ShapeIcon = facet.level === "LVL 1"
      ? Cyan3DSphere
      : facet.level === "LVL 2"
      ? Cyan3DCapsule
      : facet.level === "LVL 3"
      ? Cyan3DHelix
      : Cyan3DTorus;

    return (
      <div
        key={idx}
        className="group/card rounded-2xl p-5 border border-neutral-200/80 dark:border-neutral-800/80 bg-neutral-50/50 dark:bg-neutral-900/30 space-y-4 hover:border-cyan-500/50 dark:hover:border-cyan-500/40 hover:shadow-[0_12px_28px_-8px_rgba(14,165,233,0.18)] transition-all duration-300 h-full flex flex-col justify-between relative overflow-hidden"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ShapeIcon size={36} className="shrink-0 group-hover/card:scale-110 transition-transform duration-300" />
              <span className="font-heading font-bold text-sm uppercase text-neutral-950 dark:text-white tracking-wide">
                {facet.name}
              </span>
            </div>
            <span className="font-sans text-[11px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/10 dark:bg-cyan-400/15 text-cyan-600 dark:text-cyan-300">
              {facet.level}
            </span>
          </div>
          <p className="font-sans text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {facet.desc}
          </p>
        </div>

        {/* 3D Volumetric Cylinder Progress Bar */}
        <Cyan3DCylinderBar
          progress={facet.progress}
          level={facet.level}
          className="pt-2"
        />
      </div>
    );
  };

  return (
    <div
      onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section.id); } : undefined}
      className={`w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex flex-col justify-center py-4 sm:py-10 transition-all ${
        isEditMode && isSelected
          ? "ring-2 ring-neutral-950 dark:ring-white rounded-[2.5rem]"
          : isEditMode
          ? "hover:ring-1 hover:ring-neutral-400/50 cursor-pointer rounded-[2.5rem]"
          : ""
      }`}
    >
      <div
        ref={cardRef}
        className="rounded-[2.5rem] p-2 sm:p-3.5 bg-gradient-to-b from-neutral-200/80 via-neutral-100/50 to-neutral-200/30 dark:from-neutral-800/80 dark:via-neutral-900/50 dark:to-neutral-950/30 border border-neutral-300/50 dark:border-white/10 shadow-[0_24px_50px_-15px_rgba(0,0,0,0.08)] dark:shadow-[0_30px_70px_-15px_rgba(0,0,0,0.7)] backdrop-blur-2xl"
      >
        <div className="rounded-[2rem] p-5 sm:p-10 bg-white/95 dark:bg-neutral-950/90 border border-neutral-200/70 dark:border-white/[0.06] backdrop-blur-xl relative overflow-hidden">
          {/* Cabecera del Tablero de Muestra */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 sm:pb-8 mb-5 sm:mb-8 border-b border-neutral-200/70 dark:border-neutral-800/80 gap-4 sm:gap-6">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <Activity className="w-3 h-3 text-neutral-900 dark:text-white" />
                <span>{badge}</span>
              </div>
              <h2 className="text-xl sm:text-3xl font-heading font-black uppercase text-neutral-950 dark:text-white tracking-tight">
                {title}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 font-sans text-xs font-medium flex items-center gap-2">
                <span className="text-neutral-500">{translate("Compromiso Real")}:</span>
                <span className="font-heading font-black text-sm text-neutral-950 dark:text-white">{commitment}</span>
              </div>
              <Link
                href={`/${locale}/login?redirect=/account`}
                onClick={isEditMode ? (e) => e.preventDefault() : undefined}
                className="px-4 py-2 rounded-xl font-heading font-bold text-xs uppercase bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity"
              >
                {translate("EMPEZAR")}
              </Link>
            </div>
          </div>

          {/* Desktop Bento Grid: 3 columnas */}
          <div className="hidden sm:grid sm:grid-cols-3 gap-5">
            {facets.map((facet, idx) => renderCard(facet, idx))}
          </div>

          {/* Mobile Swipeable Bento Grid: Carrusel horizontal con 120Hz Scroll-Snap y Peek */}
          <div className="sm:hidden -mx-2 px-1">
            <MobileCardCarousel
              itemCount={facets.length}
              showArrows={true}
              showDots={true}
              peek={true}
              className="py-1"
            >
              {facets.map((facet, idx) => renderCard(facet, idx))}
            </MobileCardCarousel>
          </div>

        </div>
      </div>
    </div>
  );
}
