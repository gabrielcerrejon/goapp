"use client";

import React, { useRef, useState, useEffect } from "react";
import * as THREE from "three";
import { useAdaptivePerformance, useVisibilityObserver } from "@/lib/motion/performance";

export default function VantaBackground({ 
  effect = 'halo', 
  options = {}, 
  className = "", 
  children 
}) {
  const containerRef = useRef(null);
  const vantaRef = useRef(null);
  const [vantaEffect, setVantaEffect] = useState(null);
  const [isVantaLoaded, setIsVantaLoaded] = useState(false);
  const [mouseShift, setMouseShift] = useState({ x: 0, y: 0 });
  const { isLowTier, pixelRatioCap, vantaScale, hasWebGL } = useAdaptivePerformance();
  const isVisible = useVisibilityObserver(containerRef, { rootMargin: "180px" });

  const bgColorHex = options.backgroundColor 
    ? (typeof options.backgroundColor === 'number' 
        ? '#' + options.backgroundColor.toString(16).padStart(6, '0') 
        : options.backgroundColor)
    : '#0a0a0a';

  // Movimiento reactivo interactivo del halo CSS nativo para PCs patata
  const handleMouseMove = (e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setMouseShift({ x: relX * 30, y: relY * 30 });
  };

  const handleMouseLeave = () => {
    setMouseShift({ x: 0, y: 0 });
  };

  useEffect(() => {
    // Si no hay WebGL disponible o estamos en un PC patata extremo sin soporte, usar directamente el halo CSS
    if (!hasWebGL || !vantaRef.current) return;

    // Si el usuario tiene reduced-motion en Windows, no forzar shader de alta computación
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    let VANTA;
    let instance = null;
    let isCancelled = false;

    try {
      // 2. Importación dinámica para evitar errores de SSR / WebGL en servidor
      if (effect === 'halo') {
        VANTA = require('vanta/dist/vanta.halo.min');
      } else if (effect === 'fog') {
        VANTA = require('vanta/dist/vanta.fog.min');
      } else if (effect === 'net') {
        VANTA = require('vanta/dist/vanta.net.min');
      } else {
        // Fallback
        VANTA = require('vanta/dist/vanta.halo.min');
      }

      const effectInstance = VANTA.default || VANTA;

      // 3. Inicialización adaptativa con escala optimizada para GPU
      const effectiveScale = options.scale || vantaScale;
      const effectiveScaleMobile = options.scaleMobile || (isLowTier ? 3.0 : 2.0);
      instance = effectInstance({
        el: vantaRef.current,
        THREE,
        mouseControls: true,
        touchControls: true,
        gyroControls: false,
        minHeight: 200.00,
        minWidth: 200.00,
        ...options,
        scale: effectiveScale,
        scaleMobile: effectiveScaleMobile,
      });

      // 3.1. Limitar Device Pixel Ratio para evitar sobrecarga de shaders 4K en GPUs integradas
      if (instance?.renderer) {
        const currentDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const targetDpr = Math.min(currentDpr, pixelRatioCap);
        instance.renderer.setPixelRatio(targetDpr);
      }

      // 3.2. Ajuste de Halo: Estela y halo exclusivamente en tonos verdes y azul verdoso
      if (effect === 'halo' && instance?.scene) {
        const mesh = instance.scene.children?.[0];
        if (mesh?.material && typeof mesh.material.fragmentShader === 'string') {
          let customShader = mesh.material.fragmentShader;

          // Reemplazar la función arcoíris j2hue por oscilación armónica verde esmeralda y teal / azul verdoso
          customShader = customShader.replace(
            /vec4 j2hue\(float c\)[\s\S]*?\{[\s\S]*?\}/,
            `vec4 j2hue(float c) {
  float t = 0.5 + 0.5 * cos(6.28318 * c);
  float r = 0.02 + 0.02 * t;
  float g = 0.92 + 0.08 * (1.0 - t * 0.25);
  float b = 0.20 + 0.50 * t;
  return vec4(r, g, b, 1.0);
}`
          );

          // Ajustar el cálculo de color para aplicar el espectro verde/azul verdoso
          customShader = customShader.replace(
            /vec4 rainbow = sqrt\(j2hue\(cos\(rainbowInput\)\)\) \+ vec4\(baseColor,0\) - 1\.0 \+ brightness;/,
            `vec4 greenTeal = j2hue(cos(rainbowInput));
  vec4 rainbow = greenTeal * brightness + vec4(baseColor, 0.0) * 0.25;`
          );

          // Blindar la estela (feedback buffer) para mantenerla exclusivamente en verdes y azul verdoso
          customShader = customShader.replace(
            `mixedColor = (mixedColor - fadeAmt) * .995;`,
            `mixedColor = (mixedColor - fadeAmt) * .995;
  mixedColor.r = min(mixedColor.r, mixedColor.g * 0.08);
  mixedColor.b = min(mixedColor.b, mixedColor.g * 0.65);`
          );

          mesh.material.fragmentShader = customShader;
          mesh.material.needsUpdate = true;
        }
      }
      
      if (!isCancelled) {
        setVantaEffect(instance);
        setIsVantaLoaded(true);
      }

    } catch (error) {
      console.warn("Vanta WebGL no pudo iniciarse (equipo sin aceleración o WebGL bloqueado), usando Halo nativo CSS:", error);
      setIsVantaLoaded(false);
    }

    return () => {
      isCancelled = true;
      if (instance) {
        try {
          if (instance.req) {
            window.cancelAnimationFrame(instance.req);
            instance.req = null;
          }
          instance.destroy();
        } catch (e) {
          console.warn("Error destroying vanta effect:", e);
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effect, isLowTier, pixelRatioCap, vantaScale, hasWebGL]);

  // 4. Pausar la animación cuando está fuera del viewport (0% GPU/CPU cuando el usuario hace scroll)
  useEffect(() => {
    if (!vantaEffect) return;

    if (!isVisible) {
      if (vantaEffect.req) {
        window.cancelAnimationFrame(vantaEffect.req);
        vantaEffect.req = null;
      }
    } else {
      if (!vantaEffect.req && typeof vantaEffect.animationLoop === "function") {
        vantaEffect.animationLoop();
      }
    }
  }, [isVisible, vantaEffect]);

  return (
    <div 
      ref={containerRef} 
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ backgroundColor: bgColorHex }}
      className={`relative w-full overflow-hidden ${className}`}
    >
      {/* 1. Halo Nativo Ultra-Resiliente (Carga en 0ms exactos, 0% CPU, 100% garantizado en ordenadores patata) */}
      <div 
        className={`absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 transition-opacity duration-700 ${
          isVantaLoaded ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
        style={{
          transform: `translate3d(${mouseShift.x}px, ${mouseShift.y}px, 0)`,
          transition: "transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.7s ease",
        }}
        aria-hidden="true"
      >
        <div className="relative w-[320px] sm:w-[460px] md:w-[600px] h-[320px] sm:h-[460px] md:h-[600px] flex items-center justify-center">
          {/* Resplandor exterior esmeralda / aura ambiental */}
          <div 
            className="absolute inset-0 rounded-full animate-vaxur-halo-pulse"
            style={{
              background: "radial-gradient(circle at center, rgba(16, 185, 129, 0.35) 0%, rgba(20, 184, 166, 0.22) 40%, rgba(5, 150, 105, 0.08) 65%, transparent 75%)",
              filter: isLowTier ? "none" : "blur(16px)",
            }}
          />
          {/* Anillo orbital cromático principal */}
          <div 
            className="absolute w-[82%] h-[82%] rounded-full animate-vaxur-halo-spin border-[14px] sm:border-[24px] md:border-[30px]"
            style={{
              borderTopColor: "rgba(52, 211, 153, 0.95)",
              borderRightColor: "rgba(20, 184, 166, 0.8)",
              borderBottomColor: "rgba(16, 185, 129, 0.9)",
              borderLeftColor: "rgba(5, 150, 105, 0.75)",
              boxShadow: "0 0 50px rgba(16, 185, 129, 0.55), inset 0 0 35px rgba(20, 184, 166, 0.35)",
              filter: isLowTier ? "none" : "blur(4px)",
            }}
          />
          {/* Anillo armónico secundario contrarotatorio */}
          <div 
            className="absolute w-[68%] h-[68%] rounded-full animate-vaxur-halo-reverse-spin border-[8px] sm:border-[14px] md:border-[18px]"
            style={{
              borderTopColor: "rgba(20, 184, 166, 0.85)",
              borderRightColor: "rgba(52, 211, 153, 0.65)",
              borderBottomColor: "rgba(16, 185, 129, 0.8)",
              borderLeftColor: "rgba(5, 150, 105, 0.5)",
              boxShadow: "0 0 35px rgba(52, 211, 153, 0.45), inset 0 0 25px rgba(16, 185, 129, 0.25)",
            }}
          />
          {/* Núcleo central brillante reactivo */}
          <div 
            className="absolute w-[44%] h-[44%] rounded-full animate-vaxur-halo-breathe"
            style={{
              background: "radial-gradient(circle at center, rgba(52, 211, 153, 0.55) 0%, rgba(16, 185, 129, 0.28) 45%, transparent 70%)",
              boxShadow: "0 0 45px rgba(52, 211, 153, 0.45)",
            }}
          />
        </div>
      </div>

      {/* 2. Canvas de Vanta WebGL (solo si WebGL se inicializa exitosamente) */}
      <div 
        ref={vantaRef} 
        className={`absolute inset-0 z-0 transition-opacity duration-700 ${
          isVantaLoaded ? "opacity-100" : "opacity-0"
        }`} 
      />

      {/* 3. Contenedor del contenido superpuesto, asegurando z-index */}
      <div className="relative z-10 w-full h-full">
        {children}
      </div>
    </div>
  );
}
