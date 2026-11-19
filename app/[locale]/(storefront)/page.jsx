"use client";

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getHomepage } from '@/services/homepage';
import PageRenderer from '@/components/builder/PageRenderer';
import { DEFAULT_CANONICAL_SECTIONS } from '@/lib/builder/schema';
import Footer from '@/components/storefront/Footer';
import useI18n from '@/hooks/useI18n';

const SECTION_NAV_LABELS = {
  "es-ES": [
    { id: "hero", label: "01 Inicio", short: "Inicio" },
    { id: "dashboard", label: "02 Niveles", short: "Niveles" },
    { id: "pillars", label: "03 Pilares", short: "Pilares" },
    { id: "cta", label: "04 Comenzar", short: "Comenzar" },
  ],
  "en-US": [
    { id: "hero", label: "01 Home", short: "Home" },
    { id: "dashboard", label: "02 Levels", short: "Levels" },
    { id: "pillars", label: "03 Pillars", short: "Pillars" },
    { id: "cta", label: "04 Start", short: "Start" },
  ],
  "fr-FR": [
    { id: "hero", label: "01 Accueil", short: "Accueil" },
    { id: "dashboard", label: "02 Niveaux", short: "Niveaux" },
    { id: "pillars", label: "03 Piliers", short: "Piliers" },
    { id: "cta", label: "04 Commencer", short: "Commencer" },
  ],
};

export default function HomePage() {
  const { locale } = useI18n();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [pageData, setPageData] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showActiveLabel, setShowActiveLabel] = useState(false);

  const isAnimatingRef = useRef(false);
  const lastTimeRef = useRef(0);
  const touchStartYRef = useRef(0);
  const touchStartXRef = useRef(0);
  const labelTimerRef = useRef(null);
  const lastSlideRef = useRef(null);

  const labels = SECTION_NAV_LABELS[locale] || SECTION_NAV_LABELS["es-ES"];

  const effectivePageData =
    pageData && Array.isArray(pageData.sections) && pageData.sections.length > 0
      ? pageData
      : { sections: DEFAULT_CANONICAL_SECTIONS };

  const totalSlides = Math.max(1, effectivePageData.sections.length);
  const mainSections = totalSlides > 1 ? effectivePageData.sections.slice(0, -1) : [];
  const lastSection = effectivePageData.sections[totalSlides - 1];

  // When authenticated, immediately transition into the App Interface
  useEffect(() => {
    if (!authLoading && user) {
      router.replace(`/${locale || 'es-ES'}/account`);
    }
  }, [authLoading, user, router, locale]);

  // iPhone-style auto-dismissing label when slide transitions
  useEffect(() => {
    setShowActiveLabel(true);
    if (labelTimerRef.current) {
      clearTimeout(labelTimerRef.current);
    }
    labelTimerRef.current = setTimeout(() => {
      setShowActiveLabel(false);
    }, 1100);

    return () => {
      if (labelTimerRef.current) {
        clearTimeout(labelTimerRef.current);
      }
    };
  }, [activeIndex]);

  useEffect(() => {
    let mounted = true;
    getHomepage('published')
      .then((data) => {
        if (mounted && data) {
          setPageData(data);
        }
      })
      .catch((err) => {
        console.warn('[HomePage] Notice al cargar portada editable:', err);
      });

    const handleUpdate = (e) => {
      if (e.detail?.page) {
        setPageData(e.detail.page);
      }
    };
    window.addEventListener('homepage-updated', handleUpdate);
    return () => {
      mounted = false;
      window.removeEventListener('homepage-updated', handleUpdate);
    };
  }, []);

  const goToSlide = useCallback((newIndex) => {
    const clamped = Math.max(0, Math.min(totalSlides - 1, newIndex));
    if (clamped === totalSlides - 1 && lastSlideRef.current && activeIndex !== clamped) {
      lastSlideRef.current.scrollTop = 0;
    }
    setActiveIndex(clamped);
    isAnimatingRef.current = true;
    lastTimeRef.current = Date.now();
    setTimeout(() => {
      isAnimatingRef.current = false;
    }, 850);
  }, [totalSlides, activeIndex]);

  useEffect(() => {
    // Handle single-section stepping, allowing natural native scrolling on the final section down into the compact Footer
    const onWheel = (e) => {
      if (document.body.style.overflow === "hidden") return;

      const isOnLastSlide = activeIndex === totalSlides - 1;
      const lastEl = lastSlideRef.current;

      if (isOnLastSlide && lastEl) {
        // Scrolling down on the last slide -> scroll naturally down to Footer
        if (e.deltaY > 0) {
          return;
        }
        // Scrolling up while scrolled down inside the last slide -> scroll naturally back up first
        if (e.deltaY < 0 && lastEl.scrollTop > 4) {
          return;
        }
      }

      e.preventDefault();

      const now = Date.now();
      if (isAnimatingRef.current || now - lastTimeRef.current < 550) return;
      if (Math.abs(e.deltaY) < 18) return;

      if (e.deltaY > 0) {
        goToSlide(activeIndex + 1);
      } else {
        goToSlide(activeIndex - 1);
      }
    };

    // Keyboard single section navigation
    const onKeyDown = (e) => {
      if (document.body.style.overflow === "hidden") return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      const isOnLastSlide = activeIndex === totalSlides - 1;
      const lastEl = lastSlideRef.current;

      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        if (isOnLastSlide && lastEl) {
          // Let native scroll reach the footer inside the last section
          return;
        }
        e.preventDefault();
        goToSlide(activeIndex + 1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        if (isOnLastSlide && lastEl && lastEl.scrollTop > 4) {
          return;
        }
        e.preventDefault();
        goToSlide(activeIndex - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goToSlide(totalSlides - 1);
      }
    };

    // Touch swipe gestures
    const onTouchStart = (e) => {
      if (e.touches && e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
        touchStartXRef.current = e.touches[0].clientX;
      }
    };

    const onTouchEnd = (e) => {
      if (document.body.style.overflow === "hidden") return;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;

      const deltaY = touchStartYRef.current - e.changedTouches[0].clientY;
      const deltaX = touchStartXRef.current - e.changedTouches[0].clientX;

      if (Math.abs(deltaY) > 45 && Math.abs(deltaY) > Math.abs(deltaX) * 1.2) {
        const isOnLastSlide = activeIndex === totalSlides - 1;
        const lastEl = lastSlideRef.current;

        if (deltaY > 0) {
          if (isOnLastSlide && lastEl) return;
          goToSlide(activeIndex + 1);
        } else {
          if (isOnLastSlide && lastEl && lastEl.scrollTop > 4) return;
          goToSlide(activeIndex - 1);
        }
      }
    };

    // Intercept header & hero anchor clicks
    const onAnchorClick = (e) => {
      const anchor = e.target.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      if (href === "#como-funciona" || href.endsWith("#como-funciona")) {
        e.preventDefault();
        goToSlide(2);
      } else if (href === "#hero" || href === "#" || href.endsWith("#hero") || href === `/${locale}`) {
        e.preventDefault();
        goToSlide(0);
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("click", onAnchorClick);

    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("click", onAnchorClick);
    };
  }, [activeIndex, goToSlide, locale, totalSlides]);

  if (user) {
    return (
      <div className="w-full h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-5rem)] flex items-center justify-center bg-background">
        <div className="flex items-center gap-3 animate-pulse">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/3d-cyan-sphere.png"
            alt=""
            className="w-5 h-5 object-contain shrink-0"
          />
          <span className="font-heading font-black text-base tracking-[-0.03em] uppercase text-neutral-950 dark:text-white">
            YOU GOT THIS
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-5rem)] bg-background text-foreground selection:bg-neutral-950 selection:text-white dark:selection:bg-white dark:selection:text-neutral-950 overflow-hidden">
      {/* Luxury Ethereal Backdrop / Mesh Ambient Glow */}
      <div 
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-[1200px] h-[750px] bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_70%)] blur-3xl -z-10" 
        aria-hidden="true" 
      />

      {/* Fullpage Hardware-Accelerated Sliding Track with Elastic Spring curve */}
      <div
        className="w-full h-full transition-transform duration-[850ms] ease-[cubic-bezier(0.22,1.15,0.36,1)] will-change-transform flex flex-col"
        style={{ transform: `translate3d(0, -${activeIndex * 100}%, 0)` }}
      >
        {/* Main fullpage sections (Slides 0 to N-2) */}
        {mainSections.length > 0 && (
          <PageRenderer
            pageData={{ ...effectivePageData, sections: mainSections }}
            mode="live"
            viewport="desktop"
          />
        )}

        {/* Final section + Compact scrollable Footer */}
        <div
          ref={lastSlideRef}
          className="w-full h-full flex-shrink-0 overflow-y-auto overscroll-y-contain"
        >
          {lastSection && (
            <PageRenderer
              pageData={{ ...effectivePageData, sections: [lastSection] }}
              mode="live"
              viewport="desktop"
            />
          )}
          <Footer isHomepageEmbedded={true} />
        </div>
      </div>

      {/* Floating Section Navigation Dots (4 sections; Footer scrolls naturally from section 4) */}
      <nav
        aria-label="Navegación de secciones"
        className="fixed right-6 sm:right-8 top-1/2 -translate-y-1/2 z-40 hidden md:flex flex-col items-end gap-3.5 select-none pointer-events-auto"
      >
        {labels.slice(0, totalSlides).map((item, idx) => {
          const isActive = activeIndex === idx;
          const isLabelVisible = isActive && showActiveLabel;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goToSlide(idx)}
              className="group relative flex items-center justify-end py-1 focus:outline-none cursor-pointer"
              aria-label={`Ir a sección ${item.short}`}
              aria-current={isActive ? "true" : undefined}
            >
              {/* iPhone Minimalist Dynamic Island Pill Label */}
              <span
                className={`absolute right-6 px-2.5 py-0.5 rounded-full font-sans text-[11px] font-medium tracking-tight whitespace-nowrap shadow-md backdrop-blur-md transition-all duration-300 pointer-events-none ${
                  isLabelVisible
                    ? "opacity-100 translate-x-0 scale-100 bg-neutral-900/90 text-white dark:bg-white/95 dark:text-neutral-950 border border-white/10 dark:border-black/5"
                    : "opacity-0 translate-x-2 scale-95 group-hover:opacity-100 group-hover:translate-x-0 group-hover:scale-100 bg-neutral-900/80 text-white dark:bg-white/90 dark:text-neutral-950 border border-white/10 dark:border-black/5"
                }`}
              >
                {item.short}
              </span>

              {/* Minimalist Bare Indicator Dot */}
              <span
                className={`rounded-full transition-all duration-300 ${
                  isActive
                    ? "w-2 h-5 bg-neutral-950 dark:bg-white shadow-[0_0_10px_rgba(0,0,0,0.3)] dark:shadow-[0_0_10px_rgba(255,255,255,0.4)]"
                    : "w-2 h-2 bg-neutral-400/50 dark:bg-neutral-600 group-hover:bg-neutral-800 dark:group-hover:bg-neutral-200 group-hover:scale-125"
                }`}
              />
            </button>
          );
        })}
      </nav>
    </div>
  );
}
