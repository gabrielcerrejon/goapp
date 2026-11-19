"use client";

import React, { useState } from "react";
import { useCurrency } from "@/contexts/CurrencyContext";
import { requestOrderReturn } from "@/services/orders";
import { useAuth } from "@/contexts/AuthContext";
import { useStoreConfig } from "@/hooks/useStoreConfig";
import { getReturnsPolicy } from "@/lib/settings/returnsPolicy";
import toast from "react-hot-toast";

const REASONS = [
  "Talla no adecuada o ajuste no esperado",
  "No me convence puesto / No era lo que esperaba",
  "Prenda con tara, defecto o daño de confección",
  "Artículo recibido incorrecto o paquete incompleto",
  "Cambio de opinión (Ejercicio del derecho legal de desistimiento)",
  "Otro motivo",
];

export default function WithdrawalModal({ order, isOpen, onClose, onWithdrawalSubmitted }) {
  const { formatCurrency } = useCurrency();
  const { user } = useAuth();
  const storeConfig = useStoreConfig();
  const config = storeConfig;

  const [selectedReason, setSelectedReason] = useState(REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [selectedItemIds, setSelectedItemIds] = useState(() =>
    Array.isArray(order?.items)
      ? order.items.filter((it) => !it.isCustom && !it.customOrder && !order.isCustomOrder).map((it, idx) => it.id || String(idx))
      : []
  );
  const [uploadedImages, setUploadedImages] = useState([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [completedReturn, setCompletedReturn] = useState(null);

  if (!isOpen || !order) return null;

  const hasSelectedItems = selectedItemIds.length > 0;

  const policy = getReturnsPolicy(config);
  const returnCostPolicy = policy.returnCostPolicy || "customer";
  const withdrawalDays = policy.withdrawalDays || 14;

  const orderItems = Array.isArray(order.items) ? order.items : [];

  const handleToggleItem = (itemId) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (uploadedImages.length + files.length > 5) {
      toast.error("Puedes adjuntar como máximo 5 fotografías.");
      return;
    }

    setIsUploadingImage(true);
    try {
      const token = await user?.getIdToken();
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          toast.error(`El archivo ${file.name} no es una imagen válida`);
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          toast.error(`La imagen ${file.name} supera el límite de 10MB`);
          continue;
        }

        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/user/upload", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Fallo al subir la imagen");
        }

        const data = await res.json();
        if (data.url) {
          setUploadedImages((prev) => [...prev, data.url]);
        }
      }
      toast.success("Foto(s) subida(s) correctamente");
    } catch (err) {
      console.error("Error subiendo foto de devolución:", err);
      toast.error(err.message || "Error al subir foto");
    } finally {
      setIsUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleRemoveImage = (indexToRemove) => {
    setUploadedImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (!hasSelectedItems) {
      setErrorMessage("Por favor, selecciona al menos una prenda para devolver.");
      toast.error("Debes seleccionar al menos una prenda para devolver");
      return;
    }

    setIsSubmitting(true);

    const finalReason = selectedReason === "Otro motivo" && customReason.trim()
      ? customReason.trim()
      : selectedReason;

    const itemsToReturn = orderItems.length > 0
      ? orderItems.filter((it, idx) => selectedItemIds.includes(it.id || String(idx)))
      : [];

    try {
      const res = await requestOrderReturn(
        order.id,
        {
          reason: finalReason,
          items: itemsToReturn,
          images: uploadedImages,
        },
        user
      );

      toast.success("Devolución iniciada y etiqueta generada correctamente.");
      setCompletedReturn(res.returnRequest || res);

      const updatedOrder = {
        ...order,
        id: order.id,
        status: order.status || 'delivered',
        shippingStatus: "en proceso de devolución",
        withdrawalRequested: true,
        withdrawalRequestedAt: new Date().toISOString(),
        returnStatus: "label_generated",
        returnId: res.returnId || res.returnRequest?.id,
        returnLabelUrl: res.labelUrl || res.returnRequest?.returnLabelUrl,
        returnTrackingNumber: res.trackingNumber || res.returnRequest?.returnTrackingNumber,
        returnTrackingUrl: res.returnRequest?.returnTrackingUrl || res.trackingUrl,
        returnDeadline: res.returnDeadline || res.returnRequest?.returnDeadline,
        returnCarrier: res.carrier || res.returnRequest?.carrier,
        returnParcelId: res.returnRequest?.returnParcelId,
      };

      if (typeof onWithdrawalSubmitted === "function") {
        onWithdrawalSubmitted(updatedOrder, res.returnRequest || null);
      }
      onClose();
    } catch (err) {
      console.error("Error al registrar solicitud de devolución:", err);
      setErrorMessage(err.message || "No fue posible registrar la devolución. Inténtalo de nuevo.");
      toast.error(err.message || "Error al tramitar la devolución");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDeadlineDate = (iso) => {
    if (!iso) return "5 días hábiles";
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
    } catch (_) {
      return "5 días hábiles";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-6 border-b border-neutral-100 flex items-start justify-between gap-4 bg-neutral-50/70">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-50 text-blue-900 text-[11px] font-bold uppercase tracking-wider border border-blue-200">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
              <span>Devolución Oficial · Condiciones y Prevención de Abusos</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-neutral-900">
              Devolver prendas del pedido #{order.userOrderNumber || order.orderNumber || order.id?.slice(-6)}
            </h2>
            <p className="text-xs text-neutral-500">
              Directiva UE 2023/2673 y Arts. 102 a 108 TRLGDCU · Plazo legal de {withdrawalDays} días naturales
            </p>
          </div>

          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-900 p-1.5 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* PANTALLA 2: ETIQUETA YA GENERADA */}
        {completedReturn ? (
          <div className="p-6 sm:p-8 space-y-6 overflow-y-auto flex-1 text-neutral-800">
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <span>Etiqueta Oficial Generada</span>
              </div>
              <h3 className="text-lg font-bold text-emerald-950">
                Tu devolución está en proceso
              </h3>
              <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                El estado de tu pedido ha pasado a <strong>«En proceso de devolución»</strong>. Tu etiqueta oficial de transporte ha sido emitida con destino a nuestro almacén central.
              </p>
            </div>

            {/* Aviso imperativo del plazo de 5 días hábiles */}
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5 text-xs text-amber-950">
              <p className="font-bold uppercase tracking-wider text-[11px] text-amber-900">
                Aviso obligatorio sobre el plazo de entrega:
              </p>
              <p className="leading-relaxed">
                Dispones de un plazo estricto de <strong>5 días hábiles</strong> (hasta el <strong>{formatDeadlineDate(completedReturn.returnDeadline)}</strong>) para depositar el paquete en el transportista. Si no se entrega en ese plazo, la posibilidad de devolución para este pedido se cerrará definitivamente y el pedido quedará cerrado como entregado.
              </p>
            </div>

            {/* Botón de descarga de la etiqueta */}
            <div className="p-5 rounded-2xl border border-neutral-200 bg-neutral-50 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                  Etiqueta de Transporte Oficial
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Transportista: <strong>{completedReturn.carrier || "Sendcloud"}</strong> {completedReturn.returnTrackingNumber ? `· Tracking: ${completedReturn.returnTrackingNumber}` : ""}
                </p>
              </div>

              {completedReturn.returnLabelUrl && (
                <a
                  href={completedReturn.returnLabelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto text-center px-6 py-3 rounded-xl bg-[#FF5E00] hover:bg-[#e05300] text-black font-extrabold text-xs transition-all shadow-xs"
                >
                  Descargar Etiqueta de Devolución (PDF)
                </a>
              )}
            </div>

            {/* Botón de cierre hacia la vista principal con el tutorial */}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold rounded-xl bg-neutral-900 hover:bg-black text-white transition-all shadow-xs cursor-pointer"
              >
                Ver Puntos de Entrega e Instrucciones
              </button>
            </div>
          </div>
        ) : (
          /* PANTALLA 1: AVISO LEGAL, CONDICIONES Y SELECCIÓN */
          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 text-neutral-800">
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                {errorMessage}
              </div>
            )}

            {/* AVISO DE CONDICIONES Y PREVENCIÓN DE ABUSOS */}
            <div className="p-4 sm:p-5 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-neutral-900" />
                <p className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
                  Condiciones de Devolución y Prevención de Abusos:
                </p>
              </div>

              <p className="text-neutral-700 leading-relaxed text-[12px]">
                De conformidad con lo especificado en la <strong>Política de Devoluciones</strong> de la tienda y regulado por la Directiva UE 2023/2673 y los Arts. 102 a 108 del TRLGDCU:
              </p>

              <ul className="list-disc pl-4 space-y-1.5 text-neutral-600">
                <li>
                  <strong>Estado de la prenda:</strong> Debe encontrarse sin usar ni lavar (salvo la mera comprobación de talla en seco), con todas sus etiquetas y precintos originales cosidos intactos, preferiblemente en su embalaje protector.
                </li>
                <li>
                  <strong>Inspección y prevención de abusos:</strong> Cada prenda devuelta será minuciosamente examinada a su recepción en el almacén central para garantizar su autenticidad y verificar la ausencia de daños o manipulaciones indebidas.
                </li>
                <li>
                  <strong>Sin cobro por adelantado:</strong> No necesitas realizar ningún pago con tarjeta en este momento. Los costes de transporte del retorno (si aplican conforme a la configuración de la tienda) se deducirán directamente de la liquidación del reembolso final.
                </li>
                <li>
                  <strong>Plazo estricto de 5 días hábiles:</strong> Al aceptar y generar la etiqueta en este paso, dispondrás de un plazo improrrogable de <strong>5 días hábiles</strong> para depositar el paquete en el transportista. Si no se entrega dentro de ese plazo, la opción de devolución se cerrará definitivamente y el pedido quedará como entregado.
                </li>
              </ul>
            </div>

            {/* Selección de prendas */}
            {orderItems.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-neutral-900 uppercase tracking-wider">
                    Selecciona las prendas que deseas devolver: <span className="text-rose-500">*</span>
                  </label>
                  <span className={`text-[11px] font-semibold ${!hasSelectedItems ? "text-rose-600 font-bold" : "text-neutral-500"}`}>
                    {selectedItemIds.length} seleccionada{selectedItemIds.length === 1 ? "" : "s"}
                  </span>
                </div>

                {!hasSelectedItems && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                    <span>⚠️</span>
                    <span>Debes marcar al menos una prenda para poder generar la etiqueta.</span>
                  </div>
                )}
                <div className="space-y-2">
                  {orderItems.map((item, idx) => {
                    const itemId = item.id || String(idx);
                    const isChecked = selectedItemIds.includes(itemId);
                    const isCustom = item.isCustom || item.customOrder || order.isCustomOrder;

                    return (
                      <div
                        key={itemId}
                        onClick={() => !isCustom && handleToggleItem(itemId)}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                          isCustom
                            ? "opacity-50 bg-neutral-100 border-neutral-200 cursor-not-allowed"
                            : isChecked
                            ? "bg-blue-50/60 border-blue-400"
                            : "bg-white border-neutral-200 hover:border-neutral-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isCustom}
                          checked={isChecked && !isCustom}
                          onChange={() => {}}
                          className="w-4 h-4 text-blue-600 rounded-sm cursor-pointer"
                        />
                        <div className="flex-1 text-xs">
                          <p className="font-bold text-neutral-900">{item.name || item.title || "Prenda"}</p>
                          <p className="text-neutral-500">
                            {item.size ? `Talla: ${item.size} · ` : ""}
                            {item.quantity ? `Cant: ${item.quantity} · ` : ""}
                            {formatCurrency(item.price || 0)}
                          </p>
                          {isCustom && (
                            <span className="text-[10px] font-bold text-amber-700 block mt-0.5">
                              Prenda por encargo excluida del desistimiento (Art. 103.c TRLGDCU)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Motivo de devolución */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-900 uppercase tracking-wider">
                Motivo principal de la devolución:
              </label>
              <select
                value={selectedReason}
                onChange={(e) => setSelectedReason(e.target.value)}
                className="w-full text-xs sm:text-sm p-3 rounded-xl border border-neutral-300 bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              {selectedReason === "Otro motivo" && (
                <textarea
                  rows={2}
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="Por favor, describe detalladamente el motivo..."
                  className="w-full text-xs sm:text-sm p-3 rounded-xl border border-neutral-300 focus:outline-none focus:ring-2 focus:ring-neutral-900 mt-2"
                  required
                />
              )}
            </div>

            {/* Subida opcional de fotos */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-neutral-900 uppercase tracking-wider">
                  Fotos de la prenda (Opcional, máx. 5 fotos)
                </label>
                <span className="text-[11px] text-neutral-500">{uploadedImages.length}/5</span>
              </div>
              <p className="text-[11px] text-neutral-500">
                Permite verificar el estado original de la prenda antes del envío.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {uploadedImages.map((imgUrl, idx) => (
                  <div key={idx} className="relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-300 group">
                    <img src={imgUrl} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-xs font-bold"
                    >
                      ✕
                    </button>
                  </div>
                ))}

                {uploadedImages.length < 5 && (
                  <label className="w-16 h-16 rounded-lg border-2 border-dashed border-neutral-300 hover:border-neutral-500 flex flex-col items-center justify-center text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer bg-neutral-50">
                    <span className="text-xl leading-none">+</span>
                    <span className="text-[9px] font-bold uppercase mt-1">Subir</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={isUploadingImage}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              {isUploadingImage && <p className="text-[11px] text-blue-600 font-medium">Subiendo imagen...</p>}
            </div>

            {/* Aviso de Modo Prueba (Unstamped Post) si está activo en la configuración */}
            {Boolean(storeConfig?.enableUnstampedShipping) && (
              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                <span className="text-base leading-none">🧪</span>
                <div className="space-y-0.5">
                  <p className="font-bold">Modo Prueba Sendcloud Activo</p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    La etiqueta oficial de devolución se emitirá mediante <strong>Unstamped post (Carta no franqueada)</strong> sin requerir saldo ni tarjeta de facturación en Sendcloud.
                  </p>
                </div>
              </div>
            )}

            {/* Botones de acción: Cancelar o Aceptar y Generar Etiqueta */}
            <div className="pt-3 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-neutral-100">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold rounded-xl text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isUploadingImage || !hasSelectedItems}
                className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold rounded-xl bg-neutral-900 hover:bg-black text-white transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-neutral-900"
                title={!hasSelectedItems ? "Debes marcar al menos una prenda para poder generar la etiqueta" : "Aceptar y generar etiqueta"}
              >
                {isSubmitting ? "Generando etiqueta..." : "Aceptar Condiciones y Generar Etiqueta"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
