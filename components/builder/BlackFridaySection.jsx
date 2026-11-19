"use client";

import React from "react";
import BlackFridayEditorialSection from "@/components/custom/black-friday";

/**
 * Puente del Builder para el elemento/sección complejo desacoplado de Black Friday (`black_friday`).
 * Conecta `components/custom/black-friday` con `ComplexElementAdapter`, `InteractiveComplexSection` y `SectionRenderer`.
 */
export default function BlackFridaySection({
  section = null,
  element = null,
  sharedData = null,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  isDarkTheme = undefined,
  isEditing = false,
  productIds: productIdsProp = null,
}) {
  const effectiveMode = isEditing ? "edit" : mode;
  const selectedProductIds = Array.isArray(section?.metadata?.productIds)
    ? section.metadata.productIds
    : Array.isArray(element?.metadata?.productIds)
      ? element.metadata.productIds
      : Array.isArray(productIdsProp)
        ? productIdsProp
        : [];

  const resolvedDark =
    sharedData?.isSectionBgDark !== undefined
      ? Boolean(sharedData.isSectionBgDark)
      : isDarkTheme !== undefined
        ? Boolean(isDarkTheme)
        : sharedData?.isDarkTheme !== undefined
          ? Boolean(sharedData.isDarkTheme)
          : sharedData?.previewTheme
            ? sharedData.previewTheme === "dark"
            : undefined;

  const handleSelectBridge = () => {
    if (section?.id) {
      onSelect("section", section.id);
    } else if (element?.id) {
      onSelect("element", element.id);
    } else {
      onSelect();
    }
  };

  return (
    <BlackFridayEditorialSection
      id={section?.id || element?.id || "sec_black_friday_canonical"}
      mode={effectiveMode}
      viewport={viewport}
      isSelected={isSelected}
      onSelect={handleSelectBridge}
      sharedData={sharedData}
      selectedProductIds={selectedProductIds}
      isDarkTheme={resolvedDark}
    />
  );
}
