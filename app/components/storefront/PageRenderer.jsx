// components/storefront/PageRenderer.jsx
"use client";

import React from "react";
import SectionRenderer from "./SectionRenderer";

/**
 * PageRenderer component
 * Generic, reusable page canvas for Storefront & Editor Preview
 *
 * @param {Array} sections - Array of section configuration blocks
 * @param {string} selectedSectionId - (Optional) ID of currently active section in editor
 * @param {Function} onSelectSection - (Optional) Handler when a section is clicked in editor mode
 * @param {boolean} isInteractive - True when running inside editor canvas
 * @param {React.ReactNode} fallback - Custom fallback JSX if no sections exist
 */
export default function PageRenderer({
  sections = [],
  selectedSectionId = null,
  onSelectSection = null,
  isInteractive = false,
  fallback = null,
  className = "",
}) {
  if (!sections || !Array.isArray(sections) || sections.length === 0) {
    if (fallback) return fallback;

    return (
      <div className="w-full min-w-0 py-24 px-4 text-center select-none bg-neutral-950 text-neutral-400">
        <div className="max-w-md mx-auto space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-500">
            📄
          </div>
          <h3 className="text-base font-semibold text-neutral-200">Página sin contenido personalizado</h3>
          <p className="text-xs text-neutral-500">
            Añade bloques y secciones desde el editor visual para configurar esta página.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full min-w-0 overflow-x-hidden flex flex-col bg-neutral-950 ${className}`}>
      {sections.map((section, index) => (
        <SectionRenderer
          key={section.id || `section-${index}`}
          section={section}
          isSelected={selectedSectionId === section.id}
          onSelect={onSelectSection}
          isInteractive={isInteractive}
        />
      ))}
    </div>
  );
}
