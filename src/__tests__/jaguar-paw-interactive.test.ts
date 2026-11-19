import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { getComplexComponent, isComplexRegistered } from "@/lib/complex/registry";
import { ensureBuiltinComplexComponents } from "@/lib/complex/initBuiltins";

describe("Elemento Interactivo Complejo: Huella Jaguar y Expansión de Marcas", () => {
  ensureBuiltinComplexComponents();

  it("1. jaguar_paw está registrado en el Registro de Elementos Complejos Tipo B", () => {
    expect(isComplexRegistered("jaguar_paw")).toBe(true);
    const def = getComplexComponent("jaguar_paw");
    expect(def).toBeDefined();
    expect(def.name).toContain("Huella Jaguar");
    expect(def.category).toBe("section");
    expect(def.defaultMetadata.flashColor).toBe("#FF5E00");
    expect(def.defaultMetadata.text).toBe("PURO RESET // DEPREDADOR");
  });

  it("2. components/custom/jaguar-paw cumple el aislamiento absoluto de código y no importa del editor", () => {
    const customDir = path.resolve("components/custom/jaguar-paw");
    expect(fs.existsSync(customDir)).toBe(true);

    const indexPath = path.join(customDir, "index.jsx");
    expect(fs.existsSync(indexPath)).toBe(true);
    const content = fs.readFileSync(indexPath, "utf8");

    // Prohibido importar de components/admin, components/builder, lib/builder
    expect(/components\/(admin|builder)|lib\/builder/i.test(content)).toBe(false);

    // Contiene la lógica del fogonazo reactivo y vector angular hacia el cursor
    expect(content).toContain("Math.atan2");
    expect(content).toContain("flashColor");
    expect(content).toContain("text");
    expect(content).toContain("jaguarBeamDecay");
    expect(content).toContain("jaguarGlowFilter");

    const readmePath = path.join(customDir, "README.md");
    expect(fs.existsSync(readmePath)).toBe(true);
  });

  it("3. Inspector.jsx blinda la huella de jaguar como ineditable interno salvo texto y color de destello", () => {
    const inspectorPath = path.resolve("components/admin/Inspector.jsx");
    const content = fs.readFileSync(inspectorPath, "utf8");

    // Soporte tanto en elemento complejo como en sección interactiva compleja
    expect(content).toContain("isJaguarPawEl");
    expect(content).toContain("isJaguarPawSec");
    expect(content).toContain("Color del Destello Interactivo");
    expect(content).toContain("Texto Acompañante");
    expect(content).toContain("Ineditable Interno");
  });

  it("4. BrandsShowcase.jsx expande el ancho de la sección de marcas para ocupar más pantalla", () => {
    const brandsShowcasePath = path.resolve("components/storefront/BrandsShowcase.jsx");
    const content = fs.readFileSync(brandsShowcasePath, "utf8");

    // Ya no restringe con max-w-7xl
    expect(content).not.toContain('className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10"');
    // Emplea el contenedor amplio de alta fidelidad
    expect(content).toContain('max-w-[1780px]');
    // Grid ampliado con soporte hasta 2xl:grid-cols-4
    expect(content).toContain('2xl:grid-cols-4');
  });

  it("5. InteractiveComplexSection despacha la variante jaguar-paw con el adaptador seguro", () => {
    const sectionPath = path.resolve("components/builder/interactive-complex/InteractiveComplexSection.jsx");
    const content = fs.readFileSync(sectionPath, "utf8");

    expect(content).toContain('case "jaguar-paw":');
    expect(content).toContain("JaguarPawVariant");
  });

  it("6. lib/builder/schema.js define SECTION_TYPES.JAGUAR_PAW y createSectionPreset correspondiente", async () => {
    const { SECTION_TYPES, createSectionPreset, DEFAULT_CANONICAL_SECTIONS } = await import("@/lib/builder/schema");
    expect(SECTION_TYPES.JAGUAR_PAW).toBe("jaguar_paw");

    const preset = createSectionPreset(SECTION_TYPES.JAGUAR_PAW, "Mi Garra");
    expect(preset.type).toBe("jaguar_paw");
    expect(preset.variant).toBe("jaguar-paw");
    expect(preset.isComplex).toBe(true);
    expect(preset.antigravityLocked).toBe(true);
    expect(preset.content.text).toBe("PURO RESET // DEPREDADOR");
    expect(preset.metadata.flashColor).toBe("#FF5E00");

    // Verificar que sec_jaguar_paw_canonical está en DEFAULT_CANONICAL_SECTIONS
    const canonicalPaw = DEFAULT_CANONICAL_SECTIONS.find((s: any) => s.id === "sec_jaguar_paw_canonical");
    expect(canonicalPaw).toBeDefined();
    expect(canonicalPaw?.order).toBe(2);
  });

  it("7. ensureJaguarPawSection inserta la sección en posición prioritaria destacada", async () => {
    const { ensureJaguarPawSection } = await import("@/services/homepage");
    const mockPage = {
      id: "home",
      sections: [
        { id: "sec_hero", type: "hero", order: 0 },
        { id: "sec_brand_marquee_canonical", type: "brand_marquee", order: 1 },
        { id: "sec_featured", type: "featured_products", order: 2 },
      ],
    };

    const enhanced = ensureJaguarPawSection(mockPage);
    const jaguarSec = enhanced.sections.find((s: any) => s.id === "sec_jaguar_paw_canonical");
    expect(jaguarSec).toBeDefined();
    expect(jaguarSec?.type).toBe("jaguar_paw");
    expect(jaguarSec?.variant).toBe("jaguar-paw");
    expect(jaguarSec?.isComplex).toBe(true);
    expect(jaguarSec?.antigravityLocked).toBe(true);

    // Debe insertarse justo después de marquee (índice 2)
    expect(enhanced.sections[2].id).toBe("sec_jaguar_paw_canonical");
  });

  it("8. SectionRenderer.jsx y SectionLibrary.jsx soportan la sección de huella jaguar", () => {
    const sectionRendererContent = fs.readFileSync(path.resolve("components/builder/SectionRenderer.jsx"), "utf8");
    expect(sectionRendererContent).toContain("SECTION_TYPES.JAGUAR_PAW");

    const sectionLibraryContent = fs.readFileSync(path.resolve("components/admin/SectionLibrary.jsx"), "utf8");
    expect(sectionLibraryContent).toContain("Huella Jaguar Interactiva");
  });

  it("9. La garra abarca menos altura verticalmente, no contiene elementos de texto internos y es reactiva a clics con elementos superpuestos", () => {
    const pawContent = fs.readFileSync(path.resolve("components/custom/jaguar-paw/index.jsx"), "utf8");
    // Altura vertical reducida y compacta
    expect(pawContent).toContain("min-h-[300px]");
    expect(pawContent).not.toContain("min-h-[640px]");
    // No contiene titulares ni tarjetas fijas internas
    expect(pawContent).not.toContain("<h2");
    expect(pawContent).not.toContain("SILUETA CANÓNICA // REACTIVA");

    // Reactividad a clics incluso con elementos superpuestos (capture: true en hostSection)
    expect(pawContent).toContain('hostEl.addEventListener("click", onHostClick, { capture: true })');

    const complexSectionContent = fs.readFileSync(path.resolve("components/builder/interactive-complex/InteractiveComplexSection.jsx"), "utf8");
    // Soporta añadir elementos desde la barra del editor
    expect(complexSectionContent).toContain("+ Elemento");

    const rendererContent = fs.readFileSync(path.resolve("components/builder/SectionRenderer.jsx"), "utf8");
    // Soporta contenedores de elementos superpuestos sobre la garra
    expect(rendererContent).toContain("pointer-events-none");
    expect(rendererContent).toContain("pointer-events-auto");
    expect(rendererContent).toContain("interactive-paw-host");

    // Sección sobre nosotros sin hueco muerto al final
    const aboutPageContent = fs.readFileSync(path.resolve("app/[locale]/(storefront)/about/page.jsx"), "utf8");
    expect(aboutPageContent).not.toContain("pb-16");
    expect(rendererContent).toContain("about_letter");
  });

  it("10. La sección interactiva de la garra adapta su fondo a claro con el tema claro y a OLED oscuro con el tema oscuro", () => {
    const pawContent = fs.readFileSync(path.resolve("components/custom/jaguar-paw/index.jsx"), "utf8");
    // Soporte de clases adaptativas light y dark
    expect(pawContent).toContain("bg-white dark:bg-[#060A14]");
    expect(pawContent).toContain("text-neutral-900 dark:text-white");
    expect(pawContent).toContain('isDark ? "#060A14" : "var(--main-bg, #ffffff)"');

    // SectionRenderer adapta el fondo de la huella al tema activo
    const rendererContent = fs.readFileSync(path.resolve("components/builder/SectionRenderer.jsx"), "utf8");
    expect(rendererContent).toContain('isPawSection ? "#060A14" : "var(--main-bg, #09090b)"');
    expect(rendererContent).toContain('isDarkTheme ? (activeSectionBgColor || "#060A14") : "var(--main-bg, #ffffff)"');

    // SectionDividerVisual adapta divisores al tema activo
    const dividerContent = fs.readFileSync(path.resolve("components/builder/SectionDividerVisual.jsx"), "utf8");
    expect(dividerContent).toContain('section.type === "jaguar_paw"');
    expect(dividerContent).toContain('!isDarkTheme && (isDarkColor(resolved, true) || resolved === "#060A14")');

    // InteractiveComplexSection y JaguarPawVariant transmiten isDarkTheme
    const complexSectionContent = fs.readFileSync(path.resolve("components/builder/interactive-complex/InteractiveComplexSection.jsx"), "utf8");
    expect(complexSectionContent).toContain("sharedData={sharedData}");
    const variantContent = fs.readFileSync(path.resolve("components/builder/interactive-complex/JaguarPawVariant.jsx"), "utf8");
    expect(variantContent).toContain("isDarkTheme={isDarkTheme}");
  });
});
