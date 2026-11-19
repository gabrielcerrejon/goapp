"use client";

import React, { useState, useEffect } from "react";
import { Languages, Sparkles } from "lucide-react";
import { translateTextOnline } from "@/services/translations";

export default function InlineTranslator({ text }) {
  const [translations, setTranslations] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!text || typeof text !== "string" || !text.trim()) {
      setTranslations(null);
      return;
    }
    const trimmed = text.trim();
    try {
      const cached = localStorage.getItem("app_dynamic_translations");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed[trimmed]) {
          setTranslations(parsed[trimmed]);
          return;
        }
      }
    } catch (e) {}
    setTranslations(null);
  }, [text]);

  if (!text || typeof text !== "string" || !text.trim()) return null;

  const handleTranslate = async (e) => {
    e?.stopPropagation?.();
    setLoading(true);
    try {
      const result = await translateTextOnline(text.trim(), "es", ["en-US", "fr-FR"]);
      setTranslations(result);
      setIsOpen(true);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const hasTranslations = Boolean(translations?.["en-US"] || translations?.["fr-FR"]);

  return (
    <div className="mt-1.5 pt-1.5 border-t border-gray-100">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 text-[10px] font-semibold text-gray-500 hover:text-black transition-colors"
        >
          <Languages className="w-3 h-3 text-emerald-600" />
          <span>Traducción IA (EN/FR)</span>
          {hasTranslations ? (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Traducido" />
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Sin traducir" />
          )}
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={handleTranslate}
          className="text-[9px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className={`w-2.5 h-2.5 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "..." : "Auto-traducir"}</span>
        </button>
      </div>

      {isOpen && (
        <div className="mt-1.5 space-y-1 bg-white p-2 rounded-lg border border-gray-200 text-[10px] shadow-2xs">
          <div>
            <span className="font-bold text-gray-500 flex items-center gap-1">
              <span>🇬🇧</span> EN:
            </span>
            <p className="text-gray-800 italic mt-0.5 whitespace-pre-line bg-gray-50 p-1 rounded border border-gray-100">
              {translations?.["en-US"] || "Pendiente de traducción"}
            </p>
          </div>
          <div>
            <span className="font-bold text-gray-500 flex items-center gap-1">
              <span>🇫🇷</span> FR:
            </span>
            <p className="text-gray-800 italic mt-0.5 whitespace-pre-line bg-gray-50 p-1 rounded border border-gray-100">
              {translations?.["fr-FR"] || "Pendiente de traducción"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
