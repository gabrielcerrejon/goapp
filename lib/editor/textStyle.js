/**
 * lib/editor/textStyle.js
 * Fuente, negrita y cursiva de los TEXTOS EDITABLES (no de la interfaz del editor).
 *
 * Modelo de datos (junto a cada texto, en element.style):
 *  - fontFamily: clase Tailwind de las 3 básicas ("font-sans" | "font-serif" | "font-mono")
 *                o id de fuente de design.md ("pf:space-grotesk"), generada en config/fonts.generated.json.
 *  - fontWeight: "font-normal" | "font-bold" (clases ya usadas por el proyecto).
 *  - fontStyle:  "italic" | "normal".
 * Sin estos campos el texto se ve exactamente como antes (fuente minimalista por defecto).
 */
import generated from '@/config/fonts.generated.json';
import { getFont, loadFont, getFontCssFamily } from '@/src/fonts/registry';

export const PROJECT_FONTS = Array.isArray(generated?.fonts) ? generated.fonts : [];
export const PROJECT_FONTS_HREF = generated?.googleFontsHref || '';

const BOLD_CLASSES = new Set(['font-semibold', 'font-bold', 'font-extrabold', 'font-black']);
const SAFE_FALLBACK = "'Inter', sans-serif";

export function isVariableFont(fontFamily) {
  if (typeof fontFamily !== 'string') return false;
  const reg = getFont(fontFamily);
  return Boolean(reg?.variable);
}

export function getProjectFont(fontFamily) {
  if (typeof fontFamily !== 'string') return null;
  if (fontFamily.startsWith('pf:')) {
    return PROJECT_FONTS.find((f) => f.id === fontFamily) || null;
  }
  const reg = getFont(fontFamily);
  if (reg) {
    return {
      id: reg.id,
      label: reg.name,
      family: reg.name,
      css: getFontCssFamily(reg),
      hasBold: reg.weights?.includes(700) || reg.variable || false,
      hasItalic: true,
    };
  }
  return null;
}

/** Tipo -> peso/cursiva que el renderer ya aplicaba antes de este cambio. */
function baseDefaults(type, style = {}) {
  const typo = String(style.typography || '');
  switch (type) {
    case 'heading':
      return {
        weight: typo.includes('font-bold') ? 'font-bold' : typo.includes('font-semibold') ? 'font-semibold' : 'font-extrabold',
        italic: typo.includes('italic'),
      };
    case 'quote':
      return { weight: 'font-normal', italic: true };
    case 'button':
    case 'badge':
      return { weight: 'font-semibold', italic: false };
    default:
      return {
        weight: typo.includes('font-medium') ? 'font-medium' : typo.includes('font-light') ? 'font-light' : 'font-normal',
        italic: typo.includes('italic'),
      };
  }
}

export function isBoldActive(style = {}, type = 'text') {
  const weight = style.fontWeight || baseDefaults(type, style).weight;
  return BOLD_CLASSES.has(weight);
}

export function isItalicActive(style = {}, type = 'text') {
  if (style.fontStyle === 'italic') return true;
  if (style.fontStyle === 'normal') return false;
  return baseDefaults(type, style).italic;
}

export function toggleBold(style = {}, type = 'text') {
  return { ...style, fontWeight: isBoldActive(style, type) ? 'font-normal' : 'font-bold' };
}

export function toggleItalic(style = {}, type = 'text') {
  return { ...style, fontStyle: isItalicActive(style, type) ? 'normal' : 'italic' };
}

/**
 * Estilos en línea SOLO si el usuario eligió algo (campos explícitos).
 * Textos antiguos (sin campos) -> {} -> se ven igual que hoy.
 * Fuente de design.md que no existe/no carga -> fallback seguro (Inter), nunca rompe.
 */
export function resolveFontOverrides(style = {}) {
  const out = {};
  if (typeof style.fontFamily === 'string') {
    if (style.fontFamily.startsWith('pf:')) {
      out.fontFamily = getProjectFont(style.fontFamily)?.css || SAFE_FALLBACK;
    } else {
      const regFont = getFont(style.fontFamily);
      if (regFont) {
        out.fontFamily = getFontCssFamily(regFont);
        if (typeof window !== 'undefined') {
          loadFont(regFont.id);
        }
      }
    }
  }
  if (style.fontWeight === 'font-bold') out.fontWeight = 700;
  else if (style.fontWeight === 'font-normal') out.fontWeight = 400;
  if (style.fontStyle === 'italic' || style.fontStyle === 'normal') out.fontStyle = style.fontStyle;
  return out;
}

/** Clase de fuente para el className: vacía si es una fuente personalizada (va en línea). */
export function resolveFontClass(style = {}) {
  const ff = style.fontFamily || '';
  if (typeof ff === 'string' && (ff.startsWith('pf:') || getFont(ff))) {
    return '';
  }
  return ff;
}

/** Ctrl/Cmd+B e Ctrl/Cmd+I en un texto editable. Devuelve el nuevo style o null. */
export function handleFormatShortcut(event, style, type) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  const key = String(event.key || '').toLowerCase();
  if (key === 'b') return toggleBold(style, type);
  if (key === 'i') return toggleItalic(style, type);
  return null;
}

/** Configuración por defecto de resplandor de texto (Text Glow) */
export const DEFAULT_TEXT_GLOW = {
  active: false,
  color: "#ffffff",
  radius: 12,
  opacity: 0.8,
};

/** Paleta de presets luminosos listos para usar */
export const GLOW_COLOR_PRESETS = [
  { label: "Blanco", color: "#ffffff" },
  { label: "Cyan Neón", color: "#38bdf8" },
  { label: "Dorado Cálido", color: "#fbbf24" },
  { label: "Esmeralda", color: "#34d399" },
  { label: "Rosa Neón", color: "#f472b6" },
  { label: "Violeta Eléctrico", color: "#a78bfa" },
  { label: "Naranja Fuego", color: "#fb923c" },
  { label: "Azul Cobalto", color: "#60a5fa" },
];

/** Convierte hex o color CSS a rgba con alfa especificado */
export function hexOrColorToRgba(color, alpha = 1) {
  if (!color || typeof color !== "string") return `rgba(255, 255, 255, ${alpha})`;
  const trimmed = color.trim();
  const safeAlpha = Math.max(0, Math.min(1, Number(alpha) ?? 1));

  if (trimmed.startsWith("rgba(")) {
    return trimmed.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, `rgba($1,$2,$3, ${safeAlpha})`);
  }
  if (trimmed.startsWith("rgb(")) {
    return trimmed.replace(/rgb\(([^,]+),([^,]+),([^,]+)\)/, `rgba($1,$2,$3, ${safeAlpha})`);
  }

  let hex = trimmed.replace("#", "");
  if (hex.length === 3) {
    hex = hex.split("").map((c) => c + c).join("");
  }
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
    }
  }

  return trimmed;
}

/**
 * Genera un halo luminoso multicapa de alto impacto visual mediante text-shadow continuo.
 * ESTRICTAMENTE NO usa `filter: blur`, garantizando que el glifo de las letras permanezca 100% nítido
 * y no se altere la posición ni la altura del contenedor en un solo píxel (medición <= 1px).
 */
export function buildTextGlowShadow(glow) {
  if (!glow || typeof glow !== "object" || !glow.active) return "";
  const color = glow.color || "#ffffff";
  const radius = Math.max(1, Math.min(60, Number(glow.radius ?? 12)));
  const opacity = Math.max(0.05, Math.min(1, Number(glow.opacity ?? 0.8)));

  const rgbaCore = hexOrColorToRgba(color, Math.min(1, opacity * 1.25));
  const rgbaMid = hexOrColorToRgba(color, opacity);
  const rgbaAmbient = hexOrColorToRgba(color, opacity * 0.75);
  const rgbaOuter = hexOrColorToRgba(color, opacity * 0.45);

  const r1 = Math.max(1, Math.round(radius * 0.25));
  const r2 = Math.max(2, Math.round(radius * 0.5));
  const r3 = Math.max(4, Math.round(radius));
  const r4 = Math.max(6, Math.round(radius * 1.6));

  return `0 0 ${r1}px ${rgbaCore}, 0 0 ${r2}px ${rgbaMid}, 0 0 ${r3}px ${rgbaAmbient}, 0 0 ${r4}px ${rgbaOuter}`;
}

/**
 * Calcula la luminancia relativa según estándar WCAG 2.1 (0 a 1).
 */
export function getRelativeLuminance(color) {
  if (!color || typeof color !== "string") return 1;
  const c = color.trim().toLowerCase();
  if (c === "transparent" || c === "currentcolor" || c === "inherit") return null;

  let r = 255, g = 255, b = 255;
  if (c.startsWith("#")) {
    let hex = c.replace("#", "");
    if (hex.length === 3) hex = hex.split("").map((x) => x + x).join("");
    if (hex.length === 6) {
      r = parseInt(hex.slice(0, 2), 16) || 0;
      g = parseInt(hex.slice(2, 4), 16) || 0;
      b = parseInt(hex.slice(4, 6), 16) || 0;
    }
  } else if (c.startsWith("rgb")) {
    const match = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      r = parseInt(match[1], 10);
      g = parseInt(match[2], 10);
      b = parseInt(match[3], 10);
    }
  } else {
    if (c === "white") return 1;
    if (c === "black") return 0;
  }

  const srgb = [r, g, b].map((val) => {
    const s = val / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });

  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

/**
 * Ratio de contraste WCAG 2.1 entre 1:1 y 21:1.
 */
export function getContrastRatio(foreground, background) {
  const lum1 = getRelativeLuminance(foreground);
  const lum2 = getRelativeLuminance(background);
  if (lum1 === null || lum2 === null) return 21;
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Determina si el contraste cumple con las pautas de accesibilidad WCAG AA.
 */
export function isContrastSufficient(foreground, background, isLargeText = false) {
  const ratio = getContrastRatio(foreground, background);
  const threshold = isLargeText ? 3.0 : 4.5;
  return ratio >= threshold;
}
