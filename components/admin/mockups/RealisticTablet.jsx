"use client";

import React, { useRef, useState, useEffect } from "react";

/**
 * Canonical target tablet resolution for the realistic iPad simulator.
 * 768px is the canonical iPad portrait CSS viewport width (and the Tailwind md: breakpoint start)
 * where tablet layouts, typography, and grids render with authentic proportions.
 */
const CANONICAL_TABLET_WIDTH = 768;

/**
 * RealisticTablet
 * Photorealistic modern iPad Pro / Air frame with canonical 4:3 screen aspect ratio.
 * Features anodized aluminum finish, rounded corners, front FaceTime camera lens,
 * subtle screen reflection, iOS Home Indicator, and proportional ResizeObserver scaling.
 */
export default function RealisticTablet({
  children,
  floatingToolbar = null,
  previewTheme = "light",
  previewLightTone = "#ffffff",
  previewDarkTone = "#09090b",
}) {
  const isDark = previewTheme === "dark";
  const activeTone = isDark ? (previewDarkTone || "#09090b") : (previewLightTone || "#ffffff");
  const screenRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [supportsZoom, setSupportsZoom] = useState(true);

  useEffect(() => {
    setSupportsZoom(typeof document !== "undefined" && "zoom" in document.documentElement.style);
    if (typeof window !== "undefined") {
      window.__ANTIGRAVITY_SIMULATOR__ = true;
      return () => {
        window.__ANTIGRAVITY_SIMULATOR__ = false;
      };
    }
  }, []);

  useEffect(() => {
    if (!screenRef.current) return;
    const el = screenRef.current;

    const updateScale = () => {
      const currentWidth = el.clientWidth;
      if (currentWidth > 0) {
        setScale(currentWidth / CANONICAL_TABLET_WIDTH);
      }
    };

    updateScale();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect && entry.contentRect.width > 0) {
          setScale(entry.contentRect.width / CANONICAL_TABLET_WIDTH);
        }
      }
    });

    resizeObserver.observe(el);
    return () => resizeObserver.disconnect();
  }, []);

  return (
    <div className="flex flex-col items-center select-none relative my-auto max-w-full">
      {/* Floating Section Toolbar protruding above the tablet frame */}
      {floatingToolbar}

      {/* ================= 1. ALUMINUM TABLET CHASSIS ================= */}
      <div className="relative">
        {/* Top Power Button / TouchID */}
        <div className="w-[38px] h-[3px] bg-gradient-to-t from-[#595c66] to-[#303238] rounded-t-xs absolute -top-[3px] right-[40px] border-t border-l border-r border-[#707480]/60 shadow-xs"></div>

        {/* Volume Buttons (Right Rail) */}
        <div className="w-[3px] h-[36px] bg-gradient-to-l from-[#595c66] to-[#303238] rounded-r-xs absolute -right-[3px] top-[70px] border-r border-t border-b border-[#707480]/60 shadow-xs"></div>
        <div className="w-[3px] h-[36px] bg-gradient-to-l from-[#595c66] to-[#303238] rounded-r-xs absolute -right-[3px] top-[115px] border-r border-t border-b border-[#707480]/60 shadow-xs"></div>

        {/* Outer Anodized Aluminum Bezel */}
        <div className="rounded-[36px] p-[2.5px] bg-gradient-to-b from-[#4e5159] via-[#32343a] to-[#1c1d22] shadow-[0_30px_70px_-15px_rgba(0,0,0,0.7),0_10px_25px_-5px_rgba(0,0,0,0.4)] border border-[#5f626c]/60">
          {/* Inner Bezel Ring */}
          <div className="rounded-[34px] p-[10px] sm:p-[12px] bg-gradient-to-tr from-[#1b1c20] via-[#24252a] to-[#16171a] border border-[#363840] relative">
            
            {/* Front FaceTime Camera (centered in top bezel) */}
            <div className="absolute top-[5px] left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#08090d] flex items-center justify-center ring-1 ring-zinc-800 z-30 shadow-inner">
              <div className="w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-[#0b2447] to-[#1d63a8] flex items-center justify-center">
                <div className="w-0.5 h-0.5 rounded-full bg-black"></div>
              </div>
            </div>

            {/* ================= 2. ACTIVE TABLET RETINA DISPLAY (4:3 RATIO) ================= */}
            <div
              style={{
                height: "clamp(680px, calc(100vh - 160px), 880px)",
                width: "calc(clamp(680px, calc(100vh - 160px), 880px) * (3 / 4))",
                aspectRatio: "3 / 4",
                backgroundColor: activeTone,
              }}
              className="rounded-[24px] overflow-hidden relative shadow-[inset_0_0_10px_rgba(0,0,0,0.5)] border border-black flex flex-col shrink-0 transition-colors duration-300"
            >
              {/* Subtle glass reflection across display */}
              <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-transparent to-white/[0.03] pointer-events-none z-30"></div>

              {/* Bottom Home Indicator Bar (Apple iPadOS standard) */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-36 h-1 bg-black/30 dark:bg-white/40 rounded-full z-40 pointer-events-none backdrop-blur-xs"></div>

              {/* Native scrollable screen container for tablet storefront */}
              <div
                ref={screenRef}
                data-simulator="true"
                data-mode="simulator"
                data-lenis-prevent="true"
                className={`w-full h-full overflow-y-auto overflow-x-hidden overscroll-y-contain pt-4 pb-6 builder-tablet-canvas relative z-10 transition-colors duration-300 ${isDark ? "dark" : ""}`}
                style={{
                  backgroundColor: activeTone,
                  "--main-bg": activeTone,
                  "--main-fg": isDark ? "#f4f4f5" : "#09090b",
                  colorScheme: isDark ? "dark" : "light",
                  touchAction: "pan-x pan-y",
                  WebkitOverflowScrolling: "touch",
                }}
              >
                <div
                  data-canvas-scale={scale}
                  className="overflow-x-hidden max-w-[768px] w-full"
                  style={
                    supportsZoom
                      ? {
                          width: `${CANONICAL_TABLET_WIDTH}px`,
                          maxWidth: `${CANONICAL_TABLET_WIDTH}px`,
                          zoom: scale,
                          minHeight: "100%",
                          overflowX: "hidden",
                        }
                      : {
                          width: `${CANONICAL_TABLET_WIDTH}px`,
                          maxWidth: `${CANONICAL_TABLET_WIDTH}px`,
                          transform: `scale(${scale})`,
                          transformOrigin: "top left",
                          minHeight: "100%",
                          overflowX: "hidden",
                        }
                  }
                >
                  {children}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
