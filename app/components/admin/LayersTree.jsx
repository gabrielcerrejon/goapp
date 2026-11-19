// components/admin/LayersTree.jsx
"use client";

import React from "react";

export default function LayersTree({
  sections = [],
  selectedSectionId = null,
  onSelectSection = () => {},
  onAddSection = () => {},
  onDeleteSection = () => {},
  onMoveSection = () => {},
  onDuplicateSection = () => {},
}) {
  return (
    <div className="flex flex-col h-full bg-neutral-900 border-r border-neutral-800 text-neutral-200 select-none">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
        <div className="flex items-center space-x-2">
          <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Capas / Secciones</span>
        </div>
        <span className="text-[11px] font-mono bg-neutral-800 px-2 py-0.5 rounded text-neutral-400">
          {sections.length}
        </span>
      </div>

      {/* Sections List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-thin scrollbar-thumb-neutral-800">
        {sections.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-neutral-500">
            <p>No hay secciones en esta página.</p>
            <p className="mt-1">Haz clic en &quot;Añadir Sección&quot; para comenzar.</p>
          </div>
        ) : (
          sections.map((section, idx) => {
            const isSelected = selectedSectionId === section.id;
            return (
              <div
                key={section.id || idx}
                onClick={() => onSelectSection(section.id)}
                className={`group flex items-center justify-between px-3 py-2.5 rounded-lg text-xs cursor-pointer transition-colors border ${
                  isSelected
                    ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300 font-medium shadow-sm"
                    : "bg-neutral-800/40 hover:bg-neutral-800/80 border-transparent text-neutral-300"
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0 flex-1 mr-2">
                  <span className="text-[10px] text-neutral-500 font-mono w-4 text-right">
                    {idx + 1}
                  </span>
                  <div className="w-2 h-2 rounded-full bg-emerald-400/70 shrink-0" />
                  <span className="truncate">
                    {section.title || section.type || `Sección ${idx + 1}`}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider bg-neutral-800/90 text-neutral-400 px-1.5 py-0.5 rounded shrink-0">
                    {section.type || "bloque"}
                  </span>
                </div>

                {/* Layer Quick Actions */}
                <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {/* Move Up */}
                  <button
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveSection(idx, -1);
                    }}
                    title="Mover arriba"
                    className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white disabled:opacity-20"
                  >
                    ▲
                  </button>
                  {/* Move Down */}
                  <button
                    disabled={idx === sections.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveSection(idx, 1);
                    }}
                    title="Mover abajo"
                    className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white disabled:opacity-20"
                  >
                    ▼
                  </button>
                  {/* Duplicate */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateSection(section.id);
                    }}
                    title="Duplicar sección"
                    className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white"
                  >
                    📋
                  </button>
                  {/* Delete */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSection(section.id);
                    }}
                    title="Eliminar sección"
                    className="p-1 hover:bg-red-950/80 rounded text-neutral-400 hover:text-red-400"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Section Quick Bar */}
      <div className="p-3 border-t border-neutral-800">
        <button
          onClick={onAddSection}
          className="w-full flex items-center justify-center space-x-2 py-2 px-3 rounded-lg text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border border-neutral-700 hover:border-emerald-500/30 transition-all"
        >
          <span className="text-base font-bold leading-none">+</span>
          <span>Añadir Sección</span>
        </button>
      </div>
    </div>
  );
}
