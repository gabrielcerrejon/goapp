import { formatStopwatchParts } from './timers';

export const VIDEO_PIP_WIDTH = 640;
export const VIDEO_PIP_HEIGHT = 300;
export const DOCUMENT_PIP_DEFAULT_WIDTH = 356;
export const DOCUMENT_PIP_DEFAULT_HEIGHT = 166;

/**
 * Detects the best detachable mini-player capabilities supported by the current browser/device.
 * Priority:
 *  1. Document Picture-in-Picture (Desktop Chrome/Edge/Arc/Brave — native always-on-top HTML player)
 *  2. Canvas-to-Video Picture-in-Picture (iPhone/iPad Safari iOS 14+, macOS Safari, supporting desktop browsers)
 *  3. Draggable In-App Floating Mini-Player (universal fallback & cross-route companion)
 */
export function detectStopwatchPipCapabilities(
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null,
  nav = typeof navigator !== 'undefined' ? navigator : null
) {
  if (!win || !doc) {
    return {
      supportsDocumentPip: false,
      supportsVideoPip: false,
      supportsStandardVideoPip: false,
      supportsWebkitVideoPip: false,
      supportsCanvasCapture: false,
      isIOS: false,
      isSafari: false,
      preferredMode: 'floating',
    };
  }

  const ua = String(nav?.userAgent || '');
  const platform = String(nav?.platform || '');
  const maxTouchPoints = Number(nav?.maxTouchPoints || 0);

  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (platform === 'MacIntel' && maxTouchPoints > 1);

  const isSafari =
    /Safari/i.test(ua) &&
    !/Chrome|Chromium|CriOS|Edg|EdgiOS|FxiOS|OPR|Android/i.test(ua);

  const supportsDocumentPip = Boolean(
    win.documentPictureInPicture &&
      typeof win.documentPictureInPicture.requestWindow === 'function'
  );

  const videoProto = win.HTMLVideoElement?.prototype;
  const canvasProto = win.HTMLCanvasElement?.prototype;

  const supportsCanvasCapture = Boolean(
    typeof canvasProto?.captureStream === 'function' ||
      typeof canvasProto?.mozCaptureStream === 'function'
  );

  const supportsWebkitVideoPip = Boolean(
    typeof videoProto?.webkitSetPresentationMode === 'function' &&
      typeof videoProto?.webkitSupportsPresentationMode === 'function'
  );

  const supportsStandardVideoPip = Boolean(
    doc.pictureInPictureEnabled &&
      typeof videoProto?.requestPictureInPicture === 'function'
  );

  const supportsVideoPip = Boolean(
    supportsCanvasCapture && (supportsWebkitVideoPip || supportsStandardVideoPip)
  );

  let preferredMode = 'floating';
  if (supportsDocumentPip) {
    preferredMode = 'document-pip';
  } else if (supportsVideoPip) {
    preferredMode = 'video-pip';
  }

  return {
    supportsDocumentPip,
    supportsVideoPip,
    supportsStandardVideoPip,
    supportsWebkitVideoPip,
    supportsCanvasCapture,
    isIOS,
    isSafari,
    preferredMode,
  };
}

/**
 * Clamps floating mini-player coordinates within safe viewport boundaries.
 */
export function clampFloatingPosition({
  x = 0,
  y = 0,
  width = 300,
  height = 112,
  viewportWidth = 1280,
  viewportHeight = 800,
  margin = 12,
  topSafe = 12,
  bottomSafe = 12,
}) {
  const safeVw = Math.max(width + margin * 2, Number(viewportWidth) || 0);
  const safeVh = Math.max(height + topSafe + bottomSafe, Number(viewportHeight) || 0);
  const maxX = Math.max(margin, safeVw - width - margin);
  const maxY = Math.max(topSafe, safeVh - height - bottomSafe);

  return {
    x: Math.round(Math.min(Math.max(margin, Number(x) || 0), maxX)),
    y: Math.round(Math.min(Math.max(topSafe, Number(y) || 0), maxY)),
  };
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Renders a crisp, jitter-free editorial stopwatch frame onto a 2D canvas
 * for native Video Picture-in-Picture (iPhone Safari, iPadOS, macOS Safari).
 */
export function drawStopwatchCanvasFrame(
  ctx,
  {
    width = VIDEO_PIP_WIDTH,
    height = VIDEO_PIP_HEIGHT,
    elapsedMs = 0,
    isRunning = false,
    lapCount = 0,
    theme = 'dark',
  } = {}
) {
  if (!ctx) return;

  const isDark = theme !== 'light';
  const parts = formatStopwatchParts(elapsedMs);

  const bgOuter = isDark ? '#06070B' : '#F4F5F7';
  const bgCard = isDark ? '#0C0E14' : '#FFFFFF';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.10)';
  const fgPrimary = isDark ? '#F8FAFC' : '#09090B';
  const fgMuted = isDark ? 'rgba(248, 250, 252, 0.48)' : 'rgba(9, 9, 11, 0.48)';
  const fgSeparator = isDark ? 'rgba(248, 250, 252, 0.28)' : 'rgba(9, 9, 11, 0.24)';
  const accentCyan = isDark ? '#22D3EE' : '#0891B2';
  const pillBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)';
  const hairlineBg = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.08)';

  // Outer canvas fill
  ctx.fillStyle = bgOuter;
  ctx.fillRect(0, 0, width, height);

  // Inner architectural card surface
  const pad = 16;
  drawRoundedRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, 26);
  ctx.fillStyle = bgCard;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Top status row: live indicator dot + CRONO eyebrow
  const topY = 58;
  const leftX = 44;

  ctx.beginPath();
  ctx.arc(leftX + 5, topY - 4, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = isRunning ? accentCyan : fgSeparator;
  ctx.fill();

  ctx.font = '700 18px "Space Grotesk", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif';
  ctx.fillStyle = fgMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CRONO', leftX + 20, topY - 3);

  // Right status pill + optional lap badge
  const statusLabel = isRunning ? 'EN CURSO' : elapsedMs > 0 ? 'EN PAUSA' : 'LISTO';
  const rightEdge = width - 44;

  ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif';
  const statusTextWidth = ctx.measureText(statusLabel).width;
  const statusPillW = statusTextWidth + 28;
  const statusPillH = 30;
  const statusPillX = rightEdge - statusPillW;
  const statusPillY = topY - 18;

  drawRoundedRectPath(ctx, statusPillX, statusPillY, statusPillW, statusPillH, 15);
  ctx.fillStyle = isRunning ? (isDark ? 'rgba(34, 211, 238, 0.16)' : 'rgba(8, 145, 178, 0.12)') : pillBg;
  ctx.fill();

  ctx.fillStyle = isRunning ? accentCyan : fgMuted;
  ctx.textAlign = 'center';
  ctx.fillText(statusLabel, statusPillX + statusPillW / 2, topY - 2);

  if (lapCount > 0) {
    const lapText = `V${lapCount}`;
    const lapW = ctx.measureText(lapText).width + 22;
    const lapX = statusPillX - lapW - 10;
    drawRoundedRectPath(ctx, lapX, statusPillY, lapW, statusPillH, 15);
    ctx.fillStyle = pillBg;
    ctx.fill();
    ctx.fillStyle = fgPrimary;
    ctx.fillText(lapText, lapX + lapW / 2, topY - 2);
  }

  // Static-width cell-anchored numerals (zero horizontal jitter!)
  const hasHours = parts.showHours;
  const mainFontSize = hasHours ? 82 : 104;
  const msFontSize = hasHours ? 48 : 58;
  const mainCellW = hasHours ? 50 : 64;
  const colonW = hasHours ? 22 : 28;
  const dotW = hasHours ? 18 : 22;
  const msCellW = hasHours ? 30 : 37;

  const segments = [];
  if (hasHours) {
    segments.push({ text: parts.hours[0], type: 'main', w: mainCellW });
    segments.push({ text: parts.hours[1], type: 'main', w: mainCellW });
    segments.push({ text: ':', type: 'sep', w: colonW });
  }
  segments.push({ text: parts.minutes[0], type: 'main', w: mainCellW });
  segments.push({ text: parts.minutes[1], type: 'main', w: mainCellW });
  segments.push({ text: ':', type: 'sep', w: colonW });
  segments.push({ text: parts.seconds[0], type: 'main', w: mainCellW });
  segments.push({ text: parts.seconds[1], type: 'main', w: mainCellW });
  segments.push({ text: '.', type: 'dot', w: dotW });
  segments.push({ text: parts.milliseconds[0], type: 'ms', w: msCellW });
  segments.push({ text: parts.milliseconds[1], type: 'ms', w: msCellW });
  segments.push({ text: parts.milliseconds[2], type: 'ms', w: msCellW });

  const totalW = segments.reduce((acc, s) => acc + s.w, 0);
  let cursorX = (width - totalW) / 2;
  const baselineY = height * 0.64;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  for (const seg of segments) {
    const centerX = cursorX + seg.w / 2;
    if (seg.type === 'main') {
      ctx.font = `900 ${mainFontSize}px "Exo 2", "Space Grotesk", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif`;
      ctx.fillStyle = fgPrimary;
      ctx.fillText(seg.text, centerX, baselineY);
    } else if (seg.type === 'sep') {
      ctx.font = `800 ${Math.round(mainFontSize * 0.86)}px "Exo 2", "Space Grotesk", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
      ctx.fillStyle = fgSeparator;
      ctx.fillText(seg.text, centerX, baselineY - 6);
    } else if (seg.type === 'dot') {
      ctx.font = `800 ${msFontSize}px "Space Grotesk", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
      ctx.fillStyle = fgSeparator;
      ctx.fillText(seg.text, centerX, baselineY);
    } else {
      ctx.font = `700 ${msFontSize}px "Space Grotesk", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif`;
      ctx.fillStyle = accentCyan;
      ctx.fillText(seg.text, centerX, baselineY);
    }
    cursorX += seg.w;
  }

  // Bottom 60-second sweep hairline (subtle spatial cue of active counting)
  const barX = 44;
  const barY = height - 42;
  const barW = width - 88;
  const barH = 4;

  drawRoundedRectPath(ctx, barX, barY, barW, barH, 2);
  ctx.fillStyle = hairlineBg;
  ctx.fill();

  const secondFraction = ((elapsedMs % 60000) / 60000);
  if (elapsedMs > 0) {
    const activeW = Math.max(8, barW * secondFraction);
    drawRoundedRectPath(ctx, barX, barY, activeW, barH, 2);
    ctx.fillStyle = isRunning ? accentCyan : fgMuted;
    ctx.fill();
  }
}

/**
 * Self-contained CSS injected into the native Desktop Document Picture-in-Picture window.
 * Supports adaptive Light/Dark mode, static tabular numerals, tactile press feedback,
 * and clean resizing down to ultra-compact mini-player dimensions.
 */
export function getDocumentPipStyles() {
  return `
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    :root {
      color-scheme: light;
      --pip-shell: #F2F3F6;
      --pip-surface: #FFFFFF;
      --pip-border: rgba(15, 23, 42, 0.09);
      --pip-inner-highlight: rgba(255, 255, 255, 0.85);
      --pip-fg: #09090B;
      --pip-muted: rgba(9, 9, 11, 0.52);
      --pip-sep: rgba(9, 9, 11, 0.24);
      --pip-cyan: #0891B2;
      --pip-cyan-soft: rgba(8, 145, 178, 0.12);
      --pip-btn-bg: rgba(15, 23, 42, 0.06);
      --pip-btn-hover: rgba(15, 23, 42, 0.11);
      --pip-primary-bg: #09090B;
      --pip-primary-fg: #FFFFFF;
      --pip-track: rgba(15, 23, 42, 0.08);
    }

    :root.dark {
      color-scheme: dark;
      --pip-shell: #06070B;
      --pip-surface: #0D0F15;
      --pip-border: rgba(255, 255, 255, 0.10);
      --pip-inner-highlight: rgba(255, 255, 255, 0.08);
      --pip-fg: #F8FAFC;
      --pip-muted: rgba(248, 250, 252, 0.52);
      --pip-sep: rgba(248, 250, 252, 0.26);
      --pip-cyan: #22D3EE;
      --pip-cyan-soft: rgba(34, 211, 238, 0.16);
      --pip-btn-bg: rgba(255, 255, 255, 0.08);
      --pip-btn-hover: rgba(255, 255, 255, 0.15);
      --pip-primary-bg: #F8FAFC;
      --pip-primary-fg: #09090B;
      --pip-track: rgba(255, 255, 255, 0.09);
    }

    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--pip-shell);
      color: var(--pip-fg);
      font-family: "Space Grotesk", -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }

    #crono-pip-root {
      width: 100%;
      height: 100%;
      padding: 6px;
      display: flex;
    }

    .pip-card {
      position: relative;
      width: 100%;
      height: 100%;
      background: var(--pip-surface);
      border: 1px solid var(--pip-border);
      border-radius: 18px;
      box-shadow: inset 0 1px 0 var(--pip-inner-highlight);
      padding: 10px 14px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
      overflow: hidden;
    }

    .pip-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .pip-status {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }

    .pip-dot {
      width: 7px;
      height: 7px;
      border-radius: 9999px;
      background: var(--pip-sep);
      flex-shrink: 0;
      transition: background-color 200ms ease;
    }

    .pip-dot[data-running="true"] {
      background: var(--pip-cyan);
      box-shadow: 0 0 0 3px var(--pip-cyan-soft);
    }

    .pip-label {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--pip-muted);
      white-space: nowrap;
    }

    .pip-lap-badge {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      padding: 2px 7px;
      border-radius: 9999px;
      background: var(--pip-btn-bg);
      color: var(--pip-fg);
      font-variant-numeric: tabular-nums;
    }

    .pip-timer {
      display: flex;
      align-items: baseline;
      justify-content: center;
      font-family: "Exo 2", "Space Grotesk", -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
      line-height: 1;
      letter-spacing: -0.025em;
    }

    .pip-seg {
      display: inline-block;
      width: 2.08ch;
      text-align: center;
      font-size: clamp(1.75rem, 12vw, 2.75rem);
    }

    .pip-sep {
      display: inline-block;
      padding: 0 1px;
      color: var(--pip-sep);
      font-size: clamp(1.5rem, 10vw, 2.3rem);
    }

    .pip-dot-sep {
      display: inline-block;
      padding: 0 1px 0 3px;
      color: var(--pip-sep);
      font-size: clamp(1.1rem, 6.5vw, 1.55rem);
    }

    .pip-ms {
      display: inline-block;
      width: 3.15ch;
      text-align: left;
      font-weight: 700;
      color: var(--pip-cyan);
      font-size: clamp(1.1rem, 6.5vw, 1.55rem);
    }

    .pip-controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
    }

    .pip-btn {
      appearance: none;
      border: 1px solid transparent;
      background: var(--pip-btn-bg);
      color: var(--pip-fg);
      border-radius: 9999px;
      min-height: 34px;
      min-width: 34px;
      padding: 0 11px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      cursor: pointer;
      transition: transform 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms ease, opacity 150ms ease;
    }

    .pip-btn:hover:not(:disabled) {
      background: var(--pip-btn-hover);
    }

    .pip-btn:active:not(:disabled) {
      transform: scale(0.95);
    }

    .pip-btn:disabled {
      opacity: 0.36;
      cursor: not-allowed;
    }

    .pip-btn-primary {
      background: var(--pip-primary-bg);
      color: var(--pip-primary-fg);
      padding: 0 16px;
      min-width: 92px;
    }

    .pip-btn-primary:hover:not(:disabled) {
      background: var(--pip-primary-bg);
      opacity: 0.9;
    }

    .pip-btn-icon {
      padding: 0;
      width: 34px;
      height: 34px;
    }

    .pip-btn-ghost {
      width: 28px;
      height: 28px;
      min-width: 28px;
      min-height: 28px;
      padding: 0;
      color: var(--pip-muted);
    }

    .pip-btn-ghost:hover:not(:disabled) {
      color: var(--pip-fg);
    }

    .pip-progress {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2.5px;
      background: var(--pip-track);
      pointer-events: none;
    }

    .pip-progress-fill {
      height: 100%;
      width: 100%;
      background: var(--pip-cyan);
      transform-origin: left center;
      will-change: transform;
    }

    .pip-last-lap {
      display: none;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      padding: 5px 10px;
      border-radius: 10px;
      background: var(--pip-btn-bg);
      color: var(--pip-muted);
      font-variant-numeric: tabular-nums;
    }

    .pip-last-lap strong {
      color: var(--pip-fg);
      font-weight: 700;
    }

    @media (min-height: 196px) {
      .pip-last-lap {
        display: flex;
      }
    }

    @media (max-width: 265px) {
      .pip-btn-label {
        display: none;
      }
      .pip-btn-primary {
        min-width: 44px;
        padding: 0 12px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .pip-btn, .pip-dot {
        transition: none !important;
      }
      .pip-btn:active:not(:disabled) {
        transform: none !important;
      }
    }
  `;
}
