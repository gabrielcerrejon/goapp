// components/admin/RealisticPhone.jsx
"use client";

import React from "react";

/**
 * RealisticPhone component: renders a realistic 390px mobile viewport frame
 * (iPhone style) with dynamic island / notch, sleek bezel, side buttons,
 * and a scrollable viewport container without horizontal overflow.
 */
export default function RealisticPhone({ children, className = "" }) {
  return (
    <div className={`relative mx-auto my-6 select-none ${className}`}>
      {/* Outer Phone Hardware Body */}
      <div className="relative w-[390px] h-[812px] bg-neutral-900 rounded-[52px] p-[12px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.15),0_0_0_4px_rgba(30,30,35,0.8)] border-[3px] border-neutral-800 transition-all duration-300">
        
        {/* Left Side Buttons (Volume Up, Volume Down, Action) */}
        <div className="absolute -left-[5px] top-[115px] w-[3px] h-[26px] bg-neutral-700 rounded-l-sm opacity-80" />
        <div className="absolute -left-[5px] top-[160px] w-[3px] h-[50px] bg-neutral-700 rounded-l-sm opacity-80" />
        <div className="absolute -left-[5px] top-[225px] w-[3px] h-[50px] bg-neutral-700 rounded-l-sm opacity-80" />
        
        {/* Right Side Power Button */}
        <div className="absolute -right-[5px] top-[170px] w-[3px] h-[75px] bg-neutral-700 rounded-r-sm opacity-80" />

        {/* Screen Bezel & Container */}
        <div className="relative w-full h-full bg-neutral-950 rounded-[40px] overflow-hidden flex flex-col border border-neutral-800/60 shadow-inner">
          
          {/* Top Status Bar & Dynamic Island */}
          <div className="sticky top-0 z-50 flex items-center justify-between px-6 pt-3 pb-2 bg-neutral-950/90 backdrop-blur-md text-[11px] font-semibold text-neutral-300 border-b border-white/5 select-none pointer-events-none">
            {/* Clock */}
            <span>9:41</span>

            {/* Dynamic Island Pill */}
            <div className="h-5 w-24 bg-black rounded-full flex items-center justify-end px-2 space-x-1.5 shadow-sm border border-neutral-800/80">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 animate-pulse" />
              <div className="w-2.5 h-2.5 rounded-full bg-neutral-800" />
            </div>

            {/* Status Icons (Signal, Wifi, Battery) */}
            <div className="flex items-center space-x-1.5 text-xs text-neutral-400">
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M12 3c-4.97 0-9 4.03-9 9 0 2.12.74 4.07 1.97 5.61L12 22l7.03-4.39C20.26 16.07 21 14.12 21 12c0-4.97-4.03-9-9-9z"/>
              </svg>
              <div className="w-5 h-2.5 border border-neutral-400 rounded-sm p-0.5 flex items-center">
                <div className="w-full h-full bg-neutral-300 rounded-[1px]" />
              </div>
            </div>
          </div>

          {/* Interactive Scrollable Viewport */}
          <div className="flex-1 w-full overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-neutral-700 scrollbar-track-transparent">
            <div className="min-w-0 w-full overflow-x-hidden">
              {children}
            </div>
          </div>

          {/* Home Indicator Bar */}
          <div className="sticky bottom-0 z-50 w-full py-2 bg-neutral-950/80 backdrop-blur-sm flex justify-center pointer-events-none">
            <div className="w-32 h-1 bg-white/40 rounded-full" />
          </div>

        </div>
      </div>
    </div>
  );
}
