"use client";

import { useRef, useEffect } from "react";
import Link from "@/components/shared/LocalizedLink";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Zap, Sparkles, Shield, ArrowRight, Star, Heart, CheckCircle2, Flame } from "lucide-react";
import useI18n from "@/hooks/useI18n";
import MobileCardCarousel from "@/components/builder/MobileCardCarousel";
import { getDevicePerformanceTier } from "@/lib/motion/performance";
import InlineSvg from "@/components/shared/InlineSvg";

export const DEFAULT_PURO_RESET_CARDS = [
  {
    id: "card-story",
    colSpan: 8,
    icon: "zap",
    eyebrow: "01 • MANIFIESTO LOCAL VS. GRANDES SUPERFICIES",
    title: "Pequeño comercio, ambición real.",
    description:
      "Competir como comercio independiente online frente a los gigantes del sector exige ajustar márgenes al límite, asumir costes propios y poner el alma en cada pedido. Huimos de la frialdad impersonal de las grandes superficies para ofrecerte precios hipercompetitivos, trato humano y dedicación real en cada prenda y cada par de zapatillas.",
    style: "light",
    tags: ["Comercio Independiente", "Precios Justos", "Trato Cercano"],
  },
  {
    id: "card-pantera",
    colSpan: 4,
    icon: "sparkles",
    eyebrow: "02 • IDENTIDAD DE MARCA",
    title: "Despierta a tu pantera interior.",
    description:
      "La moda no entiende de etiquetas inalcanzables, sino de actitud, carácter y autenticidad compartida con tus amigos. Viste con garra y pisa fuerte sin pagar precios inflados.",
    style: "dark",
    visualPreset: "pantera",
    button: {
      enabled: true,
      text: "Explorar Colección",
      url: "/categories",
    },
  },
  {
    id: "card-philosophy",
    colSpan: 12,
    icon: "heart",
    eyebrow: "03 • CARTA DEL EQUIPO",
    title: "Gracias por caminar a nuestro lado.",
    description:
      "Detrás de cada pantalla, cada hábito registrado y cada nivel alcanzado estamos nosotros. Gracias de corazón por dedicarnos tu tiempo, por confiar en nuestro proyecto y por hacer de YOU GOT THIS tu sistema de progreso personal.",
    signature: "El equipo de YOU GOT THIS.",
    signatureRole: "Fundadores & Equipo • YOU GOT THIS",
    style: "glass_editorial",
  },
];

export default function AntigravityBentoSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
  sharedData = {},
  isSectionBgDark = false,
}) {
  const containerRef = useRef(null);
  const isEditMode = mode === "edit";
  const { translate } = useI18n();

  const focusField = (fieldId) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("focus-inspector-field", {
          detail: { fieldId, sectionId: section?.id },
        })
      );
    }
  };

  const {
    eyebrow = "Nuestra Historia • YOU GOT THIS",
    title = "El videojuego de tu vida, en niveles reales.",
    subtitle = "Nacimos con una convicción clara: ofrecer una experiencia digital moderna, cercana y honesta para auditar tus hábitos y medir tu progreso real en cada faceta de tu vida, sin algoritmos de validación externa.",
    scrollReveal = { enabled: true, stagger: 0.14, duration: 1.0 },
    cards = [],
  } = section || {};

  const displayCards = cards.length > 0 ? cards : DEFAULT_PURO_RESET_CARDS;

  // Keep ScrollTrigger synced if blocks resize or reorder in the visual editor
  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;
    if (typeof ResizeObserver === "undefined") return;

    let rafId = null;
    const ro = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (ScrollTrigger && typeof ScrollTrigger.refresh === "function") {
          ScrollTrigger.refresh();
        }
      });
    });

    ro.observe(containerRef.current);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [displayCards.length, viewport]);

  useGSAP(
    () => {
      if (typeof window === "undefined" || !containerRef.current) return;

      const isSimulator = Boolean(
        window.__ANTIGRAVITY_SIMULATOR__ ||
          containerRef.current.closest("[data-simulator='true']") ||
          containerRef.current.closest(".builder-mobile-canvas")
      );
      const isEditorOrPreview = isEditMode || mode === "preview" || isSimulator;
      const perfTier = getDevicePerformanceTier();
      const isLowTier = perfTier === "low";
      const isReduced =
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isMobileMode = viewport === "mobile" || window.innerWidth < 768;

      if (
        isEditorOrPreview ||
        isLowTier ||
        isReduced ||
        isMobileMode ||
        scrollReveal.enabled === false
      ) {
        gsap.set(".antigravity-bento-item, .about-hero-anim", {
          clearProps: "all",
          opacity: 1,
          y: 0,
          filter: "none",
          visibility: "visible",
        });
        return;
      }

      gsap.registerPlugin(ScrollTrigger);
      const scroller = containerRef.current.closest("[data-simulator='true']") || window;

      // 1. Staggered Hero Header Reveal
      gsap.fromTo(
        ".about-hero-anim",
        { y: 28, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          stagger: 0.1,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: containerRef.current,
            scroller,
            start: "top 92%",
            once: true,
          },
        }
      );

      // 2. Bento Cards Synchronized ScrollTrigger Entrance
      gsap.fromTo(
        ".bento-desktop-grid .bento-desktop-card",
        {
          y: 42,
          opacity: 0,
          scale: 0.985,
        },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: scrollReveal.duration || 0.95,
          stagger: scrollReveal.stagger || 0.14,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: ".bento-desktop-grid",
            scroller,
            start: "top 90%",
            once: true,
          },
        }
      );
    },
    {
      scope: containerRef,
      dependencies: [
        scrollReveal.enabled,
        scrollReveal.stagger,
        scrollReveal.duration,
        isEditMode,
        mode,
        viewport,
      ],
    }
  );

  const renderIcon = (iconName) => {
    switch (iconName) {
      case "sparkles":
        return <Sparkles className="w-5 h-5" />;
      case "shield":
        return <Shield className="w-5 h-5" />;
      case "star":
        return <Star className="w-5 h-5" />;
      case "heart":
        return <Heart className="w-5 h-5" />;
      case "check":
        return <CheckCircle2 className="w-5 h-5" />;
      case "flame":
        return <Flame className="w-5 h-5" />;
      case "zap":
      default:
        return <Zap className="w-5 h-5" />;
    }
  };

  const hasCustomPaddingTop = typeof section?.style?.paddingTop === "number";
  const hasCustomPaddingBottom = typeof section?.style?.paddingBottom === "number";

  let paddingY = section?.style?.paddingY || "py-1 md:py-2";
  if (hasCustomPaddingTop && hasCustomPaddingBottom) {
    paddingY = "py-0";
  } else if (hasCustomPaddingTop) {
    paddingY = (section?.style?.paddingY || "py-1 md:py-2").replace(/py-/g, "pb-");
  } else if (hasCustomPaddingBottom) {
    paddingY = (section?.style?.paddingY || "py-1 md:py-2").replace(/py-/g, "pt-");
  }

  const isUltraCompact =
    paddingY.includes("py-2") || paddingY.includes("py-4") || paddingY === "py-0";

  const maxWidthRaw = section?.style?.maxWidth || sharedData?.sectionMaxWidth || "max-w-7xl";
  const isCustomWidth = maxWidthRaw && !maxWidthRaw.startsWith("max-w-");
  const maxWidthClass = isCustomWidth ? "" : maxWidthRaw;
  const maxWidthStyle = isCustomWidth ? { maxWidth: maxWidthRaw } : {};

  return (
    <section
      id="about-bento-section"
      ref={containerRef}
      data-editable="block"
      data-editable-type="container"
      onClick={
        isEditMode
          ? (e) => {
              e.stopPropagation();
              onSelect("section", section.id);
            }
          : undefined
      }
      style={maxWidthStyle}
      className={`w-full ${paddingY} px-4 sm:px-6 md:px-8 ${maxWidthClass} mx-auto transition-all relative ${
        isEditMode
          ? isSelected
            ? "ring-2 ring-emerald-500 rounded-3xl"
            : "hover:outline-dashed hover:outline-1 hover:outline-neutral-300 rounded-3xl"
          : ""
      }`}
    >
      {/* Badge de editor si está seleccionado */}
      {isEditMode && isSelected && (
        <span className="absolute -top-3 left-6 z-30 bg-emerald-950 text-emerald-300 text-[9px] font-bold uppercase tracking-wider px-2.5 py-1 rounded shadow-md border border-emerald-600/50 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          <span>BENTO GRID EDITORIAL • APPLE HIG</span>
        </span>
      )}

      {/* CARD PRINCIPAL / HERO STATEMENT */}
      <header
        id="about-hero-header"
        data-editable="block"
        data-editable-type="container"
        className={`${
          isUltraCompact ? "mb-4 md:mb-6" : "mb-6 sm:mb-10 md:mb-14"
        } max-w-4xl relative`}
      >
        {/* Eyebrow Pill Badge */}
        {eyebrow !== undefined && (
          <div className="about-hero-anim mb-5 inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-neutral-900/[0.04] dark:bg-white/[0.06] border border-neutral-900/10 dark:border-white/10 backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]">
            <span className="w-2 h-2 rounded-full bg-[#FF5E00] animate-pulse shrink-0" />
            <span
              id="about-hero-eyebrow"
              data-editable="block"
              data-editable-type="text"
              suppressHydrationWarning
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onClick={
                isEditMode
                  ? (e) => {
                      e.stopPropagation();
                      onSelect("section", section?.id);
                      focusField("bento-field-eyebrow");
                    }
                  : undefined
              }
              onBlur={
                isEditMode
                  ? (e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (text !== eyebrow) {
                        onUpdateSection(section?.id, { eyebrow: text });
                      }
                    }
                  : undefined
              }
              style={{
                color: section?.eyebrowColor || section?.style?.eyebrowColor || undefined,
                ...(viewport === "mobile" &&
                (section?.mobileEyebrowFontSize || section?.style?.mobileEyebrowFontSize)
                  ? {
                      fontSize:
                        section?.mobileEyebrowFontSize ||
                        section?.style?.mobileEyebrowFontSize,
                    }
                  : section?.eyebrowFontSize || section?.style?.eyebrowFontSize
                  ? { fontSize: section?.eyebrowFontSize || section?.style?.eyebrowFontSize }
                  : {}),
              }}
              className={`text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-neutral-700 dark:text-neutral-300 ${
                isEditMode
                  ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1"
                  : ""
              }`}
            >
              {isEditMode ? eyebrow : translate(eyebrow)}
            </span>
          </div>
        )}

        {/* Titular Principal */}
        {section?.svg && section.svg.trim().length > 0 ? (
          <div
            id="about-hero-title"
            data-editable="block"
            data-editable-type="image"
            className="about-hero-anim mb-5 block"
          >
            <InlineSvg
              svg={section.svg}
              height={section.svgHeight || (viewport === "mobile" ? "44px" : "68px")}
              colorMode={section.svgColorMode || "original"}
              alt={title || "YOU GOT THIS"}
            />
          </div>
        ) : title ? (
          <h1
            id="about-hero-title"
            data-editable="block"
            data-editable-type="text"
            suppressHydrationWarning
            contentEditable={isEditMode}
            suppressContentEditableWarning={true}
            onClick={
              isEditMode
                ? (e) => {
                    e.stopPropagation();
                    onSelect("section", section?.id);
                    focusField("bento-field-title");
                  }
                : undefined
            }
            onBlur={
              isEditMode
                ? (e) => {
                    const text = e.currentTarget.innerText.trim();
                    if (text !== title) {
                      onUpdateSection(section?.id, { title: text });
                    }
                  }
                : undefined
            }
            title={
              isEditMode
                ? "Haz clic sobre las letras para cambiar el titular (también abre el panel lateral)"
                : undefined
            }
            style={{
              whiteSpace: "pre-line",
              color: section?.titleColor || section?.style?.titleColor || undefined,
              ...(viewport === "mobile" &&
              (section?.mobileTitleFontSize || section?.style?.mobileTitleFontSize)
                ? {
                    fontSize:
                      section?.mobileTitleFontSize || section?.style?.mobileTitleFontSize,
                  }
                : section?.titleFontSize || section?.style?.titleFontSize
                ? { fontSize: section?.titleFontSize || section?.style?.titleFontSize }
                : {}),
            }}
            className={`about-hero-anim ${
              viewport === "mobile"
                ? "text-3xl sm:text-4xl font-bold tracking-tight leading-[1.08] text-neutral-950 dark:text-white mb-4"
                : "text-4xl sm:text-5xl md:text-6xl lg:text-[64px] font-bold tracking-tight leading-[1.04] text-neutral-950 dark:text-white mb-6"
            } whitespace-pre-line ${
              isEditMode
                ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500 focus:bg-emerald-50/20 transition-all"
                : ""
            }`}
          >
            {isEditMode ? title : translate(title)}
          </h1>
        ) : null}

        {/* Copy Narrativo del Hero */}
        {subtitle && (
          <p
            id="about-hero-copy"
            data-editable="block"
            data-editable-type="text"
            suppressHydrationWarning
            contentEditable={isEditMode}
            suppressContentEditableWarning={true}
            onClick={
              isEditMode
                ? (e) => {
                    e.stopPropagation();
                    onSelect("section", section?.id);
                    focusField("bento-field-subtitle");
                  }
                : undefined
            }
            onBlur={
              isEditMode
                ? (e) => {
                    const text = e.currentTarget.innerText.trim();
                    if (text !== subtitle) {
                      onUpdateSection(section?.id, { subtitle: text });
                    }
                  }
                : undefined
            }
            title={
              isEditMode
                ? "Haz clic sobre las letras para cambiar el subtítulo (también abre el panel lateral)"
                : undefined
            }
            style={{
              whiteSpace: "pre-line",
              color: section?.subtitleColor || section?.style?.subtitleColor || undefined,
              ...(viewport === "mobile" &&
              (section?.mobileSubtitleFontSize || section?.style?.mobileSubtitleFontSize)
                ? {
                    fontSize:
                      section?.mobileSubtitleFontSize ||
                      section?.style?.mobileSubtitleFontSize,
                  }
                : section?.subtitleFontSize || section?.style?.subtitleFontSize
                ? { fontSize: section?.subtitleFontSize || section?.style?.subtitleFontSize }
                : {}),
            }}
            className={`about-hero-anim ${
              viewport === "mobile"
                ? "text-sm sm:text-base text-neutral-600 dark:text-neutral-400 font-normal leading-relaxed mb-4"
                : "text-lg md:text-xl text-neutral-600 dark:text-neutral-400 font-normal leading-relaxed max-w-3xl"
            } whitespace-pre-line ${
              isEditMode
                ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500 focus:bg-emerald-50/20 transition-all"
                : ""
            }`}
          >
            {isEditMode ? subtitle : translate(subtitle)}
          </p>
        )}
      </header>

      {/* BENTO GRID ASIMÉTRICO APPLE HIG */}
      {(() => {
        const carouselConfig = section.style?.carousel || section.carousel || {};
        const isOneByOne = carouselConfig.slideOneByOne !== false;

        const renderMobileBento = () => (
          <MobileCardCarousel
            itemCount={displayCards.length}
            className="w-full min-w-0"
            showArrows={carouselConfig.showArrows !== false}
            autoPlay={Boolean(carouselConfig.autoPlay)}
            autoPlayInterval={carouselConfig.autoPlayInterval || 3500}
            slideOneByOne={isOneByOne}
            peek={Boolean(carouselConfig.peek)}
          >
            {displayCards.map((card, idx) => (
              <div
                key={card.id || idx}
                className="w-full min-w-0"
              >
                <BentoCardItem
                  card={card}
                  cardIndex={idx}
                  sectionId={section?.id}
                  isEditMode={isEditMode}
                  renderIcon={renderIcon}
                  translate={translate}
                  isMobile={true}
                  onSelect={onSelect}
                  onUpdateSection={onUpdateSection}
                  allCards={displayCards}
                  focusField={focusField}
                />
              </div>
            ))}
          </MobileCardCarousel>
        );

        const renderDesktopBentoGrid = (extraClasses = "") => (
          <div
            data-editable="block"
            data-editable-type="container"
            className={`bento-grid bento-desktop-grid grid-cols-1 md:grid-cols-12 auto-rows-auto gap-5 md:gap-6 ${extraClasses}`}
          >
            {displayCards.map((card, idx) => {
              const colSpan = card.colSpan || (idx === 0 ? 8 : idx === 1 ? 4 : 12);
              let colClass = "md:col-span-12";
              if (colSpan === 8) colClass = "md:col-span-8";
              else if (colSpan === 7) colClass = "md:col-span-7";
              else if (colSpan === 5) colClass = "md:col-span-5";
              else if (colSpan === 4) colClass = "md:col-span-4";
              else if (colSpan === 6) colClass = "md:col-span-6";

              return (
                <div key={card.id || idx} className={`${colClass} flex`}>
                  <BentoCardItem
                    card={card}
                    cardIndex={idx}
                    sectionId={section?.id}
                    isEditMode={isEditMode}
                    renderIcon={renderIcon}
                    translate={translate}
                    isMobile={false}
                    onSelect={onSelect}
                    onUpdateSection={onUpdateSection}
                    allCards={displayCards}
                    focusField={focusField}
                  />
                </div>
              );
            })}
          </div>
        );

        if (isEditMode) {
          if (viewport === "mobile") {
            return renderMobileBento();
          }
          return renderDesktopBentoGrid("grid");
        }

        return (
          <>
            <div className="block md:hidden w-full bento-mobile-carousel">
              {renderMobileBento()}
            </div>
            {renderDesktopBentoGrid("hidden md:grid")}
          </>
        );
      })()}
    </section>
  );
}

function BentoCardItem({
  card,
  cardIndex = 0,
  sectionId,
  isEditMode,
  renderIcon,
  translate,
  isMobile = false,
  onSelect = () => {},
  onUpdateSection = () => {},
  allCards = [],
  focusField = () => {},
}) {
  const cardRef = useRef(null);
  const spotlightRef = useRef(null);

  const semanticCardId =
    card.id === "card-story" || card.id === "card-pantera" || card.id === "card-philosophy"
      ? card.id
      : cardIndex === 0
      ? "card-story"
      : cardIndex === 1
      ? "card-pantera"
      : cardIndex === 2
      ? "card-philosophy"
      : card.id || `card-bento-${cardIndex + 1}`;

  const isDark =
    card.style === "dark" ||
    card.visualPreset === "pantera" ||
    semanticCardId === "card-pantera";
  const isEditorialHorizontal =
    (card.colSpan === 12 || semanticCardId === "card-philosophy") && !isMobile;
  const isPanteraCard =
    card.visualPreset === "pantera" || semanticCardId === "card-pantera";

  // Interactive Apple Spotlight + Subtle 3D Tilt with GSAP
  const handleMouseMove = (e) => {
    if (isMobile || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (spotlightRef.current) {
      spotlightRef.current.style.background = isDark
        ? `radial-gradient(520px circle at ${x}px ${y}px, rgba(255, 94, 0, 0.14), rgba(255, 255, 255, 0.04) 45%, transparent 80%)`
        : `radial-gradient(520px circle at ${x}px ${y}px, rgba(255, 94, 0, 0.07), rgba(15, 23, 42, 0.03) 45%, transparent 80%)`;
      spotlightRef.current.style.opacity = "1";
    }

    if (!isEditMode) {
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = ((y - centerY) / centerY) * -1.8;
      const rotateY = ((x - centerX) / centerX) * 1.8;
      gsap.to(cardRef.current, {
        rotateX,
        rotateY,
        transformPerspective: 1100,
        duration: 0.45,
        ease: "power3.out",
        overwrite: "auto",
      });
    }
  };

  const handleMouseLeave = () => {
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = "0";
    }
    if (!isMobile && cardRef.current && !isEditMode) {
      gsap.to(cardRef.current, {
        rotateX: 0,
        rotateY: 0,
        duration: 0.65,
        ease: "power3.out",
        overwrite: "auto",
      });
    }
  };

  const updateCardProperty = (key, value) => {
    const newCards = [...allCards];
    newCards[cardIndex] = { ...newCards[cardIndex], [key]: value };
    onUpdateSection(sectionId, { cards: newCards });
  };

  return (
    <article
      id={semanticCardId}
      ref={cardRef}
      data-editable="block"
      data-editable-type="container"
      style={{ opacity: 1, visibility: "visible" }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={
        isEditMode
          ? (e) => {
              e.stopPropagation();
              onSelect("section", sectionId);
            }
          : undefined
      }
      className={`antigravity-bento-item ${
        isMobile ? "bento-mobile-card" : "bento-desktop-card"
      } w-full h-full min-w-0 p-1 sm:p-1.5 rounded-3xl md:rounded-[2rem] border transition-shadow duration-500 relative overflow-hidden group ${
        isDark
          ? "bg-neutral-950/90 border-white/10 shadow-2xl"
          : "bg-neutral-100/80 dark:bg-neutral-900/70 border-neutral-200/80 dark:border-white/10 shadow-xl hover:shadow-2xl"
      }`}
    >
      {/* Inner Core (Apple Double-Bezel + Top Specular Highlight + Glassmorphism) */}
      <div
        className={`relative w-full h-full min-w-0 rounded-[calc(1.5rem-0.375rem)] md:rounded-[calc(2rem-0.375rem)] ${
          isMobile ? "p-4 sm:p-5" : "p-4 sm:p-6 md:p-10"
        } flex ${
          isEditorialHorizontal
            ? "flex-col lg:flex-row lg:items-center lg:justify-between gap-6 lg:gap-8"
            : "flex-col justify-between"
        } ${isMobile ? "min-h-[220px]" : "min-h-[260px] sm:min-h-[320px] md:min-h-[380px]"} overflow-hidden backdrop-blur-xl ${
          isDark
            ? "bg-gradient-to-br from-neutral-900 via-neutral-950 to-black text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.16)]"
            : "bg-white/90 dark:bg-neutral-900/85 text-neutral-900 dark:text-neutral-100 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.12)]"
        }`}
      >
        {/* Interactive Cursor Spotlight Layer */}
        <div
          ref={spotlightRef}
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 z-0"
          aria-hidden="true"
        />

        {/* Ambient Subtle Corner Glow for Dark / Panther Card */}
        {isDark && (
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#FF5E00]/15 blur-3xl z-0"
            aria-hidden="true"
          />
        )}

        {/* Main Content Column */}
        <div
          className={`relative z-10 flex flex-col justify-between min-w-0 w-full ${
            isEditorialHorizontal ? "lg:max-w-3xl" : "w-full"
          }`}
        >
          <div className="w-full min-w-0">
            {/* Top Bar: Icon + Eyebrow Pill Badge */}
            <div className="flex items-center justify-between gap-2.5 mb-4 sm:mb-5 w-full min-w-0">
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-2xl flex items-center justify-center shadow-sm border shrink-0 transition-transform duration-500 group-hover:scale-105 ${
                  isDark
                    ? "bg-white/10 border-white/15 text-[#FF5E00]"
                    : "bg-neutral-900 text-white border-neutral-800 dark:bg-white dark:text-neutral-900"
                }`}
              >
                {renderIcon(card.icon)}
              </div>

              {card.eyebrow && (
                <span
                  id={`bento-card-${cardIndex}-eyebrow-canvas`}
                  data-editable="block"
                  data-editable-type="text"
                  suppressHydrationWarning
                  contentEditable={isEditMode}
                  suppressContentEditableWarning={true}
                  onClick={
                    isEditMode
                      ? (e) => {
                          e.stopPropagation();
                          onSelect("section", sectionId);
                          focusField(`bento-card-${cardIndex}-eyebrow`);
                        }
                      : undefined
                  }
                  onBlur={
                    isEditMode
                      ? (e) => {
                          const text = e.currentTarget.innerText.trim();
                          if (text !== card.eyebrow) {
                            updateCardProperty("eyebrow", text);
                          }
                        }
                      : undefined
                  }
                  style={{
                    color: card.eyebrowColor || undefined,
                    ...(isMobile && card.mobileEyebrowFontSize
                      ? { fontSize: card.mobileEyebrowFontSize }
                      : card.eyebrowFontSize
                      ? { fontSize: card.eyebrowFontSize }
                      : {}),
                  }}
                  className={`px-2.5 sm:px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-mono font-semibold uppercase tracking-wider border truncate max-w-[calc(100%-3.25rem)] select-text ${
                    isDark
                      ? "bg-white/[0.06] border-white/10 text-neutral-300"
                      : "bg-neutral-900/[0.04] dark:bg-white/[0.06] border-neutral-200/80 dark:border-white/10 text-neutral-600 dark:text-neutral-300"
                  } ${
                    isEditMode
                      ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded"
                      : ""
                  }`}
                >
                  {isEditMode ? card.eyebrow : translate(card.eyebrow)}
                </span>
              )}
            </div>

            {/* Imagen personalizada subida o Marco Simbólico de La Pantera */}
            {card.image ? (
              <figure
                data-editable="block"
                data-editable-type="image"
                className="mb-6 w-full h-44 sm:h-48 rounded-2xl overflow-hidden border border-neutral-200/60 dark:border-white/10 shadow-md relative"
              >
                <img
                  src={card.image}
                  alt={card.title || "YOU GOT THIS"}
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </figure>
            ) : null}

            {/* Título de la tarjeta */}
            {card.svg && card.svg.trim().length > 0 ? (
              <div
                data-editable="block"
                data-editable-type="image"
                className="mb-3 inline-block cursor-pointer"
                onClick={
                  isEditMode
                    ? (e) => {
                        e.stopPropagation();
                        onSelect("section", sectionId);
                        focusField(`bento-card-${cardIndex}-title`);
                      }
                    : undefined
                }
              >
                <InlineSvg
                  svg={card.svg}
                  height={card.svgHeight || "32px"}
                  colorMode={card.svgColorMode || (isDark ? "white" : "original")}
                  alt={card.title || "Bento Card Graphic"}
                />
              </div>
            ) : (
              <h3
                id={`bento-card-${cardIndex}-title-canvas`}
                data-editable="block"
                data-editable-type="text"
                suppressHydrationWarning
                contentEditable={isEditMode}
                suppressContentEditableWarning={true}
                onClick={
                  isEditMode
                    ? (e) => {
                        e.stopPropagation();
                        onSelect("section", sectionId);
                        focusField(`bento-card-${cardIndex}-title`);
                      }
                    : undefined
                }
                onBlur={
                  isEditMode
                    ? (e) => {
                        const text = e.currentTarget.innerText.trim();
                        if (text !== card.title) {
                          updateCardProperty("title", text);
                        }
                      }
                    : undefined
                }
                title={
                  isEditMode
                    ? "Haz clic sobre las letras para cambiar el título (también abre el panel lateral)"
                    : undefined
                }
                style={{
                  color: card.titleColor || undefined,
                  ...(isMobile && card.mobileTitleFontSize
                    ? { fontSize: card.mobileTitleFontSize }
                    : card.titleFontSize
                    ? { fontSize: card.titleFontSize }
                    : {}),
                }}
                className={`${
                  isMobile ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl"
                } font-bold tracking-tight mb-2.5 sm:mb-3 break-words leading-snug w-full min-w-0 select-text ${
                  card.titleColor
                    ? ""
                    : isDark
                    ? "text-white"
                    : "text-neutral-950 dark:text-white"
                } ${
                  isEditMode
                    ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500 focus:bg-emerald-50/10 transition-all"
                    : ""
                }`}
              >
                {isEditMode ? card.title : translate(card.title)}
              </h3>
            )}

            {/* Descripción */}
            <p
              id={`bento-card-${cardIndex}-desc-canvas`}
              data-editable="block"
              data-editable-type="text"
              suppressHydrationWarning
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onClick={
                isEditMode
                  ? (e) => {
                      e.stopPropagation();
                      onSelect("section", sectionId);
                      focusField(`bento-card-${cardIndex}-description`);
                    }
                  : undefined
              }
              onBlur={
                isEditMode
                  ? (e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (text !== card.description) {
                        updateCardProperty("description", text);
                      }
                    }
                  : undefined
              }
              title={
                isEditMode
                  ? "Haz clic sobre las letras para cambiar la descripción (también abre el panel lateral)"
                  : undefined
              }
              style={{
                color: card.descriptionColor || undefined,
                ...(isMobile && card.mobileDescriptionFontSize
                  ? { fontSize: card.mobileDescriptionFontSize }
                  : card.descriptionFontSize
                  ? { fontSize: card.descriptionFontSize }
                  : {}),
              }}
              className={`${
                isMobile ? "text-xs sm:text-sm" : "text-sm sm:text-base"
              } font-normal leading-relaxed max-w-2xl break-words w-full min-w-0 select-text ${
                card.descriptionColor
                  ? ""
                  : isDark
                  ? "text-neutral-300"
                  : "text-neutral-600 dark:text-neutral-300"
              } ${
                isEditMode
                  ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500 focus:bg-emerald-50/10 transition-all"
                  : ""
              }`}
            >
              {isEditMode ? card.description : translate(card.description)}
            </p>
          </div>

          {/* Etiquetas de Microcontexto (Pill Tags) */}
          {Array.isArray(card.tags) && card.tags.length > 0 && (
            <div
              id={`bento-card-${cardIndex}-tags-canvas`}
              onClick={
                isEditMode
                  ? (e) => {
                      e.stopPropagation();
                      onSelect("section", sectionId);
                      focusField(`bento-card-${cardIndex}-tags`);
                    }
                  : undefined
              }
              className={`mt-4 sm:mt-5 pt-3 sm:pt-4 flex flex-wrap gap-1.5 sm:gap-2 w-full min-w-0 ${
                isEditMode ? "cursor-pointer hover:opacity-90" : ""
              }`}
            >
              {card.tags.map((tag, tIdx) => (
                <span
                  key={tIdx}
                  style={card.tagsFontSize ? { fontSize: card.tagsFontSize } : undefined}
                  className={`px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[10px] sm:text-xs font-medium border truncate max-w-full select-text ${
                    isDark
                      ? "bg-white/[0.06] border-white/10 text-neutral-200"
                      : "bg-neutral-900/[0.03] dark:bg-white/[0.05] border-neutral-200/90 dark:border-white/10 text-neutral-700 dark:text-neutral-300"
                  }`}
                >
                  {translate(tag)}
                </span>
              ))}
            </div>
          )}

          {/* Botón táctil responsive (Button-in-Button Apple Style) */}
          {card.button && card.button.enabled !== false && card.button.text && (
            <div className="mt-6 md:mt-8 pt-2">
              <Link
                href={isEditMode ? "#" : card.button.url || "#"}
                onClick={
                  isEditMode
                    ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onSelect("section", sectionId);
                        focusField(`bento-card-${cardIndex}-button`);
                      }
                    : undefined
                }
                className={`group/btn inline-flex items-center justify-between gap-3.5 pl-5 pr-2 py-2 rounded-full border transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] select-none ${
                  isDark
                    ? "bg-white text-neutral-950 border-white hover:bg-neutral-100 shadow-lg"
                    : "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-900 dark:border-white hover:bg-neutral-800 shadow-md"
                }`}
              >
                <span
                  data-editable="block"
                  data-editable-type="text"
                  suppressHydrationWarning
                  contentEditable={isEditMode}
                  suppressContentEditableWarning={true}
                  onClick={
                    isEditMode
                      ? (e) => {
                          e.stopPropagation();
                          onSelect("section", sectionId);
                          focusField(`bento-card-${cardIndex}-button`);
                        }
                      : undefined
                  }
                  onBlur={
                    isEditMode
                      ? (e) => {
                          const text = e.currentTarget.innerText.trim();
                          if (text !== card.button?.text) {
                            const newCards = [...allCards];
                            newCards[cardIndex] = {
                              ...newCards[cardIndex],
                              button: { ...(newCards[cardIndex].button || {}), text },
                            };
                            onUpdateSection(sectionId, { cards: newCards });
                          }
                        }
                      : undefined
                  }
                  title={isEditMode ? "Haz clic para cambiar el texto del botón" : undefined}
                  style={{ color: card.button?.textColor || undefined }}
                  className={`font-semibold text-xs md:text-sm tracking-tight ${
                    isEditMode
                      ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500"
                      : ""
                  }`}
                >
                  {isEditMode ? card.button.text : translate(card.button.text)}
                </span>
                <span
                  style={{ color: card.button?.textColor || undefined }}
                  className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover/btn:translate-x-0.5 group-hover/btn:scale-105 ${
                    isDark
                      ? "bg-neutral-950 text-white"
                      : "bg-white/15 dark:bg-neutral-950/15 text-current"
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          )}
        </div>

        {/* Firma Editable para la Carta / Cierre del Equipo (Disponible para cualquier tarjeta Bento) */}
        {(card.signature || card.signatureRole || card.showSignature || card.colSpan === 12 || semanticCardId === "card-philosophy") && (
          <footer
            data-editable="block"
            data-editable-type="container"
            className={`relative z-10 ${
              isEditorialHorizontal
                ? "lg:min-w-[280px] lg:border-l lg:border-neutral-200/80 dark:lg:border-white/10 lg:pl-8 pt-6 lg:pt-0 border-t lg:border-t-0 border-neutral-200/80 dark:border-white/10"
                : "mt-6 pt-5 border-t border-neutral-200/80 dark:border-white/10"
            } flex flex-col justify-center`}
          >
            <span
              id={`bento-card-${cardIndex}-signature-badge-canvas`}
              data-editable="block"
              data-editable-type="text"
              suppressHydrationWarning
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onClick={
                isEditMode
                  ? (e) => {
                      e.stopPropagation();
                      onSelect("section", sectionId);
                      focusField(`bento-card-${cardIndex}-signature-badge`);
                    }
                  : undefined
              }
              onBlur={
                isEditMode
                  ? (e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (text !== (card.signatureBadge || "FIRMA OFICIAL")) {
                        updateCardProperty("signatureBadge", text);
                      }
                    }
                  : undefined
              }
              className={`text-[10px] font-mono uppercase tracking-[0.2em] text-[#FF5E00] font-semibold mb-1.5 select-text ${
                isEditMode
                  ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1"
                  : ""
              }`}
            >
              {isEditMode ? card.signatureBadge || "FIRMA OFICIAL" : translate(card.signatureBadge || "FIRMA OFICIAL")}
            </span>
            <p
              id={`bento-card-${cardIndex}-signature-canvas`}
              data-editable="block"
              data-editable-type="text"
              suppressHydrationWarning
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onClick={
                isEditMode
                  ? (e) => {
                      e.stopPropagation();
                      onSelect("section", sectionId);
                      focusField(`bento-card-${cardIndex}-signature`);
                    }
                  : undefined
              }
              onBlur={
                isEditMode
                  ? (e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (text !== (card.signature || "El equipo de Puro Reset.")) {
                        updateCardProperty("signature", text);
                      }
                    }
                  : undefined
              }
              style={{
                color: card.signatureColor || undefined,
                ...(isMobile && card.mobileSignatureFontSize
                  ? { fontSize: card.mobileSignatureFontSize }
                  : card.signatureFontSize
                  ? { fontSize: card.signatureFontSize }
                  : {}),
              }}
              className={`text-xl sm:text-2xl font-serif italic font-semibold tracking-tight select-text ${
                card.signatureColor
                  ? ""
                  : isDark
                  ? "text-white"
                  : "text-neutral-950 dark:text-white"
              } ${
                isEditMode
                  ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500 focus:bg-emerald-50/10 transition-all"
                  : ""
              }`}
            >
              {isEditMode
                ? card.signature || "El equipo de Puro Reset."
                : translate(card.signature || "El equipo de Puro Reset.")}
            </p>
            <p
              id={`bento-card-${cardIndex}-role-canvas`}
              data-editable="block"
              data-editable-type="text"
              suppressHydrationWarning
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onClick={
                isEditMode
                  ? (e) => {
                      e.stopPropagation();
                      onSelect("section", sectionId);
                      focusField(`bento-card-${cardIndex}-role`);
                    }
                  : undefined
              }
              onBlur={
                isEditMode
                  ? (e) => {
                      const text = e.currentTarget.innerText.trim();
                      if (
                        text !==
                        (card.signatureRole || "Fundadores & Equipo • De Noxa a Puro Reset")
                      ) {
                        updateCardProperty("signatureRole", text);
                      }
                    }
                  : undefined
              }
              style={{
                color: card.signatureRoleColor || undefined,
                ...(isMobile && card.mobileSignatureRoleFontSize
                  ? { fontSize: card.mobileSignatureRoleFontSize }
                  : card.signatureRoleFontSize
                  ? { fontSize: card.signatureRoleFontSize }
                  : {}),
              }}
              className={`text-xs select-text mt-1 ${
                card.signatureRoleColor
                  ? ""
                  : isDark
                  ? "text-neutral-400"
                  : "text-neutral-500 dark:text-neutral-400"
              } ${
                isEditMode
                  ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1 focus:outline-solid focus:outline-2 focus:outline-emerald-500 focus:bg-emerald-50/10 transition-all"
                  : ""
              }`}
            >
              {isEditMode
                ? card.signatureRole || "Fundadores & Equipo • De Noxa a Puro Reset"
                : translate(card.signatureRole || "Fundadores & Equipo • De Noxa a Puro Reset")}
            </p>
          </footer>
        )}
      </div>
    </article>
  );
}
