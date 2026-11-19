"use client";

import { useState, useEffect } from "react";

/**
 * Hardware & GPU Performance Detection System
 * Evaluates hardware capability into tiers: 'low' | 'medium' | 'high'
 * Designed to drastically cut GPU and CPU consumption on budget/low-resource hardware
 * while preserving high-end visual elegance and responsiveness.
 */
export function isWebGLAvailable() {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch (e) {
    return false;
  }
}

let cachedTier = null;

export function getDevicePerformanceTier() {
  if (typeof window !== "undefined") {
    if (window.__FORCE_PERF_TIER__) return window.__FORCE_PERF_TIER__;
    try {
      const stored = localStorage.getItem("perf_tier");
      if (stored === "low" || stored === "medium" || stored === "high") {
        return stored;
      }
    } catch (e) {}
  }
  if (cachedTier) return cachedTier;
  if (typeof window === "undefined") return "medium";

  try {
    // 0. Si WebGL no está disponible o está bloqueado por el navegador
    if (!isWebGLAvailable()) {
      cachedTier = "low";
      return cachedTier;
    }

    // 1. Accessibility: prefers-reduced-motion
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cachedTier = "low";
      return cachedTier;
    }

    // 2. Hardware concurrency (CPU logical cores)
    const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;

    // 3. Device Memory API (GB of RAM)
    const memory = typeof navigator !== "undefined" ? navigator.deviceMemory || 4 : 4;

    // 4. Save-Data header or constrained connection
    const connection = typeof navigator !== "undefined" ? navigator.connection : null;
    const isSaveData = connection && connection.saveData;

    // 5. Mobile / low-power form factors
    const isMobile =
      typeof navigator !== "undefined" &&
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    // Conservative detection: low-end machines (<= 4 cores, <= 4GB RAM, or saveData)
    if (isSaveData || cores <= 4 || memory <= 4) {
      cachedTier = "low";
      return cachedTier;
    }

    // 6. GPU Renderer inspection via WebGL unmasked vendor/renderer
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (gl) {
      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugInfo) {
        const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)?.toLowerCase() || "";
        // Known integrated, budget or software rasterizer GPUs
        if (
          renderer.includes("swiftshader") ||
          renderer.includes("llvmpipe") ||
          renderer.includes("intel hd") ||
          renderer.includes("intel(r) hd") ||
          renderer.includes("intel uhd") ||
          renderer.includes("mali-4") ||
          renderer.includes("mali-g5") ||
          renderer.includes("adreno 3") ||
          renderer.includes("adreno 4") ||
          renderer.includes("adreno 505") ||
          renderer.includes("adreno 506") ||
          renderer.includes("powervr") ||
          renderer.includes("basic render")
        ) {
          cachedTier = "low";
          return cachedTier;
        }
      }
    }

    // High performance criteria
    if (cores >= 8 && memory >= 8 && !isMobile) {
      cachedTier = "high";
    } else {
      cachedTier = "medium";
    }
  } catch (err) {
    cachedTier = "medium";
  }

  return cachedTier;
}

/**
 * Hook: useAdaptivePerformance
 * Reactively exposes performance metrics and capability flags for components.
 */
export function useAdaptivePerformance() {
  const [tier, setTier] = useState(() => {
    if (typeof window !== "undefined") return getDevicePerformanceTier();
    return "medium";
  });
  const [hasWebGL, setHasWebGL] = useState(() => {
    if (typeof window !== "undefined") return isWebGLAvailable();
    return true;
  });

  useEffect(() => {
    setTier(getDevicePerformanceTier());
    setHasWebGL(isWebGLAvailable());
  }, []);

  const isLowTier = tier === "low" || !hasWebGL;
  const isHighTier = tier === "high" && hasWebGL;

  return {
    tier,
    isLowTier,
    isHighTier,
    hasWebGL,
    // Frame-rate targets
    targetFps: isLowTier ? 30 : 60,
    // WebGL / Canvas DPR cap (avoids rendering 4K framebuffers on integrated graphics)
    pixelRatioCap: isLowTier ? 1.0 : isHighTier ? 1.5 : 1.25,
    // Vanta resolution scaling divisor
    vantaScale: isLowTier ? 2.5 : 1.75,
    // Filter optimization flags
    allowHeavyBlurs: !isLowTier,
    allowSvgFilters: !isLowTier,
  };
}

/**
 * Hook: useVisibilityObserver
 * Observes DOM visibility via IntersectionObserver and document.hidden.
 * Crucial for multi-section performance: guarantees 0% CPU/GPU cycles when scrolled away!
 */
export function useVisibilityObserver(elementRef, options = {}) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const el = elementRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    let inViewport = true;
    let tabVisible = !document.hidden;

    const updateVisibility = () => {
      setIsVisible(inViewport && tabVisible);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        inViewport = entry ? entry.isIntersecting : true;
        updateVisibility();
      },
      {
        threshold: options.threshold ?? 0,
        rootMargin: options.rootMargin ?? "180px", // Wake up well before entering viewport
      }
    );

    observer.observe(el);

    const handleVisibilityChange = () => {
      tabVisible = !document.hidden;
      updateVisibility();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [elementRef, options.rootMargin, options.threshold]);

  return isVisible;
}

/**
 * Utility: Frame-rate Limiter for requestAnimationFrame loops
 * Throttles execution to target FPS (e.g. 30 FPS on low-power devices)
 */
export function shouldRenderFrame(lastFrameTimeRef, targetFps = 60) {
  const now = performance.now();
  const minInterval = 1000 / targetFps;
  const elapsed = now - lastFrameTimeRef.current;
  if (elapsed >= minInterval - 2) {
    lastFrameTimeRef.current = now;
    return true;
  }
  return false;
}
