import { describe, it, expect } from "vitest";
import { parsePosition, formatPosition } from "@/components/admin/BackgroundImagePositioner";
import { normalizeSection, normalizeElement, buildIsolatedElementUpdate } from "@/lib/builder/viewport";

describe("BackgroundImagePositioner - Desincronización Total Móvil vs PC", () => {
  it("parsePosition parsea valores estándar y porcentuales correctamente", () => {
    expect(parsePosition("center")).toEqual({ x: 50, y: 50 });
    expect(parsePosition("top")).toEqual({ x: 50, y: 0 });
    expect(parsePosition("bottom")).toEqual({ x: 50, y: 100 });
    expect(parsePosition("left")).toEqual({ x: 0, y: 50 });
    expect(parsePosition("right")).toEqual({ x: 100, y: 50 });
    expect(parsePosition("top left")).toEqual({ x: 0, y: 0 });
    expect(parsePosition("bottom right")).toEqual({ x: 100, y: 100 });
    expect(parsePosition("25% 75%")).toEqual({ x: 25, y: 75 });
    expect(parsePosition("30 80")).toEqual({ x: 30, y: 80 });
    expect(parsePosition(null)).toEqual({ x: 50, y: 50 });
    expect(parsePosition(undefined)).toEqual({ x: 50, y: 50 });
    expect(parsePosition("invalid")).toEqual({ x: 50, y: 50 });
  });

  it("formatPosition formatea coordenadas numéricas acotadas entre 0 y 100", () => {
    expect(formatPosition(50, 50)).toBe("50% 50%");
    expect(formatPosition(0, 100)).toBe("0% 100%");
    expect(formatPosition(-10, 150)).toBe("0% 100%");
    expect(formatPosition(25.4, 74.6)).toBe("25% 75%");
  });

  it("normalizeSection mantiene la posición de móvil y PC completamente desincronizadas", () => {
    const rawSection = {
      id: "sec_hero",
      type: "hero",
      style: {
        backgroundType: "image",
        backgroundImage: "https://example.com/banner.jpg",
        backgroundPositionDesktop: "20% 30%",
        backgroundPositionMobile: "80% 90%",
      },
    };

    const normalized = normalizeSection(rawSection);

    // Desktop debe tener exactamente 20% 30%
    expect(normalized.viewports.desktop.backgroundPosition).toBe("20% 30%");
    expect(normalized.style.backgroundPositionDesktop).toBe("20% 30%");

    // Mobile debe tener exactamente 80% 90%
    expect(normalized.viewports.mobile.backgroundPosition).toBe("80% 90%");
    expect(normalized.style.backgroundPositionMobile).toBe("80% 90%");

    // Verificar que móvil NO se contamina con el valor de PC si móvil no estaba definido
    const sectionWithoutMobile = {
      id: "sec_hero_pc_only",
      type: "hero",
      style: {
        backgroundType: "image",
        backgroundImage: "https://example.com/banner.jpg",
        backgroundPositionDesktop: "15% 25%",
        backgroundPosition: "15% 25%",
      },
    };

    const normalizedPcOnly = normalizeSection(sectionWithoutMobile);
    expect(normalizedPcOnly.viewports.desktop.backgroundPosition).toBe("15% 25%");
    // Móvil debe ser 50% 50% por defecto y NO heredar el 15% 25% de PC
    expect(normalizedPcOnly.viewports.mobile.backgroundPosition).toBe("50% 50%");
    expect(normalizedPcOnly.style.backgroundPositionMobile).toBe("50% 50%");
  });

  it("normalizeElement para elementos de imagen mantiene posiciones de PC y Móvil desincronizadas", () => {
    const rawElement = {
      id: "el_img_1",
      type: "image",
      content: {
        src: "https://example.com/photo.jpg",
      },
      style: {
        backgroundPositionDesktop: "10% 20%",
        backgroundPositionMobile: "70% 80%",
      },
    };

    const normalized = normalizeElement(rawElement);

    expect(normalized.viewports.desktop.objectPosition).toBe("10% 20%");
    expect(normalized.viewports.mobile.objectPosition).toBe("70% 80%");
    expect(normalized.style.backgroundPositionDesktop).toBe("10% 20%");
    expect(normalized.style.backgroundPositionMobile).toBe("70% 80%");

    // Si móvil no tiene posición, debe ser 50% 50% y NO heredar de desktop
    const elementPcOnly = {
      id: "el_img_2",
      type: "image",
      content: {
        src: "https://example.com/photo2.jpg",
      },
      style: {
        backgroundPositionDesktop: "0% 0%",
        objectPosition: "0% 0%",
      },
    };

    const normalizedPcOnly = normalizeElement(elementPcOnly);
    expect(normalizedPcOnly.viewports.desktop.objectPosition).toBe("0% 0%");
    expect(normalizedPcOnly.viewports.mobile.objectPosition).toBe("50% 50%");
  });

  it("buildIsolatedElementUpdate aísla las actualizaciones de encuadre entre móvil y escritorio", () => {
    const initialElement = {
      id: "el_img_iso",
      type: "image",
      content: { src: "https://example.com/img.jpg" },
      viewports: {
        desktop: { objectPosition: "20% 20%" },
        mobile: { objectPosition: "80% 80%" },
      },
    };

    // Actualizar sólo en Móvil
    const updatedMobile = buildIsolatedElementUpdate(initialElement, "mobile", {
      objectPosition: "35% 65%",
    });

    expect(updatedMobile.viewports.mobile.objectPosition).toBe("35% 65%");
    expect(updatedMobile.style.objectPositionMobile).toBe("35% 65%");
    // Escritorio permanece intacto
    expect(updatedMobile.viewports.desktop.objectPosition).toBe("20% 20%");

    // Actualizar sólo en Escritorio
    const updatedDesktop = buildIsolatedElementUpdate(initialElement, "desktop", {
      objectPosition: "5% 95%",
    });

    expect(updatedDesktop.viewports.desktop.objectPosition).toBe("5% 95%");
    expect(updatedDesktop.style.objectPositionDesktop).toBe("5% 95%");
    // Móvil permanece intacto
    expect(updatedDesktop.viewports.mobile.objectPosition).toBe("80% 80%");
  });
});
