"use client";

import { useEffect } from "react";

/**
 * MicroInteractionsController
 * Controlador ligero de rebote táctil elástico (WAAPI) para botones y CTAs.
 *
 * Complementa las curvas spring de CSS garantizando que incluso en toques rápidos
 * (tap móvil < 80ms o clic rápido de ratón) cualquier botón, píldora o CTA
 * experimente un rebote sutil, físico e interrumpible a 60-120Hz.
 *
 * Respeta estrictamente:
 * - prefers-reduced-motion: reduce
 * - .no-tactile-transform (pestañas segmentadas, flechas de galería)
 * - elementos deshabilitados y rutas / controles del editor admin
 */
export default function MicroInteractionsController() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReducedMotion = () =>
      Boolean(
        window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );

    const activeAnimations = new WeakMap();
    const downTimestamps = new WeakMap();

    const TARGET_SELECTOR = [
      "button:not(:disabled)",
      '[role="button"]:not([aria-disabled="true"])',
      ".ygt-glass-btn:not(:disabled)",
      ".ygt-glass-icon-btn:not(:disabled)",
      ".ygt-btn-bounce",
      ".corux-tactile",
      ".tactile-btn",
      'a.rounded-full[class*="bg-"]',
    ].join(", ");

    const resolveTarget = (rawTarget) => {
      if (!(rawTarget instanceof Element)) return null;
      if (window.location?.pathname?.includes("/admin")) return null;
      if (rawTarget.closest("[data-edit-mode='true'], [contenteditable='true']")) {
        return null;
      }

      const el = rawTarget.closest(TARGET_SELECTOR);
      if (!el) return null;

      if (
        el.hasAttribute("disabled") ||
        el.getAttribute("aria-disabled") === "true" ||
        el.classList.contains("no-tactile-transform") ||
        el.closest(".no-tactile-transform") ||
        el.hasAttribute("data-no-bounce")
      ) {
        return null;
      }

      // Evitar interferir con controles con translate fijo (ej. flechas centradas con -translate-y-1/2)
      const cls = typeof el.className === "string" ? el.className : "";
      if (/\b-?translate-y-/.test(cls) && el.tagName === "BUTTON") {
        return null;
      }

      return el;
    };

    const triggerBounce = (el, pressDuration = 80) => {
      if (!el || typeof el.animate !== "function" || prefersReducedMotion()) return;

      const prev = activeAnimations.get(el);
      if (prev) {
        try {
          prev.cancel();
        } catch {}
      }

      // Si el usuario mantuvo pulsado > 160ms, la transición CSS :active -> rest ya ejecuta el retorno spring.
      // En toques rápidos (< 160ms), lanzamos el micro-rebote completo para que siempre se perciba el muelle.
      const isQuickTap = pressDuration < 160;
      const keyframes = isQuickTap
        ? [
            { scale: "0.962", offset: 0 },
            { scale: "1.024", offset: 0.38 },
            { scale: "0.993", offset: 0.72 },
            { scale: "1", offset: 1 },
          ]
        : [
            { scale: "0.988", offset: 0 },
            { scale: "1.016", offset: 0.42 },
            { scale: "0.996", offset: 0.76 },
            { scale: "1", offset: 1 },
          ];

      try {
        const anim = el.animate(keyframes, {
          duration: isQuickTap ? 340 : 280,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
          fill: "none",
        });
        activeAnimations.set(el, anim);
        anim.onfinish = () => {
          if (activeAnimations.get(el) === anim) {
            activeAnimations.delete(el);
          }
        };
      } catch {}
    };

    const onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      const el = resolveTarget(e.target);
      if (!el) return;
      downTimestamps.set(el, performance.now());
    };

    const onPointerUp = (e) => {
      const el = resolveTarget(e.target);
      if (!el) return;
      const downAt = downTimestamps.get(el);
      downTimestamps.delete(el);
      const duration = typeof downAt === "number" ? performance.now() - downAt : 75;
      triggerBounce(el, duration);
    };

    const onPointerCancel = (e) => {
      const el = resolveTarget(e.target);
      if (el) downTimestamps.delete(el);
    };

    const onKeyDown = (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const el = resolveTarget(e.target);
      if (!el) return;
      triggerBounce(el, 70);
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true, capture: true });
    document.addEventListener("pointerup", onPointerUp, { passive: true, capture: true });
    document.addEventListener("pointercancel", onPointerCancel, { passive: true, capture: true });
    document.addEventListener("keydown", onKeyDown, { passive: true, capture: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("pointerup", onPointerUp, { capture: true });
      document.removeEventListener("pointercancel", onPointerCancel, { capture: true });
      document.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, []);

  return null;
}
