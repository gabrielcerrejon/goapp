"use client";

import React, { useRef, useState, useEffect, useMemo, useCallback } from "react";
import { getFont, getFontCssFamily, loadFont } from "@/src/fonts/registry";

/**
 * AnimatedText
 * Módulo de Efectos de Texto Reactivos (CSS + JS Nativo, sin Three.js)
 * 
 * Efectos:
 * 1. reveal: Aparición escalonada con perspectiva 3D, blur y stagger.
 * 2. wave: Onda sinusoidal fluida letra a letra en Y/Z vía requestAnimationFrame.
 * 3. tilt: Inclinación 3D orientada hacia el cursor con lerp 0.06 y perspective 900px.
 * 4. squash: Compresión táctil al pulsar con simulación física de muelle (spring bounce) y variación tipográfica.
 * 5. ring: Anillo 3D tipo toroide plano giratorio con opacidad en profundidad.
 * 6. variable-axes: Modulación reactiva y fluida de ejes variables (wdth, wght, ital, SOFT, WONK, YEAR),
 *    con inercia amortiguada de alta gama (lerp 0.06 ambiente / 0.12 hover) inspirada en CoruxWeb.
 */
export default function AnimatedText({
  text = "",
  effect = "none",
  intensity = 1,
  isPaused = false,
  className = "",
  style = {},
  as: Component = "span",
  fontId = null,
  ...props
}) {
  const containerRef = useRef(null);
  const rafIdRef = useRef(null);
  const pointerPosRef = useRef({ localX: 0.5, localY: 0.5, normX: 0.5, normY: 0.35 });
  const [isVisible, setIsVisible] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [squashProgress, setSquashProgress] = useState(0); // 0 (reposo) a 1 (aplastado)
  const [mousePos, setMousePos] = useState({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const [waveOffset, setWaveOffset] = useState(0);
  const [variableFontSettings, setVariableFontSettings] = useState("");
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Detección de la fuente en el registro
  const resolvedFont = useMemo(() => {
    if (!fontId) return null;
    return getFont(fontId);
  }, [fontId]);

  // Carga perezosa de la fuente si se especifica fontId
  useEffect(() => {
    if (resolvedFont && typeof window !== "undefined") {
      loadFont(resolvedFont.id);
    }
  }, [resolvedFont]);

  // Detección de preferencia de movimiento reducido
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const handler = (e) => setPrefersReducedMotion(e.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, []);

  // IntersectionObserver para cancelar requestAnimationFrame cuando el elemento sale de pantalla
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05, rootMargin: "80px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Si el texto supera ~40 caracteres, dividir por palabras en lugar de letras para evitar sobrecarga del DOM
  const splitByWords = text.length > 40;

  const items = useMemo(() => {
    if (!text) return [];
    if (splitByWords) {
      return text.split(/(\s+)/).map((word, idx) => ({
        key: `word-${idx}`,
        char: word,
        isSpace: /^\s+$/.test(word),
        index: idx,
      }));
    }
    return text.split("").map((ch, idx) => ({
      key: `char-${idx}`,
      char: ch === " " ? "\u00A0" : ch,
      isSpace: ch === " ",
      index: idx,
    }));
  }, [text, splitByWords]);

  // ==========================================
  // EFECTO 2: ONDA SINUSOIDAL (WAVE) VÍA RAF
  // ==========================================
  useEffect(() => {
    if (effect !== "wave" || !isVisible || isPaused || prefersReducedMotion) {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      return;
    }

    let start = performance.now();
    const loop = (time) => {
      const elapsed = (time - start) / 1000;
      setWaveOffset(elapsed * 3.5 * Number(intensity || 1));
      rafIdRef.current = requestAnimationFrame(loop);
    };
    rafIdRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [effect, isVisible, isPaused, intensity, prefersReducedMotion]);

  // ==========================================
  // ESCUCHA GLOBAL DE PUNTERO (RATÓN) Y TOQUES (MÓVIL / TABLET)
  // ==========================================
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion) return;

    const handlePointer = (clientX, clientY) => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const normX = Math.max(0, Math.min(1, clientX / vw));
      const normY = Math.max(0, Math.min(1, clientY / vh));

      let localX = normX;
      let localY = normY;
      let hovered = false;

      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          hovered = true;
          localX = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
          localY = Math.max(0, Math.min(1, (clientY - rect.top) / (rect.height || 1)));
        }
      }

      pointerPosRef.current = { localX, localY, normX, normY };
      setIsHovered(hovered);

      if (effect === "tilt") {
        const relX = hovered ? localX - 0.5 : (normX - 0.5) * 0.7;
        const relY = hovered ? localY - 0.5 : (normY - 0.5) * 0.7;
        setMousePos((prev) => ({
          ...prev,
          targetX: relX * 14 * Number(intensity || 1),
          targetY: relY * -14 * Number(intensity || 1),
        }));
      }
    };

    const onPointerMove = (e) => handlePointer(e.clientX, e.clientY);
    const onTouchMove = (e) => {
      if (e.touches && e.touches[0]) {
        handlePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [effect, intensity, prefersReducedMotion]);

  // ==========================================
  // EFECTO 3: INCLINACIÓN 3D AL CURSOR (TILT)
  // ==========================================
  const handleMouseMove = useCallback((e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;

    // Normalizado local [0, 1] para variación tipográfica
    const localX = Math.max(0, Math.min(1, (e.clientX - rect.left) / w));
    const localY = Math.max(0, Math.min(1, (e.clientY - rect.top) / h));
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const normX = Math.max(0, Math.min(1, e.clientX / vw));
    const normY = Math.max(0, Math.min(1, e.clientY / vh));
    pointerPosRef.current = { localX, localY, normX, normY };

    if (effect === "tilt" && !prefersReducedMotion) {
      const relX = localX - 0.5;
      const relY = localY - 0.5;
      setMousePos((prev) => ({
        ...prev,
        targetX: relX * 14 * Number(intensity || 1), // Máx ~14 deg
        targetY: relY * -14 * Number(intensity || 1),
      }));
    }
  }, [effect, intensity, prefersReducedMotion]);

  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    pointerPosRef.current = { localX: 0.5, localY: 0.5 };
    if (effect === "tilt") {
      setMousePos((prev) => ({ ...prev, targetX: 0, targetY: 0 }));
    }
  }, [effect]);

  // Lerp suave (0.06) para el tilt
  useEffect(() => {
    if (effect !== "tilt" || !isVisible || isPaused || prefersReducedMotion) return;
    let animId;
    const lerpLoop = () => {
      setMousePos((prev) => {
        const nextX = prev.x + (prev.targetX - prev.x) * 0.06;
        const nextY = prev.y + (prev.targetY - prev.y) * 0.06;
        return { ...prev, x: nextX, y: nextY };
      });
      animId = requestAnimationFrame(lerpLoop);
    };
    animId = requestAnimationFrame(lerpLoop);
    return () => cancelAnimationFrame(animId);
  }, [effect, isVisible, isPaused, prefersReducedMotion]);

  // ==========================================
  // EFECTO 4: APLASTAR AL PULSAR (SQUASH SPRING)
  // ==========================================
  useEffect(() => {
    if (effect !== "squash" || prefersReducedMotion) return;
    let animId;
    let velocity = 0;
    let current = squashProgress;
    const target = isPressed ? 1 : 0;
    const k = 0.22; // rigidez del muelle
    const d = 0.72; // amortiguación

    const springLoop = () => {
      const force = (target - current) * k;
      velocity = (velocity + force) * d;
      current += velocity;
      setSquashProgress(current);

      if (Math.abs(target - current) > 0.001 || Math.abs(velocity) > 0.001) {
        animId = requestAnimationFrame(springLoop);
      } else {
        setSquashProgress(target);
      }
    };

    animId = requestAnimationFrame(springLoop);
    return () => cancelAnimationFrame(animId);
  }, [isPressed, effect, prefersReducedMotion]);

  // =========================================================================
  // EFECTO 6: EJES VARIABLES ANIMADOS Y REACTIVOS (ESTILO CORUXWEB PLAYGROUND)
  // =========================================================================
  useEffect(() => {
    if (effect !== "variable-axes" || !isVisible || isPaused || prefersReducedMotion) return;

    let start = performance.now();
    let animId;
    const fontSlug = (resolvedFont?.id || fontId || "").toLowerCase();

    // Estado reactivo con interpolación amortiguada (lerp)
    const st = {
      wdth: 105,
      ital: 0.1,
      wght: 640,
      soft: 0,
      wonk: 0,
      year: 2000,
    };

    const loop = (time) => {
      const elapsed = (time - start) / 1000;
      const speed = Number(intensity || 1);
      const lerpFactor = isHovered ? 0.12 : 0.06;
      const { localX = 0.5, localY = 0.5, normX = 0.5, normY = 0.35 } = pointerPosRef.current;

      let settingsStr = "";

      // 1. Compressa VF (Calibración exacta de CoruxWeb: wdth 90->120/145, ital 0.0->0.22/0.50, wght 600->750)
      if (fontSlug.includes("compressa")) {
        let targetWdth;
        let targetItal;
        let targetWght;

        if (isHovered) {
          targetWdth = 125 + localX * 20;
          targetItal = 0.25 + (1 - localY) * 0.25;
          targetWght = 680 + localX * 70;
        } else {
          // Reactivo en tiempo real al movimiento del cursor o toques táctiles en pantalla
          targetWdth = 90 + normX * 30;
          targetItal = normY * 0.22;
          targetWght = 600 + normX * 80;
        }

        st.wdth += (targetWdth - st.wdth) * lerpFactor;
        st.ital += (targetItal - st.ital) * lerpFactor;
        st.wght += (targetWght - st.wght) * lerpFactor;

        settingsStr = `'wght' ${st.wght.toFixed(1)}, 'wdth' ${st.wdth.toFixed(1)}, 'ital' ${st.ital.toFixed(3)}`;
      }
      // 2. Fraunces (Ejes SOFT 0..100, WONK 0..1, wght 300..800, opsz 18..90)
      else if (fontSlug.includes("fraunces")) {
        let targetSoft;
        let targetWonk;
        let targetWght;

        if (isHovered) {
          targetSoft = localX * 100;
          targetWonk = localY;
          targetWght = 700 + localX * 200;
        } else {
          targetSoft = normX * 100;
          targetWonk = normY > 0.5 ? 1 : 0;
          targetWght = 350 + normX * 400;
        }

        st.soft += (targetSoft - st.soft) * lerpFactor;
        st.wonk += (targetWonk - st.wonk) * lerpFactor;
        st.wght += (targetWght - st.wght) * lerpFactor;

        settingsStr = `'SOFT' ${st.soft.toFixed(1)}, 'WONK' ${st.wonk.toFixed(2)}, 'wght' ${st.wght.toFixed(1)}`;
      }
      // 3. Anybody / Bricolage Grotesque (Ejes wdth 75..125, wght 300..800)
      else if (fontSlug.includes("anybody") || fontSlug.includes("bricolage")) {
        let targetWdth;
        let targetWght;

        if (isHovered) {
          targetWdth = 120 + localX * 25;
          targetWght = 650 + localY * 150;
        } else {
          targetWdth = 75 + normX * 50;
          targetWght = 300 + normY * 500;
        }

        st.wdth += (targetWdth - st.wdth) * lerpFactor;
        st.wght += (targetWght - st.wght) * lerpFactor;

        settingsStr = `'wdth' ${st.wdth.toFixed(1)}, 'wght' ${st.wght.toFixed(1)}`;
      }
      // 4. Climate Crisis (Eje YEAR 1979..2040)
      else if (fontSlug.includes("climate")) {
        let targetYear;
        if (isHovered) {
          targetYear = 2010 + localX * 30;
        } else {
          targetYear = 1979 + normX * 61;
        }
        st.year += (targetYear - st.year) * lerpFactor;
        settingsStr = `'YEAR' ${st.year.toFixed(0)}`;
      }
      // 5. Genérico variable (Eje wght 300..800, wdth 85..120)
      else {
        let targetWght;
        let targetWdth;
        if (isHovered) {
          targetWght = 700 + localX * 100;
          targetWdth = 115 + localY * 15;
        } else {
          targetWght = 350 + normX * 450;
          targetWdth = 90 + normY * 25;
        }
        st.wght += (targetWght - st.wght) * lerpFactor;
        st.wdth += (targetWdth - st.wdth) * lerpFactor;
        settingsStr = `'wght' ${st.wght.toFixed(1)}, 'wdth' ${st.wdth.toFixed(1)}`;
      }

      setVariableFontSettings(settingsStr);
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [effect, isVisible, isPaused, intensity, isHovered, fontId, resolvedFont, prefersReducedMotion]);

  // Si no hay efecto o el usuario prefiere movimiento reducido, renderizar estándar accesible
  if (effect === "none" || prefersReducedMotion || !text) {
    const fallbackStyle = { ...style };
    if (resolvedFont && !fallbackStyle.fontFamily) {
      fallbackStyle.fontFamily = getFontCssFamily(resolvedFont);
    }
    return (
      <Component ref={containerRef} className={className} style={fallbackStyle} {...props}>
        {text}
      </Component>
    );
  }

  // Estilo contenedor principal según el efecto
  const getContainerStyle = () => {
    const base = { ...style };
    if (resolvedFont && !base.fontFamily) {
      base.fontFamily = getFontCssFamily(resolvedFont);
    }

    if (effect === "tilt") {
      base.perspective = "900px";
      base.display = "inline-block";
      base.transform = `perspective(900px) rotateX(${mousePos.y.toFixed(2)}deg) rotateY(${mousePos.x.toFixed(2)}deg)`;
      base.transformStyle = "preserve-3d";
      base.willChange = "transform";
    }
    if (effect === "ring") {
      base.perspective = "1000px";
      base.transformStyle = "preserve-3d";
      base.display = "inline-flex";
      base.alignItems = "center";
      base.justifyContent = "center";
    }
    if (effect === "variable-axes" && variableFontSettings) {
      base.fontVariationSettings = variableFontSettings;
    }
    return base;
  };

  // Renderizado específico según el efecto
  return (
    <Component
      ref={containerRef}
      className={`animated-text-container select-none ${className}`}
      style={getContainerStyle()}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseDown={() => setIsPressed(true)}
      onMouseUp={() => setIsPressed(false)}
      onTouchStart={() => setIsPressed(true)}
      onTouchEnd={() => setIsPressed(false)}
      role="text"
      aria-label={text}
      {...props}
    >
      <style>{`
        @keyframes staggeredReveal {
          0% {
            opacity: 0;
            transform: translateY(0.4em) rotateX(-60deg);
            filter: blur(8px);
          }
          100% {
            opacity: 1;
            transform: translateY(0) rotateX(0deg);
            filter: blur(0px);
          }
        }
        @keyframes ringSpin {
          from { transform: perspective(1000px) rotateX(14deg) rotateY(0deg); }
          to { transform: perspective(1000px) rotateX(14deg) rotateY(360deg); }
        }
      `}</style>

      {/* EFECTO 5: ANILLO 3D TIPO TOROIDE PLANO */}
      {effect === "ring" ? (
        <span
          className="relative inline-block preserve-3d"
          style={{
            transformStyle: "preserve-3d",
            animation: isPaused ? "none" : `ringSpin ${Math.max(16 / (intensity || 1), 6)}s linear infinite`,
            transform: "perspective(1000px) rotateX(14deg)",
            willChange: "transform",
          }}
          aria-hidden="true"
        >
          {items.map((item, idx) => {
            const count = items.length;
            const angle = (idx * 360) / count;
            const radius = Math.max(count * 9, 85);
            return (
              <span
                key={item.key}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 backface-visible transition-opacity"
                style={{
                  transform: `rotateY(${angle}deg) translateZ(${radius}px)`,
                  transformStyle: "preserve-3d",
                  opacity: 0.95,
                }}
              >
                {item.char}
              </span>
            );
          })}
        </span>
      ) : (
        /* RESTO DE EFECTOS: LETRA A LETRA / PALABRA A PALABRA */
        items.map((item, idx) => {
          let itemStyle = {
            display: "inline-block",
            transformOrigin: "50% 100%",
            willChange: "transform, opacity",
          };

          // 1. APARICIÓN ESCALONADA (REVEAL)
          if (effect === "reveal") {
            itemStyle = {
              ...itemStyle,
              animation: `staggeredReveal 0.9s cubic-bezier(0.22, 1, 0.36, 1) forwards`,
              animationDelay: `calc(${idx} * 45ms)`,
              opacity: 0,
            };
          }

          // 2. ONDA SINUSOIDAL (WAVE)
          else if (effect === "wave") {
            const phase = waveOffset - idx * 0.45;
            const yOffset = Math.sin(phase) * 6 * Number(intensity || 1);
            const zOffset = Math.cos(phase) * 24 * Number(intensity || 1);
            itemStyle = {
              ...itemStyle,
              transform: `translateY(${yOffset.toFixed(2)}px) translateZ(${zOffset.toFixed(2)}px)`,
            };
          }

          // 4. APLASTAR AL PULSAR (SQUASH CON REBOTE)
          else if (effect === "squash") {
            const scaleY = 1 - squashProgress * 0.35 * Number(intensity || 1);
            const scaleX = 1 + squashProgress * 0.28 * Number(intensity || 1);
            itemStyle = {
              ...itemStyle,
              transform: `scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
            };

            const fontSlug = (resolvedFont?.id || fontId || "").toLowerCase();
            // Si es variable, sube wght, wdth o ital dinámicamente según la fuente
            if (fontSlug.includes("compressa")) {
              const wdthVal = 100 + squashProgress * 45;
              const wghtVal = 640 + squashProgress * 110;
              const italVal = 0.1 + squashProgress * 0.3;
              itemStyle.fontVariationSettings = `'wght' ${wghtVal}, 'wdth' ${wdthVal}, 'ital' ${italVal}`;
            } else if (fontSlug.includes("anybody") || fontSlug.includes("bricolage")) {
              const wdthVal = 100 + squashProgress * 30;
              itemStyle.fontVariationSettings = `'wdth' ${wdthVal}`;
            } else if (fontSlug.includes("fraunces")) {
              const softVal = squashProgress * 100;
              const wghtVal = 400 + squashProgress * 300;
              itemStyle.fontVariationSettings = `'SOFT' ${softVal}, 'wght' ${wghtVal}`;
            } else {
              const wghtVal = 400 + squashProgress * 300;
              itemStyle.fontVariationSettings = `'wght' ${wghtVal}`;
            }
          }

          // 6. EJES VARIABLES ANIMADOS
          else if (effect === "variable-axes") {
            if (variableFontSettings) {
              itemStyle.fontVariationSettings = variableFontSettings;
            }
          }

          return (
            <span key={item.key} style={itemStyle} aria-hidden="true">
              {item.char}
            </span>
          );
        })
      )}
    </Component>
  );
}
