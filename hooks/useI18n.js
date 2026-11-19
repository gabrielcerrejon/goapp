"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useState, useEffect } from "react";
import esMessages from "@/messages/es-ES.json";
import enMessages from "@/messages/en-US.json";
import frMessages from "@/messages/fr-FR.json";

const MESSAGES_BY_LOCALE = {
  "es-ES": esMessages,
  "en-US": enMessages,
  "fr-FR": frMessages,
};

import { TRANSLATIONS_MAP } from '@/lib/constants/translationsMap';

export { TRANSLATIONS_MAP };

// Almacén global en memoria de traducciones dinámicas sincronizadas
let globalDynamicTranslations = {};
const pendingQueue = new Set();
let debounceTimer = null;
const subscribers = new Set();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

if (typeof window !== "undefined") {
  try {
    const cached = localStorage.getItem("app_dynamic_translations");
    if (cached) {
      globalDynamicTranslations = JSON.parse(cached);
    }
  } catch (e) {}

  window.addEventListener("app_translations_updated", (event) => {
    if (event?.detail && typeof event.detail === "object") {
      Object.assign(globalDynamicTranslations, event.detail);
      try {
        localStorage.setItem("app_dynamic_translations", JSON.stringify(globalDynamicTranslations));
      } catch (e) {}
    }
    notifySubscribers();
  });
}

// Sincronización optimizada: la app utiliza TRANSLATIONS_MAP estático y localStorage
// evitando consultas masivas automáticas a Firestore en cada carga de página.

async function flushPendingQueue() {
  if (pendingQueue.size === 0) return;
  const toTranslate = Array.from(pendingQueue).slice(0, 15);
  toTranslate.forEach((t) => pendingQueue.delete(t));

  try {
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        texts: toTranslate,
        from: "es",
        targets: ["en-US", "fr-FR"],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.translations) {
        Object.assign(globalDynamicTranslations, data.translations);
        try {
          localStorage.setItem("app_dynamic_translations", JSON.stringify(globalDynamicTranslations));
        } catch (e) {}
        notifySubscribers();
      }
    }
  } catch (e) {
    console.warn("[useI18n] Background translation failed:", e);
  }
}

function queueForTranslation(text) {
  if (typeof window === "undefined" || !text || text.trim().length === 0) return;
  const trimmed = text.trim();
  if (globalDynamicTranslations[trimmed] || TRANSLATIONS_MAP[trimmed]) return;
  if (pendingQueue.has(trimmed)) return;

  pendingQueue.add(trimmed);
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    flushPendingQueue();
  }, 120);
}

export function useI18n(namespace = "") {
  const locale = useLocale() || "es-ES";
  const pathname = usePathname() || "";
  const router = useRouter();
  const [, setVersion] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onUpdate = () => setVersion((v) => v + 1);
    subscribers.add(onUpdate);
    return () => subscribers.delete(onUpdate);
  }, []);

  let nextIntlTranslator = null;
  try {
    nextIntlTranslator = useTranslations(namespace || undefined);
  } catch (e) {
    // Fallback if rendered outside provider
  }

  // Traductor universal por clave (ej: t('Header.home') o t('home', 'Inicio'))
  const t = useCallback(
    (key, fallback = "") => {
      // 1. Buscar en los diccionarios JSON locales directamente
      const dict = MESSAGES_BY_LOCALE[locale] || esMessages;
      const fullKey = namespace ? `${namespace}.${key}` : key;
      const parts = fullKey.split(".");
      let val = dict;
      for (const p of parts) {
        if (val && typeof val === "object" && p in val) {
          val = val[p];
        } else {
          val = null;
          break;
        }
      }

      if (val && typeof val === "string") return val;

      // 2. Si no está en el namespace compuesto, intentar key directo
      if (dict && dict[key] && typeof dict[key] === "string") return dict[key];

      // 3. Fallback a nextIntlTranslator si está disponible
      if (nextIntlTranslator) {
        try {
          if (typeof nextIntlTranslator.has === 'function' ? nextIntlTranslator.has(key) : true) {
            const res = nextIntlTranslator(key);
            if (res && res !== key && res !== `${namespace}.${key}` && !res.endsWith(`.${key}`)) return res;
          }
        } catch (e) {
          // ignore next-intl missing key errors
        }
      }

      return fallback || key;
    },
    [locale, namespace, nextIntlTranslator]
  );

  // Traductor universal de cadenas en texto plano (con soporte para cadenas dinámicas y traducción on-the-fly)
  const translate = useCallback(
    (text) => {
      if (!text || typeof text !== "string") return text;
      if (locale === "es-ES") return text;

      const trimmed = text.trim();

      // 1. Comprobar diccionario estático (disponible idéntico en servidor SSR y cliente)
      const staticMatch = TRANSLATIONS_MAP[trimmed];
      if (staticMatch && staticMatch[locale]) {
        return text.replace(trimmed, staticMatch[locale]);
      }

      // Si aún no está montado en el cliente, devolver el texto original para que el render inicial coincida exactamente con SSR
      if (!mounted) {
        return text;
      }

      // 2. Comprobar diccionario dinámico persistido/sincronizado (activo tras montar el cliente)
      const dynamicMatch = globalDynamicTranslations[trimmed];
      if (dynamicMatch && dynamicMatch[locale]) {
        return text.replace(trimmed, dynamicMatch[locale]);
      }

      // 3. Si no existe, encolar para auto-traducción en segundo plano
      queueForTranslation(trimmed);

      return text;
    },
    [locale, mounted]
  );

  // Traductor asíncrono explícito para peticiones puntuales
  const translateAsync = useCallback(
    async (text) => {
      if (!text || typeof text !== "string") return text;
      if (locale === "es-ES") return text;

      const trimmed = text.trim();
      if (TRANSLATIONS_MAP[trimmed]?.[locale]) {
        return text.replace(trimmed, TRANSLATIONS_MAP[trimmed][locale]);
      }
      if (globalDynamicTranslations[trimmed]?.[locale]) {
        return text.replace(trimmed, globalDynamicTranslations[trimmed][locale]);
      }

      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            from: "es",
            targets: ["en-US", "fr-FR"],
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const match = data?.translations?.[trimmed];
          if (match) {
            globalDynamicTranslations[trimmed] = match;
            try {
              localStorage.setItem("app_dynamic_translations", JSON.stringify(globalDynamicTranslations));
            } catch (e) {}
            notifySubscribers();
            if (match[locale]) {
              return text.replace(trimmed, match[locale]);
            }
          }
        }
      } catch (e) {}

      return text;
    },
    [locale]
  );

  // Cambiar de idioma y navegar a la ruta correspondiente
  const changeLocale = useCallback(
    (newLocale) => {
      if (!newLocale || newLocale === locale) return;

      if (typeof document !== "undefined") {
        document.cookie = `NEXT_LOCALE=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
        localStorage.setItem("preferred_locale", newLocale);
      }

      // Sustituir segmento de locale en la URL actual
      const segments = pathname.split("/").filter(Boolean);
      let newPath = "";
      if (segments.length > 0 && ["es-ES", "en-US", "fr-FR"].includes(segments[0])) {
        segments[0] = newLocale;
        newPath = `/${segments.join("/")}`;
      } else {
        newPath = `/${newLocale}${pathname === "/" ? "" : pathname}`;
      }

      window.location.href = newPath;
    },
    [locale, pathname]
  );

  return {
    locale,
    t,
    translate,
    translateAsync,
    changeLocale,
    locales: [
      { code: "es-ES", label: "Castellano", short: "ES", flag: "🇪🇸" },
      { code: "en-US", label: "English", short: "EN", flag: "🇬🇧" },
      { code: "fr-FR", label: "Français", short: "FR", flag: "🇫🇷" },
    ],
  };
}

export default useI18n;
