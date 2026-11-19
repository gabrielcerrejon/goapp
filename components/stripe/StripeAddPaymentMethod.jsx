// components/stripe/StripeAddPaymentMethod.jsx
"use client";

import { useState, useEffect } from "react";
import { getStripe } from "@/lib/stripe/client";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import { stripeConfig } from "@/config/stripe.config";
import toast from "react-hot-toast";

function SetupForm({ onSuccess, onCancel, t, locale }) {
  const stripe = useStripe();
  const elements = useElements();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const { error, setupIntent } = await stripe.confirmSetup({
        elements,
        confirmParams: {
          return_url: window.location.href,
        },
        redirect: "if_required",
      });

      if (error) {
        setErrorMessage(error.message);
        toast.error(error.message || "Error al registrar la tarjeta");
        setIsSubmitting(false);
        return;
      }

      if (setupIntent && (setupIntent.status === "succeeded" || setupIntent.status === "processing")) {
        toast.success(
          locale === "es-ES"
            ? "Método de pago guardado correctamente"
            : "Payment method saved successfully"
        );
        if (typeof onSuccess === "function") {
          await onSuccess(setupIntent);
        }
      }
    } catch (err) {
      console.error("[Payment Setup] Error:", err);
      setErrorMessage(err?.message || "Error inesperado al registrar el método de pago");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="p-1 sm:p-2 bg-neutral-50/50 rounded-xl border border-neutral-200/80">
        <PaymentElement
          options={{
            layout: "tabs",
            wallets: {
              link: "auto",
              applePay: "auto",
              googlePay: "auto",
            },
          }}
        />
      </div>

      {errorMessage && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
          <span>⚠️</span>
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-neutral-100">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-4 py-2.5 rounded-xl border border-neutral-300 text-neutral-700 text-xs sm:text-sm font-semibold hover:bg-neutral-50 transition-colors disabled:opacity-50"
        >
          {locale === "es-ES" ? "Cancelar" : "Cancel"}
        </button>

        <button
          type="submit"
          disabled={!stripe || !elements || isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-neutral-900 text-white text-xs sm:text-sm font-bold hover:bg-neutral-800 transition-all shadow-sm disabled:opacity-50 flex items-center gap-2"
        >
          {isSubmitting ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>{locale === "es-ES" ? "Verificando..." : "Verifying..."}</span>
            </>
          ) : (
            <span>{locale === "es-ES" ? "Guardar método de pago" : "Save payment method"}</span>
          )}
        </button>
      </div>
    </form>
  );
}

export default function StripeAddPaymentMethod({ onSuccess, onCancel }) {
  const { user } = useAuth();
  const { locale } = useI18n();
  const [clientSecret, setClientSecret] = useState(null);
  const [customerSessionClientSecret, setCustomerSessionClientSecret] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [initError, setInitError] = useState(null);

  // Aislamiento absoluto: limpiar credenciales inmediatamente si cambia de usuario
  useEffect(() => {
    setClientSecret(null);
    setCustomerSessionClientSecret(null);
    setInitError(null);
  }, [user?.uid]);

  useEffect(() => {
    let isMounted = true;

    async function initSetupIntent() {
      if (!user) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setInitError(null);

      try {
        const token = user && typeof user.getIdToken === "function" ? await user.getIdToken() : null;
        const res = await fetch("/api/stripe/setup-intent", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        const data = await res.json();
        if (!res.ok || !data.clientSecret) {
          throw new Error(data.error || "No se pudo conectar con el servicio de pago");
        }

        if (isMounted) {
          setClientSecret(data.clientSecret);
          setCustomerSessionClientSecret(data.customerSessionClientSecret || null);
        }
      } catch (err) {
        console.error("[StripeAddPaymentMethod] Init error:", err);
        if (isMounted) {
          setInitError(err?.message || "Error al iniciar el formulario de pago");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    initSetupIntent();

    return () => {
      isMounted = false;
    };
  }, [user]);

  if (isLoading) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="w-8 h-8 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-medium text-neutral-500">
          {locale === "es-ES" ? "Cargando formulario..." : "Loading form..."}
        </p>
      </div>
    );
  }

  if (initError || !clientSecret) {
    return (
      <div className="p-6 text-center space-y-3 bg-rose-50 border border-rose-200 rounded-xl">
        <p className="text-sm font-semibold text-rose-800">
          {initError || (locale === "es-ES" ? "No se pudo cargar la pasarela" : "Could not load payment form")}
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-bold text-neutral-700 underline hover:text-neutral-900"
        >
          {locale === "es-ES" ? "Volver" : "Back"}
        </button>
      </div>
    );
  }

  return (
    <div className="p-5 bg-white border border-neutral-200 rounded-2xl shadow-xs">
      <div className="flex items-center justify-between pb-4 mb-4 border-b border-neutral-100">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-neutral-900">
            {locale === "es-ES" ? "Añadir Método de Pago" : "Add Payment Method"}
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            {locale === "es-ES"
              ? "Selecciona y guarda tu tarjeta o método preferido con validación bancaria."
              : "Select and store your card or preferred payment method with bank verification."}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
        >
          ✕
        </button>
      </div>

      <Elements
        key={`setup_${user?.uid || 'user'}`}
        stripe={getStripe()}
        options={{
          clientSecret,
          ...(customerSessionClientSecret ? { customerSessionClientSecret } : {}),
          appearance: stripeConfig.appearance,
          locale: locale === "es-ES" ? "es" : locale === "fr-FR" ? "fr" : "en",
        }}
      >
        <SetupForm
          onSuccess={onSuccess}
          onCancel={onCancel}
          locale={locale}
        />
      </Elements>
    </div>
  );
}
