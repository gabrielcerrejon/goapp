"use client";

import React, { useRef, useState, useEffect } from "react";

/**
 * Canonical target desktop resolution for the realistic laptop simulator.
 * 1536px is the standard modern Full HD / Retina desktop width at 100% scale
 * (1920x1080 @ 125% DPI = 1536px, or 1440-1920 range) where high-end agency layouts render with authentic proportions.
 */
const DEFAULT_CANONICAL_DESKTOP_WIDTH = 1920;

/**
 * RealisticLaptop
 * Photorealistic MacBook-style unibody laptop frame with exact 16:9 screen aspect ratio.
 * Features realistic brushed aluminum gradients, chamfered metallic edges,
 * optical camera lens reflection, CNC milled thumb scoop, and authentic multi-layer drop shadows.
 * 
 * PROPORTIONAL SCALING:
 * Automatically measures the physical screen width and scales the canonical 1536px desktop
 * content so that all fonts, paddings, images, and layout elements scale in exact proportion
 * when the side panels (left sections or right inspector) are opened or closed.
 */
export default function RealisticLaptop({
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
  const [desktopWidth, setDesktopWidth] = useState(DEFAULT_CANONICAL_DESKTOP_WIDTH);

  useEffect(() => {
    setSupportsZoom(typeof document !== "undefined" && "zoom" in document.documentElement.style);
    if (typeof window !== "undefined") {
      window.__ANTIGRAVITY_SIMULATOR__ = true;

      const syncDesktopWidth = () => {
        // Match canonical 1920px web desktop canvas width
        setDesktopWidth(DEFAULT_CANONICAL_DESKTOP_WIDTH);
      };

      syncDesktopWidth();
      window.addEventListener("resize", syncDesktopWidth);
      return () => {
        window.removeEventListener("resize", syncDesktopWidth);
        window.__ANTIGRAVITY_SIMULATOR__ = false;
      };
    }
  }, []);

  useEffect(() => {
    if (!screenRef.current) return;
    const el = screenRef.current;

    const updateScale = () => {
      const currentWidth = el.clientWidth;
      if (currentWidth > 0 && desktopWidth > 0) {
        setScale(currentWidth / desktopWidth);
      }
    };

    updateScale();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect && entry.contentRect.width > 0 && desktopWidth > 0) {
          setScale(entry.contentRect.width / desktopWidth);
        }
      }
    });

    resizeObserver.observe(el);
    return () => resizeObserver.disconnect();
  }, [desktopWidth]);

  return (
    <div className="w-full max-w-[980px] flex flex-col items-center select-none relative my-auto">
      {/* Floating Section Toolbar / Bocadillo protruding above the laptop screen */}
      {floatingToolbar}

      {/* ================= 1. LAPTOP DISPLAY LID ================= */}
      <div className="w-full relative">
        {/* Outer Aluminum Bevel & Specular Highlight */}
        <div className="w-full bg-gradient-to-b from-[#42444a] via-[#2a2c30] to-[#1e1f23] rounded-t-[20px] p-[3px] shadow-[0_15px_35px_-5px_rgba(0,0,0,0.6)] border border-[#52555d]/40">
          
          {/* Machine-machined metallic chamfer ring */}
          <div className="w-full bg-[#121316] rounded-t-[18px] p-[10px] sm:p-[12px] border border-[#2d2f35] relative">
            
            {/* Top Bezel: Camera, Sensors, Microphone */}
            <div className="w-full h-5 flex items-center justify-center relative mb-1.5">
              {/* Stereo Mic Holes (left of camera) */}
              <div className="flex items-center gap-1.5 mr-6 opacity-40">
                <span className="w-[1.5px] h-[1.5px] rounded-full bg-white/50"></span>
                <span className="w-[1.5px] h-[1.5px] rounded-full bg-white/50"></span>
              </div>

              {/* FaceTime HD Camera Module with Multi-Coating Lens Reflection */}
              <div className="w-3.5 h-3.5 rounded-full bg-[#08080a] ring-1 ring-zinc-700/80 flex items-center justify-center shadow-inner relative">
                {/* Outer lens housing */}
                <div className="w-2.5 h-2.5 rounded-full bg-[#0e1118] flex items-center justify-center">
                  {/* Cyan/Blue Anti-Reflective Iris Reflection */}
                  <div className="w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-[#0a2540] via-[#103b66] to-[#38bdf8]/60 flex items-center justify-center">
                    {/* Micro lens aperture point */}
                    <div className="w-0.5 h-0.5 rounded-full bg-black"></div>
                  </div>
                </div>
              </div>

              {/* Green indicator LED (standby off / faint lens sensor) */}
              <div className="w-1 h-1 rounded-full bg-emerald-500/20 ml-6"></div>
            </div>

            {/* ================= 2. ACTIVE SCREEN (EXACT 16:9 ASPECT RATIO) ================= */}
            <div 
              className="w-full aspect-[16/9] rounded-[4px] overflow-hidden relative shadow-[inset_0_0_8px_rgba(0,0,0,0.4)] border border-black/80 transition-colors duration-300"
              style={{ backgroundColor: activeTone }}
            >
              
              {/* Subtle glass reflection sheen across display */}
              <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-transparent to-white/[0.03] pointer-events-none z-20"></div>

              {/* Native scrollable screen container for storefront page */}
              <div 
                ref={screenRef}
                data-simulator="true"
                data-mode="simulator"
                data-lenis-prevent="true"
                className={`w-full h-full overflow-y-auto overflow-x-hidden overscroll-y-contain relative z-10 transition-colors duration-300 ${isDark ? "dark" : ""}`}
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
                  style={
                    supportsZoom
                      ? {
                          width: `${desktopWidth}px`,
                          zoom: scale,
                          minHeight: "100%",
                        }
                      : {
                          width: `${desktopWidth}px`,
                          transform: `scale(${scale})`,
                          transformOrigin: "top left",
                          minHeight: "100%",
                        }
                  }
                >
                  {children}
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* ================= 3. LAPTOP HINGE & UNIBODY BASE ================= */}
        {/* Recessed black hinge bar */}
        <div className="w-[45%] mx-auto h-[5px] bg-gradient-to-b from-[#08090a] to-[#17181c] rounded-b-xs border-x border-[#2d2f35]"></div>

        {/* Lower Unibody Keyboard Deck (protrudes 3D perspective style) */}
        <div className="w-[103%] -ml-[1.5%] relative">
          {/* Aluminum top edge with specular light reflection */}
          <div className="h-[9px] bg-gradient-to-b from-[#555861] via-[#353840] to-[#212328] rounded-t-xs border-t border-white/20 shadow-md"></div>
          
          {/* Front aluminum lip with CNC thumb scoop */}
          <div className="h-[12px] bg-gradient-to-b from-[#2b2d32] via-[#202125] to-[#151619] rounded-b-[14px] border-t border-black/50 relative flex items-center justify-center shadow-2xl">
            {/* CNC Milled Opening Notch */}
            <div className="w-28 h-2 bg-[#0c0d0f] rounded-b-md border-t border-[#3d4047] shadow-inner relative">
              {/* Highlight along the bottom scoop rim */}
              <div className="w-20 mx-auto h-[1px] bg-white/25 rounded-full mt-1"></div>
            </div>
          </div>
        </div>

        {/* ================= 4. REALISTIC DESK CONTACT & AMBIENT SHADOWS ================= */}
        {/* Dark direct contact shadow */}
        <div className="w-[96%] mx-auto h-2 bg-black/60 rounded-full blur-[2px] -mt-1 pointer-events-none"></div>
        {/* Soft wide ambient occlusion shadow */}
        <div className="w-[88%] mx-auto h-6 bg-black/30 rounded-full blur-lg -mt-2 pointer-events-none"></div>
      </div>
    </div>
  );
}
