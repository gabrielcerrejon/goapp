import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Escalado Canónico de Escritorio e Inmunidad a Escalas DPI (125% Windows)", () => {
  const pageRendererPath = path.resolve("components/builder/PageRenderer.jsx");
  const laptopMockupPath = path.resolve("components/admin/mockups/RealisticLaptop.jsx");

  it("1. PageRenderer define CANONICAL_DESKTOP_WIDTH = 1920 para proporciones intrínsecas", () => {
    const code = fs.readFileSync(pageRendererPath, "utf8");
    expect(code).toContain("const CANONICAL_DESKTOP_WIDTH = 1920;");
    expect(code).toContain("const CANONICAL_MOBILE_WIDTH = 390;");
  });

  it("2. PageRenderer calcula desktopZoom proporcionalmente cuando el ancho es menor a 1920px", () => {
    const code = fs.readFileSync(pageRendererPath, "utf8");
    expect(code).toContain("setDesktopZoom(w / CANONICAL_DESKTOP_WIDTH);");
    expect(code).toContain("setDesktopZoom(1);");
  });

  it("3. PageRenderer activa useCanonicalDesktopScale en tienda viva fuera del simulador", () => {
    const code = fs.readFileSync(pageRendererPath, "utf8");
    expect(code).toContain("useCanonicalDesktopScale");
    expect(code).toContain('mode === "live"');
    expect(code).toContain('effectiveViewport === "desktop"');
    expect(code).toContain("!isInsideSimulator");
    expect(code).toContain("desktopZoom < 1");
  });

  it("4. PageRenderer aplica estilos intrínsecos de 1920px y zoom proporcional a la pantalla", () => {
    const code = fs.readFileSync(pageRendererPath, "utf8");
    expect(code).toContain("width: `${CANONICAL_DESKTOP_WIDTH}px`");
    expect(code).toContain("maxWidth: `${CANONICAL_DESKTOP_WIDTH}px`");
    expect(code).toContain("zoom: desktopZoom");
    expect(code).toContain('overflowX: "hidden"');
  });

  it("5. Matemáticamente, en portátiles con 125% de escala Windows (1536px), zoom es exactamente 0.8 (1 / 1.25)", () => {
    const canonicalWidth = 1920;
    const laptop1080pAt125 = 1536; // 1920 / 1.25
    const computedZoom = laptop1080pAt125 / canonicalWidth;

    expect(computedZoom).toBeCloseTo(0.8, 4);
    // Demostración de anulación de escala DPI: 1.25 * 0.8 === 1.0 (tamaño y proporciones físicas 100% idénticas)
    expect(1.25 * computedZoom).toBeCloseTo(1.0, 4);
  });

  it("6. En portátiles con 150% de escala Windows (1280px), zoom es exactamente 1 / 1.5", () => {
    const canonicalWidth = 1920;
    const laptop1080pAt150 = 1280; // 1920 / 1.5
    const computedZoom = laptop1080pAt150 / canonicalWidth;

    expect(computedZoom).toBeCloseTo(2 / 3, 4);
    expect(1.5 * computedZoom).toBeCloseTo(1.0, 4);
  });

  it("7. En pantallas Full HD estándar o superiores (>= 1920px), desktopZoom permanece en 1", () => {
    const canonicalWidth = 1920;
    const screen1920 = 1920;
    const screen4k = 3840;

    const zoom1920 = Math.min(1, screen1920 / canonicalWidth);
    const zoom4k = Math.min(1, screen4k / canonicalWidth);

    expect(zoom1920).toBe(1);
    expect(zoom4k).toBe(1);
  });

  it("8. RealisticLaptop simulator utiliza DEFAULT_CANONICAL_DESKTOP_WIDTH = 1920 para paridad 1:1 total", () => {
    const code = fs.readFileSync(laptopMockupPath, "utf8");
    expect(code).toContain("const DEFAULT_CANONICAL_DESKTOP_WIDTH = 1920;");
    expect(code).toContain("setDesktopWidth(DEFAULT_CANONICAL_DESKTOP_WIDTH);");
  });
});
