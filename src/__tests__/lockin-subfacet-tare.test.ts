import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  formatLockInClockHMS,
  normalizeLockInTargetHours,
  computeNextSubfacetStats,
  computeTareSubfacetStats,
  computeUpdateSubfacetTargetHours,
  computeLockInGoalProgress,
} from "../../lib/lockin/stats";

const ROOT = path.resolve(__dirname, "../..");

describe("Lock In subfacet time counter, tare & goal progress", () => {
  it("formats Lock in durations as HH:MM:SS clock strings", () => {
    expect(formatLockInClockHMS(0)).toBe("00:00:00");
    expect(formatLockInClockHMS(-5000)).toBe("00:00:00");
    expect(formatLockInClockHMS(45_000)).toBe("00:00:45");
    expect(formatLockInClockHMS(3_723_000)).toBe("01:02:03");
  });

  it("normalizes target hours safely", () => {
    expect(normalizeLockInTargetHours(null)).toBeNull();
    expect(normalizeLockInTargetHours("")).toBeNull();
    expect(normalizeLockInTargetHours(0)).toBeNull();
    expect(normalizeLockInTargetHours(-4)).toBeNull();
    expect(normalizeLockInTargetHours(10)).toBe(10);
    expect(normalizeLockInTargetHours("12.5")).toBe(12.5);
  });

  it("tares subfacet Lock in stats to zero with an optional targetHours goal and fills progress bar on new sessions", () => {
    const initialElement = {
      id: "el-propulsion",
      name: "Sistemas de Propulsión",
      level: 4,
      tickets: 3,
      totalTicketsEarned: 7,
      lockInCreditMs: 1_200_000,
      lockInStats: {
        totalMs: 5_400_000, // 1h 30m
        sessionCount: 3,
        avgProductivity: 84,
        lastProductivity: 90,
        bestProductivity: 95,
        lastSessionAt: "2026-12-01T10:00:00.000Z",
        byMode: {
          cronoMs: 2_400_000,
          tempoMs: 1_500_000,
          pomoMs: 1_500_000,
        },
      },
      lockInSessions: [{ id: "sess-1", mode: "crono", durationMs: 2_400_000 }],
    };

    const taredWithGoal = computeTareSubfacetStats(initialElement, {
      taredAt: "2026-12-03T12:00:00.000Z",
      targetHours: 10,
    });

    expect(taredWithGoal.lockInStats).toEqual({
      totalMs: 0,
      sessionCount: 0,
      avgProductivity: 0,
      lastProductivity: null,
      bestProductivity: 0,
      lastSessionAt: null,
      byMode: {
        cronoMs: 0,
        tempoMs: 0,
        pomoMs: 0,
      },
    });
    expect(taredWithGoal.lockInSessions).toEqual([]);
    expect(taredWithGoal.lockInTare).toEqual({
      taredAt: "2026-12-03T12:00:00.000Z",
      previousTotalMs: 5_400_000,
      lifetimeMs: 5_400_000,
      targetHours: 10,
      targetMs: 36_000_000,
    });

    const mergedAfterTare = {
      ...initialElement,
      ...taredWithGoal,
    };
    expect(mergedAfterTare.level).toBe(4);
    expect(mergedAfterTare.tickets).toBe(3);

    // At 0h out of 10h
    const progressStart = computeLockInGoalProgress(mergedAfterTare);
    expect(progressStart.hasTarget).toBe(true);
    expect(progressStart.savedPercent).toBe(0);
    expect(progressStart.remainingMs).toBe(36_000_000);
    expect(progressStart.isCompleted).toBe(false);

    // Next Lock in session: 2h 30m -> 25% of 10h goal
    const nextSession = computeNextSubfacetStats(mergedAfterTare, {
      mode: "tempo",
      durationMs: 2.5 * 3_600_000,
      productivity: 88,
      recordedAt: "2026-12-03T14:30:00.000Z",
    });
    const afterSession = {
      ...mergedAfterTare,
      lockInStats: nextSession.lockInStats,
      lockInSessions: nextSession.lockInSessions,
    };

    const progressQuarter = computeLockInGoalProgress(afterSession, {
      liveUnsavedMs: 0.5 * 3_600_000, // 30m active crono
    });
    expect(progressQuarter.savedPercent).toBe(25);
    expect(progressQuarter.livePercent).toBe(30);
    expect(progressQuarter.remainingMs).toBe(7.5 * 3_600_000);
    expect(progressQuarter.isCompleted).toBe(false);

    // Updating target hours alone preserves accumulated Lock in time
    const updatedGoalPatch = computeUpdateSubfacetTargetHours(afterSession, {
      targetHours: 2,
    });
    const withSmallerGoal = {
      ...afterSession,
      ...updatedGoalPatch,
    };
    expect(withSmallerGoal.lockInStats.totalMs).toBe(2.5 * 3_600_000);
    const completedProgress = computeLockInGoalProgress(withSmallerGoal);
    expect(completedProgress.savedPercent).toBe(100);
    expect(completedProgress.isCompleted).toBe(true);
    expect(completedProgress.overflowMs).toBe(0.5 * 3_600_000);

    // Second tare accumulates lifetimeMs cleanly
    const secondTare = computeTareSubfacetStats(withSmallerGoal, {
      taredAt: "2026-12-03T16:00:00.000Z",
      targetHours: 5,
    });
    expect(secondTare.lockInStats.totalMs).toBe(0);
    expect(secondTare.lockInTare).toEqual({
      taredAt: "2026-12-03T16:00:00.000Z",
      previousTotalMs: 9_000_000,
      lifetimeMs: 14_400_000,
      targetHours: 5,
      targetMs: 18_000_000,
    });
  });

  it("whitelists targetHours/targetMs in sanitizeElement and wires service + useFacets hook", () => {
    const serviceSrc = fs.readFileSync(path.join(ROOT, "services/facets.js"), "utf8");
    const hookSrc = fs.readFileSync(path.join(ROOT, "hooks/useFacets.js"), "utf8");

    expect(serviceSrc).toContain("computeTareSubfacetStats");
    expect(serviceSrc).toContain("computeUpdateSubfacetTargetHours");
    expect(serviceSrc).toContain("targetHours: normalizedHours");
    expect(serviceSrc).toContain("export async function tareSubfacetLockInTime");
    expect(serviceSrc).toContain("export async function updateSubfacetLockInGoal");

    expect(hookSrc).toContain("tareSubfacetLockInTime as apiTareSubfacetLockInTime");
    expect(hookSrc).toContain("updateSubfacetLockInGoal as apiUpdateSubfacetLockInGoal");
    expect(hookSrc).toContain("const tareLockInTime = useCallback");
    expect(hookSrc).toContain("const updateLockInGoal = useCallback");
    expect(hookSrc).toContain("updateLockInGoal,");
  });

  it("renders SubfacetLockInTimeSection with goal progress bar and mounts it in LockInWorkspace and FacetsWorkspace", () => {
    const sectionSrc = fs.readFileSync(
      path.join(ROOT, "components/account/SubfacetLockInTimeSection.jsx"),
      "utf8"
    );
    const lockInSrc = fs.readFileSync(
      path.join(ROOT, "components/account/LockInWorkspace.jsx"),
      "utf8"
    );
    const facetsSrc = fs.readFileSync(
      path.join(ROOT, "components/facets/FacetsWorkspace.jsx"),
      "utf8"
    );

    expect(sectionSrc).toContain("formatLockInClockHMS");
    expect(sectionSrc).toContain("computeLockInGoalProgress");
    expect(sectionSrc).toContain('role="progressbar"');
    expect(sectionSrc).toContain("Objetivo de horas");
    expect(sectionSrc).toContain("Tarar a cero");
    expect(sectionSrc).toContain("min-h-[44px]");

    expect(lockInSrc).toContain("SubfacetLockInTimeSection");
    expect(lockInSrc).toContain("onTareTime={tareLockInTime}");
    expect(lockInSrc).toContain("onUpdateGoal={updateLockInGoal}");

    expect(facetsSrc).toContain("SubfacetLockInTimeSection");
    expect(facetsSrc).toContain("setActiveTab('time')");
    expect(facetsSrc).toContain("activeTab === 'time'");
    expect(facetsSrc).toContain("onTareTime={tareLockInTime}");
    expect(facetsSrc).toContain("onUpdateGoal={updateLockInGoal}");
  });
});
