// components/checkout/PaymentMethodSelector.jsx
"use client";

import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { getPaymentMethodsRealtime } from "@/services/paymentMethods";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import { PaymentMethodBadge } from "@/components/shared/PaymentLogos";
import StripeAddPaymentMethod from "@/components/stripe/StripeAddPaymentMethod";
import StripeCheckoutForm from "@/components/stripe/StripeCheckoutForm";
import StripeEmbeddedCheckout from "@/components/stripe/StripeEmbeddedCheckout";

export default function PaymentMethodSelector({
  selectedMethodId,
  onSelect,
  shippingAddress,
  shippingMethod,
  pickupPoint,
  invoiceData,
  appliedCoupon,
  subtotal,
  shippingCost,
  paymentFee,
  selectedItemIds,
  onPaymentSuccess,
  isProcessing,
  setIsProcessing,
  stripeSubmitRef,
  onValidityChange,
  onPaymentError,
  onSubmittingChange,
  customOrderId = null,
}) {
  const { user } = useAuth();
  const { locale } = useI18n();

  const [savedMethods, setSavedMethods] = useState([]);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [useEmbeddedCheckout, setUseEmbeddedCheckout] = useState(true);

  // Cargar métodos guardados de la cuenta en Firestore en tiempo real con aislamiento estricto
  useEffect(() => {
    // Resetear inmediatamente para evitar cualquier cruce entre usuarios
    setSavedMethods([]);

    if (!user?.uid) {
      return;
    }

    // Sincronizar métodos de pago guardados directamente desde Stripe
    if (typeof user.getIdToken === "function") {
      user.getIdToken().then((token) => {
        fetch("/api/stripe/payment-methods", {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }).catch(() => {});
    }

    const unsub = getPaymentMethodsRealtime(user.uid, (data) => {
      const items = data || [];
      setSavedMethods(items);
    });

    return () => {
      unsub();
      setSavedMethods([]);
    };
  }, [user?.uid]);

  const currentSelection = selectedMethodId || null;

  // Si se usa el formulario integrado prediseñado de Stripe, marcar validez como lista
  // y enlazar el botón principal para hacer scroll suave al formulario si es pulsado
  useEffect(() => {
    if (currentSelection === "stripe_direct" && useEmbeddedCheckout && !isAddingNew) {
      onValidityChange?.(true);
      if (stripeSubmitRef) {
        stripeSubmitRef.current = () => {
          const el = document.getElementById("stripe-embedded-checkout-container");
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          toast(
            locale === "es-ES"
              ? "👉 Completa el pago en el formulario seguro de Stripe arriba."
              : "👉 Please complete payment in the secure Stripe form above.",
            { icon: "🔒" }
          );
        };
      }
    }
  }, [currentSelection, useEmbeddedCheckout, isAddingNew, onValidityChange, stripeSubmitRef, locale]);

  return (
    <div className="space-y-4">
      {!currentSelection && (
        <div className="p-3.5 bg-neutral-50 border border-neutral-300/80 rounded-xl text-neutral-800 text-xs font-semibold flex items-center gap-2 shadow-2xs">
          <span>👉</span>
          <span>
            {locale === "es-ES"
              ? "Selecciona un método de pago a continuación para activar y confirmar tu pedido:"
              : "Select a payment method below to activate and confirm your order:"}
          </span>
        </div>
      )}

      {/* ─── OPCIÓN 1: TARJETA O MÉTODO DIGITAL ─── */}
      <div
        onClick={() => {
          setIsAddingNew(false);
          onSelect("stripe_direct", { type: "stripe_direct" });
        }}
        className={`p-4 sm:p-5 rounded-2xl border cursor-pointer transition-all ${
          currentSelection === "stripe_direct" && !isAddingNew
            ? "bg-neutral-50/90 border-neutral-900 ring-2 ring-neutral-900 shadow-xs"
            : "bg-white border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50/40"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <input
              type="radio"
              name="paymentSelection"
              checked={currentSelection === "stripe_direct" && !isAddingNew}
              onChange={() => {
                setIsAddingNew(false);
                onSelect("stripe_direct", { type: "stripe_direct" });
              }}
              className="mt-1 h-4 w-4 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-neutral-900">
                  {locale === "es-ES" ? "Tarjeta bancaria o método digital" : "Card or digital payment"}
                </span>
              </div>
              <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                {locale === "es-ES"
                  ? "Apple Pay, Google Pay, tarjeta bancaria y métodos digitales directos."
                  : "Apple Pay, Google Pay, card and direct digital payment methods."}
              </p>
              <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
                <span className="p-1 bg-white rounded border border-neutral-200/80 inline-flex items-center shadow-2xs">
                  <PaymentMethodBadge brand="apple" className="h-3.5 w-auto" />
                </span>
                <span className="p-1 bg-white rounded border border-neutral-200/80 inline-flex items-center shadow-2xs">
                  <PaymentMethodBadge brand="google" className="h-3.5 w-auto" />
                </span>
                <span className="p-1 bg-white rounded border border-neutral-200/80 inline-flex items-center shadow-2xs">
                  <PaymentMethodBadge brand="visa" className="h-3.5 w-auto" />
                </span>
                <span className="p-1 bg-white rounded border border-neutral-200/80 inline-flex items-center shadow-2xs">
                  <PaymentMethodBadge brand="mastercard" className="h-3.5 w-auto" />
                </span>
                <span className="p-1 bg-white rounded border border-neutral-200/80 inline-flex items-center shadow-2xs">
                  <PaymentMethodBadge brand="amex" className="h-3.5 w-auto" />
                </span>
                <span className="p-1 bg-white rounded border border-neutral-200/80 inline-flex items-center shadow-2xs">
                  <PaymentMethodBadge brand="bizum" className="h-3.5 w-auto" />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Formulario de pago seguro de Stripe */}
        {currentSelection === "stripe_direct" && !isAddingNew && (
          <div className="mt-5 pt-4 border-t border-neutral-200/80 cursor-default" onClick={(e) => e.stopPropagation()}>
            {useEmbeddedCheckout ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                    Stripe Payment
                  </span>
                  <button
                    type="button"
                    onClick={() => setUseEmbeddedCheckout(false)}
                    className="text-[11px] text-neutral-600 hover:text-neutral-900 underline font-medium cursor-pointer"
                  >
                    {locale === "es-ES" ? "Cambiar a tarjeta tradicional" : "Switch to traditional card"}
                  </button>
                </div>

                <StripeEmbeddedCheckout
                  shippingAddress={shippingAddress}
                  shippingMethod={shippingMethod}
                  pickupPoint={pickupPoint}
                  invoiceData={invoiceData}
                  appliedCoupon={appliedCoupon}
                  subtotal={subtotal}
                  shippingCost={shippingCost}
                  paymentFee={paymentFee}
                  selectedItemIds={selectedItemIds}
                  customOrderId={customOrderId}
                  onFallbackToElements={() => setUseEmbeddedCheckout(false)}
                />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                    {locale === "es-ES" ? "Tarjeta tradicional" : "Traditional card"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUseEmbeddedCheckout(true)}
                    className="text-[11px] text-neutral-600 hover:text-neutral-900 underline font-medium cursor-pointer"
                  >
                    {locale === "es-ES" ? "Volver a Stripe Payment" : "Back to Stripe Payment"}
                  </button>
                </div>

                <StripeCheckoutForm
                  shippingAddress={shippingAddress}
                  shippingMethod={shippingMethod}
                  pickupPoint={pickupPoint}
                  invoiceData={invoiceData}
                  appliedCoupon={appliedCoupon}
                  subtotal={subtotal}
                  shippingCost={shippingCost}
                  paymentFee={paymentFee}
                  selectedItemIds={selectedItemIds}
                  customOrderId={customOrderId}
                  onPaymentSuccess={onPaymentSuccess}
                  isProcessing={isProcessing}
                  setIsProcessing={setIsProcessing}
                  stripeSubmitRef={stripeSubmitRef}
                  onValidityChange={onValidityChange}
                  onPaymentError={onPaymentError}
                  onSubmittingChange={onSubmittingChange}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── OPCIÓN 2: TARJETAS GUARDADAS EN LA CUENTA (SI EXISTEN EN FIRESTORE / STRIPE) ─── */}
      {savedMethods.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <p className="text-xs font-bold text-neutral-600 uppercase tracking-wider px-1">
            {locale === "es-ES" ? "Tarjetas guardadas en tu cuenta:" : "Saved cards in your account:"}
          </p>

          <div className="grid grid-cols-1 gap-2.5">
            {savedMethods.map((method) => {
              const isSelected = currentSelection === method.id && !isAddingNew;
              const displayBrand = method.displayBrand || method.wallet || method.brand || "card";
              return (
                <div
                  key={method.id}
                  onClick={() => {
                    setIsAddingNew(false);
                    onSelect(method.id, method);
                  }}
                  className={`p-3.5 sm:p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                    isSelected
                      ? "bg-white border-neutral-900 ring-2 ring-neutral-900 shadow-xs"
                      : "bg-white border-neutral-200 hover:border-neutral-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="paymentSelection"
                      checked={isSelected}
                      onChange={() => {
                        setIsAddingNew(false);
                        onSelect(method.id, method);
                      }}
                      className="h-4 w-4 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
                    />
                    <div className="shrink-0 p-1 bg-white rounded-lg border border-neutral-200/80 shadow-2xs inline-flex items-center justify-center">
                      <PaymentMethodBadge brand={displayBrand} className="h-5 w-auto max-w-[42px] object-contain" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-neutral-900 font-mono">
                        {method.cardNumberMasked || `•••• •••• •••• ${method.last4 || "0000"}`}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        {displayBrand.toUpperCase()} {method.expMonth && `· Caduca: ${String(method.expMonth).padStart(2, "0")}/${method.expYear}`}
                      </div>
                    </div>
                  </div>

                  {method.isDefault && (
                    <span className="text-[10px] font-bold bg-neutral-100 text-neutral-800 px-2 py-0.5 rounded-full border border-neutral-200 shrink-0">
                      {locale === "es-ES" ? "Predeterminada" : "Default"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── BOTÓN / FORMULARIO OFICIAL STRIPE: GUARDAR NUEVA TARJETA ─── */}
      {!isAddingNew ? (
        <button
          type="button"
          onClick={() => setIsAddingNew(true)}
          className="w-full p-3.5 border border-dashed border-neutral-300 rounded-xl hover:border-neutral-900 hover:bg-neutral-50/70 transition-all flex items-center justify-center gap-2 text-xs font-bold text-neutral-700 shadow-2xs group cursor-pointer"
        >
          <span className="text-neutral-400 group-hover:text-neutral-900 transition-colors text-base font-light">＋</span>
          <span>
            {locale === "es-ES"
              ? "Añadir o guardar otra tarjeta"
              : locale === "fr-FR"
              ? "Ajouter une autre carte sécurisée"
              : "Add or save another secure card"}
          </span>
        </button>
      ) : (
        /* FORMULARIO OFICIAL DE STRIPE PARA AÑADIR MÉTODO DIRECTAMENTE A LA CUENTA */
        <StripeAddPaymentMethod
          onSuccess={async (setupIntent) => {
            setIsAddingNew(false);
            if (user?.uid && typeof user.getIdToken === "function") {
              try {
                const token = await user.getIdToken();
                const res = await fetch("/api/stripe/payment-methods", {
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (res.ok) {
                  const data = await res.json();
                  if (Array.isArray(data.paymentMethods)) {
                    setSavedMethods(data.paymentMethods);
                    const newPmId = setupIntent?.payment_method || data.paymentMethods[0]?.id;
                    if (newPmId) {
                      onSelect(newPmId, data.paymentMethods.find((p) => p.id === newPmId) || { type: 'card' });
                    }
                  }
                }
              } catch (e) {
                console.warn("[PaymentMethodSelector] Sync error after add:", e);
              }
            }
          }}
          onCancel={() => setIsAddingNew(false)}
        />
      )}
    </div>
  );
}
