import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Microinteractions, Tactile Button Bounce & Elastic Section Scrolling", () => {
  it("1. globals.css defines spring bounce curves, text hover transitions, fine-pointer gating, and reduced-motion safeguards", () => {
    const css = fs.readFileSync(path.resolve("app/globals.css"), "utf8");

    expect(css).toContain("--ease-spring-bounce:");
    expect(css).toContain("--ease-spring-soft:");
    expect(css).toContain(".ygt-btn-bounce");
    expect(css).toContain(".no-tactile-transform");
    expect(css).toContain("transform: none !important");

    // Text hover color microinteractions
    expect(css).toContain(".ygt-interactive-typography");
    expect(css).toContain(".ygt-text-hover-heading");
    expect(css).toContain(".ygt-text-hover-muted");
    expect(css).toContain(".ygt-surface-dark");
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");

    // Section arrival choreography
    expect(css).toContain(".ygt-slide-stage");
    expect(css).toContain('data-slide-active="true"');
  });

  it("2. MicroInteractionsController implements WAAPI quick-tap button bounce with reduced-motion and editor exclusions", () => {
    const controllerPath = path.resolve("components/motion/MicroInteractionsController.jsx");
    expect(fs.existsSync(controllerPath)).toBe(true);

    const code = fs.readFileSync(controllerPath, "utf8");
    expect(code).toContain("pointerdown");
    expect(code).toContain("pointerup");
    expect(code).toContain("el.animate(");
    expect(code).toContain("prefers-reduced-motion: reduce");
    expect(code).toContain("no-tactile-transform");
    expect(code).toContain('"/admin"');
    expect(code).toContain("data-edit-mode='true'");
  });

  it("3. Root layout mounts MicroInteractionsController and Storefront/Account layouts activate interactive typography", () => {
    const rootLayout = fs.readFileSync(path.resolve("app/[locale]/layout.js"), "utf8");
    const storefrontLayout = fs.readFileSync(path.resolve("app/[locale]/(storefront)/layout.jsx"), "utf8");
    const accountLayout = fs.readFileSync(path.resolve("app/[locale]/account/layout.jsx"), "utf8");

    expect(rootLayout).toContain("MicroInteractionsController");
    expect(rootLayout).toContain("<MicroInteractionsController />");
    expect(storefrontLayout).toContain("ygt-interactive-typography");
    expect(accountLayout).toContain("ygt-interactive-typography");
  });

  it("4. Homepage fullpage slider uses damped spring physics, elastic touch drag, and section choreography", () => {
    const homeCode = fs.readFileSync(path.resolve("app/[locale]/(storefront)/page.jsx"), "utf8");

    expect(homeCode).toContain("springRef");
    expect(homeCode).toContain("STIFFNESS");
    expect(homeCode).toContain("DAMPING");
    expect(homeCode).toContain("requestAnimationFrame");
    expect(homeCode).toContain("onTouchMove");
    expect(homeCode).toContain("data-slide-active");
    expect(homeCode).toContain("prefers-reduced-motion: reduce");
  });

  it("5. Canonical sections and ElementRenderer wire button bounce and subtle text hover microinteractions", () => {
    const hero = fs.readFileSync(path.resolve("components/builder/YouGotThisHeroSection.jsx"), "utf8");
    const dashboard = fs.readFileSync(path.resolve("components/builder/FacetsDashboardSection.jsx"), "utf8");
    const pillars = fs.readFileSync(path.resolve("components/builder/HabitArchitectureSection.jsx"), "utf8");
    const cta = fs.readFileSync(path.resolve("components/builder/YouGotThisCtaSection.jsx"), "utf8");
    const renderer = fs.readFileSync(path.resolve("components/builder/ElementRenderer.jsx"), "utf8");

    expect(hero).toContain("ygt-btn-bounce");
    expect(hero).toContain("ygt-text-hover-heading");
    expect(dashboard).toContain("ygt-btn-bounce");
    expect(dashboard).toContain("ygt-text-hover-heading");
    expect(pillars).toContain("ygt-text-hover-heading");
    expect(pillars).toContain("ygt-text-hover-muted");
    expect(cta).toContain("ygt-surface-dark");
    expect(cta).toContain("ygt-btn-bounce");
    expect(renderer).toContain("ygt-btn-bounce");
    expect(renderer).toContain("ygt-text-hover-custom");
  });
});
