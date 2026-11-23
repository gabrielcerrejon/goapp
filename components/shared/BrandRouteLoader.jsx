"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export const BRAND_LOADER_DURATION_MS = 1450;
const FADE_OUT_MS = 220;

export function normalizeBrandPath(rawPath = "") {
  const clean = String(rawPath || "").split("?")[0].split("#")[0];
  const withoutLocale = clean.replace(/^\/[a-z]{2}-[A-Z]{2}(?=\/|$)/, "") || "/";
  if (withoutLocale.length > 1 && withoutLocale.endsWith("/")) {
    return withoutLocale.slice(0, -1);
  }
  return withoutLocale;
}

const BRAND_LOADER_DESTINATIONS = new Set([
  "/",
  "/account/profile",
  "/account/calendar",
]);

export function isBrandLoaderTargetPath(rawPath = "") {
  const norm = normalizeBrandPath(rawPath);
  return BRAND_LOADER_DESTINATIONS.has(norm);
}

export function shouldShowBrandLoader(fromPath = "", toPath = "") {
  const from = normalizeBrandPath(fromPath);
  const to = normalizeBrandPath(toPath);
  if (from === to) return false;
  return isBrandLoaderTargetPath(to);
}

/**
 * Loader de transición (~1.5s) solo al entrar a la página inicial (/), perfil (/account/profile)
 * o calendario (/account/calendar): logo "YOU GOT THIS" con la pelota a la derecha rebotando de forma elástica.
 */
export default function BrandRouteLoader() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  const prevPathRef = useRef(pathname || "");
  const activeUntilRef = useRef(0);
  const hideTimerRef = useRef(null);
  const unmountTimerRef = useRef(null);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const triggerLoader = useCallback(() => {
    clearTimers();
    setFading(false);
    setVisible(true);
    activeUntilRef.current = Date.now() + BRAND_LOADER_DURATION_MS;

    hideTimerRef.current = setTimeout(() => {
      setFading(true);
      unmountTimerRef.current = setTimeout(() => {
        setVisible(false);
        setFading(false);
        activeUntilRef.current = 0;
      }, FADE_OUT_MS);
    }, BRAND_LOADER_DURATION_MS);
  }, [clearTimers]);

  // 1. Disparar al hacer clic en cualquier enlace interno entre portada, dashboard o panel personal
  useEffect(() => {
    if (typeof document === "undefined") return undefined;

    const onDocumentClick = (event) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      const anchor = event.target?.closest?.("a[href]");
      if (!anchor) return;
      if (anchor.getAttribute("target") === "_blank" || anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
        return;
      }

      let destUrl;
      try {
        destUrl = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }
      if (destUrl.origin !== window.location.origin) return;

      if (shouldShowBrandLoader(window.location.pathname, destUrl.pathname)) {
        triggerLoader();
      }
    };

    document.addEventListener("click", onDocumentClick, true);
    return () => document.removeEventListener("click", onDocumentClick, true);
  }, [triggerLoader]);

  // 2. Respaldo para navegaciones programáticas (router.push / router.replace)
  useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname || "";
    if (!prev || !pathname) return;

    if (shouldShowBrandLoader(prev, pathname)) {
      if (Date.now() + 200 < activeUntilRef.current) {
        // Ya está activo por el clic que inició la navegación
        return;
      }
      triggerLoader();
    }
  }, [pathname, triggerLoader]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  if (!visible) return null;

  return (
    <div
      data-testid="ygt-brand-route-loader"
      role="status"
      aria-live="polite"
      aria-label="Cargando YOU GOT THIS"
      className={`fixed inset-0 z-[9998] flex items-center justify-center bg-white dark:bg-[#070B14] select-none transition-opacity duration-200 ease-out ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="inline-flex items-end gap-3.5 px-6">
        <span className="font-heading font-black text-2xl sm:text-3xl tracking-[-0.04em] uppercase text-neutral-950 dark:text-white leading-none">
          YOU GOT THIS
        </span>

        {/* Pelota elástica a la derecha del logo */}
        <span className="relative inline-flex flex-col items-center justify-end h-11 w-6 pb-0.5">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="ygt-elastic-ball w-5 h-5 overflow-visible"
          >
            <circle cx="12" cy="12" r="10" fill="var(--ygt-cyl-main, #0ea5e9)" />
          </svg>
          <span
            aria-hidden="true"
            className="ygt-elastic-ball-shadow mt-1 block w-4 h-1 rounded-full bg-neutral-950/25 dark:bg-white/25"
          />
        </span>
      </div>
    </div>
  );
}
