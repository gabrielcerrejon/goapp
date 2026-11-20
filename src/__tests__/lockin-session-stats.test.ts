import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  formatInvestedTime,
  getProductivityBlueColor,
  getProductivityBarGradient,
  computeNextSubfacetStats,
  aggregateFacetLockInStats,
} from "../../lib/lockin/stats";
import {
  isValidLockInTarget,
  resolveLockInTarget,
} from "../../components/account/LockInTargetSelector";

const ROOT = path.resolve(__dirname, "../..");

function parseHsl(hslStr: string) {
  const m = hslStr.match(/hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)/i);
  if (!m) return null;
  return { h: Number(m[1]), s: Number(m[2]), l: Number(m[3]) };
}

describe("Lock In subfacet stats helpers", () => {
  it("formats invested durations clearly across seconds, minutes and hours", () => {
    expect(formatInvestedTime(0)).toMatch(/0/);
    expect(formatInvestedTime(45_000)).toMatch(/45/);
    expect(formatInvestedTime(15 * 60 * 1000)).toMatch(/15/);
    expect(formatInvestedTime(90 * 60 * 1000)).toMatch(/1h/);
  });

  it("shifts productivity bar blue progressively stronger from 0% to 100%", () => {
    const c0 = parseHsl(getProductivityBlueColor(0));
    const c50 = parseHsl(getProductivityBlueColor(50));
    const c100 = parseHsl(getProductivityBlueColor(100));

    expect(c0).not.toBeNull();
    expect(c50).not.toBeNull();
    expect(c100).not.toBeNull();

    // Hue remains in the blue range
    expect(c0!.h).toBeGreaterThanOrEqual(195);
    expect(c100!.h).toBeLessThanOrEqual(240);

    // Further right (higher %) becomes deeper/more saturated blue
    expect(c100!.s).toBeGreaterThan(c0!.s);
    expect(c100!.l).toBeLessThan(c0!.l);

    const g100 = getProductivityBarGradient(100);
    expect(g100).toContain("linear-gradient");
  });

  it("accumulates time, duration-weighted productivity average, mode counters and caps session history", () => {
    let elem: any = { id: "sub-1", name: "React" };

    const first = computeNextSubfacetStats(elem, {
      mode: "crono",
      durationMs: 10 * 60 * 1000,
      productivity: 80,
      recordedAtMs: 1000,
    });

    expect(first.lockInStats.totalMs).toBe(10 * 60 * 1000);
    expect(first.lockInStats.sessionCount).toBe(1);
    expect(first.lockInStats.avgProductivity).toBe(80);
    expect(first.lockInStats.lastProductivity).toBe(80);
    expect(first.lockInStats.bestProductivity).toBe(80);
    expect(first.lockInStats.byMode.cronoMs).toBe(10 * 60 * 1000);
    expect(first.lockInSessions).toHaveLength(1);

    elem = { ...elem, ...first };

    // 30m @ 100% + 10m @ 80% -> duration-weighted avg = 95%
    const second = computeNextSubfacetStats(elem, {
      mode: "tempo",
      durationMs: 30 * 60 * 1000,
      productivity: 100,
      recordedAt: new Date(2000).toISOString(),
    });

    expect(second.lockInStats.totalMs).toBe(40 * 60 * 1000);
    expect(second.lockInStats.sessionCount).toBe(2);
    expect(second.lockInStats.avgProductivity).toBe(95);
    expect(second.lockInStats.lastProductivity).toBe(100);
    expect(second.lockInStats.bestProductivity).toBe(100);
    expect(second.lockInStats.byMode.cronoMs).toBe(10 * 60 * 1000);
    expect(second.lockInStats.byMode.tempoMs).toBe(30 * 60 * 1000);
    expect(second.lockInSessions).toHaveLength(2);
    expect(second.lockInSessions[0].mode).toBe("tempo");

    // Cap session log at 25 entries
    for (let i = 0; i < 30; i += 1) {
      elem = {
        ...elem,
        ...computeNextSubfacetStats(elem, {
          mode: "pomo",
          durationMs: 60_000,
          productivity: 70,
          recordedAt: new Date(3000 + i).toISOString(),
        }),
      };
    }
    expect(elem.lockInSessions.length).toBeLessThanOrEqual(25);
    expect(elem.lockInStats.byMode.pomoMs).toBe(30 * 60_000);
  });

  it("aggregates facet folder totals cleanly across subfacets", () => {
    const facet = {
      id: "folder-1",
      name: "Universidad",
      elements: [
        {
          id: "sub-1",
          name: "Cálculo",
          lockInStats: { totalMs: 600_000, sessionCount: 1, avgProductivity: 60 },
        },
        {
          id: "sub-2",
          name: "Álgebra",
          lockInStats: { totalMs: 1_800_000, sessionCount: 2, avgProductivity: 100 },
        },
        {
          id: "sub-3",
          name: "Sin sesiones",
        },
      ],
    };

    const agg = aggregateFacetLockInStats(facet);
    expect(agg.totalMs).toBe(2_400_000);
    expect(agg.sessionCount).toBe(3);
    expect(agg.avgProductivity).toBe(90);
  });
});

describe("Lock In mandatory subfacet selection and zero-animation bar integration", () => {
  it("enforces both facet folder and subfacet in isValidLockInTarget / resolveLockInTarget", () => {
    const facets = [
      {
        id: "f1",
        name: "Estudio",
        elements: [{ id: "e1", name: "Inglés" }],
      },
      {
        id: "f2",
        name: "Carpeta Vacía",
        elements: [],
      },
    ];

    expect(isValidLockInTarget(null, facets)).toBe(false);
    expect(isValidLockInTarget({ facetId: "f1" }, facets)).toBe(false);
    expect(isValidLockInTarget({ facetId: "f2", elementId: "missing" }, facets)).toBe(false);
    expect(isValidLockInTarget({ facetId: "f1", elementId: "e1" }, facets)).toBe(true);

    expect(resolveLockInTarget({ facetId: "f1", elementId: "e1" }, facets)).toEqual({
      facetId: "f1",
      facetName: "Estudio",
      elementId: "e1",
      elementName: "Inglés",
    });
  });

  it("ProductivityEvalBarModal uses drag-and-drop pointer events with zero animations and progressive blue fill", () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT, "components/account/ProductivityEvalBarModal.jsx"),
      "utf8"
    );

    expect(modalSrc).toContain("onPointerDown={handlePointerDown}");
    expect(modalSrc).toContain("onPointerMove={handlePointerMove}");
    expect(modalSrc).toContain("setPointerCapture");
    expect(modalSrc).toContain("touch-none select-none cursor-ew-resize");
    expect(modalSrc).toContain("getProductivityBarGradient");
    expect(modalSrc).toContain("getProductivityBlueColor");
    expect(modalSrc).toContain('transition: "none"');

    // No modal/backdrop entrance animations
    expect(modalSrc).not.toContain("ygt-modal-enter");
    expect(modalSrc).not.toContain("ygt-backdrop-enter");
    expect(modalSrc).not.toContain("animate-");
  });

  it("LockInWorkspace gates timers on subfacet target and opens eval bar at 0ms without exit delay", () => {
    const workspaceSrc = fs.readFileSync(
      path.join(ROOT, "components/account/LockInWorkspace.jsx"),
      "utf8"
    );

    expect(workspaceSrc).toContain("requireTargetThen");
    expect(workspaceSrc).toContain("LockInTargetSelector");
    expect(workspaceSrc).toContain("LockInTargetGateModal");
    expect(workspaceSrc).toContain("ProductivityEvalBarModal");
    expect(workspaceSrc).toContain("recordLockInSession");
    expect(workspaceSrc).toContain("focusAccumulatedMsRef");

    // 320ms overlay exit wait removed for instant appearance
    expect(workspaceSrc).not.toContain("}, 320);");
  });

  it("FacetsWorkspace renders Lock In stats per subfacet and folder summary", () => {
    const facetsSrc = fs.readFileSync(
      path.join(ROOT, "components/facets/FacetsWorkspace.jsx"),
      "utf8"
    );

    expect(facetsSrc).toContain("aggregateFacetLockInStats");
    expect(facetsSrc).toContain("formatInvestedTime");
    expect(facetsSrc).toContain("getProductivityBlueColor");
    expect(facetsSrc).toContain("getProductivityBarGradient");
    expect(facetsSrc).toContain("subfacet-lockin-stats-");
    expect(facetsSrc).toContain("Tiempo invertido");
  });
});
