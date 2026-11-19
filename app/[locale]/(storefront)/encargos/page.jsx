"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import useI18n from "@/hooks/useI18n";
import useStoreConfig from "@/hooks/useStoreConfig";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import toast from "react-hot-toast";

/**
 * Página Oficial de Prendas por Encargo y Solicitud de Tallas No Disponibles.
 *
 * [LEGAL: VERIFICAR CON ABOGADO]
 * Cumple con el art. 103.c) del Real Decreto Legislativo 1/2007 (TRLGDCU) informando
 * de forma expresa y previa sobre la exclusión del derecho de desistimiento en
 * prendas confeccionadas a medida, con casilla de consentimiento no premarcada.
 */
export default function CustomOrdersPage() {
  const { t, locale } = useI18n("CustomOrders");
  const storeConfig = useStoreConfig();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { userData } = useUser(user?.uid);

  // Estados del formulario
  const [type, setType] = useState("custom_tailored");
  const [productTitle, setProductTitle] = useState("");
  const [productId, setProductId] = useState("");
  const [productPrice, setProductPrice] = useState(null);
  const [productImage, setProductImage] = useState("");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [notes, setNotes] = useState("");
  const [referenceImageUrl, setReferenceImageUrl] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentDesistimiento, setConsentDesistimiento] = useState(false);

  // Trampas anti-spam
  const [honeypot, setHoneypot] = useState("");
  const [formStartedAt, setFormStartedAt] = useState(Date.now());

  // Estado de envío
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState(null);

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

  // Inicialización con parámetros de URL (si viene desde ficha de producto)
  useEffect(() => {
    setFormStartedAt(Date.now());
    if (searchParams) {
      const qProduct = searchParams.get("name") || searchParams.get("productTitle") || searchParams.get("product");
      const qSize = searchParams.get("size");
      const qType = searchParams.get("type");
      const qProductId = searchParams.get("productId");
      const qProductImage = searchParams.get("productImage");
      const qPrice = searchParams.get("price");

      if (qProduct) setProductTitle(qProduct);
      if (qSize) setSize(qSize);
      if (qPrice && !isNaN(Number(qPrice))) {
        const numP = Number(qPrice);
        setProductPrice(numP > 500 ? numP / 100 : numP);
      }
      if (qType && (qType === "size_request" || qType === "custom_tailored")) {
        setType(qType);
      } else if (qProduct && qSize) {
        setType("size_request");
      }
      if (qProductId) setProductId(qProductId);
      if (qProductImage) setProductImage(qProductImage);
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!customerName.trim()) {
      toast.error(t("name_label", "El nombre es obligatorio."));
      return;
    }
    if (!customerEmail.trim()) {
      toast.error(t("email_label", "El correo electrónico es obligatorio."));
      return;
    }
    if (!productTitle.trim()) {
      toast.error(t("product_label", "Indica el producto o prenda deseada."));
      return;
    }
    if (!size.trim()) {
      toast.error(t("size_label", "Especifica la talla requerida."));
      return;
    }
    if (!consentPrivacy) {
      toast.error(t("privacy_consent", "Debes aceptar la política de privacidad."));
      return;
    }
    if (type === "custom_tailored" && !consentDesistimiento) {
      toast.error(
        t(
          "desistimiento_consent",
          "Debes aceptar las condiciones de exclusión de desistimiento para prendas a medida."
        )
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        type,
        userId: user?.uid || null,
        productId: productId || null,
        productTitle: productTitle.trim(),
        productPrice: productPrice || null,
        productImage: productImage || null,
        size: size.trim(),
        color: color.trim() || null,
        notes: notes.trim() || null,
        referenceImages: referenceImageUrl.trim() ? [referenceImageUrl.trim()] : [],
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim() || null,
        consentPrivacy,
        consentDesistimiento: type === "custom_tailored" ? consentDesistimiento : false,
        locale,
        website: honeypot || undefined,
        formStartedAt,
      };

      let authToken = null;
      if (user && typeof user.getIdToken === "function") {
        try {
          authToken = await user.getIdToken();
        } catch (tokErr) {
          console.warn("[CustomOrdersPage] Warning getting auth token:", tokErr);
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
        throw new Error(data.error || (data.details && data.details[0]) || "Error al enviar la solicitud.");
      }

      setSubmittedOrder({
        id: data.id,
        productTitle: payload.productTitle,
        size: payload.size,
        type: payload.type,
      });

      toast.success(t("success_title", "¡Solicitud recibida con éxito!"));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("[CustomOrdersPage] Error:", err);
      toast.error(err.message || "Error al enviar la solicitud. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50/70 dark:bg-neutral-950 py-10 sm:py-16 text-neutral-900 dark:text-neutral-100 transition-colors">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

        {/* 1. Cabecera Hero */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 sm:p-10 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#FF5E00] via-[#FF8700] to-[#FFC000]" />
          <div className="flex items-center gap-2 text-xs font-sans font-semibold text-[#FF5E00] uppercase tracking-widest mb-3">
            <span>✂️</span>
            <span>{t("badge", "Atelier & Solicitudes Especiales")}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-heading italic font-extrabold tracking-tight text-neutral-900 dark:text-white uppercase">
            {t("title", "Prendas por Encargo & Solicitud de Tallas")}
          </h1>
          <p className="mt-3 text-sm sm:text-base text-neutral-600 dark:text-neutral-400 max-w-2xl leading-relaxed">
            {t("subtitle", "Confección exclusiva a medida y reposición de tallas agotadas del atelier.")}
          </p>
        </div>

        {/* 2. Pantalla de Éxito si ya se envió */}
        {submittedOrder ? (
          <div className="bg-white dark:bg-neutral-900 border border-emerald-500/40 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-sm">
            <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
              ✓
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-white">
                {t("success_title", "¡Solicitud Recibida con Éxito!")}
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t("success_msg", "Tu código de solicitud es:")}
              </p>
              <div className="inline-block bg-neutral-100 dark:bg-neutral-800 px-4 py-2 rounded-lg font-mono font-bold text-[#FF5E00] text-lg tracking-wider border border-neutral-200 dark:border-neutral-700">
                {submittedOrder.id}
              </div>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-lg mx-auto leading-relaxed">
              {t(
                "success_details",
                "Hemos enviado una confirmación a tu correo. Revisaremos la viabilidad en un plazo de 24-48h laborables y te contactaremos con el presupuesto cerrado."
              )}
            </p>
            <div className="pt-4 flex justify-center gap-4">
              <Link
                href={`/${locale}`}
                className="px-6 py-3 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold text-xs uppercase tracking-wider hover:bg-[#FF5E00] dark:hover:bg-[#FF5E00] dark:hover:text-black transition-colors"
              >
                Volver a la Tienda
              </Link>
              <button
                onClick={() => {
                  setSubmittedOrder(null);
                  setProductTitle("");
                  setSize("");
                  setNotes("");
                }}
                className="px-6 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold uppercase tracking-wider hover:border-[#FF5E00] transition-colors"
              >
                Hacer Otra Solicitud
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 3. Explicación del Servicio (Pasos) */}
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
              <h2 className="text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <span>⚙️</span>
                <span>{t("how_it_works", "¿Cómo funciona el servicio?")}</span>
              </h2>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 space-y-2">
                  <div className="font-bold text-[#FF5E00]">{t("step1_title", "1. Envía tu solicitud")}</div>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {t("step1_desc", "Indica el modelo, talla deseada, color o añade notas y fotos de referencia. Sin coste ni compromiso.")}
                  </p>
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 space-y-2">
                  <div className="font-bold text-[#FF5E00]">{t("step2_title", "2. Valoración técnica")}</div>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {t("step2_desc", "El equipo de diseño y patronaje evalúa la viabilidad en 24-48 horas laborables.")}
                  </p>
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 space-y-2">
                  <div className="font-bold text-[#FF5E00]">{t("step3_title", "3. Presupuesto y pago seguro")}</div>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {t("step3_desc", "Recibirás un presupuesto cerrado y un enlace directo de pago con Stripe. El dinero lo controla Stripe.")}
                  </p>
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 space-y-2">
                  <div className="font-bold text-[#FF5E00]">{t("step4_title", "4. Confección y envío")}</div>
                  <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {t("step4_desc", "Una vez confirmado el pago, elaboramos la prenda y te la enviamos con seguimiento en tiempo real.")}
                  </p>
                </div>
              </div>

              {/* Plazos orientativos */}
              <div className="p-4 bg-[#FF5E00]/5 border border-[#FF5E00]/20 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-bold text-[#FF5E00] uppercase tracking-wider">{t("timeframes_title", "Plazos orientativos:")}</span>
                <span className="text-neutral-600 dark:text-neutral-300">⏱️ {t("timeframe_review", "Revisión: 24-48h laborables")}</span>
                <span className="text-neutral-600 dark:text-neutral-300">🧵 {t("timeframe_production", "Confección: 7-15 días laborables")}</span>
                <span className="text-neutral-600 dark:text-neutral-300">📦 {t("timeframe_shipping", "Envío asegurado: 24-48h")}</span>
              </div>
            </div>

            {/* 4. Formulario de Solicitud */}
            <form onSubmit={handleSubmit} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 sm:p-10 shadow-xs space-y-6">
              <h2 className="text-xl font-bold text-neutral-900 dark:text-white border-b border-neutral-100 dark:border-neutral-800 pb-4">
                {t("form_title", "Formulario de Solicitud")}
              </h2>

              {/* Trampa Honeypot oculta */}
              <div className="hidden" aria-hidden="true">
                <input
                  type="text"
                  name="website"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {/* Selector de Tipo */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">
                  {t("type_label", "Tipo de servicio")}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setType("custom_tailored")}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      type === "custom_tailored"
                        ? "border-[#FF5E00] bg-[#FF5E00]/10 text-neutral-900 dark:text-white font-bold ring-1 ring-[#FF5E00]"
                        : "border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    <div className="text-xs font-bold mb-1">✂️ {t("type_tailored", "Prenda por encargo / Confección a medida")}</div>
                    <div className="text-[11px] opacity-80">Pieza única, adaptaciones o confección a partir de especificaciones.</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setType("size_request")}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      type === "size_request"
                        ? "border-[#FF5E00] bg-[#FF5E00]/10 text-neutral-900 dark:text-white font-bold ring-1 ring-[#FF5E00]"
                        : "border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    <div className="text-xs font-bold mb-1">🏷️ {t("type_size", "Solicitud de talla agotada (Catálogo)")}</div>
                    <div className="text-[11px] opacity-80">Aviso y reposición prioritaria de una talla no disponible en catálogo.</div>
                  </button>
                </div>
              </div>

              {/* Producto / Prenda y Talla */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    {t("product_label", "Prenda o modelo")} <span className="text-[#FF5E00]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={productTitle}
                    onChange={(e) => setProductTitle(e.target.value)}
                    placeholder={t("product_placeholder", "Ej. Pantalón Cargo Técnico Noxa...")}
                    className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    {t("size_label", "Talla requerida")} <span className="text-[#FF5E00]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    placeholder={t("size_placeholder", "Ej. EU 42, M, XL, o a medida...")}
                    className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Color y Enlace a Imagen */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    {t("color_label", "Color o acabado preferente")}
                  </label>
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder={t("color_placeholder", "Ej. Negro técnico, Grafito...")}
                    className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    {t("reference_image_label", "Enlace a imagen de referencia (opcional)")}
                  </label>
                  <input
                    type="url"
                    value={referenceImageUrl}
                    onChange={(e) => setReferenceImageUrl(e.target.value)}
                    placeholder={t("reference_image_placeholder", "https://ejemplo.com/foto.jpg")}
                    className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Notas especiales */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {t("notes_label", "Notas especiales o medidas")}
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("notes_placeholder", "Detalles sobre corte, largo de pierna, fit holgado...")}
                  className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none transition-colors"
                />
              </div>

              {/* Datos de Contacto */}
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-4">
                <h3 className="text-xs font-mono font-bold text-neutral-500 uppercase tracking-widest">
                  Datos de Contacto
                </h3>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                      {t("name_label", "Nombre completo")} <span className="text-[#FF5E00]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                      {t("email_label", "Correo electrónico")} <span className="text-[#FF5E00]">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                      {t("phone_label", "Teléfono (opcional)")}
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+34 ..."
                      className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800 text-sm focus:border-[#FF5E00] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Casillas Legales (RGPD y Desistimiento) */}
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-3 text-xs leading-relaxed">
                {/* Privacidad */}
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={consentPrivacy}
                    onChange={(e) => setConsentPrivacy(e.target.checked)}
                    className="mt-0.5 rounded border-neutral-300 text-[#FF5E00] focus:ring-[#FF5E00] cursor-pointer"
                  />
                  <span className="text-neutral-600 dark:text-neutral-400">
                    {t("privacy_consent", "He leído y acepto la")}{" "}
                    <Link href={`/${locale}/privacy`} target="_blank" className="underline hover:text-[#FF5E00]">
                      política de privacidad
                    </Link>{" "}
                    para la gestión de mi solicitud. Tus datos solo se usan para este trámite.
                  </span>
                </label>

                {/* Exclusión de desistimiento para encargos a medida */}
                {type === "custom_tailored" && (
                  <label className="flex items-start gap-3 cursor-pointer bg-neutral-50 dark:bg-neutral-800/40 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700/60">
                    <input
                      type="checkbox"
                      required
                      checked={consentDesistimiento}
                      onChange={(e) => setConsentDesistimiento(e.target.checked)}
                      className="mt-0.5 rounded border-neutral-300 text-[#FF5E00] focus:ring-[#FF5E00] cursor-pointer"
                    />
                    <span className="text-neutral-700 dark:text-neutral-300 text-[11px]">
                      <strong className="text-[#FF5E00]">[LEGAL: VERIFICAR CON ABOGADO]</strong>{" "}
                      {t(
                        "desistimiento_consent",
                        "Acepto expresamente que esta prenda se confeccionará bajo mis especificaciones personalizadas, quedando excluida del derecho de desistimiento de 14 días conforme al art. 103.c) del Real Decreto Legislativo 1/2007 (TRLGDCU)."
                      )}
                    </span>
                  </label>
                )}
              </div>

              {/* Botón de Envío */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-[#0A1128] hover:bg-gradient-to-r hover:from-[#FF5E00] hover:to-[#FFC000] text-white hover:text-black font-heading italic font-extrabold py-4 rounded-xl text-sm uppercase tracking-wider transition-all duration-300 shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4 text-current" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                      </svg>
                      {t("submitting", "Enviando solicitud...")}
                    </span>
                  ) : (
                    <span>{t("submit_btn", "Enviar Solicitud Sin Compromiso →")}</span>
                  )}
                </button>
                <p className="text-center text-[11px] text-neutral-400 mt-2">
                  La solicitud no genera cobro ni compromiso. El pago solo se efectuará tras aprobar el presupuesto.
                </p>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
