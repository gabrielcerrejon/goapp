import { describe, it, expect } from "vitest";
import {
  normalizeElement,
  buildIsolatedElementUpdate,
  resolveViewportTypography,
  HEADING_SCALE_DESKTOP,
  HEADING_SCALE_MOBILE,
  PARAGRAPH_SCALE_DESKTOP,
  PARAGRAPH_SCALE_MOBILE,
} from "@/lib/builder/viewport";
import {
  buildTextGlowShadow,
  DEFAULT_TEXT_GLOW,
  hexOrColorToRgba,
  getRelativeLuminance,
  getContrastRatio,
  isContrastSufficient,
  resolveFontOverrides,
} from "@/lib/editor/textStyle";

describe("1. Tamaño de letra independiente Móvil y Ordenador (Dual Viewport)", () => {
  it("normaliza elementos preservando tamaños independientes para desktop y móvil", () => {
    const rawElement = {
      id: "heading_1",
      type: "heading",
      content: { text: "Título Hero" },
      style: {
        size: "lg",
        customFontSize: "56px",
        mobileCustomFontSize: "28px",
        offsetX: 10,
        offsetY: 20,
      },
    };

    const normalized = normalizeElement(rawElement);
    expect(normalized.viewports.desktop.fontSize).toBe("56px");
    expect(normalized.viewports.mobile.fontSize).toBe("28px");
    expect(normalized.viewports.desktop.x).toBe(10);
    expect(normalized.viewports.desktop.y).toBe(20);
  });

  it("si no hay valor móvil específico, mantiene el comportamiento estándar responsivo ('como hoy')", () => {
    const rawElement = {
      id: "heading_legacy",
      type: "heading",
      content: { text: "Título Sin Móvil" },
      style: {
        size: "md",
        customFontSize: "42px",
      },
    };

    const normalized = normalizeElement(rawElement);
    // Móvil no tiene customFontSize, por lo que hereda el preset estándar móvil
    expect(normalized.viewports.desktop.fontSize).toBe("42px");
    expect(normalized.viewports.mobile.fontSize).toBe("");

    // Resolución tipográfica móvil usa la escala estándar de heading md
    const resolvedMobile = resolveViewportTypography(
      "heading",
      normalized.viewports.mobile,
      normalized.viewports.mobile.size,
      true
    );
    expect(resolvedMobile.fontSize).toBe(HEADING_SCALE_MOBILE.md.fontSize); // 24px
  });

  it("editar el tamaño en móvil con buildIsolatedElementUpdate no altera el escritorio en un solo píxel", () => {
    const element = {
      id: "para_1",
      type: "paragraph",
      content: { text: "Párrafo de prueba" },
      style: { customFontSize: "20px" },
      viewports: {
        desktop: { fontSize: "20px", size: "lg", x: 5, y: 10 },
        mobile: { fontSize: "", size: "md", x: 0, y: 5 },
      },
    };

    const updated = buildIsolatedElementUpdate(element, "mobile", {
      fontSize: "14px",
    });

    // Móvil debe haberse actualizado
    expect(updated.viewports.mobile.fontSize).toBe("14px");
    expect(updated.style.mobileCustomFontSize).toBe("14px");

    // Escritorio permanece intacto
    expect(updated.viewports.desktop.fontSize).toBe("20px");
    expect(updated.style.customFontSize).toBe("20px");
    expect(updated.viewports.desktop.x).toBe(5);
    expect(updated.viewports.desktop.y).toBe(10);
  });

  it("editar el tamaño en escritorio no altera el tamaño específico de móvil", () => {
    const element = {
      id: "head_2",
      type: "heading",
      content: { text: "Título Dual" },
      viewports: {
        desktop: { fontSize: "40px", size: "md" },
        mobile: { fontSize: "22px", size: "sm" },
      },
    };

    const updated = buildIsolatedElementUpdate(element, "desktop", {
      fontSize: "64px",
    });

    expect(updated.viewports.desktop.fontSize).toBe("64px");
    expect(updated.style.customFontSize).toBe("64px");
    expect(updated.viewports.mobile.fontSize).toBe("22px");
  });

  it("formato x/y y geometrías se preservan exactamente sin mutación al cambiar tipografía", () => {
    const element = {
      id: "btn_1",
      type: "button",
      content: { text: "Comprar" },
      style: { offsetX: 35, offsetY: 70, mobileOffsetX: 10, mobileOffsetY: 15 },
      viewports: {
        desktop: { x: 35, y: 70, fontSize: "16px" },
        mobile: { x: 10, y: 15, fontSize: "12px" },
      },
    };

    const updated = buildIsolatedElementUpdate(element, "mobile", {
      fontSize: "13px",
    });

    expect(updated.viewports.mobile.x).toBe(10);
    expect(updated.viewports.mobile.y).toBe(15);
    expect(updated.viewports.desktop.x).toBe(35);
    expect(updated.viewports.desktop.y).toBe(70);
  });
});

describe("2. Resplandor de texto (Text Glow / Halo Luminoso)", () => {
  it("si está inactivo o es nulo, devuelve cadena vacía (sin sombra ni efecto)", () => {
    expect(buildTextGlowShadow(null)).toBe("");
    expect(buildTextGlowShadow(undefined)).toBe("");
    expect(buildTextGlowShadow({ active: false, color: "#ffffff", radius: 12, opacity: 0.8 })).toBe("");
    expect(buildTextGlowShadow(DEFAULT_TEXT_GLOW)).toBe("");
  });

  it("genera text-shadow multicapa continuo cuando está activo", () => {
    const glowConfig = {
      active: true,
      color: "#38bdf8",
      radius: 16,
      opacity: 0.8,
    };

    const shadow = buildTextGlowShadow(glowConfig);
    expect(shadow).toBeTruthy();

    // Debe contener 4 capas de text-shadow (cada capa empieza por '0 0 ')
    const layers = shadow.split(/,\s*(?=0\s+0)/);
    expect(layers.length).toBe(4);

    // Debe contener el color convertido a rgba
    expect(shadow).toContain("rgba(56, 189, 248");

    // ESTRICTAMENTE NO debe usar filter blur
    expect(shadow).not.toContain("filter");
    expect(shadow).not.toContain("blur(");
  });

  it("convierte colores hexadecimales cortos (#fff), largos (#60a5fa) y rgba correctamente", () => {
    expect(hexOrColorToRgba("#fff", 0.5)).toBe("rgba(255, 255, 255, 0.5)");
    expect(hexOrColorToRgba("#000000", 1)).toBe("rgba(0, 0, 0, 1)");
    expect(hexOrColorToRgba("rgba(100, 150, 200, 0.2)", 0.9)).toBe("rgba(100, 150, 200, 0.9)");
  });

  it("permite guardar y aislar el resplandor por viewport", () => {
    const element = {
      id: "text_glow_1",
      type: "heading",
      content: { text: "Neón Especial" },
      style: {
        textGlow: { active: true, color: "#fbbf24", radius: 10, opacity: 0.7 },
      },
      viewports: {
        desktop: { textGlow: { active: true, color: "#fbbf24", radius: 10, opacity: 0.7 } },
        mobile: { textGlow: { active: false, color: "#ffffff", radius: 8, opacity: 0.5 } },
      },
    };

    // Actualizar glow solo en móvil
    const updated = buildIsolatedElementUpdate(element, "mobile", {
      textGlow: { active: true, color: "#34d399", radius: 14, opacity: 0.9 },
    });

    expect(updated.viewports.mobile.textGlow.color).toBe("#34d399");
    expect(updated.viewports.mobile.textGlow.radius).toBe(14);
    expect(updated.style.mobileTextGlow.color).toBe("#34d399");

    // Escritorio conserva su resplandor dorado intacto
    expect(updated.viewports.desktop.textGlow.color).toBe("#fbbf24");
    expect(updated.style.textGlow.color).toBe("#fbbf24");
  });

  it("funciona en combinación con negrita, cursiva y fuentes personalizadas", () => {
    const style = {
      fontFamily: "pf:exo-2",
      fontWeight: "font-bold",
      fontStyle: "italic",
      textGlow: { active: true, color: "#a78bfa", radius: 12, opacity: 0.8 },
    };

    const fontOverrides = resolveFontOverrides(style);
    const shadow = buildTextGlowShadow(style.textGlow);

    expect(fontOverrides.fontWeight).toBe(700);
    expect(fontOverrides.fontStyle).toBe("italic");
    expect(fontOverrides.fontFamily).toContain("Exo 2");
    expect(shadow).toContain("rgba(167, 139, 250");
  });
});

describe("3. Accesibilidad y contraste (WCAG 2.1)", () => {
  it("calcula luminancia relativa de colores estándar", () => {
    expect(getRelativeLuminance("#ffffff")).toBeCloseTo(1, 2);
    expect(getRelativeLuminance("#000000")).toBeCloseTo(0, 2);
  });

  it("detecta contrastes altos y bajos correctamente", () => {
    // Blanco sobre negro: contraste máximo (~21:1)
    const highContrast = getContrastRatio("#ffffff", "#000000");
    expect(highContrast).toBeGreaterThan(15);
    expect(isContrastSufficient("#ffffff", "#000000", false)).toBe(true);

    // Gris claro sobre blanco: contraste insuficiente
    const lowContrast = getContrastRatio("#e5e7eb", "#ffffff");
    expect(lowContrast).toBeLessThan(2.0);
    expect(isContrastSufficient("#e5e7eb", "#ffffff", false)).toBe(false);

    // Texto grande permite ratio >= 3.0:1
    const headingSufficient = isContrastSufficient("#6b7280", "#ffffff", true);
    expect(headingSufficient).toBe(true);
  });
});

describe("4. Retrocompatibilidad", () => {
  it("elementos existentes sin textGlow no alteran su apariencia visual", () => {
    const legacyElement = {
      id: "legacy_el",
      type: "paragraph",
      content: { text: "Texto histórico" },
      style: { color: "#111827" },
    };

    const normalized = normalizeElement(legacyElement);
    expect(normalized.viewports.desktop.textGlow).toBeNull();
    expect(normalized.viewports.mobile.textGlow).toBeNull();
    expect(buildTextGlowShadow(normalized.viewports.desktop.textGlow)).toBe("");
  });

  it("Inspector.jsx no contiene referencias rotas a isDarkBg", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const inspectorContent = fs.readFileSync(path.resolve(process.cwd(), "components/admin/Inspector.jsx"), "utf-8");
    expect(inspectorContent.includes("isDarkBg")).toBe(false);
  });
});
