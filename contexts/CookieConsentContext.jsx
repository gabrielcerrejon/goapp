"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

const CONSENT_STORAGE_KEY = "cookie_consent_2026";
const CONSENT_COOKIE_NAME = "cookie_consent_2026";
const CONSENT_VERSION = "2026.1";
const CONSENT_VALIDITY_MS = 365 * 24 * 60 * 60 * 1000; // 12 meses (AEPD)

const DEFAULT_CONSENT = {
  essential: true,
  analytics: false,
  marketing: false,
  timestamp: null,
  version: CONSENT_VERSION,
};

const CookieConsentContext = createContext({
  consent: DEFAULT_CONSENT,
  hasDecided: true, // Por defecto true para evitar parpadeos de hidratación SSR
  isSettingsOpen: false,
  acceptAll: () => {},
  rejectAll: () => {},
  saveCustomPreferences: () => {},
  openSettings: () => {},
  closeSettings: () => {},
  resetConsent: () => {},
});

function writeConsentCookie(consentObj) {
  if (typeof document === "undefined") return;
  const maxAge = Math.floor(CONSENT_VALIDITY_MS / 1000);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const serialized = encodeURIComponent(JSON.stringify(consentObj));
  document.cookie = `${CONSENT_COOKIE_NAME}=${serialized}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
}

export function CookieConsentProvider({ children }) {
  const [consent, setConsent] = useState(DEFAULT_CONSENT);
  const [hasDecided, setHasDecided] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    try {
      const stored = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const savedTime = parsed.timestamp ? new Date(parsed.timestamp).getTime() : 0;
        const isExpired = Date.now() - savedTime > CONSENT_VALIDITY_MS;
        const isVersionMatch = parsed.version === CONSENT_VERSION;

        if (!isExpired && isVersionMatch) {
          setConsent(parsed);
          setHasDecided(true);
          return;
        }
      }
      // Si no existe, expiró o cambió la versión de la política, requiere consentimiento explícito
      setHasDecided(false);
    } catch (e) {
      console.warn("[CookieConsent] Error al leer el consentimiento almacenado:", e);
      setHasDecided(false);
    }
  }, []);

  const saveDecision = useCallback((newConsent) => {
    const consentPayload = {
      ...newConsent,
      essential: true, // Las cookies técnicas siempre están activas por imperativo legal y funcional
      timestamp: new Date().toISOString(),
      version: CONSENT_VERSION,
    };

    setConsent(consentPayload);
    setHasDecided(true);
    setIsSettingsOpen(false);

    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(consentPayload));
      writeConsentCookie(consentPayload);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("cookie_consent_updated", { detail: consentPayload }));
      }
    } catch (e) {
      console.warn("[CookieConsent] Error al persistir el consentimiento:", e);
    }
  }, []);

  const acceptAll = useCallback(() => {
    saveDecision({
      essential: true,
      analytics: true,
      marketing: true,
    });
  }, [saveDecision]);

  const rejectAll = useCallback(() => {
    saveDecision({
      essential: true,
      analytics: false,
      marketing: false,
    });
  }, [saveDecision]);

  const saveCustomPreferences = useCallback(({ analytics = false, marketing = false }) => {
    saveDecision({
      essential: true,
      analytics: Boolean(analytics),
      marketing: Boolean(marketing),
    });
  }, [saveDecision]);

  const openSettings = useCallback(() => {
    setIsSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const resetConsent = useCallback(() => {
    try {
      localStorage.removeItem(CONSENT_STORAGE_KEY);
      if (typeof document !== "undefined") {
        document.cookie = `${CONSENT_COOKIE_NAME}=; path=/; max-age=0`;
      }
    } catch (e) {}
    setConsent(DEFAULT_CONSENT);
    setHasDecided(false);
    setIsSettingsOpen(true);
  }, []);

  return (
    <CookieConsentContext.Provider
      value={{
        consent,
        hasDecided: isMounted ? hasDecided : true,
        isSettingsOpen,
        acceptAll,
        rejectAll,
        saveCustomPreferences,
        openSettings,
        closeSettings,
        resetConsent,
      }}
    >
      {children}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const context = useContext(CookieConsentContext);
  if (!context) {
    throw new Error("useCookieConsent debe utilizarse dentro de un CookieConsentProvider");
  }
  return context;
}

export default useCookieConsent;
