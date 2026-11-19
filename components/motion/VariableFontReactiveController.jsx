"use client";

import { useEffect } from "react";
import { getFont } from "@/src/fonts/registry";

/**
 * VariableFontReactiveController
 * Motor de variación tipográfica reactiva a toques, gestos y movimiento del ratón.
 * Inspirado directamente en el controlador de alta gama de CoruxWeb (Compressa VF Playground).
 *
 * Características:
 * 1. Movimiento fluido continuo en toda la pantalla:
 *    - Eje X modula ancho y peso suavemente en torno al estado natural.
 *    - Eje Y modula inclinación (ital / slnt) u optical size de forma orgánica.
 * 2. Soporte completo multitáctil para móviles y tablets (touchmove).
 * 3. Acento táctil reactivo en hover/touch:
 *    - Cuando el cursor pasa por encima del elemento o se toca, experimenta
 *      una sutil expansión elástica táctil (wdth/wght swell).
 * 4. Inercia cinemática amortiguada con lerp (0.06 ambiente / 0.12 hover).
 * 5. Cero consumo en reposo: entra en reposo absoluto cuando los ejes convergen.
 */
export default function VariableFontReactiveController() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Selector universal de elementos tipográficos variables
    const SELECTOR =
      "[data-variable-font], .variable-font-reactive, .font-serif, .f-chic, .f-chic-italic, " +
      "[style*='Compressa'], [style*='compressa'], [style*='Fraunces'], [style*='fraunces'], " +
      "[style*='Anybody'], [style*='anybody'], [style*='Bricolage'], [style*='bricolage'], " +
      "[style*='Climate Crisis'], [style*='climate-crisis']";

    const stateMap = new WeakMap();

    let normX = 0.5;
    let normY = 0.35;
    let clientX = window.innerWidth * 0.5;
    let clientY = window.innerHeight * 0.35;
    let rafId = null;

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) return;

    const getElements = () => {
      try {
        return Array.from(document.querySelectorAll(SELECTOR));
      } catch {
        return [];
      }
    };

    const detectFontType = (el) => {
      const explicit = el.getAttribute("data-variable-font");
      if (explicit) return explicit.toLowerCase();

      const inlineFamily = el.style.fontFamily || "";
      const classList = el.className || "";

      if (/compressa/i.test(inlineFamily) || /font-serif/i.test(classList)) return "compressa-vf";
      if (/fraunces/i.test(inlineFamily)) return "fraunces";
      if (/anybody/i.test(inlineFamily)) return "anybody";
      if (/bricolage/i.test(inlineFamily)) return "bricolage-grotesque";
      if (/climate/i.test(inlineFamily)) return "climate-crisis";

      return "generic";
    };

    const getElementState = (el) => {
      let st = stateMap.get(el);
      if (!st) {
        const isInitiallyItalic =
          el.classList.contains("italic") ||
          el.classList.contains("f-chic-italic") ||
          el.style.fontStyle === "italic";

        const fontType = detectFontType(el);

        st = {
          fontType,
          isInitiallyItalic,
          // Ejes genéricos interpolados
          wdth: 105,
          ital: isInitiallyItalic ? 0.35 : 0.05,
          wght: 640,
          soft: 0,
          wonk: 0,
          opsz: 24,
          year: 2000,
        };
        stateMap.set(el, st);
      }
      return st;
    };

    const isElementOrGroupHovered = (el) => {
      try {
        if (el.matches(":hover")) return true;
        const groupParent = el.closest(".group, a, button, [data-interactive-element]");
        if (groupParent && groupParent.matches(":hover")) return true;
      } catch {}
      return false;
    };

    const tick = () => {
      const elements = getElements();
      let needsMoreFrames = false;

      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        const st = getElementState(el);
        const hovered = isElementOrGroupHovered(el);
        const lerpFactor = hovered ? 0.12 : 0.06;

        let localX = normX;
        let localY = normY;

        if (hovered) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            localX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            localY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
          }
        }

        // =========================================================================
        // CALIBRACIÓN POR FAMILIA TIPOGRÁFICA
        // =========================================================================
        if (st.fontType === "compressa-vf") {
          // Calibración exacta de CoruxWeb:
          // X: wdth 90 -> 120 (ambiente) | 125 -> 145 (hover)
          // Y: ital 0.0 -> 0.22 (ambiente normal) | 0.35 -> 0.60 (cursiva) | hover acentuado
          // X: wght 600 -> 680 (ambiente) | 680 -> 750 (hover)
          let targetWdth = 90 + normX * 30;
          let targetItal = st.isInitiallyItalic ? 0.35 + normY * 0.25 : normY * 0.22;
          let targetWght = 600 + normX * 80;

          if (hovered) {
            targetWdth = 125 + localX * 20;
            targetItal = st.isInitiallyItalic
              ? 0.55 + (1 - localY) * 0.25
              : 0.25 + (1 - localY) * 0.25;
            targetWght = 680 + localX * 70;
          }

          targetWdth = Math.max(10, Math.min(200, targetWdth));
          targetItal = Math.max(0, Math.min(1, targetItal));
          targetWght = Math.max(100, Math.min(1000, targetWght));

          st.wdth += (targetWdth - st.wdth) * lerpFactor;
          st.ital += (targetItal - st.ital) * lerpFactor;
          st.wght += (targetWght - st.wght) * lerpFactor;

          if (
            Math.abs(targetWdth - st.wdth) > 0.05 ||
            Math.abs(targetItal - st.ital) > 0.003 ||
            Math.abs(targetWght - st.wght) > 0.15
          ) {
            needsMoreFrames = true;
          }

          el.style.fontVariationSettings = `'wght' ${st.wght.toFixed(1)}, 'wdth' ${st.wdth.toFixed(
            1
          )}, 'ital' ${st.ital.toFixed(3)}`;
        } else if (st.fontType === "fraunces") {
          // Fraunces: wght (100..900), opsz (9..144), SOFT (0..100), WONK (0..1)
          let targetWght = 400 + normX * 350;
          let targetOpsz = 18 + normY * 72;
          let targetSoft = normX * 100;
          let targetWonk = hovered ? 1 : normY > 0.5 ? 1 : 0;

          if (hovered) {
            targetWght = 700 + localX * 150;
            targetSoft = 100;
            targetOpsz = 48 + (1 - localY) * 48;
          }

          st.wght += (targetWght - st.wght) * lerpFactor;
          st.opsz += (targetOpsz - st.opsz) * lerpFactor;
          st.soft += (targetSoft - st.soft) * lerpFactor;
          st.wonk += (targetWonk - st.wonk) * lerpFactor;

          if (
            Math.abs(targetWght - st.wght) > 0.2 ||
            Math.abs(targetSoft - st.soft) > 0.1 ||
            Math.abs(targetOpsz - st.opsz) > 0.1
          ) {
            needsMoreFrames = true;
          }

          el.style.fontVariationSettings = `'wght' ${st.wght.toFixed(0)}, 'opsz' ${st.opsz.toFixed(
            0
          )}, 'SOFT' ${st.soft.toFixed(0)}, 'WONK' ${Math.round(st.wonk)}`;
        } else if (st.fontType === "anybody") {
          // Anybody: wdth (50..150), wght (100..900), slnt (-10..10)
          let targetWdth = 75 + normX * 50;
          let targetWght = 350 + normY * 350;

          if (hovered) {
            targetWdth = 120 + localX * 25;
            targetWght = 650 + localY * 150;
          }

          st.wdth += (targetWdth - st.wdth) * lerpFactor;
          st.wght += (targetWght - st.wght) * lerpFactor;

          if (Math.abs(targetWdth - st.wdth) > 0.1 || Math.abs(targetWght - st.wght) > 0.2) {
            needsMoreFrames = true;
          }

          el.style.fontVariationSettings = `'wght' ${st.wght.toFixed(0)}, 'wdth' ${st.wdth.toFixed(
            0
          )}`;
        } else if (st.fontType === "bricolage-grotesque") {
          // Bricolage Grotesque: wdth (75..125), opsz (12..96), wght (200..800)
          let targetWdth = 85 + normX * 30;
          let targetWght = 400 + normY * 300;
          let targetOpsz = 24 + normY * 48;

          if (hovered) {
            targetWdth = 115 + localX * 10;
            targetWght = 700 + localY * 100;
          }

          st.wdth += (targetWdth - st.wdth) * lerpFactor;
          st.wght += (targetWght - st.wght) * lerpFactor;
          st.opsz += (targetOpsz - st.opsz) * lerpFactor;

          if (Math.abs(targetWdth - st.wdth) > 0.1 || Math.abs(targetWght - st.wght) > 0.2) {
            needsMoreFrames = true;
          }

          el.style.fontVariationSettings = `'wght' ${st.wght.toFixed(0)}, 'wdth' ${st.wdth.toFixed(
            0
          )}, 'opsz' ${st.opsz.toFixed(0)}`;
        } else if (st.fontType === "climate-crisis") {
          // Climate Crisis: YEAR (1979..2040)
          let targetYear = 1979 + normX * 61;
          if (hovered) targetYear = 2010 + localX * 30;

          st.year += (targetYear - st.year) * lerpFactor;
          if (Math.abs(targetYear - st.year) > 0.1) needsMoreFrames = true;

          el.style.fontVariationSettings = `'YEAR' ${Math.round(st.year)}`;
        } else {
          // Genérico para cualquier otra fuente variable (wght 300..800, wdth 85..120)
          let targetWght = 400 + normX * 350;
          let targetWdth = 90 + normY * 25;

          if (hovered) {
            targetWght = 700 + localX * 100;
            targetWdth = 115 + localY * 15;
          }

          st.wght += (targetWght - st.wght) * lerpFactor;
          st.wdth += (targetWdth - st.wdth) * lerpFactor;

          if (Math.abs(targetWght - st.wght) > 0.2 || Math.abs(targetWdth - st.wdth) > 0.1) {
            needsMoreFrames = true;
          }

          el.style.fontVariationSettings = `'wght' ${st.wght.toFixed(0)}, 'wdth' ${st.wdth.toFixed(
            0
          )}`;
        }
      }

      if (needsMoreFrames) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const scheduleTick = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (e) => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      clientX = e.clientX;
      clientY = e.clientY;
      normX = Math.max(0, Math.min(1, e.clientX / vw));
      normY = Math.max(0, Math.min(1, e.clientY / vh));
      scheduleTick();
    };

    const handleTouchMove = (e) => {
      if (!e.touches || e.touches.length === 0) return;
      const t = e.touches[0];
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      clientX = t.clientX;
      clientY = t.clientY;
      normX = Math.max(0, Math.min(1, t.clientX / vw));
      normY = Math.max(0, Math.min(1, t.clientY / vh));
      scheduleTick();
    };

    const handleHoverChange = () => {
      scheduleTick();
    };

    // Inicialización y observación de mutaciones DOM
    scheduleTick();

    const observer = new MutationObserver(() => {
      scheduleTick();
    });

    try {
      observer.observe(document.body, { childList: true, subtree: true });
    } catch {}

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    document.addEventListener("mouseover", handleHoverChange, { passive: true });
    document.addEventListener("mouseout", handleHoverChange, { passive: true });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      observer.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("mouseover", handleHoverChange);
      document.removeEventListener("mouseout", handleHoverChange);
    };
  }, []);

  return null;
}
