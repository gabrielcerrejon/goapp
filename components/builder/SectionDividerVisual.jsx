"use client";

import React from "react";
import { isDarkColor } from "@/lib/utils/colorContrast";
export { isDarkColor };

const TAILWIND_COLORS = {
  "bg-white": "#ffffff",
  "bg-black": "#000000",
  "bg-neutral-50": "#fafafa",
  "bg-neutral-100": "#f5f5f5",
  "bg-neutral-200": "#e5e5e5",
  "bg-neutral-800": "#262626",
  "bg-neutral-900": "#171717",
  "bg-neutral-950": "#0a0a0a",
  "bg-zinc-50": "#fafafa",
  "bg-zinc-900": "#18181b",
  "bg-zinc-950": "#09090b",
  "bg-gray-50": "#f9fafb",
  "bg-gray-100": "#f3f4f6",
  "bg-gray-800": "#1f2937",
  "bg-gray-900": "#111827",
  "bg-gray-950": "#030712",
  "bg-slate-50": "#f8fafc",
  "bg-slate-900": "#0f172a",
  "bg-slate-950": "#020617",
  "bg-red-500": "#ef4444",
  "bg-red-600": "#dc2626",
  "bg-red-700": "#b91c1c",
  "bg-blue-500": "#3b82f6",
  "bg-blue-600": "#2563eb",
  "bg-emerald-500": "#10b981",
  "bg-emerald-600": "#059669",
  "bg-amber-500": "#f59e0b",
  "bg-amber-600": "#d97706",
};

/**
 * Convierte cualquier color CSS (hex, rgb, Tailwind) a formato rgba con opacidad controlada
 */
export function hexToRgba(color, alpha = 1) {
  if (!color || color === "transparent" || color === "bg-transparent") {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  let c = String(color).trim().toLowerCase();
  if (TAILWIND_COLORS[c]) {
    c = TAILWIND_COLORS[c];
  }
  if (c === "white" || c === "#fff" || c === "#ffffff") return `rgba(255, 255, 255, ${alpha})`;
  if (c === "black" || c === "#000" || c === "#000000") return `rgba(0, 0, 0, ${alpha})`;

  if (c.startsWith("#")) {
    let hex = c.slice(1);
    if (hex.length === 3) {
      hex = hex.split("").map((x) => x + x).join("");
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  if (c.startsWith("rgb")) {
    const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
    }
  }
  return `rgba(255, 255, 255, ${alpha})`;
}

/**
 * Resuelve el color de fondo exacto del borde de una sección para que los separadores
 * sean recortes y difuminados 100% directos entre las dos secciones, sin máscaras ni colores de relleno adicionales.
 */
export function getSectionBgColor(section, isDarkTheme = false, edge = "any", viewport = "desktop") {
  if (!section) return isDarkTheme ? "#09090b" : "#ffffff";
  const style = section.style || {};
  const viewports = section.viewports || {};
  const vp = viewport === "mobile" ? (viewports.mobile || {}) : (viewports.desktop || {});

  // 1. Secciones de marcas / marquee / huella de jaguar
  if (
    section.type === "brands" ||
    section.type === "brand_marquee" ||
    section.id === "sec_brand_marquee_canonical" ||
    section.type === "jaguar_paw" ||
    section.variant === "jaguar-paw" ||
    section.id === "sec_jaguar_paw_canonical"
  ) {
    const rawBg = vp.backgroundColor || style.backgroundColor;
    if (rawBg && rawBg !== "transparent" && rawBg !== "bg-transparent") {
      let resolved = rawBg;
      if (rawBg.startsWith("bg-[")) {
        const m = rawBg.match(/bg-\[(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))\]/);
        if (m) resolved = m[1];
      } else if (TAILWIND_COLORS[rawBg]) {
        resolved = TAILWIND_COLORS[rawBg];
      }
      if (!isDarkTheme && (isDarkColor(resolved, true) || resolved === "#060A14")) {
        return "#ffffff";
      }
      return resolved;
    }
    return isDarkTheme ? "#060A14" : "#ffffff";
  }

  // 2. Si la sección tiene una imagen o GIF de fondo
  const hasBgImg = Boolean(
    (style.backgroundType === "image" || style.backgroundType === "gif") &&
    (style.backgroundImage || section.backgroundImage)
  );
  if (hasBgImg) {
    if (style.isDarkBackground === true || style.backgroundOverlay === "dark" || style.backgroundOverlay === "oscurecer") {
      return isDarkTheme ? "#050608" : "#18181b";
    }
    if (style.isDarkBackground === false || style.backgroundOverlay === "light" || style.backgroundOverlay === "aclarar") {
      return isDarkTheme ? "#18181b" : "#ffffff";
    }
    // Si la imagen está en un banner y la tienda está en tema claro (como la foto de la pantera con fondo blanco),
    // el color visual que se une con la siguiente sección es blanco puro.
    return isDarkTheme ? "#09090b" : "#ffffff";
  }

  // 3. Gradientes: sensible al borde de unión
  if (style.backgroundType === "gradient") {
    if (edge === "bottom") {
      return style.gradientTo || style.gradientFrom || (isDarkTheme ? "#090d16" : "#0f172a");
    }
    if (edge === "top") {
      return style.gradientFrom || style.gradientTo || (isDarkTheme ? "#090d16" : "#0f172a");
    }
    return style.gradientTo || style.gradientFrom || (isDarkTheme ? "#090d16" : "#0f172a");
  }

  if (style.backgroundType === "interactive_gradient" || style.backgroundType === "interactive-gradient") {
    if (edge === "bottom") {
      return style.gradientTo || style.gradientFrom || (isDarkTheme ? "#090d16" : "#0f172a");
    }
    return style.gradientFrom || (isDarkTheme ? "#090d16" : "#0f172a");
  }

  // 4. Color directo definido en viewport o estilo para fondos sólidos o patrones
  const rawBg = vp.backgroundColor || style.backgroundColor;
  if (rawBg && rawBg !== "transparent" && rawBg !== "bg-transparent") {
    let resolved = rawBg;
    if (rawBg.startsWith("bg-[")) {
      const m = rawBg.match(/bg-\[(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))\]/);
      if (m) resolved = m[1];
    } else if (TAILWIND_COLORS[rawBg]) {
      resolved = TAILWIND_COLORS[rawBg];
    }

    if (isDarkTheme) {
      if (
        !isDarkColor(resolved, true) ||
        resolved.toLowerCase() === "#ffffff" ||
        resolved.toLowerCase() === "#fff" ||
        resolved.toLowerCase() === "white" ||
        resolved.toLowerCase() === "#fafafa" ||
        resolved.toLowerCase() === "#f5f5f5"
      ) {
        return "#09090b";
      }
    }
    return resolved;
  }

  if (section.type === "about_bento" || section.type === "bento_grid" || section.id === "about-bento-section") {
    return isDarkTheme ? "#09090b" : "#ffffff";
  }

  if (section.type === "about_split" || section.type === "text_image" || section.type === "image_text") {
    return isDarkTheme ? "#09090b" : "#ffffff";
  }

  if (section.type === "about_letter" || section.type === "letter" || section.id === "about-sec-carta") {
    return isDarkTheme ? "#09090b" : "#ffffff";
  }

  return isDarkTheme ? "#09090b" : "#ffffff";
}

/**
 * Trazados SVG canónicos de alta definición para recortes gráficos
 */
export const SHAPE_DIVIDERS = {
  waves: {
    id: "waves",
    name: "Olas",
    desc: "Ondas marinas orgánicas",
    path: "M0,32 C240,95 480,-15 720,40 C960,95 1100,10 1200,32 L1200,120 L0,120 Z",
  },
  zigzag: {
    id: "zigzag",
    name: "Zigzag",
    desc: "Dientes de sierra geométricos",
    path: "M0,15 L30,85 L60,15 L90,85 L120,15 L150,85 L180,15 L210,85 L240,15 L270,85 L300,15 L330,85 L360,15 L390,85 L420,15 L450,85 L480,15 L510,85 L540,15 L570,85 L600,15 L630,85 L660,15 L690,85 L720,15 L750,85 L780,15 L810,85 L840,15 L870,85 L900,15 L930,85 L960,15 L990,85 L1020,15 L1050,85 L1080,15 L1110,85 L1140,15 L1170,85 L1200,15 L1200,120 L0,120 Z",
  },
  curve: {
    id: "curve",
    name: "Curva",
    desc: "Arco suave envolvente",
    path: "M0,0 C300,110 900,110 1200,0 L1200,120 L0,120 Z",
  },
  slant: {
    id: "slant",
    name: "Inclinado",
    desc: "Corte diagonal dinámico",
    path: "M0,120 L1200,15 L1200,120 Z",
  },
  triangle: {
    id: "triangle",
    name: "Triángulo",
    desc: "Pico central minimalista",
    path: "M0,0 L600,100 L1200,0 L1200,120 L0,120 Z",
  },
};

/**
 * SectionDividerVisual
 * Renderiza el separador visual directo entre dos secciones tanto en modo edición como en la tienda viva.
 * REGLA FUNDAMENTAL:
 * - NO se crea ninguna máscara ni color intermedio ajeno.
 * - Es una fusión o recorte directo exclusivamente entre los colores de las dos secciones conectadas.
 * - Si es entre fondo blanco y sección con fondo rojo, se difumina o recorta estrictamente entre blanco y rojo.
 */
export default function SectionDividerVisual({
  section,
  nextSection = null,
  divider = null,
  mode = "live",
  viewport = "desktop",
  sharedData = {},
  onOpenCustomizer = null,
}) {
  const isEditMode = mode === "edit";
  const config = divider || section?.divider || section?.style?.divider;

  if (!config || !config.type || config.type === "none") {
    return null;
  }

  const isDarkTheme = Boolean(sharedData?.isDarkTheme || sharedData?.previewTheme === "dark");
  const upperBgColor = getSectionBgColor(section, isDarkTheme, "bottom", viewport);
  const lowerBgColor = getSectionBgColor(nextSection, isDarkTheme, "top", viewport);
  const isSameBg = upperBgColor.toLowerCase() === lowerBgColor.toLowerCase();
  const isFlipped = Boolean(config.flip);

  // ================= 1. DIFUMINADO DIRECTO (BLUR / FADE) =================
  if (config.type === "blur") {
    const height = config.blurHeight || 56;
    const intensity = config.blurIntensity || "harmonic";

    const hasUpperImg = Boolean(
      (section?.style?.backgroundType === "image" || section?.style?.backgroundType === "gif") &&
      (section?.style?.backgroundImage || section?.backgroundImage)
    );
    const hasLowerImg = Boolean(
      (nextSection?.style?.backgroundType === "image" || nextSection?.style?.backgroundType === "gif") &&
      (nextSection?.style?.backgroundImage || nextSection?.backgroundImage)
    );

    let gradientStyle = "";
    let marginStyle = {};

    if (isSameBg && !hasUpperImg && !hasLowerImg) {
      // Cuando ambos fondos son planos e idénticos, crear una sutil transición de profundidad elegante
      const midPoint = isDarkTheme ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.05)";
      const upperTrans = hexToRgba(upperBgColor, 0);
      gradientStyle = `linear-gradient(to bottom, ${upperTrans} 0%, ${midPoint} 50%, ${upperTrans} 100%)`;
      marginStyle = {
        marginTop: `-${Math.round(height / 2)}px`,
        marginBottom: `-${Math.round(height / 2)}px`,
      };
    } else if (isFlipped) {
      // Difuminado invertido: la sección inferior se funde hacia la superior
      const upperTrans = hexToRgba(upperBgColor, 0);
      const upperSoft1 = hexToRgba(upperBgColor, intensity === "subtle" ? 0.08 : intensity === "strong" ? 0.35 : 0.2);
      const upperSoft2 = hexToRgba(upperBgColor, intensity === "subtle" ? 0.35 : intensity === "strong" ? 0.8 : 0.65);
      gradientStyle = `linear-gradient(to top, ${upperTrans} 0%, ${upperSoft1} 25%, ${upperSoft2} 70%, ${upperBgColor} 100%)`;
      marginStyle = {
        marginBottom: `-${height}px`,
      };
    } else {
      // Difuminado normal: la sección superior se funde limpiamente hacia el color de la sección inferior
      const lowerTrans = hexToRgba(lowerBgColor, 0);
      const lowerSoft1 = hexToRgba(lowerBgColor, intensity === "subtle" ? 0.08 : intensity === "strong" ? 0.35 : 0.2);
      const lowerSoft2 = hexToRgba(lowerBgColor, intensity === "subtle" ? 0.35 : intensity === "strong" ? 0.8 : 0.65);
      gradientStyle = `linear-gradient(to bottom, ${lowerTrans} 0%, ${lowerSoft1} 25%, ${lowerSoft2} 70%, ${lowerBgColor} 100%)`;
      marginStyle = {
        marginTop: `-${height}px`,
      };
    }

    return (
      <div
        onClick={isEditMode && onOpenCustomizer ? onOpenCustomizer : undefined}
        className={`w-full relative z-20 select-none overflow-hidden block ${
          isEditMode ? "cursor-pointer group hover:ring-2 hover:ring-indigo-500/50 transition-all pointer-events-auto" : "pointer-events-none"
        }`}
        style={{
          height: `${height}px`,
          background: gradientStyle,
          ...marginStyle,
        }}
        title={isEditMode ? "Separador difuminado entre secciones" : undefined}
      />
    );
  }

  // ================= 2. LÍNEA SÓLIDA ENTRE FONDOS =================
  if (config.type === "line") {
    const thickness = config.lineThickness || 3;
    const lineWidth = config.lineWidth || "full";
    const paddingY = config.linePaddingY ?? 8;

    const defaultLineColor = isDarkTheme || isDarkColor(upperBgColor, isDarkTheme)
      ? "rgba(255, 255, 255, 0.22)"
      : "rgba(0, 0, 0, 0.16)";
    const lineColor = config.lineColor || defaultLineColor;

    let widthClass = "w-full";
    if (lineWidth === "contained") {
      widthClass = "w-[88%] max-w-5xl rounded-full";
    }

    const lineStyle = {
      height: `${thickness}px`,
      ...(lineWidth === "fade_edges"
        ? {
            background: `linear-gradient(90deg, transparent 0%, ${lineColor} 18%, ${lineColor} 82%, transparent 100%)`,
          }
        : {
            backgroundColor: lineColor,
          }),
    };

    return (
      <div
        onClick={isEditMode && onOpenCustomizer ? onOpenCustomizer : undefined}
        className={`w-full relative z-20 flex items-center justify-center select-none block -my-px ${
          isEditMode ? "cursor-pointer group hover:bg-blue-500/5 transition-all pointer-events-auto" : "pointer-events-none"
        }`}
        style={{
          paddingTop: `${paddingY}px`,
          paddingBottom: `${paddingY}px`,
          background: "transparent",
        }}
        title={isEditMode ? "Línea separadora sólida" : undefined}
      >
        <div className={`transition-all ${widthClass}`} style={lineStyle} />
      </div>
    );
  }

  // ================= 3. RECORTES GRÁFICOS DIRECTOS (OLAS, ZIGZAG, CURVA, ETC.) =================
  const shape = SHAPE_DIVIDERS[config.type] || SHAPE_DIVIDERS.waves;
  const height = config.graphicHeight || 48;

  const shapeColor = isFlipped ? upperBgColor : lowerBgColor;
  const finalShapeColor = shapeColor;
  const strokeColor = isSameBg
    ? (isDarkTheme ? "rgba(255, 255, 255, 0.22)" : "rgba(0, 0, 0, 0.16)")
    : "none";
  const strokeWidth = isSameBg ? "1.5" : "0";

  const marginStyle = isFlipped
    ? { marginBottom: `-${height}px` }
    : { marginTop: `-${height}px` };

  return (
    <div
      onClick={isEditMode && onOpenCustomizer ? onOpenCustomizer : undefined}
      className={`w-full relative z-20 select-none overflow-hidden block ${
        isEditMode ? "cursor-pointer group hover:ring-2 hover:ring-indigo-500/50 transition-all pointer-events-auto" : "pointer-events-none"
      }`}
      style={{
        height: `${height}px`,
        backgroundColor: "transparent",
        lineHeight: 0,
        fontSize: 0,
        ...marginStyle,
      }}
      title={isEditMode ? `Recorte gráfico: ${shape.name}` : undefined}
    >
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        className="w-full h-full block"
        style={{
          transform: isFlipped ? "scaleY(-1)" : "none",
        }}
      >
        <path
          d={shape.path}
          fill={finalShapeColor}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
        />
      </svg>
    </div>
  );
}
