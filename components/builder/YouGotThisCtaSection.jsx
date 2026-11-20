"use client";

import React, { useRef, useEffect } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import useI18n from "@/hooks/useI18n";
import { ArrowRight } from "lucide-react";
import gsap from "gsap";

export default function YouGotThisCtaSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
}) {
  const locale = useLocale() || "es-ES";
  const { translate } = useI18n();
  const bannerRef = useRef(null);
  const isEditMode = mode === "edit";

  const content = section?.content || {};
  const rawEyebrow = content.eyebrow ?? section?.eyebrow ?? "Comienza Hoy Mismo";
  const rawTitle = content.title ?? section?.title ?? "¿Listo para subir de nivel?";
  const rawSubtitle = content.subtitle ?? section?.subtitle ?? "Inicia sesión con tu cuenta de Google. Tu área personal es completamente gratuita, sin suscripciones y privada para ti.";
  const rawButtonText = content.buttonText ?? section?.buttonText ?? "Iniciar Sesión con Google";
  const buttonUrl = content.buttonUrl ?? section?.buttonUrl ?? "/login?redirect=/account";

  const eyebrow = translate(rawEyebrow);
  const title = translate(rawTitle);
  const subtitle = translate(rawSubtitle);
  const buttonText = translate(rawButtonText);

  // GSAP animation in live mode
  useEffect(() => {
    if (isEditMode || typeof window === "undefined" || !bannerRef.current) return;
    const anim = gsap.from(bannerRef.current, {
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

  return (
    <div
      onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section.id); } : undefined}
      className={`w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex flex-col justify-center py-6 sm:py-10 transition-all ${
        isEditMode && isSelected
          ? "ring-2 ring-neutral-950 dark:ring-white rounded-[2.5rem]"
          : isEditMode
          ? "hover:ring-1 hover:ring-neutral-400/50 cursor-pointer rounded-[2.5rem]"
          : ""
      }`}
    >
      <div
        ref={bannerRef}
        className="rounded-[2.5rem] p-2.5 bg-gradient-to-b from-neutral-900 via-neutral-950 to-black border border-neutral-800 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.8)]"
      >
        <div className="ygt-surface-dark rounded-[2rem] p-8 sm:p-12 bg-neutral-950/90 border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-8 relative overflow-hidden">
          {/* Ambient Specular Light */}
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-cyan-500/[0.04] rounded-full blur-3xl pointer-events-none" />

          <div className="space-y-2 max-w-xl">
            <span className="ygt-text-hover-muted font-sans text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              {eyebrow}
            </span>
            <h3 className="ygt-text-hover-heading font-heading font-black text-2xl sm:text-4xl uppercase tracking-tight text-white leading-tight">
              {title}
            </h3>
            <p className="ygt-text-hover-muted font-sans text-sm text-neutral-400 leading-relaxed">
              {subtitle}
            </p>
          </div>

          <Link
            href={isEditMode ? "#" : `/${locale}${buttonUrl}`}
            onClick={isEditMode ? (e) => e.preventDefault() : undefined}
            className="ygt-btn-bounce group relative inline-flex items-center justify-between sm:justify-start gap-4 pl-7 pr-3.5 py-4 rounded-full bg-white text-neutral-950 font-heading font-bold text-xs sm:text-sm tracking-wider uppercase shadow-[0_16px_36px_-10px_rgba(255,255,255,0.2)] shrink-0"
          >
            <span>{buttonText}</span>
            <span className="flex items-center justify-center w-9 h-9 rounded-full bg-neutral-950/10 group-hover:translate-x-1 group-hover:scale-105 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] shrink-0">
              <ArrowRight className="w-4 h-4" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}