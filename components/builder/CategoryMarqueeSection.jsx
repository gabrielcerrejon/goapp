"use client";

import React from "react";
import CategoryCarousel from "@/components/custom/category-carousel";

export default function CategoryMarqueeSection({
  section = {},
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  categories = null,
}) {
  const isEditMode = mode === "edit";

  return (
    <div
      onClick={(e) => {
        if (isEditMode) {
          e.stopPropagation();
          onSelect("section", section.id || "sec_category_marquee_canonical");
        }
      }}
      className={`relative w-full m-0 p-0 transition-all ${
        isEditMode
          ? `cursor-pointer ${
              isSelected
                ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-slate-900 shadow-xl"
                : "hover:ring-1 hover:ring-emerald-400/50"
            }`
          : ""
      }`}
    >
      <CategoryCarousel
        isEditMode={isEditMode}
        isSelected={isSelected}
        categories={categories}
        onSelect={() => onSelect("section", section.id || "sec_category_marquee_canonical")}
      />
    </div>
  );
}
