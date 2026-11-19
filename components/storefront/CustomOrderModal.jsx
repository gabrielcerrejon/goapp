"use client";

import React, { useState, useEffect } from "react";
import useI18n from "@/hooks/useI18n";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import toast from "react-hot-toast";

/**
 * Modal interactivo para solicitar tallas agotadas o encargo de prenda directamente
 * desde la ficha de producto sin perder el contexto de navegación.
 */
export default function CustomOrderModal({
  isOpen,
  onClose,
  product,
  initialSize = "",
  initialType = "size_request",
}) {
  const { t, locale } = useI18n("CustomOrders");
  const { user } = useAuth();
  const { userData } = useUser(user?.uid);

  const availableSizes = React.useMemo(() => {
    if (Array.isArray(product?.sizes) && product.sizes.length > 0) {
      return product.sizes;
    }
    if (Array.isArray(product?.options) && product.options.length > 0) {
      return product.options
        .map((opt) => (typeof opt === "string" ? opt : opt.value))
        .filter(Boolean);
    }
    return [];
  }, [product]);

  const [size, setSize] = useState(initialSize || (availableSizes[0] || ""));
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentDesistimiento, setConsentDesistimiento] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setSubmittedId(null);
      const defaultSz = initialSize || (availableSizes.length > 0 ? availableSizes[0] : "");
      setSize(defaultSz);
    }
  }, [isOpen, initialSize, availableSizes]);

  useEffect(() => {
    if (user || userData) {
      if (!customerName) {
        const resolvedName =
          userData?.displayName ||
          userData?.name ||
          [userData?.firstName, userData?.lastName].filter(Boolean).join(" ") ||
          user?.displayName ||
          "";
        if (resolvedName) setCustomerName(resolvedName);
      }
      if (!customerEmail && (user?.email || userData?.email)) {
        setCustomerEmail(user?.email || userData?.email || "");
      }
      if (!customerPhone && userData?.phone) {
        setCustomerPhone(userData?.phone || "");
      }
    }
  }, [user, userData, customerName, customerEmail, customerPhone]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!customerName.trim() || !customerEmail.trim()) {
      toast.error(t("name_label", "Completa nombre y correo electrónico."));
      return;
    }
    if (!size.trim()) {
      toast.error(t("size_label", "Indica la talla requerida."));
      return;
    }
    if (!consentPrivacy) {
      toast.error(t("privacy_consent", "Debes aceptar la política de privacidad."));
      return;
    }
    if (initialType === "custom_tailored" && !consentDesistimiento) {
      toast.error(t("desistimiento_consent", "Para prendas bajo pedido o encargo, debes aceptar las condiciones sobre desistimiento."));
      return;
    }

    setIsSubmitting(true);
    try {
      const rawPrice = Number(product?.price);
      const normalizedPrice = !isNaN(rawPrice) && rawPrice > 0 ? (rawPrice > 500 ? rawPrice / 100 : rawPrice) : null;

      const payload = {
        type: initialType,
        userId: user?.uid || null,
        productId: product?.id || null,
        productTitle: product?.name || product?.title || "Producto del catálogo",
        productPrice: normalizedPrice,
        productImage: Array.isArray(product?.images) ? product.images[0] : product?.image || null,
        size: size.trim(),
        notes: notes.trim() || null,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim() || null,
        consentPrivacy: Boolean(consentPrivacy),
        consentDesistimiento: initialType === "custom_tailored" ? Boolean(consentDesistimiento) : false,
        locale,
        website: honeypot || undefined,
        formStartedAt: Date.now() - 2500, // Safe minimum
      };

      let authToken = null;
      if (user && typeof user.getIdToken === "function") {
        try {
          authToken = await user.getIdToken();
        } catch (tokErr) {
          console.warn("[CustomOrderModal] Warning getting auth token:", tokErr);
        }
      }

      const res = await fetch("/api/custom-orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        const detailMsg = Array.isArray(data.details) && data.details.length > 0 ? data.details.join(' · ') : null;
        throw new Error(detailMsg || data.error || "Error al enviar la solicitud.");
      }

      setSubmittedId(data.id);
      toast.success(t("success_title", "¡Solicitud registrada con éxito!"));
    } catch (err) {
      console.error("[CustomOrderModal] Error:", err);
      toast.error(err.message || "Error al enviar. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative my-8 text-neutral-900 dark:text-white">
        {/* Botón cerrar */}
        <button
          onClick={() => {
            setSubmittedId(null);
            onClose();
          }}
          className="absolute top-5 right-5 text-neutral-400 hover:text-neutral-700 dark:hover:text-white transition-colors p-1"
          aria-label="Cerrar modal"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {submittedId ? (
          <div className="text-center space-y-4 py-4">
            <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
              ✓
            </div>
            <h3 className="text-lg font-bold">
              {t("success_title", "¡Solicitud Recibida con Éxito!")}
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {t("success_msg", "Tu código de solicitud es:")}
            </p>
            <div className="font-mono font-bold text-[#FF5E00] text-sm bg-neutral-100 dark:bg-neutral-800 py-1.5 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 inline-block">
              {submittedId}
            </div>
            <p className="text-xs text-neutral-500 leading-relaxed max-w-sm mx-auto">
              {t(
                "success_details",
                "Te enviaremos un correo con la disponibilidad y presupuesto en 24-48h laborables. No se realiza ningún cobro hasta tu aprobación."
              )}
            </p>
            <button
              onClick={() => {
                setSubmittedId(null);
                onClose();
              }}
              className="mt-2 w-full py-3 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold uppercase tracking-wider hover:bg-[#FF5E00] dark:hover:bg-[#FF5E00] dark:hover:text-black transition-colors"
            >
              Entendido
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="border-b border-neutral-100 dark:border-neutral-800 pb-3">
              <span className="text-[11px] font-mono font-bold text-[#FF5E00] uppercase tracking-wider">
                {initialType === "custom_tailored"
                  ? t("custom_tailored_modal_title", "Solicitud de Prenda por Encargo")
                  : t("request_size_modal_title", "Solicitud de Talla No Disponible")}
              </span>
              <h3 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-white mt-1">
                {product?.name || product?.title || "Prenda del catálogo"}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {initialType === "custom_tailored"
                  ? t("custom_tailored_modal_desc", "Indica tu talla y detalles. El atelier preparará tu confección bajo encargo.")
                  : t("request_size_modal_desc", "Te avisaremos y prepararemos el encargo en cuanto el atelier verifique la disponibilidad.")}
              </p>
            </div>

            {/* Honeypot */}
            <input
              type="text"
              name="website"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
            />

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                {t("size_label", "Talla requerida")} <span className="text-[#FF5E00]">*</span>
              </label>
              {availableSizes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {availableSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSize(sz)}
                      className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg transition-all cursor-pointer ${
                        size === sz
                          ? "bg-[#FF5E00] text-black shadow-xs font-extrabold"
                          : "bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              )}
              <input
                type="text"
                required
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder={t("size_placeholder", "Ej. EU 42, M, 44.5...")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {t("name_label", "Nombre")} <span className="text-[#FF5E00]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {t("email_label", "Email")} <span className="text-[#FF5E00]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                {t("phone_label", "Teléfono (opcional)")}
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+34 ..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                {t("notes_label", "Notas o preferencias")}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("notes_placeholder", "Ej. Me urge para antes del viernes...")}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer text-[11px] text-neutral-600 dark:text-neutral-400">
              <input
                type="checkbox"
                required
                checked={consentPrivacy}
                onChange={(e) => setConsentPrivacy(e.target.checked)}
                className="mt-0.5 rounded border-neutral-300 text-[#FF5E00] focus:ring-[#FF5E00] cursor-pointer"
              />
              <span>
                {t("privacy_consent", "Acepto la política de privacidad. Tus datos solo se usarán para avisarte sobre esta talla.")}
              </span>
            </label>

            {initialType === "custom_tailored" && (
              <label className="flex items-start gap-2.5 cursor-pointer text-[11px] text-neutral-700 dark:text-neutral-300 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/40">
                <input
                  type="checkbox"
                  required
                  checked={consentDesistimiento}
                  onChange={(e) => setConsentDesistimiento(e.target.checked)}
                  className="mt-0.5 rounded border-neutral-300 text-[#FF5E00] focus:ring-[#FF5E00] cursor-pointer"
                />
                <span>
                  {t(
                    "desistimiento_notice",
                    "Acepto las condiciones de prenda bajo pedido/encargo: conforme al art. 103.c TRLGDCU, al ser una confección o encargo exclusivo, no aplica el derecho de desistimiento de 14 días una vez iniciada la producción."
                  )}
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-xl bg-[#0A1128] hover:bg-gradient-to-r hover:from-[#FF5E00] hover:to-[#FFC000] text-white hover:text-black font-heading italic font-extrabold text-xs uppercase tracking-wider transition-all duration-300 shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>{t("submitting", "Enviando solicitud...")}</span>
              ) : (
                <span>{t("request_size_btn", "Solicitar esta talla →")}</span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
