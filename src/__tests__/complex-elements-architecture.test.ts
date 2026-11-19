import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  registerComplexComponent,
  getComplexComponent,
  isComplexRegistered,
  listComplexComponents,
  createComplexElementNode,
} from "@/lib/complex/registry";
import { ensureBuiltinComplexComponents } from "@/lib/complex/initBuiltins";
import { ELEMENT_TYPES, createElementPreset, cloneElement } from "@/lib/builder/schema";

describe("Guarda de Arquitectura: Elementos Complejos de Código (Tipo B)", () => {
  it("1. Contrato canónico de elemento complejo se genera correctamente", () => {
    const node = createComplexElementNode("test_orbit", {
      name: "Mi Órbita Custom",
      metadata: { speed: 1.5 },
    });

    expect(node.id).toMatch(/^el_comp_/);
    expect(node.type).toBe("complex");
    expect(node.complexType).toBe("test_orbit");
    expect(node.category).toBe("complex");
    expect(node.name).toBe("Mi Órbita Custom");
    expect(node.visibility).toEqual({
      active: true,
      desktop: true,
      tablet: true,
      mobile: true,
    });
    expect(node.metadata).toEqual({ speed: 1.5 });
  });

  it("2. Registro controlado previene entradas inválidas y registra componentes seguros", () => {
    expect(() => registerComplexComponent("", { component: () => null })).toThrow();
    expect(() => registerComplexComponent("invalid_no_comp", null)).toThrow();

    const DummyComponent = () => null;
    registerComplexComponent("dummy_widget", {
      name: "Widget de Prueba",
      description: "Widget para pruebas unitarias",
      component: DummyComponent,
      category: "element",
      defaultMetadata: { foo: "bar" },
    });

    expect(isComplexRegistered("dummy_widget")).toBe(true);
    const def = getComplexComponent("dummy_widget");
    expect(def).toBeDefined();
    expect(def.name).toBe("Widget de Prueba");
    expect(def.component).toBe(DummyComponent);
    expect(def.defaultMetadata.foo).toBe("bar");
  });

  it("3. Componentes complejos preinstalados (Builtins) están inicializados", () => {
    ensureBuiltinComplexComponents();

    expect(isComplexRegistered("experience_orbit")).toBe(true);
    expect(isComplexRegistered("about_halo_3d")).toBe(true);
    expect(isComplexRegistered("brand_marquee")).toBe(true);
    expect(isComplexRegistered("interactive_gradient")).toBe(true);

    const list = listComplexComponents();
    expect(list.length).toBeGreaterThanOrEqual(4);
  });

  it("4. Schema.js integra ELEMENT_TYPES.COMPLEX y createElementPreset de forma retrocompatible", () => {
    expect(ELEMENT_TYPES.COMPLEX).toBe("complex");

    const el = createElementPreset(ELEMENT_TYPES.COMPLEX, {
      complexType: "brand_marquee",
      name: "Carrusel de Firmas",
    });

    expect(el.type).toBe("complex");
    expect(el.complexType).toBe("brand_marquee");
    expect(el.category).toBe("complex");
    expect(el.name).toBe("Carrusel de Firmas");

    const cloned = cloneElement(el);
    expect(cloned.id).not.toBe(el.id);
    expect(cloned.type).toBe("complex");
    expect(cloned.complexType).toBe("brand_marquee");
  });

  it("5. Inspector.jsx contiene la interfaz reducida para elementos complejos", () => {
    const inspectorPath = path.resolve("components/admin/Inspector.jsx");
    const code = fs.readFileSync(inspectorPath, "utf8");

    // Debe contener el bloque de Inspector reducido
    expect(code).toContain("isComplexElement");
    expect(code).toContain("ELEMENTO COMPLEJO");
    expect(code).toContain("Componente programado. Su contenido y comportamiento se gestionan mediante código.");
    expect(code).toContain("Visibilidad por Dispositivo");
    expect(code).toContain("handleToggleElementDevice(\"desktop\")");
    expect(code).toContain("handleToggleElementDevice(\"tablet\")");
    expect(code).toContain("handleToggleElementDevice(\"mobile\")");
  });

  it("6. Header.jsx aplica la estética editorial al indicador Admin y elimina el botón SaaS", () => {
    const headerPath = path.resolve("components/storefront/Header.jsx");
    const code = fs.readFileSync(headerPath, "utf8");

    // Prohibido el degradado SaaS ruidoso
    expect(code).not.toContain("bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400");
    expect(code).not.toContain("shadow-amber-500/25");

    // Tratamiento sobrio editorial
    expect(code).toContain("font-mono tracking-widest");
    expect(code).toContain("Panel de Control");
  });

  it("7. Las 7 reglas permanentes están presentes en AGENTS.md y .agents/rules/", () => {
    const rulesDir = path.resolve(".agents/rules");
    const expectedRules = [
      "project-context.md",
      "decoupled-custom-elements.md",
      "editor-fonts.md",
      "theme-system.md",
      "complex-elements-architecture.md",
      "visual-design-system.md",
      "commercial-boundaries.md",
    ];

    for (const rule of expectedRules) {
      expect(fs.existsSync(path.join(rulesDir, rule))).toBe(true);
      const content = fs.readFileSync(path.join(rulesDir, rule), "utf8");
      expect(content.length).toBeGreaterThan(100);
    }

    const agentsMd = fs.readFileSync(path.resolve("AGENTS.md"), "utf8");
    expect(agentsMd).toContain("complex-elements-architecture.md");
    expect(agentsMd).toContain("visual-design-system.md");
    expect(agentsMd).toContain("commercial-boundaries.md");
    expect(agentsMd).toContain("TODO ELEMENTO COMPLEJO NUEVO DEBE REGISTRARSE");
    expect(agentsMd).toContain("TODO COMPONENTE VISUAL NUEVO DEBE UTILIZAR EL SISTEMA DE DISEÑO COMPARTIDO");
    expect(agentsMd).toContain("LOS SISTEMAS COMERCIALES QUEDAN FUERA DE LAS MODIFICACIONES VISUALES");
  });
});
