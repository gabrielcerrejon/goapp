"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePathname } from "next/navigation";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export default function SmoothScroll({ children }) {
  const pathname = usePathname();
  const lenisRef = useRef(null);
  const isAdmin = pathname?.includes('/admin');
  const isHome = !pathname || pathname === '/' || /^\/(es-ES|en-US|fr-FR)\/?$/.test(pathname);
  const shouldDisableLenis = isAdmin || isHome;

  useEffect(() => {
    // Si estamos en admin o en la portada con scroll de secciones fijas, no activar Lenis
    if (shouldDisableLenis) {
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
      return;
    }

    // 1. Respetar prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    try {
      // 2. Inicializar Lenis con inercia sedosa y respuesta elástica
      const lenis = new Lenis({
        duration: 1.35,
        lerp: 0.08,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // Easing suave tipo Apple
        direction: 'vertical',
        gestureDirection: 'vertical',
        smooth: true,
        mouseMultiplier: 0.95,
        smoothTouch: false,
        touchMultiplier: 1.8,
        infinite: false,
        autoRaf: false, // Controlado exclusivamente por el ticker de GSAP
      });
      lenisRef.current = lenis;

      // 3. Sincronizar Lenis con ScrollTrigger
      lenis.on('scroll', ScrollTrigger.update);

      // 4. Integrar el requestAnimationFrame de Lenis dentro del ticker global de GSAP
      const tick = (time) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(tick);
      
      // Compensar caídas de frames suavemente en equipos de bajos recursos
      gsap.ticker.lagSmoothing(500, 33);

      // 5. Limpieza al desmontar o cambiar a admin
      return () => {
        try {
          lenis.off('scroll', ScrollTrigger.update);
          gsap.ticker.remove(tick);
          lenis.destroy();
          lenisRef.current = null;
        } catch (_) {}
      };
    } catch (e) {
      console.warn("SmoothScroll initialization notice:", e);
      return () => {};
    }
  }, [shouldDisableLenis]);

  // 6. Refrescar GSAP y Lenis cuando cambia la ruta dentro del storefront
  useEffect(() => {
    if (shouldDisableLenis) return;

    const savedScrollY = typeof window !== 'undefined' ? sessionStorage.getItem('post_login_scroll_y') : null;

    if (savedScrollY !== null && !isNaN(Number(savedScrollY))) {
      sessionStorage.removeItem('post_login_scroll_y');
      const targetY = Number(savedScrollY);

      // Esperar a que el layout y los componentes rendericen su altura
      const timer = setTimeout(() => {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(targetY, { immediate: false, duration: 0.9 });
        } else {
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        }
        ScrollTrigger.refresh();
      }, 180);

      return () => clearTimeout(timer);
    } else if (lenisRef.current) {
      // Forzar el scroll al inicio inmediatamente en navegaciones estándar
      lenisRef.current.scrollTo(0, { immediate: true });
      
      const timer = setTimeout(() => {
        ScrollTrigger.refresh();
      }, 150);
      
      return () => clearTimeout(timer);
    }
  }, [pathname, isAdmin]);

  return <>{children}</>;
}
