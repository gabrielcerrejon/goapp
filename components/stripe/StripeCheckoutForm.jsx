// components/stripe/StripeCheckoutForm.jsx
"use client";

import { useState, useEffect, useRef } from "react";
import { getStripe } from "@/lib/stripe/client";
import {
  Elements,
  PaymentElement,
  ExpressCheckoutElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import { stripeConfig } from "@/config/stripe.config";
import toast from "react-hot-toast";

function InnerPaymentForm({
  orderId,
  clientSecret,
  onConfirmSuccess,
  onMarkSucceeded,
  isProcessing,
  setIsProcessing,
  shippingAddress,
  shippingMethod,
  pickupPoint,
  invoiceData,
  user,
  stripeSubmitRef,
  onValidityChange,
  onPaymentError,
  onSubmittingChange,
  customOrderId = null,
  subtotal = 0,
  shippingCost = 0,
  paymentFee = 0,
}) {
  const stripe = useStripe();
  const elements = useElements();
  const { locale } = useI18n();
  const [errorMessage, setErrorMessage] = useState(null);
  const [isPaymentComplete, setIsPaymentComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const formRef = useRef(null);

  // Sincronizar importes de envío/cesta en segundo plano con Stripe Elements sin desmontar el formulario
  const totalAmount = (subtotal || 0) + (shippingCost || 0) + (paymentFee || 0);
  const prevAmountRef = useRef(totalAmount);

  useEffect(() => {
    if (elements && prevAmountRef.current !== totalAmount) {
      prevAmountRef.current = totalAmount;
      try {
        if (typeof elements.fetchUpdates === "function") {
          elements.fetchUpdates().catch(() => {});
        }
      } catch {}
    }
  }, [totalAmount, elements]);

  const setSubmittingState = (val) => {
    isSubmittingRef.current = val;
    setIsSubmitting(val);
    if (typeof onSubmittingChange === "function") {
      onSubmittingChange(val);
    }
  };

  useEffect(() => {
    if (stripeSubmitRef) {
      stripeSubmitRef.current = () => handleSubmit();
    }
    return () => {
      if (stripeSubmitRef) {
        stripeSubmitRef.current = null;
      }
    };
  });

  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    const preventNativeSubmit = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("submit", preventNativeSubmit, { capture: true });
    return () => {
      el.removeEventListener("submit", preventNativeSubmit, { capture: true });
    };
  }, []);

  const handleSubmit = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (e?.stopPropagation) e.stopPropagation();
    if (isSubmittingRef.current || isProcessing || !stripe || !elements) return;

    // Validación de método de entrega (domicilio vs punto de recogida)
    const isPickupMethod =
      shippingMethod === "inpost_pudo" ||
      String(shippingMethod || "").includes("inpost") ||
      String(shippingMethod || "").includes("service_point") ||
      String(shippingMethod || "").includes("pudo");

    // Validación de dirección de envío (SOLO obligatoria para envíos a domicilio)
    if (!isPickupMethod && !shippingAddress) {
      const msg =
        locale === "es-ES"
          ? "Por favor, selecciona o añade una dirección de entrega antes de pagar."
          : locale === "fr-FR"
          ? "Veuillez sélectionner ou ajouter une adresse de livraison."
          : "Please select or add a shipping address before paying.";
      toast.error(msg);
      return;
    }

    // Validación de punto de entrega InPost (SOLO si se eligió punto de recogida)
    if (isPickupMethod && !pickupPoint) {
      const msg =
        locale === "es-ES"
          ? "Selecciona un punto de entrega o taquilla InPost para continuar."
          : locale === "fr-FR"
          ? "Veuillez sélectionner un point de retrait InPost pour continuer."
          : "Please select an InPost pickup point to continue.";
      toast.error(msg);
      return;
    }

    const effectiveShippingAddress = isPickupMethod
      ? (shippingAddress || {
          recipientName: user?.displayName || user?.name || user?.email || 'Cliente',
          street: pickupPoint?.pointAddress || 'Punto InPost',
          city: pickupPoint?.pointCity || '',
          postalCode: pickupPoint?.pointPostalCode || '',
          country: 'ES',
          isPickupPoint: true,
        })
      : shippingAddress;

    // Validación de factura oficial si ha sido solicitada
    if (invoiceData?.required) {
      if (!invoiceData.taxId || !invoiceData.taxId.trim()) {
        toast.error(locale === "es-ES" ? "Introduce el NIF / CIF para emitir la factura oficial." : "Please enter your Tax ID (NIF/CIF) for the official invoice.");
        return;
      }
      if (!invoiceData.legalName || !invoiceData.legalName.trim()) {
        toast.error(locale === "es-ES" ? "Introduce la Razón Social o Nombre fiscal para la factura." : "Please enter your Legal Business Name for the invoice.");
        return;
      }
    }

    // 1. Validación estricta: impedir pago si los datos de la tarjeta están incompletos
    if (!isPaymentComplete) {
      const msg =
        locale === "es-ES"
          ? "Por favor, introduce correctamente todos los datos de tu tarjeta (número, fecha de caducidad y CVC) antes de continuar."
          : "Please enter all your card details (number, expiry and CVC) correctly before continuing.";
      setErrorMessage(msg);
      if (typeof onPaymentError === "function") onPaymentError(msg);
      toast.error(msg);
      return;
    }

    setSubmittingState(true);
    setErrorMessage(null);
    if (typeof onPaymentError === "function") onPaymentError(null);

    try {
      // 2. Validación de campos de tarjeta en el iframe seguro de Stripe antes de confirmar
      const { error: submitError } = await elements.submit();
      if (submitError) {
        setSubmittingState(false);
        const msg = submitError.message || (locale === "es-ES" ? "Datos de tarjeta incompletos o no válidos." : "Incomplete or invalid card details.");
        setErrorMessage(msg);
        if (typeof onPaymentError === "function") onPaymentError(msg);
        toast.error(msg);
        return;
      }

      const token = user && typeof user.getIdToken === "function" ? await user.getIdToken() : null;

      // Sincronizar la dirección, punto y datos de factura en el borrador antes de confirmar
      if (orderId && user) {
        await fetch("/api/stripe/payment-intent", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            orderId,
            shippingAddress: effectiveShippingAddress,
            pickupPoint: isPickupMethod ? pickupPoint : null,
            shippingMethod,
            invoiceData,
          }),
        }).catch((err) => console.warn("[Stripe Payment] Sync draft error:", err));
      }

      const returnUrl = `${window.location.origin}/${locale}/checkout/success?order_id=${orderId}`;

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
        },
        redirect: "if_required",
      });

      if (error) {
        setSubmittingState(false);
        const msg = error.message || (locale === "es-ES" ? "Error al procesar el pago" : "Error processing payment");
        setErrorMessage(msg);
        if (typeof onPaymentError === "function") onPaymentError(msg);
        toast.error(msg);
        return;
      }

      let finalPaymentIntent = paymentIntent;

      if (paymentIntent && paymentIntent.status === "requires_action") {
        const { error: nextError, paymentIntent: resolvedPi } = await stripe.handleNextAction({
          clientSecret: paymentIntent.client_secret,
        });
        if (nextError) {
          setSubmittingState(false);
          const msg = nextError.message || (locale === "es-ES" ? "Verificación bancaria cancelada o rechazada por tu entidad" : "Bank verification cancelled or rejected");
          setErrorMessage(msg);
          if (typeof onPaymentError === "function") onPaymentError(msg);
          toast.error(msg);
          return;
        }
        finalPaymentIntent = resolvedPi || paymentIntent;
      }

      if (!finalPaymentIntent || (finalPaymentIntent.status !== "succeeded" && finalPaymentIntent.status !== "processing")) {
        setSubmittingState(false);
        const msg = locale === "es-ES"
          ? `El pago no pudo completarse (Estado: ${finalPaymentIntent?.status || "no confirmado"}). No se ha realizado ningún cobro.`
          : `Payment could not be completed (Status: ${finalPaymentIntent?.status || "unconfirmed"}). No charge was made.`;
        setErrorMessage(msg);
        if (typeof onPaymentError === "function") onPaymentError(msg);
        toast.error(msg);
        return;
      }

      setIsProcessing(true);
      if (typeof onMarkSucceeded === "function") {
        onMarkSucceeded();
      }

      // Confirmar y ejecutar fulfillment inmediatamente en el servidor (estado 'paid', descuento de stock y etiqueta Sendcloud)
      if (orderId && user) {
        await fetch("/api/stripe/payment-intent", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            orderId,
            paymentIntentId: finalPaymentIntent.id,
            verifyPayment: true,
            shippingAddress: effectiveShippingAddress,
            pickupPoint: isPickupMethod ? pickupPoint : null,
            shippingMethod,
            invoiceData,
          }),
        }).catch((err) => console.warn("[Stripe Payment] Verify fulfillment error:", err));
      }

      if (typeof window !== "undefined" && user?.uid) {
        try {
          sessionStorage.removeItem(`user_orders_cache_${user.uid}`);
        } catch {}
      }

      toast.success(
        locale === "es-ES" ? "¡Pago confirmado con éxito!" : "Payment confirmed successfully!"
      );
      if (typeof onConfirmSuccess === "function") {
        onConfirmSuccess(orderId, finalPaymentIntent);
      } else {
        window.location.href = `${returnUrl}&payment_intent=${finalPaymentIntent.id}`;
      }
    } catch (err) {
      setSubmittingState(false);
      console.error("[Stripe Payment] Error:", err);
      const msg = err?.message || (locale === "es-ES" ? "Error inesperado al procesar el pago" : "Unexpected payment error");
      setErrorMessage(msg);
      if (typeof onPaymentError === "function") onPaymentError(msg);
      toast.error(msg);
      setIsProcessing(false);
    }
  };

  return (
    <form
      ref={formRef}
      id="stripe-checkout-form"
      onSubmit={(e) => {
        if (e?.preventDefault) e.preventDefault();
        if (e?.stopPropagation) e.stopPropagation();
        handleSubmit(e);
      }}
      className="space-y-4"
    >
      <div className={`transition-opacity ${isProcessing || isSubmitting ? 'pointer-events-none opacity-60 select-none' : ''}`}>
        {/* Botones directos oficiales de Apple Pay y Google Pay (se muestran automáticamente si el dispositivo/navegador los soporta) */}
        <div className="mb-3">
          <ExpressCheckoutElement
            onConfirm={async (event) => {
              const isPickupMethod =
                shippingMethod === "inpost_pudo" ||
                String(shippingMethod || "").includes("inpost") ||
                String(shippingMethod || "").includes("service_point") ||
                String(shippingMethod || "").includes("pudo");

              if (!isPickupMethod && !shippingAddress) {
                toast.error(
                  locale === "es-ES"
                    ? "Por favor, selecciona o añade una dirección de entrega antes de pagar."
                    : "Please select or add a shipping address before paying."
                );
                return;
              }

              if (isPickupMethod && !pickupPoint?.pointId) {
                toast.error(
                  locale === "es-ES"
                    ? "Selecciona un punto de entrega o taquilla InPost para continuar."
                    : "Please select an InPost pickup point to continue."
                );
                return;
              }

              const effectiveShippingAddress = isPickupMethod
                ? (shippingAddress || {
                    recipientName: user?.displayName || user?.name || user?.email || 'Cliente',
                    street: pickupPoint?.pointAddress || 'Punto InPost',
                    city: pickupPoint?.pointCity || '',
                    postalCode: pickupPoint?.pointPostalCode || '',
                    country: 'ES',
                    isPickupPoint: true,
                  })
                : shippingAddress;

              const token = user && typeof user.getIdToken === "function" ? await user.getIdToken() : null;

              if (orderId && user) {
                await fetch("/api/stripe/payment-intent", {
                  method: "PATCH",
                  headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                  },
                  body: JSON.stringify({
                    orderId,
                    shippingAddress: effectiveShippingAddress,
                    pickupPoint: isPickupMethod ? pickupPoint : null,
                    shippingMethod,
                    invoiceData,
                  }),
                }).catch((err) => console.warn("[Stripe Payment] Sync draft error:", err));
              }

              const returnUrl = `${window.location.origin}/${locale}/checkout/success?order_id=${orderId}`;

              const { error: confirmError } = await stripe.confirmPayment({
                elements,
                clientSecret,
                confirmParams: {
                  return_url: returnUrl,
                },
              });

              if (confirmError) {
                const msg = confirmError.message || (locale === "es-ES" ? "Error al procesar el pago" : "Error processing payment");
                setErrorMessage(msg);
                toast.error(msg);
              }
            }}
            options={{
              buttonHeight: 46,
              buttonTheme: {
                applePay: "black",
                googlePay: "black",
              },
              paymentMethods: {
                applePay: "auto",
                googlePay: "auto",
                link: "never",
              },
            }}
          />
        </div>

        <PaymentElement
          onChange={(event) => {
            const complete = Boolean(event.complete);
            setIsPaymentComplete(complete);
            if (typeof onValidityChange === "function") {
              onValidityChange(complete);
            }
            if (complete) {
              setErrorMessage(null);
              if (typeof onPaymentError === "function") {
                onPaymentError(null);
              }
            }
          }}
          options={{
            layout: {
              type: "accordion",
              defaultCollapsed: false,
              radios: true,
              spacedAccordionItems: false,
            },
            wallets: {
              applePay: "auto",
              googlePay: "auto",
              link: "never",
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
    </form>
  );
}

export default function StripeCheckoutForm({
  shippingAddress,
  shippingMethod,
  pickupPoint,
  invoiceData,
  appliedCoupon,
  subtotal,
  shippingCost,
  paymentFee,
  selectedItemIds,
  customOrderId = null,
  onPaymentSuccess,
  isProcessing,
  setIsProcessing,
  stripeSubmitRef,
  onValidityChange,
  onPaymentError,
  onSubmittingChange,
}) {
  const { user } = useAuth();
  const { locale } = useI18n();

  const [clientSecret, setClientSecret] = useState(null);
  const [customerSessionClientSecret, setCustomerSessionClientSecret] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [initError, setInitError] = useState(null);
  const hasCompletedPaymentRef = useRef(false);
  const isCreatingIntentRef = useRef(false);
  const lastPayloadKeyRef = useRef("");

  // Aislamiento absoluto: limpiar credenciales y estado inmediatamente si cambia de usuario
  useEffect(() => {
    setClientSecret(null);
    setCustomerSessionClientSecret(null);
    setOrderId(null);
    setInitError(null);
    hasCompletedPaymentRef.current = false;
    isCreatingIntentRef.current = false;
    lastPayloadKeyRef.current = "";
  }, [user?.uid]);

  const hasValidAddress = Boolean(shippingAddress && (shippingAddress.street || shippingAddress.address));
  const isPickupPointMethod = Boolean(
    shippingMethod === 'inpost_pudo' ||
      String(shippingMethod || '').includes('inpost') ||
      String(shippingMethod || '').includes('service_point') ||
      String(shippingMethod || '').includes('pudo')
  );
  const hasValidPickupPoint = !isPickupPointMethod || Boolean(pickupPoint?.pointId);
  const isDeliveryReady = isPickupPointMethod ? hasValidPickupPoint : (hasValidAddress && hasValidPickupPoint);

  // Recargar intención de pago cada vez que cambie el método de envío, cupón, tarifas o dirección
  useEffect(() => {
    let isMounted = true;

    async function createIntent() {
      if (hasCompletedPaymentRef.current || isProcessing) {
        return;
      }
      if (!user || (!selectedItemIds?.length && !customOrderId)) {
        setIsLoading(false);
        return;
      }

      const addressPart = isPickupPointMethod ? (pickupPoint?.pointId || '') : (shippingAddress?.street || shippingAddress?.address || shippingAddress?.id || '');
      const payloadKey = `${user?.uid}_${shippingMethod}_${addressPart}_${appliedCoupon?.code || ''}_${subtotal}_${shippingCost}_${paymentFee}_${(selectedItemIds || []).join(',')}_${customOrderId || ''}`;

      // Si los datos no han cambiado y ya tenemos clientSecret y orderId, reutilizarlos y no disparar llamadas duplicadas
      if (lastPayloadKeyRef.current === payloadKey && clientSecret && orderId) {
        setIsLoading(false);
        return;
      }

      // Bloqueo estricto de concurrencia: si ya hay una petición en curso, no disparar otra simultánea
      if (isCreatingIntentRef.current) {
        return;
      }
      isCreatingIntentRef.current = true;

      // Solo mostrar spinner en la carga inicial cuando no hay clientSecret.
      // Al cambiar método de envío o dirección, la sincronización se realiza en segundo plano sin recargar el formulario.
      if (!clientSecret) {
        setIsLoading(true);
      }
      setInitError(null);

      const effectiveAddress = isPickupPointMethod
        ? (shippingAddress || {
            recipientName: user?.displayName || user?.name || user?.email || 'Cliente',
            street: pickupPoint?.pointAddress || 'Punto InPost',
            city: pickupPoint?.pointCity || '',
            postalCode: pickupPoint?.pointPostalCode || '',
            country: 'ES',
            isPickupPoint: true,
          })
        : shippingAddress;

      try {
        const token = user && typeof user.getIdToken === "function" ? await user.getIdToken() : null;
        const res = await fetch("/api/stripe/payment-intent", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            shippingAddress: effectiveAddress,
            shippingMethod,
            pickupPoint: isPickupPointMethod ? pickupPoint : null,
            invoiceData,
            discountCode: appliedCoupon ? appliedCoupon.code : null,
            selectedItemIds,
            customOrderId: customOrderId || null,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data.clientSecret) {
          throw new Error(data.error || (locale === "es-ES" ? "No se pudo iniciar el pago" : "Could not initialize payment"));
        }

        if (isMounted) {
          setClientSecret(data.clientSecret);
          setCustomerSessionClientSecret(data.customerSessionClientSecret || null);
          setOrderId(data.orderId);
          lastPayloadKeyRef.current = payloadKey;
        }
      } catch (err) {
        console.error("[StripeCheckoutForm] Init error:", err);
        if (isMounted) {
          setInitError(err?.message || (locale === "es-ES" ? "Error al conectar con la pasarela de pago" : "Error connecting to payment gateway"));
        }
      } finally {
        isCreatingIntentRef.current = false;
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    createIntent();

    return () => {
      isMounted = false;
    };
  }, [
    user?.uid,
    hasValidAddress,
    hasValidPickupPoint,
    shippingMethod,
    pickupPoint?.pointId,
    appliedCoupon?.code,
    shippingAddress?.id,
    shippingAddress?.street,
    shippingAddress?.address,
    invoiceData?.required,
    invoiceData?.taxId,
    invoiceData?.legalName,
    subtotal,
    shippingCost,
    paymentFee,
    JSON.stringify(selectedItemIds),
    customOrderId,
  ]);



  if (isLoading) {
    return (
      <div className="py-8 px-4 text-center space-y-3 bg-neutral-50/50 rounded-xl border border-neutral-200">
        <div className="w-7 h-7 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-semibold text-neutral-600">
          {locale === "es-ES"
            ? "Cargando opciones de pago..."
            : "Loading payment options..."}
        </p>
      </div>
    );
  }

  if (initError || !clientSecret) {
    return (
      <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-center space-y-2">
        <p className="text-xs font-bold text-rose-800">
          {initError || (locale === "es-ES" ? "Error al inicializar el pago" : "Error initializing payment")}
        </p>
        <p className="text-[11px] text-rose-600">
          {locale === "es-ES"
            ? "Revisa que tu cesta contenga productos disponibles."
            : "Please check that your cart contains available products."}
        </p>
      </div>
    );
  }

  return (
    <Elements
      key={`${user?.uid || 'guest'}_${orderId || ''}`}
      stripe={getStripe()}
      options={{
        clientSecret,
        appearance: stripeConfig.appearance,
        locale: locale === "es-ES" ? "es" : locale === "fr-FR" ? "fr" : "en",
      }}
    >
      <InnerPaymentForm
        orderId={orderId}
        clientSecret={clientSecret}
        customOrderId={customOrderId}
        onConfirmSuccess={onPaymentSuccess}
        onMarkSucceeded={() => {
          hasCompletedPaymentRef.current = true;
        }}
        isProcessing={isProcessing}
        setIsProcessing={setIsProcessing}
        shippingAddress={shippingAddress}
        shippingMethod={shippingMethod}
        pickupPoint={pickupPoint}
        invoiceData={invoiceData}
        user={user}
        stripeSubmitRef={stripeSubmitRef}
        onValidityChange={onValidityChange}
        onPaymentError={onPaymentError}
        onSubmittingChange={onSubmittingChange}
        subtotal={subtotal}
        shippingCost={shippingCost}
        paymentFee={paymentFee}
      />
    </Elements>
  );
}
