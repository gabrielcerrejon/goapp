"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useTheme } from "@/contexts/ThemeContext";
import {
  computeStopwatchElapsedMs,
  formatStopwatchCompactString,
  formatStopwatchParts,
} from "@/lib/lockin/timers";
import {
  DOCUMENT_PIP_DEFAULT_HEIGHT,
  DOCUMENT_PIP_DEFAULT_WIDTH,
  VIDEO_PIP_HEIGHT,
  VIDEO_PIP_WIDTH,
  detectStopwatchPipCapabilities,
  drawStopwatchCanvasFrame,
  getDocumentPipStyles,
} from "@/lib/lockin/pip";
import {
  CronoDocumentPipView,
  CronoFloatingMiniPlayer,
} from "@/components/account/CronoMiniPlayer";

const LockInCronoContext = createContext(null);

function waitForVideoMetadata(video, timeoutMs = 1500) {
  if (!video || video.readyState >= 1) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("loadedmetadata", finish);
      video.removeEventListener("loadeddata", finish);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    video.addEventListener("loadedmetadata", finish, { once: true });
    video.addEventListener("loadeddata", finish, { once: true });
  });
}

export function LockInCronoProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale() || "es-ES";
  const themeCtx = useTheme();
  const resolvedTheme = themeCtx?.resolvedTheme || "dark";

  // ── Core Precision Stopwatch State ──
  const [swRunning, setSwRunning] = useState(false);
  const [swElapsedMs, setSwElapsedMs] = useState(0);
  const [laps, setLaps] = useState([]);
  const [cronoFullscreenOpen, setCronoFullscreenOpen] = useState(false);

  // Monotonic wall-clock anchors so elapsed time stays exact across background tabs & iOS switches
  const swAccumulatedRef = useRef(0);
  const swStartedAtRef = useRef(null);
  const swRunningRef = useRef(false);
  const lapsCountRef = useRef(0);
  const resolvedThemeRef = useRef(resolvedTheme);

  // ── Detached Mini-Player State ('none' | 'document-pip' | 'video-pip' | 'floating') ──
  const [sessionTarget, setSessionTargetState] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem("ygt_lockin_target");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed?.facetId && parsed?.elementId ? parsed : null;
    } catch {
      return null;
    }
  });

  const setSessionTarget = useCallback((nextTarget) => {
    const normalized =
      nextTarget && nextTarget.facetId && nextTarget.elementId
        ? {
            facetId: String(nextTarget.facetId),
            facetName: String(nextTarget.facetName || "Faceta"),
            elementId: String(nextTarget.elementId),
            elementName: String(nextTarget.elementName || "Subfaceta"),
          }
        : null;
    setSessionTargetState(normalized);
    if (typeof window !== "undefined") {
      try {
        if (normalized) {
          window.sessionStorage.setItem("ygt_lockin_target", JSON.stringify(normalized));
        } else {
          window.sessionStorage.removeItem("ygt_lockin_target");
        }
      } catch {
        // Ignore storage quota errors
      }
    }
  }, []);

  const [detachedMode, setDetachedMode] = useState("none");
  const [detachNotice, setDetachNotice] = useState("");
  const [pipCapabilities, setPipCapabilities] = useState(() => ({
    supportsDocumentPip: false,
    supportsVideoPip: false,
    supportsStandardVideoPip: false,
    supportsWebkitVideoPip: false,
    supportsCanvasCapture: false,
    isIOS: false,
    isSafari: false,
    preferredMode: "floating",
  }));

  // Document PiP refs & state
  const [documentPipWindow, setDocumentPipWindow] = useState(null);
  const [documentPipContainer, setDocumentPipContainer] = useState(null);
  const documentPipWindowRef = useRef(null);

  // Video PiP (Canvas-to-Video for Safari macOS + iPhone iOS Safari) refs
  const pipCanvasRef = useRef(null);
  const pipVideoRef = useRef(null);
  const pipStreamRef = useRef(null);
  const videoPipActiveRef = useRef(false);
  const videoPipIntervalRef = useRef(null);
  const internalVideoToggleRef = useRef(false);

  // Tracks whether user manually dismissed auto-floating mini-player on another route
  const autoFloatDismissedRef = useRef(false);

  useEffect(() => {
    swRunningRef.current = swRunning;
  }, [swRunning]);

  useEffect(() => {
    lapsCountRef.current = laps.length;
  }, [laps.length]);

  useEffect(() => {
    resolvedThemeRef.current = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    setPipCapabilities(detectStopwatchPipCapabilities());
  }, []);

  const getCurrentElapsedMs = useCallback(() => {
    return computeStopwatchElapsedMs({
      accumulatedMs: swAccumulatedRef.current,
      startedAtMs: swStartedAtRef.current,
      nowMs: Date.now(),
      isRunning: swRunningRef.current,
    });
  }, []);

  // ── High-frequency tick loop (uses Document PiP rAF when popped out so 60fps never pauses!) ──
  useEffect(() => {
    if (!swRunning) return undefined;

    const rafHost =
      documentPipWindow && !documentPipWindow.closed ? documentPipWindow : window;

    let rafId = 0;
    let fallbackIntervalId = 0;
    let lastRenderAt = Date.now();

    const updateElapsed = () => {
      lastRenderAt = Date.now();
      const next = computeStopwatchElapsedMs({
        accumulatedMs: swAccumulatedRef.current,
        startedAtMs: swStartedAtRef.current,
        nowMs: lastRenderAt,
        isRunning: true,
      });
      setSwElapsedMs(next);
    };

    const frame = () => {
      updateElapsed();
      rafId = rafHost.requestAnimationFrame(frame);
    };

    rafId = rafHost.requestAnimationFrame(frame);

    // Background fallback keeps elapsed state & Video PiP fresh even if parent tab rAF throttles
    fallbackIntervalId = window.setInterval(() => {
      if (Date.now() - lastRenderAt >= 90) {
        updateElapsed();
      }
    }, 100);

    return () => {
      try {
        rafHost.cancelAnimationFrame(rafId);
      } catch {
        // Window may already be closed
      }
      window.clearInterval(fallbackIntervalId);
    };
  }, [swRunning, documentPipWindow]);

  // ── Stopwatch Actions ──
  const startStopwatch = useCallback(() => {
    if (swRunningRef.current) return;
    swStartedAtRef.current = Date.now();
    swRunningRef.current = true;
    autoFloatDismissedRef.current = false;
    setSwRunning(true);
  }, []);

  const pauseStopwatch = useCallback(() => {
    if (!swRunningRef.current) return;
    const total = computeStopwatchElapsedMs({
      accumulatedMs: swAccumulatedRef.current,
      startedAtMs: swStartedAtRef.current,
      nowMs: Date.now(),
      isRunning: true,
    });
    swAccumulatedRef.current = total;
    swStartedAtRef.current = null;
    swRunningRef.current = false;
    setSwElapsedMs(total);
    setSwRunning(false);
  }, []);

  const togglePlayPause = useCallback(() => {
    if (swRunningRef.current) {
      pauseStopwatch();
    } else {
      startStopwatch();
    }
  }, [pauseStopwatch, startStopwatch]);

  const resetStopwatch = useCallback(() => {
    swRunningRef.current = false;
    swAccumulatedRef.current = 0;
    swStartedAtRef.current = null;
    setSwRunning(false);
    setSwElapsedMs(0);
    setLaps([]);
  }, []);

  const recordLap = useCallback(() => {
    const currentTotal = getCurrentElapsedMs();
    if (currentTotal <= 0) return;

    setLaps((prev) => {
      const prevTotal = prev[0]?.totalMs || 0;
      const splitMs = Math.max(0, currentTotal - prevTotal);
      return [
        {
          index: prev.length + 1,
          totalMs: currentTotal,
          splitMs,
        },
        ...prev,
      ].slice(0, 40);
    });
  }, [getCurrentElapsedMs]);

  // ── Canvas helper for Video PiP (iPhone Safari + macOS Safari) ──
  const renderVideoPipCanvas = useCallback(() => {
    const canvas = pipCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    drawStopwatchCanvasFrame(ctx, {
      width: VIDEO_PIP_WIDTH,
      height: VIDEO_PIP_HEIGHT,
      elapsedMs: getCurrentElapsedMs(),
      isRunning: swRunningRef.current,
      lapCount: lapsCountRef.current,
      theme: resolvedThemeRef.current,
    });
  }, [getCurrentElapsedMs]);

  const stopVideoPipStreamAndLoop = useCallback(() => {
    videoPipActiveRef.current = false;
    if (videoPipIntervalRef.current) {
      window.clearInterval(videoPipIntervalRef.current);
      videoPipIntervalRef.current = null;
    }

    const video = pipVideoRef.current;
    if (video) {
      internalVideoToggleRef.current = true;
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        // Ignore cleanup errors
      }
      window.setTimeout(() => {
        internalVideoToggleRef.current = false;
      }, 60);
    }

    if (pipStreamRef.current) {
      try {
        pipStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore track cleanup errors
      }
      pipStreamRef.current = null;
    }

    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      try {
        navigator.mediaSession.setActionHandler("play", null);
        navigator.mediaSession.setActionHandler("pause", null);
        navigator.mediaSession.playbackState = "none";
      } catch {
        // MediaSession optional
      }
    }
  }, []);

  // Keep Video PiP playback state & frozen frame in sync when toggled from the main web page
  useEffect(() => {
    if (detachedMode !== "video-pip") return;
    const video = pipVideoRef.current;
    if (!video) return;

    renderVideoPipCanvas();

    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      try {
        navigator.mediaSession.playbackState = swRunning ? "playing" : "paused";
      } catch {
        // Optional
      }
    }

    if (swRunning && video.paused) {
      internalVideoToggleRef.current = true;
      video
        .play()
        .catch(() => {})
        .finally(() => {
          window.setTimeout(() => {
            internalVideoToggleRef.current = false;
          }, 80);
        });
    } else if (!swRunning && !video.paused) {
      // Wait 1 frame so the freshly drawn "EN PAUSA" frame paints before pausing the stream
      const pauseTimer = window.setTimeout(() => {
        if (!videoPipActiveRef.current || swRunningRef.current) return;
        renderVideoPipCanvas();
        internalVideoToggleRef.current = true;
        try {
          video.pause();
        } catch {
          // Ignore
        }
        window.setTimeout(() => {
          internalVideoToggleRef.current = false;
        }, 80);
      }, 75);
      return () => window.clearTimeout(pauseTimer);
    }
    return undefined;
  }, [detachedMode, swRunning, renderVideoPipCanvas]);

  // Refresh frozen Video PiP frame if user resets or changes theme while paused
  useEffect(() => {
    if (detachedMode !== "video-pip" || swRunning) return;
    const video = pipVideoRef.current;
    if (!video) return;

    renderVideoPipCanvas();
    if (video.paused) {
      internalVideoToggleRef.current = true;
      video
        .play()
        .then(() => {
          window.setTimeout(() => {
            if (!videoPipActiveRef.current || swRunningRef.current) return;
            renderVideoPipCanvas();
            try {
              video.pause();
            } catch {
              // Ignore
            }
            window.setTimeout(() => {
              internalVideoToggleRef.current = false;
            }, 60);
          }, 70);
        })
        .catch(() => {
          internalVideoToggleRef.current = false;
        });
    }
  }, [detachedMode, swRunning, swElapsedMs, laps.length, resolvedTheme, renderVideoPipCanvas]);

  // Sync Document PiP theme & dynamic window title
  useEffect(() => {
    const pipWin = documentPipWindowRef.current;
    if (!pipWin || pipWin.closed) return;
    pipWin.document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
  }, [resolvedTheme, documentPipWindow]);

  useEffect(() => {
    const pipWin = documentPipWindowRef.current;
    if (!pipWin || pipWin.closed) return;
    const compactTime = formatStopwatchCompactString(swElapsedMs).split(".")[0];
    const nextTitle = `${compactTime} · Crono`;
    if (pipWin.document.title !== nextTitle) {
      pipWin.document.title = nextTitle;
    }
  }, [swElapsedMs, documentPipWindow]);

  // ── Dock / Close Detached Mini-Player ──
  const dockStopwatch = useCallback(async ({ markAutoFloatDismissed = false } = {}) => {
    if (markAutoFloatDismissed) {
      autoFloatDismissedRef.current = true;
    }

    // 1. Close Document PiP if open
    const pipWin = documentPipWindowRef.current;
    if (pipWin) {
      documentPipWindowRef.current = null;
      setDocumentPipWindow(null);
      setDocumentPipContainer(null);
      try {
        if (!pipWin.closed) pipWin.close();
      } catch {
        // Ignore close errors
      }
    }

    // 2. Exit Video PiP if active
    const video = pipVideoRef.current;
    if (videoPipActiveRef.current) {
      try {
        if (typeof document !== "undefined" && document.pictureInPictureElement === video) {
          await document.exitPictureInPicture();
        } else if (
          video &&
          typeof video.webkitSetPresentationMode === "function" &&
          video.webkitPresentationMode === "picture-in-picture"
        ) {
          video.webkitSetPresentationMode("inline");
        }
      } catch {
        // Ignore exit errors
      }
      stopVideoPipStreamAndLoop();
    }

    setDetachedMode("none");
    setDetachNotice("");
  }, [stopVideoPipStreamAndLoop]);

  // ── Detach into Document PiP (Desktop Chrome/Edge/Arc/Brave) ──
  const openDocumentPip = useCallback(async () => {
    if (typeof window === "undefined" || !window.documentPictureInPicture?.requestWindow) {
      return false;
    }

    try {
      // Focus existing Document PiP if already open
      if (documentPipWindowRef.current && !documentPipWindowRef.current.closed) {
        documentPipWindowRef.current.focus();
        return true;
      }

      const pipWin = await window.documentPictureInPicture.requestWindow({
        width: DOCUMENT_PIP_DEFAULT_WIDTH,
        height: DOCUMENT_PIP_DEFAULT_HEIGHT,
        disallowReturnToOpener: false,
      });

      const pipDoc = pipWin.document;
      pipDoc.title = "Crono · Lock in";
      pipDoc.documentElement.classList.toggle("dark", resolvedThemeRef.current === "dark");

      // Copy Google Fonts link tags so Exo 2 / Space Grotesk render identically in the detached window
      const fontLinks = Array.from(
        document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis.com"]')
      );
      for (const link of fontLinks) {
        const cloned = pipDoc.createElement("link");
        cloned.rel = "stylesheet";
        cloned.href = link.href;
        pipDoc.head.appendChild(cloned);
      }

      const styleEl = pipDoc.createElement("style");
      styleEl.textContent = getDocumentPipStyles();
      pipDoc.head.appendChild(styleEl);

      const container = pipDoc.createElement("div");
      container.id = "crono-pip-root";
      pipDoc.body.appendChild(container);

      const handlePageHide = () => {
        if (documentPipWindowRef.current === pipWin) {
          documentPipWindowRef.current = null;
          setDocumentPipWindow(null);
          setDocumentPipContainer(null);
          setDetachedMode((prev) => (prev === "document-pip" ? "none" : prev));
        }
      };

      pipWin.addEventListener("pagehide", handlePageHide, { once: true });

      documentPipWindowRef.current = pipWin;
      setDocumentPipWindow(pipWin);
      setDocumentPipContainer(container);
      setDetachedMode("document-pip");
      setDetachNotice("");
      setCronoFullscreenOpen(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  // ── Detach into Canvas-to-Video PiP (iPhone Safari iOS 14+, iPadOS Safari, macOS Safari) ──
  const openVideoPip = useCallback(async () => {
    const canvas = pipCanvasRef.current;
    const video = pipVideoRef.current;
    if (!canvas || !video) return false;

    const captureFn = canvas.captureStream || canvas.mozCaptureStream;
    if (typeof captureFn !== "function") return false;

    try {
      // 1. Paint first frame synchronously BEFORE capturing stream (prevents blank texture on iOS WebKit)
      renderVideoPipCanvas();

      // 2. Attach live stream
      if (pipStreamRef.current) {
        pipStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = captureFn.call(canvas, 30);
      pipStreamRef.current = stream;

      internalVideoToggleRef.current = true;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;

      await video.play();
      await waitForVideoMetadata(video, 1500);

      // 3. Request native OS Picture-in-Picture (prefer WebKit API on Apple Safari / iOS)
      const supportsWebkit =
        typeof video.webkitSupportsPresentationMode === "function" &&
        typeof video.webkitSetPresentationMode === "function" &&
        video.webkitSupportsPresentationMode("picture-in-picture");

      const supportsStandard =
        typeof document !== "undefined" &&
        document.pictureInPictureEnabled &&
        typeof video.requestPictureInPicture === "function";

      if (supportsWebkit) {
        try {
          video.webkitSetPresentationMode("picture-in-picture");
        } catch {
          if (supportsStandard) {
            await video.requestPictureInPicture();
          } else {
            throw new Error("WebKit PiP failed");
          }
        }
      } else if (supportsStandard) {
        await video.requestPictureInPicture();
      } else {
        throw new Error("Video PiP unsupported");
      }

      videoPipActiveRef.current = true;
      setDetachedMode("video-pip");
      setDetachNotice("");
      setCronoFullscreenOpen(false);

      // 4. Register MediaSession controls so native iOS/macOS PiP Play/Pause controls Crono
      if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
        try {
          if (typeof window.MediaMetadata === "function") {
            navigator.mediaSession.metadata = new window.MediaMetadata({
              title: "Crono · Lock in",
              artist: "YOU GOT THIS",
            });
          }
          navigator.mediaSession.playbackState = swRunningRef.current ? "playing" : "paused";
          navigator.mediaSession.setActionHandler("play", () => startStopwatch());
          navigator.mediaSession.setActionHandler("pause", () => pauseStopwatch());
        } catch {
          // MediaSession optional
        }
      }

      // 5. Continuous 30fps canvas draw loop (works reliably even when iOS Safari is backgrounded!)
      if (videoPipIntervalRef.current) {
        window.clearInterval(videoPipIntervalRef.current);
      }
      videoPipIntervalRef.current = window.setInterval(() => {
        if (!videoPipActiveRef.current) return;
        renderVideoPipCanvas();
      }, 33);

      // 6. If stopwatch is paused when detached, pause video after 2 frames so iOS PiP shows ▶ Play
      window.setTimeout(() => {
        if (!videoPipActiveRef.current) {
          internalVideoToggleRef.current = false;
          return;
        }
        if (!swRunningRef.current) {
          renderVideoPipCanvas();
          try {
            video.pause();
          } catch {
            // Ignore
          }
        }
        window.setTimeout(() => {
          internalVideoToggleRef.current = false;
        }, 80);
      }, 95);

      return true;
    } catch {
      stopVideoPipStreamAndLoop();
      return false;
    }
  }, [renderVideoPipCanvas, startStopwatch, pauseStopwatch, stopVideoPipStreamAndLoop]);

  // ── Unified Detach Entry Point ──
  const detachStopwatch = useCallback(
    async (modeOverride = null) => {
      autoFloatDismissedRef.current = false;

      if (modeOverride === "floating") {
        if (detachedMode === "document-pip" || detachedMode === "video-pip") {
          await dockStopwatch();
        }
        setDetachedMode("floating");
        setDetachNotice("");
        setCronoFullscreenOpen(false);
        return "floating";
      }

      const caps = detectStopwatchPipCapabilities();
      setPipCapabilities(caps);

      // 1. Desktop Document Picture-in-Picture (interactive native OS floating window)
      if (caps.supportsDocumentPip) {
        const opened = await openDocumentPip();
        if (opened) return "document-pip";
      }

      // 2. Native Video Picture-in-Picture (iPhone Safari iOS 14+, iPadOS, macOS Safari)
      if (caps.supportsVideoPip) {
        const opened = await openVideoPip();
        if (opened) return "video-pip";
      }

      // 3. Universal Fallback: Draggable Liquid Glass In-App Floating Mini-Player
      setDetachedMode("floating");
      setCronoFullscreenOpen(false);
      if (caps.isIOS && !caps.isSafari) {
        setDetachNotice("Para sacar el crono fuera de la app en iPhone, ábrelo en Safari.");
      } else {
        setDetachNotice("");
      }
      return "floating";
    },
    [detachedMode, dockStopwatch, openDocumentPip, openVideoPip]
  );

  // Return to main Lock in tab & dock detached player
  const returnToCrono = useCallback(
    async ({ openFullscreen = false } = {}) => {
      try {
        window.focus();
      } catch {
        // Optional
      }
      await dockStopwatch();
      if (!pathname?.includes("/account/lock-in")) {
        router.push(`/${locale}/account/lock-in`);
      }
      if (openFullscreen) {
        setCronoFullscreenOpen(true);
      }
    },
    [dockStopwatch, pathname, router, locale]
  );

  // Attach native Video PiP exit & Play/Pause listeners to the hidden <video>
  useEffect(() => {
    const video = pipVideoRef.current;
    if (!video) return undefined;

    const handleLeavePip = () => {
      if (!videoPipActiveRef.current) return;
      stopVideoPipStreamAndLoop();
      setDetachedMode((prev) => (prev === "video-pip" ? "none" : prev));
    };

    const handleWebkitPresentationChange = () => {
      if (video.webkitPresentationMode === "inline" && videoPipActiveRef.current) {
        stopVideoPipStreamAndLoop();
        setDetachedMode((prev) => (prev === "video-pip" ? "none" : prev));
      }
    };

    const handleNativeVideoPlay = () => {
      if (internalVideoToggleRef.current || !videoPipActiveRef.current) return;
      if (!swRunningRef.current) {
        startStopwatch();
      }
    };

    const handleNativeVideoPause = () => {
      if (internalVideoToggleRef.current || !videoPipActiveRef.current) return;
      if (swRunningRef.current) {
        pauseStopwatch();
      }
    };

    video.addEventListener("leavepictureinpicture", handleLeavePip);
    video.addEventListener("webkitpresentationmodechanged", handleWebkitPresentationChange);
    video.addEventListener("play", handleNativeVideoPlay);
    video.addEventListener("pause", handleNativeVideoPause);

    return () => {
      video.removeEventListener("leavepictureinpicture", handleLeavePip);
      video.removeEventListener("webkitpresentationmodechanged", handleWebkitPresentationChange);
      video.removeEventListener("play", handleNativeVideoPlay);
      video.removeEventListener("pause", handleNativeVideoPause);
    };
  }, [stopVideoPipStreamAndLoop, startStopwatch, pauseStopwatch]);

  // Auto-show floating mini-player if user navigates away from /account/lock-in while Crono is running
  useEffect(() => {
    const isOnLockIn = Boolean(pathname?.includes("/account/lock-in"));
    if (isOnLockIn) {
      autoFloatDismissedRef.current = false;
      return;
    }

    if (swRunning && detachedMode === "none" && !autoFloatDismissedRef.current) {
      setDetachedMode("floating");
    }
  }, [pathname, swRunning, detachedMode]);

  // Clean up PiP windows & streams on unmount / tab unload
  useEffect(() => {
    const handleUnload = () => {
      if (documentPipWindowRef.current && !documentPipWindowRef.current.closed) {
        try {
          documentPipWindowRef.current.close();
        } catch {
          // Ignore
        }
      }
    };
    window.addEventListener("pagehide", handleUnload);
    return () => {
      window.removeEventListener("pagehide", handleUnload);
      handleUnload();
      stopVideoPipStreamAndLoop();
    };
  }, [stopVideoPipStreamAndLoop]);

  const swParts = useMemo(() => formatStopwatchParts(swElapsedMs), [swElapsedMs]);

  const contextValue = useMemo(
    () => ({
      swRunning,
      swElapsedMs,
      swParts,
      laps,
      cronoFullscreenOpen,
      setCronoFullscreenOpen,
      sessionTarget,
      setSessionTarget,
      startStopwatch,
      pauseStopwatch,
      togglePlayPause,
      resetStopwatch,
      recordLap,
      detachedMode,
      isDetached: detachedMode !== "none",
      pipCapabilities,
      detachNotice,
      detachStopwatch,
      dockStopwatch,
      returnToCrono,
    }),
    [
      swRunning,
      swElapsedMs,
      swParts,
      laps,
      cronoFullscreenOpen,
      sessionTarget,
      setSessionTarget,
      startStopwatch,
      pauseStopwatch,
      togglePlayPause,
      resetStopwatch,
      recordLap,
      detachedMode,
      pipCapabilities,
      detachNotice,
      detachStopwatch,
      dockStopwatch,
      returnToCrono,
    ]
  );

  return (
    <LockInCronoContext.Provider value={contextValue}>
      {children}

      {/* Hidden live Canvas + Video PiP bridge (kept mounted with opacity-0.001 for iOS Safari WebKit compatibility) */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          width: "1px",
          height: "1px",
          bottom: 0,
          right: 0,
          opacity: 0.001,
          pointerEvents: "none",
          overflow: "hidden",
          zIndex: -1,
        }}
      >
        <canvas
          ref={pipCanvasRef}
          width={VIDEO_PIP_WIDTH}
          height={VIDEO_PIP_HEIGHT}
        />
        <video
          ref={pipVideoRef}
          muted
          playsInline
          autoPlay
          webkit-playsinline="true"
          x-webkit-airplay="deny"
        />
      </div>

      {/* Tier 1: Native Desktop Document Picture-in-Picture Portal */}
      {detachedMode === "document-pip" && documentPipWindow && documentPipContainer && (
        <CronoDocumentPipView
          pipWindow={documentPipWindow}
          pipContainer={documentPipContainer}
          isRunning={swRunning}
          elapsedMs={swElapsedMs}
          parts={swParts}
          laps={laps}
          onTogglePlay={togglePlayPause}
          onLap={recordLap}
          onReset={resetStopwatch}
          onReturnToApp={() => returnToCrono({ openFullscreen: false })}
        />
      )}

      {/* Tier 3: Draggable Liquid Glass In-App Floating Mini-Player */}
      {detachedMode === "floating" && (
        <CronoFloatingMiniPlayer
          isRunning={swRunning}
          elapsedMs={swElapsedMs}
          parts={swParts}
          laps={laps}
          canUpgradeToNativePip={
            pipCapabilities.supportsDocumentPip || pipCapabilities.supportsVideoPip
          }
          detachNotice={detachNotice}
          onTogglePlay={togglePlayPause}
          onLap={recordLap}
          onReset={resetStopwatch}
          onUpgradeToNativePip={() => detachStopwatch()}
          onReturnToApp={() => returnToCrono({ openFullscreen: false })}
          onDismiss={() => dockStopwatch({ markAutoFloatDismissed: true })}
        />
      )}
    </LockInCronoContext.Provider>
  );
}

export function useLockInCrono() {
  return useContext(LockInCronoContext);
}
