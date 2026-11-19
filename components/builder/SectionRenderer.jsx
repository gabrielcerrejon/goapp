"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import ContainerRenderer from "./ContainerRenderer";
import AntigravityBentoSection from "./AntigravityBentoSection";
import InteractiveComplexSection from "./interactive-complex/InteractiveComplexSection";
import BrandMarqueeSection from "./BrandMarqueeSection";
import BrandsSection from "./BrandsSection";
import EditorialSplitSection from "./EditorialSplitSection";
import EditorialLetterSection from "./EditorialLetterSection";
import RealReviewsSection from "./RealReviewsSection";
import YouGotThisHeroSection from "./YouGotThisHeroSection";
import FacetsDashboardSection from "./FacetsDashboardSection";
import HabitArchitectureSection from "./HabitArchitectureSection";
import YouGotThisCtaSection from "./YouGotThisCtaSection";
import { Monitor, Tablet, Smartphone, Eye, EyeOff, Copy, Trash2, AlertCircle, Plus, Maximize2, ChevronDown } from "lucide-react";
import { useScrollMotion } from "@/lib/motion/scrollMotion";
import { SECTION_TYPES } from "@/lib/builder/schema";
import InteractiveGradientBackground from "./InteractiveGradientBackground";
import SectionHeightResizeHandle from "./SectionHeightResizeHandle";
import { useAdaptivePerformance } from "@/lib/motion/performance";
import useTheme from "@/hooks/useTheme";
import { isDarkColor } from "@/lib/utils/colorContrast";
import { parsePosition, formatPosition } from "@/components/admin/BackgroundImagePositioner";
import { normalizeSection } from "@/lib/builder/viewport";
import { getCropData, computeCropStyles } from "@/lib/builder/cropUtils";

const SECTION_WIDTH_OPTIONS = [
  { val: "max-w-4xl", label: "Estrecho", desc: "896px" },
  { val: "max-w-5xl", label: "Mediano", desc: "1024px" },
  { val: "max-w-6xl", label: "Estándar", desc: "1152px" },
  { val: "max-w-7xl", label: "Amplio", desc: "1280px" },
  { val: "max-w-[1440px]", label: "Ultra", desc: "1440px" },
  { val: "max-w-full px-4 sm:px-6 md:px-8", label: "Completo", desc: "100%" },
];

export default function SectionRenderer({
  section: rawSection,
  isFirst = false,
  hasPrevDivider = false,
  sharedData = {},
  mode = "live",
  viewport = "desktop",
  selectedId = null,
  onSelect = () => {},
  onUpdateElement = () => {},
  onDeleteElement = () => {},
  onDuplicateElement = () => {},
  onQuickAction = () => {},
  onUpdateSection = () => {},
}) {
  if (!rawSection) return null;

  const section = normalizeSection(rawSection);
  const isEditMode = mode === "edit";
  const isSelected = selectedId === section.id;

  const { style = {}, containers = [], visibility = {}, responsive = {}, animation = {}, viewports = {} } = section;
  const deskVp = viewports.desktop || {};
  const tabVp = viewports.tablet || {};
  const mobVp = viewports.mobile || {};
  const activeVp = viewport === "mobile" ? mobVp : viewport === "tablet" ? tabVp : deskVp;

  const [showWidthMenu, setShowWidthMenu] = useState(false);

  const currentWidthVal = section.style?.maxWidth || "max-w-7xl";
  const currentWidthLabel =
    SECTION_WIDTH_OPTIONS.find((opt) => opt.val === currentWidthVal)?.label ||
    (currentWidthVal.startsWith("max-w-") ? currentWidthVal.replace("max-w-", "") : "Personalizado");

  const handleApplyWidth = (newWidth) => {
    const updatedContainers = (section.containers || []).map((cont) => ({
      ...cont,
      style: { ...(cont.style || {}), maxWidth: newWidth },
    }));
    onUpdateSection(section.id, {
      style: { ...(section.style || {}), maxWidth: newWidth },
      containers: updatedContainers,
    });
  };

  const { isLowTier } = useAdaptivePerformance();
  const motionRef = useScrollMotion(animation?.type || "none", isEditMode);

  // Background image coordinates
  const hasBgImage = Boolean((style.backgroundType === "image" || style.backgroundType === "gif") && style.backgroundImage);
  const desktopPosRaw = deskVp.backgroundPosition || deskVp.objectPosition || style.backgroundPositionDesktop || style.objectPositionDesktop || style.backgroundPosition || style.objectPosition || "50% 50%";
  const tabletPosRaw = tabVp.backgroundPosition || tabVp.objectPosition || style.backgroundPositionTablet || style.objectPositionTablet || desktopPosRaw;
  const mobilePosRaw = mobVp.backgroundPosition || mobVp.objectPosition || style.backgroundPositionMobile || style.objectPositionMobile || "50% 50%";

  const desktopPos = parsePosition(desktopPosRaw);
  const tabletPos = parsePosition(tabletPosRaw);
  const mobilePos = parsePosition(mobilePosRaw);

  const activeDevicePos = viewport === "mobile" ? mobilePos : viewport === "tablet" ? tabletPos : desktopPos;

  // Canonical visibility check across Desktop, Tablet and Mobile
  const isHiddenOnAll =
    (visibility.desktop === false && visibility.tablet === false && visibility.mobile === false) ||
    visibility.active === false ||
    (responsive.hideOnDesktop === true && responsive.hideOnTablet === true && responsive.hideOnMobile === true) ||
    (deskVp.hidden === true && tabVp.hidden === true && mobVp.hidden === true);

  const showOnDesktop = !isHiddenOnAll && visibility.desktop !== false && responsive.hideOnDesktop !== true && deskVp.hidden !== true;
  const showOnTablet = !isHiddenOnAll && visibility.tablet !== false && responsive.hideOnTablet !== true && tabVp.hidden !== true;
  const showOnMobile = !isHiddenOnAll && visibility.mobile !== false && responsive.hideOnMobile !== true && mobVp.hidden !== true;

  // In live storefront:
  if (mode === "live") {
    if (!showOnDesktop && !showOnTablet && !showOnMobile) {
      return null;
    }
  }

  // In edit mode canvas:
  // If the user selected a specific viewport, hide sections that are not visible on it unless this section is currently selected
  if (isEditMode) {
    if (viewport === "mobile" && !showOnMobile && !isSelected) {
      return null;
    }
    if (viewport === "tablet" && !showOnTablet && !isSelected) {
      return null;
    }
    if (viewport === "desktop" && !showOnDesktop && !isSelected) {
      return null;
    }
    if (isHiddenOnAll && !isSelected) {
      return null;
    }
  }

  // Visibility classes for live storefront
  let visibilityClasses = "";
  if (showOnDesktop && showOnTablet && showOnMobile) {
    visibilityClasses = "";
  } else if (showOnDesktop && !showOnTablet && !showOnMobile) {
    visibilityClasses = " hidden lg:block";
  } else if (!showOnDesktop && showOnTablet && !showOnMobile) {
    visibilityClasses = " hidden md:block lg:hidden";
  } else if (!showOnDesktop && !showOnTablet && showOnMobile) {
    visibilityClasses = " block md:hidden";
  } else if (showOnDesktop && showOnTablet && !showOnMobile) {
    visibilityClasses = " hidden md:block";
  } else if (showOnDesktop && !showOnTablet && showOnMobile) {
    visibilityClasses = " block md:hidden lg:block";
  } else if (!showOnDesktop && showOnTablet && showOnMobile) {
    visibilityClasses = " block lg:hidden";
  }

  const isComplex =
    section.type === SECTION_TYPES.INTERACTIVE_COMPLEX ||
    section.type === "interactive-complex" ||
    section.type === SECTION_TYPES.JAGUAR_PAW ||
    section.type === "jaguar_paw" ||
    section.variant === "jaguar-paw" ||
    section.id === "sec_jaguar_paw_canonical" ||
    section.type === SECTION_TYPES.BLACK_FRIDAY ||
    section.type === "black_friday" ||
    section.variant === "black-friday" ||
    section.id === "sec_black_friday_canonical";

  const isPawSection =
    section.type === SECTION_TYPES.JAGUAR_PAW ||
    section.type === "jaguar_paw" ||
    section.variant === "jaguar-paw" ||
    section.id === "sec_jaguar_paw_canonical";

  const isYgtSection =
    section.id === "sec_ygt_hero" ||
    section.type === "ygt_hero" ||
    section.id === "sec_ygt_dashboard" ||
    section.type === "ygt_dashboard" ||
    section.type === "facets_preview" ||
    section.id === "sec_ygt_pillars" ||
    section.type === "ygt_pillars" ||
    section.id === "sec_ygt_cta" ||
    section.type === "ygt_cta";

  const isSelfPadded =
    isComplex ||
    isYgtSection ||
    section.type === SECTION_TYPES.BRANDS ||
    section.type === "brands" ||
    section.type === SECTION_TYPES.BRAND_MARQUEE ||
    section.type === "brand_marquee" ||
    section.id === "sec_brand_marquee_canonical" ||
    section.type === "about_letter" ||
    section.type === "letter" ||
    section.id === "about-sec-carta";

  const paddingYClass = isSelfPadded ? "" : "section-responsive-padding";

  const themeContext = useTheme();
  const isDarkTheme = sharedData?.isDarkTheme !== undefined
    ? Boolean(sharedData.isDarkTheme)
    : (sharedData?.previewTheme ? sharedData.previewTheme === "dark" : themeContext?.resolvedTheme === "dark");

  const activeSectionBgColor = activeVp.backgroundColor || style.backgroundColor;

  // Background style computation: Solid, Gradient, Pattern or Image
  const getSectionBg = () => {
    if (isComplex && (!activeSectionBgColor || (style.backgroundType !== "solid" && style.backgroundType !== "image" && style.backgroundType !== "gif"))) {
      if (isPawSection) {
        return { backgroundColor: isDarkTheme ? (activeSectionBgColor || "#060A14") : "var(--main-bg, #ffffff)" };
      }
      return {};
    }
    const bgType = style.backgroundType || "solid";

    if (bgType === "image" || bgType === "gif") {
      return {
        backgroundColor: activeSectionBgColor || "#050608",
      };
    }

    if (bgType === "gradient") {
      const from = style.gradientFrom || activeSectionBgColor || (isDarkTheme ? "#090d16" : "#0f172a");
      const to = style.gradientTo || "#2563eb";
      const direction = style.gradientDirection || "135deg";
      return {
        background: `linear-gradient(${direction}, ${from}, ${to})`,
      };
    }

    if (bgType === "pattern") {
      let bg = style.patternBg || activeSectionBgColor || (isDarkTheme ? "#09090b" : "#ffffff");
      let patternCol = style.patternColor || (isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "#cbd5e1");
      if (isDarkTheme && (bg.toLowerCase() === "#ffffff" || bg.toLowerCase() === "#fff" || bg === "white")) {
        bg = "#09090b";
        patternCol = "rgba(255, 255, 255, 0.08)";
      }
      const pType = style.patternType || "dots";

      switch (pType) {
        case "dots":
          return {
            backgroundColor: bg,
            backgroundImage: `radial-gradient(${patternCol} 1.5px, transparent 1.5px)`,
            backgroundSize: "20px 20px",
          };
        case "grid":
          return {
            backgroundColor: bg,
            backgroundImage: `linear-gradient(to right, ${patternCol} 1px, transparent 1px), linear-gradient(to bottom, ${patternCol} 1px, transparent 1px)`,
            backgroundSize: "24px 24px",
          };
        case "stripes":
          return {
            backgroundColor: bg,
            backgroundImage: `repeating-linear-gradient(45deg, transparent, transparent 10px, ${patternCol} 10px, ${patternCol} 11px)`,
          };
        case "waves":
          return {
            backgroundColor: bg,
            backgroundImage: `radial-gradient(circle at 100% 50%, transparent 20%, ${patternCol} 21%, ${patternCol} 25%, transparent 26%), radial-gradient(circle at 0% 50%, transparent 20%, ${patternCol} 21%, ${patternCol} 25%, transparent 26%)`,
            backgroundSize: "30px 30px",
          };
        case "plus":
          return {
            backgroundColor: bg,
            backgroundImage: `radial-gradient(${patternCol} 2px, transparent 2px), radial-gradient(${patternCol} 2px, transparent 2px)`,
            backgroundSize: "32px 32px",
            backgroundPosition: "0 0, 16px 16px",
          };
        default:
          return {
            backgroundColor: bg,
            backgroundImage: `radial-gradient(${patternCol} 1.5px, transparent 1.5px)`,
            backgroundSize: "20px 20px",
          };
      }
    }

    if (bgType === "interactive_gradient" || bgType === "interactive-gradient") {
      return {
        backgroundColor: style.gradientFrom || activeSectionBgColor || "#090d16",
      };
    }

    // Solid
    if (activeSectionBgColor && (activeSectionBgColor.startsWith("#") || activeSectionBgColor.startsWith("rgb"))) {
      const isCategoriesSec = section.type === SECTION_TYPES.CATEGORIES || section.type === "categories";
      // Adaptabilidad reactiva al tema (Dark vs Light)
      if (isCategoriesSec || isPawSection || !style.isCustomBgColor) {
        if (isDarkTheme) {
          // En modo oscuro: si el color configurado es claro (#ffffff, #fafafa, etc.), pasar a tono oscuro
          if (!isDarkColor(activeSectionBgColor) || activeSectionBgColor.toLowerCase() === "#ffffff" || activeSectionBgColor.toLowerCase() === "#fafafa" || activeSectionBgColor.toLowerCase() === "#f5f5f5") {
            return { backgroundColor: isPawSection ? "#060A14" : "var(--main-bg, #09090b)" };
          }
          return { backgroundColor: activeSectionBgColor };
        } else {
          // En modo claro: si el color configurado es oscuro (#0A1128, etc.) o es categorías o huella de jaguar, pasar a fondo claro
          if (isDarkColor(activeSectionBgColor) || isCategoriesSec || isPawSection) {
            return { backgroundColor: "var(--main-bg, #ffffff)" };
          }
          return { backgroundColor: activeSectionBgColor };
        }
      }
      return { backgroundColor: activeSectionBgColor };
    }
    return isDarkTheme ? { backgroundColor: "var(--main-bg, #09090b)" } : { backgroundColor: "var(--main-bg, #ffffff)" };
  };

  const computedBg = getSectionBg();
  const isInteractiveGradient = !isComplex && (style.backgroundType === "interactive_gradient" || style.backgroundType === "interactive-gradient");

  // Determinar si el fondo resultante de la sección es oscuro o claro
  const effectiveBgColor = computedBg.backgroundColor || (isDarkTheme ? (sharedData?.storeConfig?.themeDarkTone || "#09090b") : (sharedData?.storeConfig?.themeLightTone || "#ffffff"));
  const isImageBg = style.backgroundType === "image" || style.backgroundType === "gif";
  const isSectionBgDark = computedBg.background || isInteractiveGradient
    ? true
    : isImageBg
    ? (style.isDarkBackground !== undefined ? Boolean(style.isDarkBackground) : isDarkColor(effectiveBgColor, isDarkTheme))
    : isDarkColor(effectiveBgColor, isDarkTheme);

  const autoTextColor = isSectionBgDark ? "#f4f4f5" : "#09090b";

  const isHeroSection = section.type === "hero" || section.id === "sec_muzw8god_fmtl" || section.type === "hero_image";
  const defaultHeroHeightMobile = "580px";
  const defaultHeroHeightTablet = "720px";
  const defaultHeroHeightDesktop = "860px";

  const isSpecialSelfContained =
    isComplex ||
    isPawSection ||
    section.type === SECTION_TYPES.BRAND_MARQUEE ||
    section.type === "brand_marquee" ||
    section.id === "sec_brand_marquee_canonical" ||
    section.type === "about_letter" ||
    section.type === "letter" ||
    section.id === "about-sec-carta";

  const rawMinH = isSpecialSelfContained ? null : (activeVp.minHeight ?? style.minHeight ?? style.frameHeight);
  const configuredFrameHeight = rawMinH
    ? (typeof rawMinH === "number" ? `${rawMinH}px` : rawMinH)
    : null;

  // En secciones hero o con imagen de fondo, permitir estrechar libremente la sección mediante la frontera o el inspector,
  // recortando la imagen de fondo tanto como se quiera siempre que entren los elementos contenidos.
  const hasExplicitHeight = Boolean(configuredFrameHeight);
  const effectiveDesktopHeroH = deskVp.minHeight || deskVp.frameHeight || (hasExplicitHeight ? configuredFrameHeight : defaultHeroHeightDesktop);
  const effectiveTabletHeroH = tabVp.minHeight || tabVp.frameHeight || (hasExplicitHeight ? configuredFrameHeight : defaultHeroHeightTablet);
  const effectiveMobileHeroH = mobVp.minHeight || mobVp.frameHeight || (hasExplicitHeight ? configuredFrameHeight : defaultHeroHeightMobile);

  const effectiveMinHeight = configuredFrameHeight || (hasBgImage && isHeroSection ? (viewport === "mobile" ? effectiveMobileHeroH : viewport === "tablet" ? effectiveTabletHeroH : effectiveDesktopHeroH) : null);

  const heroHeightClass = hasBgImage && isHeroSection ? "hero-responsive-min-height" : "";

  // Recorte no destructivo por viewport (react-easy-crop)
  const desktopCrop = getCropData(section, "desktop");
  const tabletCrop = getCropData(section, "tablet");
  const mobileCrop = getCropData(section, "mobile");
  const activeCrop = viewport === "mobile" ? mobileCrop : viewport === "tablet" ? tabletCrop : desktopCrop;

  const desktopCropStyles = desktopCrop?.percentCrop ? computeCropStyles(desktopCrop.percentCrop) : null;
  const tabletCropStyles = tabletCrop?.percentCrop ? computeCropStyles(tabletCrop.percentCrop) : null;
  const mobileCropStyles = mobileCrop?.percentCrop ? computeCropStyles(mobileCrop.percentCrop) : null;
  const activeCropStyles = activeCrop?.percentCrop ? computeCropStyles(activeCrop.percentCrop) : null;

  const hasCropClass = (isEditMode ? Boolean(activeCropStyles) : Boolean(desktopCropStyles || tabletCropStyles || mobileCropStyles)) ? "has-image-crop" : "";

  const imgCropVars = {
    '--crop-w-desktop': desktopCropStyles ? desktopCropStyles.scaleW : '100%',
    '--crop-h-desktop': desktopCropStyles ? desktopCropStyles.scaleH : '100%',
    '--crop-left-desktop': desktopCropStyles ? desktopCropStyles.left : '0%',
    '--crop-top-desktop': desktopCropStyles ? desktopCropStyles.top : '0%',
    '--crop-w-tablet': tabletCropStyles ? tabletCropStyles.scaleW : desktopCropStyles ? desktopCropStyles.scaleW : '100%',
    '--crop-h-tablet': tabletCropStyles ? tabletCropStyles.scaleH : desktopCropStyles ? desktopCropStyles.scaleH : '100%',
    '--crop-left-tablet': tabletCropStyles ? tabletCropStyles.left : desktopCropStyles ? desktopCropStyles.left : '0%',
    '--crop-top-tablet': tabletCropStyles ? tabletCropStyles.top : desktopCropStyles ? desktopCropStyles.top : '0%',
    '--crop-w-mobile': mobileCropStyles ? mobileCropStyles.scaleW : '100%',
    '--crop-h-mobile': mobileCropStyles ? mobileCropStyles.scaleH : '100%',
    '--crop-left-mobile': mobileCropStyles ? mobileCropStyles.left : '0%',
    '--crop-top-mobile': mobileCropStyles ? mobileCropStyles.top : '0%',
    ...(isEditMode && activeCropStyles ? {
      position: 'absolute',
      width: activeCropStyles.scaleW,
      height: activeCropStyles.scaleH,
      left: activeCropStyles.left,
      top: activeCropStyles.top,
      maxWidth: 'none',
      maxHeight: 'none',
      objectFit: 'cover',
    } : {}),
  };

  // Detección de separador inferior o superior previo para compactar espaciado muerto
  const hasBottomDivider = Boolean(section.divider?.type && section.divider.type !== "none");
  const defaultDeskPt = hasPrevDivider ? 16 : 44;
  const defaultDeskPb = hasBottomDivider ? 16 : 44;
  const defaultTabPt = hasPrevDivider ? 14 : 32;
  const defaultTabPb = hasBottomDivider ? 14 : 32;
  const defaultMobPt = hasPrevDivider ? 12 : 24;
  const defaultMobPb = hasBottomDivider ? 12 : 24;

  const deskPt = typeof deskVp.paddingTop === "number" ? deskVp.paddingTop : defaultDeskPt;
  const deskPb = typeof deskVp.paddingBottom === "number" ? deskVp.paddingBottom : defaultDeskPb;
  const tabPt = typeof tabVp.paddingTop === "number" ? tabVp.paddingTop : defaultTabPt;
  const tabPb = typeof tabVp.paddingBottom === "number" ? tabVp.paddingBottom : defaultTabPb;
  const mobPt = typeof mobVp.paddingTop === "number" ? mobVp.paddingTop : defaultMobPt;
  const mobPb = typeof mobVp.paddingBottom === "number" ? mobVp.paddingBottom : defaultMobPb;
  const activePt = viewport === "mobile" ? mobPt : viewport === "tablet" ? tabPt : deskPt;
  const activePb = viewport === "mobile" ? mobPb : viewport === "tablet" ? tabPb : deskPb;

  const bgStyle = {
    ...computedBg,
    color: activeVp.textColor || style.textColor || style.color || autoTextColor,
    ...(!isSelfPadded
      ? {
          "--sec-pt-desktop": `${deskPt}px`,
          "--sec-pb-desktop": `${deskPb}px`,
          "--sec-pt-tablet": `${tabPt}px`,
          "--sec-pb-tablet": `${tabPb}px`,
          "--sec-pt-mobile": `${mobPt}px`,
          "--sec-pb-mobile": `${mobPb}px`,
        }
      : {}),
    ...(typeof style.marginTop === "number" ? { marginTop: `${style.marginTop}px` } : {}),
    ...(hasBgImage && isHeroSection
      ? {
          "--hero-min-h-mobile": effectiveMobileHeroH,
          "--hero-min-h-tablet": effectiveTabletHeroH,
          "--hero-min-h-desktop": effectiveDesktopHeroH,
          ...(configuredFrameHeight ? { minHeight: configuredFrameHeight } : {}),
        }
      : (configuredFrameHeight ? { minHeight: configuredFrameHeight } : {})),
  };

  const solidBgClass = (!style.backgroundType || style.backgroundType === "solid") && activeSectionBgColor && !activeSectionBgColor.startsWith("#") && !activeSectionBgColor.startsWith("rgb")
    ? activeSectionBgColor
    : "";

  // Warning when section is selected but hidden on the active viewport
  const isInactiveOnCurrentViewport =
    isEditMode &&
    ((viewport === "mobile" && !showOnMobile) ||
      (viewport === "tablet" && !showOnTablet) ||
      (viewport === "desktop" && !showOnDesktop) ||
      isHiddenOnAll);

  // Detección de elemento hijo seleccionado dentro de esta sección para blindar capas en el editor
  const hasSelectedChildElement = Boolean(
    isEditMode &&
    selectedId &&
    section.containers?.some((cont) =>
      cont.elements?.some((el) => el.id === selectedId)
    )
  );

  const effectiveSectionStyle = {
    ...bgStyle,
    ...(isEditMode && (isSelected || hasSelectedChildElement)
      ? { zIndex: 100, position: "relative" }
      : {}),
  };

  const sectionProps = isEditMode
    ? {
        onClick: (e) => {
          e.stopPropagation();
          onSelect("section", section.id);
        },
        className: `relative w-full ${paddingYClass} ${visibilityClasses} ${solidBgClass} ${heroHeightClass} ${
          isInteractiveGradient && !hasSelectedChildElement && !isSelected ? "overflow-hidden" : "overflow-visible"
        } ${isPawSection ? "interactive-paw-host" : ""} transition-all group ${
          isSelected && !isComplex
            ? "ring-2 ring-blue-600 ring-offset-4 shadow-md z-30"
            : !isComplex
            ? "hover:outline-dashed hover:outline-1 hover:outline-gray-400"
            : ""
        } ${isInactiveOnCurrentViewport ? "opacity-50 border-dashed border-2 border-amber-400 bg-amber-50/20" : ""}`,
      }
    : {
        "data-snap-section": isYgtSection ? "true" : undefined,
        className: `relative w-full ${isYgtSection ? "h-full w-full flex-shrink-0 flex flex-col justify-center overflow-hidden" : ""} ${paddingYClass} ${visibilityClasses} ${solidBgClass} ${heroHeightClass} ${
          isInteractiveGradient ? "overflow-hidden" : ""
        } ${isPawSection ? "interactive-paw-host" : ""} transition-all`,
      };

  return (
    <section id={section.id} ref={motionRef} style={effectiveSectionStyle} {...sectionProps}>
      {/* Editor Section Badge & Actions */}
      {isEditMode && isSelected && !isComplex && (
        <div className={`absolute ${isFirst ? "top-2 left-4" : "-top-7 left-4"} z-30 flex items-center bg-slate-900 text-white text-xs px-2.5 py-1 rounded-md shadow-md select-none gap-3`}>
          <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5">
            <span>SECCIÓN: {section.name || section.type}</span>
            <span className="text-[10px] text-gray-300 font-normal border-l border-slate-700 pl-1.5 flex items-center gap-1">
              <Monitor className={`w-3 h-3 ${showOnDesktop ? "text-emerald-400" : "text-gray-500 line-through"}`} />
              <Tablet className={`w-3 h-3 ${showOnTablet ? "text-emerald-400" : "text-gray-500 line-through"}`} />
              <Smartphone className={`w-3 h-3 ${showOnMobile ? "text-emerald-400" : "text-gray-500 line-through"}`} />
            </span>
          </span>
          <div className="flex items-center gap-1.5 border-l border-slate-700 pl-2">
            <button
              type="button"
              title="Añadir Elemento a esta Sección"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("add_element", section.id, "section");
              }}
              className="hover:text-blue-200 text-xs px-1 text-blue-300 font-semibold flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>+ Elemento</span>
            </button>
            <div className="relative border-l border-slate-700 pl-2">
              <button
                type="button"
                title="Cambiar ancho del contenido de esta sección"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowWidthMenu((prev) => !prev);
                }}
                className="hover:text-amber-200 text-xs px-1 text-amber-300 font-semibold flex items-center gap-1"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Ancho: {currentWidthLabel}</span>
                <ChevronDown className="w-2.5 h-2.5" />
              </button>
              {showWidthMenu && (
                <div
                  className="absolute top-full left-0 mt-1.5 w-48 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl py-1 z-50 text-left select-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-2.5 py-1 text-[10px] text-gray-400 font-bold uppercase tracking-wider border-b border-slate-800">
                    Ancho de la Sección
                  </div>
                  {SECTION_WIDTH_OPTIONS.map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleApplyWidth(opt.val);
                        setShowWidthMenu(false);
                      }}
                      className={`w-full px-2.5 py-1.5 text-xs text-left hover:bg-slate-800 flex items-center justify-between transition-colors ${
                        (section.style?.maxWidth || "max-w-7xl") === opt.val
                          ? "text-amber-400 font-bold bg-slate-800/60"
                          : "text-gray-300"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="text-[10px] text-gray-400 font-mono">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              title="Duplicar Sección"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("duplicate", section.id, "section");
              }}
              className="hover:text-blue-300 text-xs px-1 flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              <span>Duplicar</span>
            </button>
            <button
              type="button"
              title={isHiddenOnAll ? "Mostrar Sección en la web" : "Ocultar Sección"}
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("hide", section.id, "section");
              }}
              className="hover:text-blue-300 text-xs px-1 flex items-center gap-1"
            >
              {isHiddenOnAll ? <EyeOff className="w-3 h-3 text-amber-400" /> : <Eye className="w-3 h-3" />}
              <span>{isHiddenOnAll ? "Oculta" : "Visible"}</span>
            </button>
            <button
              type="button"
              title="Eliminar Sección"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAction("delete", section.id, "section");
              }}
              className="hover:text-red-300 text-xs px-1 text-red-400 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Eliminar</span>
            </button>
          </div>
        </div>
      )}

      {/* Banner de advertencia cuando la sección seleccionada está oculta en este viewport */}
      {isEditMode && isSelected && isInactiveOnCurrentViewport && (
        <div className="bg-amber-100 border border-amber-300 text-amber-900 text-xs px-3 py-1.5 rounded-lg mb-4 mx-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {isHiddenOnAll
                ? "Esta sección está desactivada y oculta en toda la web."
                : viewport === "mobile" && !showOnMobile
                ? "Esta sección está configurada como oculta en móviles."
                : viewport === "tablet" && !showOnTablet
                ? "Esta sección está configurada como oculta en tablets."
                : "Esta sección está configurada como oculta en ordenadores."}
            </span>
          </div>
        </div>
      )}

      {/* Background Image / GIF Layer with Darken/Lighten/None overlay (Universal for any section) */}
      {/* Cobertura total de la sección: absolute inset-0 para que la imagen cubra siempre toda la sección sin contraerse al modificar elementos */}
      {hasBgImage && (
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0 flex items-center justify-center"
          aria-hidden={isEditMode ? "true" : undefined}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={style.backgroundImage}
            alt={style.backgroundAlt || section?.title || "Fondo visual editorial Puro Reset"}
            loading="lazy"
            decoding="async"
            className={`w-full h-full pointer-events-none select-none transition-all duration-150 bg-image-responsive ${hasCropClass}`}
            style={{
              ...imgCropVars,
              objectPosition: (isEditMode && activeCropStyles)
                ? undefined
                : isEditMode
                ? `${activeDevicePos.x}% ${activeDevicePos.y}%`
                : undefined,
              objectFit: (isEditMode && activeCropStyles)
                ? "cover"
                : (style.backgroundFit || "cover"),
              '--bg-pos-mobile': formatPosition(mobilePos.x, mobilePos.y),
              '--bg-pos-tablet': formatPosition(tabletPos.x, tabletPos.y),
              '--bg-pos-desktop': formatPosition(desktopPos.x, desktopPos.y),
            }}
          />
          {/* Overlay: oscurecer, aclarar o nada */}
          {(style.backgroundOverlay === "dark" || style.backgroundOverlay === "oscurecer") && (
            <div
              className="absolute inset-0 pointer-events-none transition-colors duration-200"
              style={{
                backgroundColor: `rgba(0, 0, 0, ${typeof style.backgroundOverlayOpacity === "number" ? style.backgroundOverlayOpacity : 0.5})`,
              }}
            />
          )}
          {(style.backgroundOverlay === "light" || style.backgroundOverlay === "aclarar") && (
            <div
              className="absolute inset-0 pointer-events-none transition-colors duration-200"
              style={{
                backgroundColor: `rgba(255, 255, 255, ${typeof style.backgroundOverlayOpacity === "number" ? style.backgroundOverlayOpacity : 0.6})`,
              }}
            />
          )}
        </div>
      )}

      {/* Interactive Gradient Background (Awwwards-tier dual-color reactive lighting) */}
      {isInteractiveGradient && (
        <InteractiveGradientBackground
          color1={style.isCustomBgColor && style.backgroundColor ? style.backgroundColor : (style.gradientFrom || style.backgroundColor || "#090d16")}
          color2={style.isCustomBgColor && style.backgroundColor ? style.backgroundColor : (style.gradientTo || "#3b82f6")}
          intensity={style.gradientIntensity || "medium"}
          hasNoise={style.gradientNoise !== false}
        />
      )}

      {/* Atmospheric Ambient Depth / Ethereal Glow */}
      {!isComplex && !isInteractiveGradient && style.backgroundType !== "image" && style.backgroundType !== "gif" && (style.ambientGlow || style.backgroundType === "mesh" || (section.type === SECTION_TYPES.HERO && style.ambientGlow !== false)) && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0" aria-hidden="true">
          <div
            className={`absolute -top-[25%] left-1/2 -translate-x-1/2 w-[650px] sm:w-[900px] h-[380px] sm:h-[480px] rounded-full ${
              isLowTier ? "opacity-60" : "bg-gradient-to-tr from-emerald-500/15 via-teal-500/10 to-indigo-500/15 blur-[120px]"
            }`}
            style={isLowTier ? {
              background: "radial-gradient(ellipse at center, rgba(16, 185, 129, 0.14) 0%, rgba(20, 184, 166, 0.08) 40%, rgba(99, 102, 241, 0.04) 65%, transparent 75%)"
            } : undefined}
          />
          <div
            className={`absolute -bottom-[20%] right-[10%] w-[380px] sm:w-[500px] h-[280px] sm:h-[350px] rounded-full ${
              isLowTier ? "opacity-50" : "bg-gradient-to-bl from-teal-500/10 via-emerald-600/10 to-transparent blur-[100px]"
            }`}
            style={isLowTier ? {
              background: "radial-gradient(ellipse at center, rgba(20, 184, 166, 0.12) 0%, rgba(5, 150, 105, 0.06) 45%, transparent 70%)"
            } : undefined}
          />
        </div>
      )}

      {/* Contenedores o componente especializado Bento o Interactive Complex */}
      {(() => {
        const sectionCardShape = section.style?.cardShape || ((section.containers || []).some(c => (c.elements || []).some(e => e.style?.cardShape === 'ancho_premium' || e.content?.cardShape === 'ancho_premium')) ? 'ancho_premium' : undefined);
        const enhancedSharedData = {
          ...sharedData,
          sectionId: section.id,
          sectionType: section.type,
          sectionMaxWidth: section.style?.maxWidth,
          sectionCardShape,
          sectionButtonBgColor: section.style?.buttonBgColor || section.buttonBgColor,
          sectionButtonTextColor: section.style?.buttonTextColor || section.buttonTextColor,
          isSectionBgDark,
          isDarkTheme,
          sectionTextColor: style.textColor || style.color || autoTextColor,
          sectionCarousel: style.carousel || section.carousel || {},
        };

        // ─── YOU GOT THIS CANONICAL SECTIONS ───
        if (
          section.id === "sec_ygt_hero" ||
          section.type === "ygt_hero" ||
          (section.type === "hero" && (section.content?.manifestoBadge === "YOU GOT THIS" || section.id?.includes("ygt")))
        ) {
          return (
            <YouGotThisHeroSection
              section={section}
              mode={mode}
              viewport={viewport}
              isSelected={isSelected}
              onSelect={onSelect}
              onUpdateSection={onUpdateSection}
            />
          );
        }

        if (
          section.id === "sec_ygt_dashboard" ||
          section.type === "facets_preview" ||
          section.type === "ygt_dashboard"
        ) {
          return (
            <FacetsDashboardSection
              section={section}
              mode={mode}
              viewport={viewport}
              isSelected={isSelected}
              onSelect={onSelect}
              onUpdateSection={onUpdateSection}
            />
          );
        }

        if (
          section.id === "sec_ygt_pillars" ||
          section.type === "ygt_pillars"
        ) {
          return (
            <HabitArchitectureSection
              section={section}
              mode={mode}
              viewport={viewport}
              isSelected={isSelected}
              onSelect={onSelect}
              onUpdateSection={onUpdateSection}
            />
          );
        }

        if (
          section.id === "sec_ygt_cta" ||
          section.type === "ygt_cta" ||
          (section.type === "cta" && section.id?.includes("ygt"))
        ) {
          return (
            <YouGotThisCtaSection
              section={section}
              mode={mode}
              viewport={viewport}
              isSelected={isSelected}
              onSelect={onSelect}
              onUpdateSection={onUpdateSection}
            />
          );
        }

        if (
          section.type === SECTION_TYPES.INTERACTIVE_COMPLEX ||
          section.type === "interactive-complex" ||
          section.type === SECTION_TYPES.JAGUAR_PAW ||
          section.type === "jaguar_paw" ||
          section.variant === "jaguar-paw" ||
          section.id === "sec_jaguar_paw_canonical" ||
          section.type === SECTION_TYPES.BLACK_FRIDAY ||
          section.type === "black_friday" ||
          section.variant === "black-friday" ||
          section.id === "sec_black_friday_canonical"
        ) {
          const isPaw =
            section.type === SECTION_TYPES.JAGUAR_PAW ||
            section.type === "jaguar_paw" ||
            section.variant === "jaguar-paw" ||
            section.id === "sec_jaguar_paw_canonical";
          const isBlackFriday =
            section.type === SECTION_TYPES.BLACK_FRIDAY ||
            section.type === "black_friday" ||
            section.variant === "black-friday" ||
            section.id === "sec_black_friday_canonical";
          const complexSectionObj = {
            ...section,
            variant: section.variant || (isBlackFriday ? "black-friday" : isPaw ? "jaguar-paw" : section.variant),
          };

          if (isPaw) {
            return (
              <div className="relative w-full h-full min-h-[300px] sm:min-h-[350px] lg:min-h-[400px] overflow-hidden flex flex-col justify-center">
                {/* 1. Fondo interactivo reactivo de la huella de jaguar */}
                <div className="absolute inset-0 z-0">
                  <InteractiveComplexSection
                    section={complexSectionObj}
                    mode={mode}
                    viewport={viewport}
                    isSelected={isSelected}
                    onSelect={onSelect}
                    onQuickAction={onQuickAction}
                    sharedData={enhancedSharedData}
                  />
                </div>

                {/* 2. Capa de elementos agregados por encima de la sección (textos, imágenes, etc.) */}
                {containers && containers.length > 0 ? (
                  <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-3 flex flex-col gap-4 pointer-events-none">
                    {containers.map((container) => (
                      <div key={container.id} className="pointer-events-auto">
                        <ContainerRenderer
                          container={container}
                          sharedData={enhancedSharedData}
                          mode={mode}
                          viewport={viewport}
                          selectedId={selectedId}
                          onSelect={onSelect}
                          onUpdateElement={onUpdateElement}
                          onDeleteElement={onDeleteElement}
                          onDuplicateElement={onDuplicateElement}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="relative z-10 w-full h-[300px] sm:h-[350px] lg:h-[400px] pointer-events-none" />
                )}
              </div>
            );
          }

          return (
            <div className="relative z-10 w-full flex flex-col gap-6">
              <InteractiveComplexSection
                section={complexSectionObj}
                mode={mode}
                viewport={viewport}
                isSelected={isSelected}
                onSelect={onSelect}
                onQuickAction={onQuickAction}
                sharedData={enhancedSharedData}
              />
              {containers && containers.length > 0 && (
                <div className={`relative z-10 w-full flex flex-col ${(style.paddingY || "").includes("py-2") ? "gap-2" : "gap-6"}`}>
                  {containers.map((container) => (
                    <ContainerRenderer
                      key={container.id}
                      container={container}
                      sharedData={enhancedSharedData}
                      mode={mode}
                      viewport={viewport}
                      selectedId={selectedId}
                      onSelect={onSelect}
                      onUpdateElement={onUpdateElement}
                      onDeleteElement={onDeleteElement}
                      onDuplicateElement={onDuplicateElement}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (section.type === SECTION_TYPES.BENTO_GRID || section.type === "bento_grid") {
          return (
            <div className="relative z-10 w-full flex flex-col gap-6">
              <AntigravityBentoSection
                section={section}
                mode={mode}
                viewport={viewport}
                isSelected={isSelected}
                onSelect={onSelect}
                onUpdateSection={onUpdateSection}
                sharedData={enhancedSharedData}
                isSectionBgDark={isSectionBgDark}
              />
              {containers && containers.length > 0 && (
                <div className={`relative z-10 w-full flex flex-col ${(style.paddingY || "").includes("py-2") ? "gap-2" : "gap-6"}`}>
                  {containers.map((container) => (
                    <ContainerRenderer
                      key={container.id}
                      container={container}
                      sharedData={enhancedSharedData}
                      mode={mode}
                      viewport={viewport}
                      selectedId={selectedId}
                      onSelect={onSelect}
                      onUpdateElement={onUpdateElement}
                      onDeleteElement={onDeleteElement}
                      onDuplicateElement={onDuplicateElement}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (
          section.type === SECTION_TYPES.TEXT_IMAGE ||
          section.type === "text_image" ||
          section.type === SECTION_TYPES.IMAGE_TEXT ||
          section.type === "image_text" ||
          section.type === "about_split" ||
          section.id === "about-sec-origen" ||
          section.id === "about-sec-pantera"
        ) {
          return (
            <div className="relative z-10 w-full flex flex-col gap-6">
              <EditorialSplitSection
                section={section}
                mode={mode}
                viewport={viewport}
                isSelected={isSelected}
                onSelect={onSelect}
                onUpdateSection={onUpdateSection}
                onUpdateElement={onUpdateElement}
                sharedData={enhancedSharedData}
              />
            </div>
          );
        }

        if (section.type === "about_letter" || section.type === "letter" || section.id === "about-sec-carta") {
          return (
            <div className="relative z-10 w-full flex flex-col gap-6">
              <EditorialLetterSection
                section={section}
                mode={mode}
                viewport={viewport}
                isSelected={isSelected}
                onSelect={onSelect}
                onUpdateSection={onUpdateSection}
                sharedData={enhancedSharedData}
              />
              {containers && containers.length > 0 && (
                <div className={`relative z-10 w-full flex flex-col ${(style.paddingY || "").includes("py-2") ? "gap-2" : "gap-6"}`}>
                  {containers.map((container) => (
                    <ContainerRenderer
                      key={container.id}
                      container={container}
                      sharedData={enhancedSharedData}
                      mode={mode}
                      viewport={viewport}
                      selectedId={selectedId}
                      onSelect={onSelect}
                      onUpdateElement={onUpdateElement}
                      onDeleteElement={onDeleteElement}
                      onDuplicateElement={onDuplicateElement}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (section.type === SECTION_TYPES.BRAND_MARQUEE || section.type === "brand_marquee" || section.id === "sec_brand_marquee_canonical") {
          return (
            <div className="relative z-10 w-full m-0 p-0 flex flex-col gap-6">
              <BrandMarqueeSection
                section={section}
                mode={mode}
                viewport={viewport}
                isSelected={isSelected}
                onSelect={onSelect}
                onUpdateSection={onUpdateSection}
              />
              {containers && containers.length > 0 && (
                <div className={`relative z-10 w-full flex flex-col ${(style.paddingY || "").includes("py-2") ? "gap-2" : "gap-6"}`}>
                  {containers.map((container) => (
                    <ContainerRenderer
                      key={container.id}
                      container={container}
                      sharedData={enhancedSharedData}
                      mode={mode}
                      viewport={viewport}
                      selectedId={selectedId}
                      onSelect={onSelect}
                      onUpdateElement={onUpdateElement}
                      onDeleteElement={onDeleteElement}
                      onDuplicateElement={onDuplicateElement}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        }

        if (section.type === SECTION_TYPES.BRANDS || section.type === "brands") {
          return (
            <div className="relative z-10 w-full m-0 p-0 flex flex-col gap-6">
              <BrandsSection
                section={section}
                mode={mode}
                viewport={viewport}
                isSelected={isSelected}
                onSelect={onSelect}
              />
              {containers && containers.length > 0 && (
                <div className={`relative z-10 w-full flex flex-col ${(style.paddingY || "").includes("py-2") ? "gap-2" : "gap-6"}`}>
                  {containers.map((container) => (
                    <ContainerRenderer
                      key={container.id}
                      container={container}
                      sharedData={enhancedSharedData}
                      mode={mode}
                      viewport={viewport}
                      selectedId={selectedId}
                      onSelect={onSelect}
                      onUpdateElement={onUpdateElement}
                      onDeleteElement={onDeleteElement}
                      onDuplicateElement={onDuplicateElement}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        }

        const isLegacyTestimonials =
          (section.type === SECTION_TYPES.TESTIMONIALS || section.type === "testimonials") &&
          !containers.some((c) =>
            (c.elements || []).some((el) => el?.type === "complex" && el?.complexType === "real_reviews")
          );

        const containersToRender = isLegacyTestimonials
          ? containers.map((c) => ({
              ...c,
              elements: (c.elements || []).filter((el) => el?.type !== "quote"),
            }))
          : containers;

        return (
          <div className={`relative z-10 w-full flex flex-col ${(style.paddingY || "").includes("py-2") ? "gap-2" : "gap-6"}`}>
            {containersToRender.map((container) => (
              <ContainerRenderer
                key={container.id}
                container={container}
                sharedData={enhancedSharedData}
                mode={mode}
                viewport={viewport}
                selectedId={selectedId}
                onSelect={onSelect}
                onUpdateElement={onUpdateElement}
                onDeleteElement={onDeleteElement}
                onDuplicateElement={onDuplicateElement}
              />
            ))}
            {isLegacyTestimonials && (
              <div className="w-full max-w-6xl mx-auto px-4 sm:px-6">
                <RealReviewsSection
                  mode={mode}
                  viewport={viewport}
                  isSelected={isSelected}
                  onSelect={() => onSelect?.(section.id)}
                  sharedData={enhancedSharedData}
                  isDarkTheme={enhancedSharedData?.isSectionBgDark}
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* Tirador interactivo de ajuste de altura con tope de reducción */}
      {isEditMode && isSelected && (
        <SectionHeightResizeHandle
          section={section}
          sectionRef={motionRef}
          viewport={viewport}
          onUpdateSection={onUpdateSection}
        />
      )}
    </section>
  );
}
