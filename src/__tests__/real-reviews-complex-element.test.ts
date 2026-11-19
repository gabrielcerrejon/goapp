import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ELEMENT_TYPES,
  SECTION_TYPES,
  createElementPreset,
  createSectionPreset,
} from "@/lib/builder/schema";
import {
  getComplexComponent,
  isComplexRegistered,
} from "@/lib/complex/registry";
import { ensureBuiltinComplexComponents } from "@/lib/complex/initBuiltins";

const ROOT = process.cwd();

describe("Real Reviews Complex Element Integration", () => {
  it("registra 'real_reviews' como componente complejo en initBuiltins", () => {
    ensureBuiltinComplexComponents();
    expect(isComplexRegistered("real_reviews")).toBe(true);
    const meta = getComplexComponent("real_reviews");
    expect(meta).toBeTruthy();
    expect(meta?.category).toBe("element");
    expect(typeof meta?.component).toBe("function");
  });

  it("permite crear el elemento desde ElementLibrary mediante complex_real_reviews como bloque complejo opaco", () => {
    const el = createElementPreset("complex_real_reviews");
    expect(el.type).toBe(ELEMENT_TYPES.COMPLEX);
    expect(el.complexType).toBe("real_reviews");
    expect(el.category).toBe("complex");
    expect(el.visibility).toBeTruthy();
    expect(el.visibility.desktop).toBe(true);
    expect(el.visibility.tablet).toBe(true);
    expect(el.visibility.mobile).toBe(true);
  });

  it("actualiza SECTION_TYPES.TESTIMONIALS para usar reseñas reales sin la cita genérica de Laura García", () => {
    const section = createSectionPreset(SECTION_TYPES.TESTIMONIALS);
    const serialized = JSON.stringify(section);
    expect(serialized).not.toContain("Laura García");
    const elements = section.containers?.[0]?.elements || [];
    const headingEl = elements.find((item: any) => item.type === ELEMENT_TYPES.HEADING);
    expect(headingEl?.style?.colorLight).toBe("#111827");
    expect(headingEl?.style?.colorDark).toBe("#f4f4f5");
    const complexEl = elements.find(
      (item: any) =>
        item.type === ELEMENT_TYPES.COMPLEX && item.complexType === "real_reviews"
    );
    expect(complexEl).toBeTruthy();
  });

  it("el componente desacoplado usa reseñas reales, enlace canónico a /products/ y no importa módulos del editor", () => {
    const filePath = path.join(ROOT, "components", "custom", "real-reviews", "index.jsx");
    const code = fs.readFileSync(filePath, "utf8");

    expect(code).toContain("getAllReviewsRealtime");
    expect(code).toContain("enrichReviewsWithProducts");
    expect(code).toContain("/products/");
    expect(code).toContain("LocalizedLink");
    expect(code).not.toMatch(/from\s+["']@\/components\/(admin|builder)/);
    expect(code).not.toMatch(/from\s+["']@\/lib\/builder/);
  });

  it("HomepageEditor no deja la referencia rota SECTION_TYPES.REVIEWS_CAROUSEL", () => {
    const editorPath = path.join(ROOT, "components", "admin", "HomepageEditor.jsx");
    const code = fs.readFileSync(editorPath, "utf8");
    expect(code).not.toContain("SECTION_TYPES.REVIEWS_CAROUSEL");
  });
});
