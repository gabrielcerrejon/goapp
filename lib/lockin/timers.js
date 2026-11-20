/**
 * Pure formatting and state-machine utilities for the "Lock in" focus suite:
 * - Precision stopwatch (ms resolution)
 * - Tempo fullscreen countdown
 * - Pomodoro cycle state machine (focus/granate <-> break/verdoso)
 */

function pad2(value) {
  return String(Math.max(0, Math.floor(Number(value) || 0))).padStart(2, '0');
}

function pad3(value) {
  return String(Math.max(0, Math.floor(Number(value) || 0))).padStart(3, '0');
}

/**
 * Formats elapsed milliseconds into static tabular segments so digits never shift at 60fps.
 */
export function formatStopwatchParts(elapsedMs) {
  const safeMs = Math.max(0, Math.floor(Number(elapsedMs) || 0));
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const milliseconds = safeMs % 1000;

  return {
    hours: pad2(hours),
    minutes: pad2(minutes),
    seconds: pad2(seconds),
    milliseconds: pad3(milliseconds),
    showHours: hours > 0,
  };
}

/**
 * Computes monotonic stopwatch elapsed milliseconds across active tabs,
 * backgrounded tabs, Document PiP windows, and iOS background transitions.
 */
export function computeStopwatchElapsedMs({
  accumulatedMs = 0,
  startedAtMs = null,
  nowMs = Date.now(),
  isRunning = false,
}) {
  const safeAccumulated = Math.max(0, Number(accumulatedMs) || 0);
  if (!isRunning || !Number.isFinite(startedAtMs)) {
    return safeAccumulated;
  }
  const delta = Math.max(0, (Number(nowMs) || 0) - startedAtMs);
  return safeAccumulated + delta;
}

/**
 * Formats elapsed milliseconds into a compact single string (MM:SS.mmm or HH:MM:SS.mmm).
 */
export function formatStopwatchCompactString(elapsedMs) {
  const parts = formatStopwatchParts(elapsedMs);
  const prefix = parts.showHours ? `${parts.hours}:` : '';
  return `${prefix}${parts.minutes}:${parts.seconds}.${parts.milliseconds}`;
}

/**
 * Formats remaining milliseconds into MM:SS (ceiling second so 59.1s reads 01:00 -> 00:59 cleanly).
 */
export function formatCountdownMMSS(remainingMs) {
  const safeMs = Math.max(0, Number(remainingMs) || 0);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

/**
 * Computes remaining ms monotonically while paused or running.
 */
export function computeRemainingMs({ durationMs, endTimestampMs, nowMs, pausedRemainingMs, isRunning }) {
  if (!isRunning) {
    return Math.max(0, Number(pausedRemainingMs ?? durationMs) || 0);
  }
  if (!Number.isFinite(endTimestampMs)) {
    return Math.max(0, Number(durationMs) || 0);
  }
  return Math.max(0, endTimestampMs - nowMs);
}

/**
 * Advances the Pomodoro state machine when a phase hits 0ms.
 * - While in 'focus': if `hasBreak` (`restMinutes > 0`) and not yet past final cycle,
 *   transitions to 'break' (verdoso) when either `cycle < totalCycles` or `breakAfterFinalCycle` is true.
 * - While in 'break': advances to next cycle's 'focus' (granate), or finishes if last cycle completed.
 */
export function advancePomodoroPhase({
  phase,
  currentCycle,
  totalCycles,
  focusMinutes,
  restMinutes,
  breakAfterFinalCycle = false,
}) {
  const safeTotal = Math.max(1, Math.min(12, Math.floor(Number(totalCycles) || 1)));
  const safeCycle = Math.max(1, Math.min(safeTotal, Math.floor(Number(currentCycle) || 1)));
  const safeFocusMs = Math.max(1, Number(focusMinutes) || 25) * 60 * 1000;
  const safeRestMs = Math.max(0, Number(restMinutes) || 0) * 60 * 1000;

  if (phase === 'focus') {
    const shouldEnterBreak =
      safeRestMs > 0 && (safeCycle < safeTotal || breakAfterFinalCycle);
    if (shouldEnterBreak) {
      return {
        phase: 'break',
        currentCycle: safeCycle,
        durationMs: safeRestMs,
        completed: false,
      };
    }

    if (safeCycle < safeTotal) {
      return {
        phase: 'focus',
        currentCycle: safeCycle + 1,
        durationMs: safeFocusMs,
        completed: false,
      };
    }

    return {
      phase: 'completed',
      currentCycle: safeTotal,
      durationMs: 0,
      completed: true,
    };
  }

  if (phase === 'break') {
    if (safeCycle < safeTotal) {
      return {
        phase: 'focus',
        currentCycle: safeCycle + 1,
        durationMs: safeFocusMs,
        completed: false,
      };
    }
    return {
      phase: 'completed',
      currentCycle: safeTotal,
      durationMs: 0,
      completed: true,
    };
  }

  return {
    phase: 'completed',
    currentCycle: safeTotal,
    durationMs: 0,
    completed: true,
  };
}
