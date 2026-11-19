"use client";

import React, { useState } from "react";

function canFineHover() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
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
  className = "",
}) {
  const [isHovered, setIsHovered] = useState(false);
  const clampedProgress = Math.min(100, Math.max(0, Number(progress) || 0));
  const hasProgress = clampedProgress > 0;
  const effectiveProgress = hasProgress ? Math.max(8, clampedProgress) : 0;
  const trackHeight = size === "sm" ? "h-4 p-[2px]" : "h-5 sm:h-6 p-[2.5px]";

  return (
    <div
      onMouseEnter={() => {
        if (canFineHover()) setIsHovered(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative w-full select-none ${className}`}
    >
      {showHeader && (
        <div className="flex items-center justify-between text-[11px] font-sans font-medium text-neutral-400 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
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
            className="ygt-cylinder-rod relative w-full h-full rounded-full pointer-events-none"
            style={{
              transform: `translate3d(${hasProgress ? effectiveProgress - 100 : -100}%, 0, 0)`,
              opacity: hasProgress ? 1 : 0,
              filter: isHovered
                ? "brightness(1.06) drop-shadow(0 2px 6px var(--ygt-cyl-glow, rgba(14,165,233,0.45)))"
                : "drop-shadow(0 1px 2px var(--ygt-cyl-shadow, rgba(3,55,92,0.35)))",
            }}
          >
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
export function BrandFlatDot({ size = 18, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 transition-transform duration-200 ${className}`}
    >
      <circle cx="12" cy="12" r="10" fill="var(--ygt-cyl-main, #0ea5e9)" />
    </svg>
  );
}

/**
 * Minimalist Flat Vector Circle (Nivel 1: El Punto de Partida / Foco — Foto 1)
 */
export function Cyan3DSphere({ size = 44, className = "" }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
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
 * Minimalist Flat Vector Ring (Nivel 4+: El Toro / Bucle Cerrado)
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
 * Returns stage metadata for numeric or "LVL N" level representations.
 */
export function getLevelStageMeta(level = 1) {
  const num =
    typeof level === "string"
      ? parseInt(level.replace(/\D/g, ""), 10) || 1
      : Math.max(1, Number(level) || 1);

  if (num <= 1) return { stage: 1, levelNum: num, label: `LVL ${num}`, name: "Punto" };
  if (num === 2) return { stage: 2, levelNum: num, label: `LVL ${num}`, name: "Cápsula" };
  if (num === 3) return { stage: 3, levelNum: num, label: `LVL ${num}`, name: "Hélice" };
  return { stage: 4, levelNum: num, label: `LVL ${num}`, name: "Toro" };
}

/**
 * Morphs cleanly between flat geometric level forms (Punto -> Cápsula -> Hélice -> Toro)
 * whenever an area or item crosses level thresholds.
 */
export function LevelShapeIcon({ level = 1, size = 40, className = "" }) {
  const { stage } = getLevelStageMeta(level);
  const ShapeComponent =
    stage === 1
      ? Cyan3DSphere
      : stage === 2
      ? Cyan3DCapsule
      : stage === 3
      ? Cyan3DHelix
      : Cyan3DTorus;

  return (
    <span key={stage} className={`ygt-shape-pop inline-flex items-center justify-center shrink-0 ${className}`}>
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
