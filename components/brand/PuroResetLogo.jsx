"use client";

import React from "react";
import { BrandFlatDot } from "@/components/shared/Vector3DShapes";

export default function PuroResetLogo({
  className = "",
  ariaLabel = "You got this",
}) {
  return (
    <span
      className={`font-heading font-black text-sm sm:text-base tracking-[-0.03em] uppercase inline-flex items-center gap-3 text-neutral-950 dark:text-white select-none ${className}`}
      aria-label={ariaLabel}
    >
      <BrandFlatDot size={18} className="w-4 h-4 sm:w-5 sm:h-5" />
      <span>YOU GOT THIS</span>
    </span>
  );
}
