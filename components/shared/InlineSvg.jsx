"use client";

import React, { useMemo } from "react";

/**
 * Universal SVG Renderer for Corux / Puro Reset
 * Supports raw SVG markup, uploaded SVG code, SVG URLs, and Data URLs.
 * Handles responsive scaling, aspect-ratio preservation, and color adaptability.
 */
export default function InlineSvg({
  svg,
  height,
  width,
  color = null,
  colorMode = "original", // 'original' | 'current' | 'orange' | 'white' | 'black'
  className = "",
  style = {},
  alt = "Gráfico SVG",
}) {
  if (!svg || typeof svg !== "string") return null;

  const trimmed = svg.trim();
  const isRawSvg = trimmed.startsWith("<svg") || trimmed.includes("<svg");

  const isResponsiveClass = className.includes("responsive-svg-size");
  const effectiveHeight = height !== undefined ? height : (isResponsiveClass ? undefined : "36px");
  const effectiveWidth = width !== undefined ? width : (isResponsiveClass ? undefined : (effectiveHeight ? "auto" : "100%"));

  const computedColor = useMemo(() => {
    if (colorMode === "orange") return "#FF5E00";
    if (colorMode === "white") return "#ffffff";
    if (colorMode === "black") return "#09090b";
    if (colorMode === "current") return "currentColor";
    return color || undefined;
  }, [colorMode, color]);

  const hasExplicitHeight = Boolean(effectiveHeight && effectiveHeight !== "100%" && effectiveHeight !== "auto");
  const hasExplicitWidth = Boolean(effectiveWidth && effectiveWidth !== "100%" && effectiveWidth !== "auto");

  // Si es una ruta externa o Data URL
  if (!isRawSvg) {
    return (
      <img
        src={trimmed}
        alt={alt}
        style={{
          height: effectiveHeight || undefined,
          maxHeight: hasExplicitHeight ? "none" : undefined,
          width: effectiveWidth || (hasExplicitHeight ? "auto" : undefined),
          maxWidth: hasExplicitWidth ? "none" : "100%",
          objectFit: "contain",
          ...style,
        }}
        className={`inline-block select-none ${className}`}
      />
    );
  }

  // Si es marcado SVG directo: asegurar que tenga viewBox para escalado vectorial libre
  let processedSvg = trimmed;
  if (!processedSvg.includes("viewBox") && (processedSvg.includes("width=") && processedSvg.includes("height="))) {
    const wMatch = processedSvg.match(/width=["']([0-9.]+)(?:px|pt|em|rem)?["']/i);
    const hMatch = processedSvg.match(/height=["']([0-9.]+)(?:px|pt|em|rem)?["']/i);
    if (wMatch && hMatch) {
      const wVal = parseFloat(wMatch[1]);
      const hVal = parseFloat(hMatch[1]);
      if (!isNaN(wVal) && !isNaN(hVal) && wVal > 0 && hVal > 0) {
        processedSvg = processedSvg.replace(/<svg\b/i, `<svg viewBox="0 0 ${wVal} ${hVal}"`);
      }
    }
  }

  // Eliminar restricciones fijas de width/height/max-width/max-height del atributo style interno del <svg>
  processedSvg = processedSvg.replace(/<svg\b([^>]*?)style=["']([^"']*)["']/i, (match, before, styleContent) => {
    const cleanedStyle = styleContent
      .replace(/(?:^|;)\s*(?:max-)?(?:width|height)\s*:[^;]+/gi, '')
      .trim();
    return cleanedStyle ? `<svg ${before} style="${cleanedStyle}"` : `<svg ${before}`;
  });

  // Eliminar width/height fijos del nodo <svg> para que CSS controle el escalado proporcional por viewBox
  processedSvg = processedSvg
    .replace(/(<svg\b[^>]*?)\s+width=["'][^"']*["']/i, '$1')
    .replace(/(<svg\b[^>]*?)\s+height=["'][^"']*["']/i, '$1');

  if (colorMode === "current") {
    // Reemplaza fills no nulos por currentColor para adaptarse dinámicamente al texto/tema
    processedSvg = processedSvg.replace(/fill="(?!none)[^"]*"/gi, 'fill="currentColor"');
  } else if (colorMode === "orange") {
    processedSvg = processedSvg.replace(/fill="(?!none)[^"]*"/gi, 'fill="#FF5E00"');
  } else if (colorMode === "white") {
    processedSvg = processedSvg.replace(/fill="(?!none)[^"]*"/gi, 'fill="#ffffff"');
  } else if (colorMode === "black") {
    processedSvg = processedSvg.replace(/fill="(?!none)[^"]*"/gi, 'fill="#09090b"');
  }

  const svgSizingClass = hasExplicitWidth
    ? "[&>svg]:w-full [&>svg]:h-full [&>svg]:max-w-none [&>svg]:max-h-none [&>svg]:object-contain"
    : "[&>svg]:h-full [&>svg]:w-auto [&>svg]:max-w-full [&>svg]:max-h-none [&>svg]:object-contain";

  return (
    <span
      className={`inline-flex items-center justify-center select-none pointer-events-auto ${svgSizingClass} ${className}`}
      style={{
        height: effectiveHeight || undefined,
        width: effectiveWidth || (hasExplicitHeight ? "auto" : undefined),
        maxHeight: "none",
        maxWidth: hasExplicitWidth ? "none" : "100%",
        display: "inline-flex",
        color: computedColor,
        ...style,
      }}
      aria-label={alt}
      role="img"
      dangerouslySetInnerHTML={{ __html: processedSvg }}
    />
  );
}
