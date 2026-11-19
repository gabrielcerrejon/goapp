"use client";

import Link from "next/link";
import { updateAdminOrderStatus } from "@/services/orders";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import {
  hasSendcloudTakenControl,
  isOrderInReturn,
  canAdminCancelOrder,
  isProcessedWithOtherSendcloudApi,
} from "@/services/shipping";
import toast from "react-hot-toast";

const LOGISTICS_ORDER = {
  pending: 0,
  processing: 1,
  shipped: 2,
  in_transit: 3,
  delivered: 4,
};

export default function ChangeOrderStatus({ order, onStatusUpdated }) {
  const { user } = useAuth();
  const { locale = 'es' } = useI18n();

  const currentVal = (() => {
    const s = String(order?.status || '').toLowerCase();
    if (s === 'shipped' || s === 'enviado') return 'shipped';
    if (s === 'in_transit' || s === 'en_transito' || s === 'en_camino') return 'in_transit';
    if (s === 'delivered' || s === 'entregado') return 'delivered';
    if (s === 'cancelled' || s === 'cancelado' || s === 'canceled') return 'cancelled';
    return 'processing';
  })();

  const isCanceled = currentVal === 'cancelled' || String(order?.status || '').toLowerCase().includes('cancel');

  const handleChangeStatus = async (newStatus) => {
    if (!newStatus || !order?.id || isCanceled) return;

    if (newStatus === 'cancelled') {
      const confirmed = window.confirm(
        `¿Deseas solicitar la cancelación y el reembolso íntegro en Stripe para el pedido #${order.id}?\n\nEl estado cambiará formalmente a cancelado en cuanto Stripe confirme el reembolso.`
      );
      if (!confirmed) return;
    }

    try {
      await toast.promise(
        updateAdminOrderStatus(order.id, newStatus, user),
        {
          loading: "Actualizando estado...",
          success: "Estado del pedido actualizado",
          error: (err) => err?.message || "Error al actualizar el estado",
        }
      );
      if (typeof onStatusUpdated === 'function') {
        onStatusUpdated(newStatus);
      }
    } catch (error) {
      console.error('Error changing order status:', error);
    }
  };

  const currentRank = LOGISTICS_ORDER[currentVal] || 1;

  if (isCanceled) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rose-300 rounded-lg bg-rose-50 text-xs sm:text-sm font-semibold text-rose-800 shadow-xs cursor-not-allowed" title="Pedido cancelado: inmutable en todas las capas">
        <span>🔒</span>
        <span>Cancelado (Inmutable)</span>
      </div>
    );
  }

  if (isOrderInReturn(order)) {
    return (
      <div className="flex flex-col items-start gap-1">
        {isProcessedWithOtherSendcloudApi(order) && (
          <span className="text-[10px] text-gray-500 font-mono italic">
            (procesado con otra api de sendcloud)
          </span>
        )}
        <div className="inline-flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs sm:text-sm font-semibold shadow-xs ${
            isProcessedWithOtherSendcloudApi(order)
              ? "bg-gray-100 text-gray-600 border-gray-300"
              : "bg-amber-50 text-amber-900 border-amber-300"
          }`}>
            <span>↩️</span>
            <span>En proceso de devolución</span>
          </span>
          <Link
            href={`/${locale}/admin/returns?orderId=${order.id}`}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 text-xs sm:text-sm font-semibold text-gray-800 shadow-xs"
          >
            Ver en Devoluciones ↗
          </Link>
        </div>
      </div>
    );
  }

  if (hasSendcloudTakenControl(order)) {
    return (
      <div className="flex flex-col items-start gap-0.5">
        {isProcessedWithOtherSendcloudApi(order) && (
          <span className="text-[10px] text-gray-500 font-mono italic">
            (procesado con otra api de sendcloud)
          </span>
        )}
        <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs sm:text-sm font-semibold shadow-xs ${
          isProcessedWithOtherSendcloudApi(order)
            ? "bg-gray-100 text-gray-600 border-gray-300"
            : "bg-amber-50 text-amber-900 border-amber-300"
        }`} title="El paquete ha sido recogido por Sendcloud: el estado solo lo actualiza el webhook logístico">
          <span>📦</span>
          <span>En manos de Sendcloud (Automático)</span>
        </div>
      </div>
    );
  }

  return (
    <select
      value={currentVal}
      onChange={(e) => handleChangeStatus(e.target.value)}
      name="change-order-status"
      id="change-order-status"
      disabled={isCanceled}
      className="px-3 py-1.5 border border-gray-300 rounded-lg bg-white text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none focus:ring-1 focus:ring-black cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
    >
      <option value="processing">Confirmado / Por enviar</option>
      {canAdminCancelOrder(order) && (
        <option value="cancelled">Cancelar y reembolsar</option>
      )}
    </select>
  );
}
