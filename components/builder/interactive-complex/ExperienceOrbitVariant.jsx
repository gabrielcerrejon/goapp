"use client";

import React, { useRef, useState, useEffect } from "react";
import Link from "@/components/shared/LocalizedLink";
import { ArrowUpRight, Sparkles, Layers, ShieldCheck, Compass, Eye } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import MobileCardCarousel from "@/components/builder/MobileCardCarousel";
import InlineSvg from "@/components/shared/InlineSvg";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

import { useAdaptivePerformance, useVisibilityObserver, shouldRenderFrame } from "@/lib/motion/performance";

/**
 * Encapsulated Interactive Celestial Canvas Background
 * High-performance, self-contained particle mesh that tracks mouse motion with fluid inertia damping.
 * Automatically respects prefers-reduced-motion.
 */
function InteractiveParticleMesh({ isMobile = false }) {
  const canvasRef = useRef(null);
  const lastFrameTimeRef = useRef(0);
  const boundsRef = useRef({ width: 800, height: 600, left: 0, top: 0 });
  const { isLowTier, targetFps } = useAdaptivePerformance();
  const isVisible = useVisibilityObserver(canvasRef, { rootMargin: "100px" });

  useEffect(() => {
    if (!isVisible) return;

    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId;

    const updateSize = () => {
      if (!canvas || !canvas.parentElement) return;
      const rect = canvas.parentElement.getBoundingClientRect();
      boundsRef.current = {
        width: rect.width || 800,
        height: rect.height || 600,
        left: rect.left || 0,
        top: rect.top || 0,
      };
      canvas.width = boundsRef.current.width;
      canvas.height = boundsRef.current.height;
    };
    updateSize();

    let width = boundsRef.current.width;
    let height = boundsRef.current.height;

    const isReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const particleCount = isMobile ? (isLowTier ? 8 : 16) : (isLowTier ? 14 : 32);
    const particles = [];

    let mouseX = width / 2;
    let mouseY = height / 2;
    let targetMouseX = width / 2;
    let targetMouseY = height / 2;

    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (isLowTier ? 0.25 : 0.4),
        vy: (Math.random() - 0.5) * (isLowTier ? 0.25 : 0.4),
        radius: Math.random() * 1.5 + 0.8,
        alpha: Math.random() * 0.5 + 0.2,
      });
    }

    const handleMouseMove = (e) => {
      const b = boundsRef.current;
      targetMouseX = e.clientX - b.left;
      targetMouseY = e.clientY - b.top;
    };

    const handleResize = () => {
      updateSize();
    };

    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("scroll", updateSize, { passive: true });
    canvas.parentElement.addEventListener("mousemove", handleMouseMove, { passive: true });

    const render = () => {
      if (shouldRenderFrame(lastFrameTimeRef, targetFps)) {
        width = boundsRef.current.width;
        height = boundsRef.current.height;
        ctx.clearRect(0, 0, width, height);

        // Inertial mouse smoothing
        mouseX += (targetMouseX - mouseX) * 0.05;
        mouseY += (targetMouseY - mouseY) * 0.05;

        // Update & draw particles
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];

          if (!isReducedMotion) {
            p.x += p.vx;
            p.y += p.vy;

            if (p.x < 0) p.x = width;
            if (p.x > width) p.x = 0;
            if (p.y < 0) p.y = height;
            if (p.y > height) p.y = 0;

            // Subtle cursor magnetic reaction
            const dx = mouseX - p.x;
            const dy = mouseY - p.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 140) {
              p.x += (dx / dist) * 0.25;
              p.y += (dy / dist) * 0.25;
            }
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(52, 211, 153, ${p.alpha})`;
          ctx.fill();

          // Draw connections (skip if low tier and mobile to save cycles)
          if (!isLowTier || !isMobile) {
            for (let j = i + 1; j < particles.length; j++) {
              const p2 = particles[j];
              const cdx = p.x - p2.x;
              const cdy = p.y - p2.y;
              const cdist = Math.sqrt(cdx * cdx + cdy * cdy);
              const maxDist = isMobile ? 70 : (isLowTier ? 85 : 120);

              if (cdist < maxDist) {
                const linkAlpha = (1 - cdist / maxDist) * 0.15;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.strokeStyle = `rgba(16, 185, 129, ${linkAlpha})`;
                ctx.lineWidth = 0.75;
                ctx.stroke();
              }
            }
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", updateSize);
      if (canvas && canvas.parentElement) {
        canvas.parentElement.removeEventListener("mousemove", handleMouseMove);
      }
      cancelAnimationFrame(animationFrameId);
    };
  }, [isMobile, isVisible, isLowTier, targetFps]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none z-0 w-full h-full opacity-60"
      aria-hidden="true"
    />
  );
}

/**
 * Interactive Hardware Feature Card (Double-Bezel Architecture)
 */
function SpecularHardwareCard({
  icon: Icon,
  telemetry,
  title,
  description,
  accentColor = "emerald",
}) {
  const { translate } = useI18n();
  const cardRef = useRef(null);
  const boundsRef = useRef({ left: 0, top: 0 });
  const [mousePos, setMousePos] = useState({ x: 0, y: 0, hasHover: false });

  const handleMouseEnter = () => {
    if (cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      boundsRef.current = { left: rect.left, top: rect.top };
    }
  };

  const handleMouseMove = (e) => {
    setMousePos({
      x: e.clientX - boundsRef.current.left,
      y: e.clientY - boundsRef.current.top,
      hasHover: true,
    });
  };

  const handleMouseLeave = () => {
    setMousePos((prev) => ({ ...prev, hasHover: false }));
  };

  return (
    <div
      ref={cardRef}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="group relative p-1.5 rounded-[1.8rem] bg-gradient-to-b from-white/10 to-white/[0.02] border border-white/10 hover:border-emerald-500/40 transition-colors duration-500 shadow-2xl backdrop-blur-xl overflow-hidden flex flex-col"
    >
      {/* Specular Radial Cursor Follower */}
      {mousePos.hasHover && (
        <div
          className="pointer-events-none absolute -inset-px rounded-[1.8rem] opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10"
          style={{
            background: `radial-gradient(280px circle at ${mousePos.x}px ${mousePos.y}px, rgba(52, 211, 153, 0.15), transparent 80%)`,
          }}
        />
      )}

      {/* Inner Machined Core (Concentric Radii) */}
      <div className="relative z-10 w-full h-full rounded-[calc(1.8rem-0.375rem)] bg-[#090b10]/90 p-6 sm:p-7 flex flex-col justify-between border border-white/5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.1)]">
        {/* Top Header: Icon + Micro Telemetry Pill */}
        <div className="flex items-center justify-between mb-8">
          <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-emerald-400 group-hover:scale-105 group-hover:border-emerald-500/40 transition-all duration-300">
            <Icon className="w-5 h-5" />
          </div>

          {telemetry && (
            <span className="font-mono text-[10px] tracking-wider text-emerald-400/90 px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/30 font-medium">
              {translate(telemetry)}
            </span>
          )}
        </div>

        {/* Content Details */}
        <div className="space-y-2 mt-auto">
          <h4 className="text-base sm:text-lg font-bold text-white tracking-tight group-hover:text-emerald-300 transition-colors duration-300">
            {translate(title)}
          </h4>
          <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed font-light">
            {translate(description)}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * ExperienceOrbitVariant
 * Flagship specialized interactive complex section.
 * Architecture: Protected visual presentation & physics, pure content binding.
 */
export default function ExperienceOrbitVariant({
  section = {},
  content = {},
  viewport = "desktop",
  mode = "live",
  isSelected = false,
}) {
  const { translate } = useI18n();
  const { isLowTier } = useAdaptivePerformance();
  const sectionRef = useRef(null);
  const isMobile = viewport === "mobile";

  // Content bindings with canonical luxury fallbacks
  const eyebrow = content.eyebrow || "ARQUITECTURA & MATERIA";
  const title = content.title || "Ingeniería Táctil y Presencia Espacial";
  const description =
    content.description ||
    "Exploración dimensional de materiales nobles y manufactura consciente en tiempo real. Cada pieza representa una simbiosis de precisión técnica y sensibilidad orgánica.";
  const ctaText = content.ctaText || "Descubrir Colección";
  const ctaLink = content.ctaLink || "/categories";

  const iconMap = {
    compass: Compass,
    layers: Layers,
    shield: ShieldCheck,
    shieldcheck: ShieldCheck,
    eye: Eye,
    sparkles: Sparkles,
  };

  const defaultHardwareCards = [
    {
      icon: Compass,
      telemetry: "01 / SENSORIAL",
      title: "Tacto y Gravedad",
      description: "Acabados calibrados para ofrecer resistencia háptica y suavidad sin fricción en cada contacto.",
    },
    {
      icon: Layers,
      telemetry: "02 / PUREZA",
      title: "Fibras Orgánicas",
      description: "Tejidos certificados de alto gramaje con trazabilidad total desde el origen hasta la prenda final.",
    },
    {
      icon: ShieldCheck,
      telemetry: "03 / GARANTÍA",
      title: "Manufactura Cero Defecto",
      description: "Inspección minuciosa por artesanos dedicados. Respaldado por política de reposición vitalicia.",
    },
  ];

  const cardsToRender = Array.isArray(content.cards) && content.cards.length > 0
    ? content.cards.map((card, idx) => ({
        icon: (typeof card.icon === "string" ? iconMap[card.icon.toLowerCase()] : card.icon) || (idx === 0 ? Compass : idx === 1 ? Layers : ShieldCheck),
        telemetry: card.telemetry || `0${idx + 1} / FEATURE`,
        title: card.title || "",
        description: card.description || "",
      }))
    : defaultHardwareCards;

  // GSAP ScrollTrigger Entrance Choreography
  useEffect(() => {
    if (!sectionRef.current) return;

    // Detect if inside any simulator viewport, editor mode, or preview container
    const isSimulator = Boolean(
      (typeof window !== "undefined" && window.__ANTIGRAVITY_SIMULATOR__) ||
      sectionRef.current.closest("[data-simulator='true']") ||
      sectionRef.current.closest(".builder-mobile-canvas")
    );
    const isEditorOrPreview = mode === "edit" || mode === "preview" || isSimulator;

    if (isEditorOrPreview) {
      // In editor or simulator, guarantee all elements are 100% visible immediately
      const revealItems = sectionRef.current.querySelectorAll(".orbit-reveal-item");
      if (revealItems.length > 0) {
        gsap.set(revealItems, {
          clearProps: "all",
          opacity: 1,
          y: 0,
          visibility: "visible",
        });
      }
      return;
    }

    const ctx = gsap.context(() => {
      const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (isReduced || isLowTier) {
        gsap.set(".orbit-reveal-item", {
          clearProps: "all",
          opacity: 1,
          y: 0,
          visibility: "visible",
        });
        return;
      }

      // Live storefront animation
      const scroller = sectionRef.current?.closest("[data-simulator='true']") || window;

      gsap.from(".orbit-reveal-item", {
        scrollTrigger: {
          trigger: sectionRef.current,
          scroller: scroller,
          start: "top 85%",
          once: true,
        },
        y: 28,
        opacity: 0,
        duration: 0.9,
        stagger: 0.12,
        ease: "power3.out",
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [mode]);

  const isImageBg = section?.style?.backgroundType === "image" || section?.style?.backgroundType === "gif";
  const customBg = (section?.style?.backgroundType === "solid" && section?.style?.backgroundColor) ? section.style.backgroundColor : null;

  return (
    <section
      ref={sectionRef}
      style={customBg ? { backgroundColor: customBg } : undefined}
      className={`relative w-full ${isImageBg ? "bg-transparent" : customBg ? "" : "bg-[#050608]"} text-white py-24 sm:py-32 md:py-40 px-4 sm:px-6 md:px-12 overflow-hidden select-none transition-colors duration-300`}
    >
      {/* 1. Encapsulated Interactive Background */}
      <InteractiveParticleMesh isMobile={isMobile} />

      {/* Atmospheric Ambient Light Pools */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div
          className={`absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[400px] rounded-full ${
            isLowTier ? "opacity-60" : "bg-gradient-to-b from-emerald-500/15 via-teal-500/10 to-transparent blur-[140px]"
          }`}
          style={isLowTier ? {
            background: "radial-gradient(ellipse at center, rgba(16, 185, 129, 0.15) 0%, rgba(20, 184, 166, 0.08) 45%, transparent 70%)"
          } : undefined}
        />
        <div
          className={`absolute -bottom-32 right-[15%] w-[450px] h-[350px] rounded-full ${
            isLowTier ? "opacity-50" : "bg-gradient-to-t from-teal-500/10 via-emerald-600/5 to-transparent blur-[120px]"
          }`}
          style={isLowTier ? {
            background: "radial-gradient(ellipse at center, rgba(20, 184, 166, 0.12) 0%, rgba(5, 150, 105, 0.05) 50%, transparent 70%)"
          } : undefined}
        />
      </div>

      {/* 2. Content & Interactive Stage */}
      <div className="relative z-10 max-w-6xl mx-auto flex flex-col items-center text-center">
        {/* Eyebrow Pill */}
        {eyebrow && (
          <div className="orbit-reveal-item inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-950/40 text-emerald-300 backdrop-blur-md mb-6 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] uppercase font-mono tracking-[0.22em] font-medium">
              {translate(eyebrow)}
            </span>
          </div>
        )}

        {/* Dynamic Display Title with Pre-line formatting */}
        <h2
          style={
            isMobile && (content.mobileTitleFontSize)
              ? { fontSize: content.mobileTitleFontSize }
              : (content.titleFontSize)
              ? { fontSize: content.titleFontSize }
              : {}
          }
          className={`orbit-reveal-item ${
            isMobile
              ? "text-2xl sm:text-3xl font-bold tracking-tight max-w-xl leading-tight mb-4"
              : "text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight max-w-4xl leading-[1.08] mb-6"
          } whitespace-pre-line ${(content.svg || section.svg) ? "flex justify-center" : "bg-gradient-to-b from-white via-neutral-100 to-neutral-400 bg-clip-text text-transparent"}`}
        >
          {(content.svg || section.svg) ? (
            <InlineSvg
              svg={content.svg || section.svg}
              height={content.svgHeight || section.svgHeight || (isMobile ? "36px" : "56px")}
              colorMode={content.svgColorMode || section.svgColorMode || "original"}
              fallbackText={title}
              className="inline-flex justify-center"
            />
          ) : (
            translate(title)
          )}
        </h2>

        {/* Narrative Description */}
        {description && (
          <p
            style={
              isMobile && (content.mobileDescriptionFontSize)
                ? { fontSize: content.mobileDescriptionFontSize }
                : (content.descriptionFontSize)
                ? { fontSize: content.descriptionFontSize }
                : {}
            }
            className={`orbit-reveal-item ${
              isMobile
                ? "text-xs sm:text-sm text-neutral-400 font-light max-w-lg leading-relaxed mb-6"
                : "text-sm sm:text-base md:text-lg text-neutral-400 font-light max-w-2xl leading-relaxed mb-10"
            } whitespace-pre-line`}
          >
            {translate(description)}
          </p>
        )}

        {/* Button-in-Button Tactile CTA */}
        {ctaText && (
          <div className="orbit-reveal-item mb-16 sm:mb-20">
            <Link
              href={ctaLink}
              className="group inline-flex items-center gap-3 pl-6 pr-2 py-2 rounded-full bg-white text-black font-semibold text-xs tracking-wide hover:bg-neutral-100 transition-all duration-300 active:scale-[0.98] shadow-lg hover:shadow-emerald-500/10"
            >
              <span>{translate(ctaText)}</span>
              <span className="w-7 h-7 rounded-full bg-black/10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-[0.5px] group-hover:scale-105">
                <ArrowUpRight className="w-3.5 h-3.5 text-black" />
              </span>
            </Link>
          </div>
        )}

        {/* 3. Interactive Double-Bezel Hardware Showcase: Carousel en Móvil / Rejilla 3 cols en Desktop */}
        {mode === "edit" ? (
          viewport === "mobile" ? (
            <MobileCardCarousel itemCount={cardsToRender.length} dark={true} className="w-full text-left">
              {cardsToRender.map((card, cIdx) => (
                <SpecularHardwareCard
                  key={cIdx}
                  icon={card.icon}
                  telemetry={card.telemetry}
                  title={card.title}
                  description={card.description}
                />
              ))}
            </MobileCardCarousel>
          ) : (
            <div className="grid orbit-reveal-item w-full md:grid-cols-3 gap-5 sm:gap-6 text-left">
              {cardsToRender.map((card, cIdx) => (
                <SpecularHardwareCard
                  key={cIdx}
                  icon={card.icon}
                  telemetry={card.telemetry}
                  title={card.title}
                  description={card.description}
                />
              ))}
            </div>
          )
        ) : (
          <>
            {/* Móvil: Carrusel Swipeable */}
            <div className="block md:hidden w-full text-left">
              <MobileCardCarousel itemCount={cardsToRender.length} dark={true} className="w-full">
                {cardsToRender.map((card, cIdx) => (
                  <SpecularHardwareCard
                    key={cIdx}
                    icon={card.icon}
                    telemetry={card.telemetry}
                    title={card.title}
                    description={card.description}
                  />
                ))}
              </MobileCardCarousel>
            </div>

            {/* Desktop: Rejilla 3 columnas de bloques colocados */}
            <div className="hidden md:grid orbit-reveal-item w-full md:grid-cols-3 gap-5 sm:gap-6 text-left">
              {cardsToRender.map((card, cIdx) => (
                <SpecularHardwareCard
                  key={cIdx}
                  icon={card.icon}
                  telemetry={card.telemetry}
                  title={card.title}
                  description={card.description}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
