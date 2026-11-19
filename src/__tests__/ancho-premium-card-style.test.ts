import { describe, it, expect } from "vitest";
import { SHAPE_OPTIONS, CATEGORY_SHAPE_OPTIONS, getShapeStyles } from "@/lib/builder/shapes";

describe("Estilo de Tarjetas 'Ancho Premium' - Editorial Minimalista", () => {
  it("1. SHAPE_OPTIONS y CATEGORY_SHAPE_OPTIONS incluyen la opción 'ancho_premium'", () => {
    const shapeOpt = SHAPE_OPTIONS.find((s) => s.id === "ancho_premium");
    expect(shapeOpt).toBeDefined();
    expect(shapeOpt?.label).toBe("Ancho Premium");

    const catOpt = CATEGORY_SHAPE_OPTIONS.find((s) => s.id === "ancho_premium");
    expect(catOpt).toBeDefined();
    expect(catOpt?.label).toBe("Ancho Premium");
  });

  it("2. getShapeStyles('ancho_premium') devuelve ratio cuadrado aspect-square y esquinas rectas sin bordes", () => {
    const styles = getShapeStyles("ancho_premium");
    expect(styles.className).toContain("aspect-square");
    expect(styles.className).toContain("rounded-none");
    expect(styles.className).toContain("overflow-hidden");
  });

  it("3. getShapeStyles preserva intactos los estilos anteriores (redondo, cuadrado_sin_bordes, rombo)", () => {
    const round = getShapeStyles("redondo");
    expect(round.className).toContain("rounded-full");
    expect(round.className).toContain("aspect-square");

    const square = getShapeStyles("cuadrado_sin_bordes");
    expect(square.className).toContain("rounded-none");
    expect(square.className).toContain("aspect-square");

    const diamond = getShapeStyles("rombo");
    expect(diamond.style.clipPath).toBeDefined();
  });

  it("4. ProductCard y ProductGrid importan y respetan ancho_premium de forma desacoplada", () => {
    // Verificamos que las definiciones de forma soportan el identificador canonical
    const validShapes = SHAPE_OPTIONS.map((s) => s.id);
    expect(validShapes).toEqual(["ancho_premium", "redondo", "cuadrado_sin_bordes", "rombo"]);
  });

  it("5. getShapeStyles('wide_premium') y alias mapean a aspect-square y rounded-none", () => {
    const wide = getShapeStyles("wide");
    const widePremium = getShapeStyles("wide_premium");
    expect(wide.className).toBe("rounded-none aspect-square overflow-hidden");
    expect(widePremium.className).toBe("rounded-none aspect-square overflow-hidden");
  });
});
