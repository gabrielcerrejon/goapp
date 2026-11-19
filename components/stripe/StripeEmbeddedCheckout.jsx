// components/stripe/StripeEmbeddedCheckout.jsx
"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import { getStripe } from "@/lib/stripe/client";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import { toast } from "react-hot-toast";

/**
 * StripeEmbeddedCheckout
 *
 * Carga el formulario de pago integrado prediseñado y configurado directamente
 * desde el Dashboard de Stripe (Checkout > Formulario integrado / Embedded Checkout).
 *
 * Utiliza `ui_mode: 'form'` / `integration_identifier` a través del backend.
 * Si el proyecto de Stripe no tiene el formulario configurado o falta la variable
 * de entorno `STRIPE_EMBEDDED_FORM_INTEGRATION_ID`, muestra de forma clara:
 * "Configura el formulario desde Stripe" junto con instrucciones y opción de contingencia.
 */
export default function StripeEmbeddedCheckout({
  shippingAddress,
  shippingMethod,
  pickupPoint,
  invoiceData,
  appliedCoupon,
  subtotal,
  shippingCost,
  paymentFee = 0,
  selectedItemIds = [],
  customOrderId = null,
  onFallbackToElements = null,
}) {
  const { user } = useAuth();
  const { locale } = useI18n();

  const [clientSecret, setClientSecret] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorConfig, setErrorConfig] = useState(null); // 'configura_formulario_stripe' | string
  const [rawErrorDetails, setRawErrorDetails] = useState("");

  const isPickupPoint = Boolean(
    shippingMethod &&
    (shippingMethod.includes("inpost") ||
      shippingMethod.includes("service_point") ||
      shippingMethod.includes("pudo"))
  );

  const hasValidAddress = Boolean(
    shippingAddress &&
    (shippingAddress.street || shippingAddress.address) &&
    shippingAddress.city &&
    shippingAddress.postalCode
  );

  const isDestinationReady = isPickupPoint ? Boolean(pickupPoint?.pointId) : hasValidAddress;

  const initSession = useCallback(async () => {
    // Si no está listo el destino, esperar a que el usuario complete la entrega
    if (!isDestinationReady) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorConfig(null);
    setRawErrorDetails("");

    try {
      const token = user && typeof user.getIdToken === "function" ? await user.getIdToken() : null;

      const res = await fetch("/api/stripe/create-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ui_mode: "embedded",
          embedded: true,
          shippingAddress,
          shippingMethod,
          shippingCost,
          pickupPoint: isPickupPoint ? pickupPoint : null,
          invoiceData,
          discountCode: appliedCoupon ? appliedCoupon.code : null,
          selectedItemIds,
          customOrderId: customOrderId || null,
          locale: locale || "es-ES",
        }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        if (data.error === "configura_formulario_stripe") {
          setErrorConfig("configura_formulario_stripe");
          setRawErrorDetails(data.details || data.message || "Identificador no encontrado en Stripe.");
          return;
        }
        throw new Error(data.message || data.error || "Error al inicializar el formulario de Stripe");
      }

      if (data.clientSecret) {
        setClientSecret(data.clientSecret);
      } else {
        throw new Error("Stripe no devolvió el clientSecret para el formulario integrado.");
      }
    } catch (err) {
      console.warn("[StripeEmbeddedCheckout] Error al crear sesión integrada:", err);
      const msg = err?.message || "";
      if (
        msg.includes("integration_identifier") ||
        msg.includes("custom_embedded_web") ||
        msg.includes("configura")
      ) {
        setErrorConfig("configura_formulario_stripe");
        setRawErrorDetails(msg);
      } else {
        setErrorConfig(msg || "Error de conexión con la pasarela");
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    isDestinationReady,
    user,
    shippingAddress,
    shippingMethod,
    shippingCost,
    isPickupPoint,
    pickupPoint,
    invoiceData,
    appliedCoupon,
    selectedItemIds,
    customOrderId,
    locale,
  ]);

  // Inicializar o recargar cuando cambien las variables críticas del pedido
  useEffect(() => {
    let timer = setTimeout(() => {
      initSession();
    }, 250);
    return () => clearTimeout(timer);
  }, [
    initSession,
    subtotal,
    shippingCost,
    shippingMethod,
    appliedCoupon?.code,
    customOrderId,
  ]);

  // Si falta información de envío
  if (!isDestinationReady) {
    return (
      <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 text-xs text-neutral-600 flex items-center gap-3">
        <span className="text-base">📍</span>
        <span>
          {locale === "es-ES"
            ? "Selecciona tu dirección de entrega o punto InPost en el paso anterior para cargar el formulario de pago seguro."
            : "Complete your delivery address or pickup point in the previous step to load the payment form."}
        </span>
      </div>
    );
  }

  // Estado de error: Formulario no configurado en Stripe
  if (errorConfig === "configura_formulario_stripe") {
    return (
      <div className="p-5 sm:p-6 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/50 space-y-4">
        <div className="flex items-start gap-3">
          <span className="p-2 bg-amber-100 rounded-xl text-amber-800 text-lg">⚠️</span>
          <div>
            <h4 className="text-sm font-bold text-neutral-900 tracking-tight">
              Configura el formulario desde Stripe
            </h4>
            <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
              {locale === "es-ES"
                ? "Este proyecto de Stripe aún no tiene enlazado un formulario de compra integrado o el identificador configurado no coincide con tu panel de Stripe."
                : "This Stripe project does not have an embedded checkout form linked or the identifier does not match your Stripe dashboard."}
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-white/90 rounded-xl border border-amber-200 text-xs space-y-2 text-neutral-700">
          <p className="font-semibold text-neutral-900">
            {locale === "es-ES" ? "¿Cómo configurarlo en tu nuevo proyecto de Stripe?" : "How to configure it in Stripe?"}
          </p>
          <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed text-neutral-600">
            <li>
              Entra a tu{" "}
              <a
                href="https://dashboard.stripe.com/checkout/settings"
                target="_blank"
                rel="noreferrer"
                className="text-neutral-900 font-bold underline"
              >
                Stripe Dashboard &gt; Pagos &gt; Checkout
              </a>.
            </li>
            <li>
              Crea o edita tu <strong>Formulario integrado</strong> con los métodos de pago deseados.
            </li>
            <li>
              Pulsa <strong>Implementación</strong> y copia el <code className="bg-neutral-100 px-1 py-0.5 rounded font-mono text-neutral-900">integration_identifier</code>.
            </li>
            <li>
              Añade esa clave en tu archivo <code className="bg-neutral-100 px-1 py-0.5 rounded font-mono text-neutral-900">.env.local</code>:
            </li>
          </ol>
          <pre className="p-2.5 bg-neutral-900 text-neutral-100 rounded-lg font-mono text-[11px] overflow-x-auto select-all">
            STRIPE_EMBEDDED_FORM_INTEGRATION_ID=custom_embedded_web_0001
          </pre>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => initSession()}
            className="px-3.5 py-2 bg-neutral-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
          >
            {locale === "es-ES" ? "Reintentar conexión" : "Retry connection"}
          </button>
          {typeof onFallbackToElements === "function" && (
            <button
              type="button"
              onClick={onFallbackToElements}
              className="px-3.5 py-2 bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-300 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              {locale === "es-ES" ? "Usar tarjeta tradicional" : "Use traditional card"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Otro error de pasarela
  if (errorConfig) {
    return (
      <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 text-xs text-rose-800 space-y-2">
        <div className="flex items-center gap-2 font-bold">
          <span>❌</span>
          <span>{locale === "es-ES" ? "Error al cargar la pasarela de pago" : "Error loading payment gateway"}</span>
        </div>
        <p className="text-[11px] text-rose-700">{errorConfig}</p>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => initSession()}
            className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer"
          >
            {locale === "es-ES" ? "Reintentar" : "Retry"}
          </button>
          {typeof onFallbackToElements === "function" && (
            <button
              type="button"
              onClick={onFallbackToElements}
              className="px-3.5 py-1.5 bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-300 rounded-lg text-xs font-semibold transition-all cursor-pointer"
            >
              {locale === "es-ES" ? "Usar tarjeta tradicional" : "Use traditional card"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Estado de carga inicial
  if (isLoading || !clientSecret) {
    return (
      <div className="p-6 rounded-2xl border border-neutral-200 bg-neutral-50/40 space-y-4 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-4 w-44 bg-neutral-200 rounded"></div>
          <div className="h-4 w-20 bg-neutral-200 rounded"></div>
        </div>
        <div className="h-10 bg-neutral-200/80 rounded-xl"></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="h-10 bg-neutral-200/80 rounded-xl"></div>
          <div className="h-10 bg-neutral-200/80 rounded-xl"></div>
        </div>
        <div className="flex items-center justify-center gap-2 pt-2 text-xs font-medium text-neutral-500">
          <span className="inline-block h-3 w-3 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin"></span>
          <span>
            {locale === "es-ES"
              ? "Cargando formulario seguro de Stripe..."
              : "Loading secure Stripe form..."}
          </span>
        </div>
      </div>
    );
  }

  // Formulario integrado de Stripe listo y montado
  return (
    <div
      id="stripe-embedded-checkout-container"
      className="w-full bg-white rounded-2xl border border-neutral-200/80 p-1 sm:p-2 overflow-hidden shadow-2xs"
    >
      <EmbeddedCheckoutProvider
        stripe={getStripe()}
        options={{ clientSecret }}
      >
        <EmbeddedCheckout className="w-full min-h-[460px]" />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
