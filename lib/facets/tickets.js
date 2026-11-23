/**
 * @file lib/facets/tickets.js
 * Motor de niveles basado en tickets por subfaceta:
 *   - Subir de nivel 1 → 2: 20 tickets
 *   - Subir de nivel 2 → 3: 30 tickets
 *   - Subir de nivel 3 → 4: 40 tickets
 *   - Subir de nivel 4 → 5 (máximo): 50 tickets
 *
 * Modos de conseguir 1 ticket:
 *   1. Manual (`+` en la sección permitiendo añadir concepto)
 *   2. Completar 1 hora (60 min) de Lock-in en esa subfaceta (acumulable entre sesiones)
 *   3. Completar 1 tarea del calendario asociada a esa subfaceta
 *
 * Todo cambio queda registrado con fecha (`Europe/Madrid`) y concepto en `ticketHistory`.
 */

export const MAX_SUBFACET_LEVEL = 5;
export const LOCKIN_MS_PER_TICKET = 60 * 60 * 1000; // 1 hora
export const MAX_TICKET_HISTORY = 120;

export const DEFAULT_LEVEL_TICKET_TARGETS = Object.freeze({
  1: 20,
  2: 30,
  3: 40,
  4: 50,
});

export const TICKET_SOURCES = Object.freeze({
  MANUAL: 'manual',
  LOCK_IN_HOUR: 'lock_in_hour',
  CALENDAR_TASK: 'calendar_task',
});

export function getMadridDateStr(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now instanceof Date ? now : new Date(now));
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getTicketsNeededForLevel(level, customTargets = null) {
  const lvl = Math.max(1, Math.min(MAX_SUBFACET_LEVEL, Math.round(Number(level) || 1)));
  if (lvl >= MAX_SUBFACET_LEVEL) return 0;
  const override = customTargets && Number(customTargets[lvl]);
  if (Number.isFinite(override) && override > 0) return Math.round(override);
  return DEFAULT_LEVEL_TICKET_TARGETS[lvl] || 50;
}

export function getSubfacetTicketProgress(element = {}) {
  const level = Math.max(1, Math.min(MAX_SUBFACET_LEVEL, Math.round(Number(element?.level) || 1)));
  const isMaxLevel = level >= MAX_SUBFACET_LEVEL;
  const customTargets = element?.ticketTargets || null;
  const target = getTicketsNeededForLevel(level, customTargets);
  const tickets = Math.max(0, Math.round(Number(element?.tickets) || 0));
  const totalTicketsEarned = Math.max(0, Math.round(Number(element?.totalTicketsEarned) || tickets));
  const lockInCreditMs = Math.max(0, Math.round(Number(element?.lockInCreditMs) || 0));
  const remainingLockInMsToNextTicket = Math.max(0, LOCKIN_MS_PER_TICKET - (lockInCreditMs % LOCKIN_MS_PER_TICKET));
  const pct = isMaxLevel ? 100 : target > 0 ? Math.min(100, Math.round((tickets / target) * 100)) : 0;
  const history = Array.isArray(element?.ticketHistory) ? element.ticketHistory : [];

  return {
    level,
    maxLevel: MAX_SUBFACET_LEVEL,
    isMaxLevel,
    tickets,
    target,
    pct,
    totalTicketsEarned,
    lockInCreditMs,
    remainingLockInMsToNextTicket,
    history,
  };
}

/**
 * Aplica un delta entero de tickets a una subfaceta, gestionando ascensos de nivel
 * según los objetivos 20 / 30 / 40 / 50 y guardando el registro fechado en `ticketHistory`.
 */
export function applyTicketDeltaToElement(
  element = {},
  {
    deltaTickets = 0,
    source = TICKET_SOURCES.MANUAL,
    concept = '',
    recordedAt = new Date().toISOString(),
    taskId = null,
    sessionId = null,
    durationMs = null,
  } = {}
) {
  const step = Math.round(Number(deltaTickets) || 0);
  const customTargets = element?.ticketTargets || null;
  let level = Math.max(1, Math.min(MAX_SUBFACET_LEVEL, Math.round(Number(element?.level) || 1)));
  let tickets = Math.max(0, Math.round(Number(element?.tickets) || 0));
  let totalTicketsEarned = Math.max(0, Math.round(Number(element?.totalTicketsEarned) || 0));
  const prevLevel = level;
  const prevTickets = tickets;

  if (step > 0) {
    tickets += step;
    totalTicketsEarned += step;
    while (level < MAX_SUBFACET_LEVEL) {
      const needed = getTicketsNeededForLevel(level, customTargets);
      if (tickets >= needed) {
        tickets -= needed;
        level += 1;
      } else {
        break;
      }
    }
  } else if (step < 0) {
    let remainingDrop = Math.abs(step);
    totalTicketsEarned = Math.max(0, totalTicketsEarned - remainingDrop);
    while (remainingDrop > 0) {
      if (tickets >= remainingDrop) {
        tickets -= remainingDrop;
        remainingDrop = 0;
      } else if (level > 1) {
        remainingDrop -= tickets;
        level -= 1;
        tickets = getTicketsNeededForLevel(level, customTargets);
      } else {
        tickets = 0;
        remainingDrop = 0;
      }
    }
  }

  const targetAfter = getTicketsNeededForLevel(level, customTargets);
  const iso = String(recordedAt || new Date().toISOString());
  const dateStr = getMadridDateStr(iso);

  const defaultConcept =
    source === TICKET_SOURCES.LOCK_IN_HOUR
      ? '1 hora completada de Lock In'
      : source === TICKET_SOURCES.CALENDAR_TASK
      ? 'Tarea de calendario completada'
      : 'Aporte manual';

  const prevHistory = Array.isArray(element?.ticketHistory) ? element.ticketHistory : [];
  let nextHistory = prevHistory;

  if (step !== 0) {
    const entry = {
      id: `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: dateStr,
      recordedAt: iso,
      source: String(source || TICKET_SOURCES.MANUAL),
      concept: String(concept || defaultConcept).trim().slice(0, 140),
      tickets: step,
      levelBefore: prevLevel,
      levelAfter: level,
      ticketsAfter: tickets,
      targetAfter,
      ...(taskId ? { taskId: String(taskId).slice(0, 120) } : {}),
      ...(sessionId ? { sessionId: String(sessionId).slice(0, 120) } : {}),
      ...(Number.isFinite(Number(durationMs)) && Number(durationMs) > 0
        ? { durationMs: Math.round(Number(durationMs)) }
        : {}),
    };
    nextHistory = [entry, ...prevHistory].slice(0, MAX_TICKET_HISTORY);
  }

  return {
    level,
    tickets,
    totalTicketsEarned,
    ticketTargets: customTargets || { ...DEFAULT_LEVEL_TICKET_TARGETS },
    ticketHistory: nextHistory,
    leveledUp: level > prevLevel,
    previousLevel: prevLevel,
    previousTickets: prevTickets,
    targetAfter,
    entry: nextHistory[0] || null,
  };
}

/**
 * Acumula milisegundos de Lock-in en la subfaceta y concede +1 ticket por cada hora completa (60 min).
 */
export function applyLockInDurationTickets(
  element = {},
  durationMs = 0,
  { mode = 'crono', recordedAt = new Date().toISOString(), sessionId = null } = {}
) {
  const safeMs = Math.max(0, Math.round(Number(durationMs) || 0));
  const prevCreditMs = Math.max(0, Math.round(Number(element?.lockInCreditMs) || 0));
  const sumMs = prevCreditMs + safeMs;
  const ticketsEarned = Math.floor(sumMs / LOCKIN_MS_PER_TICKET);
  const nextCreditMs = sumMs % LOCKIN_MS_PER_TICKET;

  if (ticketsEarned <= 0) {
    return {
      ticketsEarned: 0,
      lockInCreditMs: nextCreditMs,
      patch: { lockInCreditMs: nextCreditMs },
      entry: null,
      leveledUp: false,
    };
  }

  const conceptLabel =
    ticketsEarned === 1
      ? `1h de Lock In (${mode})`
      : `${ticketsEarned}h de Lock In (${mode})`;

  const ticketResult = applyTicketDeltaToElement(element, {
    deltaTickets: ticketsEarned,
    source: TICKET_SOURCES.LOCK_IN_HOUR,
    concept: conceptLabel,
    recordedAt,
    sessionId,
    durationMs: safeMs,
  });

  return {
    ticketsEarned,
    lockInCreditMs: nextCreditMs,
    patch: {
      level: ticketResult.level,
      tickets: ticketResult.tickets,
      totalTicketsEarned: ticketResult.totalTicketsEarned,
      ticketTargets: ticketResult.ticketTargets,
      ticketHistory: ticketResult.ticketHistory,
      lockInCreditMs: nextCreditMs,
    },
    level: ticketResult.level,
    tickets: ticketResult.tickets,
    targetAfter: ticketResult.targetAfter,
    leveledUp: ticketResult.leveledUp,
    entry: ticketResult.entry,
  };
}
