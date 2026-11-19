"use client";

import React from "react";

export default function PuroResetLogo({
  className = "",
  ariaLabel = "You got this",
}) {
  return (
    <span
      className={`font-heading font-black text-sm sm:text-base tracking-[-0.03em] uppercase inline-flex items-center gap-3 text-neutral-950 dark:text-white select-none ${className}`}
      aria-label={ariaLabel}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/3d-cyan-sphere.png"
        alt=""
        className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0"
      />
      <span>YOU GOT THIS</span>
    </span>
  );
}
