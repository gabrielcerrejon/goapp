"use client";

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { getHomepage } from '@/services/homepage';
import PageRenderer from '@/components/builder/PageRenderer';
import { DEFAULT_CANONICAL_SECTIONS } from '@/lib/builder/schema';
import Footer from '@/components/storefront/Footer';
import useI18n from '@/hooks/useI18n';
import { BrandFlatDot } from '@/components/shared/Vector3DShapes';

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

  const trackRef = useRef(null);
  const activeIndexRef = useRef(0);
  const touchStartYRef = useRef(0);
  const touchStartXRef = useRef(0);
  const touchStartTimeRef = useRef(0);
  const isTouchDraggingRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const wheelLastDirRef = useRef(0);
  const wheelCooldownUntilRef = useRef(0);
  const labelTimerRef = useRef(null);
  const lastSlideRef = useRef(null);
  const springRef = useRef({
    current: 0,
    target: 0,
    velocity: 0,
    rafId: null,
    lastTick: 0,
  });

  const labels = SECTION_NAV_LABELS[locale] || SECTION_NAV_LABELS["es-ES"];

  const effectivePageData =
    pageData && Array.isArray(pageData.sections) && pageData.sections.length > 0
      ? pageData
      : { sections: DEFAULT_CANONICAL_SECTIONS };

  const totalSlides = Math.max(1, effectivePageData.sections.length);
  const mainSections = totalSlides > 1 ? effectivePageData.sections.slice(0, -1) : [];
  const lastSection = effectivePageData.sections[totalSlides - 1];

  const [allowLandingForUser, setAllowLandingForUser] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('home') === '1';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isExplicitHome = new URLSearchParams(window.location.search).get('home') === '1';
    setAllowLandingForUser(isExplicitHome);
    if (!authLoading && user && !isExplicitHome) {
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

  // Synchronize section arrival choreography attribute
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const slides = track.querySelectorAll("[data-snap-section='true'], [data-ygt-slide]");
    slides.forEach((el, idx) => {
      el.classList.add("ygt-slide-stage");
      el.setAttribute("data-slide-active", idx === activeIndex ? "true" : "false");
    });
  }, [activeIndex, totalSlides, pageData]);

  // Real-time 120Hz damped harmonic spring physics loop
  const startSpring = useCallback((initialVelocityBoost = 0) => {
    const spring = springRef.current;
    if (initialVelocityBoost) {
      spring.velocity += initialVelocityBoost;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      if (spring.rafId) {
        cancelAnimationFrame(spring.rafId);
        spring.rafId = null;
      }
      spring.current = spring.target;
      spring.velocity = 0;
      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(0, -${spring.target * 100}%, 0)`;
      }
      return;
    }

    if (spring.rafId !== null) return;
    spring.lastTick = performance.now();

    const STIFFNESS = 115;
    const DAMPING = 16.2;

    const step = (now) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - spring.lastTick) / 1000));
      spring.lastTick = now;

      const displacement = spring.target - spring.current;
      const force = displacement * STIFFNESS;
      const dampingForce = -spring.velocity * DAMPING;
      const accel = force + dampingForce;

      spring.velocity += accel * dt;
      spring.current += spring.velocity * dt;

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(0, ${(-spring.current * 100).toFixed(4)}%, 0)`;
      }

      if (Math.abs(displacement) < 0.0004 && Math.abs(spring.velocity) < 0.0004) {
        spring.current = spring.target;
        spring.velocity = 0;
        spring.rafId = null;
        if (trackRef.current) {
          trackRef.current.style.transform = `translate3d(0, -${spring.target * 100}%, 0)`;
        }
        return;
      }

      spring.rafId = requestAnimationFrame(step);
    };

    spring.rafId = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const spring = springRef.current;
    return () => {
      if (spring.rafId !== null) {
        cancelAnimationFrame(spring.rafId);
        spring.rafId = null;
      }
    };
  }, []);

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

  const goToSlide = useCallback((newIndex, velocityBoost = 0) => {
    const clamped = Math.max(0, Math.min(totalSlides - 1, newIndex));
    const prev = activeIndexRef.current;
    if (clamped === totalSlides - 1 && lastSlideRef.current && prev !== clamped) {
      lastSlideRef.current.scrollTop = 0;
    }
    activeIndexRef.current = clamped;
    setActiveIndex(clamped);
    springRef.current.target = clamped;
    startSpring(velocityBoost);
  }, [totalSlides, startSpring]);

  useEffect(() => {
    // Smooth, interruptible wheel/trackpad stepping, allowing natural native scrolling on the final section down into Footer
    const onWheel = (e) => {
      if (document.body.style.overflow === "hidden") return;

      const currentIdx = activeIndexRef.current;
      const isOnLastSlide = currentIdx === totalSlides - 1;
      const lastEl = lastSlideRef.current;

      if (isOnLastSlide && lastEl) {
        if (e.deltaY > 0) {
          return;
        }
        if (e.deltaY < 0 && lastEl.scrollTop > 4) {
          return;
        }
      }

      e.preventDefault();

      const dir = Math.sign(e.deltaY);
      if (dir === 0) return;

      const now = performance.now();
      if (dir !== wheelLastDirRef.current) {
        wheelCooldownUntilRef.current = 0;
        wheelAccumRef.current = 0;
        wheelLastDirRef.current = dir;
      }

      if (now < wheelCooldownUntilRef.current) {
        return;
      }

      wheelAccumRef.current += e.deltaY;
      const threshold = Math.abs(e.deltaY) >= 24 ? 24 : 36;

      if (Math.abs(wheelAccumRef.current) >= threshold) {
        wheelAccumRef.current = 0;
        wheelCooldownUntilRef.current = now + 440;
        goToSlide(currentIdx + dir, dir * 0.45);
      }
    };

    // Keyboard single section navigation
    const onKeyDown = (e) => {
      if (document.body.style.overflow === "hidden") return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      const currentIdx = activeIndexRef.current;
      const isOnLastSlide = currentIdx === totalSlides - 1;
      const lastEl = lastSlideRef.current;

      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        if (isOnLastSlide && lastEl) return;
        e.preventDefault();
        goToSlide(currentIdx + 1, 0.35);
      } else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        if (isOnLastSlide && lastEl && lastEl.scrollTop > 4) return;
        e.preventDefault();
        goToSlide(currentIdx - 1, -0.35);
      } else if (e.key === "Home") {
        e.preventDefault();
        goToSlide(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goToSlide(totalSlides - 1);
      }
    };

    // Elastic touch drag + velocity-aware snap on mobile/tablet
    const onTouchStart = (e) => {
      if (e.touches && e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
        touchStartXRef.current = e.touches[0].clientX;
        touchStartTimeRef.current = performance.now();
        isTouchDraggingRef.current = false;
      }
    };

    const onTouchMove = (e) => {
      if (document.body.style.overflow === "hidden") return;
      if (!e.touches || e.touches.length !== 1) return;

      const currentY = e.touches[0].clientY;
      const currentX = e.touches[0].clientX;
      const deltaY = touchStartYRef.current - currentY;
      const deltaX = touchStartXRef.current - currentX;

      if (!isTouchDraggingRef.current) {
        if (Math.abs(deltaY) < 10 || Math.abs(deltaY) <= Math.abs(deltaX) * 1.15) {
          return;
        }
        const currentIdx = activeIndexRef.current;
        const isOnLastSlide = currentIdx === totalSlides - 1;
        const lastEl = lastSlideRef.current;
        if (isOnLastSlide && lastEl) {
          if (deltaY > 0 || lastEl.scrollTop > 4) return;
        }
        isTouchDraggingRef.current = true;
      }

      const spring = springRef.current;
      if (spring.rafId !== null) {
        cancelAnimationFrame(spring.rafId);
        spring.rafId = null;
      }

      const vh = window.innerHeight || 800;
      const rawOffset = deltaY / vh;
      const nextPos = activeIndexRef.current + rawOffset;
      let clampedPos = nextPos;
      if (nextPos < 0) {
        clampedPos = nextPos * 0.28;
      } else if (nextPos > totalSlides - 1) {
        clampedPos = totalSlides - 1 + (nextPos - (totalSlides - 1)) * 0.28;
      } else {
        clampedPos = activeIndexRef.current + rawOffset * 0.68;
      }

      spring.current = clampedPos;
      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(0, ${(-clampedPos * 100).toFixed(4)}%, 0)`;
      }
    };

    const onTouchEnd = (e) => {
      if (document.body.style.overflow === "hidden") return;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;

      const deltaY = touchStartYRef.current - e.changedTouches[0].clientY;
      const deltaX = touchStartXRef.current - e.changedTouches[0].clientX;
      const elapsed = Math.max(16, performance.now() - touchStartTimeRef.current);
      const velocityPxMs = deltaY / elapsed;
      const wasDragging = isTouchDraggingRef.current;
      isTouchDraggingRef.current = false;

      const currentIdx = activeIndexRef.current;
      const isOnLastSlide = currentIdx === totalSlides - 1;
      const lastEl = lastSlideRef.current;

      const isIntentionalSwipe =
        (Math.abs(deltaY) > 42 || Math.abs(velocityPxMs) > 0.35) &&
        Math.abs(deltaY) > Math.abs(deltaX) * 1.15;

      if (isIntentionalSwipe) {
        if (deltaY > 0) {
          if (isOnLastSlide && lastEl) return;
          goToSlide(currentIdx + 1, Math.min(1.6, Math.max(0.3, velocityPxMs * 0.85)));
          return;
        } else {
          if (isOnLastSlide && lastEl && lastEl.scrollTop > 4) return;
          goToSlide(currentIdx - 1, Math.max(-1.6, Math.min(-0.3, velocityPxMs * 0.85)));
          return;
        }
      }

      if (wasDragging) {
        goToSlide(currentIdx);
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
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("click", onAnchorClick);

    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("click", onAnchorClick);
    };
  }, [goToSlide, locale, totalSlides]);

  if (user && !allowLandingForUser) {
    return (
      <div className="w-full h-[calc(100dvh-4rem)] sm:h-[calc(100dvh-5rem)] flex items-center justify-center bg-background">
        <div className="flex items-center gap-3">
          <span className="font-heading font-black text-base tracking-[-0.03em] uppercase text-neutral-950 dark:text-white">
            YOU GOT THIS
          </span>
          <span className="inline-flex flex-col items-center">
            <span className="ygt-elastic-ball inline-block">
              <BrandFlatDot size={18} interactive={false} className="w-4 h-4" />
            </span>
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

      {/* Fullpage Hardware-Accelerated Sliding Track driven by 120Hz Spring Physics */}
      <div
        ref={trackRef}
        className="w-full h-full will-change-transform flex flex-col"
        style={{ transform: "translate3d(0, 0%, 0)" }}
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
          data-ygt-slide="last"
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
