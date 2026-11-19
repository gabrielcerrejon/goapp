"use client";

import React from "react";
import BrandGuaranteeBadgeCustom from "@/components/custom/brand-guarantee";

export default function BrandGuaranteeBadge({
  element = {},
  sharedData = {},
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
}) {
  const isDarkTheme = sharedData?.isDarkTheme !== undefined
    ? Boolean(sharedData.isDarkTheme)
    : (sharedData?.isSectionBgDark !== undefined
        ? Boolean(sharedData.isSectionBgDark)
        : (sharedData?.previewTheme ? sharedData.previewTheme === "dark" : undefined));

  return (
    <BrandGuaranteeBadgeCustom
      id={element.id}
      isDarkTheme={isDarkTheme}
      mode={mode}
      viewport={viewport}
      isSelected={isSelected}
    />
  );
}
