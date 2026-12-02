/**
 * @file lib/lockin/stats.js
 * Utilidades puras para estadísticas de tiempo invertido y autoevaluación
 * de productividad por subfaceta en el módulo "Lock in".
 */

const MAX_RECENT_SESSIONS = 25;

/**
 * Formatea una duración en milisegundos de forma compacta y legible (ej: "45s", "12m 30s", "2h 15m").
 */
export function formatInvestedTime(totalMs) {
  const safeMs = Math.max(0, Math.floor(Number(totalMs) || 0));
  const totalSeconds = Math.floor(safeMs / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

/**
 * Devuelve un color CSS progresivamente más intenso conforme `percent` avanza hacia la derecha (0 -> 100).
 * Si recibe `colorMeta` (color de faceta o `'accent'`), deriva el tono del color elegido en lugar de azul fijo.
 */
export function getProductivityBlueColor(percent, colorMeta = null) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0)) / 100;
  if (colorMeta === "accent") {
    const strongPct = Math.round(40 + p * 60);
    return `color-mix(in srgb, rgb(var(--ygt-accent-600, 2 132 199)) ${strongPct}%, var(--ygt-accent-soft, #7dd3fc))`;
  }
  if (colorMeta?.hex) {
    const strongPct = Math.round(40 + p * 60);
    return `color-mix(in srgb, ${colorMeta.hex} ${strongPct}%, ${colorMeta.softStart || "#e5e7eb"})`;
  }
  // Hue transita suavemente de 215 a 221; Saturación de 16% -> 96%; Luminosidad de 76% -> 46%
  const hue = Math.round(212 + p * 10);
  const sat = Math.round(16 + p * 82);
  const light = Math.round(74 - p * 27);
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

/**
 * Genera el degradado lineal horizontal para el relleno de la barra de productividad hasta `percent`.
 */
export function getProductivityBarGradient(percent, colorMeta = null) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  if (colorMeta === "accent") {
    return "linear-gradient(90deg, var(--ygt-accent-soft, #7dd3fc) 0%, var(--ygt-accent-soft-end, #38bdf8) 55%, rgb(var(--ygt-accent-600, 2 132 199)) 100%)";
  }
  if (colorMeta?.hex) {
    const start = colorMeta.softStart || colorMeta.hex;
    const mid = colorMeta.softEnd || colorMeta.hex;
    return `linear-gradient(90deg, ${start} 0%, ${mid} 55%, ${colorMeta.hex} 100%)`;
  }
  const startColor = "hsl(212, 22%, 82%)";
  const midColor = getProductivityBlueColor(Math.max(15, p * 0.55));
  const endColor = getProductivityBlueColor(p);
  return `linear-gradient(90deg, ${startColor} 0%, ${midColor} 50%, ${endColor} 100%)`;
}

/**
 * Calcula el nuevo estado de `lockInStats` y `lockInSessions` para una subfaceta
 * tras completar y autoevaluar una sesión de Crono, Tempo o Pomodoro.
 */
export function computeNextSubfacetStats(
  element = {},
  { mode = "crono", durationMs = 0, productivity = 50, recordedAt = new Date().toISOString() } = {}
) {
  const safeDurationMs = Math.max(1000, Math.floor(Number(durationMs) || 0));
  const safeProductivity = Math.max(0, Math.min(100, Math.round(Number(productivity) || 0)));
  const safeMode = mode === "tempo" || mode === "pomo" ? mode : "crono";

  const prevStats =
    element?.lockInStats && typeof element.lockInStats === "object"
      ? element.lockInStats
      : {};

  const prevTotalMs = Math.max(0, Number(prevStats.totalMs) || 0);
  const prevCount = Math.max(0, Number(prevStats.sessionCount) || 0);
  const prevAvg = Number(prevStats.avgProductivity);
  const prevBest = Number(prevStats.bestProductivity) || 0;
  const prevByMode =
    prevStats.byMode && typeof prevStats.byMode === "object" ? prevStats.byMode : {};

  const nextTotalMs = prevTotalMs + safeDurationMs;
  const nextCount = prevCount + 1;

  // Media ponderada por duración invertida (si prevTotalMs es 0, toma la puntuación actual directamente)
  const validPrevAvg = Number.isFinite(prevAvg) ? prevAvg : safeProductivity;
  const nextAvg =
    prevTotalMs > 0
      ? Math.round(
          (validPrevAvg * prevTotalMs + safeProductivity * safeDurationMs) / nextTotalMs
        )
      : safeProductivity;

  const nextByMode = {
    cronoMs: (Number(prevByMode.cronoMs) || 0) + (safeMode === "crono" ? safeDurationMs : 0),
    tempoMs: (Number(prevByMode.tempoMs) || 0) + (safeMode === "tempo" ? safeDurationMs : 0),
    pomoMs: (Number(prevByMode.pomoMs) || 0) + (safeMode === "pomo" ? safeDurationMs : 0),
  };

  const sessionEntry = {
    id: `li_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mode: safeMode,
    durationMs: safeDurationMs,
    productivity: safeProductivity,
    recordedAt: String(recordedAt || new Date().toISOString()),
  };

  const prevSessions = Array.isArray(element?.lockInSessions) ? element.lockInSessions : [];
  const nextSessions = [sessionEntry, ...prevSessions].slice(0, MAX_RECENT_SESSIONS);

  return {
    lockInStats: {
      totalMs: nextTotalMs,
      sessionCount: nextCount,
      avgProductivity: Math.max(0, Math.min(100, nextAvg)),
      lastProductivity: safeProductivity,
      bestProductivity: Math.max(prevBest, safeProductivity),
      lastSessionAt: sessionEntry.recordedAt,
      byMode: nextByMode,
    },
    lockInSessions: nextSessions,
    sessionEntry,
  };
}

/**
 * Agrega estadísticas de tiempo invertido y productividad de todas las subfacetas de una carpeta (faceta).
 */
export function aggregateFacetLockInStats(facet = {}) {
  const elements = Array.isArray(facet?.elements) ? facet.elements : [];
  let totalMs = 0;
  let sessionCount = 0;
  let weightedProdSum = 0;

  for (const el of elements) {
    const st = el?.lockInStats;
    if (!st || typeof st !== "object") continue;
    const ms = Math.max(0, Number(st.totalMs) || 0);
    const count = Math.max(0, Number(st.sessionCount) || 0);
    const avg = Number(st.avgProductivity) || 0;
    totalMs += ms;
    sessionCount += count;
    weightedProdSum += avg * ms;
  }

  return {
    totalMs,
    sessionCount,
    avgProductivity: totalMs > 0 ? Math.round(weightedProdSum / totalMs) : null,
  };
}
