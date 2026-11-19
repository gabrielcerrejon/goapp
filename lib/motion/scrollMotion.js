"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { getDevicePerformanceTier } from "./performance";

// Ensure GSAP ScrollTrigger plugin is registered once
if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * Custom React hook for attaching subtle GSAP ScrollTrigger animations
 * to section or element containers, conforming to Apple & GreenSock guidelines:
 * - Hardware-accelerated transforms and opacity only (no layout thrashing).
 * - Full respects prefers-reduced-motion.
 * - Automatic cleanup via gsap.context() on unmount.
 * 
 * @param {string} animationType - 'none' | 'fade-up' | 'subtle-scale' | 'parallax-slow'
 * @param {boolean} disabled - Whether animation is disabled (e.g. during canvas drag-drop)
 * @returns {React.RefObject} ref to attach to the animated root DOM node
 */
export function useScrollMotion(animationType = "none", disabled = false) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (disabled || !animationType || animationType === "none" || typeof window === "undefined") {
      return;
    }

    const element = containerRef.current;
    if (!element) return;

    // Detect if inside any simulator viewport
    const isSimulator = Boolean(
      window.__ANTIGRAVITY_SIMULATOR__ ||
      element.closest("[data-simulator='true']") ||
      element.closest(".builder-mobile-canvas")
    );

    if (isSimulator) {
      gsap.set(element, { clearProps: "opacity,transform,scale,x,y", opacity: 1, y: 0, scale: 1 });
      return;
    }

    // Check prefers-reduced-motion and potato/low-tier devices
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isLowTier = getDevicePerformanceTier() === "low";
    if (prefersReducedMotion || isLowTier) {
      gsap.set(element, { clearProps: "opacity,transform,scale,x,y", opacity: 1, y: 0, scale: 1 });
      return;
    }

    const ctx = gsap.context(() => {
      switch (animationType) {
        case "subtle":
        case "fade-up": {
          gsap.fromTo(
            element,
            {
              opacity: 0,
              y: 16,
            },
            {
              opacity: 1,
              y: 0,
              duration: 0.65,
              ease: "power2.out",
              scrollTrigger: {
                trigger: element,
                start: "top 90%",
                toggleActions: "play none none reverse",
                once: false,
              },
            }
          );
          break;
        }

        case "tactile":
        case "subtle-scale": {
          gsap.fromTo(
            element,
            {
              opacity: 0,
              scale: 0.985,
              y: 8,
            },
            {
              opacity: 1,
              scale: 1,
              y: 0,
              duration: 0.6,
              ease: "cubic-bezier(0.32, 0.72, 0, 1)",
              scrollTrigger: {
                trigger: element,
                start: "top 88%",
                toggleActions: "play none none reverse",
                once: false,
              },
            }
          );
          break;
        }

        case "parallax-slow": {
          gsap.fromTo(
            element,
            {
              y: -12,
            },
            {
              y: 12,
              ease: "none",
              scrollTrigger: {
                trigger: element,
                start: "top bottom",
                end: "bottom top",
                scrub: 1,
              },
            }
          );
          break;
        }

        default:
          break;
      }
    }, containerRef);

    return () => {
      ctx.revert();
    };
  }, [animationType, disabled]);

  return containerRef;
}
