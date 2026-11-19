"use client";

import React, { useState } from "react";
import { useCurrency } from "@/contexts/CurrencyContext";
import { cancelUserOrder } from "@/services/orders";
import { useAuth } from "@/contexts/AuthContext";
import { hasSendcloudTakenControl } from "@/lib/shipping/trackingUrl";
import toast from "react-hot-toast";

const STRIPE_REASONS = [
  {
    id: "requested_by_customer",
    label: "Cambio de opinión / Ya no necesito el pedido",
    description: "Motivo estándar reconocido por Stripe para cancelaciones voluntarias del comprador.",
    badge: "Solicitud del cliente",
  },
  {
    id: "duplicate",
    label: "Pedido duplicado / Error al tramitar la compra",
    description: "Se procesó el pedido más de una vez por error involuntario.",
    badge: "Duplicado",
  },
  {
    id: "fraudulent",
    label: "Sospecha de fraude / Cargo no reconocido",
    description: "Transacción no autorizada o sospecha de acceso indebido a la cuenta.",
    badge: "Seguridad",
  },
  {
    id: "other",
    label: "Otro motivo justificado",
    description: "Cualquier otra circunstancia imprevista que impida continuar con el pedido.",
    badge: "Personalizado",
  },
];

export default function CancelOrderModal({ order, isOpen, onClose, onOrderCancelled }) {
  const { formatCurrency } = useCurrency();
  const { user } = useAuth();

  const [selectedReason, setSelectedReason] = useState("requested_by_customer");
  const [justification, setJustification] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (!isOpen || !order) return null;

  const totalRefundAmount = order.totalRefunded || order.total || 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (hasSendcloudTakenControl(order)) {
      setErrorMessage("El pedido ya ha sido entregado al transportista y se encuentra en camino. Ya no es posible cancelarlo. Podrás tramitar su devolución una vez lo hayas recibido.");
      return;
    }

    const cleanJustification = justification.trim();

    setIsSubmitting(true);
    try {
      const res = await cancelUserOrder(
        order.id,
        {
          reason: selectedReason,
          justification: cleanJustification,
        },
        user
      );

      toast.success("Pedido cancelado con éxito. Se ha ordenado el reembolso en Stripe.");
      if (typeof onOrderCancelled === "function") {
        onOrderCancelled(res.order || {
          ...order,
          status: "cancelled",
          shippingStatus: "cancelled",
          cancellationReason: selectedReason,
          cancellationJustification: cleanJustification,
          refundStatus: res.refundInfo?.refunded ? "succeeded" : "succeeded",
        });
      }
      onClose();
    } catch (err) {
      console.error("Error al cancelar pedido:", err);
      setErrorMessage(err.message || "No fue posible procesar la cancelación. Inténtalo de nuevo.");
      toast.error(err.message || "Error al cancelar pedido");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-6 border-b border-neutral-100 flex items-start justify-between gap-4 bg-neutral-50/50">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 text-[11px] font-bold uppercase tracking-wider border border-rose-200">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
              <span>Cancelación y Reembolso Stripe</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-neutral-900">
              Cancelar pedido #{order.userOrderNumber || order.orderNumber || order.id?.slice(-6)}
            </h2>
            <p className="text-xs text-neutral-500">
              Para tramitar la cancelación y la orden de reembolso en Stripe, responde a las siguientes preguntas:
            </p>
          </div>

          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 text-neutral-400 hover:text-neutral-900 rounded-full hover:bg-neutral-100 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <span className="text-sm">⚠️</span>
              <p>{errorMessage}</p>
            </div>
          )}

          {/* Pregunta 1: Motivo reconocido por Stripe */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-neutral-800 uppercase tracking-wider">
              1. ¿Cuál es el motivo principal de la cancelación? <span className="text-rose-500">*</span>
            </label>
            <div className="space-y-2">
              {STRIPE_REASONS.map((r) => {
                const isSelected = selectedReason === r.id;
                return (
                  <label
                    key={r.id}
                    onClick={() => setSelectedReason(r.id)}
                    className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      isSelected
                        ? "border-neutral-900 bg-neutral-900/5 shadow-xs"
                        : "border-neutral-200 hover:border-neutral-300 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="cancellationReason"
                      value={r.id}
                      checked={isSelected}
                      onChange={() => setSelectedReason(r.id)}
                      className="mt-1 text-neutral-900 focus:ring-black"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-neutral-900">{r.label}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-medium">
                          {r.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                        {r.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Pregunta 2: Observaciones o comentarios (Opcional conforme a ley de consumidores) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="cancellationJustification" className="block text-xs font-bold text-neutral-800 uppercase tracking-wider">
                2. Observaciones o motivo (Opcional)
              </label>
              <span className="text-[11px] text-neutral-400 font-mono">
                Art. 102 TRLGDCU: sin justificación obligatoria
              </span>
            </div>
            <textarea
              id="cancellationJustification"
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Si lo deseas, indica el motivo para ayudarnos a mejorar (opcional)..."
              className="w-full text-xs sm:text-sm p-3.5 rounded-2xl border border-neutral-300 focus:outline-none focus:ring-2 focus:ring-neutral-900 transition-all placeholder:text-neutral-400"
            />
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              El desistimiento no exige justificación. Esta información es puramente voluntaria.
            </p>
          </div>

          {/* Resumen del Reembolso Automático */}
          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-950 space-y-2">
            <div className="flex items-center justify-between font-bold text-emerald-900">
              <span className="flex items-center gap-1.5">
                <span>💳</span>
                <span>Reembolso íntegro con Stripe</span>
              </span>
              <span className="text-sm font-black">{formatCurrency(totalRefundAmount)}</span>
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              Al confirmar, el sistema de Stripe reintegrará automáticamente el 100% del importe al método de pago original con el que realizaste el pedido.
            </p>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold rounded-xl text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              Mantener pedido
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer active:scale-95"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Procesando reembolso...</span>
                </>
              ) : (
                <span>Confirmar cancelación y reembolso</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
