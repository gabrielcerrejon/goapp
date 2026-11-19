"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Converts a hex or rgb color string to rgba with target opacity
 */
function toRgba(colorStr, alpha = 1) {
  if (!colorStr) return `rgba(59, 130, 246, ${alpha})`;
  const str = colorStr.trim();

  // Hex format #RRGGBB or #RGB
  if (str.startsWith("#")) {
    let hex = str.slice(1);
    if (hex.length === 3) {
      hex = hex.split("").map((c) => c + c).join("");
    }
    if (hex.length === 6) {
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const b = parseInt(hex.substring(4, 6), 16) || 0;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }

  // rgb(...) format
  if (str.startsWith("rgb(")) {
    const parts = str.replace("rgb(", "").replace(")", "").split(",");
    if (parts.length >= 3) {
      const r = parseInt(parts[0], 10) || 0;
      const g = parseInt(parts[1], 10) || 0;
      const b = parseInt(parts[2], 10) || 0;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }

  // rgba(...) format - replace alpha
  if (str.startsWith("rgba(")) {
    const parts = str.replace("rgba(", "").replace(")", "").split(",");
    if (parts.length >= 3) {
      const r = parseInt(parts[0], 10) || 0;
      const g = parseInt(parts[1], 10) || 0;
      const b = parseInt(parts[2], 10) || 0;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }

  return `rgba(59, 130, 246, ${alpha})`;
}

/**
 * InteractiveGradientBackground
 * A high-end, Awwwards-tier dual-color interactive gradient.
 * Features:
 * - Fluid spring-lerp mouse tracking (reacts organically with mass and inertia)
 * - Autonomous ambient breathing cycle for idle state and touch/mobile screens
 * - Dual chromatic orbs for spatial tension and 3D depth
 * - High-precision film grain micro-texture to eliminate color banding
 * - Fully scoped, pointer-events-none, zero reflow, GPU-accelerated compositing
 */
import { useAdaptivePerformance, useVisibilityObserver, shouldRenderFrame } from "@/lib/motion/performance";

export default function InteractiveGradientBackground({
  color1 = "#090d16", // Color Base
  color2 = "#3b82f6", // Color Reactivo
  intensity = "medium", // subtle | medium | vibrant
  hasNoise = true,
  className = "",
  style = {},
}) {
  const containerRef = useRef(null);
  const primaryOrbRef = useRef(null);
  const coreOrbRef = useRef(null);
  const secondaryOrbRef = useRef(null);
  const ambientOrbRef = useRef(null);
  const lastFrameTimeRef = useRef(0);
  const boundsRef = useRef({ width: 800, height: 600, left: 0, top: 0 });

  // Adaptive performance capabilities
  const { isLowTier, targetFps, allowHeavyBlurs, allowSvgFilters } = useAdaptivePerformance();
  const isVisible = useVisibilityObserver(containerRef, { rootMargin: "150px" });

  // Intensity alpha coefficients
  const alphaMultipliers = {
    subtle: { primary: 0.38, secondary: 0.22, ambient: 0.15 },
    medium: { primary: 0.62, secondary: 0.35, ambient: 0.25 },
    vibrant: { primary: 0.85, secondary: 0.52, ambient: 0.38 },
  }[intensity] || { primary: 0.62, secondary: 0.35, ambient: 0.25 };

  const rgba1_90 = toRgba(color1, 0.95);
  const rgba1_ambient = toRgba(color1, alphaMultipliers.secondary);
  const rgba2_primary = toRgba(color2, alphaMultipliers.primary);
  const rgba2_ambient = toRgba(color2, alphaMultipliers.ambient);

  useEffect(() => {
    // If not visible in viewport or window is hidden, suspend all processing (0% GPU/CPU)
    if (!isVisible) return;

    let animationFrameId;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let isMouseActive = false;
    let idleTimer = null;
    let time = 0;

    const container = containerRef.current;
    if (!container) return;

    // Cache bounds cleanly without reflowing in the animation loop
    const updateBounds = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      boundsRef.current = {
        width: rect.width || (typeof window !== "undefined" ? window.innerWidth : 800),
        height: rect.height || (typeof window !== "undefined" ? window.innerHeight : 600),
        left: rect.left || 0,
        top: rect.top || 0,
      };
    };
    updateBounds();

    // Listen on section container or parent for wide area capture
    const parentHost = container.closest("section") || container.parentElement || container;

    const initX = boundsRef.current.width / 2;
    const initY = boundsRef.current.height / 2;
    targetX = initX;
    targetY = initY;
    currentX = initX;
    currentY = initY;

    const handleMouseMove = (e) => {
      const b = boundsRef.current;
      targetX = Math.max(0, Math.min(b.width, e.clientX - b.left));
      targetY = Math.max(0, Math.min(b.height, e.clientY - b.top));
      isMouseActive = true;

      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        isMouseActive = false;
      }, 2500);
    };

    const handleMouseLeave = () => {
      isMouseActive = false;
    };

    const handleTouch = (e) => {
      if (!e.touches || e.touches.length === 0) return;
      const touch = e.touches[0];
      const b = boundsRef.current;
      targetX = Math.max(0, Math.min(b.width, touch.clientX - b.left));
      targetY = Math.max(0, Math.min(b.height, touch.clientY - b.top));
      isMouseActive = true;

      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        isMouseActive = false;
      }, 2500);
    };

    const resizeObserver = new ResizeObserver(() => {
      updateBounds();
    });
    resizeObserver.observe(container);

    window.addEventListener("resize", updateBounds, { passive: true });
    window.addEventListener("scroll", updateBounds, { passive: true });
    parentHost.addEventListener("mousemove", handleMouseMove, { passive: true });
    parentHost.addEventListener("mouseleave", handleMouseLeave, { passive: true });
    parentHost.addEventListener("touchstart", handleTouch, { passive: true });
    parentHost.addEventListener("touchmove", handleTouch, { passive: true });

    // Smooth animation loop with adaptive frame-rate clamping
    const render = () => {
      // Throttle to device target FPS (e.g. 30 FPS on low-power devices, 60 FPS on high)
      if (shouldRenderFrame(lastFrameTimeRef, targetFps)) {
        time += isLowTier ? 0.024 : 0.012;

        if (!isMouseActive) {
          // Natural ambient oscillation when idle or mobile
          const w = boundsRef.current.width;
          const h = boundsRef.current.height;
          const ambientX = w * 0.5 + Math.sin(time * 0.7) * (w * 0.18) + Math.cos(time * 0.3) * (w * 0.06);
          const ambientY = h * 0.5 + Math.cos(time * 0.5) * (h * 0.18) + Math.sin(time * 0.8) * (h * 0.06);
          targetX = ambientX;
          targetY = ambientY;
        }

        // Adaptive lerp speed
        const lerpSpeed = isMouseActive ? (isLowTier ? 0.35 : 0.22) : (isLowTier ? 0.08 : 0.04);
        currentX += (targetX - currentX) * lerpSpeed;
        currentY += (targetY - currentY) * lerpSpeed;

        // Primary reactive orb
        if (primaryOrbRef.current) {
          primaryOrbRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate3d(-50%, -50%, 0)`;
        }

        // Focused inner core hotspot
        if (coreOrbRef.current) {
          coreOrbRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate3d(-50%, -50%, 0)`;
        }

        // Secondary counter-orb
        if (secondaryOrbRef.current) {
          const w = boundsRef.current.width;
          const h = boundsRef.current.height;
          const counterX = w - currentX * 0.5;
          const counterY = h - currentY * 0.5;
          secondaryOrbRef.current.style.transform = `translate3d(${counterX}px, ${counterY}px, 0) translate3d(-50%, -50%, 0)`;
        }

        // Ambient breather orb
        if (ambientOrbRef.current) {
          const pulse = 1 + Math.sin(time * 1.2) * 0.06;
          ambientOrbRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${pulse})`;
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateBounds);
      window.removeEventListener("scroll", updateBounds);
      parentHost.removeEventListener("mousemove", handleMouseMove);
      parentHost.removeEventListener("mouseleave", handleMouseLeave);
      parentHost.removeEventListener("touchstart", handleTouch);
      parentHost.removeEventListener("touchmove", handleTouch);
      if (idleTimer) clearTimeout(idleTimer);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [intensity, isVisible, isLowTier, targetFps]);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none z-0 ${className}`}
      style={{
        backgroundColor: color1,
        ...style,
      }}
      aria-hidden="true"
    >
      {/* 1. Base Gradient Substrate */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at 50% 120%, ${rgba2_ambient} 0%, transparent 70%), linear-gradient(180deg, ${color1} 0%, ${rgba1_90} 100%)`,
        }}
      />

      {/* 2. Secondary Counter-Orb (Spatial Ambient Depth) */}
      <div
        ref={secondaryOrbRef}
        className="absolute top-0 left-0 w-[280px] sm:w-[420px] md:w-[580px] lg:w-[750px] h-[280px] sm:h-[420px] md:h-[580px] lg:h-[750px] rounded-full pointer-events-none will-change-transform"
        style={{
          background: `radial-gradient(circle at center, ${rgba1_ambient} 0%, ${toRgba(color2, alphaMultipliers.secondary * 0.2)} 30%, ${toRgba(color2, alphaMultipliers.secondary * 0.05)} 55%, transparent 72%)`,
          filter: isLowTier ? "none" : (allowHeavyBlurs ? "blur(35px)" : "blur(14px)"),
          opacity: 0.8,
        }}
      />

      {/* 3. Ambient Breathing Center Glow */}
      <div
        ref={ambientOrbRef}
        className="absolute top-1/2 left-1/2 w-[280px] sm:w-[440px] md:w-[650px] lg:w-[850px] h-[220px] sm:h-[340px] md:h-[480px] lg:h-[650px] rounded-full pointer-events-none will-change-transform -translate-x-1/2 -translate-y-1/2"
        style={{
          background: `radial-gradient(circle at center, ${toRgba(color2, alphaMultipliers.ambient * 0.55)} 0%, ${toRgba(color2, alphaMultipliers.ambient * 0.2)} 35%, transparent 68%)`,
          filter: isLowTier ? "none" : (allowHeavyBlurs ? "blur(28px)" : "blur(10px)"),
        }}
      />

      {/* 4. Primary Reactive Spotlight Orb (Locks with precision onto pointer) */}
      <div
        ref={primaryOrbRef}
        className="absolute top-0 left-0 w-[340px] sm:w-[540px] md:w-[750px] lg:w-[1050px] h-[340px] sm:h-[540px] md:h-[750px] lg:h-[1050px] rounded-full pointer-events-none will-change-transform"
        style={{
          background: `radial-gradient(circle at center, ${rgba2_primary} 0%, ${toRgba(color2, alphaMultipliers.primary * 0.7)} 18%, ${toRgba(color2, alphaMultipliers.primary * 0.32)} 40%, ${toRgba(color2, alphaMultipliers.primary * 0.08)} 60%, transparent 72%)`,
          filter: isLowTier ? "none" : (allowHeavyBlurs ? "blur(22px)" : "blur(8px)"),
          opacity: 0.95,
        }}
      />

      {/* 5. Precision Focal Core (Intense illumination epicenter directly beneath pointer) */}
      <div
        ref={coreOrbRef}
        className="absolute top-0 left-0 w-[160px] sm:w-[240px] md:w-[320px] lg:w-[420px] h-[160px] sm:h-[240px] md:h-[320px] lg:h-[420px] rounded-full pointer-events-none will-change-transform"
        style={{
          background: `radial-gradient(circle at center, ${toRgba(color2, alphaMultipliers.primary * 0.9)} 0%, ${toRgba(color2, alphaMultipliers.primary * 0.35)} 35%, transparent 70%)`,
          filter: isLowTier ? "none" : (allowHeavyBlurs ? "blur(12px)" : "blur(4px)"),
          opacity: 0.85,
        }}
      />

      {/* 6. Tactile Film Grain / Micro-Texture Overlay (Eliminates Banding, bypassed on low tier) */}
      {hasNoise && allowSvgFilters && (
        <div
          className="absolute inset-0 opacity-[0.038] mix-blend-overlay pointer-events-none"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
            backgroundRepeat: "repeat",
            backgroundSize: "160px 160px",
          }}
        />
      )}

      {/* 7. Subtle Vignette Edge Mask */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse at center, transparent 40%, ${toRgba(color1, 0.45)} 100%)`,
        }}
      />
    </div>
  );
}
