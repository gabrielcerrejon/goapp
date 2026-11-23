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

const ICONS = {
  gemini: GeminiMark,
  claude: ClaudeMark,
  chatgpt: ChatGptMark,
};

/**
 * Accesos directos estáticos y minimalistas (solo icono, sin texto) a Gemini, Claude y ChatGPT
 * en su versión de navegador con la sesión activa del usuario.
 */
export default function EarAiShortcuts() {
  return (
    <div
      data-testid="ear-ai-shortcuts"
      className="inline-flex items-center gap-1.5 rounded-full p-1 bg-neutral-100/90 dark:bg-white/[0.05] border border-neutral-200/80 dark:border-white/10"
      aria-label="Accesos directos a chats de IA"
    >
      {EAR_AI_SHORTCUTS.map((ai) => {
        const Mark = ICONS[ai.id];
        return (
          <a
            key={ai.id}
            href={ai.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={ai.name}
            title={ai.name}
            data-testid={`ear-ai-shortcut-${ai.id}`}
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center bg-white dark:bg-neutral-900 border border-neutral-200/75 dark:border-white/10 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-white/30 hover:text-neutral-950 dark:hover:text-white active:scale-[0.97] transition-[border-color,color,transform] duration-150"
          >
            <Mark />
          </a>
        );
      })}
    </div>
  );
}
