"use client";

import React from "react";
import RealReviewsShowcase from "@/components/custom/real-reviews";

/**
 * Puente del Builder para el elemento complejo desacoplado de Reseñas Reales (`real_reviews`).
 * Conecta `components/custom/real-reviews` con `ComplexElementAdapter` y `SectionRenderer`.
 */
export default function RealReviewsSection({
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  sharedData = null,
  isDarkTheme = undefined,
  element = null,
  isEditing = false,
}) {
  const effectiveMode = isEditing ? "edit" : mode;
  const maxItems =
    typeof element?.metadata?.maxItems === "number"
      ? element.metadata.maxItems
      : 12;

  const resolvedDark =
    sharedData?.isSectionBgDark !== undefined
      ? Boolean(sharedData.isSectionBgDark)
      : isDarkTheme !== undefined
        ? Boolean(isDarkTheme)
        : sharedData?.isDarkTheme !== undefined
          ? Boolean(sharedData.isDarkTheme)
          : undefined;

  return (
    <RealReviewsShowcase
      mode={effectiveMode}
      viewport={viewport}
      isSelected={isSelected}
      onSelect={onSelect}
      sharedData={sharedData}
      isDarkTheme={resolvedDark}
      maxItems={maxItems}
    />
  );
}
