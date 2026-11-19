"use client";

import Link from "next/link";
import useCookieConsent from "@/contexts/CookieConsentContext";
import useI18n from "@/hooks/useI18n";
import useStoreConfig from "@/hooks/useStoreConfig";

export default function CookieBanner() {
  const { hasDecided, acceptAll, rejectAll, openSettings } = useCookieConsent();
  const { locale } = useI18n();
  const storeConfig = useStoreConfig();
  const storeName = storeConfig?.storeName || "Facetas";

  // Si el usuario ya ha tomado una decisión válida en los últimos 12 meses, no mostrar el banner
  if (hasDecided) {
    return null;
  }

  const isEs = locale === "es-ES";
  const isFr = locale === "fr-FR";

  return (
    <aside
      aria-label="Consentimiento de cookies y privacidad"
      role="region"
      className="fixed bottom-0 inset-x-0 z-50 p-3 sm:p-5 pointer-events-none animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="max-w-4xl mx-auto bg-neutral-900/95 backdrop-blur-md text-white border border-neutral-800 shadow-2xl rounded-2xl p-5 sm:p-6 pointer-events-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Texto informativo de Primera Capa (AEPD / RGPD) */}
          <div className="space-y-2 text-xs sm:text-sm text-neutral-300 leading-relaxed pr-2">
            <div className="flex items-center gap-2">
              <span className="text-base">🍪</span>
              <h2 className="font-bold text-white text-sm sm:text-base">
                {isEs
                  ? `Privacidad y Cookies en ${storeName}`
                  : isFr
                  ? `Confidentialité et Cookies sur ${storeName}`
                  : `Privacy & Cookies on ${storeName}`}
              </h2>
            </div>
            <p>
              {isEs ? (
                <>
                  Utilizamos cookies propias y de terceros estrictamente necesarias para el funcionamiento del carrito, autenticación y pasarela de pago segura con Stripe. Opcionalmente, utilizamos cookies analíticas y publicitarias para mejorar tu experiencia de compra conforme a la normativa española y europea.
                </>
              ) : isFr ? (
                <>
                  Nous utilisons des cookies essentiels pour le panier, l'authentification et le paiement sécurisé avec Stripe. Avec votre accord, nous utilisons également des cookies analytiques et publicitaires.
                </>
              ) : (
                <>
                  We use strictly necessary first- and third-party cookies for cart functionality, secure authentication, and Stripe payments. With your consent, we also use analytical and marketing cookies to enhance your shopping experience.
                </>
              )}
            </p>
            <div className="flex items-center gap-3 text-xs pt-0.5">
              <Link
                href={`/${locale}/cookies`}
                className="text-neutral-400 hover:text-white underline underline-offset-2 transition-colors"
              >
                {isEs ? "Política de Cookies" : isFr ? "Politique de Cookies" : "Cookie Policy"}
              </Link>
              <span className="text-neutral-600">•</span>
              <Link
                href={`/${locale}/privacy`}
                className="text-neutral-400 hover:text-white underline underline-offset-2 transition-colors"
              >
                {isEs ? "Política de Privacidad" : isFr ? "Politique de Confidentialité" : "Privacy Policy"}
              </Link>
            </div>
          </div>

          {/* Botones de acción con estricta simetría visual exigida por la AEPD (sin inducir ni penalizar el rechazo) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openSettings}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 hover:border-neutral-500 transition-all text-center cursor-pointer"
            >
              {isEs ? "Configurar" : isFr ? "Configurer" : "Settings"}
            </button>
            <button
              type="button"
              onClick={rejectAll}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-600 hover:border-neutral-400 transition-all text-center cursor-pointer shadow-xs"
            >
              {isEs ? "Rechazar no esenciales" : isFr ? "Refuser non essentiels" : "Reject non-essential"}
            </button>
            <button
              type="button"
              onClick={acceptAll}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-600 hover:border-neutral-400 transition-all text-center cursor-pointer shadow-xs"
            >
              {isEs ? "Aceptar todas" : isFr ? "Tout accepter" : "Accept all"}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
