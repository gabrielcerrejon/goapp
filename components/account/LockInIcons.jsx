"use client";

import React from "react";

/**
 * Minimalist flat precision stopwatch mark.
 */
export function FlatStopwatchIcon({ className = "w-10 h-10" }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="20" y="5" width="8" height="3.2" rx="1.6" fill="currentColor" opacity="0.85" />
      <rect
        x="34.2"
        y="9.5"
        width="5"
        height="3"
        rx="1.5"
        transform="rotate(42 34.2 9.5)"
        fill="currentColor"
        opacity="0.55"
      />
      <circle
        cx="24"
        cy="27"
        r="15.5"
        stroke="currentColor"
        strokeWidth="2.4"
        opacity="0.92"
      />
      <line
        x1="24"
        y1="27"
        x2="31.5"
        y2="18.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="24" cy="27" r="2.2" fill="currentColor" />
    </svg>
  );
}

/**
 * Minimalist dark obsidian hourglass emblem ("reloj de arena minimalista") for Tempo mode.
 */
export function MinimalHourglassMark({ className = "w-11 h-11" }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="20" fill="#090A0D" />
      <circle
        cx="24"
        cy="24"
        r="19"
        stroke="#FFFFFF"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      {/* Horizontal top & bottom bars */}
      <line
        x1="16.5"
        y1="13"
        x2="31.5"
        y2="13"
        stroke="#F5F5F7"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="16.5"
        y1="35"
        x2="31.5"
        y2="35"
        stroke="#F5F5F7"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Upper & lower glass chambers */}
      <path
        d="M18.2 13V16.6C18.2 19.8 21.8 22.4 24 24C26.2 22.4 29.8 19.8 29.8 16.6V13"
        stroke="#E4E4E7"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18.2 35V31.4C18.2 28.2 21.8 25.6 24 24C26.2 25.6 29.8 28.2 29.8 31.4V35"
        stroke="#E4E4E7"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Minimalist sand silhouettes */}
      <path
        d="M20.5 17.2H27.5C26.7 19.2 25.1 20.6 24 21.5C22.9 20.6 21.3 19.2 20.5 17.2Z"
        fill="#FFFFFF"
        fillOpacity="0.32"
      />
      <path
        d="M19.8 33.4H28.2C27.2 30.8 25.3 29.2 24 28.3C22.7 29.2 20.8 30.8 19.8 33.4Z"
        fill="#F5F5F7"
      />
      <circle cx="24" cy="26.2" r="0.8" fill="#F5F5F7" />
    </svg>
  );
}

export const DarkClockMark = MinimalHourglassMark;

/**
 * Flat visual minimalist tomato icon ("tomatito con estética plana visual") for Pomo mode.
 */
export function FlatTomatoIcon({ className = "w-11 h-11" }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Flat tomato body */}
      <path
        d="M24 13.5C14.8 13.5 8.5 19.3 8.5 27.6C8.5 36.1 15 41.5 24 41.5C33 41.5 39.5 36.1 39.5 27.6C39.5 19.3 33.2 13.5 24 13.5Z"
        fill="#9E1B32"
      />
      {/* Subtle top calyx */}
      <path
        d="M24 6.5C24.9 6.5 25.5 7.2 25.5 8.2V11.2C27.9 10.1 30.8 10.6 32.3 12.1C30.4 13.4 27.9 14.3 25.5 14.4C26.5 15.8 27 17.3 26.8 18.8C25.2 17.8 24.4 16.5 24 15.2C23.6 16.5 22.8 17.8 21.2 18.8C21 17.3 21.5 15.8 22.5 14.4C20.1 14.3 17.6 13.4 15.7 12.1C17.2 10.6 20.1 10.1 22.5 11.2V8.2C22.5 7.2 23.1 6.5 24 6.5Z"
        fill="#3E8E63"
      />
    </svg>
  );
}

/**
 * Tomato-shaped "0" digit glyph used inside the Pomodoro fullscreen countdown counter.
 * Renders cleanly inline alongside tabular numerals while preserving unmistakable "0" legibility.
 */
export function TomatoZeroGlyph({ isBreak = false }) {
  const bodyColor = isBreak ? "#D9F7E6" : "#FFF1F2";
  const calyxColor = isBreak ? "#34D399" : "#6EE7B7";

  return (
    <span
      className="inline-flex items-center justify-center align-baseline mx-[0.02em]"
      style={{ width: "0.62em", height: "0.78em", transform: "translateY(0.03em)" }}
      aria-label="0"
    >
      <svg
        viewBox="0 0 64 82"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        {/* Flat calyx crown sitting atop the tomato loop */}
        <path
          d="M32 1C33.4 1 34.4 2.1 34.4 3.6V9.2C38.6 7.4 43.2 8.2 45.8 10.8C42.6 13.1 38.4 14.4 34.5 14.6C35.8 16.6 36.2 18.7 35.6 20.8C33.6 19.3 32.5 17.6 32 16C31.5 17.6 30.4 19.3 28.4 20.8C27.8 18.7 28.2 16.6 29.5 14.6C25.6 14.4 21.4 13.1 18.2 10.8C20.8 8.2 25.4 7.4 29.6 9.2V3.6C29.6 2.1 30.6 1 32 1Z"
          fill={calyxColor}
        />
        {/* Sculpted tomato ring shaped as the digit 0 (evenodd inner oval cutout) */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M32 13C14.5 13 4 25.6 4 46.5C4 67.4 14.5 80 32 80C49.5 80 60 67.4 60 46.5C60 25.6 49.5 13 32 13ZM32 25.5C22.4 25.5 17.8 33.4 17.8 46.5C17.8 59.6 22.4 67.5 32 67.5C41.6 67.5 46.2 59.6 46.2 46.5C46.2 33.4 41.6 25.5 32 25.5Z"
          fill={bodyColor}
        />
      </svg>
    </span>
  );
}
