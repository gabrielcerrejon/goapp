"use client";

import React, { useEffect, useRef, useState } from "react";

function canFineHover() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Elastic, volume-preserving squash-and-stretch WAAPI interaction for the flat dot mark.
 * Trigger attaches to the nearest link/button ancestor (or the dot itself) with full reduced-motion and touch-hover gating.
 */
function useElasticDotMotion(targetRef, enabled = true) {
  const animRef = useRef(null);
  const isPressedRef = useRef(false);
  const lastBounceAtRef = useRef(0);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const el = targetRef.current;
    if (!el || typeof el.animate !== "function") return;

    const triggerEl = el.closest("a, button") || el;

    const cancelActive = () => {
      if (animRef.current) {
        animRef.current.cancel();
        animRef.current = null;
      }
    };

    const playRebound = () => {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - lastBounceAtRef.current < 80) return;
      lastBounceAtRef.current = now;

      cancelActive();
      if (prefersReducedMotion()) {
        animRef.current = el.animate(
          [
            { opacity: 1, offset: 0 },
            { opacity: 0.72, offset: 0.45 },
            { opacity: 1, offset: 1 },
          ],
          { duration: 180, easing: "ease", fill: "none" }
        );
        return;
      }

      animRef.current = el.animate(
        [
          { transform: "scale(1.18, 0.84)", offset: 0 },
          { transform: "scale(0.84, 1.19)", offset: 0.28 },
          { transform: "scale(1.09, 0.92)", offset: 0.54 },
          { transform: "scale(0.96, 1.04)", offset: 0.76 },
          { transform: "scale(1, 1)", offset: 1 },
        ],
        {
          duration: 360,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
          fill: "none",
        }
      );
    };

    const onPointerDown = () => {
      isPressedRef.current = true;
      if (prefersReducedMotion()) return;
      cancelActive();
      animRef.current = el.animate(
        [
          { transform: "scale(1, 1)" },
          { transform: "scale(1.16, 0.85)" },
        ],
        {
          duration: 95,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
          fill: "forwards",
        }
      );
    };

    const onPointerUp = () => {
      if (!isPressedRef.current) return;
      isPressedRef.current = false;
      playRebound();
    };

    const onPointerLeaveOrCancel = () => {
      if (!isPressedRef.current) return;
      isPressedRef.current = false;
      playRebound();
    };

    const onClick = () => {
      isPressedRef.current = false;
      playRebound();
    };

    const onPointerEnter = (e) => {
      if (prefersReducedMotion()) return;
      if (e.pointerType !== "mouse" || !canFineHover() || isPressedRef.current) return;
      cancelActive();
      animRef.current = el.animate(
        [
          { transform: "scale(1, 1)", offset: 0 },
          { transform: "scale(0.89, 1.12)", offset: 0.3 },
          { transform: "scale(1.06, 0.95)", offset: 0.64 },
          { transform: "scale(1, 1)", offset: 1 },
        ],
        {
          duration: 260,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
          fill: "none",
        }
      );
    };

    triggerEl.addEventListener("pointerdown", onPointerDown);
    triggerEl.addEventListener("pointerup", onPointerUp);
    triggerEl.addEventListener("pointerleave", onPointerLeaveOrCancel);
    triggerEl.addEventListener("pointercancel", onPointerLeaveOrCancel);
    triggerEl.addEventListener("click", onClick);
    triggerEl.addEventListener("pointerenter", onPointerEnter);

    return () => {
      triggerEl.removeEventListener("pointerdown", onPointerDown);
      triggerEl.removeEventListener("pointerup", onPointerUp);
      triggerEl.removeEventListener("pointerleave", onPointerLeaveOrCancel);
      triggerEl.removeEventListener("pointercancel", onPointerLeaveOrCancel);
      triggerEl.removeEventListener("click", onClick);
      triggerEl.removeEventListener("pointerenter", onPointerEnter);
      cancelActive();
    };
  }, [targetRef, enabled]);
}

/**
 * 3D Volumetric Cylinder Progress Bar
 * Sculpted concave recessed channel + plump, borderless convex cyan 3D cylinder rod
 * animated via GPU translate3d without hard borders or outline strokes.
 */
export function Cyan3DCylinderBar({
  progress = 0,
  level = "LVL 1",
  label = "Nivel de Inercia",
  showHeader = true,
  size = "md",
  colorStyle = undefined,
  className = "",
}) {
  const [isHovered, setIsHovered] = useState(false);
  const clampedProgress = Math.min(100, Math.max(0, Number(progress) || 0));
  const hasProgress = clampedProgress > 0;
  const effectiveProgress = clampedProgress;
  const trackHeight = size === "sm" ? "h-4 p-[2px]" : "h-5 sm:h-6 p-[2.5px]";

  return (
    <div
      style={colorStyle}
      onMouseEnter={() => {
        if (canFineHover()) setIsHovered(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative w-full select-none ${className}`}
    >
      {showHeader && (
        <div className="flex items-center justify-between text-[11px] font-sans font-medium text-neutral-400 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{
                backgroundColor: "var(--ygt-cyl-main, rgb(var(--ygt-accent-500, 14 165 233)))",
              }}
            />
            <span className="text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-semibold truncate">
              {label}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-sans tabular-nums text-xs font-bold text-cyan-600 dark:text-cyan-400">
              {clampedProgress}%
            </span>
            {level ? (
              <span className="ygt-glass-pill ygt-glass-pill-accent text-[11px] font-semibold tabular-nums px-2.5 py-0.5">
                {level}
              </span>
            ) : null}
          </div>
        </div>
      )}

      {/* ─── SCULPTED CONCAVE RECESSED CHANNEL ─── */}
      <div
        role="progressbar"
        aria-valuenow={clampedProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className={`ygt-cylinder-track relative w-full ${trackHeight} rounded-full`}
      >
        {/* Cavity Mask */}
        <div className="relative w-full h-full rounded-full overflow-hidden">
          {/* ─── SLIDING CONVEX 3D CYLINDER ROD ─── */}
          <div
            className="ygt-cylinder-rod relative w-full h-full rounded-full overflow-hidden pointer-events-none"
            style={{
              transform: `translate3d(${hasProgress ? effectiveProgress - 100 : -100}%, 0, 0)`,
              opacity: hasProgress ? 1 : 0,
              filter: isHovered
                ? "brightness(1.08) drop-shadow(0 0 10px var(--ygt-cyl-glow, rgba(14,165,233,0.62)))"
                : "drop-shadow(0 0 6px var(--ygt-cyl-glow, rgba(14,165,233,0.42)))",
            }}
          >
            {hasProgress && (
              <>
                <div className="ygt-cylinder-energy-stream" aria-hidden="true" />
                <div className="ygt-cylinder-energy-pulse" aria-hidden="true" />
              </>
            )}
            <div className="ygt-cylinder-specular" />
            <div className="ygt-cylinder-bounce" />
            <div className="ygt-cylinder-tip-cap" />
          </div>

          {hasProgress && <div className="ygt-cylinder-left-cap" />}
        </div>
      </div>
    </div>
  );
}

/**
 * Minimalist Flat Dot Brand Mark (Nivel 1 & Identidad YOU GOT THIS — Foto 1)
 */
export function BrandFlatDot({ size = 18, className = "", interactive = true }) {
  const svgRef = useRef(null);
  useElasticDotMotion(svgRef, interactive);

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 overflow-visible ${className}`}
      style={{ transformOrigin: "center", willChange: "transform" }}
    >
      <circle cx="12" cy="12" r="10" fill="var(--ygt-cyl-main, #0ea5e9)" />
    </svg>
  );
}

/**
 * Minimalist Flat Vector Circle (Nivel 1: El Punto de Partida / Foco — Foto 1)
 */
export function Cyan3DSphere({ size = 44, className = "", interactive = true }) {
  const svgRef = useRef(null);
  useElasticDotMotion(svgRef, interactive);

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
        style={{ transformOrigin: "center", willChange: "transform" }}
      >
        <circle cx="50" cy="50" r="44" fill="var(--ygt-cyl-main, #0ea5e9)" />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Capsule (Nivel 2: La Cápsula / Segmento)
 */
export function Cyan3DCapsule({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <rect
          x="36"
          y="16"
          width="28"
          height="68"
          rx="14"
          transform="rotate(-30 50 50)"
          fill="var(--ygt-cyl-main, #0ea5e9)"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Wave / Helix (Nivel 3: La Hélice / Curva)
 */
export function Cyan3DHelix({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <path
          d="M 22 28 C 35 15, 65 18, 76 34 C 85 48, 68 64, 48 68 C 30 72, 24 85, 42 90 C 58 94, 75 86, 78 78"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="15"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Ring (Nivel 4: El Toro / Bucle Cerrado)
 */
export function Cyan3DTorus({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="34"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="16"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Möbius Loop (Nivel 5: El Nudo de Möbius / Lemniscata)
 */
export function Cyan3DMobius({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <path
          d="M 50 50 C 36 28, 12 28, 12 50 C 12 72, 36 72, 50 50 C 64 28, 88 28, 88 50 C 88 72, 64 72, 50 50 Z"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Trefoil Knot (Nivel 6: El Trébol Topológico)
 */
export function Cyan3DTrefoil({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <path
          d="M 50 14 C 72 14, 72 48, 50 54 C 28 60, 12 80, 30 86 C 48 92, 62 66, 76 78 C 90 90, 74 44, 50 36 C 26 28, 28 14, 50 14 Z"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Double Orbital Gyroscope (Nivel 7: La Órbita / Giroscopio)
 */
export function Cyan3DOrbital({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <ellipse
          cx="50"
          cy="50"
          rx="38"
          ry="17"
          transform="rotate(-32 50 50)"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="11"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="38"
          ry="17"
          transform="rotate(32 50 50)"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="11"
          opacity="0.72"
        />
        <circle cx="50" cy="50" r="8" fill="var(--ygt-cyl-main, #0ea5e9)" />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Nested Hypercube / Tesseract (Nivel 8: El Teseracto 4D)
 */
export function Cyan3DTesseract({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <rect
          x="18"
          y="18"
          width="64"
          height="64"
          rx="14"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="11"
        />
        <rect
          x="35"
          y="35"
          width="30"
          height="30"
          rx="7"
          transform="rotate(45 50 50)"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="9"
          opacity="0.78"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vector Star / Singularity (Nivel 9: La Singularidad / Pulsar)
 */
export function Cyan3DSingularity({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <path
          d="M 50 10 Q 50 50 90 50 Q 50 50 50 90 Q 50 50 10 50 Q 50 50 50 10 Z"
          fill="var(--ygt-cyl-main, #0ea5e9)"
        />
        <circle
          cx="50"
          cy="50"
          r="34"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="7"
          opacity="0.45"
        />
      </svg>
    </div>
  );
}

/**
 * Minimalist Flat Vectorprocedural Infinite Continuum (Nivel 10 -> ∞: El Continuo / Ascensión)
 * Procedurally scales harmonic rings and phase rotation as `level` grows without upper bound.
 */
export function Cyan3DContinuum({ size = 44, level = 10, className = "" }) {
  const safeLvl = Math.max(10, Number(level) || 10);
  const tier = Math.floor((safeLvl - 10) / 5);
  const angle = ((safeLvl * 29) % 360);
  const innerRadius = Math.max(8, 16 - (tier % 5));

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="38"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="9"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="28"
          ry="14"
          transform={`rotate(${angle} 50 50)`}
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="8"
          opacity="0.82"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="28"
          ry="14"
          transform={`rotate(${(angle + 90) % 360} 50 50)`}
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="7"
          opacity="0.52"
        />
        <circle cx="50" cy="50" r={innerRadius} fill="var(--ygt-cyl-main, #0ea5e9)" />
      </svg>
    </div>
  );
}

/**
 * Catálogo completo de evolución geométrica (Nivel 1 -> ∞).
 * Nota: La tira visual de portada (`GEOMETRIC_STAGES`) sigue mostrando únicamente las 4 primeras fases
 * hasta que el usuario decida desbloquear/mostrar visualmente los niveles superiores.
 */
export const LEVEL_EVOLUTION_CATALOG = [
  { stage: 1, minLevel: 1, maxLevel: 1, name: "Punto", shape: "sphere" },
  { stage: 2, minLevel: 2, maxLevel: 2, name: "Cápsula", shape: "capsule" },
  { stage: 3, minLevel: 3, maxLevel: 3, name: "Hélice", shape: "helix" },
  { stage: 4, minLevel: 4, maxLevel: 4, name: "Toro", shape: "torus" },
  { stage: 5, minLevel: 5, maxLevel: 5, name: "Möbius", shape: "mobius" },
  { stage: 6, minLevel: 6, maxLevel: 6, name: "Trébol", shape: "trefoil" },
  { stage: 7, minLevel: 7, maxLevel: 7, name: "Órbita", shape: "orbital" },
  { stage: 8, minLevel: 8, maxLevel: 8, name: "Teseracto", shape: "tesseract" },
  { stage: 9, minLevel: 9, maxLevel: 9, name: "Singularidad", shape: "singularity" },
  { stage: 10, minLevel: 10, maxLevel: Infinity, name: "Continuo ∞", shape: "continuum" },
];

/**
 * Returns stage metadata for any numeric or "LVL N" level from 1 up to Infinity.
 * By default (`revealBeyondFour = false`), visual stage & name remain capped at Stage 4 ("Toro")
 * so levels 5..∞ stay hidden in the UI while the full catalog and levelNum are preserved internally.
 */
export function getLevelStageMeta(level = 1, { revealBeyondFour = false } = {}) {
  const parsed =
    typeof level === "string"
      ? parseInt(level.replace(/\D/g, ""), 10)
      : Number(level);
  const num = Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;

  const trueEntry =
    LEVEL_EVOLUTION_CATALOG.find((item) => num >= item.minLevel && num <= item.maxLevel) ||
    LEVEL_EVOLUTION_CATALOG[LEVEL_EVOLUTION_CATALOG.length - 1];

  const tierBeyondTen = num >= 10 ? Math.floor((num - 10) / 10) + 1 : 0;
  const trueName =
    num >= 10
      ? tierBeyondTen > 1
        ? `Continuo ∞ · Grado ${tierBeyondTen}`
        : "Continuo ∞"
      : trueEntry.name;

  if (!revealBeyondFour && num >= 4) {
    return {
      stage: 4,
      levelNum: num,
      label: `LVL ${num}`,
      name: "Toro",
      // Metadatos internos de la progresión infinita (ocultos en UI mientras revealBeyondFour === false)
      hiddenStage: trueEntry.stage,
      hiddenName: trueName,
      hiddenShape: trueEntry.shape,
      isInfiniteTier: num >= 10,
    };
  }

  return {
    stage: trueEntry.stage,
    levelNum: num,
    label: `LVL ${num}`,
    name: trueName,
    hiddenStage: trueEntry.stage,
    hiddenName: trueName,
    hiddenShape: trueEntry.shape,
    isInfiniteTier: num >= 10,
  };
}

/**
 * Morphs cleanly between flat geometric level forms.
 * Keeps `revealBeyondFour = false` by default so levels > 4 render as Toro until unlocked.
 */
export function LevelShapeIcon({
  level = 1,
  size = 40,
  className = "",
  revealBeyondFour = false,
}) {
  const meta = getLevelStageMeta(level, { revealBeyondFour });
  const activeStage = revealBeyondFour ? meta.hiddenStage : meta.stage;

  if (activeStage >= 10) {
    return (
      <span
        key={`stage-10-${meta.levelNum}`}
        className={`ygt-shape-pop inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <Cyan3DContinuum size={size} level={meta.levelNum} />
      </span>
    );
  }

  const ShapeComponent =
    activeStage === 1
      ? Cyan3DSphere
      : activeStage === 2
      ? Cyan3DCapsule
      : activeStage === 3
      ? Cyan3DHelix
      : activeStage === 4
      ? Cyan3DTorus
      : activeStage === 5
      ? Cyan3DMobius
      : activeStage === 6
      ? Cyan3DTrefoil
      : activeStage === 7
      ? Cyan3DOrbital
      : activeStage === 8
      ? Cyan3DTesseract
      : Cyan3DSingularity;

  return (
    <span
      key={activeStage}
      className={`ygt-shape-pop inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <ShapeComponent size={size} />
    </span>
  );
}

/**
 * Minimalist Flat Floating Vector Loop
 */
export function Cyan3DFloatingKnot({ size = 180, className = "" }) {
  return (
    <div
      className={`pointer-events-none select-none relative ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 200 200" className="w-full h-full">
        <path
          d="M 40 100 C 40 50, 90 40, 120 70 C 150 100, 160 150, 110 160 C 70 170, 50 120, 80 90 C 110 60, 160 70, 160 110"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="24"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 110 60 C 145 90, 150 130, 115 145 C 80 160, 60 120, 85 95"
          fill="none"
          stroke="var(--ygt-cyl-main, #0ea5e9)"
          strokeWidth="22"
          strokeLinecap="round"
          opacity="0.38"
        />
      </svg>
    </div>
  );
}
