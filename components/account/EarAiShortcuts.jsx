"use client";

import React from "react";
import { EAR_AI_SHORTCUTS } from "@/lib/ear/transcript";

function GeminiMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="currentColor" aria-hidden="true">
      <path d="M12 2C12 7.52 7.52 12 2 12c5.52 0 10 4.48 10 10 0-5.52 4.48-10 10-10-5.52 0-10-4.48-10-10Z" />
    </svg>
  );
}

function ClaudeMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <line x1="12" y1="2.5" x2="12" y2="21.5" />
      <line x1="2.5" y1="12" x2="21.5" y2="12" />
      <line x1="5.3" y1="5.3" x2="18.7" y2="18.7" />
      <line x1="18.7" y1="5.3" x2="5.3" y2="18.7" />
      <line x1="8.4" y1="3.2" x2="15.6" y2="20.8" />
      <line x1="15.6" y1="3.2" x2="8.4" y2="20.8" />
      <line x1="3.2" y1="8.4" x2="20.8" y2="15.6" />
      <line x1="20.8" y1="8.4" x2="3.2" y2="15.6" />
    </svg>
  );
}

function ChatGptMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.2a4.3 4.3 0 0 1 4.1 3A4.3 4.3 0 0 1 20 10.4a4.3 4.3 0 0 1-1.7 5.2 4.3 4.3 0 0 1-4.1 5.2 4.3 4.3 0 0 1-4.2-3 4.3 4.3 0 0 1-6-4.2 4.3 4.3 0 0 1 1.7-5.2A4.3 4.3 0 0 1 12 3.2Z" />
      <path d="M9.4 10.5 12 9l2.6 1.5v3L12 15l-2.6-1.5v-3Z" />
      <path d="M12 9V4.4M14.6 10.5l4-2.3M14.6 13.5l4 2.3M12 15v4.6M9.4 13.5l-4 2.3M9.4 10.5l-4-2.3" />
    </svg>
  );
}

function FxReplayTradingMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[18px] h-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 17v-3.5M5 9.5V7" />
      <rect x="3.4" y="9.5" width="3.2" height="4" rx="0.8" />
      <path d="M12 19v-2.5M12 10.5V5" />
      <rect x="10.4" y="10.5" width="3.2" height="6" rx="0.8" />
      <path d="M19 15v-2M19 7V4.5" />
      <rect x="17.4" y="7" width="3.2" height="6" rx="0.8" />
    </svg>
  );
}

function GoogleDriveMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-[18px] h-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8.8 4.2h6.4l6 10.4-3.2 5.2H6l-3.2-5.2 6-10.4Z" />
      <path d="M8.8 4.2 15.2 15" />
      <path d="M15.2 4.2 8.8 15" />
      <path d="M2.8 14.6h18.4" />
    </svg>
  );
}

const ICONS = {
  gemini: GeminiMark,
  claude: ClaudeMark,
  chatgpt: ChatGptMark,
  fxreplay: FxReplayTradingMark,
  "google-drive": GoogleDriveMark,
};

export const OVERVIEW_EXTRA_SHORTCUTS = Object.freeze([
  {
    id: "fxreplay",
    name: "FXReplay (Trading)",
    href: "https://app.fxreplay.com/es/auth/testing/dashboard",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    href: "https://drive.google.com",
  },
]);

/**
 * Accesos directos estáticos y minimalistas (solo icono, sin texto) a las IAs de /ear
 * (fuente única `EAR_AI_SHORTCUTS`), con variante de cuadrícula compacta y accesos
 * adicionales opcionales (p. ej. FXReplay y Google Drive en Resumen).
 */
export default function EarAiShortcuts({
  variant = "pill",
  extraShortcuts = [],
  className = "",
}) {
  const items =
    Array.isArray(extraShortcuts) && extraShortcuts.length > 0
      ? [...EAR_AI_SHORTCUTS, ...extraShortcuts]
      : EAR_AI_SHORTCUTS;

  if (variant === "grid") {
    return (
      <div
        data-testid="ear-ai-shortcuts"
        role="list"
        aria-label="Accesos directos a IAs y herramientas"
        className={`grid grid-cols-5 sm:grid-cols-5 lg:grid-cols-5 gap-2.5 ${className}`}
      >
        {items.map((item) => {
          const Mark = ICONS[item.id];
          if (!Mark) return null;
          return (
            <div key={item.id} role="listitem" className="relative group flex justify-center">
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={item.name}
                title={item.name}
                data-testid={`ear-ai-shortcut-${item.id}`}
                className="w-full min-w-[44px] min-h-[44px] h-12 rounded-xl inline-flex items-center justify-center bg-neutral-100/75 dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/[0.09] text-neutral-800 dark:text-neutral-200 hover:bg-[var(--accent-surface)] hover:border-[var(--accent-border)] hover:text-[var(--accent-strong)] focus-visible:bg-[var(--accent-surface)] focus-visible:border-[var(--accent-border)] focus-visible:text-[var(--accent-strong)] active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150"
              >
                <Mark />
              </a>
              <span
                role="tooltip"
                className="pointer-events-none select-none absolute -top-9 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-lg px-2.5 py-1 text-sm font-medium bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-[opacity,transform] duration-150 shadow-sm"
              >
                {item.name}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      data-testid="ear-ai-shortcuts"
      className={`inline-flex items-center gap-1.5 rounded-full p-1 bg-neutral-100/90 dark:bg-white/[0.05] border border-neutral-200/80 dark:border-white/10 ${className}`}
      aria-label="Accesos directos a chats de IA"
    >
      {items.map((ai) => {
        const Mark = ICONS[ai.id];
        if (!Mark) return null;
        return (
          <a
            key={ai.id}
            href={ai.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={ai.name}
            title={ai.name}
            data-testid={`ear-ai-shortcut-${ai.id}`}
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center bg-white dark:bg-neutral-900 border border-neutral-200/75 dark:border-white/10 text-neutral-800 dark:text-neutral-200 hover:border-[var(--accent-border)] hover:text-[var(--accent-strong)] active:scale-[0.97] transition-[border-color,color,transform] duration-150"
          >
            <Mark />
          </a>
        );
      })}
    </div>
  );
}
