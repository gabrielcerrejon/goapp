"use client";

import React from "react";
import BrandMarquee from "@/components/storefront/BrandMarquee";

export default function BrandMarqueeSection({
  section = {},
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
}) {
  const isEditMode = mode === "edit";
  const content = section.content || {};

  const handleUpdateText = (field, val) => {
    if (typeof onUpdateSection === "function") {
      onUpdateSection(section.id || "sec_brand_marquee_canonical", {
        ...section,
        content: {
          ...(section.content || {}),
          [field]: val,
        },
      });
    }
  };

  return (
    <div
      onClick={(e) => {
        if (isEditMode) {
          e.stopPropagation();
          onSelect("section", section.id || "sec_brand_marquee_canonical");
        }
      }}
      className={`relative w-full m-0 p-0 transition-all ${
        isEditMode
          ? `cursor-pointer ${
              isSelected
                ? "ring-2 ring-amber-400 ring-offset-2 ring-offset-slate-900 shadow-xl"
                : "hover:ring-1 hover:ring-amber-400/50"
            }`
          : ""
      }`}
    >
      {/* Actual Marquee */}
      <BrandMarquee
        isEditMode={isEditMode}
        content={content}
        viewport={viewport}
        isMobileViewport={viewport === "mobile"}
        onUpdateText={handleUpdateText}
        onSelect={() => onSelect("section", section.id || "sec_brand_marquee_canonical")}
      />
    </div>
  );
}
