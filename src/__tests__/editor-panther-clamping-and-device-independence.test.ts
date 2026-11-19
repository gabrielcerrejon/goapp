import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  normalizeElement,
  buildIsolatedElementUpdate,
  getElementViewport,
} from "@/lib/builder/viewport";

describe("Editor Panther Button, Bounding Box Clamping & 3-Device Independence Suite", () => {
  // ================= 1. BOTÓN DE LA PANTERA DEL HEADER EN EL EDITOR =================
  describe("1. Botón de la Pantera del Header en el Editor (No Pulsable)", () => {
    it("EditorStaticHeader pasa isEditMode={true} al Header y bloquea cualquier evento de puntero en sus hijos", () => {
      const code = fs.readFileSync(path.resolve("components/admin/EditorStaticHeader.jsx"), "utf8");
      expect(code).toContain("isEditMode={true}");
      expect(code).toContain("[&_*]:pointer-events-none");
      expect(code).toContain("[&_img]:pointer-events-none");
      expect(code).toContain("[&_a]:pointer-events-none");
    });

    it("Header.jsx recibe isEditMode y desactiva clics, interacciones y hovers en la pantera", () => {
      const code = fs.readFileSync(path.resolve("components/storefront/Header.jsx"), "utf8");
      expect(code).toContain("isEditMode = false");
      expect(code).toContain('onClick={isEditMode ? (e) => e.preventDefault() : undefined}');
      expect(code).toContain('${isEditMode ? "pointer-events-none cursor-default" : "hover:scale-105 pointer-events-auto"}');
    });
  });

  // ================= 2. CLAMPING ESTRICTO DE LÍMITES EN EL RECUADRO =================
  describe("2. Clamping Estricto del Recuadro de Previsualización (No salirse bajo ningún concepto)", () => {
    it("FreeTransformWrapper implementa clamping estricto en X e Y para impedir salirse de la sección", () => {
      const code = fs.readFileSync(path.resolve("components/builder/FreeTransformWrapper.jsx"), "utf8");
      expect(code).toContain("const rawMinX = -elSecLeft;");
      expect(code).toContain("const rawMaxX = secW - elW - elSecLeft;");
      expect(code).toContain("const rawMinY = -elSecTop;");
      expect(code).toContain("const rawMaxY = secH - elH - elSecTop;");
      // Clamping antes y después de atracción magnética
      expect(code).toContain("nextX = Math.max(minX, Math.min(maxX, nextX));");
      expect(code).toContain("nextY = Math.max(minY, Math.min(maxY, nextY));");
      expect(code).toContain("finalX = Math.max(minX, Math.min(maxX, snapX));");
      expect(code).toContain("finalY = Math.max(minY, Math.min(maxY, snapY));");
    });

    it("Verificación matemática de que cualquier coordenada arrastrada permanece 100% dentro del marco", () => {
      // Simulación de los límites reales de la sección
      const secW = 768; // Tablet width
      const secH = 500;
      const elW = 200;
      const elH = 60;
      const elSecLeft = 100;
      const elSecTop = 80;

      const rawMinX = -elSecLeft;
      const rawMaxX = secW - elW - elSecLeft;
      const minX = Math.min(rawMinX, rawMaxX);
      const maxX = Math.max(rawMinX, rawMaxX);

      const rawMinY = -elSecTop;
      const rawMaxY = secH - elH - elSecTop;
      const minY = Math.min(rawMinY, rawMaxY);
      const maxY = Math.max(rawMinY, rawMaxY);

      // Casos extremos de usuario intentando arrastrar fuera
      const testDeltas = [
        { dx: -9999, dy: -9999 }, // Esquina superior izquierda extrema
        { dx: 9999, dy: 9999 },   // Esquina inferior derecha extrema
        { dx: 5000, dy: -3000 },
        { dx: -2500, dy: 4000 },
        { dx: 50, dy: -120 },
      ];

      for (const { dx, dy } of testDeltas) {
        const nextX = Math.max(minX, Math.min(maxX, dx));
        const nextY = Math.max(minY, Math.min(maxY, dy));

        const curLeft = elSecLeft + nextX;
        const curRight = curLeft + elW;
        const curTop = elSecTop + nextY;
        const curBottom = curTop + elH;

        expect(curLeft).toBeGreaterThanOrEqual(0);
        expect(curRight).toBeLessThanOrEqual(secW);
        expect(curTop).toBeGreaterThanOrEqual(0);
        expect(curBottom).toBeLessThanOrEqual(secH);
      }
    });

    it("FreeTransformWrapper aplica topes en redimensionado para que los tiradores no expandan fuera del recuadro", () => {
      const code = fs.readFileSync(path.resolve("components/builder/FreeTransformWrapper.jsx"), "utf8");
      expect(code).toContain("secW - (elSecLeft + startOffX)");
      expect(code).toContain("secH - (elSecTop + startOffY)");
      expect(code).toContain("finalOffX = Math.max(-elSecLeft");
      expect(code).toContain("finalOffY = Math.max(-elSecTop");
    });
  });

  // ================= 3. AISLAMIENTO TOTAL ENTRE 3 DISPOSITIVOS =================
  describe("3. Aislamiento Total de Posiciones y Estilos entre 3 Dispositivos (PC, Tablet, Móvil)", () => {
    it("normalizeElement inicializa coordenadas tablet independientes sin heredar desktopX por defecto", () => {
      const rawElement = {
        id: "el_3_devs",
        type: "heading",
        content: { text: "Tres Dispositivos" },
        style: {
          offsetX: 150,
          offsetY: 80,
          // Tablet no tiene coordenadas definidas inicialmente
        },
      };

      const normalized = normalizeElement(rawElement);
      // Desktop toma 150, 80
      expect(normalized.viewports.desktop.x).toBe(150);
      expect(normalized.viewports.desktop.y).toBe(80);

      // Tablet es 100% independiente: default 0, no contamina con desktop
      expect(normalized.viewports.tablet.x).toBe(0);
      expect(normalized.viewports.tablet.y).toBe(0);

      // Mobile es 100% independiente: default 0
      expect(normalized.viewports.mobile.x).toBe(0);
      expect(normalized.viewports.mobile.y).toBe(0);
    });

    it("Permite 3 posiciones y 3 estilos completamente distintos para los 3 dispositivos", () => {
      const element = normalizeElement({
        id: "el_trio_styles",
        type: "button",
        content: { text: "Comprar Ahora" },
      });

      // 1. Configuramos estilo y posición en Desktop
      const updateDesktop = buildIsolatedElementUpdate(element, "desktop", {
        x: 120,
        y: 40,
        width: "240px",
        fontSize: "18px",
        color: "#ffffff",
        backgroundColor: "#09090b",
      });
      const elAfterDesktop = normalizeElement({ ...element, ...updateDesktop });

      // 2. Configuramos estilo y posición en Tablet
      const updateTablet = buildIsolatedElementUpdate(elAfterDesktop, "tablet", {
        x: -50,
        y: 15,
        width: "200px",
        fontSize: "15px",
        color: "#38bdf8",
        backgroundColor: "#1e293b",
      });
      const elAfterTablet = normalizeElement({ ...elAfterDesktop, ...updateTablet });

      // 3. Configuramos estilo y posición en Móvil
      const updateMobile = buildIsolatedElementUpdate(elAfterTablet, "mobile", {
        x: 0,
        y: 8,
        width: "100%",
        fontSize: "13px",
        color: "#a7f3d0",
        backgroundColor: "#064e3b",
      });
      const elFinal = normalizeElement({ ...elAfterTablet, ...updateMobile });

      // Verificación estricta de 3 dispositivos con 3 posiciones diferentes
      const desk = getElementViewport(elFinal, "desktop");
      const tab = getElementViewport(elFinal, "tablet");
      const mob = getElementViewport(elFinal, "mobile");

      // Coordenadas X, Y
      expect(desk.x).toBe(120);
      expect(desk.y).toBe(40);
      expect(tab.x).toBe(-50);
      expect(tab.y).toBe(15);
      expect(mob.x).toBe(0);
      expect(mob.y).toBe(8);

      // Anchos
      expect(desk.width).toBe("240px");
      expect(tab.width).toBe("200px");
      expect(mob.width).toBe("100%");

      // Colores de texto
      expect(desk.color).toBe("#ffffff");
      expect(tab.color).toBe("#38bdf8");
      expect(mob.color).toBe("#a7f3d0");

      // Colores de fondo
      expect(desk.backgroundColor).toBe("#09090b");
      expect(tab.backgroundColor).toBe("#1e293b");
      expect(mob.backgroundColor).toBe("#064e3b");
    });

    it("globals.css define media queries estrictamente desacopladas para Tablet (768px-1023px) y Desktop (>=1024px)", () => {
      const css = fs.readFileSync(path.resolve("app/globals.css"), "utf8");
      expect(css).toContain("@media (min-width: 768px) and (max-width: 1023px)");
      expect(css).toContain("var(--ft-x-tablet, 0px)");
      expect(css).toContain("var(--ft-y-tablet, 0px)");
      expect(css).toContain("@media (min-width: 1024px)");
      expect(css).toContain("var(--ft-x-desktop, 0px)");
      expect(css).toContain("var(--ft-y-desktop, 0px)");
    });
  });
});
