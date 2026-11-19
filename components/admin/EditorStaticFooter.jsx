"use client";

import React from "react";
import Footer from "@/components/storefront/Footer";
import { Lock } from "lucide-react";

export default function EditorStaticFooter({
  isSelected = false,
  onSelect = () => {},
  viewport = "desktop",
}) {
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onSelect("system_footer", "system-footer");
      }}
      className={`relative w-full select-none cursor-pointer group transition-all duration-150 mt-auto ${
        isSelected
          ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-slate-900 shadow-xl"
          : "hover:ring-1 hover:ring-indigo-400/50"
      }`}
    >
      {/* Barra informativa de bloque estático */}
      <div className="bg-neutral-950/95 border-t border-b border-indigo-500/20 px-3.5 py-1.5 flex items-center justify-between text-neutral-300 text-xs backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Lock className="w-2.5 h-2.5" />
          </span>
          <span className="font-bold text-white text-[11px] uppercase tracking-wider">
            Pie de Página (Footer)
          </span>
          <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded-full bg-indigo-400/10 border border-indigo-400/30 text-indigo-300">
            Bloque Estático • Ineditable
          </span>
        </div>
        <span className="text-[10px] text-neutral-400 font-mono hidden sm:inline">
          Legal & Sistema
        </span>
      </div>

      {/* Renderizado auténtico de Footer con intercepción de navegación */}
      <div className="pointer-events-none w-full">
        <Footer />
      </div>
    </div>
  );
}
