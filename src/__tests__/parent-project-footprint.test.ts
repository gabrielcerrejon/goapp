import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import defaultStoreConfig, { isParentProjectFootprintActive } from "@/config/store.config";
import storeConfig from "@/config/store.config";
import { getAdminSettings } from "@/services/settings";

describe("Configuración y Control de la Huella de Proyecto Superior ('· BY NOXA')", () => {
  it("1. isParentProjectFootprintActive gestiona correctamente los estados y valores predeterminados", () => {
    // Por defecto cuando no se pasa configuración o es un objeto vacío debe ser activo
    expect(isParentProjectFootprintActive(null)).toBe(true);
    expect(isParentProjectFootprintActive(undefined)).toBe(true);
    expect(isParentProjectFootprintActive({})).toBe(true);

    // Estado explícito activo
    expect(isParentProjectFootprintActive({ showParentProjectFootprint: true })).toBe(true);

    // Estado explícito desactivado
    expect(isParentProjectFootprintActive({ showParentProjectFootprint: false })).toBe(false);

    // Compatibilidad retroactiva con showByNoxa
    expect(isParentProjectFootprintActive({ showByNoxa: false })).toBe(false);
    expect(isParentProjectFootprintActive({ showByNoxa: true })).toBe(true);

    // defaultStoreConfig incluye la huella activa por defecto
    expect(defaultStoreConfig.showParentProjectFootprint).toBe(true);
  });

  it("2. services/settings.js gestiona la huella de proyecto en memoria y sincronización", () => {
    const settingsPath = path.resolve("services/settings.js");
    const code = fs.readFileSync(settingsPath, "utf8");

    expect(code).toContain("config.showParentProjectFootprint !== undefined");
    expect(code).toContain("storeConfig.showParentProjectFootprint = Boolean(config.showParentProjectFootprint)");
  });

  it("3. Panel de Ajustes Generales (admin/settings/page.jsx) incluye el conmutador de la huella", () => {
    const pagePath = path.resolve("app/[locale]/admin/settings/page.jsx");
    const code = fs.readFileSync(pagePath, "utf8");

    // Estado inicial en formData
    expect(code).toContain("showParentProjectFootprint: true");

    // Poblado desde Firestore o caché
    expect(code).toContain("showParentProjectFootprint: s.showParentProjectFootprint !== undefined");

    // Guardado en handleSubmit
    expect(code).toContain("showParentProjectFootprint: formData.showParentProjectFootprint !== false");

    // Interfaz de usuario con switch accesible
    expect(code).toContain('Huella de Proyecto Superior (Firma "BY NOXA")');
    expect(code).toContain('role="switch"');
    expect(code).toContain("aria-checked={formData.showParentProjectFootprint !== false}");
    expect(code).toContain("Firma de autor");
  });

  it("4. Header móvil (components/storefront/Header.jsx) condiciona la firma 'BY NOXA' según la configuración", () => {
    const headerPath = path.resolve("components/storefront/Header.jsx");
    const code = fs.readFileSync(headerPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    expect(code).toContain("showFootprint &&");
    expect(code).toContain('BY <NoxaLogo className="h-3 w-auto inline-block -mt-0.5" />');
  });

  it("5. Footer (components/storefront/Footer.jsx) oculta la huella en ticker, bio y subline cuando está inactiva", () => {
    const footerPath = path.resolve("components/storefront/Footer.jsx");
    const code = fs.readFileSync(footerPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    // Ticker banner superior
    expect(code).toContain('showFootprint && <span className="text-[#FF5E00] ml-1 font-heading italic font-extrabold inline-flex items-center gap-1">· BY <NoxaLogo');
    // Bio / firma lateral
    expect(code).toContain("showFootprint && (");
    // Subline inferior
    expect(code).toContain('showFootprint ? "HIGH-OCTANE PERFORMANCE GEAR // NOXA DROP CORE" : "HIGH-OCTANE PERFORMANCE GEAR // PURO RESET CORE"');
  });

  it("6. Layout de Autenticación / Login (app/[locale]/(auth)/layout.jsx) condiciona la huella", () => {
    const authLayoutPath = path.resolve("app/[locale]/(auth)/layout.jsx");
    const code = fs.readFileSync(authLayoutPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    expect(code).toContain("showFootprint && <span className=\"text-[#FF5E00] font-heading italic font-extrabold inline-flex items-center gap-1\">· BY <NoxaLogo");
  });

  it("7. Portada Hero (components/storefront/HeroSection.jsx) condiciona la píldora de drop", () => {
    const heroPath = path.resolve("components/storefront/HeroSection.jsx");
    const code = fs.readFileSync(heroPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    expect(code).toContain("showFootprint && <span className=\"text-[#FF5E00] font-heading italic font-extrabold ml-1 inline-flex items-center gap-1\">· BY <NoxaLogo");
  });

  it("8. Sección Editorial (components/builder/EditorialSplitSection.jsx) adapta el badge flotante", () => {
    const splitPath = path.resolve("components/builder/EditorialSplitSection.jsx");
    const code = fs.readFileSync(splitPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    expect(code).toContain('Puro Reset{showFootprint ? " • By Noxa" : ""}');
  });

  it("9. Barra lateral del Administrador (components/admin/AdminSidebar.jsx) condiciona el distintivo de autor", () => {
    const sidebarPath = path.resolve("components/admin/AdminSidebar.jsx");
    const code = fs.readFileSync(sidebarPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    expect(code).toContain("showFootprint && (");
    expect(code).toContain('<NoxaLogo className="h-2.5 w-auto" />');
  });

  it("10. Inspector del Editor (components/admin/Inspector.jsx) provee conmutador rápido directo para la cabecera", () => {
    const inspectorPath = path.resolve("components/admin/Inspector.jsx");
    const code = fs.readFileSync(inspectorPath, "utf8");

    expect(code).toContain("import { isParentProjectFootprintActive } from");
    expect(code).toContain("const showFootprint = isParentProjectFootprintActive(storeConfig);");
    expect(code).toContain('Huella "BY NOXA"');
    expect(code).toContain("handleToggleFootprint");
    expect(code).toContain("updateAdminSettings({ showParentProjectFootprint: nextVal }, user)");
  });
});
