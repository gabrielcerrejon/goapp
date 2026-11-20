"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * MobileCardCarousel
 * Apple-grade horizontal swipeable carousel for mobile cards and bento grids.
 * Features:
 * - Native 120Hz CSS Scroll-Snap for iOS/Android touch devices
 * - Mouse drag-to-scroll for desktop editor simulator preview
 * - Tactile prev/next micro-chevrons with frosted liquid glass finish
 * - Dynamic active slide indicator dots (clickable to jump)
 * - Automatic overflow handling that eliminates vertical card stretching
 */
export default function MobileCardCarousel({
  children,
  className = "",
  slideClassName = "",
  itemCount,
  dark = false,
  showArrows = true,
  showDots = true,
  peek = true,
  autoPlay = false,
  autoPlayInterval = 3500,
  slideOneByOne = false,
}) {
  const containerRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  // Mouse drag state for desktop simulator
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);

  const totalItems = itemCount ?? React.Children.count(children);

  const getItemWidth = useCallback(() => {
    const el = containerRef.current;
    if (!el) return 0;
    if (slideOneByOne) {
      return el.clientWidth;
    }
    const slides = el.children;
    if (slides && slides.length >= 2) {
      const step = slides[1].offsetLeft - slides[0].offsetLeft;
      if (step > 0) return step;
    }
    const firstChild = el.firstElementChild;
    return firstChild ? firstChild.clientWidth + 12 : el.clientWidth;
  }, [slideOneByOne]);

  const updateScrollState = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const scrollLeft = el.scrollLeft;
    const scrollWidth = el.scrollWidth;
    const clientWidth = el.clientWidth;

    const itemWidth = getItemWidth() || clientWidth;

    const idx = Math.min(
      totalItems - 1,
      Math.max(0, Math.round(scrollLeft / itemWidth))
    );
    setActiveIndex(idx);

    setCanScrollPrev(scrollLeft > 10);
    setCanScrollNext(scrollLeft < scrollWidth - clientWidth - 10);
  }, [totalItems, getItemWidth]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    updateScrollState();
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  const scrollToSlide = useCallback((index) => {
    const el = containerRef.current;
    if (!el) return;

    const itemWidth = getItemWidth() || el.clientWidth;
    const targetScroll = index * itemWidth;

    el.scrollTo({
      left: targetScroll,
      behavior: "smooth",
    });
  }, [getItemWidth]);

  // Auto-slide effect ("deslizar automatico") - pauses on hover or drag
  useEffect(() => {
    if (!autoPlay || totalItems <= 1 || isHovered) return;

    const interval = setInterval(() => {
      setActiveIndex((currentIdx) => {
        const nextIdx = (currentIdx + 1) % totalItems;
        scrollToSlide(nextIdx);
        return nextIdx;
      });
    }, autoPlayInterval || 3500);

    return () => clearInterval(interval);
  }, [autoPlay, totalItems, isHovered, autoPlayInterval, scrollToSlide]);

  const handlePrev = (e) => {
    e?.stopPropagation?.();
    const nextIdx = Math.max(0, activeIndex - 1);
    scrollToSlide(nextIdx);
  };

  const handleNext = (e) => {
    e?.stopPropagation?.();
    const nextIdx = Math.min(totalItems - 1, activeIndex + 1);
    scrollToSlide(nextIdx);
  };

  // Mouse drag handling (allows click & drag inside RealisticPhone simulator)
  const handleMouseDown = (e) => {
    const el = containerRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftStartRef.current = el.scrollLeft;
    el.style.scrollBehavior = "auto";
  };

  const handleMouseMove = (e) => {
    if (!isDraggingRef.current) return;
    e.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startXRef.current) * 1.2;
    el.scrollLeft = scrollLeftStartRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const el = containerRef.current;
    if (el) {
      el.style.scrollBehavior = "smooth";
      updateScrollState();
    }
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => setIsHovered(true)}
      onTouchEnd={() => setIsHovered(false)}
      className={`w-full relative select-none flex flex-col ${className}`}
    >
      {/* Scrollable Track */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className={`w-full flex overflow-x-auto snap-x snap-mandatory ${
          slideOneByOne
            ? "gap-0 snap-always px-0 mx-0 w-full"
            : "gap-3 pb-3 pt-1 px-0.5 scroll-pl-0.5 w-full"
        } no-scrollbar scroll-smooth cursor-grab active:cursor-grabbing`}
        style={{
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        {React.Children.map(children, (child, idx) => (
          <div
            key={idx}
            className={`shrink-0 min-w-0 ${
              slideOneByOne
                ? "w-full min-w-full max-w-full snap-start"
                : peek
                ? "w-[calc(100%-1.5rem)] max-w-[380px] snap-start"
                : "w-full min-w-full max-w-full snap-start"
            } transition-opacity duration-300 ${slideClassName}`}
          >
            {child}
          </div>
        ))}
      </div>

      {/* Navigation Controls & Pagination Dots */}
      <div className="flex items-center justify-between w-full mt-3 px-1">
        {/* Swipe Hint / Counter */}
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[10px] font-mono font-medium tracking-wider uppercase ${
              dark ? "text-neutral-400" : "text-neutral-500"
            }`}
          >
            {activeIndex + 1} / {totalItems}
          </span>
          <span
            className={`text-[9px] font-medium tracking-tight ${
              dark ? "text-neutral-500" : "text-neutral-400"
            }`}
          >
            • Desliza
          </span>
        </div>

        {/* Dots Indicator */}
        {showDots && totalItems > 1 && (
          <div className="flex items-center gap-1.5 py-1">
            {Array.from({ length: totalItems }).map((_, i) => {
              const isActive = i === activeIndex;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => scrollToSlide(i)}
                  aria-label={`Ir a tarjeta ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    isActive
                      ? `w-5 ${dark ? "bg-emerald-400" : "bg-neutral-900"}`
                      : `w-1.5 ${dark ? "bg-white/20 hover:bg-white/40" : "bg-neutral-300 hover:bg-neutral-400"}`
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Micro Prev/Next Buttons */}
        {showArrows && totalItems > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              disabled={!canScrollPrev}
              aria-label="Tarjeta anterior"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                dark
                  ? "bg-white/10 hover:bg-white/20 text-white disabled:opacity-30 disabled:pointer-events-none border border-white/10"
                  : "bg-black/5 hover:bg-black/10 text-neutral-800 disabled:opacity-30 disabled:pointer-events-none border border-black/5"
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={!canScrollNext}
              aria-label="Siguiente tarjeta"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                dark
                  ? "bg-white/10 hover:bg-white/20 text-white disabled:opacity-30 disabled:pointer-events-none border border-white/10"
                  : "bg-black/5 hover:bg-black/10 text-neutral-800 disabled:opacity-30 disabled:pointer-events-none border border-black/5"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
