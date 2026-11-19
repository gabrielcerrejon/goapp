"use client";

import { useState, useEffect } from "react";
import useCookieConsent from "@/contexts/CookieConsentContext";
import useI18n from "@/hooks/useI18n";
import useStoreConfig from "@/hooks/useStoreConfig";

export default function CookieSettingsModal() {
  const { isSettingsOpen, closeSettings, consent, saveCustomPreferences, acceptAll, rejectAll } = useCookieConsent();
  const { locale } = useI18n();
  const storeConfig = useStoreConfig();
  const storeName = storeConfig?.storeName || "PURO RESET";

  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    if (isSettingsOpen) {
      setAnalytics(Boolean(consent.analytics));
      setMarketing(Boolean(marketing || consent.marketing));
    }
  }, [isSettingsOpen, consent]);

  if (!isSettingsOpen) return null;

  const isEs = locale === "es-ES";
  const isFr = locale === "fr-FR";

  const handleSave = () => {
    saveCustomPreferences({ analytics, marketing });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Cabecera del modal */}
        <div className="p-5 sm:p-6 border-b border-neutral-100 flex items-start justify-between gap-4">
          <div>
            <h2 id="cookie-settings-title" className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span>🍪</span>
              <span>
                {isEs
                  ? "Panel de Preferencias de Cookies"
                  : isFr
                  ? "Panneau de Préférences des Cookies"
                  : "Cookie Preferences Center"}
              </span>
            </h2>
            <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
              {isEs
                ? `Configura cómo ${storeName} y nuestros proveedores autorizados gestionan las cookies en tu dispositivo. Puedes modificar estas preferencias en cualquier momento.`
                : isFr
                ? `Configurez comment ${storeName} gère les cookies sur votre appareil. Vous pouvez modifier ces choix à tout moment.`
                : `Configure how ${storeName} and our authorized partners manage cookies on your device. You can update these choices anytime.`}
            </p>
          </div>
          <button
            type="button"
            onClick={closeSettings}
            className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Cerrar modal"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Contenido con opciones granulares (AEPD / RGPD) */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {/* 1. Cookies Técnicas y Esenciales */}
          <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-neutral-900">
                  {isEs ? "Cookies Técnicas y Esenciales" : isFr ? "Cookies Techniques Essentiels" : "Essential & Technical Cookies"}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {isEs ? "Siempre activas" : isFr ? "Toujours actives" : "Always active"}
                </span>
              </div>
              <input
                type="checkbox"
                checked={true}
                disabled={true}
                className="h-4 w-4 rounded text-neutral-900 focus:ring-neutral-900 cursor-not-allowed opacity-70"
                aria-label="Cookies necesarias bloqueadas"
              />
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {isEs
                ? "Imprescindibles para que la tienda funcione correctamente. Permiten recordar los artículos del carrito, mantener la sesión segura iniciada con Firebase, proteger contra el fraude y tramitar pagos con tarjeta mediante Stripe. No pueden desactivarse."
                : isFr
                ? "Indispensables au fonctionnement du site: panier d'achat, session sécurisée Firebase et paiement Stripe. Ne peuvent pas être désactivés."
                : "Required for the shop to function: cart persistence, secure Firebase authentication, and Stripe payments. Cannot be switched off."}
            </p>
          </div>

          {/* 2. Cookies de Análisis y Rendimiento */}
          <div className="p-4 rounded-xl border border-neutral-200 hover:border-neutral-300 transition-all space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-neutral-900">
                  {isEs ? "Cookies Analíticas y Estadísticas" : isFr ? "Cookies Analytiques" : "Analytics & Measurement Cookies"}
                </span>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                  {isEs ? "Opcional" : isFr ? "Optionnel" : "Optional"}
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-neutral-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-neutral-900"></div>
              </label>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {isEs
                ? "Nos ayudan a medir el volumen de visitas, identificar errores de navegación y entender qué prendas interesan más a nuestra comunidad para seguir mejorando los tiempos de respuesta y el catálogo de la tienda de forma agregada."
                : isFr
                ? "Nous aident à comprendre comment les visiteurs interagissent avec la boutique afin d'améliorer la navigation et la vitesse."
                : "Help us understand visitor traffic and page performance to enhance navigation speed and catalog relevance in an aggregated format."}
            </p>
          </div>

          {/* 3. Cookies de Marketing y Publicidad */}
          <div className="p-4 rounded-xl border border-neutral-200 hover:border-neutral-300 transition-all space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-neutral-900">
                  {isEs ? "Cookies Publicitarias y de Marketing" : isFr ? "Cookies Publicitaires" : "Marketing & Advertising Cookies"}
                </span>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                  {isEs ? "Opcional" : isFr ? "Optionnel" : "Optional"}
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-neutral-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-neutral-900"></div>
              </label>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {isEs
                ? "Permiten mostrarte ofertas y lanzamientos relevantes en plataformas sociales o buscadores de acuerdo a tus gustos, evitando anuncios repetitivos o irrelevantes."
                : isFr
                ? "Permettent de vous proposer des offres et nouveautés adaptées à vos préférences sur d'autres plateformes."
                : "Allow us to present relevant drops and campaigns tailored to your style interests across external channels."}
            </p>
          </div>
        </div>

        {/* Botones de acción inferiores */}
        <div className="p-4 sm:p-5 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={rejectAll}
            className="px-4 py-2.5 text-xs font-semibold rounded-xl text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/70 dark:hover:bg-neutral-800 transition-colors text-center cursor-pointer"
          >
            {isEs ? "Rechazar opcionales" : isFr ? "Refuser optionnels" : "Reject optional"}
          </button>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2.5 text-xs font-bold rounded-xl bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-100 text-white dark:text-neutral-900 transition-all text-center cursor-pointer shadow-xs"
            >
              {isEs ? "Guardar mi selección" : isFr ? "Enregistrer mes choix" : "Save my choices"}
            </button>
            <button
              type="button"
              onClick={acceptAll}
              className="px-4 py-2.5 text-xs font-bold rounded-xl bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-all text-center cursor-pointer"
            >
              {isEs ? "Aceptar todas" : isFr ? "Tout autoriser" : "Accept all"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
