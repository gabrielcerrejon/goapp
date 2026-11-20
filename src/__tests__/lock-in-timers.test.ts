import { describe, it, expect } from 'vitest';
import {
  formatStopwatchParts,
  formatCountdownMMSS,
  computeRemainingMs,
  advancePomodoroPhase,
} from '../../lib/lockin/timers';

describe('Lock in Timers Engine (Cronómetro · Tempo · Pomo)', () => {
  it('formatea el cronómetro con precisión al milisegundo y ancho constante', () => {
    expect(formatStopwatchParts(0)).toEqual({
      hours: '00',
      minutes: '00',
      seconds: '00',
      milliseconds: '000',
      showHours: false,
    });

    expect(formatStopwatchParts(65432)).toEqual({
      hours: '00',
      minutes: '01',
      seconds: '05',
      milliseconds: '432',
      showHours: false,
    });

    expect(formatStopwatchParts(3661009)).toEqual({
      hours: '01',
      minutes: '01',
      seconds: '01',
      milliseconds: '009',
      showHours: true,
    });
  });

  it('formatea Tempo MM:SS con techo limpio por segundo', () => {
    expect(formatCountdownMMSS(25 * 60 * 1000)).toBe('25:00');
    expect(formatCountdownMMSS(59001)).toBe('01:00');
    expect(formatCountdownMMSS(59000)).toBe('00:59');
    expect(formatCountdownMMSS(0)).toBe('00:00');
  });

  it('calcula tiempo restante en marcha o en pausa', () => {
    expect(
      computeRemainingMs({
        durationMs: 60000,
        endTimestampMs: 100000,
        nowMs: 75000,
        pausedRemainingMs: 60000,
        isRunning: true,
      })
    ).toBe(25000);

    expect(
      computeRemainingMs({
        durationMs: 60000,
        endTimestampMs: 100000,
        nowMs: 90000,
        pausedRemainingMs: 42000,
        isRunning: false,
      })
    ).toBe(42000);
  });

  it('alterna Pomodoro entre foco granate y descanso verdoso por ciclo', () => {
    // Ciclo 1 de 2 termina foco -> entra descanso (verdoso)
    const afterFocus1 = advancePomodoroPhase({
      phase: 'focus',
      currentCycle: 1,
      totalCycles: 2,
      focusMinutes: 25,
      restMinutes: 5,
    });
    expect(afterFocus1).toEqual({
      phase: 'break',
      currentCycle: 1,
      durationMs: 5 * 60 * 1000,
      completed: false,
    });

    // Termina descanso del ciclo 1 -> pasa a foco del ciclo 2 (granate)
    const afterBreak1 = advancePomodoroPhase({
      phase: 'break',
      currentCycle: 1,
      totalCycles: 2,
      focusMinutes: 25,
      restMinutes: 5,
    });
    expect(afterBreak1).toEqual({
      phase: 'focus',
      currentCycle: 2,
      durationMs: 25 * 60 * 1000,
      completed: false,
    });

    // Termina foco del último ciclo (2 de 2) -> sesión completada
    const afterFocus2 = advancePomodoroPhase({
      phase: 'focus',
      currentCycle: 2,
      totalCycles: 2,
      focusMinutes: 25,
      restMinutes: 5,
    });
    expect(afterFocus2.completed).toBe(true);
    expect(afterFocus2.phase).toBe('completed');
  });

  it('omite descanso verdoso cuando restMinutes es 0 y encadena ciclos directos', () => {
    const nextDirect = advancePomodoroPhase({
      phase: 'focus',
      currentCycle: 1,
      totalCycles: 3,
      focusMinutes: 25,
      restMinutes: 0,
    });
    expect(nextDirect).toEqual({
      phase: 'focus',
      currentCycle: 2,
      durationMs: 25 * 60 * 1000,
      completed: false,
    });
  });
});
