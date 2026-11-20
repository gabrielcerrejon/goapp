"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import useI18n from "@/hooks/useI18n";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollToPlugin);
}

const SECTION_LABELS = {
  "es-ES": [
    { id: "hero", label: "01 Inicio", short: "Inicio" },
    { id: "sec_ygt_dashboard", label: "02 Niveles", short: "Niveles" },
    { id: "como-funciona", label: "03 Pilares", short: "Pilares" },
    { id: "sec_ygt_cta", label: "04 Comenzar", short: "Comenzar" },
    { id: "sec_footer", label: "05 Info", short: "Info" },
  ],
  "en-US": [
    { id: "hero", label: "01 Home", short: "Home" },
    { id: "sec_ygt_dashboard", label: "02 Levels", short: "Levels" },
    { id: "como-funciona", label: "03 Pillars", short: "Pillars" },
    { id: "sec_ygt_cta", label: "04 Start", short: "Start" },
    { id: "sec_footer", label: "05 Info", short: "Info" },
  ],
  "fr-FR": [
    { id: "hero", label: "01 Accueil", short: "Accueil" },
    { id: "sec_ygt_dashboard", label: "02 Niveaux", short: "Niveaux" },
    { id: "como-funciona", label: "03 Piliers", short: "Piliers" },
    { id: "sec_ygt_cta", label: "04 Commencer", short: "Commencer" },
    { id: "sec_footer", label: "05 Info", short: "Info" },
  ],
};

export default function SectionSnapScroll({ isEditMode = false }) {
  const { locale } = useI18n();
  const [activeIndex, setActiveIndex] = useState(0);
  const [sectionsList, setSectionsList] = useState([]);
  const isAnimatingRef = useRef(false);
  const activeIndexRef = useRef(0);
  const lastTransitionTimeRef = useRef(0);
  const touchStartYRef = useRef(0);
  const touchStartXRef = useRef(0);

  const labels = SECTION_LABELS[locale] || SECTION_LABELS["es-ES"];

  // Query DOM sections (filtering out nested duplicates)
  const getSections = useCallback(() => {
    if (typeof document === "undefined") return [];
    
    // Explicit canonical target elements
    const explicitList = [
      document.getElementById("sec_ygt_hero") || document.getElementById("hero"),
      document.getElementById("sec_ygt_dashboard"),
      document.getElementById("sec_ygt_pillars") || document.getElementById("como-funciona"),
      document.getElementById("sec_ygt_cta"),
      document.getElementById("sec_footer") || document.querySelector("footer"),
    ].filter(Boolean);

    if (explicitList.length >= 4) return explicitList;

    const all = Array.from(
      document.querySelectorAll("[data-snap-section='true'], .scroll-snap-section")
    );
    // Filter out nested descendants so each section is an independent top-level slide
    return all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
  }, []);

  const getElementDocTop = (el) => {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return rect.top + window.scrollY;
  };

  const goToSection = useCallback(
    (targetIndex) => {
      const sections = getSections();
      if (!sections.length) return;

      const clampedIndex = Math.max(0, Math.min(sections.length - 1, targetIndex));
      if (isAnimatingRef.current && activeIndexRef.current === clampedIndex) return;

      isAnimatingRef.current = true;
      activeIndexRef.current = clampedIndex;
      setActiveIndex(clampedIndex);
      lastTransitionTimeRef.current = Date.now();

      const header = document.querySelector("header");
      const headerH = header ? header.offsetHeight : 0;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      let targetY = 0;
      if (clampedIndex === 0) {
        targetY = 0;
      } else if (clampedIndex === sections.length - 1) {
        targetY = maxScroll;
      } else {
        const secTop = getElementDocTop(sections[clampedIndex]);
        targetY = Math.min(maxScroll, Math.max(0, secTop - headerH));
      }

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        window.scrollTo({ top: targetY, behavior: "auto" });
        isAnimatingRef.current = false;
        return;
      }

      gsap.killTweensOf(window);
      gsap.to(window, {
        scrollTo: { y: targetY, autoKill: false },
        duration: 1.05,
        ease: "back.out(0.65)",
        onComplete: () => {
          isAnimatingRef.current = false;
        },
        onInterrupt: () => {
          isAnimatingRef.current = false;
        },
      });
    },
    [getSections]
  );

  useEffect(() => {
    if (isEditMode || typeof window === "undefined") return;

    // Apply snap classes to html/body
    document.documentElement.classList.add("snap-scroller");
    document.documentElement.style.scrollBehavior = "smooth";

    const sections = getSections();
    setSectionsList(sections);

    // Track active index based on scroll position
    const onScroll = () => {
      if (isAnimatingRef.current) return;
      const scrollPos = window.scrollY;
      const windowH = window.innerHeight;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - windowH);

      if (scrollPos >= maxScroll - 50) {
        if (activeIndexRef.current !== sections.length - 1) {
          activeIndexRef.current = sections.length - 1;
          setActiveIndex(sections.length - 1);
        }
        return;
      }

      const headerH = document.querySelector("header")?.offsetHeight || 0;
      let closestIdx = 0;
      let minDistance = Infinity;

      sections.forEach((sec, idx) => {
        const top = getElementDocTop(sec) - headerH;
        const dist = Math.abs(top - scrollPos);
        if (dist < minDistance) {
          minDistance = dist;
          closestIdx = idx;
        }
      });

      if (closestIdx !== activeIndexRef.current) {
        activeIndexRef.current = closestIdx;
        setActiveIndex(closestIdx);
      }
    };

    // Wheel event handler with lock and prevention of intermediate stops
    const onWheel = (e) => {
      // Don't hijack if modal or drawer has scroll lock
      if (document.body.style.overflow === "hidden") return;
      e.preventDefault();

      const now = Date.now();
      const timeSinceLast = now - lastTransitionTimeRef.current;

      if (isAnimatingRef.current || timeSinceLast < 400) {
        return;
      }

      // Filter out micro-jitter
      if (Math.abs(e.deltaY) < 18) return;

      if (e.deltaY > 0) {
        // Scroll down
        if (activeIndexRef.current < sections.length - 1) {
          goToSection(activeIndexRef.current + 1);
        }
      } else {
        // Scroll up
        if (activeIndexRef.current > 0) {
          goToSection(activeIndexRef.current - 1);
        }
      }
    };

    // Keyboard navigation (ArrowDown / ArrowUp / PageDown / PageUp / Space)
    const onKeyDown = (e) => {
      if (document.body.style.overflow === "hidden") return;
      // Ignore if user is typing in an input or textarea
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        e.preventDefault();
        if (!isAnimatingRef.current && activeIndexRef.current < sections.length - 1) {
          goToSection(activeIndexRef.current + 1);
        }
      } else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        e.preventDefault();
        if (!isAnimatingRef.current && activeIndexRef.current > 0) {
          goToSection(activeIndexRef.current - 1);
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        goToSection(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goToSection(sections.length - 1);
      }
    };

    // Touch swipe handling
    const onTouchStart = (e) => {
      if (e.touches && e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
        touchStartXRef.current = e.touches[0].clientX;
      }
    };

    const onTouchEnd = (e) => {
      if (document.body.style.overflow === "hidden") return;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;

      const endY = e.changedTouches[0].clientY;
      const endX = e.changedTouches[0].clientX;
      const deltaY = touchStartYRef.current - endY;
      const deltaX = touchStartXRef.current - endX;

      // Ensure vertical swipe has priority over horizontal gestures
      if (Math.abs(deltaY) > 48 && Math.abs(deltaY) > Math.abs(deltaX) * 1.3) {
        if (deltaY > 0) {
          // Swiped up -> scroll down
          if (activeIndexRef.current < sections.length - 1) {
            goToSection(activeIndexRef.current + 1);
          }
        } else {
          // Swiped down -> scroll up
          if (activeIndexRef.current > 0) {
            goToSection(activeIndexRef.current - 1);
          }
        }
      }
    };

    // Intercept in-page anchor clicks
    const onAnchorClick = (e) => {
      const anchor = e.target.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      if (href === "#como-funciona" || href.endsWith("#como-funciona")) {
        e.preventDefault();
        goToSection(2);
      } else if (href === "#hero" || href === "#" || href === `/${locale}#hero`) {
        e.preventDefault();
        goToSection(0);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("click", onAnchorClick);

    return () => {
      document.documentElement.classList.remove("snap-scroller");
      document.documentElement.style.scrollBehavior = "";
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("click", onAnchorClick);
    };
  }, [isEditMode, getSections, goToSection, locale]);

  if (isEditMode) return null;

  return (
    <>
      {/* Floating Section Navigation Dock (Desktop / Tablet) */}
      <nav
        aria-label="Navegación de secciones"
        className="fixed right-4 sm:right-6 top-1/2 -translate-y-1/2 z-40 hidden md:flex flex-col items-end gap-2.5 p-2 rounded-full bg-white/70 dark:bg-neutral-900/70 border border-neutral-300/60 dark:border-white/10 shadow-[0_8px_32px_-8px_rgba(0,0,0,0.15)] backdrop-blur-xl transition-all duration-300 select-none"
      >
        {labels.map((item, idx) => {
          const isActive = activeIndex === idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goToSection(idx)}
              className="group relative flex items-center gap-2 p-1 focus:outline-none cursor-pointer"
              aria-label={`Ir a sección ${item.short}`}
              aria-current={isActive ? "true" : undefined}
            >
              {/* Tooltip Label que se expande al hacer hover */}
              <span
                className={`ygt-glass-pill font-sans text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 transition-[opacity,transform] duration-200 pointer-events-none ${
                  isActive
                    ? "opacity-100 scale-100"
                    : "opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0"
                }`}
              >
                {item.short}
              </span>

              {/* Indicador de punto / dot */}
              <span
                className={`rounded-full transition-all duration-300 flex items-center justify-center ${
                  isActive
                    ? "w-3 h-3 bg-neutral-950 dark:bg-white ring-2 ring-neutral-950/20 dark:ring-white/30 scale-110 shadow-[0_0_8px_rgba(0,0,0,0.3)] dark:shadow-[0_0_8px_rgba(255,255,255,0.5)]"
                    : "w-2 h-2 bg-neutral-400/60 dark:bg-neutral-600 group-hover:bg-neutral-700 dark:group-hover:bg-neutral-300 group-hover:scale-125"
                }`}
              />
            </button>
          );
        })}
      </nav>
    </>
  );
}
