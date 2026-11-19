"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import useStoreConfig from "@/hooks/useStoreConfig";
import { useCurrency } from "@/contexts/CurrencyContext";
import { subscribeUserCancellationAlerts, acknowledgeCancellationAlert } from "@/services/orders";

export default function LogisticsErrorAlertModal() {
  const { user } = useAuth();
  const storeConfig = useStoreConfig();
  const { formatCurrency } = useCurrency();
  const [alerts, setAlerts] = useState([]);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setAlerts([]);
      return;
    }

    let isMounted = true;
    const unsub = subscribeUserCancellationAlerts(user.uid, (data) => {
      if (isMounted) {
        setAlerts(data || []);
      }
    });

    return () => {
      isMounted = false;
      if (typeof unsub === 'function') {
        try {
          unsub();
        } catch (err) {
          console.warn('[LogisticsErrorAlertModal] Safe unsubscribe notice:', err?.message);
        }
      }
    };
  }, [user?.uid]);

  if (!alerts || alerts.length === 0) return null;

  const activeAlert = alerts[0];
  const contactPhone = storeConfig?.contactPhone || "+34 910 000 000";
  const cleanPhoneForTel = contactPhone.replace(/\s+/g, '');

  const handleClose = async () => {
    setIsClosing(true);
    try {
      await acknowledgeCancellationAlert(user?.uid, activeAlert.orderId);
      setAlerts((prev) => prev.filter((a) => a.orderId !== activeAlert.orderId));
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div 
        className={`bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-neutral-200 text-left space-y-5 transition-all transform ${
          isClosing ? "scale-95 opacity-0" : "scale-100 opacity-100"
        }`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="logistics-alert-title"
      >
        {/* Cabecera visual con badge de alerta logistica */}
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold tracking-wide uppercase">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span>Incidencia Logística Inesperada</span>
          </div>

          <span className="text-xs font-mono text-neutral-400">
            {activeAlert.orderNumber ? `#${activeAlert.orderNumber}` : `#${activeAlert.orderId}`}
          </span>
        </div>

        {/* Título */}
        <div>
          <h2 id="logistics-alert-title" className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight leading-snug">
            Aviso importante sobre tu pedido #{activeAlert.orderNumber || activeAlert.orderId}
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-neutral-600 leading-relaxed">
            Ha ocurrido un <strong>error logístico inesperado</strong> durante la tramitación o distribución de tu pedido y lamentamos comunicarte que no ha sido posible proceder con la entrega del envío.
          </p>
        </div>

        {/* Bloque de disculpas y confirmación del reembolso de Stripe */}
        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/90 text-xs sm:text-sm text-emerald-950 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-emerald-900">
            <span className="text-base">💳</span>
            <span>Reembolso automático procesado en Stripe</span>
          </div>
          <p className="text-xs text-emerald-800 leading-relaxed">
            Te pedimos sinceras disculpas por todas las molestias causadas. Hemos procedido a <strong>devolverte automáticamente el importe total de tu compra</strong>
            {activeAlert.totalRefunded ? ` (${formatCurrency(activeAlert.totalRefunded)})` : ''} al método de pago original con el que realizaste la compra.
          </p>
          <p className="text-[11px] text-emerald-700 font-mono pt-1">
            {activeAlert.refundId && activeAlert.refundId !== 'simulated_refund' && (
              <span>ID Reembolso Stripe: {activeAlert.refundId}</span>
            )}
          </p>
        </div>

        {/* Bloque destacado de atención al cliente */}
        <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
          <p className="text-xs text-neutral-700 leading-relaxed">
            Si experimentas cualquier error con el reintegro o necesitas cualquier aclaración, por favor llama directamente a nuestro <strong>teléfono de atención al cliente</strong>:
          </p>
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-base font-extrabold text-neutral-900 font-mono">
              <span>📞</span>
              <span>{contactPhone}</span>
            </div>

            <a
              href={`tel:${cleanPhoneForTel}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
            >
              <span>Llamar ahora</span>
              <span>↗</span>
            </a>
          </div>
        </div>

        {/* Botón de confirmación / cierre */}
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            disabled={isClosing}
            className="w-full py-3.5 px-4 bg-neutral-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer text-center"
          >
            Entendido, cerrar aviso
          </button>
        </div>
      </div>
    </div>
  );
}
