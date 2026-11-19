/**
 * Utilidad de cálculo de contraste y luminancia de color (WCAG 2.1)
 * Permite que los textos se adapten automáticamente al color del fondo.
 */

export function getColorLuminance(colorStr) {
  if (!colorStr || typeof colorStr !== 'string') return null;
  const str = colorStr.trim().toLowerCase();
  
  if (str === 'transparent' || str === 'inherit' || str === 'initial') return null;
  if (str === '#fff' || str === '#ffffff' || str === 'white') return 1;
  if (
    str === '#000' ||
    str === '#000000' ||
    str === 'black' ||
    str === '#09090b' ||
    str === '#0a0a0a' ||
    str === '#0f172a' ||
    str === '#050608' ||
    str === '#171717' ||
    str === '#18181b'
  ) {
    return 0.05;
  }

  // Handle CSS variable with fallback, e.g. var(--main-bg, #09090b)
  const varMatch = str.match(/var\([^,]+,\s*([^)]+)\)/);
  if (varMatch) {
    return getColorLuminance(varMatch[1].trim());
  }

  if (str.startsWith('#')) {
    let hex = str.slice(1);
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length >= 6) {
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const b = parseInt(hex.substring(4, 6), 16) || 0;
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    }
  }

  const rgbMatch = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1], 10) || 0;
    const g = parseInt(rgbMatch[2], 10) || 0;
    const b = parseInt(rgbMatch[3], 10) || 0;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  // Comprobar nombres de clases comunes de Tailwind
  if (str.includes('black') || str.includes('zinc-900') || str.includes('neutral-900') || str.includes('neutral-950') || str.includes('slate-900') || str.includes('gray-900')) {
    return 0.05;
  }
  if (str.includes('white') || str.includes('zinc-50') || str.includes('neutral-50') || str.includes('slate-50') || str.includes('gray-50')) {
    return 0.95;
  }

  return null;
}

export function isDarkColor(colorStr, isDarkTheme = false) {
  if (!colorStr || typeof colorStr !== 'string') return isDarkTheme;
  const str = colorStr.trim().toLowerCase();
  if (str.includes('--main-bg') || str.includes('var(--main-bg')) {
    return isDarkTheme || str.includes('#09090b') || str.includes('#0a0a0a') || str.includes('#050608');
  }
  const lum = getColorLuminance(colorStr);
  return lum !== null ? lum < 0.5 : isDarkTheme;
}

export function getAutoTextColor(bgColor, isDarkTheme = false) {
  const lum = getColorLuminance(bgColor);
  if (lum !== null) {
    return lum < 0.5 ? '#f4f4f5' : '#09090b';
  }
  return isDarkTheme ? '#f4f4f5' : '#09090b';
}

export const THEME_SWITCH_WARNING_MESSAGE = "este color podría no verse bien en el cambio de tema claro/oscuro";
export const LIGHT_THEME_RESTRICTION_MESSAGE = "En el tema claro no se pueden poner colores muy claros a los textos.";

/**
 * Determina si un color es muy claro (blanco, blanco roto o luminancia >= 0.82).
 * En tema claro, los textos con estos colores se vuelven ilegibles contra el fondo blanco/claro.
 */
export function isVeryLightColor(colorStr) {
  if (!colorStr || typeof colorStr !== 'string') return false;
  const str = colorStr.trim().toLowerCase();
  if (
    str === '#fff' ||
    str === '#ffffff' ||
    str === 'white' ||
    str === '#fafafa' ||
    str === '#f5f5f5' ||
    str === '#f4f4f5' ||
    str === '#f8f9fa' ||
    str === '#f9fafb' ||
    str === '#f1f5f9' ||
    str === '#e5e7eb' ||
    str === '#f3f4f6'
  ) {
    return true;
  }
  const lum = getColorLuminance(colorStr);
  return lum !== null && lum >= 0.82;
}

/**
 * Determina si un color de texto fijo podría tener bajo contraste (<3:1)
 * al cambiar de tema (claro <-> oscuro).
 * - Colores oscuros (lum < 0.38) contrastan bien en tema claro pero se pierden en tema oscuro (#09090b).
 * - Colores claros (lum > 0.62) contrastan bien en tema oscuro pero se pierden en tema claro (#ffffff).
 */
export function isColorRiskyForThemeSwitch(colorStr) {
  if (!colorStr || typeof colorStr !== 'string') return false;
  const str = colorStr.trim().toLowerCase();
  if (str === 'transparent' || str === 'inherit' || str === 'initial') return false;

  const lum = getColorLuminance(str);
  if (lum === null) return false;

  return lum < 0.38 || lum > 0.62;
}

/**
 * Convierte cualquier color válido (hex 3/4/6/8 dígitos, rgb, rgba o nombres clave)
 * a un objeto numérico { r, g, b } o null si no se puede parsear.
 */
export function hexOrColorToRgb(colorStr) {
  if (!colorStr || typeof colorStr !== 'string') return null;
  const str = colorStr.trim().toLowerCase();

  if (str === 'transparent' || str === 'inherit' || str === 'initial') return null;
  if (str === '#fff' || str === '#ffffff' || str === 'white') return { r: 255, g: 255, b: 255 };
  if (str === '#000' || str === '#000000' || str === 'black') return { r: 9, g: 9, b: 11 };

  if (str.startsWith('#')) {
    let hex = str.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex.split('').map((c) => c + c).join('');
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.substring(0, 2), 16) || 0;
      const g = parseInt(hex.substring(2, 4), 16) || 0;
      const b = parseInt(hex.substring(4, 6), 16) || 0;
      return { r, g, b };
    }
  }

  const rgbMatch = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    return {
      r: parseInt(rgbMatch[1], 10) || 0,
      g: parseInt(rgbMatch[2], 10) || 0,
      b: parseInt(rgbMatch[3], 10) || 0,
    };
  }

  if (str.includes('black') || str.includes('zinc-900') || str.includes('neutral-900') || str.includes('slate-900') || str.includes('gray-900')) {
    return { r: 9, g: 9, b: 11 };
  }
  if (str.includes('white') || str.includes('zinc-50') || str.includes('neutral-50') || str.includes('slate-50') || str.includes('gray-50')) {
    return { r: 255, g: 255, b: 255 };
  }

  return null;
}

/**
 * Genera el paquete completo de variables ópticas para Liquid Glass (Stained Glass Apple HIG).
 * Soporta cualquier color de fondo y texto, manteniendo refracción, reflejo especular,
 * contraste WCAG y contrapartida automática para claro/oscuro.
 */
export function getLiquidGlassToken({ bgColor, textColor, isDarkBg = false }) {
  const rgb = hexOrColorToRgb(bgColor);

  // 1. Sin color de fondo configurado: Apple Neutral Liquid Glass estándar
  if (!rgb) {
    if (isDarkBg) {
      return {
        bg: "rgba(255, 255, 255, 0.08)",
        bgHover: "rgba(255, 255, 255, 0.16)",
        bgActive: "rgba(255, 255, 255, 0.06)",
        border: "rgba(255, 255, 255, 0.14)",
        borderHover: "rgba(255, 255, 255, 0.25)",
        color: textColor || "#f4f4f5",
        colorHover: "#ffffff",
        shadow: "0 2px 8px -1px rgba(0, 0, 0, 0.5), inset 0 1px 0 0 rgba(255, 255, 255, 0.15)",
        shadowHover: "0 4px 14px -2px rgba(0, 0, 0, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.25)",
        focus: "rgba(255, 255, 255, 0.8)",
        isDarkBtn: true,
      };
    } else {
      return {
        bg: "rgba(255, 255, 255, 0.72)",
        bgHover: "rgba(255, 255, 255, 0.88)",
        bgActive: "rgba(255, 255, 255, 0.75)",
        border: "rgba(255, 255, 255, 0.65)",
        borderHover: "rgba(255, 255, 255, 0.85)",
        color: textColor || "#171717",
        colorHover: "#000000",
        shadow: "0 2px 8px -1px rgba(0, 0, 0, 0.04), inset 0 1px 0 0 rgba(255, 255, 255, 0.9)",
        shadowHover: "0 4px 14px -2px rgba(0, 0, 0, 0.07), inset 0 1px 0 0 rgba(255, 255, 255, 0.95)",
        focus: "rgba(0, 0, 0, 0.6)",
        isDarkBtn: false,
      };
    }
  }

  const { r, g, b } = rgb;
  const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  let effectiveR = r;
  let effectiveG = g;
  let effectiveB = b;
  let effectiveLum = rawLum;

  // 2. Contrapartida para colores extremos en temas opuestos:
  // Si la sección es oscura y el botón es negro/casi negro (lum < 0.15),
  // se activa la contrapartida translúcida luminosa para no fundirse con el fondo.
  if (isDarkBg && rawLum < 0.15) {
    effectiveR = 255;
    effectiveG = 255;
    effectiveB = 255;
    effectiveLum = 1;
  }

  // 3. Resolver color de texto óptimo
  let effectiveTextColor = textColor;
  if (!effectiveTextColor) {
    if (isDarkBg) {
      effectiveTextColor = effectiveLum >= 0.75 ? "#09090b" : "#ffffff";
    } else {
      effectiveTextColor = effectiveLum < 0.55 ? "#ffffff" : "#09090b";
    }
  } else {
    const textLum = getColorLuminance(effectiveTextColor);
    if (textLum !== null) {
      const contrastDiff = Math.abs(effectiveLum - textLum);
      if (contrastDiff < 0.28) {
        effectiveTextColor = effectiveLum < 0.55 ? "#ffffff" : "#09090b";
      }
    }
  }

  const isTextDark = isDarkColor(effectiveTextColor);

  // 4. Modos de refracción óptica
  if (isDarkBg) {
    // Modo Oscuro: Stained glass luminoso con resplandor ambiental y rim highlight
    if (effectiveLum > 0.85) {
      return {
        bg: "rgba(255, 255, 255, 0.18)",
        bgHover: "rgba(255, 255, 255, 0.28)",
        bgActive: "rgba(255, 255, 255, 0.12)",
        border: "rgba(255, 255, 255, 0.28)",
        borderHover: "rgba(255, 255, 255, 0.42)",
        color: effectiveTextColor,
        colorHover: isTextDark ? "#000000" : "#ffffff",
        shadow: "0 2px 10px -1px rgba(0, 0, 0, 0.5), inset 0 1px 0 0 rgba(255, 255, 255, 0.35)",
        shadowHover: "0 4px 16px -2px rgba(0, 0, 0, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.5)",
        focus: "rgba(255, 255, 255, 0.8)",
        isDarkBtn: !isTextDark,
      };
    } else if (effectiveLum < 0.25) {
      return {
        bg: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.65)`,
        bgHover: `rgba(${Math.min(255, effectiveR + 25)}, ${Math.min(255, effectiveG + 25)}, ${Math.min(255, effectiveB + 25)}, 0.78)`,
        bgActive: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.55)`,
        border: "rgba(255, 255, 255, 0.18)",
        borderHover: "rgba(255, 255, 255, 0.30)",
        color: effectiveTextColor,
        colorHover: "#ffffff",
        shadow: "0 2px 10px -1px rgba(0, 0, 0, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.2)",
        shadowHover: "0 4px 16px -2px rgba(0, 0, 0, 0.75), inset 0 1px 0 0 rgba(255, 255, 255, 0.3)",
        focus: "rgba(255, 255, 255, 0.8)",
        isDarkBtn: true,
      };
    } else {
      return {
        bg: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.52)`,
        bgHover: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.66)`,
        bgActive: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.42)`,
        border: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.65)`,
        borderHover: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.85)`,
        color: effectiveTextColor,
        colorHover: isTextDark ? "#000000" : "#ffffff",
        shadow: `0 3px 14px -1px rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.45), inset 0 1px 0 0 rgba(255, 255, 255, 0.35)`,
        shadowHover: `0 5px 20px -2px rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.5)`,
        focus: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.8)`,
        isDarkBtn: !isTextDark,
      };
    }
  } else {
    // Modo Claro: Stained glass cristalino con reflejo especular superior
    if (effectiveLum > 0.85) {
      return {
        bg: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.75)`,
        bgHover: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.90)`,
        bgActive: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.78)`,
        border: "rgba(0, 0, 0, 0.08)",
        borderHover: "rgba(0, 0, 0, 0.16)",
        color: effectiveTextColor,
        colorHover: "#000000",
        shadow: "0 2px 8px -1px rgba(0, 0, 0, 0.05), inset 0 1px 0 0 rgba(255, 255, 255, 0.95)",
        shadowHover: "0 4px 14px -2px rgba(0, 0, 0, 0.08), inset 0 1px 0 0 rgba(255, 255, 255, 1)",
        focus: "rgba(0, 0, 0, 0.6)",
        isDarkBtn: false,
      };
    } else if (effectiveLum < 0.25) {
      return {
        bg: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.82)`,
        bgHover: `rgba(${Math.min(255, effectiveR + 25)}, ${Math.min(255, effectiveG + 25)}, ${Math.min(255, effectiveB + 25)}, 0.92)`,
        bgActive: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.75)`,
        border: "rgba(255, 255, 255, 0.18)",
        borderHover: "rgba(255, 255, 255, 0.30)",
        color: effectiveTextColor,
        colorHover: "#ffffff",
        shadow: "0 2px 8px -1px rgba(0, 0, 0, 0.2), inset 0 1px 0 0 rgba(255, 255, 255, 0.25)",
        shadowHover: "0 4px 14px -2px rgba(0, 0, 0, 0.28), inset 0 1px 0 0 rgba(255, 255, 255, 0.35)",
        focus: "rgba(0, 0, 0, 0.6)",
        isDarkBtn: true,
      };
    } else {
      return {
        bg: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.72)`,
        bgHover: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.86)`,
        bgActive: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.66)`,
        border: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.50)`,
        borderHover: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.70)`,
        color: effectiveTextColor,
        colorHover: isTextDark ? "#000000" : "#ffffff",
        shadow: `0 3px 12px -1px rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.30), inset 0 1px 0 0 rgba(255, 255, 255, 0.55)`,
        shadowHover: `0 5px 16px -2px rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.42), inset 0 1px 0 0 rgba(255, 255, 255, 0.75)`,
        focus: `rgba(${effectiveR}, ${effectiveG}, ${effectiveB}, 0.8)`,
        isDarkBtn: !isTextDark,
      };
    }
  }
}

