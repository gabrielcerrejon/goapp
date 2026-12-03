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
 * Formatea una duración en milisegundos como reloj tabular HH:MM:SS (ej: "00:00:00", "01:25:04").
 */
export function formatLockInClockHMS(totalMs) {
  const safeMs = Math.max(0, Math.floor(Number(totalMs) || 0));
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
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

/**
 * Normaliza un objetivo de horas de trabajo para una subfaceta (null si no hay objetivo activo).
 */
export function normalizeLockInTargetHours(targetHours) {
  if (targetHours === null || targetHours === undefined || targetHours === "") {
    return null;
  }
  const num = Number(targetHours);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  const clamped = Math.min(10000, Math.max(0.05, num));
  return Math.round(clamped * 100) / 100;
}

/**
 * Tara (pone a cero) el contador de tiempo de Lock in para una subfaceta concreta,
 * conservando niveles, tickets y el acumulado histórico previo en `lockInTare`,
 * y permitiendo fijar un objetivo de horas de trabajo (`targetHours`).
 */
export function computeTareSubfacetStats(
  element = {},
  { taredAt = new Date().toISOString(), targetHours = null } = {}
) {
  const prevStats = element?.lockInStats && typeof element.lockInStats === "object"
    ? element.lockInStats
    : {};
  const prevTotalMs = Math.max(0, Math.round(Number(prevStats.totalMs) || 0));
  const prevTare = element?.lockInTare && typeof element.lockInTare === "object"
    ? element.lockInTare
    : {};
  const prevLifetimeMs = Math.max(0, Math.round(Number(prevTare.lifetimeMs) || 0));
  const normalizedTargetHours = normalizeLockInTargetHours(targetHours);
  const targetMs = normalizedTargetHours ? Math.round(normalizedTargetHours * 3_600_000) : 0;

  return {
    lockInStats: {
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
    },
    lockInSessions: [],
    lockInTare: {
      taredAt: String(taredAt || new Date().toISOString()),
      previousTotalMs: prevTotalMs,
      lifetimeMs: prevLifetimeMs + prevTotalMs,
      targetHours: normalizedTargetHours,
      targetMs,
    },
  };
}

/**
 * Actualiza únicamente el objetivo de horas de una subfaceta sin reiniciar a cero
 * el tiempo ya acumulado en el contador actual.
 */
export function computeUpdateSubfacetTargetHours(
  element = {},
  { targetHours = null } = {}
) {
  const prevTare = element?.lockInTare && typeof element.lockInTare === "object"
    ? element.lockInTare
    : {};
  const normalizedTargetHours = normalizeLockInTargetHours(targetHours);
  const targetMs = normalizedTargetHours ? Math.round(normalizedTargetHours * 3_600_000) : 0;

  return {
    lockInTare: {
      taredAt: prevTare.taredAt ? String(prevTare.taredAt) : "",
      previousTotalMs: Math.max(0, Math.round(Number(prevTare.previousTotalMs) || 0)),
      lifetimeMs: Math.max(0, Math.round(Number(prevTare.lifetimeMs) || 0)),
      targetHours: normalizedTargetHours,
      targetMs,
    },
  };
}

/**
 * Calcula el porcentaje y tiempo restante hacia el objetivo de horas en Lock in.
 */
export function computeLockInGoalProgress(element = {}, { liveUnsavedMs = 0 } = {}) {
  const stats = element?.lockInStats && typeof element.lockInStats === "object"
    ? element.lockInStats
    : {};
  const tare = element?.lockInTare && typeof element.lockInTare === "object"
    ? element.lockInTare
    : {};

  const savedMs = Math.max(0, Math.round(Number(stats.totalMs) || 0));
  const safeLiveMs = Math.max(0, Math.round(Number(liveUnsavedMs) || 0));
  const combinedMs = savedMs + safeLiveMs;

  const targetHours = normalizeLockInTargetHours(tare.targetHours);
  const targetMsFromField = Math.max(0, Math.round(Number(tare.targetMs) || 0));
  const targetMs = targetHours
    ? Math.round(targetHours * 3_600_000)
    : targetMsFromField;

  const hasTarget = targetMs > 0;
  const savedPercent = hasTarget
    ? Math.min(100, Math.round((savedMs / targetMs) * 1000) / 10)
    : 0;
  const livePercent = hasTarget
    ? Math.min(100, Math.round((combinedMs / targetMs) * 1000) / 10)
    : 0;

  return {
    savedMs,
    liveUnsavedMs: safeLiveMs,
    combinedMs,
    targetHours: targetHours || (targetMs > 0 ? Math.round((targetMs / 3_600_000) * 100) / 100 : null),
    targetMs,
    hasTarget,
    savedPercent,
    livePercent,
    remainingMs: hasTarget ? Math.max(0, targetMs - savedMs) : 0,
    liveRemainingMs: hasTarget ? Math.max(0, targetMs - combinedMs) : 0,
    overflowMs: hasTarget && savedMs > targetMs ? savedMs - targetMs : 0,
    isCompleted: hasTarget && savedMs >= targetMs,
    isLiveCompleted: hasTarget && combinedMs >= targetMs,
  };
}


