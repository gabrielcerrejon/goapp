"use client";

import React from "react";
import JaguarPawInteractive from "@/components/custom/jaguar-paw";

export default function JaguarPawVariant({
  section = {},
  content = {},
  element = {},
  sharedData = {},
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
}) {
  const isEditMode = mode === "edit";

  const isDarkTheme = sharedData?.isDarkTheme !== undefined
    ? Boolean(sharedData.isDarkTheme)
    : (sharedData?.previewTheme ? sharedData.previewTheme === "dark" : undefined);

  // Extracción canónica de los únicos dos parámetros configurables
  const text =
    content?.text ||
    section?.content?.text ||
    section?.metadata?.text ||
    element?.metadata?.text ||
    element?.content?.text ||
    section?.content?.title ||
    "PURO RESET // DEPREDADOR";

  const flashColor =
    section?.metadata?.flashColor ||
    element?.metadata?.flashColor ||
    section?.style?.flashColor ||
    "#FF5E00";

  return (
    <div
      onClick={(e) => {
        if (isEditMode) {
          e.stopPropagation();
          if (section?.id) {
            onSelect("section", section.id);
          } else if (element?.id) {
            onSelect("element", element.id);
          }
        }
      }}
      className="relative w-full h-full m-0 p-0"
    >
      <JaguarPawInteractive
        text={text}
        flashColor={flashColor}
        isDarkTheme={isDarkTheme}
        isEditMode={isEditMode}
        isSelected={isSelected}
        onSelect={onSelect}
      />
    </div>
  );
}
