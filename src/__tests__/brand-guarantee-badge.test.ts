import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { isComplexRegistered, getComplexComponent } from "@/lib/complex/registry";
import { ensureBuiltinComplexComponents } from "@/lib/complex/initBuiltins";

describe("Sello de Autenticidad y Marcas Originales (Brand Guarantee Badge)", () => {
  it("1. El componente desacoplado existe en components/custom/brand-guarantee/ con su README", () => {
    const compPath = path.resolve("components/custom/brand-guarantee/index.jsx");
    const readmePath = path.resolve("components/custom/brand-guarantee/README.md");

    expect(fs.existsSync(compPath)).toBe(true);
    expect(fs.existsSync(readmePath)).toBe(true);

    const code = fs.readFileSync(compPath, "utf8");
    expect(code).toContain("MARCAS ORIGINALES");
    expect(code).toContain("AUTENTICIDAD GARANTIZADA");
    expect(code).toContain("CALIDAD Y CONFIANZA");
    expect(code).toContain("ShieldCheck");
    expect(code).toContain("CheckCircle2");
    expect(code).toContain("#FF5E00");
  });

  it("2. El componente NO importa de componentes de edición (cumple regla de desacoplamiento)", () => {
    const compPath = path.resolve("components/custom/brand-guarantee/index.jsx");
    const code = fs.readFileSync(compPath, "utf8");

    expect(code).not.toContain("components/admin");
    expect(code).not.toContain("components/builder");
    expect(code).not.toContain("lib/builder");
  });

  it("3. Está registrado en el registro seguro de elementos complejos con complexType 'brand_guarantee'", () => {
    ensureBuiltinComplexComponents();
    expect(isComplexRegistered("brand_guarantee")).toBe(true);

    const def = getComplexComponent("brand_guarantee");
    expect(def).toBeDefined();
    expect(def.name).toContain("Sello de Autenticidad");
    expect(def.component).toBeDefined();
  });

  it("4. ElementRenderer envuelve elementos complejos con FreeTransformWrapper para permitir movimiento flotante", () => {
    const rendererPath = path.resolve("components/builder/ElementRenderer.jsx");
    const code = fs.readFileSync(rendererPath, "utf8");

    expect(code).toContain("ComplexElementAdapter");
    expect(code).toMatch(/<FreeTransformWrapper[\s\S]*?<ComplexElementAdapter/);
  });

  it("5. services/homepage.js asegura la presencia del sello inmediatamente después de 'Ver Catálogo'", () => {
    const servicePath = path.resolve("services/homepage.js");
    const code = fs.readFileSync(servicePath, "utf8");

    expect(code).toContain("el_brand_guarantee_canonical");
    expect(code).toContain("brand_guarantee");
    expect(code).toContain("el_mwd9dv4i_agf0");
  });

  it("6. app/api/homepage/route.js asegura el sello en la API pública de portada", () => {
    const apiPath = path.resolve("app/api/homepage/route.js");
    const code = fs.readFileSync(apiPath, "utf8");

    expect(code).toContain("el_brand_guarantee_canonical");
    expect(code).toContain("brand_guarantee");
  });
});
