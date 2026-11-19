import { buildTextGlowShadow, DEFAULT_TEXT_GLOW } from '@/lib/editor/textStyle';
import { replaceStockImagesDeep } from '@/lib/images/brandImages';

/**
 * Rangos canónicos de pantalla del sistema visual:
 * - Móvil: ancho < 768px (referencia canónica: 390px, iPhone Pro)
 * - Tablet: ancho 768px a 1023px (referencia canónica: 768px, iPad)
 * - Ordenador / Escritorio: ancho >= 1024px (referencia canónica: 1536px, MacBook)
 */
export const SCREEN_RANGES = {
  mobile: {
    min: 0,
    max: 767,
    mediaQuery: "(max-width: 767px)",
    canonicalWidth: 390,
    label: "Móvil",
  },
  tablet: {
    min: 768,
    max: 1023,
    mediaQuery: "(min-width: 768px) and (max-width: 1023px)",
    canonicalWidth: 768,
    label: "Tablet",
  },
  desktop: {
    min: 1024,
    max: Infinity,
    mediaQuery: "(min-width: 1024px)",
    canonicalWidth: 1536,
    label: "Ordenador",
  },
};

/**
 * Resuelve el viewport canónico correspondiente a un ancho de pantalla en píxeles.
 * @param {number} width - Ancho de ventana o pantalla en px
 * @returns {'mobile' | 'tablet' | 'desktop'}
 */
export function getViewportForWidth(width) {
  if (typeof width !== "number" || isNaN(width)) return "desktop";
  if (width < 768) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

/**
 * Dual Viewport Engine ("Modo Canva" PC vs. Móvil)
 * Proporciona normalización retrocompatible y aislamiento estricto entre
 * `viewports.desktop`, `viewports.tablet` y `viewports.mobile` para secciones y elementos.
 */

const LEGACY_TEXT_COLOR_MAP = {
  "text-white": "#ffffff",
  "text-black": "#09090b",
  "text-neutral-50": "#fafafa",
  "text-neutral-100": "#f5f5f5",
  "text-neutral-200": "#e5e5e5",
  "text-neutral-300": "#d4d4d8",
  "text-neutral-400": "#a1a1aa",
  "text-neutral-500": "#71717a",
  "text-neutral-600": "#52525b",
  "text-neutral-700": "#3f3f46",
  "text-neutral-800": "#27272a",
  "text-neutral-900": "#18181b",
  "text-gray-50": "#f9fafb",
  "text-gray-100": "#f3f4f6",
  "text-gray-200": "#e5e7eb",
  "text-gray-300": "#d1d5db",
  "text-gray-400": "#9ca3af",
  "text-gray-500": "#6b7280",
  "text-gray-600": "#4b5563",
  "text-gray-700": "#374151",
  "text-gray-800": "#1f2937",
  "text-gray-900": "#111827",
  "text-emerald-300": "#6ee7b7",
  "text-emerald-400": "#34d399",
};

/**
 * Extrae un color CSS limpio (#hex, rgb, rgba) desde un valor que puede ser
 * un color directo o una cadena de clases Tailwind heredadas.
 */
export function resolveCleanColor(rawValue, fallback = "") {
  if (!rawValue || typeof rawValue !== "string") return fallback;
  const trimmed = rawValue.trim();
  if (!trimmed) return fallback;

  if (
    trimmed.startsWith("#") ||
    trimmed.startsWith("rgb(") ||
    trimmed.startsWith("rgba(") ||
    trimmed.startsWith("hsl(") ||
    trimmed.startsWith("var(")
  ) {
    return trimmed;
  }

  if (LEGACY_TEXT_COLOR_MAP[trimmed]) {
    return LEGACY_TEXT_COLOR_MAP[trimmed];
  }

  // Buscar tokens text-* dentro de cadenas compuestas (ej. "bg-white/10 text-emerald-300 ...")
  const tokens = trimmed.split(/\s+/);
  for (const token of tokens) {
    if (LEGACY_TEXT_COLOR_MAP[token]) {
      return LEGACY_TEXT_COLOR_MAP[token];
    }
  }

  return fallback;
}

/**
 * Extrae un color de fondo CSS limpio desde un valor que puede contener clases Tailwind heredadas.
 */
export function resolveCleanBgColor(rawValue, fallback = "") {
  if (!rawValue || typeof rawValue !== "string") return fallback;
  const trimmed = rawValue.trim();
  if (!trimmed) return fallback;

  if (
    trimmed.startsWith("#") ||
    trimmed.startsWith("rgb(") ||
    trimmed.startsWith("rgba(") ||
    trimmed.startsWith("hsl(") ||
    trimmed.startsWith("var(") ||
    trimmed === "transparent"
  ) {
    return trimmed;
  }

  if (trimmed.includes("bg-white/10")) return "rgba(255, 255, 255, 0.10)";
  if (trimmed.includes("bg-white/15")) return "rgba(255, 255, 255, 0.15)";
  if (trimmed.includes("bg-white/20")) return "rgba(255, 255, 255, 0.20)";
  if (trimmed.includes("bg-black/10")) return "rgba(0, 0, 0, 0.10)";
  if (trimmed.includes("bg-neutral-100") || trimmed.includes("bg-gray-100")) return "#f4f4f5";
  if (trimmed.includes("bg-neutral-50") || trimmed.includes("bg-gray-50")) return "#fafafa";
  if (trimmed.includes("bg-white")) return "#ffffff";
  if (trimmed.includes("bg-black") || trimmed.includes("bg-neutral-900") || trimmed.includes("bg-slate-900") || trimmed.includes("bg-gray-900")) {
    return "#09090b";
  }

  return fallback;
}

/**
 * Limpia clases estáticas de Tailwind en `style.typography` que bloquean colores,
 * márgenes o alineaciones dinámicas del Inspector (ej. mx-auto, mt-5, mb-8, text-white, etc.).
 */
export function sanitizeTypographyClasses(typography = "") {
  if (!typography || typeof typography !== "string") return "";
  const blockedPatterns = [
    /^mx-auto$/,
    /^ml-auto$/,
    /^mr-auto$/,
    /^my-\d+$/,
    /^mt-\d+$/,
    /^mb-\d+$/,
    /^p-\d+$/,
    /^px-\d+(\.\d+)?$/,
    /^py-\d+(\.\d+)?$/,
    /^max-w-/,
    /^text-(white|black|gray-|neutral-|slate-|zinc-|emerald-|blue-|red-|amber-)/,
    /^bg-/,
    /^border/,
    /^rounded/,
    /^shadow/,
    /^text-(left|center|right|justify)$/,
    /^(sm:|md:|lg:|xl:)?text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|\[.+\])$/,
    /^leading-/,
  ];

  return typography
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !blockedPatterns.some((regex) => regex.test(token)))
    .join(" ");
}

/**
 * Mapas canónicos de tamaños de fuente y line-height por tipo de elemento y viewport.
 */
export const HEADING_SCALE_DESKTOP = {
  sm: { fontSize: "26px", lineHeight: "1.2" },
  md: { fontSize: "42px", lineHeight: "1.1" },
  lg: { fontSize: "58px", lineHeight: "1.05" },
  xl: { fontSize: "76px", lineHeight: "1.0" },
};

export const HEADING_SCALE_TABLET = {
  sm: { fontSize: "22px", lineHeight: "1.2" },
  md: { fontSize: "32px", lineHeight: "1.15" },
  lg: { fontSize: "44px", lineHeight: "1.1" },
  xl: { fontSize: "56px", lineHeight: "1.05" },
};

export const HEADING_SCALE_MOBILE = {
  sm: { fontSize: "18px", lineHeight: "1.25" },
  md: { fontSize: "24px", lineHeight: "1.2" },
  lg: { fontSize: "30px", lineHeight: "1.15" },
  xl: { fontSize: "38px", lineHeight: "1.1" },
};

export const PARAGRAPH_SCALE_DESKTOP = {
  sm: { fontSize: "14px", lineHeight: "1.6" },
  md: { fontSize: "17px", lineHeight: "1.625" },
  lg: { fontSize: "21px", lineHeight: "1.6" },
  xl: { fontSize: "26px", lineHeight: "1.5" },
};

export const PARAGRAPH_SCALE_TABLET = {
  sm: { fontSize: "13px", lineHeight: "1.58" },
  md: { fontSize: "16px", lineHeight: "1.6" },
  lg: { fontSize: "19px", lineHeight: "1.55" },
  xl: { fontSize: "24px", lineHeight: "1.5" },
};

export const PARAGRAPH_SCALE_MOBILE = {
  sm: { fontSize: "13px", lineHeight: "1.55" },
  md: { fontSize: "15px", lineHeight: "1.6" },
  lg: { fontSize: "18px", lineHeight: "1.55" },
  xl: { fontSize: "22px", lineHeight: "1.5" },
};

export const QUOTE_SCALE_DESKTOP = {
  sm: { fontSize: "15px", lineHeight: "1.5" },
  md: { fontSize: "18px", lineHeight: "1.5" },
  lg: { fontSize: "22px", lineHeight: "1.45" },
  xl: { fontSize: "28px", lineHeight: "1.38" },
};

export const QUOTE_SCALE_TABLET = {
  sm: { fontSize: "14px", lineHeight: "1.48" },
  md: { fontSize: "16px", lineHeight: "1.48" },
  lg: { fontSize: "20px", lineHeight: "1.45" },
  xl: { fontSize: "25px", lineHeight: "1.4" },
};

export const QUOTE_SCALE_MOBILE = {
  sm: { fontSize: "13px", lineHeight: "1.45" },
  md: { fontSize: "15px", lineHeight: "1.45" },
  lg: { fontSize: "18px", lineHeight: "1.42" },
  xl: { fontSize: "22px", lineHeight: "1.38" },
};

export const BUTTON_SCALE_FONT = {
  sm: "12px",
  md: "14px",
  lg: "16px",
  xl: "18px",
};

export const BUTTON_SCALE_FONT_TABLET = {
  sm: "12px",
  md: "13.5px",
  lg: "15px",
  xl: "17px",
};

/**
 * Infiere el preset de tamaño ('sm' | 'md' | 'lg' | 'xl') a partir de un elemento heredado.
 */
export function inferLegacySizePreset(type, style = {}) {
  if (style.size) return style.size;
  const typo = style.typography || style.numberTypography || "";
  if (type === "heading") {
    if (typo.includes("text-5xl") || typo.includes("text-6xl") || typo.includes("text-7xl")) return "xl";
    if (typo.includes("text-4xl")) return "lg";
    if (typo.includes("text-2xl")) return "sm";
    return "md";
  }
  if (type === "paragraph" || type === "text") {
    if (typo.includes("text-xs") || typo.includes("text-sm")) return "sm";
    if (typo.includes("text-lg")) return "lg";
    if (typo.includes("text-xl") || typo.includes("text-2xl")) return "xl";
    return "md";
  }
  if (type === "button") {
    return style.buttonSize || "md";
  }
  if (type === "badge") {
    if (typo.includes("text-[9px]") || typo.includes("text-xs")) return "sm";
    if (typo.includes("text-base") || typo.includes("text-lg")) return "lg";
    if (typo.includes("text-xl")) return "xl";
    return "md";
  }
  if (type === "quote") {
    if (typo.includes("text-sm")) return "sm";
    if (typo.includes("text-xl")) return "lg";
    if (typo.includes("text-2xl")) return "xl";
    return "md";
  }
  if (type === "statistic") {
    if (typo.includes("text-3xl")) return "sm";
    if (typo.includes("text-5xl")) return "lg";
    if (typo.includes("text-6xl") || typo.includes("text-7xl")) return "xl";
    return "md";
  }
  return "md";
}

/**
 * Calcula el fontSize y lineHeight efectivos de un elemento para un viewport dado ('desktop' | 'tablet' | 'mobile').
 * Mantiene compatibilidad total con llamadas heredadas que pasaban un booleano `isMobile`.
 */
export function resolveViewportTypography(type, vpConfig = {}, fallbackSize = "md", viewportMode = false) {
  const sizeKey = vpConfig.size || vpConfig.buttonSize || fallbackSize || "md";
  const customFs = vpConfig.fontSize || vpConfig.buttonFontSize || "";
  const isMobile = viewportMode === true || viewportMode === "mobile";
  const isTablet = viewportMode === "tablet";

  if (type === "heading") {
    const scale = isMobile
      ? (HEADING_SCALE_MOBILE[sizeKey] || HEADING_SCALE_MOBILE.md)
      : isTablet
      ? (HEADING_SCALE_TABLET[sizeKey] || HEADING_SCALE_TABLET.md)
      : (HEADING_SCALE_DESKTOP[sizeKey] || HEADING_SCALE_DESKTOP.md);
    return {
      fontSize: customFs && String(customFs).trim() ? String(customFs).trim() : scale.fontSize,
      lineHeight: vpConfig.lineHeight || scale.lineHeight,
    };
  }

  if (type === "paragraph" || type === "text" || type === "rich_text") {
    const scale = isMobile
      ? (PARAGRAPH_SCALE_MOBILE[sizeKey] || PARAGRAPH_SCALE_MOBILE.md)
      : isTablet
      ? (PARAGRAPH_SCALE_TABLET[sizeKey] || PARAGRAPH_SCALE_TABLET.md)
      : (PARAGRAPH_SCALE_DESKTOP[sizeKey] || PARAGRAPH_SCALE_DESKTOP.md);
    return {
      fontSize: customFs && String(customFs).trim() ? String(customFs).trim() : scale.fontSize,
      lineHeight: vpConfig.lineHeight || scale.lineHeight,
    };
  }

  if (type === "quote") {
    const scale = isMobile
      ? (QUOTE_SCALE_MOBILE[sizeKey] || QUOTE_SCALE_MOBILE.md)
      : isTablet
      ? (QUOTE_SCALE_TABLET[sizeKey] || QUOTE_SCALE_TABLET.md)
      : (QUOTE_SCALE_DESKTOP[sizeKey] || QUOTE_SCALE_DESKTOP.md);
    return {
      fontSize: customFs && String(customFs).trim() ? String(customFs).trim() : scale.fontSize,
      lineHeight: vpConfig.lineHeight || scale.lineHeight,
    };
  }

  if (type === "button") {
    const btnScaleKey = vpConfig.buttonSize || vpConfig.size || "md";
    const defaultFs = isTablet
      ? (BUTTON_SCALE_FONT_TABLET[btnScaleKey] || "13.5px")
      : (BUTTON_SCALE_FONT[btnScaleKey] || "14px");
    return {
      fontSize: customFs && String(customFs).trim() ? String(customFs).trim() : defaultFs,
      lineHeight: "1.2",
    };
  }

  return {
    fontSize: customFs && String(customFs).trim() ? String(customFs).trim() : "",
    lineHeight: vpConfig.lineHeight || "",
  };
}

/**
 * Normaliza un elemento asegurando que `element.viewports.desktop`, `element.viewports.tablet`
 * y `element.viewports.mobile` existan con geometrías, posicionamientos y estilos visuales 100% independientes.
 */
export function normalizeElement(element) {
  if (!element || typeof element !== "object") return element;

  const type = element.type || "element";
  const style = { ...(element.style || {}) };
  const content = { ...(element.content || {}) };
  const responsive = { ...(element.responsive || {}) };
  const visibility = { ...(element.visibility || { active: true }) };
  const existingViewports = element.viewports || {};
  const existingDesktop = existingViewports.desktop || {};
  const existingTablet = existingViewports.tablet || {};
  const existingMobile = existingViewports.mobile || {};

  const defaultAlign = type === "heading" || type === "category_grid" ? "center" : "left";

  // Alineación: tablet hereda desktop por defecto si no ha sido configurada
  const desktopAlign = existingDesktop.alignment || existingDesktop.textAlign || style.alignment || defaultAlign;
  const tabletAlign = existingTablet.alignment || existingTablet.textAlign || style.tabletAlignment || desktopAlign;
  const mobileAlign = existingMobile.alignment || existingMobile.textAlign || style.mobileAlignment || desktopAlign;

  // Tamaños base
  const desktopSize = existingDesktop.size || style.size || inferLegacySizePreset(type, style);
  const tabletSize = existingTablet.size || style.tabletSize || desktopSize;
  const mobileSize = existingMobile.size || style.mobileSize || desktopSize;

  const desktopBtnSize = existingDesktop.buttonSize || style.buttonSize || desktopSize || "md";
  const tabletBtnSize = existingTablet.buttonSize || style.tabletButtonSize || tabletSize || desktopBtnSize;
  const mobileBtnSize = existingMobile.buttonSize || style.mobileButtonSize || style.mobileSize || desktopBtnSize;

  // Tamaño de bloques (Categorías / Productos)
  const defaultBlockSize = type === "category_grid" ? "enorme" : type === "product_grid" ? "medium" : "";
  const desktopBlockSize = style.blockSize || content.blockSize || existingDesktop.blockSize || defaultBlockSize;
  const tabletBlockSize = style.tabletBlockSize || existingTablet.blockSize || desktopBlockSize;
  const mobileBlockSize = style.mobileBlockSize || existingMobile.blockSize || desktopBlockSize;

  // Fuentes personalizadas
  const desktopCustomFs =
    existingDesktop.fontSize ??
    (type === "button" ? (style.buttonFontSize || "") : (style.customFontSize || style.fontSize || ""));

  const tabletCustomFs =
    existingTablet.fontSize ??
    (type === "button" ? (style.tabletButtonFontSize || "") : (style.tabletCustomFontSize || style.tabletFontSize || ""));

  let mobileCustomFs =
    existingMobile.fontSize ??
    (type === "button" ? (style.mobileButtonFontSize || "") : (style.mobileCustomFontSize || style.mobileFontSize || ""));

  // Resplandor de texto (Text Glow) por viewport
  const desktopGlow =
    existingDesktop.textGlow !== undefined
      ? existingDesktop.textGlow
      : (style.textGlow || null);
  const tabletGlow =
    existingTablet.textGlow !== undefined
      ? existingTablet.textGlow
      : (style.tabletTextGlow !== undefined ? style.tabletTextGlow : desktopGlow);
  const mobileGlow =
    existingMobile.textGlow !== undefined
      ? existingMobile.textGlow
      : (style.mobileTextGlow !== undefined ? style.mobileTextGlow : desktopGlow);

  // Colores limpios (sin clases estáticas de Tailwind)
  const cleanDesktopTextColor = resolveCleanColor(
    (style.textColor && (!existingDesktop.textColor || style.isCustomTextColor || style.textColor !== existingDesktop.textColor))
      ? style.textColor
      : (existingDesktop.textColor || existingDesktop.color || style.textColor || style.color || (type === "badge" ? style.backgroundColor : "")),
    ""
  );
  const cleanTabletTextColor = resolveCleanColor(
    existingTablet.textColor || existingTablet.color || style.tabletTextColor || style.tabletColor || cleanDesktopTextColor,
    cleanDesktopTextColor
  );
  const cleanMobileTextColor = resolveCleanColor(
    existingMobile.textColor || existingMobile.color || style.mobileTextColor || style.mobileColor || cleanDesktopTextColor,
    cleanDesktopTextColor
  );

  // Colores específicos para Tema Claro vs Tema Oscuro
  const cleanDesktopColorLight = resolveCleanColor(
    existingDesktop.colorLight || existingDesktop.textColorLight || style.colorLight || style.textColorLight || cleanDesktopTextColor,
    cleanDesktopTextColor
  );
  const cleanDesktopColorDark = resolveCleanColor(
    existingDesktop.colorDark || existingDesktop.textColorDark || style.colorDark || style.textColorDark || cleanDesktopTextColor,
    cleanDesktopTextColor
  );

  const cleanTabletColorLight = resolveCleanColor(
    existingTablet.colorLight || existingTablet.textColorLight || style.tabletColorLight || style.tabletTextColorLight || cleanDesktopColorLight,
    cleanDesktopColorLight
  );
  const cleanTabletColorDark = resolveCleanColor(
    existingTablet.colorDark || existingTablet.textColorDark || style.tabletColorDark || style.tabletTextColorDark || cleanDesktopColorDark,
    cleanDesktopColorDark
  );

  const cleanMobileColorLight = resolveCleanColor(
    existingMobile.colorLight || existingMobile.textColorLight || style.mobileColorLight || style.mobileTextColorLight || cleanDesktopColorLight,
    cleanDesktopColorLight
  );
  const cleanMobileColorDark = resolveCleanColor(
    existingMobile.colorDark || existingMobile.textColorDark || style.mobileColorDark || style.mobileTextColorDark || cleanDesktopColorDark,
    cleanDesktopColorDark
  );

  const cleanDesktopBgColor = resolveCleanBgColor(
    (style.backgroundColor && (!existingDesktop.backgroundColor || style.isCustomBgColor || style.backgroundColor !== existingDesktop.backgroundColor))
      ? style.backgroundColor
      : (existingDesktop.backgroundColor || style.backgroundColor),
    ""
  );
  const cleanTabletBgColor = resolveCleanBgColor(
    existingTablet.backgroundColor || style.tabletBackgroundColor || cleanDesktopBgColor,
    cleanDesktopBgColor
  );
  const cleanMobileBgColor = resolveCleanBgColor(
    existingMobile.backgroundColor || style.mobileBackgroundColor || cleanDesktopBgColor,
    cleanDesktopBgColor
  );

  const cleanDesktopBtnBg = resolveCleanBgColor(
    (style.buttonBgColor && (!existingDesktop.buttonBgColor || style.isCustomBtnBg || style.buttonBgColor !== existingDesktop.buttonBgColor))
      ? style.buttonBgColor
      : (existingDesktop.buttonBgColor || style.buttonBgColor),
    ""
  );
  const cleanTabletBtnBg = resolveCleanBgColor(
    existingTablet.buttonBgColor || style.tabletButtonBgColor || cleanDesktopBtnBg,
    cleanDesktopBtnBg
  );
  const cleanMobileBtnBg = resolveCleanBgColor(
    existingMobile.buttonBgColor || style.mobileButtonBgColor || cleanDesktopBtnBg,
    cleanDesktopBtnBg
  );

  const cleanDesktopBtnTextColor = resolveCleanColor(
    (style.buttonTextColor && (!existingDesktop.buttonTextColor || style.isCustomBtnTextColor || style.buttonTextColor !== existingDesktop.buttonTextColor))
      ? style.buttonTextColor
      : (existingDesktop.buttonTextColor || style.buttonTextColor),
    ""
  );
  const cleanTabletBtnTextColor = resolveCleanColor(
    existingTablet.buttonTextColor || style.tabletButtonTextColor || cleanDesktopBtnTextColor,
    cleanDesktopBtnTextColor
  );
  const cleanMobileBtnTextColor = resolveCleanColor(
    existingMobile.buttonTextColor || style.mobileButtonTextColor || cleanDesktopBtnTextColor,
    cleanDesktopBtnTextColor
  );

  // Dimensiones SVG
  const desktopSvgW = existingDesktop.svgWidth || style.svgWidth || content.svgWidth || "";
  const desktopSvgH = existingDesktop.svgHeight || style.svgHeight || content.svgHeight || "";
  const tabletSvgW = existingTablet.svgWidth || style.tabletSvgWidth || content.tabletSvgWidth || "";
  const tabletSvgH = existingTablet.svgHeight || style.tabletSvgHeight || content.tabletSvgHeight || "";
  const mobileSvgW = existingMobile.svgWidth || style.mobileSvgWidth || content.mobileSvgWidth || "";
  const mobileSvgH = existingMobile.svgHeight || style.mobileSvgHeight || content.mobileSvgHeight || "";

  // Geometrías X, Y, W, H, Z
  const desktopX = Number.isFinite(Number(existingDesktop.x))
    ? Number(existingDesktop.x)
    : Number.isFinite(Number(style.offsetX))
    ? Number(style.offsetX)
    : 0;
  const desktopY = Number.isFinite(Number(existingDesktop.y))
    ? Number(existingDesktop.y)
    : Number.isFinite(Number(style.offsetY))
    ? Number(style.offsetY)
    : 0;

  const tabletX = Number.isFinite(Number(existingTablet.x))
    ? Number(existingTablet.x)
    : Number.isFinite(Number(style.tabletOffsetX))
    ? Number(style.tabletOffsetX)
    : 0;
  const tabletY = Number.isFinite(Number(existingTablet.y))
    ? Number(existingTablet.y)
    : Number.isFinite(Number(style.tabletOffsetY))
    ? Number(style.tabletOffsetY)
    : 0;

  const mobileX = Number.isFinite(Number(existingMobile.x))
    ? Number(existingMobile.x)
    : Number.isFinite(Number(style.mobileOffsetX))
    ? Number(style.mobileOffsetX)
    : 0;
  const mobileY = Number.isFinite(Number(existingMobile.y))
    ? Number(existingMobile.y)
    : Number.isFinite(Number(style.mobileOffsetY))
    ? Number(style.mobileOffsetY)
    : 0;

  const desktopW = existingDesktop.width !== undefined ? existingDesktop.width : (style.width || "");
  const desktopH = existingDesktop.height !== undefined ? existingDesktop.height : (style.height || "");
  const tabletW = existingTablet.width !== undefined ? existingTablet.width : (style.tabletWidth !== undefined ? style.tabletWidth : "");
  const tabletH = existingTablet.height !== undefined ? existingTablet.height : (style.tabletHeight !== undefined ? style.tabletHeight : "");
  const mobileW = existingMobile.width !== undefined ? existingMobile.width : (style.mobileWidth || "");
  const mobileH = existingMobile.height !== undefined ? existingMobile.height : (style.mobileHeight || "");

  const desktopZ = Number.isFinite(Number(existingDesktop.zIndex))
    ? Number(existingDesktop.zIndex)
    : Number.isFinite(Number(style.zIndex))
    ? Number(style.zIndex)
    : 1;
  const tabletZ = Number.isFinite(Number(existingTablet.zIndex))
    ? Number(existingTablet.zIndex)
    : Number.isFinite(Number(style.tabletZIndex))
    ? Number(style.tabletZIndex)
    : 1;
  const mobileZ = Number.isFinite(Number(existingMobile.zIndex))
    ? Number(existingMobile.zIndex)
    : Number.isFinite(Number(style.mobileZIndex))
    ? Number(style.mobileZIndex)
    : 1;

  const desktopPadding = existingDesktop.padding !== undefined ? existingDesktop.padding : (style.padding || "");
  const tabletPadding = existingTablet.padding !== undefined ? existingTablet.padding : (style.tabletPadding || "");
  const mobilePadding = existingMobile.padding !== undefined ? existingMobile.padding : (style.mobilePadding || "");

  const desktopHidden = Boolean(
    existingDesktop.hidden === true ||
    responsive.hideOnDesktop === true ||
    visibility.desktop === false ||
    visibility.active === false
  );
  const tabletHidden = Boolean(
    existingTablet.hidden === true ||
    responsive.hideOnTablet === true ||
    visibility.tablet === false ||
    visibility.active === false
  );
  const mobileHidden = Boolean(
    existingMobile.hidden === true ||
    responsive.hideOnMobile === true ||
    visibility.mobile === false ||
    visibility.active === false
  );

  const desktopTypoResolved = resolveViewportTypography(
    type,
    { size: desktopSize, buttonSize: desktopBtnSize, fontSize: desktopCustomFs, lineHeight: existingDesktop.lineHeight },
    desktopSize,
    "desktop"
  );
  const tabletTypoResolved = resolveViewportTypography(
    type,
    { size: tabletSize, buttonSize: tabletBtnSize, fontSize: tabletCustomFs, lineHeight: existingTablet.lineHeight },
    tabletSize,
    "tablet"
  );
  const mobileTypoResolved = resolveViewportTypography(
    type,
    { size: mobileSize, buttonSize: mobileBtnSize, fontSize: mobileCustomFs, lineHeight: existingMobile.lineHeight },
    mobileSize,
    "mobile"
  );

  const desktopObjPos =
    existingDesktop.objectPosition ||
    existingDesktop.backgroundPosition ||
    style.backgroundPositionDesktop ||
    style.objectPositionDesktop ||
    style.objectPosition ||
    style.backgroundPosition ||
    "50% 50%";

  const tabletObjPos =
    existingTablet.objectPosition ||
    existingTablet.backgroundPosition ||
    style.backgroundPositionTablet ||
    style.objectPositionTablet ||
    desktopObjPos;

  const mobileObjPos =
    existingMobile.objectPosition ||
    existingMobile.backgroundPosition ||
    style.backgroundPositionMobile ||
    style.objectPositionMobile ||
    "50% 50%";

  const viewports = {
    desktop: {
      ...existingDesktop,
      x: desktopX,
      y: desktopY,
      width: desktopW,
      height: desktopH,
      zIndex: desktopZ,
      size: desktopSize,
      buttonSize: desktopBtnSize,
      ...(desktopBlockSize ? { blockSize: desktopBlockSize } : {}),
      fontSize: desktopCustomFs,
      buttonFontSize: type === "button" ? (desktopCustomFs || desktopTypoResolved.fontSize) : (style.buttonFontSize || ""),
      computedFontSize: desktopTypoResolved.fontSize,
      lineHeight: desktopTypoResolved.lineHeight,
      textAlign: desktopAlign,
      alignment: desktopAlign,
      color: cleanDesktopTextColor,
      textColor: cleanDesktopTextColor,
      colorLight: cleanDesktopColorLight,
      textColorLight: cleanDesktopColorLight,
      colorDark: cleanDesktopColorDark,
      textColorDark: cleanDesktopColorDark,
      backgroundColor: cleanDesktopBgColor,
      buttonBgColor: cleanDesktopBtnBg,
      buttonTextColor: cleanDesktopBtnTextColor,
      padding: desktopPadding,
      svgWidth: desktopSvgW,
      svgHeight: desktopSvgH,
      objectPosition: desktopObjPos,
      backgroundPosition: desktopObjPos,
      hidden: desktopHidden,
      textGlow: desktopGlow,
    },
    tablet: {
      ...existingTablet,
      x: tabletX,
      y: tabletY,
      width: tabletW,
      height: tabletH,
      zIndex: tabletZ,
      size: tabletSize,
      buttonSize: tabletBtnSize,
      ...(tabletBlockSize ? { blockSize: tabletBlockSize } : {}),
      fontSize: tabletCustomFs,
      buttonFontSize: type === "button" ? (tabletCustomFs || tabletTypoResolved.fontSize) : (style.tabletButtonFontSize || ""),
      computedFontSize: tabletTypoResolved.fontSize,
      lineHeight: tabletTypoResolved.lineHeight,
      textAlign: tabletAlign,
      alignment: tabletAlign,
      color: cleanTabletTextColor,
      textColor: cleanTabletTextColor,
      colorLight: cleanTabletColorLight,
      textColorLight: cleanTabletColorLight,
      colorDark: cleanTabletColorDark,
      textColorDark: cleanTabletColorDark,
      backgroundColor: cleanTabletBgColor,
      buttonBgColor: cleanTabletBtnBg,
      buttonTextColor: cleanTabletBtnTextColor,
      padding: tabletPadding,
      svgWidth: tabletSvgW,
      svgHeight: tabletSvgH,
      objectPosition: tabletObjPos,
      backgroundPosition: tabletObjPos,
      hidden: tabletHidden,
      textGlow: tabletGlow,
    },
    mobile: {
      ...existingMobile,
      x: mobileX,
      y: mobileY,
      width: mobileW,
      height: mobileH,
      zIndex: mobileZ,
      size: mobileSize,
      buttonSize: mobileBtnSize,
      ...(mobileBlockSize ? { blockSize: mobileBlockSize } : {}),
      fontSize: mobileCustomFs,
      buttonFontSize: type === "button" ? (mobileCustomFs || mobileTypoResolved.fontSize) : (style.mobileButtonFontSize || ""),
      computedFontSize: mobileTypoResolved.fontSize,
      lineHeight: mobileTypoResolved.lineHeight,
      textAlign: mobileAlign,
      alignment: mobileAlign,
      color: cleanMobileTextColor,
      textColor: cleanMobileTextColor,
      colorLight: cleanMobileColorLight,
      textColorLight: cleanMobileColorLight,
      colorDark: cleanMobileColorDark,
      textColorDark: cleanMobileColorDark,
      backgroundColor: cleanMobileBgColor,
      buttonBgColor: cleanMobileBtnBg,
      buttonTextColor: cleanMobileBtnTextColor,
      padding: mobilePadding,
      svgWidth: mobileSvgW,
      svgHeight: mobileSvgH,
      objectPosition: mobileObjPos,
      backgroundPosition: mobileObjPos,
      hidden: mobileHidden,
      textGlow: mobileGlow,
    },
  };

  // Sincronizar campos planos en `style` para retrocompatibilidad total
  const cleanTypography = sanitizeTypographyClasses(style.typography);
  const syncedStyle = {
    ...style,
    typography: cleanTypography,
    offsetX: viewports.desktop.x,
    offsetY: viewports.desktop.y,
    tabletOffsetX: viewports.tablet.x,
    tabletOffsetY: viewports.tablet.y,
    mobileOffsetX: viewports.mobile.x,
    mobileOffsetY: viewports.mobile.y,
    width: viewports.desktop.width,
    height: viewports.desktop.height,
    tabletWidth: viewports.tablet.width,
    tabletHeight: viewports.tablet.height,
    mobileWidth: viewports.mobile.width,
    mobileHeight: viewports.mobile.height,
    zIndex: viewports.desktop.zIndex,
    tabletZIndex: viewports.tablet.zIndex,
    mobileZIndex: viewports.mobile.zIndex,
    size: viewports.desktop.size,
    tabletSize: viewports.tablet.size,
    mobileSize: viewports.mobile.size,
    buttonSize: viewports.desktop.buttonSize,
    tabletButtonSize: viewports.tablet.buttonSize,
    mobileButtonSize: viewports.mobile.buttonSize,
    ...(desktopBlockSize ? { blockSize: desktopBlockSize } : {}),
    ...(tabletBlockSize ? { tabletBlockSize: tabletBlockSize } : {}),
    customFontSize: type === "button" ? (style.customFontSize || "") : viewports.desktop.fontSize,
    tabletCustomFontSize: type === "button" ? (style.tabletCustomFontSize || "") : viewports.tablet.fontSize,
    mobileCustomFontSize: type === "button" ? (style.mobileCustomFontSize || "") : viewports.mobile.fontSize,
    buttonFontSize: type === "button" ? viewports.desktop.buttonFontSize : (style.buttonFontSize || ""),
    tabletButtonFontSize: type === "button" ? viewports.tablet.buttonFontSize : (style.tabletButtonFontSize || ""),
    mobileButtonFontSize: type === "button" ? viewports.mobile.buttonFontSize : (style.mobileButtonFontSize || ""),
    alignment: viewports.desktop.alignment,
    tabletAlignment: viewports.tablet.alignment,
    mobileAlignment: viewports.mobile.alignment,
    ...(cleanDesktopTextColor ? { color: cleanDesktopTextColor, textColor: cleanDesktopTextColor } : {}),
    ...(cleanTabletTextColor ? { tabletColor: cleanTabletTextColor, tabletTextColor: cleanTabletTextColor } : {}),
    ...(cleanMobileTextColor ? { mobileColor: cleanMobileTextColor, mobileTextColor: cleanMobileTextColor } : {}),
    ...(cleanDesktopColorLight ? { colorLight: cleanDesktopColorLight, textColorLight: cleanDesktopColorLight } : {}),
    ...(cleanDesktopColorDark ? { colorDark: cleanDesktopColorDark, textColorDark: cleanDesktopColorDark } : {}),
    ...(cleanTabletColorLight ? { tabletColorLight: cleanTabletColorLight, tabletTextColorLight: cleanTabletColorLight } : {}),
    ...(cleanTabletColorDark ? { tabletColorDark: cleanTabletColorDark, tabletTextColorDark: cleanTabletColorDark } : {}),
    ...(cleanMobileColorLight ? { mobileColorLight: cleanMobileColorLight, mobileTextColorLight: cleanMobileColorLight } : {}),
    ...(cleanMobileColorDark ? { mobileColorDark: cleanMobileColorDark, mobileTextColorDark: cleanMobileColorDark } : {}),
    ...(cleanDesktopBgColor ? { backgroundColor: cleanDesktopBgColor } : {}),
    ...(cleanTabletBgColor ? { tabletBackgroundColor: cleanTabletBgColor } : {}),
    ...(cleanMobileBgColor ? { mobileBackgroundColor: cleanMobileBgColor } : {}),
    ...(cleanDesktopBtnBg ? { buttonBgColor: cleanDesktopBtnBg } : {}),
    ...(cleanTabletBtnBg ? { tabletButtonBgColor: cleanTabletBtnBg } : {}),
    ...(cleanMobileBtnBg ? { mobileButtonBgColor: cleanMobileBtnBg } : {}),
    ...(cleanDesktopBtnTextColor ? { buttonTextColor: cleanDesktopBtnTextColor } : {}),
    ...(cleanTabletBtnTextColor ? { tabletButtonTextColor: cleanTabletBtnTextColor } : {}),
    ...(cleanMobileBtnTextColor ? { mobileButtonTextColor: cleanMobileBtnTextColor } : {}),
    ...(viewports.desktop.padding ? { padding: viewports.desktop.padding } : {}),
    ...(viewports.tablet.padding ? { tabletPadding: viewports.tablet.padding } : {}),
    ...(viewports.mobile.padding ? { mobilePadding: viewports.mobile.padding } : {}),
    ...(viewports.desktop.svgWidth ? { svgWidth: viewports.desktop.svgWidth } : {}),
    ...(viewports.desktop.svgHeight ? { svgHeight: viewports.desktop.svgHeight } : {}),
    ...(viewports.tablet.svgWidth ? { tabletSvgWidth: viewports.tablet.svgWidth } : {}),
    ...(viewports.tablet.svgHeight ? { tabletSvgHeight: viewports.tablet.svgHeight } : {}),
    ...(viewports.mobile.svgWidth ? { mobileSvgWidth: viewports.mobile.svgWidth } : {}),
    ...(viewports.mobile.svgHeight ? { mobileSvgHeight: viewports.mobile.svgHeight } : {}),
    backgroundPositionDesktop: desktopObjPos,
    objectPositionDesktop: desktopObjPos,
    backgroundPositionTablet: tabletObjPos,
    objectPositionTablet: tabletObjPos,
    backgroundPositionMobile: mobileObjPos,
    objectPositionMobile: mobileObjPos,
    objectPosition: desktopObjPos,
    backgroundPosition: desktopObjPos,
    textGlow: desktopGlow,
    tabletTextGlow: tabletGlow,
    mobileTextGlow: mobileGlow,
  };

  const isExplicitlyHiddenAll =
    viewports.desktop.hidden &&
    viewports.tablet.hidden &&
    viewports.mobile.hidden &&
    visibility.active === false;

  const syncedResponsive = {
    ...responsive,
    hideOnDesktop: viewports.desktop.hidden && !isExplicitlyHiddenAll
      ? true
      : Boolean(responsive.hideOnDesktop),
    hideOnTablet: viewports.tablet.hidden && !isExplicitlyHiddenAll
      ? true
      : Boolean(responsive.hideOnTablet),
    hideOnMobile: viewports.mobile.hidden && !isExplicitlyHiddenAll
      ? true
      : Boolean(responsive.hideOnMobile),
  };

  const syncedVisibility = {
    ...visibility,
    desktop: !viewports.desktop.hidden,
    tablet: !viewports.tablet.hidden,
    mobile: !viewports.mobile.hidden,
    active: visibility.active !== false && (!viewports.desktop.hidden || !viewports.tablet.hidden || !viewports.mobile.hidden),
  };

  return {
    ...element,
    content,
    style: syncedStyle,
    responsive: syncedResponsive,
    visibility: syncedVisibility,
    viewports,
  };
}

/**
 * Resuelve el padding vertical en píxeles (top y bottom) de una sección para PC, Tablet y Móvil
 * a partir de `paddingY` heredado o valores numéricos explícitos.
 */
export function resolveSectionPaddingPx(style = {}, isSelfPadded = false) {
  if (isSelfPadded) {
    const dTop = typeof style.paddingTop === "number" ? style.paddingTop : 0;
    const dBot = typeof style.paddingBottom === "number" ? style.paddingBottom : 0;
    return {
      desktopTop: dTop,
      desktopBottom: dBot,
      tabletTop: typeof style.tabletPaddingTop === "number" ? style.tabletPaddingTop : (typeof style.paddingTop === "number" ? Math.round(style.paddingTop * 0.88) : 0),
      tabletBottom: typeof style.tabletPaddingBottom === "number" ? style.tabletPaddingBottom : (typeof style.paddingBottom === "number" ? Math.round(style.paddingBottom * 0.88) : 0),
      mobileTop: typeof style.mobilePaddingTop === "number" ? style.mobilePaddingTop : (typeof style.paddingTop === "number" ? style.paddingTop : 0),
      mobileBottom: typeof style.mobilePaddingBottom === "number" ? style.mobilePaddingBottom : (typeof style.paddingBottom === "number" ? style.paddingBottom : 0),
    };
  }

  const py = style.paddingY || "py-12";
  let defaultDesktop = 48;
  let defaultMobile = 48;

  if (py.includes("py-36")) {
    defaultDesktop = 144;
    defaultMobile = py.includes("py-24") ? 96 : 80;
  } else if (py.includes("py-32")) {
    defaultDesktop = 128;
    defaultMobile = 80;
  } else if (py.includes("py-28")) {
    defaultDesktop = 112;
    defaultMobile = py.includes("py-20") ? 80 : 64;
  } else if (py.includes("py-24")) {
    defaultDesktop = 96;
    defaultMobile = py.includes("py-16") ? 64 : 64;
  } else if (py.includes("py-20")) {
    defaultDesktop = 80;
    defaultMobile = 56;
  } else if (py.includes("py-16")) {
    defaultDesktop = 64;
    defaultMobile = py.includes("py-12") ? 48 : 48;
  } else if (py.includes("py-12")) {
    defaultDesktop = 48;
    defaultMobile = 40;
  } else if (py.includes("py-8")) {
    defaultDesktop = 32;
    defaultMobile = 28;
  } else if (py.includes("py-4")) {
    defaultDesktop = 16;
    defaultMobile = 16;
  } else if (py.includes("py-2")) {
    defaultDesktop = 8;
    defaultMobile = 8;
  } else if (py.includes("py-0")) {
    defaultDesktop = 0;
    defaultMobile = 0;
  }

  const defaultTablet = Math.round((defaultDesktop + defaultMobile) / 2);

  const desktopTop = typeof style.paddingTop === "number" ? style.paddingTop : defaultDesktop;
  const desktopBottom = typeof style.paddingBottom === "number" ? style.paddingBottom : defaultDesktop;
  const tabletTop = typeof style.tabletPaddingTop === "number"
    ? style.tabletPaddingTop
    : (typeof style.paddingTop === "number" ? Math.round(style.paddingTop * 0.88) : defaultTablet);
  const tabletBottom = typeof style.tabletPaddingBottom === "number"
    ? style.tabletPaddingBottom
    : (typeof style.paddingBottom === "number" ? Math.round(style.paddingBottom * 0.88) : defaultTablet);
  const mobileTop = typeof style.mobilePaddingTop === "number"
    ? style.mobilePaddingTop
    : (typeof style.paddingTop === "number" ? Math.round(style.paddingTop * 0.75) : defaultMobile);
  const mobileBottom = typeof style.mobilePaddingBottom === "number"
    ? style.mobilePaddingBottom
    : (typeof style.paddingBottom === "number" ? Math.round(style.paddingBottom * 0.75) : defaultMobile);

  return { desktopTop, desktopBottom, tabletTop, tabletBottom, mobileTop, mobileBottom };
}

/**
 * Normaliza una sección y todos sus contenedores y elementos hijos.
 */
export function normalizeSection(section) {
  if (!section || typeof section !== "object") return section;

  const style = { ...(section.style || {}) };
  const visibility = { ...(section.visibility || { desktop: true, tablet: true, mobile: true, active: true }) };
  const responsive = { ...(section.responsive || {}) };
  const existingViewports = section.viewports || {};
  const existingDesktop = existingViewports.desktop || {};
  const existingTablet = existingViewports.tablet || {};
  const existingMobile = existingViewports.mobile || {};

  const isSelfPadded =
    section.type === "interactive-complex" ||
    section.type === "brands" ||
    section.type === "brand_marquee" ||
    section.id === "sec_brand_marquee_canonical";

  const pad = resolveSectionPaddingPx(style, isSelfPadded);

  const desktopTop = Number.isFinite(Number(existingDesktop.paddingTop))
    ? Number(existingDesktop.paddingTop)
    : pad.desktopTop;
  const desktopBottom = Number.isFinite(Number(existingDesktop.paddingBottom))
    ? Number(existingDesktop.paddingBottom)
    : pad.desktopBottom;
  const tabletTop = Number.isFinite(Number(existingTablet.paddingTop))
    ? Number(existingTablet.paddingTop)
    : pad.tabletTop;
  const tabletBottom = Number.isFinite(Number(existingTablet.paddingBottom))
    ? Number(existingTablet.paddingBottom)
    : pad.tabletBottom;
  const mobileTop = Number.isFinite(Number(existingMobile.paddingTop))
    ? Number(existingMobile.paddingTop)
    : pad.mobileTop;
  const mobileBottom = Number.isFinite(Number(existingMobile.paddingBottom))
    ? Number(existingMobile.paddingBottom)
    : pad.mobileBottom;

  // Desincronización estricta: PC, Tablet y Móvil resuelven sus posiciones de fondo independientemente
  const desktopBgPos =
    existingDesktop.backgroundPosition ||
    existingDesktop.objectPosition ||
    style.backgroundPositionDesktop ||
    style.objectPositionDesktop ||
    style.backgroundPosition ||
    style.objectPosition ||
    "50% 50%";

  const tabletBgPos =
    existingTablet.backgroundPosition ||
    existingTablet.objectPosition ||
    style.backgroundPositionTablet ||
    style.objectPositionTablet ||
    desktopBgPos;

  const mobileBgPos =
    existingMobile.backgroundPosition ||
    existingMobile.objectPosition ||
    style.backgroundPositionMobile ||
    style.objectPositionMobile ||
    "50% 50%";

  const desktopHidden =
    existingDesktop.hidden !== undefined
      ? Boolean(existingDesktop.hidden)
      : Boolean(visibility.desktop === false || responsive.hideOnDesktop === true || visibility.active === false);
  const tabletHidden =
    existingTablet.hidden !== undefined
      ? Boolean(existingTablet.hidden)
      : Boolean(visibility.tablet === false || responsive.hideOnTablet === true || visibility.active === false);
  const mobileHidden =
    existingMobile.hidden !== undefined
      ? Boolean(existingMobile.hidden)
      : Boolean(visibility.mobile === false || responsive.hideOnMobile === true || visibility.active === false);

  if (existingDesktop.hidden !== undefined) {
    responsive.hideOnDesktop = Boolean(existingDesktop.hidden);
    visibility.desktop = !existingDesktop.hidden;
  }
  if (existingTablet.hidden !== undefined) {
    responsive.hideOnTablet = Boolean(existingTablet.hidden);
    visibility.tablet = !existingTablet.hidden;
  }
  if (existingMobile.hidden !== undefined) {
    responsive.hideOnMobile = Boolean(existingMobile.hidden);
    visibility.mobile = !existingMobile.hidden;
  }

  const viewports = {
    desktop: {
      ...existingDesktop,
      paddingTop: desktopTop,
      paddingBottom: desktopBottom,
      minHeight: existingDesktop.minHeight || style.minHeight || style.frameHeight || "",
      backgroundPosition: desktopBgPos,
      objectPosition: desktopBgPos,
      hidden: desktopHidden,
    },
    tablet: {
      ...existingTablet,
      paddingTop: tabletTop,
      paddingBottom: tabletBottom,
      minHeight: existingTablet.minHeight || style.tabletMinHeight || existingDesktop.minHeight || style.minHeight || "",
      backgroundPosition: tabletBgPos,
      objectPosition: tabletBgPos,
      hidden: tabletHidden,
    },
    mobile: {
      ...existingMobile,
      paddingTop: mobileTop,
      paddingBottom: mobileBottom,
      minHeight: existingMobile.minHeight || style.mobileMinHeight || "",
      backgroundPosition: mobileBgPos,
      objectPosition: mobileBgPos,
      hidden: mobileHidden,
    },
  };

  style.backgroundPositionDesktop = desktopBgPos;
  style.objectPositionDesktop = desktopBgPos;
  style.backgroundPositionTablet = tabletBgPos;
  style.objectPositionTablet = tabletBgPos;
  style.backgroundPositionMobile = mobileBgPos;
  style.objectPositionMobile = mobileBgPos;
  style.backgroundPosition = desktopBgPos;
  style.objectPosition = desktopBgPos;

  const allSectionHidden = viewports.desktop.hidden && viewports.tablet.hidden && viewports.mobile.hidden && visibility.active === false;

  const syncedResponsive = {
    ...responsive,
    hideOnDesktop: viewports.desktop.hidden && !allSectionHidden ? true : Boolean(responsive.hideOnDesktop),
    hideOnTablet: viewports.tablet.hidden && !allSectionHidden ? true : Boolean(responsive.hideOnTablet),
    hideOnMobile: viewports.mobile.hidden && !allSectionHidden ? true : Boolean(responsive.hideOnMobile),
  };

  const syncedVisibility = {
    ...visibility,
    desktop: !viewports.desktop.hidden,
    tablet: !viewports.tablet.hidden,
    mobile: !viewports.mobile.hidden,
    active: visibility.active !== false && (!viewports.desktop.hidden || !viewports.tablet.hidden || !viewports.mobile.hidden),
  };

  const normalizedContainers = Array.isArray(section.containers)
    ? section.containers.map((cont) => ({
        ...cont,
        elements: Array.isArray(cont.elements)
          ? cont.elements.map((el) => normalizeElement(el))
          : [],
      }))
    : [];

  return {
    ...section,
    style,
    visibility: syncedVisibility,
    responsive: syncedResponsive,
    viewports,
    containers: normalizedContainers,
  };
}

/**
 * Normaliza una página completa al cargarla de Firebase o inicializarla.
 */
export function normalizePageData(page) {
  if (!page || typeof page !== "object") return page;
  const sanitized = replaceStockImagesDeep(page);
  if (!Array.isArray(sanitized.sections)) return sanitized;

  return {
    ...sanitized,
    sections: sanitized.sections.map((sec) => normalizeSection(sec)),
  };
}

/**
 * Obtiene el objeto de estilos del viewport activo ('desktop' | 'tablet' | 'mobile') de un elemento.
 */
export function getElementViewport(element, viewport = "desktop") {
  const normalized = element?.viewports ? element : normalizeElement(element);
  const key = viewport === "mobile" ? "mobile" : viewport === "tablet" ? "tablet" : "desktop";
  return normalized?.viewports?.[key] || {};
}

/**
 * Construye una actualización aislada de un elemento para el viewport indicado ('desktop' | 'tablet' | 'mobile'),
 * garantizando que editar en un viewport JAMÁS altere un solo píxel de los otros dos viewports.
 */
export function buildIsolatedElementUpdate(element, viewport = "desktop", vpPatch = {}, extraRootUpdates = {}) {
  const normalized = normalizeElement(element);
  const targetKey = viewport === "mobile" ? "mobile" : viewport === "tablet" ? "tablet" : "desktop";

  const preservedDesktop = { ...(normalized.viewports?.desktop || {}) };
  const preservedTablet = { ...(normalized.viewports?.tablet || {}) };
  const preservedMobile = { ...(normalized.viewports?.mobile || {}) };

  const currentTargetVp = targetKey === "mobile" ? preservedMobile : targetKey === "tablet" ? preservedTablet : preservedDesktop;

  const updatedTargetVp = {
    ...currentTargetVp,
    ...vpPatch,
  };

  if (vpPatch.alignment !== undefined && vpPatch.textAlign === undefined) {
    updatedTargetVp.textAlign = vpPatch.alignment;
  } else if (vpPatch.textAlign !== undefined && vpPatch.alignment === undefined) {
    updatedTargetVp.alignment = vpPatch.textAlign;
  }

  if (vpPatch.color !== undefined && vpPatch.textColor === undefined) {
    updatedTargetVp.textColor = vpPatch.color;
  } else if (vpPatch.textColor !== undefined && vpPatch.color === undefined) {
    updatedTargetVp.color = vpPatch.textColor;
  }

  if (vpPatch.colorLight !== undefined && vpPatch.textColorLight === undefined) {
    updatedTargetVp.textColorLight = vpPatch.colorLight;
  } else if (vpPatch.textColorLight !== undefined && vpPatch.colorLight === undefined) {
    updatedTargetVp.colorLight = vpPatch.textColorLight;
  }

  if (vpPatch.colorDark !== undefined && vpPatch.textColorDark === undefined) {
    updatedTargetVp.textColorDark = vpPatch.colorDark;
  } else if (vpPatch.textColorDark !== undefined && vpPatch.colorDark === undefined) {
    updatedTargetVp.colorDark = vpPatch.textColorDark;
  }

  const nextTypo = resolveViewportTypography(
    normalized.type,
    updatedTargetVp,
    updatedTargetVp.size,
    targetKey
  );
  updatedTargetVp.computedFontSize = nextTypo.fontSize;
  updatedTargetVp.lineHeight = nextTypo.lineHeight;

  const nextViewports = {
    desktop: targetKey === "desktop" ? updatedTargetVp : preservedDesktop,
    tablet: targetKey === "tablet" ? updatedTargetVp : preservedTablet,
    mobile: targetKey === "mobile" ? updatedTargetVp : preservedMobile,
  };

  const nextStyle = {
    ...(normalized.style || {}),
    ...(extraRootUpdates.style || {}),
  };

  const nextVisibility = {
    ...(normalized.visibility || {}),
    ...(extraRootUpdates.visibility || {}),
  };

  const nextResponsive = {
    ...(normalized.responsive || {}),
    ...(extraRootUpdates.responsive || {}),
  };

  if ("hidden" in vpPatch) {
    const isHidden = Boolean(vpPatch.hidden);
    updatedTargetVp.hidden = isHidden;
    if (targetKey === "mobile") {
      nextVisibility.mobile = !isHidden;
      nextResponsive.hideOnMobile = isHidden;
    } else if (targetKey === "tablet") {
      nextVisibility.tablet = !isHidden;
      nextResponsive.hideOnTablet = isHidden;
    } else {
      nextVisibility.desktop = !isHidden;
      nextResponsive.hideOnDesktop = isHidden;
    }
  }

  const nextContent = {
    ...(normalized.content || {}),
    ...(extraRootUpdates.content || {}),
  };

  if ("hidden" in vpPatch) {
    const isHidden = Boolean(vpPatch.hidden);
    updatedTargetVp.hidden = isHidden;
    if (targetKey === "mobile") {
      nextVisibility.mobile = !isHidden;
      nextResponsive.hideOnMobile = isHidden;
    } else if (targetKey === "tablet") {
      nextVisibility.tablet = !isHidden;
      nextResponsive.hideOnTablet = isHidden;
    } else {
      nextVisibility.desktop = !isHidden;
      nextResponsive.hideOnDesktop = isHidden;
    }
  }

  if ("blockSize" in vpPatch) {
    nextStyle.blockSize = updatedTargetVp.blockSize;
    nextContent.blockSize = updatedTargetVp.blockSize;
    nextViewports.desktop.blockSize = updatedTargetVp.blockSize;
    nextViewports.tablet.blockSize = updatedTargetVp.blockSize;
    nextViewports.mobile.blockSize = updatedTargetVp.blockSize;
  }

  if (targetKey === "mobile") {
    if ("x" in vpPatch) nextStyle.mobileOffsetX = updatedTargetVp.x;
    if ("y" in vpPatch) nextStyle.mobileOffsetY = updatedTargetVp.y;
    if ("width" in vpPatch) nextStyle.mobileWidth = updatedTargetVp.width;
    if ("height" in vpPatch) nextStyle.mobileHeight = updatedTargetVp.height;
    if ("zIndex" in vpPatch) nextStyle.mobileZIndex = updatedTargetVp.zIndex;
    if ("size" in vpPatch) nextStyle.mobileSize = updatedTargetVp.size;
    if ("buttonSize" in vpPatch) nextStyle.mobileButtonSize = updatedTargetVp.buttonSize;
    if ("fontSize" in vpPatch) {
      if (normalized.type === "button") {
        nextStyle.mobileButtonFontSize = updatedTargetVp.fontSize;
      } else {
        nextStyle.mobileCustomFontSize = updatedTargetVp.fontSize;
      }
    }
    if ("textGlow" in vpPatch) {
      nextStyle.mobileTextGlow = updatedTargetVp.textGlow;
    }
    if ("buttonFontSize" in vpPatch) {
      nextStyle.mobileButtonFontSize = updatedTargetVp.buttonFontSize;
      updatedTargetVp.fontSize = updatedTargetVp.buttonFontSize;
    }
    if ("alignment" in vpPatch || "textAlign" in vpPatch) {
      nextStyle.mobileAlignment = updatedTargetVp.alignment;
    }
    if ("color" in vpPatch || "textColor" in vpPatch) {
      nextStyle.mobileColor = updatedTargetVp.color;
      nextStyle.mobileTextColor = updatedTargetVp.textColor;
    }
    if ("colorLight" in vpPatch || "textColorLight" in vpPatch) {
      nextStyle.mobileColorLight = updatedTargetVp.colorLight;
      nextStyle.mobileTextColorLight = updatedTargetVp.textColorLight;
    }
    if ("colorDark" in vpPatch || "textColorDark" in vpPatch) {
      nextStyle.mobileColorDark = updatedTargetVp.colorDark;
      nextStyle.mobileTextColorDark = updatedTargetVp.textColorDark;
    }
    if ("backgroundColor" in vpPatch) {
      nextStyle.mobileBackgroundColor = updatedTargetVp.backgroundColor;
    }
    if ("padding" in vpPatch) {
      nextStyle.mobilePadding = updatedTargetVp.padding;
    }
    if ("svgWidth" in vpPatch) {
      nextStyle.mobileSvgWidth = updatedTargetVp.svgWidth;
      nextContent.mobileSvgWidth = updatedTargetVp.svgWidth;
    }
    if ("svgHeight" in vpPatch) {
      nextStyle.mobileSvgHeight = updatedTargetVp.svgHeight;
      nextContent.mobileSvgHeight = updatedTargetVp.svgHeight;
    }
    if ("backgroundPosition" in vpPatch || "objectPosition" in vpPatch) {
      const posVal = vpPatch.backgroundPosition || vpPatch.objectPosition;
      updatedTargetVp.backgroundPosition = posVal;
      updatedTargetVp.objectPosition = posVal;
      nextStyle.backgroundPositionMobile = posVal;
      nextStyle.objectPositionMobile = posVal;
    }
  } else if (targetKey === "tablet") {
    if ("x" in vpPatch) nextStyle.tabletOffsetX = updatedTargetVp.x;
    if ("y" in vpPatch) nextStyle.tabletOffsetY = updatedTargetVp.y;
    if ("width" in vpPatch) nextStyle.tabletWidth = updatedTargetVp.width;
    if ("height" in vpPatch) nextStyle.tabletHeight = updatedTargetVp.height;
    if ("zIndex" in vpPatch) nextStyle.tabletZIndex = updatedTargetVp.zIndex;
    if ("size" in vpPatch) nextStyle.tabletSize = updatedTargetVp.size;
    if ("buttonSize" in vpPatch) nextStyle.tabletButtonSize = updatedTargetVp.buttonSize;
    if ("fontSize" in vpPatch) {
      if (normalized.type === "button") {
        nextStyle.tabletButtonFontSize = updatedTargetVp.fontSize;
      } else {
        nextStyle.tabletCustomFontSize = updatedTargetVp.fontSize;
      }
    }
    if ("textGlow" in vpPatch) {
      nextStyle.tabletTextGlow = updatedTargetVp.textGlow;
    }
    if ("buttonFontSize" in vpPatch) {
      nextStyle.tabletButtonFontSize = updatedTargetVp.buttonFontSize;
      updatedTargetVp.fontSize = updatedTargetVp.buttonFontSize;
    }
    if ("alignment" in vpPatch || "textAlign" in vpPatch) {
      nextStyle.tabletAlignment = updatedTargetVp.alignment;
    }
    if ("color" in vpPatch || "textColor" in vpPatch) {
      nextStyle.tabletColor = updatedTargetVp.color;
      nextStyle.tabletTextColor = updatedTargetVp.textColor;
    }
    if ("colorLight" in vpPatch || "textColorLight" in vpPatch) {
      nextStyle.tabletColorLight = updatedTargetVp.colorLight;
      nextStyle.tabletTextColorLight = updatedTargetVp.textColorLight;
    }
    if ("colorDark" in vpPatch || "textColorDark" in vpPatch) {
      nextStyle.tabletColorDark = updatedTargetVp.colorDark;
      nextStyle.tabletTextColorDark = updatedTargetVp.textColorDark;
    }
    if ("backgroundColor" in vpPatch) {
      nextStyle.tabletBackgroundColor = updatedTargetVp.backgroundColor;
    }
    if ("padding" in vpPatch) {
      nextStyle.tabletPadding = updatedTargetVp.padding;
    }
    if ("svgWidth" in vpPatch) {
      nextStyle.tabletSvgWidth = updatedTargetVp.svgWidth;
      nextContent.tabletSvgWidth = updatedTargetVp.svgWidth;
    }
    if ("svgHeight" in vpPatch) {
      nextStyle.tabletSvgHeight = updatedTargetVp.svgHeight;
      nextContent.tabletSvgHeight = updatedTargetVp.svgHeight;
    }
    if ("backgroundPosition" in vpPatch || "objectPosition" in vpPatch) {
      const posVal = vpPatch.backgroundPosition || vpPatch.objectPosition;
      updatedTargetVp.backgroundPosition = posVal;
      updatedTargetVp.objectPosition = posVal;
      nextStyle.backgroundPositionTablet = posVal;
      nextStyle.objectPositionTablet = posVal;
    }
  } else {
    if ("x" in vpPatch) nextStyle.offsetX = updatedTargetVp.x;
    if ("y" in vpPatch) nextStyle.offsetY = updatedTargetVp.y;
    if ("width" in vpPatch) nextStyle.width = updatedTargetVp.width;
    if ("height" in vpPatch) nextStyle.height = updatedTargetVp.height;
    if ("zIndex" in vpPatch) nextStyle.zIndex = updatedTargetVp.zIndex;
    if ("size" in vpPatch) nextStyle.size = updatedTargetVp.size;
    if ("buttonSize" in vpPatch) nextStyle.buttonSize = updatedTargetVp.buttonSize;
    if ("fontSize" in vpPatch) {
      if (normalized.type === "button") {
        nextStyle.buttonFontSize = updatedTargetVp.fontSize;
      } else {
        nextStyle.customFontSize = updatedTargetVp.fontSize;
      }
    }
    if ("buttonFontSize" in vpPatch) {
      nextStyle.buttonFontSize = updatedTargetVp.buttonFontSize;
      updatedTargetVp.fontSize = updatedTargetVp.buttonFontSize;
    }
    if ("textGlow" in vpPatch) {
      nextStyle.textGlow = updatedTargetVp.textGlow;
    }
    if ("alignment" in vpPatch || "textAlign" in vpPatch) {
      nextStyle.alignment = updatedTargetVp.alignment;
    }
    if ("color" in vpPatch || "textColor" in vpPatch) {
      nextStyle.color = updatedTargetVp.color;
      nextStyle.textColor = updatedTargetVp.textColor;
    }
    if ("colorLight" in vpPatch || "textColorLight" in vpPatch) {
      nextStyle.colorLight = updatedTargetVp.colorLight;
      nextStyle.textColorLight = updatedTargetVp.textColorLight;
    }
    if ("colorDark" in vpPatch || "textColorDark" in vpPatch) {
      nextStyle.colorDark = updatedTargetVp.colorDark;
      nextStyle.textColorDark = updatedTargetVp.textColorDark;
    }
    if ("backgroundColor" in vpPatch) {
      nextStyle.backgroundColor = updatedTargetVp.backgroundColor;
    }
    if ("padding" in vpPatch) {
      nextStyle.padding = updatedTargetVp.padding;
    }
    if ("svgWidth" in vpPatch) {
      nextStyle.svgWidth = updatedTargetVp.svgWidth;
      nextContent.svgWidth = updatedTargetVp.svgWidth;
    }
    if ("svgHeight" in vpPatch) {
      nextStyle.svgHeight = updatedTargetVp.svgHeight;
      nextContent.svgHeight = updatedTargetVp.svgHeight;
      if (!nextViewports.tablet.svgHeight) {
        nextViewports.tablet.svgHeight = updatedTargetVp.svgHeight;
      }
      if (!nextViewports.mobile.svgHeight) {
        nextViewports.mobile.svgHeight = updatedTargetVp.svgHeight;
      }
    }
    if ("backgroundPosition" in vpPatch || "objectPosition" in vpPatch) {
      const posVal = vpPatch.backgroundPosition || vpPatch.objectPosition;
      updatedTargetVp.backgroundPosition = posVal;
      updatedTargetVp.objectPosition = posVal;
      nextStyle.backgroundPositionDesktop = posVal;
      nextStyle.objectPositionDesktop = posVal;
      nextStyle.backgroundPosition = posVal;
      nextStyle.objectPosition = posVal;
    }
  }

  return {
    ...extraRootUpdates,
    content: nextContent,
    style: nextStyle,
    visibility: nextVisibility,
    responsive: nextResponsive,
    viewports: nextViewports,
  };
}

/**
 * Construye una actualización aislada de una sección para el viewport indicado ('desktop' | 'tablet' | 'mobile').
 */
export function buildIsolatedSectionUpdate(section, viewport = "desktop", vpPatch = {}, extraRootUpdates = {}) {
  const normalized = normalizeSection(section);
  const targetKey = viewport === "mobile" ? "mobile" : viewport === "tablet" ? "tablet" : "desktop";

  const preservedDesktop = { ...(normalized.viewports?.desktop || {}) };
  const preservedTablet = { ...(normalized.viewports?.tablet || {}) };
  const preservedMobile = { ...(normalized.viewports?.mobile || {}) };

  const currentTargetVp = targetKey === "mobile" ? preservedMobile : targetKey === "tablet" ? preservedTablet : preservedDesktop;

  const updatedTargetVp = {
    ...currentTargetVp,
    ...vpPatch,
  };

  const nextViewports = {
    desktop: targetKey === "desktop" ? updatedTargetVp : preservedDesktop,
    tablet: targetKey === "tablet" ? updatedTargetVp : preservedTablet,
    mobile: targetKey === "mobile" ? updatedTargetVp : preservedMobile,
  };

  const nextStyle = {
    ...(normalized.style || {}),
    ...(extraRootUpdates.style || {}),
  };

  const nextVisibility = {
    ...(normalized.visibility || {}),
    ...(extraRootUpdates.visibility || {}),
  };

  const nextResponsive = {
    ...(normalized.responsive || {}),
    ...(extraRootUpdates.responsive || {}),
  };

  if ("hidden" in vpPatch) {
    const isHidden = Boolean(vpPatch.hidden);
    updatedTargetVp.hidden = isHidden;
    if (targetKey === "mobile") {
      nextVisibility.mobile = !isHidden;
      nextResponsive.hideOnMobile = isHidden;
    } else if (targetKey === "tablet") {
      nextVisibility.tablet = !isHidden;
      nextResponsive.hideOnTablet = isHidden;
    } else {
      nextVisibility.desktop = !isHidden;
      nextResponsive.hideOnDesktop = isHidden;
    }
  }

  if ("paddingTop" in vpPatch) {
    if (targetKey === "mobile") nextStyle.mobilePaddingTop = updatedTargetVp.paddingTop;
    else if (targetKey === "tablet") nextStyle.tabletPaddingTop = updatedTargetVp.paddingTop;
    else nextStyle.paddingTop = updatedTargetVp.paddingTop;
  }
  if ("paddingBottom" in vpPatch) {
    if (targetKey === "mobile") nextStyle.mobilePaddingBottom = updatedTargetVp.paddingBottom;
    else if (targetKey === "tablet") nextStyle.tabletPaddingBottom = updatedTargetVp.paddingBottom;
    else nextStyle.paddingBottom = updatedTargetVp.paddingBottom;
  }
  if ("minHeight" in vpPatch) {
    if (targetKey === "mobile") nextStyle.mobileMinHeight = updatedTargetVp.minHeight;
    else if (targetKey === "tablet") nextStyle.tabletMinHeight = updatedTargetVp.minHeight;
    else nextStyle.minHeight = updatedTargetVp.minHeight;
  }
  if ("backgroundPosition" in vpPatch || "objectPosition" in vpPatch) {
    const posVal = vpPatch.backgroundPosition || vpPatch.objectPosition;
    if (targetKey === "mobile") {
      nextStyle.backgroundPositionMobile = posVal;
      nextStyle.objectPositionMobile = posVal;
    } else if (targetKey === "tablet") {
      nextStyle.backgroundPositionTablet = posVal;
      nextStyle.objectPositionTablet = posVal;
    } else {
      nextStyle.backgroundPositionDesktop = posVal;
      nextStyle.objectPositionDesktop = posVal;
      nextStyle.backgroundPosition = posVal;
      nextStyle.objectPosition = posVal;
    }
  }

  return {
    ...extraRootUpdates,
    style: nextStyle,
    visibility: nextVisibility,
    responsive: nextResponsive,
    viewports: nextViewports,
  };
}

export { buildTextGlowShadow, DEFAULT_TEXT_GLOW };
