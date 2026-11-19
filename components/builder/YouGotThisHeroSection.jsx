"use client";

import React, { useRef, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "next-intl";
import useI18n from "@/hooks/useI18n";
import { ArrowRight, ShieldCheck, Calendar } from "lucide-react";
import gsap from "gsap";

export default function YouGotThisHeroSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
}) {
  const { user } = useAuth();
  const locale = useLocale() || "es-ES";
  const { translate } = useI18n();
  const sectionRef = useRef(null);
  const isEditMode = mode === "edit";

  const content = section?.content || {};
  const rawTag = content.tag ?? section?.tag ?? "Sistema de Vida · Auditoría de Hábitos";
  const rawTitle = content.title ?? section?.title ?? "El videojuego de tu vida.";
  const rawSubtitle = content.subtitle ?? section?.subtitle ?? "Tú eliges en qué niveles subes. Solo para ti. Sin algoritmos de validación externa, sin métricas vacías ni comparación social.";
  const rawManifesto = content.manifesto ?? section?.manifesto ?? "Tú sabes la verdad, tú ves el progreso.";
  const manifestoBadge = content.manifestoBadge ?? section?.manifestoBadge ?? "YOU GOT THIS";
  const rawCtaPrimaryText = content.ctaPrimaryText ?? section?.ctaPrimaryText ?? "Iniciar Sesión con Google";
  const ctaPrimaryUrl = content.ctaPrimaryUrl ?? section?.ctaPrimaryUrl ?? "/login?redirect=/account";
  const rawCtaSecondaryText = content.ctaSecondaryText ?? section?.ctaSecondaryText ?? "Cómo funciona el sistema";
  const ctaSecondaryUrl = content.ctaSecondaryUrl ?? section?.ctaSecondaryUrl ?? "#como-funciona";
  const rawNote1 = content.note1 ?? section?.note1 ?? "Tus datos pertenecen a tu UID privado de Firebase";
  const rawNote2 = content.note2 ?? section?.note2 ?? "Sincronización instantánea de Google Calendar";

  const tag = translate(rawTag);
  const title = translate(rawTitle);
  const subtitle = translate(rawSubtitle);
  const manifesto = translate(rawManifesto);
  const ctaPrimaryText = translate(rawCtaPrimaryText);
  const ctaSecondaryText = translate(rawCtaSecondaryText);
  const note1 = translate(rawNote1);
  const note2 = translate(rawNote2);

  // GSAP animation in live mode
  useEffect(() => {
    if (isEditMode || typeof window === "undefined" || !sectionRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(".ygt-hero-reveal", {
        y: 35,
        opacity: 0,
        duration: 1.1,
        ease: "power3.out",
        stagger: 0.1,
        clearProps: "all",
      });
    }, sectionRef);
    return () => ctx.revert();
  }, [isEditMode]);

  return (
    <div
      ref={sectionRef}
      id="hero"
      onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section.id); } : undefined}
      className={`relative w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex flex-col justify-center py-8 sm:py-12 transition-all ${
        isEditMode && isSelected
          ? "ring-2 ring-neutral-950 dark:ring-white rounded-3xl"
          : isEditMode
          ? "hover:ring-1 hover:ring-neutral-400/50 cursor-pointer rounded-3xl"
          : ""
      }`}
    >
      {/* ─── 3D ORGANIC CYAN ELEMENT (SUBTLE FLOATING IN PLACE, DESKTOP/TABLET) ─── */}
      <div
        className="hidden md:block absolute -right-24 sm:-right-36 md:-right-48 lg:-right-60 xl:-right-72 top-1/2 -translate-y-1/2 w-[650px] sm:w-[780px] md:w-[900px] lg:w-[1050px] xl:w-[1200px] aspect-square pointer-events-none select-none z-0"
        aria-hidden="true"
      >
        <div className="relative w-full h-full animate-float-3d">
          {/* Ambient cyan / azure radiant aura */}
          <div className="absolute inset-[-10%] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.2)_0%,rgba(14,165,233,0.1)_35%,rgba(6,182,212,0.04)_60%,transparent_75%)] blur-3xl pointer-events-none animate-aura-pulse" />

          {/* Crisp, sharp 3D cyan organic curve */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/3d-cyan-curve.png"
            alt="3D Organic Cyan Shape"
            className="w-full h-full object-contain filter drop-shadow-[0_30px_60px_rgba(0,0,0,0.55)] dark:drop-shadow-[0_30px_70px_rgba(14,165,233,0.28)] transition-transform select-none"
          />
        </div>
      </div>

      {/* ─── FOREGROUND CONTENT COLUMN ─── */}
      <div className="relative z-10 max-w-2xl sm:max-w-3xl lg:max-w-4xl space-y-5 sm:space-y-7">

        {/* Gran Titular Tipográfico */}
        <div className="ygt-hero-reveal space-y-2 sm:space-y-3">
          <p className="font-sans text-xs sm:text-sm font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {tag}
          </p>
          <h1 className="text-4xl sm:text-6xl lg:text-7xl xl:text-8xl font-black font-heading tracking-[-0.04em] uppercase text-neutral-950 dark:text-white leading-[0.94]">
            {title}
          </h1>
        </div>

        {/* Manifiesto y Filosofía Editorial */}
        <div className="ygt-hero-reveal space-y-3 max-w-2xl">
          <p className="text-base sm:text-xl lg:text-2xl font-light text-neutral-600 dark:text-neutral-300 leading-relaxed tracking-tight">
            {subtitle}
          </p>
          <p className="font-heading font-black text-lg sm:text-xl lg:text-2xl uppercase tracking-tight text-neutral-950 dark:text-white flex items-center gap-3">
            <span>{manifesto}</span>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-sans font-bold tracking-wide not-italic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/3d-cyan-sphere.png"
                alt=""
                className="w-3 h-3 object-contain shrink-0"
              />
              <span>{manifestoBadge}</span>
            </span>
          </p>
        </div>

        {/* Botones de Acción Primaria */}
        <div className="ygt-hero-reveal pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          {user ? (
            <Link
              href={`/${locale}/account`}
              onClick={isEditMode ? (e) => e.preventDefault() : undefined}
              className="group relative inline-flex items-center justify-between sm:justify-start gap-5 pl-7 pr-3.5 py-3.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs sm:text-sm tracking-wider uppercase shadow-[0_16px_36px_-10px_rgba(0,0,0,0.35)] dark:shadow-[0_16px_36px_-10px_rgba(255,255,255,0.2)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-300"
            >
              <span>{translate("Entrar a mi Área Personal")}</span>
              <span className="flex items-center justify-center w-9 h-9 rounded-full bg-white/20 dark:bg-neutral-950/10 group-hover:translate-x-1 group-hover:scale-105 transition-all duration-300 shrink-0">
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          ) : (
            <Link
              href={isEditMode ? "#" : `/${locale}${ctaPrimaryUrl}`}
              onClick={isEditMode ? (e) => e.preventDefault() : undefined}
              className="group relative inline-flex items-center justify-between sm:justify-start gap-4 pl-7 pr-3.5 py-3.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs sm:text-sm tracking-wider uppercase shadow-[0_16px_36px_-10px_rgba(0,0,0,0.35)] dark:shadow-[0_16px_36px_-10px_rgba(255,255,255,0.2)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-300"
            >
              <div className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>{ctaPrimaryText}</span>
              </div>
              <span className="flex items-center justify-center w-9 h-9 rounded-full bg-white/20 dark:bg-neutral-950/10 group-hover:translate-x-1 group-hover:scale-105 transition-all duration-300 shrink-0">
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          )}

          <a
            href={ctaSecondaryUrl}
            onClick={isEditMode ? (e) => e.preventDefault() : undefined}
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-neutral-300/80 dark:border-white/15 bg-white/40 dark:bg-white/[0.03] backdrop-blur-md text-xs sm:text-sm font-heading font-semibold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/80 dark:hover:bg-white/[0.08] transition-all duration-200"
          >
            <span>{ctaSecondaryText}</span>
          </a>
        </div>

        {/* Micro-nota de Privacidad y Google Calendar */}
        <div className="ygt-hero-reveal flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-sans font-medium text-neutral-500 pt-2">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
            {note1}
          </span>
          <span className="text-neutral-300 dark:text-neutral-700">•</span>
          <span className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
            {note2}
          </span>
        </div>

      </div>
    </div>
  );
}
