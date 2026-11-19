"use client";

import React, { useRef, useState, useEffect } from "react";

/**
 * Canonical target mobile resolution for the realistic iPhone simulator.
 * 390px is the standard iPhone 14/15/16 Pro CSS viewport width where mobile layouts,
 * typography, and microinteractions render with authentic proportions.
 */
const CANONICAL_MOBILE_WIDTH = 390;

/**
 * RealisticPhone
 * Photorealistic modern iPhone (15/16 Pro) frame with canonical 19.5:9 screen aspect ratio.
 * Features brushed Natural Titanium finish, 3D hardware buttons with metallic highlights,
 * micro-injected antenna bands, Apple Dynamic Island with TrueDepth camera optics,
 * speaker slit, and multi-layer ambient occlusion drop shadows.
 * 
 * PROPORTIONAL SCALING:
 * Measures the physical screen width and scales the canonical 390px mobile content
 * so that all fonts, paddings, images, and layout elements scale in exact proportion
 * when the side panels (left sections or right inspector) are opened or closed.
 */
export default function RealisticPhone({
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
        setScale(currentWidth / CANONICAL_MOBILE_WIDTH);
      }
    };

    updateScale();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect && entry.contentRect.width > 0) {
          setScale(entry.contentRect.width / CANONICAL_MOBILE_WIDTH);
        }
      }
    });

    resizeObserver.observe(el);
    return () => resizeObserver.disconnect();
  }, []);

  return (
    <div className="flex flex-col items-center select-none relative my-auto max-w-full">
      {/* Floating Section Toolbar / Bocadillo protruding above the iPhone top frame */}
      {floatingToolbar}

      {/* ================= 1. TITANIUM CHASSIS WITH HARDWARE BUTTONS ================= */}
      <div className="relative">
        
        {/* Physical Hardware Buttons (Left Rail: Action Button + Volume Up/Down) */}
        {/* Action Button */}
        <div className="w-[4px] h-[22px] bg-gradient-to-r from-[#595c66] to-[#303238] rounded-l-xs absolute -left-[4px] top-[100px] border-l border-t border-b border-[#707480]/60 shadow-md"></div>
        {/* Volume Up */}
        <div className="w-[4px] h-[46px] bg-gradient-to-r from-[#595c66] to-[#303238] rounded-l-xs absolute -left-[4px] top-[138px] border-l border-t border-b border-[#707480]/60 shadow-md"></div>
        {/* Volume Down */}
        <div className="w-[4px] h-[46px] bg-gradient-to-r from-[#595c66] to-[#303238] rounded-l-xs absolute -left-[4px] top-[196px] border-l border-t border-b border-[#707480]/60 shadow-md"></div>

        {/* Physical Hardware Button (Right Rail: Power / Side Button) */}
        <div className="w-[4px] h-[68px] bg-gradient-to-l from-[#595c66] to-[#303238] rounded-r-xs absolute -right-[4px] top-[148px] border-r border-t border-b border-[#707480]/60 shadow-md"></div>

        {/* Micro-injected Polymer Antenna Bands */}
        <div className="w-[2px] h-[6px] bg-[#16171a] absolute -left-[2px] top-[60px] z-20"></div>
        <div className="w-[2px] h-[6px] bg-[#16171a] absolute -right-[2px] top-[60px] z-20"></div>
        <div className="w-[2px] h-[6px] bg-[#16171a] absolute -left-[2px] bottom-[70px] z-20"></div>
        <div className="w-[2px] h-[6px] bg-[#16171a] absolute -right-[2px] bottom-[70px] z-20"></div>

        {/* Aerospace Titanium Outer Body Frame with Specular Rim */}
        <div className="rounded-[54px] p-[3px] bg-gradient-to-b from-[#4e5159] via-[#32343a] to-[#1c1d22] shadow-[0_30px_70px_-15px_rgba(0,0,0,0.7),0_10px_25px_-5px_rgba(0,0,0,0.4)] border border-[#5f626c]/60">
          
          {/* Inner Titanium Bevel Ring */}
          <div className="rounded-[51px] p-[8px] sm:p-[10px] bg-gradient-to-tr from-[#1b1c20] via-[#24252a] to-[#16171a] border border-[#363840] relative">
            
            {/* Top Micro-Perforated Ear Speaker Slit */}
            <div className="absolute top-[5px] left-1/2 -translate-x-1/2 w-14 h-[3px] bg-[#090a0c] rounded-full border-t border-white/10 z-30 shadow-inner"></div>

            {/* ================= 2. ACTIVE OLED SCREEN (CANONICAL 19.5:9 RATIO) ================= */}
            <div 
              style={{
                height: "clamp(680px, calc(100vh - 160px), 820px)",
                width: "calc(clamp(680px, calc(100vh - 160px), 820px) * (9 / 19.5))",
                aspectRatio: "9 / 19.5",
                backgroundColor: activeTone,
              }}
              className="rounded-[42px] overflow-hidden relative shadow-[inset_0_0_10px_rgba(0,0,0,0.5)] border border-black flex flex-col shrink-0 transition-colors duration-300"
            >
              
              {/* Subtle glass reflection across display */}
              <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-transparent to-white/[0.04] pointer-events-none z-30"></div>

              {/* Apple Dynamic Island with TrueDepth Camera System */}
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-[116px] h-[30px] bg-black rounded-full z-40 flex items-center justify-between px-3 shadow-[0_2px_8px_rgba(0,0,0,0.6)] pointer-events-none ring-1 ring-white/5">
                {/* Front-Facing Camera with Sapphire Blue AR Reflection */}
                <div className="w-3 h-3 rounded-full bg-[#08090d] flex items-center justify-center ring-1 ring-zinc-800">
                  <div className="w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-[#0b2447] to-[#1d63a8] flex items-center justify-center">
                    <div className="w-0.5 h-0.5 rounded-full bg-black"></div>
                  </div>
                </div>

                {/* FaceID Infrared Flood Illuminator & Microphone */}
                <div className="flex items-center gap-1.5">
                  <div className="w-1 h-1 rounded-full bg-[#151722]/80 ring-1 ring-zinc-900"></div>
                  <div className="w-1.5 h-1.5 rounded-full bg-[#0d0f17]"></div>
                </div>
              </div>

              {/* Bottom Home Indicator Bar (Apple iOS standard) */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-32 h-1 bg-black/30 dark:bg-white/40 rounded-full z-40 pointer-events-none backdrop-blur-xs"></div>

              {/* Native scrollable screen container for mobile storefront */}
              <div 
                ref={screenRef}
                data-simulator="true"
                data-mode="simulator"
                data-lenis-prevent="true"
                className={`w-full h-full overflow-y-auto overflow-x-hidden overscroll-y-contain pt-9 pb-6 builder-mobile-canvas relative z-10 transition-colors duration-300 ${isDark ? "dark" : ""}`}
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
                  className="overflow-x-hidden max-w-[390px] w-full"
                  style={
                    supportsZoom
                      ? {
                          width: `${CANONICAL_MOBILE_WIDTH}px`,
                          maxWidth: `${CANONICAL_MOBILE_WIDTH}px`,
                          zoom: scale,
                          minHeight: "100%",
                          overflowX: "hidden",
                        }
                      : {
                          width: `${CANONICAL_MOBILE_WIDTH}px`,
                          maxWidth: `${CANONICAL_MOBILE_WIDTH}px`,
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
