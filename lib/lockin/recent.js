/**
 * @file lib/lockin/recent.js
 * Persistencia ligera y lectura del instrumento más reciente usado en "Lock in"
 * (Crono, Tempo o Pomodoro), con respaldo desde las sesiones guardadas en facetas.
 */

export const LOCKIN_RECENT_STORAGE_PREFIX = "ygt_lockin_recent_";
export const LOCKIN_RECENT_EVENT = "ygt:lockin_recent_updated";

const VALID_MODES = new Set(["crono", "tempo", "pomo"]);

function normalizeMode(raw) {
  const m = String(raw || "").trim().toLowerCase();
  if (m === "stopwatch") return "crono";
  return VALID_MODES.has(m) ? m : "crono";
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeTarget(raw) {
  if (!raw || !raw.facetId || !raw.elementId) return null;
  return {
    facetId: String(raw.facetId),
    facetName: String(raw.facetName || "Dimensión"),
    elementId: String(raw.elementId),
    elementName: String(raw.elementName || "Elemento"),
  };
}

export function saveRecentLockInUsage(uid, payload = {}) {
  const mode = normalizeMode(payload.mode);
  const entry = {
    mode,
    tempoMinutes: clampInt(payload.tempoMinutes, 1, 180, 25),
    pomoCycles: clampInt(payload.pomoCycles, 1, 12, 4),
    pomoFocusMin: clampInt(payload.pomoFocusMin, 5, 90, 25),
    pomoRestMin: clampInt(payload.pomoRestMin, 0, 30, 5),
    target: normalizeTarget(payload.target),
    usedAtMs: Number(payload.usedAtMs) || Date.now(),
  };

  if (typeof window !== "undefined") {
    try {
      const key = `${LOCKIN_RECENT_STORAGE_PREFIX}${uid || "anon"}`;
      window.localStorage.setItem(key, JSON.stringify(entry));
      window.dispatchEvent(new CustomEvent(LOCKIN_RECENT_EVENT, { detail: entry }));
    } catch {
      // Ignore storage errors
    }
  }

  return entry;
}

export function findLatestSessionFromFacets(facets = []) {
  if (!Array.isArray(facets) || facets.length === 0) return null;
  let latest = null;
  let latestTs = -1;

  for (const facet of facets) {
    const elements = Array.isArray(facet?.elements) ? facet.elements : [];
    for (const el of elements) {
      const sessions = Array.isArray(el?.lockInSessions) ? el.lockInSessions : [];
      for (const sess of sessions) {
        const ts = Date.parse(sess?.recordedAt || "");
        const safeTs = Number.isFinite(ts) ? ts : 0;
        if (safeTs >= latestTs) {
          latestTs = safeTs;
          latest = {
            mode: normalizeMode(sess?.mode),
            tempoMinutes:
              sess?.mode === "tempo" && sess?.durationMs
                ? clampInt(Math.round(sess.durationMs / 60000), 1, 180, 25)
                : 25,
            pomoCycles: 4,
            pomoFocusMin: 25,
            pomoRestMin: 5,
            target: {
              facetId: facet.id,
              facetName: facet.name || "Dimensión",
              elementId: el.id,
              elementName: el.name || "Elemento",
            },
            usedAtMs: safeTs || Date.now(),
            source: "history",
          };
        }
      }
    }
  }

  return latest;
}

export function readRecentLockInUsage(uid, facets = []) {
  let localEntry = null;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(
        `${LOCKIN_RECENT_STORAGE_PREFIX}${uid || "anon"}`
      );
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          localEntry = {
            mode: normalizeMode(parsed.mode),
            tempoMinutes: clampInt(parsed.tempoMinutes, 1, 180, 25),
            pomoCycles: clampInt(parsed.pomoCycles, 1, 12, 4),
            pomoFocusMin: clampInt(parsed.pomoFocusMin, 5, 90, 25),
            pomoRestMin: clampInt(parsed.pomoRestMin, 0, 30, 5),
            target: normalizeTarget(parsed.target),
            usedAtMs: Number(parsed.usedAtMs) || 0,
            source: "local",
          };
        }
      }
    } catch {
      localEntry = null;
    }
  }

  const historyEntry = findLatestSessionFromFacets(facets);

  if (localEntry && historyEntry) {
    return localEntry.usedAtMs >= historyEntry.usedAtMs ? localEntry : historyEntry;
  }
  if (localEntry) return localEntry;
  if (historyEntry) return historyEntry;

  return {
    mode: "crono",
    tempoMinutes: 25,
    pomoCycles: 4,
    pomoFocusMin: 25,
    pomoRestMin: 5,
    target: null,
    usedAtMs: 0,
    source: "default",
  };
}

export function buildLockInAutostartHref(locale = "es-ES", recent = {}) {
  const mode = normalizeMode(recent.mode);
  const params = new URLSearchParams();
  params.set("autostart", mode);

  if (mode === "tempo") {
    params.set("minutes", String(clampInt(recent.tempoMinutes, 1, 180, 25)));
  } else if (mode === "pomo") {
    params.set("cycles", String(clampInt(recent.pomoCycles, 1, 12, 4)));
    params.set("focus", String(clampInt(recent.pomoFocusMin, 5, 90, 25)));
    params.set("rest", String(clampInt(recent.pomoRestMin, 0, 30, 5)));
  }

  if (recent.target?.facetId && recent.target?.elementId) {
    params.set("facetId", String(recent.target.facetId));
    params.set("elementId", String(recent.target.elementId));
  }

  return `/${locale}/account/lock-in?${params.toString()}`;
}

export function getLockInRecentMeta(recent = {}) {
  const mode = normalizeMode(recent.mode);
  if (mode === "tempo") {
    return {
      mode: "tempo",
      title: `Tempo · ${clampInt(recent.tempoMinutes, 1, 180, 25)} min`,
    };
  }
  if (mode === "pomo") {
    const focus = clampInt(recent.pomoFocusMin, 5, 90, 25);
    const rest = clampInt(recent.pomoRestMin, 0, 30, 5);
    return {
      mode: "pomo",
      title: rest > 0 ? `Pomodoro · ${focus}/${rest} min` : `Pomodoro · ${focus} min`,
    };
  }
  return {
    mode: "crono",
    title: "Crono",
  };
}
