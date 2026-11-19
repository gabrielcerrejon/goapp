"use client";

import React, { useId, useState } from "react";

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
            <span className="font-mono tabular-nums text-xs font-bold text-cyan-500 dark:text-cyan-400">
              {clampedProgress}%
            </span>
            {level ? (
              <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-cyan-500/10 dark:bg-cyan-400/15 text-cyan-600 dark:text-cyan-300 font-semibold">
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
 * 3D Procedural Vector Sphere (Nivel 1: El Punto de Partida / Foco)
 */
export function Cyan3DSphere({ size = 44, className = "" }) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  return (
    <div
      onMouseMove={(e) => {
        if (!canFineHover()) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setTilt({
          x: ((e.clientY - rect.top) / rect.height - 0.5) * -22,
          y: ((e.clientX - rect.left) / rect.width - 0.5) * 22,
        });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        perspective: "600px",
      }}
    >
      <div
        className="w-full h-full"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
          transition: "transform 220ms var(--ease-out)",
          filter: "drop-shadow(0 8px 16px var(--ygt-cyl-glow, rgba(14,165,233,0.35)))",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/3d-cyan-sphere.png"
          alt="3D Accent Sphere (Nivel 1)"
          className="w-full h-full object-contain"
        />
      </div>
    </div>
  );
}

/**
 * 3D Procedural Vector Capsule / Cylinder Node (Nivel 2: La Cápsula / Segmento)
 */
export function Cyan3DCapsule({ size = 44, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `capsuleGrad-${uid}`;
  const glossId = `capsuleSphereGloss-${uid}`;
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  return (
    <div
      onMouseMove={(e) => {
        if (!canFineHover()) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setTilt({
          x: ((e.clientY - rect.top) / rect.height - 0.5) * -25,
          y: ((e.clientX - rect.left) / rect.width - 0.5) * 25,
        });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        perspective: "600px",
      }}
    >
      <div
        className="w-full h-full"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
          transition: "transform 220ms var(--ease-out)",
        }}
      >
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full"
          style={{ filter: "drop-shadow(0 8px 16px var(--ygt-cyl-glow, rgba(14,165,233,0.35)))" }}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--ygt-cyl-highlight, #9ce8ff)" />
              <stop offset="22%" stopColor="var(--ygt-cyl-mid-light, #52d6ff)" />
              <stop offset="52%" stopColor="var(--ygt-cyl-main, #0ea5e9)" />
              <stop offset="82%" stopColor="var(--ygt-cyl-dark, #045e93)" />
              <stop offset="100%" stopColor="var(--ygt-cyl-edge, #0b7eb8)" />
            </linearGradient>
            <radialGradient id={glossId} cx="32%" cy="28%" r="52%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="40%" stopColor="var(--ygt-cyl-highlight, #9ce8ff)" stopOpacity="0.42" />
              <stop offset="100%" stopColor="var(--ygt-cyl-main, #0284c7)" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g transform="rotate(-30 50 50)">
            <rect
              x="36"
              y="20"
              width="28"
              height="60"
              rx="14"
              fill={`url(#${gradId})`}
            />
            <circle cx="50" cy="34" r="13" fill={`url(#${glossId})`} />
            <path
              d="M 43 27 L 43 65"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.58"
            />
            <path
              d="M 59 30 L 59 68"
              fill="none"
              stroke="var(--ygt-cyl-deep, #034873)"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.28"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}

/**
 * 3D Procedural Vector Helix / Spiral Tube (Nivel 3: La Hélice / Curva)
 */
export function Cyan3DHelix({ size = 44, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `helixGrad-${uid}`;
  const glossId = `helixGloss-${uid}`;
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  return (
    <div
      onMouseMove={(e) => {
        if (!canFineHover()) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setTilt({
          x: ((e.clientY - rect.top) / rect.height - 0.5) * -25,
          y: ((e.clientX - rect.left) / rect.width - 0.5) * 25,
        });
      }}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        perspective: "600px",
      }}
    >
      <div
        className="w-full h-full"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
          transition: "transform 220ms var(--ease-out)",
        }}
      >
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full"
          style={{ filter: "drop-shadow(0 8px 16px var(--ygt-cyl-glow, rgba(14,165,233,0.35)))" }}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--ygt-cyl-highlight, #9ce8ff)" />
              <stop offset="25%" stopColor="var(--ygt-cyl-mid-light, #52d6ff)" />
              <stop offset="52%" stopColor="var(--ygt-cyl-main, #0ea5e9)" />
              <stop offset="78%" stopColor="var(--ygt-cyl-dark, #045e93)" />
              <stop offset="100%" stopColor="var(--ygt-cyl-edge, #0e88c8)" />
            </linearGradient>
            <linearGradient id={glossId} x1="30%" y1="0%" x2="70%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
              <stop offset="50%" stopColor="var(--ygt-cyl-mid-light, #38bdf8)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle ambient underside volume shadow */}
          <path
            d="M 22 29.5 C 35 16.5, 65 19.5, 76 35.5 C 85 49.5, 68 65.5, 48 69.5 C 30 73.5, 24 86.5, 42 91.5 C 58 95.5, 75 87.5, 78 79.5"
            fill="none"
            stroke="var(--ygt-cyl-shadow, rgba(3, 55, 92, 0.32))"
            strokeWidth="15"
            strokeLinecap="round"
          />

          <path
            d="M 22 28 C 35 15, 65 18, 76 34 C 85 48, 68 64, 48 68 C 30 72, 24 85, 42 90 C 58 94, 75 86, 78 78"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="15"
            strokeLinecap="round"
          />

          <path
            d="M 26 26 C 36 17, 60 19, 72 32"
            fill="none"
            stroke={`url(#${glossId})`}
            strokeWidth="4"
            strokeLinecap="round"
          />

          <circle cx="22" cy="28" r="7.5" fill={`url(#${gradId})`} />
        </svg>
      </div>
    </div>
  );
}

/**
 * 3D Procedural Vector Torus Ring (Nivel 4+: El Toro / Bucle Cerrado)
 */
export function Cyan3DTorus({ size = 44, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const gradOuterId = `torusGradOuter-${uid}`;
  const glintId = `torusGlint-${uid}`;
  const underShadowId = `torusUnderShadow-${uid}`;
  const [rotation, setRotation] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e) => {
    if (!canFineHover()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 28;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -28;
    setRotation({ x: y, y: x });
  };

  const handleMouseLeave = () => {
    setRotation({ x: 0, y: 0 });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        perspective: "600px",
      }}
    >
      <div
        className="w-full h-full"
        style={{
          transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)`,
          transformStyle: "preserve-3d",
          transition: "transform 220ms var(--ease-out)",
        }}
      >
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full"
          style={{ filter: "drop-shadow(0 8px 16px var(--ygt-cyl-glow, rgba(14,165,233,0.35)))" }}
        >
          <defs>
            <linearGradient id={gradOuterId} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="var(--ygt-cyl-highlight, #8ff7ff)" />
              <stop offset="30%" stopColor="var(--ygt-cyl-mid-light, #38bdf8)" />
              <stop offset="70%" stopColor="var(--ygt-cyl-main, #0284c7)" />
              <stop offset="100%" stopColor="var(--ygt-cyl-deep, #082f49)" />
            </linearGradient>
            <radialGradient id={glintId} cx="32%" cy="28%" r="45%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="35%" stopColor="var(--ygt-cyl-highlight, #8ff7ff)" stopOpacity="0.6" />
              <stop offset="100%" stopColor="var(--ygt-cyl-main, #38bdf8)" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={underShadowId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--ygt-cyl-dark, #0369a1)" />
              <stop offset="100%" stopColor="var(--ygt-cyl-deep, #082f49)" />
            </linearGradient>
          </defs>

          <circle
            cx="50"
            cy="50"
            r="34"
            fill="none"
            stroke={`url(#${gradOuterId})`}
            strokeWidth="16"
            strokeLinecap="round"
          />

          <circle
            cx="50"
            cy="53"
            r="26"
            fill="none"
            stroke={`url(#${underShadowId})`}
            strokeWidth="3"
            opacity="0.6"
          />

          <path
            d="M 24 40 A 34 34 0 0 1 68 20"
            fill="none"
            stroke={`url(#${glintId})`}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.8"
          />
        </svg>
      </div>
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
 * Morphs cleanly between geometric 3D level forms (Punto -> Cápsula -> Hélice -> Toro)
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
 * 3D Procedural Floating Mobius Vector Loop
 */
export function Cyan3DFloatingKnot({ size = 180, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const grad1Id = `knotGrad1-${uid}`;
  const grad2Id = `knotGrad2-${uid}`;

  return (
    <div
      className={`pointer-events-none select-none relative animate-float-3d ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      aria-hidden="true"
    >
      <div className="absolute inset-[-15%] rounded-full bg-cyan-400/20 blur-2xl animate-aura-pulse" />

      <svg
        viewBox="0 0 200 200"
        className="w-full h-full"
        style={{ filter: "drop-shadow(0 15px 30px var(--ygt-cyl-glow, rgba(14,165,233,0.3)))" }}
      >
        <defs>
          <linearGradient id={grad1Id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--ygt-cyl-highlight, #8ff7ff)" />
            <stop offset="35%" stopColor="var(--ygt-cyl-mid-light, #38bdf8)" />
            <stop offset="70%" stopColor="var(--ygt-cyl-main, #0284c7)" />
            <stop offset="100%" stopColor="var(--ygt-cyl-dark, #0369a1)" />
          </linearGradient>
          <linearGradient id={grad2Id} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="var(--ygt-cyl-highlight, #bae6fd)" />
            <stop offset="40%" stopColor="var(--ygt-cyl-mid-light, #38bdf8)" />
            <stop offset="85%" stopColor="var(--ygt-cyl-main, #0284c7)" />
            <stop offset="100%" stopColor="var(--ygt-cyl-deep, #082f49)" />
          </linearGradient>
        </defs>

        <path
          d="M 40 100 C 40 50, 90 40, 120 70 C 150 100, 160 150, 110 160 C 70 170, 50 120, 80 90 C 110 60, 160 70, 160 110"
          fill="none"
          stroke={`url(#${grad1Id})`}
          strokeWidth="24"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path
          d="M 110 60 C 145 90, 150 130, 115 145 C 80 160, 60 120, 85 95"
          fill="none"
          stroke={`url(#${grad2Id})`}
          strokeWidth="22"
          strokeLinecap="round"
        />

        <path
          d="M 50 85 C 50 55, 85 45, 110 70"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.85"
        />
      </svg>
    </div>
  );
}
