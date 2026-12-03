"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Flag, Minus, Pause, PictureInPicture2, Play, Plus, RotateCcw, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  FlatStopwatchIcon,
  MinimalHourglassMark,
  FlatTomatoIcon,
  TomatoZeroGlyph,
} from "@/components/account/LockInIcons";
import {
  advancePomodoroPhase,
  computeRemainingMs,
  formatCountdownMMSS,
  formatStopwatchParts,
} from "@/lib/lockin/timers";
import { LockInCronoProvider, useLockInCrono } from "@/contexts/LockInCronoContext";
import { useAuth } from "@/contexts/AuthContext";
import useFacets from "@/hooks/useFacets";
import { saveRecentLockInUsage } from "@/lib/lockin/recent";
import LockInTargetSelector, {
  LockInTargetGateModal,
  resolveLockInTarget,
} from "@/components/account/LockInTargetSelector";
import ProductivityEvalBarModal from "@/components/account/ProductivityEvalBarModal";
import SubfacetLockInTimeSection from "@/components/account/SubfacetLockInTimeSection";

const TEMPO_PRESETS_MIN = [15, 25, 45, 60];
const POMO_CYCLE_CHOICES = [1, 2, 3, 4, 6, 8];
const POMO_TIMING_PRESETS = [
  { id: "classic", label: "25 / 5 min", focus: 25, rest: 5 },
  { id: "sprint", label: "15 / 3 min", focus: 15, rest: 3 },
  { id: "deep", label: "50 / 10 min", focus: 50, rest: 10 },
  { id: "norestore", label: "25 / Sin descanso", focus: 25, rest: 0 },
];

function playSoftTone(kind = "focus_end") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(kind === "break_end" ? 660 : 528, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // Audio playback optional; fail silently on restricted contexts
  }
}

/**
 * Renders MM:SS where every '0' digit is rendered with the flat minimalist tomato-zero glyph.
 */
function PomodoroCounterDisplay({ formattedMMSS, isBreak }) {
  const chars = String(formattedMMSS || "25:00").split("");
  return (
    <div
      className="inline-flex items-baseline justify-center font-heading font-black tracking-tight tabular-nums select-none leading-none"
      style={{ fontSize: "clamp(4.2rem, 19vw, 11.5rem)" }}
      aria-label={`Temporizador ${formattedMMSS}`}
    >
      {chars.map((ch, idx) => {
        if (ch === "0") {
          return <TomatoZeroGlyph key={`tz-${idx}`} isBreak={isBreak} />;
        }
        if (ch === ":") {
          return (
            <span
              key={`sep-${idx}`}
              className={`inline-block px-[0.06em] opacity-75 ${
                isBreak ? "text-[#D9F7E6]" : "text-[#FFF1F2]"
              }`}
              style={{ transform: "translateY(-0.07em)" }}
            >
              :
            </span>
          );
        }
        return (
          <span
            key={`d-${idx}`}
            className={`inline-block w-[0.64em] text-center ${
              isBreak ? "text-[#F0FDF4]" : "text-[#FFF5F5]"
            }`}
          >
            {ch}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Minimalist floating action dock revealed on click/tap inside fullscreen modes.
 */
function MinimalFullscreenControls({
  visible,
  isRunning,
  onTogglePlay,
  onRestart,
  onDetach = null,
  onExit,
}) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`fixed inset-x-0 bottom-10 sm:bottom-14 flex items-center justify-center px-4 pointer-events-none transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.23,1,0.32,1)] ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      }`}
      aria-hidden={!visible}
    >
      <div className="pointer-events-auto inline-flex items-center gap-2 sm:gap-2.5 p-2 rounded-full bg-white/10 backdrop-blur-xl border border-white/15">
        <button
          type="button"
          onClick={onTogglePlay}
          tabIndex={visible ? 0 : -1}
          aria-label={isRunning ? "Pausar" : "Reanudar"}
          className="min-w-[48px] min-h-[48px] px-5 rounded-full bg-white text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.95]"
        >
          {isRunning ? (
            <>
              <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              <span>Play</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onRestart}
          tabIndex={visible ? 0 : -1}
          aria-label="Reiniciar"
          className="min-w-[48px] min-h-[48px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white font-heading font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[transform,background-color] duration-150 active:scale-[0.95]"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
          <span className="hidden sm:inline">Restart</span>
        </button>

        {typeof onDetach === "function" && (
          <button
            type="button"
            onClick={onDetach}
            tabIndex={visible ? 0 : -1}
            data-testid="crono-fullscreen-detach-btn"
            aria-label="Desacoplar en reproductor minimizado"
            title="Desacoplar reproductor minimizado (P)"
            className="min-w-[48px] min-h-[48px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white font-heading font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[transform,background-color] duration-150 active:scale-[0.95]"
          >
            <PictureInPicture2 className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
            <span className="hidden sm:inline">Desacoplar</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExit}
          tabIndex={visible ? 0 : -1}
          aria-label="Salir"
          className="min-w-[48px] min-h-[48px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-white font-heading font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[transform,background-color] duration-150 active:scale-[0.95]"
        >
          <X className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
          <span className="hidden sm:inline">Salir</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Shows a subtle interaction hint for `delayMs` (default 2000ms) and hides it cleanly afterwards.
 */
function useAutoHideHint(delayMs = 2000) {
  const [hintVisible, setHintVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHintVisible(false);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  return hintVisible;
}

/**
 * Fullscreen dark obsidian precision stopwatch ("Crono") with static digits & milliseconds.
 */
function CronoFullscreenOverlay({
  isRunning,
  parts,
  onTogglePlay,
  onRestart,
  onDetach,
  onClose,
}) {
  const [controlsVisible, setControlsVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const hintVisible = useAutoHideHint(2000);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const triggerExit = useCallback(() => {
    setExiting(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        triggerExit();
      } else if (e.key === " ") {
        e.preventDefault();
        onTogglePlay();
      } else if ((e.key === "p" || e.key === "P") && typeof onDetach === "function") {
        e.preventDefault();
        onDetach();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onTogglePlay, onDetach, triggerExit]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Crono en pantalla completa"
      data-exiting={exiting ? "true" : "false"}
      onClick={() => setControlsVisible((v) => !v)}
      className="ygt-lockin-overlay fixed inset-0 z-[95] bg-[#050507] text-[#F5F5F7] flex flex-col items-center justify-center px-6 select-none cursor-pointer"
    >
      <div className="flex flex-col items-center justify-center text-center space-y-5">
        <span className="text-[11px] font-rounded font-semibold uppercase tracking-[0.26em] text-white/40">
          {isRunning ? "Crono" : "En pausa"}
        </span>

        {/* Display Estático (ch-anchored) al milisegundo */}
        <div
          data-testid="crono-fullscreen-timer"
          className="flex items-baseline justify-center font-heading font-black tabular-nums leading-none text-white overflow-hidden"
        >
          {parts.showHours && (
            <>
              <span
                className="inline-block w-[2.1ch] text-center tracking-tight"
                style={{ fontSize: "clamp(3.2rem, 11vw, 7.6rem)" }}
              >
                {parts.hours}
              </span>
              <span
                className="inline-block px-1 text-white/30"
                style={{ fontSize: "clamp(2.8rem, 9.5vw, 6.4rem)" }}
              >
                :
              </span>
            </>
          )}

          <span
            className="inline-block w-[2.1ch] text-center tracking-tight"
            style={{ fontSize: "clamp(3.8rem, 15vw, 9.5rem)" }}
          >
            {parts.minutes}
          </span>
          <span
            className="inline-block px-1 text-white/30"
            style={{ fontSize: "clamp(3.2rem, 12vw, 7.6rem)" }}
          >
            :
          </span>
          <span
            className="inline-block w-[2.1ch] text-center tracking-tight"
            style={{ fontSize: "clamp(3.8rem, 15vw, 9.5rem)" }}
          >
            {parts.seconds}
          </span>
          <span
            className="inline-block pl-2 pr-1 text-white/35"
            style={{ fontSize: "clamp(1.9rem, 6vw, 4.2rem)" }}
          >
            .
          </span>
          <span
            className="inline-block w-[3.2ch] text-left font-rounded font-bold text-cyan-400 tracking-tight"
            style={{ fontSize: "clamp(2rem, 6.5vw, 4.4rem)" }}
          >
            {parts.milliseconds}
          </span>
        </div>

        <p
          data-testid="lockin-fullscreen-hint"
          className={`text-xs font-rounded text-white/30 transition-opacity duration-300 pointer-events-none ${
            hintVisible && !controlsVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          Haz clic en la pantalla para ver los controles
        </p>
      </div>

      <MinimalFullscreenControls
        visible={controlsVisible}
        isRunning={isRunning}
        onTogglePlay={onTogglePlay}
        onRestart={onRestart}
        onDetach={onDetach}
        onExit={triggerExit}
      />
    </div>,
    document.body
  );
}

/**
 * Fullscreen dark obsidian countdown ("Tempo").
 */
function TempoFullscreenOverlay({ durationMinutes, onClose }) {
  const durationMs = Math.max(1, durationMinutes) * 60 * 1000;
  const [isRunning, setIsRunning] = useState(true);
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const hintVisible = useAutoHideHint(2000);

  const endAtRef = useRef(Date.now() + durationMs);
  const pausedRemainingRef = useRef(durationMs);
  const priorElapsedMsRef = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const getElapsedMs = useCallback(() => {
    const currentLeft = isRunning
      ? Math.max(0, endAtRef.current - Date.now())
      : pausedRemainingRef.current;
    const currentElapsed = Math.max(0, durationMs - currentLeft);
    return Math.max(0, priorElapsedMsRef.current + currentElapsed);
  }, [durationMs, isRunning]);

  const triggerExit = useCallback(() => {
    setExiting(false);
    onClose(getElapsedMs());
  }, [onClose, getElapsedMs]);

  const handleTogglePlay = useCallback(() => {
    if (remainingMs <= 0) {
      priorElapsedMsRef.current += durationMs;
      endAtRef.current = Date.now() + durationMs;
      pausedRemainingRef.current = durationMs;
      finishedRef.current = false;
      setRemainingMs(durationMs);
      setIsRunning(true);
      return;
    }

    setIsRunning((prev) => {
      if (prev) {
        const left = Math.max(0, endAtRef.current - Date.now());
        pausedRemainingRef.current = left;
        setRemainingMs(left);
        return false;
      }
      endAtRef.current = Date.now() + pausedRemainingRef.current;
      return true;
    });
  }, [durationMs, remainingMs]);

  const handleRestart = useCallback(() => {
    const left = isRunning
      ? Math.max(0, endAtRef.current - Date.now())
      : pausedRemainingRef.current;
    priorElapsedMsRef.current += Math.max(0, durationMs - left);
    endAtRef.current = Date.now() + durationMs;
    pausedRemainingRef.current = durationMs;
    finishedRef.current = false;
    setRemainingMs(durationMs);
    setIsRunning(true);
  }, [durationMs, isRunning]);

  useEffect(() => {
    if (!isRunning) return undefined;
    let rafId = 0;

    const tick = () => {
      const left = computeRemainingMs({
        durationMs,
        endTimestampMs: endAtRef.current,
        nowMs: Date.now(),
        pausedRemainingMs: pausedRemainingRef.current,
        isRunning: true,
      });
      setRemainingMs(left);

      if (left <= 0) {
        setIsRunning(false);
        pausedRemainingRef.current = 0;
        if (!finishedRef.current) {
          finishedRef.current = true;
          setControlsVisible(true);
          playSoftTone("focus_end");
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isRunning, durationMs]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        triggerExit();
      } else if (e.key === " ") {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerExit, handleTogglePlay]);

  const progressRatio = durationMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / durationMs)) : 0;
  const formatted = formatCountdownMMSS(remainingMs);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Tempo en pantalla completa"
      data-exiting={exiting ? "true" : "false"}
      onClick={() => setControlsVisible((v) => !v)}
      className="ygt-lockin-overlay fixed inset-0 z-[95] bg-[#050507] text-[#F5F5F7] flex flex-col items-center justify-center px-6 select-none cursor-pointer"
    >
      <div className="flex flex-col items-center justify-center text-center space-y-4">
        <span className="text-[11px] font-rounded font-semibold uppercase tracking-[0.26em] text-white/40">
          {remainingMs <= 0 ? "Tempo completado" : isRunning ? "Tempo" : "En pausa"}
        </span>

        <div
          data-testid="tempo-fullscreen-timer"
          className="font-heading font-black tracking-tight tabular-nums leading-none text-white"
          style={{ fontSize: "clamp(4.4rem, 20vw, 12rem)" }}
        >
          {formatted}
        </div>

        <p
          data-testid="lockin-fullscreen-hint"
          className={`text-xs font-rounded text-white/30 transition-opacity duration-300 pointer-events-none ${
            hintVisible && !controlsVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          Haz clic en la pantalla para ver los controles
        </p>
      </div>

      {/* Bottom ultra-thin GPU progress hairline */}
      <div className="fixed inset-x-0 bottom-0 h-[3px] bg-white/10 pointer-events-none">
        <div
          className="h-full bg-white/75 origin-left transition-transform duration-150 ease-linear"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      <MinimalFullscreenControls
        visible={controlsVisible}
        isRunning={isRunning}
        onTogglePlay={handleTogglePlay}
        onRestart={handleRestart}
        onExit={triggerExit}
      />
    </div>,
    document.body
  );
}

/**
 * Fullscreen Maroon ("Granate") -> Greenish ("Verdoso") Pomodoro overlay
 * using tomato-shaped "0" glyphs in the countdown display.
 */
function PomoFullscreenOverlay({
  totalCycles,
  focusMinutes,
  restMinutes,
  onClose,
}) {
  const initialFocusMs = Math.max(1, focusMinutes) * 60 * 1000;

  const [phase, setPhase] = useState("focus"); // 'focus' | 'break' | 'completed'
  const [currentCycle, setCurrentCycle] = useState(1);
  const [phaseDurationMs, setPhaseDurationMs] = useState(initialFocusMs);
  const [remainingMs, setRemainingMs] = useState(initialFocusMs);
  const [isRunning, setIsRunning] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const hintVisible = useAutoHideHint(2000);

  const endAtRef = useRef(Date.now() + initialFocusMs);
  const pausedRemainingRef = useRef(initialFocusMs);
  const focusAccumulatedMsRef = useRef(0);
  const focusSegmentStartedAtRef = useRef(Date.now());

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const flushFocusSegment = useCallback(() => {
    if (focusSegmentStartedAtRef.current != null) {
      focusAccumulatedMsRef.current += Math.max(
        0,
        Date.now() - focusSegmentStartedAtRef.current
      );
      focusSegmentStartedAtRef.current = null;
    }
  }, []);

  const getTotalFocusElapsedMs = useCallback(() => {
    const live =
      focusSegmentStartedAtRef.current != null
        ? Math.max(0, Date.now() - focusSegmentStartedAtRef.current)
        : 0;
    return Math.max(0, focusAccumulatedMsRef.current + live);
  }, []);

  const triggerExit = useCallback(() => {
    const totalFocusMs = getTotalFocusElapsedMs();
    flushFocusSegment();
    setExiting(false);
    onClose(totalFocusMs);
  }, [onClose, getTotalFocusElapsedMs, flushFocusSegment]);

  const handleRestart = useCallback(() => {
    flushFocusSegment();
    focusSegmentStartedAtRef.current = Date.now();
    setPhase("focus");
    setCurrentCycle(1);
    setPhaseDurationMs(initialFocusMs);
    endAtRef.current = Date.now() + initialFocusMs;
    pausedRemainingRef.current = initialFocusMs;
    setRemainingMs(initialFocusMs);
    setIsRunning(true);
  }, [initialFocusMs, flushFocusSegment]);

  const handleTogglePlay = useCallback(() => {
    if (phase === "completed") {
      handleRestart();
      return;
    }

    setIsRunning((prev) => {
      if (prev) {
        flushFocusSegment();
        const left = Math.max(0, endAtRef.current - Date.now());
        pausedRemainingRef.current = left;
        setRemainingMs(left);
        return false;
      }
      if (phase === "focus") {
        focusSegmentStartedAtRef.current = Date.now();
      }
      endAtRef.current = Date.now() + pausedRemainingRef.current;
      return true;
    });
  }, [phase, handleRestart, flushFocusSegment]);

  useEffect(() => {
    if (!isRunning || phase === "completed") return undefined;
    let rafId = 0;

    const tick = () => {
      const left = computeRemainingMs({
        durationMs: phaseDurationMs,
        endTimestampMs: endAtRef.current,
        nowMs: Date.now(),
        pausedRemainingMs: pausedRemainingRef.current,
        isRunning: true,
      });
      setRemainingMs(left);

      if (left <= 0) {
        if (phase === "focus") {
          flushFocusSegment();
        }
        const next = advancePomodoroPhase({
          phase,
          currentCycle,
          totalCycles,
          focusMinutes,
          restMinutes,
          breakAfterFinalCycle: restMinutes > 0 && totalCycles === 1,
        });

        playSoftTone(phase === "focus" ? "focus_end" : "break_end");

        if (next.completed) {
          flushFocusSegment();
          setPhase("completed");
          setCurrentCycle(next.currentCycle);
          setPhaseDurationMs(0);
          setRemainingMs(0);
          pausedRemainingRef.current = 0;
          setIsRunning(false);
          setControlsVisible(true);
          return;
        }

        if (next.phase === "focus") {
          focusSegmentStartedAtRef.current = Date.now();
        } else {
          flushFocusSegment();
        }

        setPhase(next.phase);
        setCurrentCycle(next.currentCycle);
        setPhaseDurationMs(next.durationMs);
        endAtRef.current = Date.now() + next.durationMs;
        pausedRemainingRef.current = next.durationMs;
        setRemainingMs(next.durationMs);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isRunning, phase, currentCycle, totalCycles, focusMinutes, restMinutes, phaseDurationMs, flushFocusSegment]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        triggerExit();
      } else if (e.key === " ") {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerExit, handleTogglePlay]);

  const isBreak = phase === "break";
  const bgStyle =
    phase === "break"
      ? { backgroundColor: "#143D2D" } // Verdoso descanso
      : phase === "completed"
      ? { backgroundColor: "#17362A" } // Verdoso finalización
      : { backgroundColor: "#4E0F1D" }; // Granate foco

  const formattedMMSS = formatCountdownMMSS(remainingMs);
  const progressRatio =
    phaseDurationMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / phaseDurationMs)) : 1;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Pomodoro en pantalla completa"
      data-exiting={exiting ? "true" : "false"}
      data-pomo-phase={phase}
      onClick={() => setControlsVisible((v) => !v)}
      style={bgStyle}
      className="ygt-lockin-overlay fixed inset-0 z-[95] text-white flex flex-col items-center justify-center px-6 select-none cursor-pointer"
    >
      <div className="flex flex-col items-center justify-center text-center space-y-5">
        {/* Cycle & Phase pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-rounded font-bold uppercase tracking-[0.2em] text-white/85">
          <span>
            Ciclo {currentCycle} de {totalCycles}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {phase === "completed"
              ? "Sesión completada"
              : isBreak
              ? "Descanso"
              : isRunning
              ? "Enfoque"
              : "En pausa"}
          </span>
        </div>

        {/* Counter with flat tomato glyphs as "0" */}
        <div data-testid="pomo-fullscreen-timer">
          <PomodoroCounterDisplay formattedMMSS={formattedMMSS} isBreak={isBreak || phase === "completed"} />
        </div>

        <p
          data-testid="lockin-fullscreen-hint"
          className={`text-xs font-rounded text-white/45 transition-opacity duration-300 pointer-events-none ${
            hintVisible && !controlsVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          Haz clic en la pantalla para pausar, reiniciar o salir
        </p>
      </div>

      {/* Subtle cycle dots */}
      <div className="fixed top-7 inset-x-0 flex items-center justify-center gap-2 pointer-events-none">
        {Array.from({ length: totalCycles }, (_, i) => {
          const cycleNum = i + 1;
          const isCurrent = cycleNum === currentCycle && phase !== "completed";
          const isDone = cycleNum < currentCycle || phase === "completed";
          return (
            <span
              key={`cycle-dot-${cycleNum}`}
              className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                isCurrent
                  ? "w-7 bg-white"
                  : isDone
                  ? "w-2.5 bg-white/75"
                  : "w-2.5 bg-white/25"
              }`}
            />
          );
        })}
      </div>

      {/* Bottom ultra-thin GPU progress hairline */}
      <div className="fixed inset-x-0 bottom-0 h-[3px] bg-white/12 pointer-events-none">
        <div
          className="h-full bg-white/80 origin-left transition-transform duration-150 ease-linear"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      <MinimalFullscreenControls
        visible={controlsVisible}
        isRunning={isRunning}
        onTogglePlay={handleTogglePlay}
        onRestart={handleRestart}
        onExit={triggerExit}
      />
    </div>,
    document.body
  );
}

/**
 * Main Lock in workspace combining Stopwatch, Tempo (dark fullscreen), and Pomo (maroon/green tomato zero).
 */
function LockInWorkspaceContent() {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const [selectedSection, setSelectedSection] = useState("stopwatch");

  // ── 0. Facet > Subfacet Target & Evaluation State ──
  const {
    facets,
    isLoading: isLoadingFacets,
    createFacet,
    addElement,
    recordLockInSession,
    tareLockInTime,
    updateLockInGoal,
  } = useFacets();

  // ── 1. Precision Crono state (shared via LockInCronoContext for PiP & cross-route persistence) ──
  const {
    swRunning,
    swElapsedMs,
    swParts,
    laps,
    cronoFullscreenOpen,
    setCronoFullscreenOpen,
    sessionTarget,
    setSessionTarget,
    startStopwatch,
    pauseStopwatch,
    togglePlayPause: handleStopwatchPlayPause,
    resetStopwatch: handleStopwatchReset,
    recordLap: handleStopwatchLap,
    detachedMode,
    isDetached,
    detachStopwatch,
    dockStopwatch,
  } = useLockInCrono();

  // ── 2. Tempo overlay state ──
  const [tempoMinutes, setTempoMinutes] = useState(25);
  const [tempoFullscreenOpen, setTempoFullscreenOpen] = useState(false);

  // ── 3. Pomo modal & overlay state ──
  const [pomoPickerOpen, setPomoPickerOpen] = useState(false);
  const [pomoCycles, setPomoCycles] = useState(4);
  const [pomoFocusMin, setPomoFocusMin] = useState(25);
  const [pomoRestMin, setPomoRestMin] = useState(5);
  const [pomoFullscreenOpen, setPomoFullscreenOpen] = useState(false);

  // ── 4. Mandatory Subfacet Gate & Productivity Self-Evaluation State ──
  const [targetGateOpen, setTargetGateOpen] = useState(false);
  const pendingLaunchRef = useRef(null);
  const didAutostartRef = useRef(false);
  const [pendingEval, setPendingEval] = useState(null);
  const [isSavingEval, setIsSavingEval] = useState(false);

  const activeTarget = useMemo(
    () => resolveLockInTarget(sessionTarget, facets),
    [sessionTarget, facets]
  );

  // Sync resolved facet/element names if user renamed them in FacetsWorkspace
  useEffect(() => {
    if (
      activeTarget &&
      (activeTarget.facetName !== sessionTarget?.facetName ||
        activeTarget.elementName !== sessionTarget?.elementName)
    ) {
      setSessionTarget(activeTarget);
    }
  }, [activeTarget, sessionTarget?.facetName, sessionTarget?.elementName, setSessionTarget]);

  const requireTargetThen = useCallback(
    (actionFn) => {
      const resolved = resolveLockInTarget(sessionTarget, facets);
      if (resolved) {
        actionFn(resolved);
        return;
      }
      pendingLaunchRef.current = actionFn;
      setTargetGateOpen(true);
    },
    [sessionTarget, facets]
  );

  const handleConfirmTargetGate = useCallback(
    (resolvedTarget) => {
      if (!resolvedTarget?.facetId || !resolvedTarget?.elementId) return;
      setSessionTarget(resolvedTarget);
      setTargetGateOpen(false);
      const pending = pendingLaunchRef.current;
      pendingLaunchRef.current = null;
      if (typeof pending === "function") {
        pending(resolvedTarget);
      }
    },
    [setSessionTarget]
  );

  const launchCronoDirect = useCallback(
    (forceStart = false, resolvedTarget = null) => {
      setSelectedSection("stopwatch");
      saveRecentLockInUsage(uid, {
        mode: "crono",
        tempoMinutes,
        pomoCycles,
        pomoFocusMin,
        pomoRestMin,
        target: resolvedTarget || activeTarget || sessionTarget,
      });
      if (!swRunning && (forceStart || swElapsedMs === 0)) {
        startStopwatch();
      }
      setCronoFullscreenOpen(true);
    },
    [
      uid,
      tempoMinutes,
      pomoCycles,
      pomoFocusMin,
      pomoRestMin,
      activeTarget,
      sessionTarget,
      swElapsedMs,
      swRunning,
      startStopwatch,
      setCronoFullscreenOpen,
    ]
  );

  const launchCrono = useCallback(
    (forceStart = false) => {
      requireTargetThen((resolved) => {
        launchCronoDirect(forceStart, resolved);
      });
    },
    [requireTargetThen, launchCronoDirect]
  );

  const launchTempo = useCallback(
    (mins) => {
      requireTargetThen((resolved) => {
        const nextMinutes = typeof mins === "number" ? mins : tempoMinutes;
        if (typeof mins === "number") setTempoMinutes(mins);
        setSelectedSection("tempo");
        saveRecentLockInUsage(uid, {
          mode: "tempo",
          tempoMinutes: nextMinutes,
          pomoCycles,
          pomoFocusMin,
          pomoRestMin,
          target: resolved,
        });
        setTempoFullscreenOpen(true);
      });
    },
    [requireTargetThen, uid, tempoMinutes, pomoCycles, pomoFocusMin, pomoRestMin]
  );

  const openPomoPicker = useCallback(() => {
    requireTargetThen(() => {
      setSelectedSection("pomo");
      setPomoPickerOpen(true);
    });
  }, [requireTargetThen]);

  const launchPomoFromOk = useCallback(() => {
    requireTargetThen((resolved) => {
      setPomoPickerOpen(false);
      setSelectedSection("pomo");
      saveRecentLockInUsage(uid, {
        mode: "pomo",
        tempoMinutes,
        pomoCycles,
        pomoFocusMin,
        pomoRestMin,
        target: resolved,
      });
      setPomoFullscreenOpen(true);
    });
  }, [requireTargetThen, uid, tempoMinutes, pomoCycles, pomoFocusMin, pomoRestMin]);

  // Direct autostart when launched from the Resumen Lock in shortcut (?autostart=crono|tempo|pomo)
  useEffect(() => {
    if (didAutostartRef.current || typeof window === "undefined" || isLoadingFacets) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get("autostart");
    if (!autostart) {
      didAutostartRef.current = true;
      return;
    }
    didAutostartRef.current = true;

    const paramFacetId = params.get("facetId");
    const paramElementId = params.get("elementId");
    const explicitTarget =
      paramFacetId && paramElementId
        ? resolveLockInTarget({ facetId: paramFacetId, elementId: paramElementId }, facets)
        : null;
    const targetToUse = explicitTarget || resolveLockInTarget(sessionTarget, facets);
    if (explicitTarget) {
      setSessionTarget(explicitTarget);
    }

    const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
    window.history.replaceState(null, "", cleanUrl);

    const runWithTarget = (resolved) => {
      if (autostart === "tempo") {
        const minsRaw = Number(params.get("minutes"));
        const safeMins = Number.isFinite(minsRaw) && minsRaw >= 1 && minsRaw <= 180 ? Math.round(minsRaw) : tempoMinutes;
        setTempoMinutes(safeMins);
        setSelectedSection("tempo");
        saveRecentLockInUsage(uid, {
          mode: "tempo",
          tempoMinutes: safeMins,
          pomoCycles,
          pomoFocusMin,
          pomoRestMin,
          target: resolved,
        });
        setTempoFullscreenOpen(true);
      } else if (autostart === "pomo") {
        const cRaw = Number(params.get("cycles"));
        const fRaw = Number(params.get("focus"));
        const rRaw = Number(params.get("rest"));
        const safeCycles = Number.isFinite(cRaw) && cRaw >= 1 && cRaw <= 12 ? Math.round(cRaw) : pomoCycles;
        const safeFocus = Number.isFinite(fRaw) && fRaw >= 5 && fRaw <= 90 ? Math.round(fRaw) : pomoFocusMin;
        const safeRest = Number.isFinite(rRaw) && rRaw >= 0 && rRaw <= 30 ? Math.round(rRaw) : pomoRestMin;
        setPomoCycles(safeCycles);
        setPomoFocusMin(safeFocus);
        setPomoRestMin(safeRest);
        setSelectedSection("pomo");
        saveRecentLockInUsage(uid, {
          mode: "pomo",
          tempoMinutes,
          pomoCycles: safeCycles,
          pomoFocusMin: safeFocus,
          pomoRestMin: safeRest,
          target: resolved,
        });
        setPomoFullscreenOpen(true);
      } else {
        launchCronoDirect(true, resolved);
      }
    };

    if (targetToUse) {
      runWithTarget(targetToUse);
    } else {
      pendingLaunchRef.current = runWithTarget;
      setTargetGateOpen(true);
    }
  }, [
    isLoadingFacets,
    facets,
    sessionTarget,
    setSessionTarget,
    uid,
    tempoMinutes,
    pomoCycles,
    pomoFocusMin,
    pomoRestMin,
    launchCronoDirect,
  ]);

  const handleSaveProductivityEval = useCallback(
    async (productivity) => {
      if (!pendingEval?.target?.facetId || !pendingEval?.target?.elementId) {
        setPendingEval(null);
        return;
      }
      setIsSavingEval(true);
      try {
        const facet = facets.find((f) => f.id === pendingEval.target.facetId);
        const elem = facet?.elements?.find(
          (el) => el.id === pendingEval.target.elementId
        );
        await recordLockInSession({
          facetId: pendingEval.target.facetId,
          elementId: pendingEval.target.elementId,
          mode: pendingEval.mode,
          durationMs: pendingEval.durationMs,
          productivity,
          elementSnapshot: elem || null,
        });
        if (pendingEval.mode === "crono") {
          handleStopwatchReset();
        }
        toast.success(
          `Sesión guardada en "${pendingEval.target.elementName}" (${productivity}% productividad).`
        );
        setPendingEval(null);
      } catch (err) {
        toast.error(err?.message || "No se pudo guardar la sesión de Lock in.");
      } finally {
        setIsSavingEval(false);
      }
    },
    [pendingEval, facets, recordLockInSession, handleStopwatchReset]
  );

  const handleDiscardProductivityEval = useCallback(() => {
    setPendingEval(null);
  }, []);

  const handleFinishCronoForEval = useCallback(() => {
    if (swElapsedMs < 1000) return;
    if (swRunning) {
      pauseStopwatch();
    }
    requireTargetThen((resolved) => {
      setPendingEval({
        mode: "crono",
        durationMs: swElapsedMs,
        target: resolved,
      });
    });
  }, [swElapsedMs, swRunning, pauseStopwatch, requireTargetThen]);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* ─── CABECERA DE SECCIÓN ─── */}
      <header className="ygt-enter flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-rounded font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
            <span>Modo Concentración</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
            Lock in
          </h1>
          <p className="text-xs sm:text-sm font-rounded text-neutral-600 dark:text-neutral-300 max-w-xl">
            Tres instrumentos de foco profundo: crono al milisegundo, inmersión oscura y ciclos Pomodoro.
          </p>
        </div>
      </header>

      {/* ─── SELECTOR OBLIGATORIO DE FACETA (CARPETA) Y SUBFACETA ─── */}
      <LockInTargetSelector
        facets={facets}
        target={activeTarget || sessionTarget}
        isLoadingFacets={isLoadingFacets}
        onSelectTarget={setSessionTarget}
        onCreateFacet={createFacet}
        onAddElement={addElement}
      />

      {/* ─── 3 SELECTORES DE MODO (CRONO · TEMPO · POMO) ─── */}
      <section
        aria-label="Modos de concentración Lock in"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* CARD 1: CRONO */}
        <button
          type="button"
          onClick={() => launchCrono()}
          className={`ygt-enter ygt-card-3d ygt-bezel-shell text-left w-full cursor-pointer transition-colors duration-200 ${
            selectedSection === "stopwatch"
              ? "bg-neutral-950/5 dark:bg-white/10 border border-neutral-950/35 dark:border-white/35"
              : "bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-neutral-400 dark:hover:border-white/25"
          }`}
        >
          <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 h-full flex flex-col justify-between space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200/80 dark:border-white/10 flex items-center justify-center text-neutral-950 dark:text-white shrink-0">
                <FlatStopwatchIcon className="w-7 h-7" />
              </div>
              <span
                className={`text-[11px] font-rounded font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                  swRunning
                    ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                    : "bg-neutral-100 dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300"
                }`}
              >
                {swRunning ? "En curso" : "Milisegundos"}
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Crono
              </h2>
              <p className="text-xs font-rounded text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Lectura estática al milisegundo en pantalla completa, sin desplazamiento lateral.
              </p>
            </div>
          </div>
        </button>

        {/* CARD 2: TEMPO (RELOJ DE ARENA MINIMALISTA + EXPANSIÓN NEGRA FULLSCREEN) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => launchTempo()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              launchTempo();
            }
          }}
          className={`ygt-enter ygt-stagger-1 ygt-card-3d ygt-bezel-shell text-left w-full cursor-pointer transition-colors duration-200 ${
            selectedSection === "tempo"
              ? "bg-neutral-950/10 dark:bg-white/10 border border-neutral-950/35 dark:border-white/35"
              : "bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-neutral-400 dark:hover:border-white/25"
          }`}
        >
          <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 h-full flex flex-col justify-between space-y-5">
            <div className="flex items-start justify-between gap-3">
              <MinimalHourglassMark className="w-12 h-12 shrink-0" />
              <span className="text-[11px] font-rounded font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-neutral-950 text-white dark:bg-white/[0.12] dark:text-white tabular-nums">
                {tempoMinutes} min
              </span>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-base font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                  Tempo
                </h2>
                <p className="text-xs font-rounded text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Oscuridad total desde el centro de la pantalla con temporizador minimalista.
                </p>
              </div>

              <div
                className="flex flex-wrap gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                {TEMPO_PRESETS_MIN.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setTempoMinutes(mins)}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-full text-[11px] font-rounded font-bold tabular-nums cursor-pointer transition-colors duration-150 ${
                      tempoMinutes === mins
                        ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                        : "bg-neutral-100 dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/15"
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* CARD 3: POMO (TOMATE PLANO + CICLOS + INTERFAZ GRANATE/VERDOSA) */}
        <button
          type="button"
          onClick={openPomoPicker}
          className={`ygt-enter ygt-stagger-2 ygt-card-3d ygt-bezel-shell text-left w-full cursor-pointer transition-colors duration-200 ${
            selectedSection === "pomo"
              ? "bg-[#9E1B32]/10 dark:bg-[#9E1B32]/20 border border-[#9E1B32]/40"
              : "bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 hover:border-[#9E1B32]/40"
          }`}
        >
          <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 h-full flex flex-col justify-between space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#9E1B32]/10 dark:bg-[#9E1B32]/20 border border-[#9E1B32]/20 flex items-center justify-center shrink-0">
                <FlatTomatoIcon className="w-8 h-8" />
              </div>
              <span className="text-[11px] font-rounded font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#9E1B32]/12 text-[#881327] dark:bg-[#9E1B32]/30 dark:text-rose-200 tabular-nums">
                {pomoCycles} {pomoCycles === 1 ? "ciclo" : "ciclos"}
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Pomo
              </h2>
              <p className="text-xs font-rounded text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Elige tus ciclos y sumérgete en foco granate con pausas verdosas.
              </p>
            </div>
          </div>
        </button>
      </section>

      {/* ─── WORKSPACE ACTIVO DE CRONO RIGUROSO Y VERTIGINOSO ─── */}
      <section
        aria-label="Panel de Crono"
        className="ygt-enter ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.06)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.5)]"
      >
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-6 sm:p-10 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5">
              <FlatStopwatchIcon className="w-5 h-5 text-neutral-950 dark:text-white" />
              <span className="text-xs font-rounded font-bold uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
                Crono de Precisión · 1/1000 s
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              {isDetached && (
                <span
                  data-testid="stopwatch-detached-badge"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 dark:bg-cyan-400/15 border border-cyan-500/25 dark:border-cyan-400/25 text-[10px] font-rounded font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400" aria-hidden="true" />
                  <span>
                    {detachedMode === "document-pip"
                      ? "Ventana flotante"
                      : detachedMode === "video-pip"
                      ? "Picture-in-Picture"
                      : "Mini reproductor"}
                  </span>
                </span>
              )}
              <span className="text-[11px] font-rounded font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 tabular-nums">
                {swRunning ? "Capturando en tiempo real" : swElapsedMs > 0 ? "En pausa" : "En reposo"}
              </span>
            </div>
          </div>

          {/* Display Estático (ch-anchored) con milisegundos vertiginosos */}
          <div
            data-testid="stopwatch-display"
            className="py-4 sm:py-6 flex items-baseline justify-center font-heading font-black tabular-nums select-none text-neutral-950 dark:text-white overflow-hidden"
          >
            {swParts.showHours && (
              <>
                <span
                  className="inline-block w-[2.15ch] text-center tracking-tight"
                  style={{ fontSize: "clamp(2.6rem, 9vw, 6.2rem)" }}
                >
                  {swParts.hours}
                </span>
                <span
                  className="inline-block px-1 text-neutral-300 dark:text-neutral-600"
                  style={{ fontSize: "clamp(2.4rem, 8vw, 5.4rem)" }}
                >
                  :
                </span>
              </>
            )}

            <span
              className="inline-block w-[2.15ch] text-center tracking-tight"
              style={{ fontSize: "clamp(3rem, 11vw, 7rem)" }}
            >
              {swParts.minutes}
            </span>
            <span
              className="inline-block px-1 text-neutral-300 dark:text-neutral-600"
              style={{ fontSize: "clamp(2.6rem, 9vw, 5.8rem)" }}
            >
              :
            </span>
            <span
              className="inline-block w-[2.15ch] text-center tracking-tight"
              style={{ fontSize: "clamp(3rem, 11vw, 7rem)" }}
            >
              {swParts.seconds}
            </span>
            <span
              className="inline-block pl-1.5 pr-0.5 text-neutral-300 dark:text-neutral-600"
              style={{ fontSize: "clamp(1.6rem, 5vw, 3.2rem)" }}
            >
              .
            </span>
            <span
              className="inline-block w-[3.2ch] text-left font-rounded font-bold text-cyan-600 dark:text-cyan-400 tracking-tight"
              style={{ fontSize: "clamp(1.6rem, 5vw, 3.4rem)" }}
            >
              {swParts.milliseconds}
            </span>
          </div>

          {/* Controles del Crono */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (swRunning) {
                  handleStopwatchPlayPause();
                  return;
                }
                requireTargetThen(() => {
                  if (isDetached) {
                    handleStopwatchPlayPause();
                  } else {
                    launchCronoDirect(true);
                  }
                });
              }}
              data-testid="stopwatch-play-btn"
              className="ygt-btn-bounce min-h-[46px] px-7 py-2.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2.5 cursor-pointer"
            >
              {swRunning ? (
                <>
                  <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  <span>{swElapsedMs > 0 ? "Reanudar" : "Play"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleStopwatchLap}
              disabled={swElapsedMs <= 0}
              className="ygt-glass-btn min-h-[46px] px-5 py-2.5 text-xs font-heading font-bold uppercase tracking-wider gap-2 disabled:opacity-40"
            >
              <Flag className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
              <span>Vuelta</span>
            </button>

            <button
              type="button"
              onClick={handleStopwatchReset}
              disabled={swElapsedMs <= 0 && !swRunning}
              className="ygt-glass-btn min-h-[46px] px-5 py-2.5 text-xs font-heading font-bold uppercase tracking-wider gap-2 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
              <span>Reiniciar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isDetached) {
                  dockStopwatch();
                } else {
                  requireTargetThen(() => detachStopwatch());
                }
              }}
              data-testid="stopwatch-detach-btn"
              aria-pressed={isDetached}
              title={
                isDetached
                  ? "Reacoplar el reproductor minimizado"
                  : "Desacoplar como reproductor minimizado flotante"
              }
              className="ygt-glass-btn min-h-[46px] px-5 py-2.5 text-xs font-heading font-bold uppercase tracking-wider gap-2"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" strokeWidth={1.85} aria-hidden="true" />
              <span>{isDetached ? "Reacoplar" : "Desacoplar"}</span>
            </button>

            {swElapsedMs >= 1000 && (
              <button
                type="button"
                onClick={handleFinishCronoForEval}
                data-testid="stopwatch-finish-eval-btn"
                className="min-h-[46px] px-5 py-2.5 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-heading font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
                <span>Finalizar y evaluar</span>
              </button>
            )}
          </div>

          {isDetached && (
            <div className="flex flex-wrap items-center justify-center gap-2 text-center text-xs font-rounded text-neutral-500 dark:text-neutral-400">
              <span>
                {detachedMode === "document-pip"
                  ? "Crono desacoplado en ventana independiente sobre otras aplicaciones."
                  : detachedMode === "video-pip"
                  ? "Crono activo en Picture-in-Picture (puedes pausar o reanudar desde el reproductor)."
                  : "Crono activo en reproductor minimizado arrastrable dentro de la app."}
              </span>
            </div>
          )}

          {/* Registro de Vueltas */}
          {laps.length > 0 && (
            <div className="pt-4 border-t border-neutral-200/70 dark:border-white/[0.08] max-h-56 overflow-y-auto space-y-1.5">
              {laps.map((lap) => {
                const totalP = formatStopwatchParts(lap.totalMs);
                const splitP = formatStopwatchParts(lap.splitMs);
                return (
                  <div
                    key={lap.index}
                    className="flex items-center justify-between px-4 py-2 rounded-xl bg-neutral-50/90 dark:bg-white/[0.03] border border-neutral-200/60 dark:border-white/[0.06] text-xs font-rounded tabular-nums"
                  >
                    <span className="font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      Vuelta {String(lap.index).padStart(2, "0")}
                    </span>
                    <div className="flex items-center gap-4">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        +{splitP.minutes}:{splitP.seconds}.{splitP.milliseconds}
                      </span>
                      <span className="font-bold text-neutral-950 dark:text-white">
                        {totalP.showHours ? `${totalP.hours}:` : ""}
                        {totalP.minutes}:{totalP.seconds}.{totalP.milliseconds}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ─── CONTADOR EXCLUSIVO DE TIEMPO LOCK IN POR SUBFACETA + TARADO ─── */}
      <SubfacetLockInTimeSection
        facets={facets}
        target={activeTarget || sessionTarget}
        onSelectTarget={setSessionTarget}
        onTareTime={tareLockInTime}
        onUpdateGoal={updateLockInGoal}
        liveUnsavedMs={swElapsedMs}
        isLoadingFacets={isLoadingFacets}
      />

      {/* ─── SELECTOR DE CICLOS DE POMODORO (OK -> GRANATE FULLSCREEN) ─── */}
      {pomoPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Configurar ciclos de Pomodoro"
          onClick={() => setPomoPickerOpen(false)}
          className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ygt-modal-enter p-1.5 rounded-[1.75rem] bg-neutral-200/75 dark:bg-white/10 ring-1 ring-black/10 dark:ring-white/15 max-w-md w-full shadow-lg"
          >
            <div className="rounded-[calc(1.75rem-0.375rem)] bg-white dark:bg-neutral-950 p-6 sm:p-7 space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#9E1B32]/10 dark:bg-[#9E1B32]/25 flex items-center justify-center">
                    <FlatTomatoIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                      Pomo
                    </h3>
                    <p className="text-xs font-rounded text-neutral-500 dark:text-neutral-400">
                      Elige cuántos ciclos quieres completar
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPomoPickerOpen(false)}
                  aria-label="Cerrar selector"
                  className="ygt-glass-icon-btn w-9 h-9 rounded-full"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cantidad de ciclos */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-rounded font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                    Ciclos
                  </span>
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPomoCycles((c) => Math.max(1, c - 1))}
                      aria-label="Menos ciclos"
                      className="ygt-glass-icon-btn w-8 h-8 rounded-full"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center font-heading font-black text-base tabular-nums text-neutral-950 dark:text-white">
                      {pomoCycles}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPomoCycles((c) => Math.min(12, c + 1))}
                      aria-label="Más ciclos"
                      className="ygt-glass-icon-btn w-8 h-8 rounded-full"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-6 gap-2">
                  {POMO_CYCLE_CHOICES.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPomoCycles(num)}
                      className={`min-h-[38px] rounded-xl font-heading font-bold text-xs tabular-nums cursor-pointer transition-colors duration-150 ${
                        pomoCycles === num
                          ? "bg-[#9E1B32] text-white"
                          : "bg-neutral-100 dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-white/12"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ritmo Foco / Descanso */}
              <div className="space-y-2.5">
                <span className="block text-xs font-rounded font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                  Duración (Foco / Descanso)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {POMO_TIMING_PRESETS.map((preset) => {
                    const active =
                      pomoFocusMin === preset.focus && pomoRestMin === preset.rest;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setPomoFocusMin(preset.focus);
                          setPomoRestMin(preset.rest);
                        }}
                        className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-rounded font-semibold tabular-nums cursor-pointer transition-colors duration-150 ${
                          active
                            ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                            : "bg-neutral-100 dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/12"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={launchPomoFromOk}
                data-testid="pomo-ok-btn"
                className="ygt-btn-bounce w-full min-h-[46px] rounded-full bg-[#9E1B32] hover:bg-[#861529] text-white font-heading font-bold text-xs uppercase tracking-[0.16em] cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── FULLSCREEN OVERLAYS (PORTAL) ─── */}
      {cronoFullscreenOpen && (
        <CronoFullscreenOverlay
          isRunning={swRunning}
          parts={swParts}
          onTogglePlay={handleStopwatchPlayPause}
          onRestart={handleStopwatchReset}
          onDetach={() => detachStopwatch()}
          onClose={() => {
            setCronoFullscreenOpen(false);
            if (swElapsedMs >= 1000) {
              if (swRunning) {
                pauseStopwatch();
              }
              const resolved = resolveLockInTarget(sessionTarget, facets) || sessionTarget;
              if (resolved?.facetId && resolved?.elementId) {
                setPendingEval({
                  mode: "crono",
                  durationMs: swElapsedMs,
                  target: resolved,
                });
              }
            }
          }}
        />
      )}

      {tempoFullscreenOpen && (
        <TempoFullscreenOverlay
          durationMinutes={tempoMinutes}
          onClose={(elapsedMs) => {
            setTempoFullscreenOpen(false);
            if (elapsedMs >= 1000) {
              const resolved = resolveLockInTarget(sessionTarget, facets) || sessionTarget;
              if (resolved?.facetId && resolved?.elementId) {
                setPendingEval({
                  mode: "tempo",
                  durationMs: elapsedMs,
                  target: resolved,
                });
              }
            }
          }}
        />
      )}

      {pomoFullscreenOpen && (
        <PomoFullscreenOverlay
          totalCycles={pomoCycles}
          focusMinutes={pomoFocusMin}
          restMinutes={pomoRestMin}
          onClose={(elapsedFocusMs) => {
            setPomoFullscreenOpen(false);
            if (elapsedFocusMs >= 1000) {
              const resolved = resolveLockInTarget(sessionTarget, facets) || sessionTarget;
              if (resolved?.facetId && resolved?.elementId) {
                setPendingEval({
                  mode: "pomo",
                  durationMs: elapsedFocusMs,
                  target: resolved,
                });
              }
            }
          }}
        />
      )}

      {/* ─── GATE MODAL PARA ELEGIR FACETA / SUBFACETA ANTES DE INICIAR ─── */}
      <LockInTargetGateModal
        open={targetGateOpen}
        facets={facets}
        target={activeTarget || sessionTarget}
        isLoadingFacets={isLoadingFacets}
        onSelectTarget={setSessionTarget}
        onCreateFacet={createFacet}
        onAddElement={addElement}
        onConfirm={handleConfirmTargetGate}
        onClose={() => {
          setTargetGateOpen(false);
          pendingLaunchRef.current = null;
        }}
      />

      {/* ─── BARRA INSTANTÁNEA DE PRODUCTIVIDAD (CERO ANIMACIONES) ─── */}
      <ProductivityEvalBarModal
        open={Boolean(pendingEval)}
        mode={pendingEval?.mode}
        durationMs={pendingEval?.durationMs || 0}
        target={pendingEval?.target || activeTarget}
        isSaving={isSavingEval}
        onSave={handleSaveProductivityEval}
        onDiscard={handleDiscardProductivityEval}
      />
    </div>
  );
}

export default function LockInWorkspace() {
  const existingCtx = useLockInCrono();
  if (existingCtx) {
    return <LockInWorkspaceContent />;
  }
  return (
    <LockInCronoProvider>
      <LockInWorkspaceContent />
    </LockInCronoProvider>
  );
}
