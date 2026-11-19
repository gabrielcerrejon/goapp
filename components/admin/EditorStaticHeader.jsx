"use client";

import React from "react";
import Header from "@/components/storefront/Header";
import { Lock } from "lucide-react";

export default function EditorStaticHeader({
  isSelected = false,
  onSelect = () => {},
  viewport = "desktop",
}) {
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onSelect("system_header", "system-header");
      }}
      className={`relative w-full select-none cursor-pointer group transition-all duration-150 overflow-visible ${
        isSelected
          ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-slate-900 shadow-xl"
          : "hover:ring-1 hover:ring-indigo-400/50"
      }`}
    >
      {/* Barra informativa de bloque estático */}
      <div className={`absolute top-0 left-0 right-0 z-50 bg-neutral-950/95 border-b border-indigo-500/20 px-3.5 py-1 flex items-center justify-between text-neutral-300 text-xs backdrop-blur-md pointer-events-none transition-opacity duration-200 ${isSelected ? "opacity-100 shadow-md" : "opacity-0 group-hover:opacity-100"}`}>
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Lock className="w-2.5 h-2.5" />
          </span>
          <span className="font-bold text-white text-[11px] uppercase tracking-wider">
            Cabecera (Header)
          </span>
          <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded-full bg-indigo-400/10 border border-indigo-400/30 text-indigo-300">
            Bloque Estático • Ineditable
          </span>
        </div>
        <span className="text-[10px] text-neutral-400 font-mono hidden sm:inline">
          Global del Sistema
        </span>
      </div>

      {/* Renderizado auténtico de Header con intercepción de navegación y bloqueo estricto de clics en pantera */}
      <div className={`pointer-events-none [&_*]:pointer-events-none [&_img]:pointer-events-none [&_a]:pointer-events-none cursor-default select-none w-full overflow-visible ${viewport === "mobile" ? "h-[66px]" : "h-[82px]"}`}>
        <Header isMobileViewport={viewport === "mobile"} isEditMode={true} />
      </div>
    </div>
  );
}
