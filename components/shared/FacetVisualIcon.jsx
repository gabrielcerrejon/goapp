"use client";

import React from "react";
import { LevelShapeIcon } from "@/components/shared/Vector3DShapes";

/**
 * Muestra la imagen personalizada de una sección/faceta (.png sin fondo o .svg)
 * o, si no se ha elegido ninguna, la forma geométrica 3D de nivel por defecto.
 */
export default function FacetVisualIcon({
  facet,
  level = 1,
  size = 32,
  className = "",
}) {
  const photo = typeof facet?.photo === "string" ? facet.photo.trim() : "";
  const isAllowedCustomImage =
    photo.startsWith("data:image/png;base64,") ||
    photo.startsWith("data:image/svg+xml;base64,");

  if (isAllowedCustomImage) {
    return (
      <img
        src={photo}
        alt={facet?.name ? `Icono de ${facet.name}` : "Icono de sección"}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`object-contain select-none shrink-0 bg-transparent ${className}`}
      />
    );
  }

  return <LevelShapeIcon level={level} size={size} className={className} />;
}
