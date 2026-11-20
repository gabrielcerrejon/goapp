import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatStopwatchParts,
  formatStopwatchCompactString,
  computeStopwatchElapsedMs,
  formatCountdownMMSS,
  computeRemainingMs,
  advancePomodoroPhase,
} from '../../lib/lockin/timers';
import {
  detectStopwatchPipCapabilities,
  clampFloatingPosition,
  drawStopwatchCanvasFrame,
  getDocumentPipStyles,
} from '../../lib/lockin/pip';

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

  it('calcula tiempo transcurrido del cronómetro de forma monótona en marcha o pausa', () => {
    expect(
      computeStopwatchElapsedMs({
        accumulatedMs: 12000,
        startedAtMs: 50000,
        nowMs: 54321,
        isRunning: true,
      })
    ).toBe(16321);

    expect(
      computeStopwatchElapsedMs({
        accumulatedMs: 12000,
        startedAtMs: 50000,
        nowMs: 49000, // protección frente a retrocesos de reloj NTP
        isRunning: true,
      })
    ).toBe(12000);

    expect(
      computeStopwatchElapsedMs({
        accumulatedMs: 8500,
        startedAtMs: 50000,
        nowMs: 99999,
        isRunning: false,
      })
    ).toBe(8500);

    expect(formatStopwatchCompactString(65432)).toBe('01:05.432');
    expect(formatStopwatchCompactString(3661009)).toBe('01:01:01.009');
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

describe('Lock in Crono Detachable Mini-Player (Desktop Document PiP + iPhone Video PiP + Floating Fallback)', () => {
  it('selecciona Document PiP en ordenadores Chromium compatibles', () => {
    const caps = detectStopwatchPipCapabilities(
      {
        documentPictureInPicture: { requestWindow: vi.fn() },
        HTMLVideoElement: { prototype: { requestPictureInPicture: vi.fn() } },
        HTMLCanvasElement: { prototype: { captureStream: vi.fn() } },
      } as any,
      { pictureInPictureEnabled: true } as any,
      {
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        platform: 'MacIntel',
        maxTouchPoints: 0,
      } as any
    );

    expect(caps.supportsDocumentPip).toBe(true);
    expect(caps.preferredMode).toBe('document-pip');
    expect(caps.isIOS).toBe(false);
  });

  it('selecciona Canvas-to-Video PiP nativo en Safari de iPhone (iOS)', () => {
    const caps = detectStopwatchPipCapabilities(
      {
        HTMLVideoElement: {
          prototype: {
            webkitSetPresentationMode: vi.fn(),
            webkitSupportsPresentationMode: vi.fn(),
          },
        },
        HTMLCanvasElement: { prototype: { captureStream: vi.fn() } },
      } as any,
      { pictureInPictureEnabled: false } as any,
      {
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
      } as any
    );

    expect(caps.isIOS).toBe(true);
    expect(caps.isSafari).toBe(true);
    expect(caps.supportsDocumentPip).toBe(false);
    expect(caps.supportsWebkitVideoPip).toBe(true);
    expect(caps.supportsVideoPip).toBe(true);
    expect(caps.preferredMode).toBe('video-pip');
  });

  it('degrada al reproductor flotante dentro de la app cuando no hay PiP nativo (ej. Firefox o webview)', () => {
    const caps = detectStopwatchPipCapabilities(
      {
        HTMLVideoElement: { prototype: {} },
        HTMLCanvasElement: { prototype: {} },
      } as any,
      { pictureInPictureEnabled: false } as any,
      {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
        platform: 'Linux x86_64',
        maxTouchPoints: 0,
      } as any
    );

    expect(caps.supportsDocumentPip).toBe(false);
    expect(caps.supportsVideoPip).toBe(false);
    expect(caps.preferredMode).toBe('floating');

    // SSR safe
    expect(detectStopwatchPipCapabilities(null, null, null).preferredMode).toBe('floating');
  });

  it('mantiene el reproductor flotante dentro de los límites seguros del viewport (desktop e iPhone)', () => {
    expect(
      clampFloatingPosition({
        x: -200,
        y: -50,
        width: 320,
        height: 140,
        viewportWidth: 390,
        viewportHeight: 844,
        margin: 12,
        topSafe: 16,
        bottomSafe: 24,
      })
    ).toEqual({ x: 12, y: 16 });

    expect(
      clampFloatingPosition({
        x: 9999,
        y: 9999,
        width: 320,
        height: 140,
        viewportWidth: 390,
        viewportHeight: 844,
        margin: 12,
        topSafe: 16,
        bottomSafe: 24,
      })
    ).toEqual({ x: 58, y: 680 });
  });

  it('dibuja el frame del cronómetro en canvas para Video PiP en modo oscuro y claro sin errores', () => {
    const fillTextCalls: string[] = [];
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arcTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
      fillText: vi.fn((text: string) => {
        fillTextCalls.push(text);
      }),
    };

    drawStopwatchCanvasFrame(mockCtx as any, {
      elapsedMs: 65432,
      isRunning: true,
      lapCount: 2,
      theme: 'dark',
    });

    expect(fillTextCalls).toContain('CRONO');
    expect(fillTextCalls).toContain('EN CURSO');
    expect(fillTextCalls).toContain('V2');

    fillTextCalls.length = 0;
    drawStopwatchCanvasFrame(mockCtx as any, {
      elapsedMs: 3661009,
      isRunning: false,
      lapCount: 0,
      theme: 'light',
    });
    expect(fillTextCalls).toContain('EN PAUSA');
  });

  it('genera estilos autocontenidos de Document PiP con tema oscuro, tabular-nums y reduced motion', () => {
    const css = getDocumentPipStyles();
    expect(css).toContain(':root.dark');
    expect(css).toContain('font-variant-numeric: tabular-nums');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('verifica la integración persistente en AccountLayout, LockInWorkspace y CronoMiniPlayer', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const layoutSrc = fs.readFileSync(
      path.join(rootDir, 'app/[locale]/account/layout.jsx'),
      'utf8'
    );
    const workspaceSrc = fs.readFileSync(
      path.join(rootDir, 'components/account/LockInWorkspace.jsx'),
      'utf8'
    );
    const miniPlayerSrc = fs.readFileSync(
      path.join(rootDir, 'components/account/CronoMiniPlayer.jsx'),
      'utf8'
    );
    const contextSrc = fs.readFileSync(
      path.join(rootDir, 'contexts/LockInCronoContext.jsx'),
      'utf8'
    );

    expect(layoutSrc).toContain('LockInCronoProvider');
    expect(workspaceSrc).toContain('data-testid="stopwatch-detach-btn"');
    expect(workspaceSrc).toContain('data-testid="crono-fullscreen-detach-btn"');
    expect(miniPlayerSrc).toContain('translate3d(');
    expect(miniPlayerSrc).toContain('CronoDocumentPipView');
    expect(miniPlayerSrc).toContain('CronoFloatingMiniPlayer');
    expect(contextSrc).toContain('documentPictureInPicture');
    expect(contextSrc).toContain('webkitSetPresentationMode');
    expect(contextSrc).toContain('requestPictureInPicture');
  });
});
