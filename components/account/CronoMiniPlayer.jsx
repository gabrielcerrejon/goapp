"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronUp,
  Flag,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { formatStopwatchParts } from "@/lib/lockin/timers";
import { clampFloatingPosition } from "@/lib/lockin/pip";

/**
 * Native Desktop Document Picture-in-Picture mini-player rendered via React Portal
 * directly into the detached OS-level floating window.
 */
export function CronoDocumentPipView({
  pipWindow,
  pipContainer,
  isRunning,
  elapsedMs,
  parts,
  laps,
  onTogglePlay,
  onLap,
  onReset,
  onReturnToApp,
}) {
  // Keyboard shortcuts directly inside the detached floating window
  useEffect(() => {
    if (!pipWindow) return undefined;
    const onKeyDown = (e) => {
      if (e.key === " ") {
        e.preventDefault();
        onTogglePlay();
      } else if (e.key === "l" || e.key === "L") {
        e.preventDefault();
        onLap();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        onReset();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onReturnToApp();
      }
    };
    pipWindow.addEventListener("keydown", onKeyDown);
    return () => pipWindow.removeEventListener("keydown", onKeyDown);
  }, [pipWindow, onTogglePlay, onLap, onReset, onReturnToApp]);

  if (!pipContainer) return null;

  const latestLap = laps?.[0] || null;
  const latestSplit = latestLap ? formatStopwatchParts(latestLap.splitMs) : null;
  const latestTotal = latestLap ? formatStopwatchParts(latestLap.totalMs) : null;
  const progressRatio = elapsedMs > 0 ? (elapsedMs % 60000) / 60000 : 0;

  return createPortal(
    <div className="pip-card" role="region" aria-label="Reproductor minimizado de Crono">
      <div className="pip-header">
        <div className="pip-status">
          <span className="pip-dot" data-running={isRunning ? "true" : "false"} aria-hidden="true" />
          <span className="pip-label">
            {isRunning ? "Crono" : elapsedMs > 0 ? "En pausa" : "Crono"}
          </span>
          {laps.length > 0 && (
            <span className="pip-lap-badge" aria-label={`${laps.length} vueltas`}>
              V{laps.length}
            </span>
          )}
        </div>

        <button
          type="button"
          className="pip-btn pip-btn-ghost"
          onClick={onReturnToApp}
          title="Volver a Lock in (Esc)"
          aria-label="Volver a Lock in"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 3 21 3 21 9" />
            <polyline points="9 21 3 21 3 15" />
            <line x1="21" y1="3" x2="14" y2="10" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
        </button>
      </div>

      {/* Static tabular ch-anchored stopwatch readout */}
      <div className="pip-timer" data-testid="crono-pip-timer">
        {parts.showHours && (
          <>
            <span className="pip-seg">{parts.hours}</span>
            <span className="pip-sep">:</span>
          </>
        )}
        <span className="pip-seg">{parts.minutes}</span>
        <span className="pip-sep">:</span>
        <span className="pip-seg">{parts.seconds}</span>
        <span className="pip-dot-sep">.</span>
        <span className="pip-ms">{parts.milliseconds}</span>
      </div>

      {latestLap && latestSplit && latestTotal && (
        <div className="pip-last-lap">
          <span>Vuelta {String(latestLap.index).padStart(2, "0")}</span>
          <span>
            +{latestSplit.minutes}:{latestSplit.seconds}.{latestSplit.milliseconds} ·{" "}
            <strong>
              {latestTotal.showHours ? `${latestTotal.hours}:` : ""}
              {latestTotal.minutes}:{latestTotal.seconds}.{latestTotal.milliseconds}
            </strong>
          </span>
        </div>
      )}

      <div className="pip-controls">
        <button
          type="button"
          className="pip-btn pip-btn-primary"
          onClick={onTogglePlay}
          aria-label={isRunning ? "Pausar cronómetro" : "Iniciar cronómetro"}
          title={isRunning ? "Pausar (Espacio)" : "Play (Espacio)"}
        >
          {isRunning ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" rx="1.2" />
              <rect x="14" y="4" width="4" height="16" rx="1.2" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
          )}
          <span className="pip-btn-label">{isRunning ? "Pausar" : "Play"}</span>
        </button>

        <button
          type="button"
          className="pip-btn pip-btn-icon"
          onClick={onLap}
          disabled={elapsedMs <= 0}
          aria-label="Registrar vuelta"
          title="Vuelta (L)"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
            <line x1="4" y1="22" x2="4" y2="15" />
          </svg>
        </button>

        <button
          type="button"
          className="pip-btn pip-btn-icon"
          onClick={onReset}
          disabled={elapsedMs <= 0 && !isRunning}
          aria-label="Reiniciar cronómetro"
          title="Reiniciar (R)"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>

      <div className="pip-progress" aria-hidden="true">
        <div
          className="pip-progress-fill"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>
    </div>,
    pipContainer
  );
}

/**
 * Draggable Liquid Glass In-App Floating Mini-Player.
 * Works across desktop & iPhone/touch devices, persists across /account/* navigation,
 * and serves as an instant zero-friction fallback when OS-level PiP is unavailable.
 */
export function CronoFloatingMiniPlayer({
  isRunning,
  elapsedMs,
  parts,
  laps,
  canUpgradeToNativePip,
  detachNotice,
  onTogglePlay,
  onLap,
  onReset,
  onUpgradeToNativePip,
  onReturnToApp,
  onDismiss,
}) {
  const cardRef = useRef(null);
  const [compact, setCompact] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState(null);

  const dragStateRef = useRef({
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
  });

  const getInitialPosition = useCallback(() => {
    if (typeof window === "undefined") return { x: 16, y: 80 };
    const isMobile = window.innerWidth < 640;
    const estWidth = compact ? 236 : isMobile ? Math.min(316, window.innerWidth - 24) : 324;
    const estHeight = compact ? 64 : 148;
    const margin = isMobile ? 12 : 20;
    const bottomSafe = isMobile ? 24 : 24;
    return clampFloatingPosition({
      x: isMobile ? (window.innerWidth - estWidth) / 2 : window.innerWidth - estWidth - margin,
      y: window.innerHeight - estHeight - bottomSafe,
      width: estWidth,
      height: estHeight,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      margin,
      topSafe: 16,
      bottomSafe,
    });
  }, [compact]);

  useEffect(() => {
    setMounted(true);
    setPosition((prev) => prev || getInitialPosition());
  }, [getInitialPosition]);

  // Keep clamped inside viewport on resize, orientation change, or compact toggle
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const reclamp = () => {
      const rect = cardRef.current?.getBoundingClientRect();
      const width = rect?.width || (compact ? 236 : 316);
      const height = rect?.height || (compact ? 64 : 148);
      setPosition((prev) => {
        const base = prev || getInitialPosition();
        return clampFloatingPosition({
          x: base.x,
          y: base.y,
          width,
          height,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          margin: window.innerWidth < 640 ? 12 : 16,
          topSafe: 12,
          bottomSafe: 16,
        });
      });
    };

    const rafId = window.requestAnimationFrame(reclamp);
    window.addEventListener("resize", reclamp);
    window.addEventListener("orientationchange", reclamp);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", reclamp);
      window.removeEventListener("orientationchange", reclamp);
    };
  }, [compact, getInitialPosition]);

  const handleDragPointerDown = useCallback(
    (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      if (dragStateRef.current.pointerId !== null) return; // Multi-touch guard
      const target = e.target;
      if (target instanceof Element && target.closest("button")) return;

      const currentPos = position || getInitialPosition();
      dragStateRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: currentPos.x,
        originY: currentPos.y,
      };
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Pointer capture optional on synthetic events
      }
    },
    [position, getInitialPosition]
  );

  const handleDragPointerMove = useCallback((e) => {
    const drag = dragStateRef.current;
    if (drag.pointerId !== e.pointerId) return;

    const rect = cardRef.current?.getBoundingClientRect();
    const width = rect?.width || 300;
    const height = rect?.height || 136;

    const next = clampFloatingPosition({
      x: drag.originX + (e.clientX - drag.startClientX),
      y: drag.originY + (e.clientY - drag.startClientY),
      width,
      height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      margin: 10,
      topSafe: 10,
      bottomSafe: 10,
    });
    setPosition(next);
  }, []);

  const handleDragPointerUp = useCallback((e) => {
    const drag = dragStateRef.current;
    if (drag.pointerId !== e.pointerId) return;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  }, []);

  if (!mounted || typeof document === "undefined" || !position) return null;

  const progressRatio = elapsedMs > 0 ? (elapsedMs % 60000) / 60000 : 0;

  return createPortal(
    <div
      ref={cardRef}
      role="region"
      aria-label="Reproductor flotante de Crono"
      data-testid="crono-floating-miniplayer"
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
        transition: isDragging
          ? "none"
          : "transform 280ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms cubic-bezier(0.23, 1, 0.32, 1)",
        willChange: isDragging ? "transform" : "auto",
      }}
      className="fixed top-0 left-0 z-[90] select-none max-w-[calc(100vw-20px)]"
    >
      {/* Double-Bezel architectural outer shell */}
      <div className="p-1 rounded-[1.5rem] bg-neutral-200/70 dark:bg-white/[0.08] ring-1 ring-black/10 dark:ring-white/15 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.22)] dark:shadow-[0_18px_46px_-14px_rgba(0,0,0,0.65)]">
        <div
          className={`relative overflow-hidden rounded-[calc(1.5rem-0.25rem)] bg-white/92 dark:bg-[#0B0D13]/92 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] ${
            compact ? "px-3 py-2" : "w-[308px] sm:w-[324px] px-3.5 pt-2 pb-3"
          }`}
        >
          {compact ? (
            /* ── ULTRA-COMPACT PILL MODE (Dynamic Island style for iPhone & minimal desktop) ── */
            <div
              onPointerDown={handleDragPointerDown}
              onPointerMove={handleDragPointerMove}
              onPointerUp={handleDragPointerUp}
              onPointerCancel={handleDragPointerUp}
              className="flex items-center gap-2.5 touch-none cursor-grab active:cursor-grabbing"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 transition-colors duration-200 ${
                  isRunning
                    ? "bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_0_3px_rgba(34,211,238,0.2)]"
                    : "bg-neutral-300 dark:bg-neutral-600"
                }`}
                aria-hidden="true"
              />

              <div
                data-testid="crono-floating-timer"
                className="flex items-baseline font-heading font-black tabular-nums leading-none text-neutral-950 dark:text-white pr-1"
              >
                {parts.showHours && (
                  <>
                    <span className="inline-block w-[2.05ch] text-center text-base">{parts.hours}</span>
                    <span className="text-neutral-400 dark:text-neutral-500 text-sm">:</span>
                  </>
                )}
                <span className="inline-block w-[2.05ch] text-center text-base">{parts.minutes}</span>
                <span className="text-neutral-400 dark:text-neutral-500 text-sm">:</span>
                <span className="inline-block w-[2.05ch] text-center text-base">{parts.seconds}</span>
                <span className="text-neutral-400 dark:text-neutral-500 text-xs pl-0.5">.</span>
                <span className="inline-block w-[3.1ch] text-left font-rounded font-bold text-xs text-cyan-600 dark:text-cyan-400">
                  {parts.milliseconds}
                </span>
              </div>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isRunning ? "Pausar cronómetro" : "Iniciar cronómetro"}
                className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 inline-flex items-center justify-center cursor-pointer transition-transform duration-150 active:scale-[0.94]"
              >
                {isRunning ? (
                  <Pause className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" strokeWidth={2.2} aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setCompact(false)}
                aria-label="Expandir controles del reproductor"
                title="Expandir reproductor"
                className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] rounded-full bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300 inline-flex items-center justify-center cursor-pointer transition-transform duration-150 active:scale-[0.94]"
              >
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            /* ── FULL MINI-PLAYER MODE ── */
            <div className="space-y-2.5">
              {/* Drag header bar */}
              <div
                onPointerDown={handleDragPointerDown}
                onPointerMove={handleDragPointerMove}
                onPointerUp={handleDragPointerUp}
                onPointerCancel={handleDragPointerUp}
                className="flex items-center justify-between gap-2 touch-none cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 transition-colors duration-200 ${
                      isRunning
                        ? "bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_0_3px_rgba(34,211,238,0.2)]"
                        : "bg-neutral-300 dark:bg-neutral-600"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-rounded font-bold uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400 truncate">
                    {isRunning ? "Crono" : elapsedMs > 0 ? "En pausa" : "Crono"}
                  </span>
                  {laps.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-neutral-100 dark:bg-white/10 text-[10px] font-rounded font-bold text-neutral-700 dark:text-neutral-200 tabular-nums">
                      V{laps.length}
                    </span>
                  )}
                </div>

                {/* Subtle center drag pill cue */}
                <span
                  aria-hidden="true"
                  className="hidden sm:block w-7 h-1 rounded-full bg-neutral-300/80 dark:bg-white/15 shrink-0"
                />

                <div className="flex items-center gap-1">
                  {canUpgradeToNativePip && (
                    <button
                      type="button"
                      onClick={onUpgradeToNativePip}
                      aria-label="Abrir en ventana externa flotante"
                      title="Sacar fuera del navegador (Picture-in-Picture)"
                      className="min-w-[34px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] rounded-full text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition-[transform,background-color,color] duration-150 active:scale-[0.94]"
                    >
                      <PictureInPicture2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setCompact(true)}
                    aria-label="Minimizar a píldora compacta"
                    title="Píldora compacta"
                    className="min-w-[34px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] rounded-full text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition-[transform,background-color,color] duration-150 active:scale-[0.94]"
                  >
                    <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={onReturnToApp}
                    aria-label="Abrir Crono en grande"
                    title="Volver a Lock in"
                    className="min-w-[34px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] rounded-full text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition-[transform,background-color,color] duration-150 active:scale-[0.94]"
                  >
                    <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Cerrar reproductor minimizado"
                    title="Reacoplar"
                    className="min-w-[34px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] rounded-full text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer transition-[transform,background-color,color] duration-150 active:scale-[0.94]"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Static tabular readout */}
              <div
                data-testid="crono-floating-timer"
                className="py-0.5 flex items-baseline justify-center font-heading font-black tabular-nums leading-none text-neutral-950 dark:text-white"
              >
                {parts.showHours && (
                  <>
                    <span className="inline-block w-[2.08ch] text-center text-[1.95rem] tracking-tight">
                      {parts.hours}
                    </span>
                    <span className="px-0.5 text-neutral-300 dark:text-neutral-600 text-[1.65rem]">
                      :
                    </span>
                  </>
                )}
                <span className="inline-block w-[2.08ch] text-center text-[2.2rem] tracking-tight">
                  {parts.minutes}
                </span>
                <span className="px-0.5 text-neutral-300 dark:text-neutral-600 text-[1.85rem]">
                  :
                </span>
                <span className="inline-block w-[2.08ch] text-center text-[2.2rem] tracking-tight">
                  {parts.seconds}
                </span>
                <span className="pl-1 pr-0.5 text-neutral-300 dark:text-neutral-600 text-lg">
                  .
                </span>
                <span className="inline-block w-[3.15ch] text-left font-rounded font-bold text-lg text-cyan-600 dark:text-cyan-400">
                  {parts.milliseconds}
                </span>
              </div>

              {/* Controls — Apple HIG 44x44px touch targets on mobile */}
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isRunning ? "Pausar cronómetro" : "Iniciar cronómetro"}
                  className="min-h-[44px] sm:min-h-[36px] px-5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.95]"
                >
                  {isRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" strokeWidth={2.1} aria-hidden="true" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" strokeWidth={2.1} aria-hidden="true" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onLap}
                  disabled={elapsedMs <= 0}
                  aria-label="Registrar vuelta"
                  title="Vuelta"
                  className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-full bg-neutral-100 dark:bg-white/[0.08] hover:bg-neutral-200/80 dark:hover:bg-white/[0.14] text-neutral-800 dark:text-neutral-200 inline-flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-[0.95] disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Flag className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onReset}
                  disabled={elapsedMs <= 0 && !isRunning}
                  aria-label="Reiniciar cronómetro"
                  title="Reiniciar"
                  className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-full bg-neutral-100 dark:bg-white/[0.08] hover:bg-neutral-200/80 dark:hover:bg-white/[0.14] text-neutral-800 dark:text-neutral-200 inline-flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 active:scale-[0.95] disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                </button>
              </div>

              {detachNotice && (
                <p className="text-[10px] font-rounded text-center text-neutral-500 dark:text-neutral-400 leading-snug px-1">
                  {detachNotice}
                </p>
              )}
            </div>
          )}

          {/* Subtle bottom 60-second GPU hairline */}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-neutral-200/60 dark:bg-white/[0.08] pointer-events-none">
            <div
              className="h-full bg-cyan-500 dark:bg-cyan-400 origin-left"
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
