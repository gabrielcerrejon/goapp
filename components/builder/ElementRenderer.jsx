"use client";

import { resolveFontOverrides, resolveFontClass, isVariableFont, handleFormatShortcut, buildTextGlowShadow } from "@/lib/editor/textStyle";
import AnimatedText from "@/components/shared/AnimatedText";
import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProductGrid from "@/components/storefront/ProductGrid";
import CategoryGrid from "@/components/storefront/CategoryGrid";
import LoadingState from "@/components/shared/LoadingState";
import * as LucideIcons from "lucide-react";
import { useScrollMotion } from "@/lib/motion/scrollMotion";
import useI18n from "@/hooks/useI18n";
import useProducts from "@/hooks/useProducts";
import useCategories from "@/hooks/useCategories";
import { DEFAULT_CATEGORIES } from "@/services/categories";
import { isProductUnderDemand } from "@/services/products";
import { useCurrency } from "@/contexts/CurrencyContext";
import { getCatalogSuggestions, extractAllKnownBrands } from "@/lib/utils/catalogSearch";
import { HighlightMatch } from "@/components/storefront/CatalogSearch";
import { isDarkColor, getLiquidGlassToken, isVeryLightColor } from "@/lib/utils/colorContrast";
import InlineSvg from "@/components/shared/InlineSvg";
import FreeTransformWrapper from "./FreeTransformWrapper";
import ComplexElementAdapter from "./ComplexElementAdapter";
import { parsePosition, formatPosition } from "@/components/admin/BackgroundImagePositioner";
import { getCropData, computeCropStyles } from "@/lib/builder/cropUtils";
import {
  normalizeElement,
  resolveCleanColor,
  resolveCleanBgColor,
  sanitizeTypographyClasses,
} from "@/lib/builder/viewport";

export default function ElementRenderer({
  element: rawElement,
  sharedData = {},
  mode = "live",
  viewport = "desktop",
  selectedId = null,
  onSelect = () => {},
  onUpdateElement = () => {},
  onDeleteElement = () => {},
  onDuplicateElement = () => {},
}) {
  const { translate } = useI18n();
  const [accordionOpen, setAccordionOpen] = useState({});

  if (!rawElement) return null;

  const element = normalizeElement(rawElement);
  const { type, content = {}, style = {}, link, responsive = {}, viewports = {} } = element;
  const deskVp = viewports.desktop || {};
  const tabVp = viewports.tablet || {};
  const mobVp = viewports.mobile || {};
  const isMobileViewport = viewport === "mobile";
  const isTabletViewport = viewport === "tablet";
  const activeVp = isMobileViewport ? mobVp : isTabletViewport ? tabVp : deskVp;

  const isDarkBg = sharedData?.isSectionBgDark !== undefined
    ? sharedData.isSectionBgDark
    : Boolean(sharedData?.isDarkTheme);

  const isEditMode = mode === "edit";
  const motionRef = useScrollMotion(element.animation?.type || "none", isEditMode);

  const isHidden =
    element.visibility?.active === false ||
    (responsive?.hideOnDesktop === true && responsive?.hideOnTablet === true && responsive?.hideOnMobile === true) ||
    (deskVp.hidden === true && tabVp.hidden === true && mobVp.hidden === true);

  const showOnDesktop = !isHidden && responsive?.hideOnDesktop !== true && deskVp.hidden !== true && element.visibility?.desktop !== false;
  const showOnTablet = !isHidden && responsive?.hideOnTablet !== true && tabVp.hidden !== true && element.visibility?.tablet !== false;
  const showOnMobile = !isHidden && responsive?.hideOnMobile !== true && mobVp.hidden !== true && element.visibility?.mobile !== false;

  if (mode === "live") {
    if (!showOnDesktop && !showOnTablet && !showOnMobile) return null;
  }

  const isSelected = selectedId === element.id;
  const hasResolvedViewport = isEditMode || viewport !== "desktop" || Boolean(sharedData?.isClientMounted);

  if (hasResolvedViewport && !isSelected) {
    if (isHidden) {
      return null;
    }
    if (viewport === "mobile" && !showOnMobile) {
      return null;
    }
    if (viewport === "tablet" && !showOnTablet) {
      return null;
    }
    if (viewport === "desktop" && !showOnDesktop) {
      return null;
    }
  }

  // Responsive hiding classes (solo para SSR inicial antes de hidratar; una vez resuelto el viewport, el desmontaje directo evita conflictos con inline-block o con el ancho del monitor en el simulador)
  let responsiveClasses = "";
  if (!hasResolvedViewport && !isSelected) {
    if (showOnDesktop && showOnTablet && showOnMobile) {
      responsiveClasses = "";
    } else if (showOnDesktop && !showOnTablet && !showOnMobile) {
      responsiveClasses = " hidden lg:block";
    } else if (!showOnDesktop && showOnTablet && !showOnMobile) {
      responsiveClasses = " hidden md:block lg:hidden";
    } else if (!showOnDesktop && !showOnTablet && showOnMobile) {
      responsiveClasses = " block md:hidden";
    } else if (showOnDesktop && showOnTablet && !showOnMobile) {
      responsiveClasses = " hidden md:block";
    } else if (showOnDesktop && !showOnTablet && showOnMobile) {
      responsiveClasses = " block md:hidden lg:block";
    } else if (!showOnDesktop && showOnTablet && showOnMobile) {
      responsiveClasses = " block lg:hidden";
    }
  }

  // Decoupled Alignment: desktop alignment vs tablet alignment vs mobile alignment
  const defaultAlign = (type === "heading" || type === "category_grid") ? "center" : "left";
  const desktopAlign = deskVp.textAlign || deskVp.alignment || style.alignment || defaultAlign;
  const tabletAlign = tabVp.textAlign || tabVp.alignment || style.tabletAlignment || desktopAlign;
  const mobileAlign = mobVp.textAlign || mobVp.alignment || style.mobileAlignment || desktopAlign;
  const activeAlign = isMobileViewport ? mobileAlign : isTabletViewport ? tabletAlign : desktopAlign;

  const getAlignClasses = (align) => {
    switch (align) {
      case "center":
        return {
          text: "text-center",
          flex: "justify-center items-center text-center self-center",
        };
      case "right":
        return {
          text: "text-right",
          flex: "justify-end items-end text-right self-end",
        };
      case "left":
      default:
        return {
          text: "text-left",
          flex: "justify-start items-start text-left self-start",
        };
    }
  };

  const activeAlignClasses = getAlignClasses(activeAlign);
  const alignTextClass = activeAlignClasses.text;
  const alignFlexClass = `responsive-el-align ${activeAlignClasses.flex}`;

  const toFlexVal = (a) => (a === "center" ? "center" : a === "right" ? "flex-end" : "flex-start");
  const alignVars = {
    "--el-align-desktop": desktopAlign,
    "--el-justify-desktop": toFlexVal(desktopAlign),
    "--el-items-desktop": toFlexVal(desktopAlign),
    "--el-self-desktop": toFlexVal(desktopAlign),
    "--el-align-tablet": tabletAlign,
    "--el-justify-tablet": toFlexVal(tabletAlign),
    "--el-items-tablet": toFlexVal(tabletAlign),
    "--el-self-tablet": toFlexVal(tabletAlign),
    "--el-align-mobile": mobileAlign,
    "--el-justify-mobile": toFlexVal(mobileAlign),
    "--el-items-mobile": toFlexVal(mobileAlign),
    "--el-self-mobile": toFlexVal(mobileAlign),
  };

  // Renderizado desacoplado para Elementos Complejos de Código (Tipo B)
  if (type === "complex" || element.category === "complex") {
    return (
      <FreeTransformWrapper
        element={element}
        isEditMode={isEditMode}
        isSelected={isSelected}
        viewport={viewport}
        onSelect={onSelect}
        onUpdateElement={onUpdateElement}
        onDeleteElement={onDeleteElement}
        onDuplicateElement={onDuplicateElement}
        alignFlexClass={alignFlexClass}
        alignVars={alignVars}
        responsiveClasses={responsiveClasses}
      >
        <ComplexElementAdapter
          element={element}
          mode={mode}
          viewport={viewport}
          isSelected={isSelected}
          onSelect={onSelect}
          sharedData={sharedData}
        />
      </FreeTransformWrapper>
    );
  }

  // Colores, fondos y paddings resueltos independientemente por viewport (PC vs Tablet vs Móvil)
  const deskColor = resolveCleanColor(deskVp.color || deskVp.textColor || style.textColor || style.color);
  const tabColor = resolveCleanColor(tabVp.color || tabVp.textColor || style.tabletTextColor || style.tabletColor || deskColor);
  const mobColor = resolveCleanColor(mobVp.color || mobVp.textColor || style.mobileTextColor || style.mobileColor || deskColor);
  const activeColor = isMobileViewport ? mobColor : isTabletViewport ? tabColor : deskColor;

  // Colores independientes para Tema Claro vs Tema Oscuro
  const deskColorLight = resolveCleanColor(deskVp.colorLight || deskVp.textColorLight || style.colorLight || style.textColorLight || deskColor);
  const tabColorLight = resolveCleanColor(tabVp.colorLight || tabVp.textColorLight || style.tabletColorLight || style.tabletTextColorLight || deskColorLight);
  const mobColorLight = resolveCleanColor(mobVp.colorLight || mobVp.textColorLight || style.mobileColorLight || style.mobileTextColorLight || deskColorLight);
  const activeColorLight = isMobileViewport ? mobColorLight : isTabletViewport ? tabColorLight : deskColorLight;

  const deskColorDark = resolveCleanColor(deskVp.colorDark || deskVp.textColorDark || style.colorDark || style.textColorDark || deskColor);
  const tabColorDark = resolveCleanColor(tabVp.colorDark || tabVp.textColorDark || style.tabletColorDark || style.tabletTextColorDark || deskColorDark);
  const mobColorDark = resolveCleanColor(mobVp.colorDark || mobVp.textColorDark || style.mobileColorDark || style.mobileTextColorDark || deskColorDark);
  const activeColorDark = isMobileViewport ? mobColorDark : isTabletViewport ? tabColorDark : deskColorDark;

  const hasDualColor = Boolean(
    (style.colorLight || style.textColorLight || deskVp.colorLight || mobVp.colorLight) &&
    (style.colorDark || style.textColorDark || deskVp.colorDark || mobVp.colorDark)
  ) || Boolean(activeColorLight && activeColorDark && activeColorLight !== activeColorDark);

  const effectiveActiveColor = isDarkBg
    ? (activeColorDark || activeColor)
    : (activeColorLight || activeColor);

  const dualColorClass = hasDualColor ? "theme-dual-color" : "";
  const dualColorVars = hasDualColor ? {
    "--color-light": activeColorLight || effectiveActiveColor,
    "--color-dark": activeColorDark || effectiveActiveColor,
  } : {};

  const deskBgColor = resolveCleanBgColor(deskVp.backgroundColor || style.backgroundColor);
  const tabBgColor = resolveCleanBgColor(tabVp.backgroundColor || style.tabletBackgroundColor || deskBgColor);
  const mobBgColor = resolveCleanBgColor(mobVp.backgroundColor || style.mobileBackgroundColor || deskBgColor);
  const activeBgColor = isMobileViewport ? mobBgColor : isTabletViewport ? tabBgColor : deskBgColor;

  const formatPad = (val) => {
    if (val === undefined || val === null || val === "") return "";
    return typeof val === "number" ? `${val}px` : String(val);
  };
  const deskPad = formatPad(deskVp.padding);
  const tabPad = formatPad(tabVp.padding);
  const mobPad = formatPad(mobVp.padding);
  const activePad = isMobileViewport ? mobPad : isTabletViewport ? tabPad : deskPad;

  const handleInlineTextChange = (e) => {
    onUpdateElement(element.id, {
      content: { ...content, text: e.target.innerText },
    });
  };

  // Render internal component content
  const renderContent = () => {
    switch (type) {
      case "heading": {
        const isEditing = isEditMode;
        const fontFam = resolveFontClass(style);
        const fallbackColorClass = isDarkBg ? "text-neutral-100" : "text-neutral-900";

        const weightClass = style.fontWeight || (style.typography?.includes("font-bold") ? "font-bold" : style.typography?.includes("font-semibold") ? "font-semibold" : "font-extrabold");
        const trackingClass = style.letterSpacing || (style.typography?.includes("tracking-widest") ? "tracking-widest" : style.typography?.includes("tracking-wide") ? "tracking-wide" : "tracking-tight");

        const desktopFontSize = deskVp.fontSize || deskVp.computedFontSize || "42px";
        const tabletFontSize = tabVp.fontSize || tabVp.computedFontSize || "32px";
        const mobileFontSize = mobVp.fontSize || mobVp.computedFontSize || "24px";
        const activeFontSize = isMobileViewport ? mobileFontSize : isTabletViewport ? tabletFontSize : desktopFontSize;

        const desktopLineHeight = deskVp.lineHeight || "1.08";
        const tabletLineHeight = tabVp.lineHeight || "1.15";
        const mobileLineHeight = mobVp.lineHeight || "1.2";
        const activeLineHeight = isMobileViewport ? mobileLineHeight : isTabletViewport ? tabletLineHeight : desktopLineHeight;

        // Si tiene un gráfico SVG configurado en lugar de texto
        if (content.svg && content.svg.trim().length > 0) {
          const desktopSvgH = deskVp.svgHeight || content.svgHeight || style.svgHeight || style.height || "96px";
          const desktopSvgW = deskVp.svgWidth || content.svgWidth || style.svgWidth || style.width || "auto";
          const tabletSvgH = tabVp.svgHeight || style.tabletSvgHeight || content.tabletSvgHeight || desktopSvgH;
          const tabletSvgW = tabVp.svgWidth || style.tabletSvgWidth || content.tabletSvgWidth || desktopSvgW;
          const mobileSvgH = mobVp.svgHeight || style.mobileSvgHeight || content.mobileSvgHeight || style.mobileHeight || desktopSvgH;
          const mobileSvgW = mobVp.svgWidth || style.mobileSvgWidth || content.mobileSvgWidth || style.mobileWidth || desktopSvgW;

          const activeSvgH = isMobileViewport ? mobileSvgH : isTabletViewport ? tabletSvgH : desktopSvgH;
          const activeSvgW = isMobileViewport ? mobileSvgW : isTabletViewport ? tabletSvgW : desktopSvgW;

          const svgHeight = isEditMode
            ? `var(--dynamic-svg-height, ${activeSvgH})`
            : undefined;
          const svgWidth = isEditMode
            ? `var(--dynamic-svg-width, ${activeSvgW})`
            : undefined;
          const svgColorMode = content.svgColorMode || style.svgColorMode || "original";
          return (
            <div
              className={`w-full flex ${alignFlexClass} ${responsiveClasses}`}
              style={{
                ...alignVars,
                "--svg-h-mobile": typeof mobileSvgH === "number" ? `${mobileSvgH}px` : mobileSvgH,
                "--svg-h-tablet": typeof tabletSvgH === "number" ? `${tabletSvgH}px` : tabletSvgH,
                "--svg-h-desktop": typeof desktopSvgH === "number" ? `${desktopSvgH}px` : desktopSvgH,
                "--svg-w-mobile": typeof mobileSvgW === "number" ? `${mobileSvgW}px` : mobileSvgW,
                "--svg-w-tablet": typeof tabletSvgW === "number" ? `${tabletSvgW}px` : tabletSvgW,
                "--svg-w-desktop": typeof desktopSvgW === "number" ? `${desktopSvgW}px` : desktopSvgW,
              }}
            >
              <InlineSvg
                svg={content.svg}
                height={svgHeight}
                width={svgWidth}
                className="responsive-svg-size"
                color={activeColor || undefined}
                colorMode={svgColorMode}
                alt={content.text || "Heading Graphic"}
              />
            </div>
          );
        }

        const isCategoriesHeading = sharedData?.sectionType === "categories" || sharedData?.sectionType === "CATEGORIES" || sharedData?.sectionId === "sec_muzw8goe_eou0";
        const isTestimonialsHeading = sharedData?.sectionType === "testimonials" || sharedData?.sectionType === "TESTIMONIALS";

        const effectiveHeadingColor = (isCategoriesHeading || isTestimonialsHeading) && (!style.isCustomTextColor && !element.isCustomTextColor)
          ? (isDarkBg ? "#f4f4f5" : (isCategoriesHeading ? "#0A1128" : "#111827"))
          : effectiveActiveColor;

        const headingGlow = activeVp.textGlow || style.textGlow || null;
        const headingShadow = buildTextGlowShadow(headingGlow);

        const headingStyle = {
          whiteSpace: "pre-line",
          fontSize: isEditMode ? `var(--dynamic-font-size, ${activeFontSize})` : undefined,
          lineHeight: isEditMode ? activeLineHeight : undefined,
          textAlign: isEditMode ? activeAlign : undefined,
          "--font-size-mobile": mobileFontSize,
          "--font-size-tablet": tabletFontSize,
          "--font-size-desktop": desktopFontSize,
          "--line-height-mobile": mobileLineHeight,
          "--line-height-tablet": tabletLineHeight,
          "--line-height-desktop": desktopLineHeight,
          ...dualColorVars,
          ...(effectiveHeadingColor ? { color: effectiveHeadingColor, "--ygt-base-color": effectiveHeadingColor } : {}),
          ...(activeBgColor && activeBgColor !== "transparent" ? { backgroundColor: activeBgColor } : {}),
          ...(activePad ? { padding: activePad, borderRadius: style.borderRadius ? undefined : "8px" } : {}),
          ...resolveFontOverrides(style),
          ...(headingShadow ? { textShadow: headingShadow } : {}),
        };

        const hasExplicitTextWidth = Boolean(activeVp.width && activeVp.width !== "auto");
        const headingHoverClass = !isEditMode
          ? (effectiveHeadingColor ? "ygt-text-hover-custom" : "ygt-text-hover-heading")
          : "";
        const headingClasses = `responsive-heading-size ${weightClass} ${trackingClass} ${fontFam} ${
          !effectiveHeadingColor ? fallbackColorClass : ""
        } ${headingHoverClass} ${alignTextClass} ${responsiveClasses} ${style.borderRadius || ""} whitespace-pre-line outline-none ${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} ${dualColorClass}`;

        const hasTextEffect = style.textEffect && style.textEffect !== "none";
        const isPausedInEdit = isEditMode && style.textEffectPaused;

        const isVarFont = isVariableFont(style.fontFamily);
        const varFontClass = isVarFont ? "variable-font-reactive" : "";

        if (hasTextEffect && (!isEditMode || !isPausedInEdit)) {
          return (
            <div className={`${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} flex flex-col ${alignFlexClass} overflow-visible`} style={alignVars}>
              <AnimatedText
                as="h2"
                text={isEditMode ? (content.text || "") : translate(content.text || "")}
                effect={style.textEffect}
                intensity={style.textEffectIntensity}
                fontId={style.fontFamily}
                isPaused={isPausedInEdit}
                style={headingStyle}
                data-variable-font={isVarFont ? style.fontFamily : undefined}
                className={`${headingClasses} ${varFontClass} ${isEditMode ? "cursor-pointer" : ""}`}
                onClick={(e) => {
                  if (isEditMode) {
                    e.stopPropagation();
                    onSelect("element", element.id);
                  }
                }}
              />
            </div>
          );
        }

        return (
          <div className={`${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} flex flex-col ${alignFlexClass} overflow-visible`} style={alignVars}>
            <h2
              contentEditable={isEditing}
              suppressContentEditableWarning={true}
              data-preserve-color={activeColor ? "true" : undefined}
              data-variable-font={isVarFont ? style.fontFamily : undefined}
              onBlur={handleInlineTextChange}
              onFocus={() => onSelect("element", element.id)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect("element", element.id);
              }}
              onKeyDown={(e) => {
                const fmt = handleFormatShortcut(e, style, type);
                if (fmt) {
                  e.preventDefault();
                  onUpdateElement(element.id, { style: fmt });
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  document.execCommand("insertLineBreak");
                }
              }}
              style={headingStyle}
              className={`${headingClasses} ${varFontClass} ${isEditMode ? "cursor-text select-text" : ""}`}
            >
              {isEditMode ? (content.text || "") : translate(content.text || "")}
            </h2>
          </div>
        );
      }

      case "paragraph":
      case "text": {
        const isEditing = isEditMode;
        const fontFam = resolveFontClass(style);
        const fallbackColorClass = isDarkBg ? "text-neutral-300" : "text-neutral-600";

        const weightClass = style.fontWeight || (style.typography?.includes("font-medium") ? "font-medium" : style.typography?.includes("font-light") ? "font-light" : "font-normal");

        const desktopTextFontSize = deskVp.fontSize || deskVp.computedFontSize || "17px";
        const tabletTextFontSize = tabVp.fontSize || tabVp.computedFontSize || "16px";
        const mobileTextFontSize = mobVp.fontSize || mobVp.computedFontSize || "15px";
        const activeTextFontSize = isMobileViewport ? mobileTextFontSize : isTabletViewport ? tabletTextFontSize : desktopTextFontSize;

        const desktopLineHeight = deskVp.lineHeight || "1.625";
        const tabletLineHeight = tabVp.lineHeight || "1.6";
        const mobileLineHeight = mobVp.lineHeight || "1.625";
        const activeLineHeight = isMobileViewport ? mobileLineHeight : isTabletViewport ? tabletLineHeight : desktopLineHeight;

        // Si tiene un gráfico SVG configurado en lugar de texto
        if (content.svg && content.svg.trim().length > 0) {
          const desktopSvgH = deskVp.svgHeight || content.svgHeight || style.svgHeight || style.height || "24px";
          const desktopSvgW = deskVp.svgWidth || content.svgWidth || style.svgWidth || style.width || "auto";
          const tabletSvgH = tabVp.svgHeight || style.tabletSvgHeight || content.tabletSvgHeight || desktopSvgH;
          const tabletSvgW = tabVp.svgWidth || style.tabletSvgWidth || content.tabletSvgWidth || desktopSvgW;
          const mobileSvgH = mobVp.svgHeight || style.mobileSvgHeight || content.mobileSvgHeight || style.mobileHeight || desktopSvgH;
          const mobileSvgW = mobVp.svgWidth || style.mobileSvgWidth || content.mobileSvgWidth || style.mobileWidth || desktopSvgW;

          const activeSvgH = isMobileViewport ? mobileSvgH : isTabletViewport ? tabletSvgH : desktopSvgH;
          const activeSvgW = isMobileViewport ? mobileSvgW : isTabletViewport ? tabletSvgW : desktopSvgW;

          const svgHeight = isEditMode
            ? `var(--dynamic-svg-height, ${activeSvgH})`
            : undefined;
          const svgWidth = isEditMode
            ? `var(--dynamic-svg-width, ${activeSvgW})`
            : undefined;
          const svgColorMode = content.svgColorMode || style.svgColorMode || "original";
          return (
            <div
              className={`w-full flex flex-col ${alignFlexClass}`}
              style={{
                ...alignVars,
                "--svg-h-mobile": typeof mobileSvgH === "number" ? `${mobileSvgH}px` : mobileSvgH,
                "--svg-h-tablet": typeof tabletSvgH === "number" ? `${tabletSvgH}px` : tabletSvgH,
                "--svg-h-desktop": typeof desktopSvgH === "number" ? `${desktopSvgH}px` : desktopSvgH,
                "--svg-w-mobile": typeof mobileSvgW === "number" ? `${mobileSvgW}px` : mobileSvgW,
                "--svg-w-tablet": typeof tabletSvgW === "number" ? `${tabletSvgW}px` : tabletSvgW,
                "--svg-w-desktop": typeof desktopSvgW === "number" ? `${desktopSvgW}px` : desktopSvgW,
              }}
            >
              <div className={`${alignTextClass} ${responsiveClasses} inline-flex items-center justify-center w-full h-full`}>
                <InlineSvg
                  svg={content.svg}
                  height={svgHeight}
                  width={svgWidth}
                  className="responsive-svg-size"
                  color={activeColor || undefined}
                  colorMode={svgColorMode}
                  alt={content.text || "Text Graphic"}
                />
              </div>
            </div>
          );
        }

        const isCategoriesParagraph = sharedData?.sectionType === "categories" || sharedData?.sectionType === "CATEGORIES" || sharedData?.sectionId === "sec_muzw8goe_eou0";

        const effectiveTextColor = isCategoriesParagraph && (!style.isCustomTextColor && !element.isCustomTextColor)
          ? (isDarkBg ? "#d4d4d8" : "#4b5563")
          : effectiveActiveColor;

        const textGlow = activeVp.textGlow || style.textGlow || null;
        const textShadow = buildTextGlowShadow(textGlow);

        const textStyle = {
          whiteSpace: "pre-line",
          fontSize: isEditMode ? `var(--dynamic-font-size, ${activeTextFontSize})` : undefined,
          lineHeight: isEditMode ? activeLineHeight : undefined,
          textAlign: isEditMode ? activeAlign : undefined,
          "--text-font-size-mobile": mobileTextFontSize,
          "--text-font-size-tablet": tabletTextFontSize,
          "--text-font-size-desktop": desktopTextFontSize,
          "--line-height-mobile": mobileLineHeight,
          "--line-height-tablet": tabletLineHeight,
          "--line-height-desktop": desktopLineHeight,
          ...dualColorVars,
          ...(effectiveTextColor ? { color: effectiveTextColor, "--ygt-base-color": effectiveTextColor } : {}),
          ...(activeBgColor && activeBgColor !== "transparent" ? { backgroundColor: activeBgColor } : {}),
          ...(activePad ? { padding: activePad, borderRadius: style.borderRadius ? undefined : "8px" } : {}),
          ...resolveFontOverrides(style),
          ...(textShadow ? { textShadow: textShadow } : {}),
        };

        const hasExplicitTextWidth = Boolean(activeVp.width && activeVp.width !== "auto");
        const maxWClass = hasExplicitTextWidth ? "w-full" : "w-fit max-w-2xl";
        const textHoverClass = !isEditMode
          ? (effectiveTextColor ? "ygt-text-hover-custom" : "ygt-text-hover-muted")
          : "";
        const textClasses = `responsive-text-size ${weightClass} ${fontFam} ${
          !effectiveTextColor ? fallbackColorClass : ""
        } ${textHoverClass} ${alignTextClass} ${responsiveClasses} ${style.borderRadius || ""} whitespace-pre-line outline-none ${maxWClass} ${dualColorClass}`;

        const hasTextEffect = style.textEffect && style.textEffect !== "none";
        const isPausedInEdit = isEditMode && style.textEffectPaused;

        const isVarFont = isVariableFont(style.fontFamily);
        const varFontClass = isVarFont ? "variable-font-reactive" : "";

        if (hasTextEffect && (!isEditMode || !isPausedInEdit)) {
          return (
            <div className={`${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} flex flex-col ${alignFlexClass} overflow-visible`} style={alignVars}>
              <AnimatedText
                as="p"
                text={isEditMode ? (content.text || "") : translate(content.text || "")}
                effect={style.textEffect}
                intensity={style.textEffectIntensity}
                fontId={style.fontFamily}
                isPaused={isPausedInEdit}
                style={textStyle}
                data-variable-font={isVarFont ? style.fontFamily : undefined}
                className={`${textClasses} ${varFontClass} ${isEditMode ? "cursor-pointer" : ""}`}
                onClick={(e) => {
                  if (isEditMode) {
                    e.stopPropagation();
                    onSelect("element", element.id);
                  }
                }}
              />
            </div>
          );
        }

        return (
          <div className={`${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} flex flex-col ${alignFlexClass} overflow-visible`} style={alignVars}>
            <p
              contentEditable={isEditing}
              suppressContentEditableWarning={true}
              data-preserve-color={activeColor ? "true" : undefined}
              data-variable-font={isVarFont ? style.fontFamily : undefined}
              onBlur={handleInlineTextChange}
              onFocus={() => onSelect("element", element.id)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect("element", element.id);
              }}
              onKeyDown={(e) => {
                const fmt = handleFormatShortcut(e, style, type);
                if (fmt) {
                  e.preventDefault();
                  onUpdateElement(element.id, { style: fmt });
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  document.execCommand("insertLineBreak");
                }
              }}
              style={textStyle}
              className={`${textClasses} ${varFontClass} ${isEditMode ? "cursor-text select-text" : ""}`}
            >
              {isEditMode ? (content.text || "") : translate(content.text || "")}
            </p>
          </div>
        );
      }

      case "rich_text": {
        const fontFam = resolveFontClass(style);
        const fallbackColorClass = isDarkBg ? "text-neutral-300" : "text-neutral-700";
        const cleanTypo = sanitizeTypographyClasses(style.typography || "leading-relaxed");

        const hasExplicitTextWidth = Boolean(activeVp.width && activeVp.width !== "auto");

        return (
          <div className={`${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} flex flex-col ${alignFlexClass}`} style={alignVars}>
            <div
              data-preserve-color={effectiveActiveColor ? "true" : undefined}
              style={{
                whiteSpace: "pre-line",
                textAlign: isEditMode ? activeAlign : undefined,
                ...(activeVp.fontSize ? { fontSize: activeVp.fontSize } : {}),
                ...dualColorVars,
                ...(effectiveActiveColor ? { color: effectiveActiveColor } : {}),
                ...(activeBgColor && activeBgColor !== "transparent" ? { backgroundColor: activeBgColor } : {}),
                ...(activePad ? { padding: activePad, borderRadius: "8px" } : {}),
                ...resolveFontOverrides(style),
              }}
              className={`prose max-w-none ${cleanTypo} ${fontFam} ${!effectiveActiveColor ? fallbackColorClass : ""} ${alignTextClass} ${responsiveClasses} whitespace-pre-line ${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} ${dualColorClass}`}
              dangerouslySetInnerHTML={{ __html: content.html || content.text || "" }}
            />
          </div>
        );
      }

      case "button": {
        const hasButtonSvg = Boolean(content.svg && content.svg.trim().length > 0);
        const hasButtonText = Boolean(content.text && content.text.trim().length > 0);
        const rawFormat = content.buttonFormat || style.buttonFormat;
        const isSvgOnly = rawFormat === "svg_only" || (!rawFormat && hasButtonSvg && !hasButtonText);
        const isSvgText = rawFormat === "svg_text" || (!rawFormat && hasButtonSvg && hasButtonText);
        const isPureSvg = isSvgOnly && (style.buttonShape === "none" || style.surface === "transparent" || style.isPureSvg === true || style.pureSvg === true);

        let borderRadius = "rounded-xl";
        if (style.buttonShape === "none" || isPureSvg) {
          borderRadius = "";
        } else if (style.buttonShape === "cuadrado" || style.borderRadius === "rounded-none") {
          borderRadius = "rounded-none";
        } else if (style.buttonShape === "redondo" || style.borderRadius === "rounded-full") {
          borderRadius = "rounded-full";
        } else if (style.buttonShape === "redondeado" || style.borderRadius === "rounded-xl" || style.borderRadius === "rounded-lg") {
          borderRadius = "rounded-xl";
        } else if (style.borderRadius) {
          borderRadius = style.borderRadius;
        }

        const mobileBtnPreset = mobVp.buttonSize || mobVp.size || style.mobileButtonSize || style.mobileSize || "md";
        const tabletBtnPreset = tabVp.buttonSize || tabVp.size || style.tabletButtonSize || style.tabletSize || "md";
        const desktopBtnPreset = deskVp.buttonSize || deskVp.size || style.buttonSize || style.size || "md";

        const defaultMobileBtnFontSize = mobileBtnPreset === "sm" ? "12px" : mobileBtnPreset === "lg" ? "16px" : "14px";
        const defaultTabletBtnFontSize = tabletBtnPreset === "sm" ? "12px" : tabletBtnPreset === "lg" ? "15.5px" : "13.5px";
        const defaultDesktopBtnFontSize = desktopBtnPreset === "sm" ? "12px" : desktopBtnPreset === "lg" ? "16px" : "14px";

        const effectiveMobileBtnFontSize = mobVp.buttonFontSize || style.mobileButtonFontSize || defaultMobileBtnFontSize;
        const effectiveTabletBtnFontSize = tabVp.buttonFontSize || style.tabletButtonFontSize || defaultTabletBtnFontSize;
        const effectiveDesktopBtnFontSize = deskVp.buttonFontSize || style.buttonFontSize || defaultDesktopBtnFontSize;

        const effectiveSizeKey = isMobileViewport ? mobileBtnPreset : isTabletViewport ? tabletBtnPreset : desktopBtnPreset;
        const effectiveBtnFontSize = isMobileViewport ? effectiveMobileBtnFontSize : isTabletViewport ? effectiveTabletBtnFontSize : effectiveDesktopBtnFontSize;

        let sizeClasses = "";
        if (activePad) {
          sizeClasses = isPureSvg ? "" : (isSvgOnly ? "aspect-square" : "font-semibold gap-[0.6em]");
        } else if (isPureSvg) {
          sizeClasses = "p-1";
        } else if (isSvgOnly) {
          sizeClasses = "p-[0.65em] aspect-square flex items-center justify-center";
        } else {
          sizeClasses = "px-[1.6em] py-[0.65em] font-semibold gap-[0.6em]";
        }

        const circleSize = "w-[1.6em] h-[1.6em]";
        const arrowIconSize = "w-[0.9em] h-[0.9em]";

        let surfaceBtnClass = "";
        if (isPureSvg) {
          surfaceBtnClass = "bg-transparent border-0 shadow-none hover:bg-transparent";
        } else {
          const isLiquidGlass = style.surface === "liquid_glass" || style.surface === "glass_regular";
          if (isLiquidGlass) {
            surfaceBtnClass = "btn-liquid-glass";
          } else if (style.surface === "translucent") {
            surfaceBtnClass = isDarkBg
              ? "surface-translucent text-white hover:bg-neutral-800/95"
              : "surface-translucent text-neutral-900 hover:bg-white/95";
          } else if (style.surface === "glass_clear") {
            surfaceBtnClass = isDarkBg
              ? "liquid-glass-clear text-white hover:bg-white/20"
              : "liquid-glass-clear text-neutral-900 hover:bg-white/80";
          } else if (style.surface === "glass_dark") {
            surfaceBtnClass = "liquid-glass-dark text-white hover:bg-neutral-900/90";
          }
        }

        const explicitBtnBg = resolveCleanBgColor(style.buttonBgColor || content.buttonBgColor);
        const explicitBtnTextColor = resolveCleanColor(style.buttonTextColor || content.buttonTextColor);
        const rawBg = explicitBtnBg || (activeBgColor && activeBgColor !== "transparent" ? activeBgColor : null);
        const rawTextColor = explicitBtnTextColor || activeColor || null;
        const hasExplicitUserColors = Boolean(rawBg || rawTextColor);

        const baseBg = rawBg || (style.backgroundColor?.includes("white") || style.backgroundColor?.includes("50") ? "#ffffff" : "#09090b");
        const baseTextColor = rawTextColor || (isDarkColor(baseBg) ? "#ffffff" : "#09090b");

        let effectiveBtnBg = baseBg;
        let effectiveBtnTextColor = baseTextColor;

        if (!surfaceBtnClass && !isPureSvg) {
          if (!hasExplicitUserColors && !rawBg) {
            const isBaseBgDark = isDarkColor(effectiveBtnBg);
            if (isDarkBg && isBaseBgDark) {
              effectiveBtnBg = "#ffffff";
              effectiveBtnTextColor = "#09090b";
            } else if (!isDarkBg && !isBaseBgDark) {
              effectiveBtnBg = "#09090b";
              effectiveBtnTextColor = "#ffffff";
            }
          }
        }

        const isLiquidGlass = !isPureSvg && (style.surface === "liquid_glass" || style.surface === "glass_regular");
        const liquidToken = isLiquidGlass ? getLiquidGlassToken({
          bgColor: rawBg,
          textColor: rawTextColor,
          isDarkBg,
        }) : null;

        const isDarkBtn = isLiquidGlass
          ? liquidToken.isDarkBtn
          : (surfaceBtnClass && !isPureSvg ? isDarkBg : isDarkColor(effectiveBtnBg));

        const effectiveDisplayTextColor = isPureSvg
          ? (explicitBtnTextColor || (isDarkBg ? "#ffffff" : "#09090b"))
          : (isLiquidGlass ? liquidToken.color : effectiveBtnTextColor);

        const btnGlow = activeVp.textGlow || style.textGlow || null;
        const btnShadow = buildTextGlowShadow(btnGlow);

        const customInlineStyle = {
          ...(!surfaceBtnClass && !isPureSvg ? { backgroundColor: effectiveBtnBg } : {}),
          ...(!surfaceBtnClass && !isPureSvg ? { color: effectiveBtnTextColor } : {}),
          ...(isPureSvg ? { backgroundColor: "transparent", color: effectiveDisplayTextColor } : {}),
          ...(activePad ? { padding: activePad } : (isPureSvg && !activePad ? { padding: 0 } : {})),
          ...(activeVp.width ? { width: "100%" } : {}),
          ...(activeVp.height ? { height: "100%" } : {}),
          ...(isLiquidGlass ? {
            "--glass-bg": liquidToken.bg,
            "--glass-bg-hover": liquidToken.bgHover,
            "--glass-bg-active": liquidToken.bgActive,
            "--glass-border": liquidToken.border,
            "--glass-border-hover": liquidToken.borderHover,
            "--glass-color": liquidToken.color,
            "--glass-color-hover": liquidToken.colorHover,
            "--glass-shadow": liquidToken.shadow,
            "--glass-shadow-hover": liquidToken.shadowHover,
            "--glass-focus": liquidToken.focus,
            color: liquidToken.color,
          } : {}),
          fontSize: isEditMode ? `var(--dynamic-button-font-size, ${effectiveBtnFontSize})` : undefined,
          "--btn-font-mobile": effectiveMobileBtnFontSize,
          "--btn-font-tablet": effectiveTabletBtnFontSize,
          "--btn-font-desktop": effectiveDesktopBtnFontSize,
          ...resolveFontOverrides(style),
          ...(btnShadow ? { textShadow: btnShadow } : {}),
        };

        const tactileHighlight = (!surfaceBtnClass && !isPureSvg)
          ? (isDarkBtn
              ? "shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_4px_rgba(0,0,0,0.18)] border border-white/10 hover:border-white/20"
              : "shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_4px_rgba(0,0,0,0.06)] border border-neutral-200/90 hover:border-neutral-300")
          : "";

        const pureSvgInteractiveClass = isPureSvg
          ? "hover:scale-105 active:scale-95 transition-transform duration-200"
          : "ygt-btn-bounce hover:opacity-95";

        const btnClass = `${resolveFontClass(style)} group tactile-btn responsive-btn-size inline-flex items-center justify-center text-center whitespace-nowrap ${surfaceBtnClass} ${borderRadius} ${sizeClasses} ${tactileHighlight} cursor-pointer select-none transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${pureSvgInteractiveClass} tracking-tight`;

        const url = link?.url || content.url || "#";
        const target = link?.openInNewTab ? "_blank" : undefined;
        const rel = link?.openInNewTab ? "noopener noreferrer" : undefined;

        const effectiveSvgHeight = activeVp.svgHeight || content.svgHeight || (isPureSvg ? (effectiveSizeKey === "sm" ? "24px" : effectiveSizeKey === "lg" ? "48px" : "32px") : (effectiveSizeKey === "sm" ? "16px" : effectiveSizeKey === "lg" ? "24px" : "20px"));
        const effectiveSvgWidth = activeVp.svgWidth || content.svgWidth || "auto";
        const effectiveSvgColorMode = content.svgColorMode || (isPureSvg ? (isDarkBg ? "white" : "current") : "current");

        let buttonLabel;
        if (isSvgOnly) {
          if (hasButtonSvg) {
            buttonLabel = (
              <InlineSvg
                svg={content.svg}
                height={effectiveSvgHeight}
                width={effectiveSvgWidth}
                colorMode={effectiveSvgColorMode}
                color={effectiveDisplayTextColor}
                alt={content.ariaLabel || content.text || "Botón SVG"}
              />
            );
          } else if (isEditMode) {
            buttonLabel = (
              <span className="text-xs text-gray-400 italic flex items-center gap-1.5 border border-dashed border-gray-400/50 rounded-md px-2 py-1">
                <LucideIcons.Sparkles className="w-3.5 h-3.5 text-orange-500" />
                Configurar SVG en el Inspector
              </span>
            );
          } else {
            buttonLabel = null;
          }
        } else if (isSvgText) {
          const textLabel = isEditMode ? (content.text || "Botón") : translate(content.text || "Botón");
          buttonLabel = (
            <span className="inline-flex items-center gap-[0.5em]">
              <InlineSvg
                svg={content.svg}
                height={effectiveSvgHeight}
                width={effectiveSvgWidth}
                colorMode={effectiveSvgColorMode}
                color={effectiveDisplayTextColor}
                alt={content.ariaLabel || content.text || "Icono"}
              />
              <span>{textLabel}</span>
            </span>
          );
        } else {
          buttonLabel = isEditMode ? (content.text || "Botón") : translate(content.text || "Botón");
        }

        const showTrailingArrow = isSvgOnly
          ? (style.hasArrow === true)
          : (style.hasArrow !== false);

        const innerContent = showTrailingArrow ? (
          <span className="inline-flex items-center justify-center gap-[0.6em] whitespace-nowrap">
            <span className={`${circleSize} invisible shrink-0 pointer-events-none select-none`} aria-hidden="true" />
            <span className="text-center whitespace-nowrap">{buttonLabel}</span>
            <span
              className={`${circleSize} rounded-full flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:-translate-y-[0.5px] group-hover:scale-105 shrink-0 shadow-2xs ${
                isDarkBtn ? "bg-white/15 text-white" : "bg-black/10 text-neutral-900"
              }`}
            >
              <LucideIcons.ArrowRight className={arrowIconSize} />
            </span>
          </span>
        ) : (
          <span className="text-center whitespace-nowrap flex items-center justify-center">{buttonLabel}</span>
        );

        const accessibleAriaLabel = content.ariaLabel || content.text || (isSvgOnly ? "Botón" : undefined);
        const accessibleTitle = content.title || accessibleAriaLabel;

        const buttonElement = mode !== "live" ? (
          <span
            className={btnClass}
            style={customInlineStyle}
            data-preserve-color={hasExplicitUserColors ? "true" : undefined}
            aria-label={accessibleAriaLabel}
            title={accessibleTitle}
          >
            {innerContent}
          </span>
        ) : (
          <Link
            href={url}
            target={target}
            rel={rel}
            className={btnClass}
            style={customInlineStyle}
            data-preserve-color={hasExplicitUserColors ? "true" : undefined}
            aria-label={accessibleAriaLabel}
            title={accessibleTitle}
          >
            {innerContent}
          </Link>
        );

        return (
          <div className={`w-full flex ${alignFlexClass} ${responsiveClasses} overflow-visible`} style={alignVars}>
            {buttonElement}
          </div>
        );
      }

      case "button_group": {
        const buttons = content.buttons || [];
        const justifyClass =
          activeAlign === "center"
            ? "justify-center"
            : activeAlign === "right"
            ? "justify-end"
            : "justify-start";

        return (
          <div className={`flex flex-wrap items-center ${justifyClass} ${style.gap || "gap-3"} ${responsiveClasses}`} style={alignVars}>
            {buttons.map((btn, idx) => {
              const btnCleanBg = resolveCleanBgColor(btn.backgroundColor || btn.style);
              const btnCleanColor = resolveCleanColor(btn.textColor || btn.color || btn.style);
              const defaultStyle = isDarkBg
                ? "bg-white text-neutral-900 hover:bg-neutral-100 shadow-xs border border-white/20"
                : "bg-neutral-900 text-white hover:bg-neutral-800 shadow-xs border border-neutral-800";

              let btnClass = btn.style || defaultStyle;
              if (!btnCleanBg && isDarkBg && (btnClass.includes("bg-black") || btnClass.includes("bg-neutral-900") || btnClass.includes("bg-slate-900"))) {
                btnClass = "bg-white text-neutral-900 hover:bg-neutral-100 shadow-xs border border-white/20";
              } else if (!btnCleanBg && !isDarkBg && (btnClass.includes("bg-white") && btnClass.includes("text-black"))) {
                btnClass = "bg-neutral-900 text-white hover:bg-neutral-800 shadow-xs border border-neutral-800";
              }

              return (
                <span
                  key={btn.id || idx}
                  data-preserve-color={btnCleanBg || btnCleanColor ? "true" : undefined}
                  style={{
                    ...(btnCleanBg ? { backgroundColor: btnCleanBg } : {}),
                    ...(btnCleanColor ? { color: btnCleanColor } : {}),
                  }}
                  className={`tactile-btn px-5 py-2.5 rounded-md text-sm font-semibold cursor-pointer transition-all ${btnClass}`}
                >
                  {btn.text}
                </span>
              );
            })}
          </div>
        );
      }

      case "search": {
        return (
          <SearchElementRenderer
            element={element}
            mode={mode}
            isEditMode={isEditMode}
            style={style}
            activeVp={activeVp}
            content={content}
            link={link}
            translate={translate}
            alignFlexClass={alignFlexClass}
            alignVars={alignVars}
            responsiveClasses={responsiveClasses}
            onSelect={onSelect}
            isDarkBg={isDarkBg}
            sharedData={sharedData}
          />
        );
      }

      case "image": {
        const isCustomHeight = Boolean(activeVp.height && activeVp.height !== "auto");
        const isCustomWidth = Boolean(activeVp.width && activeVp.width !== "auto");

        if (!content.src) {
          if (isEditMode) {
            return (
              <div className={`${isCustomWidth ? "w-full" : "w-auto max-w-full"} ${isCustomHeight ? "h-full" : ""} flex ${alignFlexClass} ${responsiveClasses} shrink-0`} style={alignVars}>
                <div className={`w-full ${isCustomHeight ? "h-full" : "h-28"} border-2 border-dashed border-gray-300 dark:border-neutral-700 ${style.borderRadius || "rounded-xl"} p-4 text-center flex flex-col items-center justify-center gap-1.5 bg-white/90 dark:bg-neutral-800/90 backdrop-blur-xs text-gray-500 hover:border-blue-500 hover:bg-blue-50/20 transition-all shrink-0 shadow-md`}>
                  <LucideIcons.Image className="w-6 h-6 text-gray-400" />
                  <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">Imagen</p>
                  <p className="text-[11px] text-gray-400">Haz clic aquí para subir una imagen desde tu dispositivo</p>
                </div>
              </div>
            );
          }
          return null;
        }
        const imgMobilePosRaw = mobVp.objectPosition || mobVp.backgroundPosition || style.backgroundPositionMobile || style.objectPositionMobile || "50% 50%";
        const imgTabletPosRaw = tabVp.objectPosition || tabVp.backgroundPosition || style.backgroundPositionTablet || style.objectPositionTablet || "50% 50%";
        const imgDesktopPosRaw = deskVp.objectPosition || deskVp.backgroundPosition || style.backgroundPositionDesktop || style.objectPositionDesktop || style.objectPosition || style.backgroundPosition || "50% 50%";
        const imgMobilePos = parsePosition(imgMobilePosRaw);
        const imgTabletPos = parsePosition(imgTabletPosRaw);
        const imgDesktopPos = parsePosition(imgDesktopPosRaw);
        const activeImgPos = isMobileViewport ? imgMobilePos : isTabletViewport ? imgTabletPos : imgDesktopPos;

        // Recorte no destructivo por viewport (react-easy-crop)
        const desktopCrop = getCropData(element, "desktop");
        const tabletCrop = getCropData(element, "tablet") || desktopCrop;
        const mobileCrop = getCropData(element, "mobile");
        const activeCrop = isMobileViewport ? mobileCrop : isTabletViewport ? tabletCrop : desktopCrop;

        const desktopCropStyles = desktopCrop?.percentCrop ? computeCropStyles(desktopCrop.percentCrop) : null;
        const tabletCropStyles = tabletCrop?.percentCrop ? computeCropStyles(tabletCrop.percentCrop) : desktopCropStyles;
        const mobileCropStyles = mobileCrop?.percentCrop ? computeCropStyles(mobileCrop.percentCrop) : null;
        const activeCropStyles = activeCrop?.percentCrop ? computeCropStyles(activeCrop.percentCrop) : null;

        const hasCropClass = (isEditMode ? Boolean(activeCropStyles) : Boolean(desktopCropStyles || tabletCropStyles || mobileCropStyles)) ? "has-image-crop" : "";

        const imgCropVars = {
          '--crop-w-desktop': desktopCropStyles ? desktopCropStyles.scaleW : '100%',
          '--crop-h-desktop': desktopCropStyles ? desktopCropStyles.scaleH : '100%',
          '--crop-left-desktop': desktopCropStyles ? desktopCropStyles.left : '0%',
          '--crop-top-desktop': desktopCropStyles ? desktopCropStyles.top : '0%',
          '--crop-w-tablet': tabletCropStyles ? tabletCropStyles.scaleW : (desktopCropStyles ? desktopCropStyles.scaleW : '100%'),
          '--crop-h-tablet': tabletCropStyles ? tabletCropStyles.scaleH : (desktopCropStyles ? desktopCropStyles.scaleH : '100%'),
          '--crop-left-tablet': tabletCropStyles ? tabletCropStyles.left : (desktopCropStyles ? desktopCropStyles.left : '0%'),
          '--crop-top-tablet': tabletCropStyles ? tabletCropStyles.top : (desktopCropStyles ? desktopCropStyles.top : '0%'),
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

        return (
          <div className={`${isCustomWidth ? "w-full" : "w-auto max-w-full"} ${isCustomHeight ? "h-full" : ""} flex ${alignFlexClass} ${responsiveClasses} shrink-0`} style={alignVars}>
            <div
              className={`relative overflow-hidden ${style.borderRadius || "rounded-xl"} ${isCustomHeight ? "h-full" : ""} ${isCustomWidth ? "w-full" : "w-auto max-w-full"} shrink-0`}
              style={{
                ...(activePad ? { padding: activePad } : {}),
                ...(activeCrop?.aspect ? { aspectRatio: `${activeCrop.aspect}` } : (activeCrop?.percentCrop?.width && activeCrop?.percentCrop?.height ? { aspectRatio: `${activeCrop.percentCrop.width} / ${activeCrop.percentCrop.height}` } : {})),
              }}
            >
              <img
                src={content.src}
                alt={content.alt || "Imagen"}
                className={`w-full ${isCustomHeight ? "h-full" : "h-auto"} object-cover ${isCustomHeight ? "" : (style.maxHeight && style.maxHeight !== "none" ? style.maxHeight : "max-h-[500px]")} bg-image-responsive ${hasCropClass}`}
                style={{
                  ...imgCropVars,
                  objectPosition: (isEditMode && activeCropStyles) ? undefined : `${activeImgPos.x}% ${activeImgPos.y}%`,
                  objectFit: (isEditMode && activeCropStyles) ? "cover" : "cover",
                  '--bg-pos-mobile': formatPosition(imgMobilePos.x, imgMobilePos.y),
                  '--bg-pos-tablet': formatPosition(imgTabletPos.x, imgTabletPos.y),
                  '--bg-pos-desktop': formatPosition(imgDesktopPos.x, imgDesktopPos.y),
                }}
                loading="lazy"
                draggable={false}
              />
            </div>
          </div>
        );
      }

      case "video": {
        if (!content.src) return null;
        const isCustomHeight = Boolean(activeVp.height && activeVp.height !== "auto");
        return (
          <div className={`w-full ${isCustomHeight ? "h-full" : ""} flex ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <div className={`w-full ${isCustomHeight ? "h-full" : ""} overflow-hidden ${style.borderRadius || "rounded-xl"}`}>
              <video
                src={content.src}
                autoPlay={content.autoplay !== false}
                loop={content.loop !== false}
                muted={content.muted !== false}
                controls={content.controls === true}
                className={`w-full ${isCustomHeight ? "h-full" : "h-auto max-h-[500px]"} object-cover`}
              />
            </div>
          </div>
        );
      }

      case "icon": {
        const IconComponent = LucideIcons[content.iconName] || LucideIcons.Sparkles;
        const activeIconSize = activeVp.size || style.size || "md";
        const customDim = activeVp.svgHeight || activeVp.height || activeVp.svgWidth || activeVp.width || "";
        let iconPx = 44;
        if (customDim && customDim !== "auto") {
          iconPx = parseInt(customDim, 10) || 44;
        } else if (activeIconSize === "sm") {
          iconPx = isMobileViewport ? 24 : isTabletViewport ? 26 : 28;
        } else if (activeIconSize === "md") {
          iconPx = isMobileViewport ? 36 : isTabletViewport ? 42 : 48;
        } else if (activeIconSize === "lg") {
          iconPx = isMobileViewport ? 56 : isTabletViewport ? 68 : 80;
        } else if (activeIconSize === "xl") {
          iconPx = isMobileViewport ? 84 : isTabletViewport ? 104 : 128;
        }

        const colorClass = activeColor ? "" : (isDarkBg ? "text-neutral-100" : "text-neutral-900");

        return (
          <div className={`w-full flex ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <div
              data-preserve-color={activeColor || activeBgColor ? "true" : undefined}
              style={{
                width: `${iconPx}px`,
                height: `${iconPx}px`,
                ...(activeColor ? { color: activeColor } : {}),
                ...(activeBgColor ? { backgroundColor: activeBgColor, borderRadius: "0.75rem" } : {}),
                ...(activePad ? { padding: activePad } : {}),
              }}
              className={`inline-flex items-center justify-center ${colorClass}`}
            >
              <IconComponent className="w-full h-full" strokeWidth={1.75} />
            </div>
          </div>
        );
      }

      case "logo": {
        const logoColorClass = activeColor ? "" : (isDarkBg ? "text-white" : "text-gray-900");
        const cleanLogoTypo = sanitizeTypographyClasses(style.typography || "text-xl font-bold tracking-widest uppercase", {
          stripSize: Boolean(activeVp.fontSize),
          stripColor: Boolean(activeColor),
        });
        return (
          <div className={`w-full flex ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <div
              data-preserve-color={activeColor || activeBgColor ? "true" : undefined}
              style={{
                ...(activeColor ? { color: activeColor } : {}),
                ...(activeBgColor ? { backgroundColor: activeBgColor } : {}),
                ...(activeVp.fontSize ? { fontSize: activeVp.fontSize } : {}),
                ...(activePad ? { padding: activePad } : {}),
              }}
              className={`${cleanLogoTypo} ${logoColorClass} ${alignTextClass}`}
            >
              {content.src ? (
                <img src={content.src} alt={content.text || "Logo"} className="h-8 w-auto object-contain inline-block" />
              ) : (
                <span>{content.text || "MARCA"}</span>
              )}
            </div>
          </div>
        );
      }

      case "badge": {
        let badgeSize = activeVp.size || style.size || "md";
        if (!activeVp.size && !style.size && style.typography) {
          if (style.typography.includes("text-[9px]") || style.typography.includes("text-xs")) badgeSize = "sm";
          else if (style.typography.includes("text-base") || style.typography.includes("text-lg")) badgeSize = "lg";
          else if (style.typography.includes("text-xl")) badgeSize = "xl";
        }

        const badgeSizeMap = {
          sm: "px-2.5 py-0.5 text-[9px] tracking-[0.16em]",
          md: "px-3.5 py-1 text-[11px] tracking-[0.18em]",
          lg: "px-4.5 py-1.5 text-xs tracking-[0.2em]",
          xl: "px-5 py-2 text-sm tracking-[0.22em]",
        };
        const sizeClasses = badgeSizeMap[badgeSize] || badgeSizeMap.md;

        const isLiquidGlass = style.surface === "liquid_glass" || style.surface === "glass_regular";
        const isTranslucent = style.surface === "translucent";

        const rawCustomBg = activeBgColor;
        const rawCustomTextColor = activeColor;

        let effectiveBadgeBg = rawCustomBg || (isDarkBg ? "rgba(255, 255, 255, 0.12)" : "#09090b");
        let effectiveBadgeTextColor = rawCustomTextColor || (isDarkColor(effectiveBadgeBg) ? "#ffffff" : "#09090b");

        if (rawCustomBg && !rawCustomTextColor) {
          effectiveBadgeTextColor = isDarkColor(effectiveBadgeBg) ? "#ffffff" : "#09090b";
        }

        const liquidToken = isLiquidGlass ? getLiquidGlassToken({
          bgColor: rawCustomBg,
          textColor: rawCustomTextColor,
          isDarkBg,
        }) : null;

        const badgeGlow = activeVp.textGlow || style.textGlow || null;
        const badgeShadow = buildTextGlowShadow(badgeGlow);

        const isDarkBadgeBg = isLiquidGlass
          ? liquidToken.isDarkBtn
          : isDarkColor(effectiveBadgeBg);

        const borderClass = isDarkBadgeBg ? "border-white/15" : "border-neutral-200";

        let surfaceBadgeClass = "";
        let badgeInlineStyle = {
          ...(activeVp.fontSize ? { fontSize: activeVp.fontSize } : {}),
          ...(activePad ? { padding: activePad } : {}),
          ...resolveFontOverrides(style),
          ...(badgeShadow ? { textShadow: badgeShadow } : {}),
        };

        if (isLiquidGlass) {
          surfaceBadgeClass = "badge-liquid-glass";
          badgeInlineStyle = {
            ...badgeInlineStyle,
            "--glass-bg": liquidToken.bg,
            "--glass-bg-hover": liquidToken.bgHover,
            "--glass-border": liquidToken.border,
            "--glass-color": liquidToken.color,
            "--glass-shadow": liquidToken.shadow,
            color: liquidToken.color,
          };
        } else if (isTranslucent) {
          surfaceBadgeClass = isDarkBg
            ? "bg-white/10 text-white border border-white/20 backdrop-blur-md"
            : "bg-neutral-900/10 text-neutral-900 border border-neutral-900/15 backdrop-blur-md";
          badgeInlineStyle = {
            ...badgeInlineStyle,
            ...(rawCustomBg ? { backgroundColor: rawCustomBg } : {}),
            color: effectiveBadgeTextColor,
          };
        } else {
          surfaceBadgeClass = `border ${borderClass}`;
          badgeInlineStyle = {
            ...badgeInlineStyle,
            backgroundColor: effectiveBadgeBg,
            color: effectiveBadgeTextColor,
          };
        }

        const effectiveDisplayColor = isLiquidGlass ? liquidToken.color : effectiveBadgeTextColor;
        const activeSvgHeight = activeVp.svgHeight || content.svgHeight || (badgeSize === "sm" ? "16px" : badgeSize === "lg" ? "28px" : badgeSize === "xl" ? "42px" : "20px");
        const activeSvgWidth = activeVp.svgWidth || content.svgWidth || "auto";

        return (
          <div className={`w-full flex ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <span
              data-preserve-color="true"
              style={badgeInlineStyle}
              className={`${resolveFontClass(style)} inline-flex items-center justify-center font-semibold uppercase rounded-full shadow-2xs ${surfaceBadgeClass} ${sizeClasses} select-none transition-all duration-200`}
            >
              {content.svg && content.svg.trim().length > 0 ? (
                <InlineSvg
                  svg={content.svg}
                  height={activeSvgHeight}
                  width={activeSvgWidth}
                  colorMode={content.svgColorMode || "current"}
                  color={effectiveDisplayColor}
                  alt={content.text || "Badge"}
                />
              ) : (
                isEditMode ? (content.text || "Badge") : translate(content.text || "Badge")
              )}
            </span>
          </div>
        );
      }

      case "quote": {
        const desktopQuoteFontSize = deskVp.fontSize || deskVp.computedFontSize || "18px";
        const tabletQuoteFontSize = tabVp.fontSize || tabVp.computedFontSize || "16.5px";
        const mobileQuoteFontSize = mobVp.fontSize || mobVp.computedFontSize || "15px";
        const activeQuoteFontSize = isMobileViewport ? mobileQuoteFontSize : isTabletViewport ? tabletQuoteFontSize : desktopQuoteFontSize;
        const desktopQuoteLineHeight = deskVp.lineHeight || "1.45";
        const tabletQuoteLineHeight = tabVp.lineHeight || "1.48";
        const mobileQuoteLineHeight = mobVp.lineHeight || "1.45";
        const activeQuoteLineHeight = isMobileViewport ? mobileQuoteLineHeight : isTabletViewport ? tabletQuoteLineHeight : desktopQuoteLineHeight;

        const quoteGlow = activeVp.textGlow || style.textGlow || null;
        const quoteShadow = buildTextGlowShadow(quoteGlow);

        const customColor = effectiveActiveColor;
        const colorClass = customColor ? "" : (isDarkBg ? "text-neutral-200" : "text-neutral-800");

        const quoteBlockBg = isDarkBg 
          ? "border-neutral-500 bg-neutral-900/80 text-neutral-100" 
          : "border-neutral-900 bg-neutral-50/80 text-neutral-900";
        const citeColor = isDarkBg ? "text-neutral-400" : "text-neutral-500";
        const activeSvgHeight = activeVp.svgHeight || content.svgHeight || "48px";
        const activeSvgWidth = activeVp.svgWidth || content.svgWidth || "auto";

        const hasExplicitTextWidth = Boolean(activeVp.width && activeVp.width !== "auto");

        return (
          <div className={`${hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"} flex flex-col ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <blockquote
              data-preserve-color={activeBgColor || customColor ? "true" : undefined}
              style={{
                ...(activeBgColor ? { backgroundColor: activeBgColor } : {}),
                ...(activePad ? { padding: activePad } : {}),
              }}
              className={`p-4 sm:p-5 border-l-4 rounded-r-xl max-w-2xl shadow-2xs ${quoteBlockBg}`}
            >
              {content.svg && content.svg.trim().length > 0 ? (
                <div className="mb-2">
                  <InlineSvg
                    svg={content.svg}
                    height={activeSvgHeight}
                    width={activeSvgWidth}
                    color={customColor}
                    colorMode={content.svgColorMode || "original"}
                    alt={content.text || "Quote"}
                  />
                </div>
              ) : (style.textEffect && style.textEffect !== "none" && (!isEditMode || !style.textEffectPaused)) ? (
                <AnimatedText
                  as="p"
                  text={content.text || ""}
                  effect={style.textEffect}
                  intensity={style.textEffectIntensity}
                  fontId={style.fontFamily}
                  isPaused={isEditMode && style.textEffectPaused}
                  style={{
                    whiteSpace: "pre-line",
                    fontSize: isEditMode ? `var(--dynamic-font-size, ${activeQuoteFontSize})` : activeQuoteFontSize,
                    lineHeight: activeQuoteLineHeight,
                    "--text-font-size-mobile": mobileQuoteFontSize,
                    "--text-font-size-tablet": tabletQuoteFontSize,
                    "--text-font-size-desktop": desktopQuoteFontSize,
                    "--line-height-mobile": mobileQuoteLineHeight,
                    "--line-height-tablet": tabletQuoteLineHeight,
                    "--line-height-desktop": desktopQuoteLineHeight,
                    ...(customColor ? { color: customColor } : {}),
                    ...resolveFontOverrides(style),
                    ...(quoteShadow ? { textShadow: quoteShadow } : {}),
                  }}
                  className={`responsive-text-size italic font-serif ${resolveFontClass(style)} ${colorClass} whitespace-pre-line ${isEditMode ? "cursor-pointer" : ""}`}
                  onClick={(e) => {
                    if (isEditMode) {
                      e.stopPropagation();
                      onSelect("element", element.id);
                    }
                  }}
                />
              ) : (
                <p
                  contentEditable={isEditMode}
                  suppressContentEditableWarning={true}
                  onBlur={handleInlineTextChange}
                  onFocus={() => onSelect("element", element.id)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect("element", element.id);
                  }}
                  onKeyDown={(e) => {
                    const fmt = handleFormatShortcut(e, style, type);
                    if (fmt) {
                      e.preventDefault();
                      onUpdateElement(element.id, { style: fmt });
                      return;
                    }
                    if (e.key === "Enter") {
                      e.preventDefault();
                      document.execCommand("insertLineBreak");
                    }
                  }}
                  data-preserve-color={customColor ? "true" : undefined}
                  style={{
                    whiteSpace: "pre-line",
                    fontSize: isEditMode ? `var(--dynamic-font-size, ${activeQuoteFontSize})` : activeQuoteFontSize,
                    lineHeight: activeQuoteLineHeight,
                    "--text-font-size-mobile": mobileQuoteFontSize,
                    "--text-font-size-tablet": tabletQuoteFontSize,
                    "--text-font-size-desktop": desktopQuoteFontSize,
                    "--line-height-mobile": mobileQuoteLineHeight,
                    "--line-height-tablet": tabletQuoteLineHeight,
                    "--line-height-desktop": desktopQuoteLineHeight,
                    ...(customColor ? { color: customColor } : {}),
                    ...resolveFontOverrides(style),
                    ...(quoteShadow ? { textShadow: quoteShadow } : {}),
                  }}
                  className={`responsive-text-size italic font-serif ${resolveFontClass(style)} ${colorClass} whitespace-pre-line ${isEditMode ? "cursor-text select-text outline-none" : ""}`}
                >
                  {content.text || ""}
                </p>
              )}
              {content.author && (
                <cite className={`block mt-2.5 text-xs font-semibold ${citeColor} not-italic uppercase tracking-wider`}>
                  — {content.author}
                </cite>
              )}
            </blockquote>
          </div>
        );
      }

      case "statistic": {
        let desktopStatSize = deskVp.size || style.size || "md";
        if (!deskVp.size && !style.size && style.numberTypography) {
          if (style.numberTypography.includes("text-3xl")) desktopStatSize = "sm";
          else if (style.numberTypography.includes("text-5xl")) desktopStatSize = "lg";
          else if (style.numberTypography.includes("text-6xl") || style.numberTypography.includes("text-7xl")) desktopStatSize = "xl";
        }

        const statGlow = activeVp.textGlow || style.textGlow || null;
        const statShadow = buildTextGlowShadow(statGlow);

        let tabletStatSize = tabVp.size || style.tabletSize || desktopStatSize;
        let mobileStatSize = mobVp.size || style.mobileSize || desktopStatSize;

        const statSizeMapMobile = {
          sm: { num: "text-xl", label: "text-[10px] mt-0.5" },
          md: { num: "text-2xl", label: "text-xs mt-1" },
          lg: { num: "text-3xl", label: "text-sm mt-1" },
          xl: { num: "text-4xl", label: "text-base mt-1.5" },
        };

        const statSizeMapTablet = {
          sm: { num: "text-2xl sm:text-3xl", label: "text-xs mt-1" },
          md: { num: "text-3xl sm:text-4xl", label: "text-sm mt-1" },
          lg: { num: "text-4xl sm:text-5xl", label: "text-base mt-1.5" },
          xl: { num: "text-5xl sm:text-6xl", label: "text-lg mt-2" },
        };

        const statSizeMapDesktop = {
          sm: { num: "text-3xl sm:text-4xl", label: "text-xs mt-1" },
          md: { num: "text-4xl sm:text-5xl", label: "text-sm mt-1.5" },
          lg: { num: "text-5xl sm:text-6xl", label: "text-base mt-2" },
          xl: { num: "text-6xl sm:text-7xl", label: "text-lg mt-2.5" },
        };
        const currentScale = isMobileViewport
          ? (statSizeMapMobile[mobileStatSize] || statSizeMapMobile.md)
          : isTabletViewport
          ? (statSizeMapTablet[tabletStatSize] || statSizeMapTablet.md)
          : (statSizeMapDesktop[desktopStatSize] || statSizeMapDesktop.md);

        const customColor = effectiveActiveColor;
        const colorClass = customColor ? "" : (isDarkBg ? "text-neutral-100" : "text-neutral-900");
        const labelColorClass = isDarkBg ? "text-neutral-400" : "text-neutral-500";

        return (
          <div
            data-preserve-color={activeBgColor || customColor ? "true" : undefined}
            style={{
              ...alignVars,
              ...(activeBgColor ? { backgroundColor: activeBgColor, borderRadius: "0.75rem" } : {}),
              ...(activePad ? { padding: activePad } : {}),
            }}
            className={`p-4 flex flex-col ${alignFlexClass} ${responsiveClasses}`}
          >
            <div
              data-preserve-color={customColor ? "true" : undefined}
              style={{
                ...(customColor ? { color: customColor } : {}),
                ...(activeVp.fontSize ? { fontSize: activeVp.fontSize } : {}),
                ...(statShadow ? { textShadow: statShadow } : {}),
              }}
              className={`${currentScale.num} font-extrabold tracking-tight ${colorClass} ${alignTextClass}`}
            >
              {content.number || "0"}
            </div>
            <div className={`${currentScale.label} ${labelColorClass} font-semibold uppercase tracking-wider ${alignTextClass}`}>
              {content.label || "Métrica"}
            </div>
          </div>
        );
      }

      case "accordion": {
        const items = content.items || [];
        const boxClass = isDarkBg 
          ? "border-neutral-800 bg-neutral-900 shadow-2xs" 
          : "border-gray-200 bg-white shadow-2xs";
        const btnClass = isDarkBg 
          ? "text-neutral-100 hover:bg-neutral-800/70" 
          : "text-gray-900 hover:bg-gray-50";
        const iconColor = isDarkBg ? "text-neutral-400" : "text-gray-400";
        const answerClass = isDarkBg 
          ? "text-neutral-300 border-neutral-800 bg-neutral-950/40" 
          : "text-gray-600 border-gray-100 bg-gray-50/50";

        return (
          <div className={`space-y-3 w-full ${responsiveClasses}`} style={alignVars}>
            {items.map((item, idx) => {
              const isOpen = accordionOpen[idx] !== false;
              return (
                <div key={idx} className={`border rounded-lg overflow-hidden ${boxClass}`}>
                  <button
                    type="button"
                    onClick={() => setAccordionOpen((prev) => ({ ...prev, [idx]: !isOpen }))}
                    className={`w-full flex justify-between items-center p-4 text-left font-semibold text-sm ${btnClass}`}
                  >
                    <span>{item.question}</span>
                    <span className={`font-mono text-xs ${iconColor}`}>{isOpen ? "−" : "+"}</span>
                  </button>
                  {isOpen && (
                    <div className={`p-4 pt-0 text-sm border-t ${answerClass}`}>
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      }

      case "product_grid": {
        const { products = [], allProducts = [], isLoadingProducts = false, variants = {}, onDemandProducts = [] } = sharedData;
        const cardShape = element.style?.cardShape || element.content?.cardShape || sharedData?.sectionCardShape || "cuadrado_redondeado";
        const cardStyle = element.style?.cardStyle || element.content?.cardStyle || "double_bezel";
        const gridAlignment = activeVp.alignment || element.style?.alignment || "left";
        const blockSize = element.style?.blockSize || element.content?.blockSize || activeVp.blockSize || "medium";

        const queryType = element.content?.query || "featured";
        const limitCount = element.content?.limit || 8;

        let gridProducts = products;
        if (queryType === "featured") {
          const pool = (allProducts && allProducts.length > 0) ? allProducts : products;
          // Exclusión mutua: un producto bajo pedido NUNCA puede aparecer en destacados
          const feats = pool.filter(p => p && (p.featured === true || p.featured === 'true' || p.featured === 1 || p.isFeatured === true) && !isProductUnderDemand(p) && p.active !== false);
          gridProducts = feats.length > 0 ? feats : pool.filter(p => p && !isProductUnderDemand(p) && p.active !== false);
        } else if (queryType === "on_demand" || queryType === "custom_order" || queryType === "bajo_pedido") {
          const pool = (onDemandProducts && onDemandProducts.length > 0) ? onDemandProducts : (allProducts && allProducts.length > 0 ? allProducts : products);
          gridProducts = pool.filter(p => p && isProductUnderDemand(p) && p.active !== false);
        } else if (queryType === "category" && element.content?.categoryId) {
          const pool = (allProducts && allProducts.length > 0) ? allProducts : products;
          gridProducts = pool.filter(p => p && (p.categoryId === element.content.categoryId || p.category === element.content.categoryId) && p.active !== false);
        }

        const effectiveLimit = (queryType === "on_demand" || queryType === "custom_order" || queryType === "bajo_pedido")
          ? Math.max(limitCount || 8, 6)
          : (limitCount || 8);

        if (effectiveLimit && gridProducts.length > effectiveLimit) {
          gridProducts = gridProducts.slice(0, effectiveLimit);
        }

        const emptyMsg = (queryType === "on_demand" || queryType === "custom_order" || queryType === "bajo_pedido")
          ? "No hay productos bajo pedido disponibles actualmente."
          : "No se encontraron productos.";

        return (
          <div className={`w-full flex flex-col ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <ProductGrid 
              products={gridProducts} 
              isLoading={isLoadingProducts}
              variants={variants}
              emptyMessage={emptyMsg}
              isMobile={viewport === "mobile"} 
              cardShape={cardShape} 
              cardStyle={cardStyle}
              alignment={gridAlignment}
              blockSize={blockSize}
              isInteractive={mode === "live"}
              buttonBgColor={element.style?.buttonBgColor || element.content?.buttonBgColor || sharedData?.sectionButtonBgColor || sharedData?.catalogConfig?.cards?.buttonBgColor}
              buttonTextColor={element.style?.buttonTextColor || element.content?.buttonTextColor || sharedData?.sectionButtonTextColor || sharedData?.catalogConfig?.cards?.buttonTextColor}
              buttonText={element.content?.buttonText || sharedData?.catalogConfig?.cards?.buttonText}
            />
          </div>
        );
      }

      case "category_grid": {
        const { categories = [], isLoadingCategories = false } = sharedData;
        if (isLoadingCategories && (!Array.isArray(categories) || categories.length === 0)) return <LoadingState />;
        const cardShape = element.style?.cardShape || element.content?.cardShape || "cuadrado_sin_bordes";
        const gridAlignment = activeVp.alignment || element.style?.alignment || "center";
        const blockSize = element.style?.blockSize || element.content?.blockSize || activeVp.blockSize || "enorme";

        // Filtrar por categorías seleccionadas y combinar categorías personalizadas/editadas
        const customCats = element.content?.customCategories || [];
        const customById = new Map();
        const customBySlug = new Map();
        customCats.forEach(c => {
          if (c.id) customById.set(c.id, c);
          if (c.slug) customBySlug.set(c.slug, c);
        });

        // 1. Usar categorías de la tienda o fallback de categorías por defecto si están vacías
        const baseCategories = Array.isArray(categories) && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
        const mergedStoreCats = baseCategories.map(c => {
          const override = (c.id && customById.get(c.id)) || (c.slug && customBySlug.get(c.slug));
          return override ? { ...c, ...override } : c;
        });

        // 2. Extraer categorías/marcas puramente personalizadas
        const storeIds = new Set(baseCategories.map(c => c.id));
        const storeSlugs = new Set(baseCategories.map(c => c.slug).filter(Boolean));
        const uniqueCustom = customCats.filter(c => (!c.id || !storeIds.has(c.id)) && (!c.slug || !storeSlugs.has(c.slug)));

        let allCats = [...mergedStoreCats, ...uniqueCustom];

        // 3. Orden personalizado si existe
        const categoryOrder = element.content?.categoryOrder;
        if (Array.isArray(categoryOrder) && categoryOrder.length > 0) {
          const orderMap = new Map(categoryOrder.map((id, index) => [id, index]));
          allCats.sort((a, b) => {
            const indexA = orderMap.has(a.id) ? orderMap.get(a.id) : 9999;
            const indexB = orderMap.has(b.id) ? orderMap.get(b.id) : 9999;
            return indexA - indexB;
          });
        }

        const selectedIds = element.content?.selectedCategoryIds;
        const finalCategories = Array.isArray(selectedIds)
          ? allCats.filter(c => selectedIds.includes(c.id))
          : allCats;

        return (
          <div className={`w-full flex flex-col ${alignFlexClass} ${responsiveClasses}`} style={alignVars}>
            <CategoryGrid 
              categories={finalCategories} 
              isMobile={viewport === "mobile"} 
              cardShape={cardShape} 
              alignment={gridAlignment}
              blockSize={blockSize}
              isInteractive={mode === "live"}
              cardBgColor={element.style?.cardBgColor || element.content?.cardBgColor || element.style?.backgroundColor}
              cardTextColor={element.style?.cardTextColor || element.content?.cardTextColor || element.style?.color}
              accentColor={element.style?.accentColor || element.content?.accentColor || element.style?.buttonBgColor}
              buttonBgColor={element.style?.buttonBgColor || element.content?.buttonBgColor}
              buttonTextColor={element.style?.buttonTextColor || element.content?.buttonTextColor}
            />
          </div>
        );
      }

      case "divider": {
        return (
          <div
            style={activeColor || activeBgColor ? { borderColor: activeColor || activeBgColor } : undefined}
            className={`w-full ${style.borderStyle || "border-t border-gray-200 my-6"} ${responsiveClasses}`}
          />
        );
      }

      case "spacer": {
        return (
          <div
            style={activeVp.height && activeVp.height !== "auto" ? { height: activeVp.height } : undefined}
            className={`w-full ${style.height || "h-12"} ${responsiveClasses}`}
          />
        );
      }

      default:
        return null;
    }
  };

  const renderedElement = (
    <FreeTransformWrapper
      element={element}
      isEditMode={isEditMode}
      isSelected={isSelected}
      viewport={viewport}
      onSelect={onSelect}
      onUpdateElement={onUpdateElement}
      onDeleteElement={onDeleteElement}
      onDuplicateElement={onDuplicateElement}
      alignFlexClass={alignFlexClass}
      alignVars={alignVars}
      responsiveClasses={responsiveClasses}
    >
      {renderContent()}
    </FreeTransformWrapper>
  );

  // La imagen se superpone con el espacio existente (h-0 overflow-visible) sin crear espacio vertical en el layout
  // Si el usuario quiere más espacio, añade un Espaciador (SPACER)
  const isImage = type === "image";

  const wrappedElement = isImage ? (
    <div className={`w-full h-0 overflow-visible relative z-20 pointer-events-none flex flex-col ${alignFlexClass}`} style={alignVars}>
      <div className="pointer-events-auto inline-block max-w-full">
        {renderedElement}
      </div>
    </div>
  ) : (
    renderedElement
  );

  if (!isEditMode) {
    if (element.animation?.type && element.animation.type !== "none") {
      return (
        <div ref={motionRef} className={`w-full flex flex-col ${alignFlexClass}`} style={alignVars}>
          {wrappedElement}
        </div>
      );
    }
    return wrappedElement;
  }

  // Wrapper en modo edición del canvas CMS
  return wrappedElement;
}

function SearchElementRenderer({
  element,
  isEditMode,
  style = {},
  activeVp = {},
  content = {},
  link,
  translate,
  alignFlexClass,
  alignVars,
  responsiveClasses,
  onSelect,
  isDarkBg = false,
  sharedData = {},
}) {
  const router = useRouter();
  const { formatCurrency } = useCurrency();
  const [searchQuery, setSearchQuery] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const inputId = `search-input-${element?.id || "default"}`;

  // Carga de catálogo para sugerencias clasificadas (en tiempo real solo si no vienen en sharedData)
  const hasSharedProducts = Boolean((sharedData?.allProducts && sharedData.allProducts.length > 0) || (sharedData?.products && sharedData.products.length > 0));
  const hasSharedCategories = Boolean(sharedData?.categories && sharedData.categories.length > 0);

  const shouldFetchProducts = !isEditMode && !hasSharedProducts;
  const shouldFetchCategories = !isEditMode && !hasSharedCategories;

  const hookProducts = useProducts(null, shouldFetchProducts ? "all" : null);
  const hookCategories = useCategories(shouldFetchCategories);

  const products = useMemo(() => {
    if (hasSharedProducts) {
      return sharedData?.allProducts || sharedData?.products || [];
    }
    if (hookProducts?.products && hookProducts.products.length > 0) {
      return hookProducts.products;
    }
    return [];
  }, [hasSharedProducts, sharedData?.allProducts, sharedData?.products, hookProducts?.products]);

  const categories = useMemo(() => {
    if (hasSharedCategories) {
      return sharedData?.categories || [];
    }
    if (hookCategories?.categories && hookCategories.categories.length > 0) {
      return hookCategories.categories;
    }
    return [];
  }, [hasSharedCategories, sharedData?.categories, hookCategories?.categories]);

  const allKnownBrands = useMemo(() => {
    return extractAllKnownBrands(products);
  }, [products]);

  // Sugerencias clasificadas en tiempo real mientras el usuario escribe
  const suggestions = useMemo(() => {
    if (isEditMode || !searchQuery || !searchQuery.trim()) {
      return { brands: [], categories: [], products: [], totalMatches: 0 };
    }
    return getCatalogSuggestions({
      query: searchQuery,
      products,
      categories,
      allKnownBrands,
      maxProducts: 5,
      maxBrands: 3,
      maxCategories: 3,
    });
  }, [isEditMode, searchQuery, products, categories, allKnownBrands]);

  // Lista plana de elementos para navegación con teclado
  const flattenedItems = useMemo(() => {
    const list = [];
    suggestions.brands.forEach((b) => list.push({ ...b, itemType: "brand" }));
    suggestions.categories.forEach((c) => list.push({ ...c, itemType: "category" }));
    suggestions.products.forEach((p) => list.push({ ...p, itemType: "product" }));
    return list;
  }, [suggestions]);

  const hasSuggestions =
    suggestions.brands.length > 0 ||
    suggestions.categories.length > 0 ||
    suggestions.products.length > 0;

  // Cerrar desplegable al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Canonical Shapes matching tactile buttons
  let borderRadius = "rounded-full";
  let innerBtnRadius = "rounded-full";
  if (style.buttonShape === "cuadrado" || style.borderRadius === "rounded-none") {
    borderRadius = "rounded-none";
    innerBtnRadius = "rounded-none";
  } else if (
    style.buttonShape === "redondeado" ||
    style.borderRadius === "rounded-xl" ||
    style.borderRadius === "rounded-lg"
  ) {
    borderRadius = "rounded-xl";
    innerBtnRadius = "rounded-lg";
  } else if (style.buttonShape === "redondo" || style.borderRadius === "rounded-full") {
    borderRadius = "rounded-full";
    innerBtnRadius = "rounded-full";
  } else if (style.borderRadius) {
    borderRadius = style.borderRadius;
  }

  // 3 Sizes: sm, md, lg (aware of active viewport)
  const sizeKey = activeVp.buttonSize || activeVp.size || style.size || style.buttonSize || "md";
  let containerPadding = "py-1.5 pl-4 pr-1.5 text-sm";
  let btnPadding = "pl-4 pr-2 py-1.5 text-xs font-semibold gap-2";
  let iconSize = "w-4 h-4";
  let arrowIconBox = "w-6 h-6";
  let arrowSize = "w-3 h-3";

  if (sizeKey === "sm") {
    containerPadding = "py-1 pl-3 pr-1 text-xs";
    btnPadding = "pl-3 pr-1.5 py-1 text-[11px] font-semibold gap-1.5";
    iconSize = "w-3.5 h-3.5";
    arrowIconBox = "w-4 h-4";
    arrowSize = "w-2.5 h-2.5";
  } else if (sizeKey === "lg") {
    containerPadding = "py-2 pl-5 pr-2 text-base";
    btnPadding = "pl-5 pr-2.5 py-2 text-sm font-semibold gap-2.5";
    iconSize = "w-5 h-5";
    arrowIconBox = "w-7 h-7";
    arrowSize = "w-3.5 h-3.5";
  }

  // Max Width
  const maxWidth = activeVp.width && activeVp.width !== "auto" ? "w-full" : (style.maxWidth || "max-w-md");

  // Custom Colors with auto-contrast strictly according to inputBg
  const rawInputBg = resolveCleanBgColor(activeVp.backgroundColor || style.backgroundColor);
  const rawInputColor = resolveCleanColor(activeVp.textColor || activeVp.color || style.textColor || style.color);

  const hasCustomInputBg = Boolean(style.isCustomBgColor || activeVp.isCustomBgColor || (rawInputBg && rawInputBg !== "#ffffff" && rawInputBg !== "#18181b"));
  const isDefaultInputBg = !hasCustomInputBg && (!rawInputBg || rawInputBg === "#ffffff" || rawInputBg === "#fff" || rawInputBg === "white");
  const inputBg = isDarkBg && isDefaultInputBg ? "#18181b" : (rawInputBg || "#ffffff");

  const isInputBgDark = isDarkColor(inputBg);
  const hasCustomInputColor = Boolean(style.isCustomTextColor || activeVp.isCustomTextColor || (rawInputColor && rawInputColor !== "#111827" && rawInputColor !== "#f4f4f5"));
  const inputTextColor = hasCustomInputColor
    ? rawInputColor
    : isInputBgDark
    ? "#f4f4f5"
    : "#111827";

  const rawBtnBg = resolveCleanBgColor(activeVp.buttonBgColor || style.buttonBgColor);
  const rawBtnTextColor = resolveCleanColor(activeVp.buttonTextColor || style.buttonTextColor);

  let btnBg = rawBtnBg || (isDarkBg ? "#ffffff" : "#000000");
  let btnTextColor = rawBtnTextColor || (isDarkColor(btnBg) ? "#ffffff" : "#09090b");

  if (rawBtnBg && !rawBtnTextColor) {
    btnTextColor = isDarkColor(btnBg) ? "#ffffff" : "#09090b";
  }
  const searchBorder = isInputBgDark
    ? "border-neutral-700/80 shadow-[0_2px_12px_rgba(0,0,0,0.3)] focus-within:shadow-[0_4px_20px_rgba(255,255,255,0.08)] focus-within:border-neutral-500 focus-within:ring-2 focus-within:ring-white/10"
    : "border-neutral-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.05)] focus-within:shadow-[0_4px_20px_rgba(0,0,0,0.08)] focus-within:border-neutral-400 focus-within:ring-2 focus-within:ring-black/5";

  const placeholderText = isEditMode
    ? content.placeholder || "Buscar productos..."
    : translate(content.placeholder || "Buscar productos...");

  const buttonText = isEditMode
    ? content.buttonText || "Buscar"
    : translate(content.buttonText || "Buscar");

  const targetUrl = link?.url || content.url || "/categories";
  const showButton = style.showButton !== false;
  const showIcon = style.showIcon !== false;

  const handleSelectBrand = (brand) => {
    setIsDropdownOpen(false);
    router.push(`/categories?brand=${encodeURIComponent(brand.slug)}`);
  };

  const handleSelectCategory = (cat) => {
    setIsDropdownOpen(false);
    router.push(`/categories?category=${encodeURIComponent(cat.id || cat.slug)}`);
  };

  const handleSelectProduct = (prod) => {
    setIsDropdownOpen(false);
    const slugOrSku = (prod.sku ? prod.sku.toLowerCase() : null) || prod.slug || prod.id;
    router.push(`/products/${encodeURIComponent(slugOrSku)}`);
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (isEditMode) return;

    if (selectedIndex >= 0 && selectedIndex < flattenedItems.length) {
      const selected = flattenedItems[selectedIndex];
      if (selected.itemType === "brand") return handleSelectBrand(selected);
      if (selected.itemType === "category") return handleSelectCategory(selected);
      if (selected.itemType === "product") return handleSelectProduct(selected);
    }

    if (!searchQuery.trim()) return;
    setIsDropdownOpen(false);
    const separator = targetUrl.includes("?") ? "&" : "?";
    router.push(`${targetUrl}${separator}q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleKeyDown = (e) => {
    if (isEditMode) return;

    if (!isDropdownOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      if (hasSuggestions) {
        setIsDropdownOpen(true);
        e.preventDefault();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1 >= flattenedItems.length ? 0 : prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 < 0 ? flattenedItems.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      setIsDropdownOpen(false);
      setSelectedIndex(-1);
    } else if (e.key === "Enter") {
      handleSubmit(e);
    }
  };

  const handleContainerClick = (e) => {
    if (isEditMode) {
      e.stopPropagation();
      onSelect && onSelect("element", element.id);
      return;
    }
    // Al pulsar en cualquier punto del campo/contenedor, enfocar el input para escribir
    if (e.target && !e.target.closest("button")) {
      inputRef.current?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className={`w-full flex ${alignFlexClass} ${responsiveClasses} relative z-30 pointer-events-auto`}
      style={alignVars}
    >
      <div className={`w-full ${maxWidth} relative`}>
        <form
          onSubmit={handleSubmit}
          onClick={handleContainerClick}
          className={`w-full flex items-center border transition-all cursor-text select-text ${searchBorder} ${borderRadius} ${containerPadding}`}
          style={{
            backgroundColor: inputBg,
            cursor: "text",
            ...(activeVp.padding ? { padding: activeVp.padding } : {}),
          }}
          data-preserve-color="true"
        >
          <label
            htmlFor={inputId}
            className="flex-1 flex items-center cursor-text select-text min-w-0 h-full relative"
            style={{ cursor: "text" }}
          >
            {showIcon && (
              <span 
                className="text-neutral-400 ml-1 mr-2 shrink-0 select-none flex items-center justify-center cursor-text pointer-events-none"
                style={{ cursor: "text" }}
              >
                <LucideIcons.Search className={iconSize} />
              </span>
            )}
            <input
              id={inputId}
              ref={inputRef}
              type="text"
              value={isEditMode ? "" : searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsDropdownOpen(true);
                setSelectedIndex(-1);
              }}
              onFocus={() => {
                if (!isEditMode && searchQuery.trim()) {
                  setIsDropdownOpen(true);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholderText}
              disabled={isEditMode}
              autoComplete="off"
              spellCheck="false"
              className="w-full flex-1 h-full min-h-[32px] !bg-transparent bg-transparent border-0 !border-none ring-0 !ring-transparent focus:!ring-transparent focus:!border-none outline-none focus:outline-none placeholder:text-neutral-400 dark:placeholder:text-neutral-500 font-medium shadow-none px-2 cursor-text select-text"
              style={{
                backgroundColor: "transparent",
                color: inputTextColor,
                cursor: "text",
                border: "none",
                outline: "none",
                boxShadow: "none",
                ...(activeVp.fontSize ? { fontSize: activeVp.fontSize } : {}),
              }}
            />
          </label>
          {showButton && (
            <button
              type={isEditMode ? "button" : "submit"}
              data-preserve-color="true"
              className={`group shrink-0 inline-flex items-center justify-center transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] select-none cursor-pointer active:scale-[0.96] hover:opacity-95 ${innerBtnRadius} ${btnPadding} ${
                isDarkColor(btnBg)
                  ? "shadow-[0_1px_3px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.15)] ring-1 ring-white/10"
                  : "shadow-[0_1px_3px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.8)] ring-1 ring-black/10"
              }`}
              style={{ backgroundColor: btnBg, color: btnTextColor }}
            >
              <span className="tracking-wide font-medium">{buttonText}</span>
              <span
                className={`inline-flex items-center justify-center rounded-full shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 ${arrowIconBox} ${
                  isDarkColor(btnBg) ? "bg-white/15 text-white" : "bg-black/10 text-neutral-900"
                }`}
              >
                <LucideIcons.ArrowRight className={arrowSize} />
              </span>
            </button>
          )}
        </form>

        {/* Dropdown de Sugerencias en Vivo (solo en modo Tienda / no-edit) */}
        {!isEditMode && isDropdownOpen && hasSuggestions && (
          <div
            className="absolute top-[calc(100%+8px)] left-0 right-0 z-50 bg-white/95 dark:bg-[#0c0d12]/95 backdrop-blur-md rounded-2xl border border-neutral-200/90 dark:border-neutral-800 shadow-2xl p-2 max-h-[380px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/60"
            style={{ transformOrigin: "top center" }}
          >
            {/* 1. SECCIÓN DE MARCAS SUGERIDAS */}
            {suggestions.brands.length > 0 && (
              <div className="py-1.5 first:pt-0">
                <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <LucideIcons.Sparkles className="w-3 h-3 text-[#FF5E00]" />
                    <span>Marcas</span>
                  </span>
                  <span>{suggestions.brands.length}</span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {suggestions.brands.map((brand) => {
                    const idx = flattenedItems.findIndex((i) => i.itemType === "brand" && i.slug === brand.slug);
                    const isSelected = selectedIndex === idx;
                    return (
                      <button
                        key={`brand-${brand.slug}`}
                        type="button"
                        onClick={() => handleSelectBrand(brand)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-neutral-100 dark:bg-neutral-800/80 text-neutral-900 dark:text-white"
                            : "hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center font-bold text-xs text-neutral-700 dark:text-neutral-300 shrink-0 border border-neutral-200/60 dark:border-neutral-700">
                            {brand.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="truncate">
                            <div className="text-xs sm:text-sm font-semibold truncate">
                              <HighlightMatch text={brand.name} query={searchQuery} />
                            </div>
                            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                              {brand.productCount > 0 ? `${brand.productCount} artículos en catálogo` : (brand.origin || "Firma oficial")}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-[#FF5E00]/10 text-[#FF5E00] border border-[#FF5E00]/25 shadow-2xs">
                            Marca
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. SECCIÓN DE CATEGORÍAS SUGERIDAS */}
            {suggestions.categories.length > 0 && (
              <div className="py-1.5">
                <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <LucideIcons.Folder className="w-3 h-3 text-purple-500" />
                    <span>Categorías</span>
                  </span>
                  <span>{suggestions.categories.length}</span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {suggestions.categories.map((cat) => {
                    const idx = flattenedItems.findIndex((i) => i.itemType === "category" && i.id === cat.id);
                    const isSelected = selectedIndex === idx;
                    return (
                      <button
                        key={`cat-${cat.id}`}
                        type="button"
                        onClick={() => handleSelectCategory(cat)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-neutral-100 dark:bg-neutral-800/80 text-neutral-900 dark:text-white"
                            : "hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 border border-purple-500/20">
                            <LucideIcons.Folder className="w-3.5 h-3.5" />
                          </div>
                          <div className="truncate">
                            <div className="text-xs sm:text-sm font-semibold truncate">
                              <HighlightMatch text={cat.name} query={searchQuery} />
                            </div>
                            {cat.productCount > 0 && (
                              <div className="text-[11px] text-neutral-400 dark:text-neutral-500">
                                {cat.productCount} producto{cat.productCount === 1 ? "" : "s"}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25 shadow-2xs">
                            Categoría
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. SECCIÓN DE PRODUCTOS COINCIDENTES */}
            {suggestions.products.length > 0 && (
              <div className="py-1.5">
                <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <LucideIcons.Sparkles className="w-3 h-3 text-blue-500" />
                    <span>Productos</span>
                  </span>
                  <span>{suggestions.products.length} de {suggestions.totalMatches}</span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {suggestions.products.map((prod) => {
                    const idx = flattenedItems.findIndex((i) => i.itemType === "product" && i.id === prod.id);
                    const isSelected = selectedIndex === idx;
                    return (
                      <button
                        key={`prod-${prod.id}`}
                        type="button"
                        onClick={() => handleSelectProduct(prod)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-neutral-100 dark:bg-neutral-800/80 text-neutral-900 dark:text-white"
                            : "hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {prod.image ? (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="w-9 h-9 rounded-lg object-cover bg-neutral-100 dark:bg-neutral-800 shrink-0 border border-neutral-200/60 dark:border-neutral-700"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400 shrink-0 border border-neutral-200/60 dark:border-neutral-700">
                              <LucideIcons.Tag className="w-4 h-4" />
                            </div>
                          )}
                          <div className="truncate">
                            <div className="text-xs sm:text-sm font-semibold truncate">
                              <HighlightMatch text={prod.name} query={searchQuery} />
                            </div>
                            <div className="flex items-baseline gap-1.5 flex-wrap text-[11px] text-neutral-500 dark:text-neutral-400">
                              <span className="font-bold text-neutral-900 dark:text-white">
                                {formatCurrency(prod.price)}
                              </span>
                              {prod.category && (
                                <>
                                  <span>•</span>
                                  <span className="truncate">{prod.category}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25 shadow-2xs">
                            Producto
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. FOOTER: VER TODOS LOS RESULTADOS */}
            <div className="pt-1.5">
              <button
                type="button"
                onClick={handleSubmit}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs font-semibold text-[#FF5E00] dark:text-[#FF7A29] hover:bg-[#FF5E00]/10 transition-colors cursor-pointer"
              >
                <span>Ver todos los resultados para &quot;{searchQuery.trim()}&quot;</span>
                <span className="flex items-center gap-1 font-mono text-[11px]">
                  <span>{suggestions.totalMatches}</span>
                  <LucideIcons.ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

