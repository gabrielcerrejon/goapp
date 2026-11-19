"use client";
import { useState } from "react";
import Link from "next/link";
import EmptyState from "@/components/shared/EmptyState";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import {
  hasSendcloudTakenControl,
  canAdminCancelOrder,
  isOrderInReturn,
  isProcessedWithOtherSendcloudApi,
} from "@/lib/shipping/trackingUrl";
import { isOrderConfirmedWithLabel } from "@/services/orders";

export function isOrderRefunded(order) {
  if (!order) return false;
  const s = String(order?.status || '').toLowerCase().trim();
  const ps = String(order?.paymentStatus || order?.payment?.status || '').toLowerCase().trim();
  const stripePs = String(order?.stripePaymentStatus || '').toLowerCase().trim();
  const refStatus = String(order?.refundStatus || '').toLowerCase().trim();
  const syncBadge = String(order?.syncBadge || '').toUpperCase().trim();

  return (
    s === 'refunded' ||
    s === 'reembolsado' ||
    s === 'reembolsados' ||
    ps === 'refunded' ||
    stripePs === 'refunded' ||
    refStatus === 'succeeded' ||
    syncBadge === 'REFUNDED' ||
    order?.isLocked === true ||
    order?.locked === true ||
    order?.cannotBeModified === true ||
    (typeof order?.refundAmount === 'number' && order.refundAmount > 0) ||
    (typeof order?.refundedAmount === 'number' && order.refundedAmount > 0) ||
    (typeof order?.refundedCents === 'number' && order.refundedCents > 0)
  );
}

export function getOrderStatusKey(order) {
  if (isOrderRefunded(order)) {
    return 'refunded';
  }
  const s = String(order?.status || '').toLowerCase();
  const sh = String(order?.shippingStatus || '').toLowerCase();
  const ps = String(order?.payment?.status || '').toLowerCase();
  const reason = String(order?.cancellationReason || '').toLowerCase();
  if (
    s.includes('cancel') ||
    s === 'canceled' ||
    s === 'cancelled' ||
    s === 'cancelado' ||
    s === 'stock_reservation_failed' ||
    s === 'payment_failed' ||
    sh.includes('cancel') ||
    ps === 'canceled' ||
    order?.stockRestored === true ||
    Boolean(reason)
  ) {
    return 'cancelled';
  }
  if (isOrderInReturn(order) || sh === 'en proceso de devolución' || sh === 'en proceso de devolucion') return 'en proceso de devolución';
  if (sh === 'entregado al repartidor' || sh === 'entregado_al_repartidor') return 'entregado al repartidor';
  if (s === 'delivered' || s === 'entregado' || s === 'entregados' || sh === 'delivered' || sh === 'entregado') return 'delivered';
  if (s === 'in_transit' || s === 'en_transito' || s === 'en_camino' || sh === 'in_transit' || sh === 'en tránsito' || sh === 'en_transito') return 'in_transit';
  if (s === 'shipped' || s === 'enviado' || s === 'enviados') return 'shipped';
  if (s === 'pending_payment' || s === 'pending') return 'pending_payment';
  return 'processing';
}

export function resolveOrderDate(dateVal, fallback = 'Reciente') {
  if (!dateVal) return fallback;
  if (typeof dateVal === 'object' && dateVal !== null) {
    if (typeof dateVal.toDate === 'function') {
      const d = dateVal.toDate();
      return !isNaN(d.getTime()) ? d.toLocaleDateString() : fallback;
    }
    if (typeof dateVal.toMillis === 'function') {
      const d = new Date(dateVal.toMillis());
      return !isNaN(d.getTime()) ? d.toLocaleDateString() : fallback;
    }
    const sec = dateVal.seconds ?? dateVal._seconds ?? dateVal.createdAt?.seconds ?? dateVal.createdAt?._seconds ?? dateVal.paidAt?.seconds ?? dateVal.paidAt?._seconds;
    if (typeof sec === 'number') {
      const d = new Date(sec * 1000);
      return !isNaN(d.getTime()) ? d.toLocaleDateString() : fallback;
    }
  }
  if (typeof dateVal === 'number') {
    const d = new Date(dateVal);
    return !isNaN(d.getTime()) ? d.toLocaleDateString() : fallback;
  }
  const d = new Date(dateVal);
  return !isNaN(d.getTime()) ? d.toLocaleDateString() : fallback;
}

function renderStatusBadge(status, order = null) {
  const isOtherApi = isProcessedWithOtherSendcloudApi(order);
  const s = String(status || '').toLowerCase();

  if (isOtherApi) {
    const label =
      (s === 'refunded' || s === 'reembolsado' || s === 'reembolsados') ? 'Reembolsado' :
      (s.includes('cancel') || s === 'canceled' || s === 'cancelled' || s === 'cancelado') ? 'Cancelado' :
      (s === 'en proceso de devolución' || s === 'en proceso de devolucion') ? 'En proceso de devolución' :
      (s === 'delivered' || s === 'entregado' || s === 'entregados') ? 'Entregado' :
      (s === 'entregado al repartidor' || s === 'entregado_al_repartidor') ? 'Entregado al repartidor' :
      (s === 'in_transit' || s === 'en_transito' || s === 'en_camino') ? 'En tránsito' :
      (s === 'shipped' || s === 'enviado' || s === 'enviados') ? 'Enviado' :
      (s === 'processing' || s === 'por_enviar' || s === 'en_proceso' || s === 'en_preparacion') ? 'Por enviar' :
      (s === 'paid' || s === 'pagado') ? 'Por enviar (Pagado)' :
      (s === 'pending_payment' || s === 'pending') ? 'Pendiente Pago' :
      (status || 'Desconocido');

    return (
      <div className="flex flex-col items-start gap-0.5">
        <span className="text-[10px] text-slate-400 font-mono italic leading-none">
          (procesado con otra api de sendcloud)
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          {label}
        </span>
      </div>
    );
  }
  if (s === 'refunded' || s === 'reembolsado' || s === 'reembolsados') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
        Reembolsado
      </span>
    );
  }
  if (s.includes('cancel') || s === 'canceled' || s === 'cancelled' || s === 'cancelado') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
        Cancelado
      </span>
    );
  }
  if (s === 'delivered' || s === 'entregado' || s === 'entregados') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        Entregado
      </span>
    );
  }
  if (s === 'entregado al repartidor' || s === 'entregado_al_repartidor') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
        Entregado al repartidor
      </span>
    );
  }
  if (s === 'en proceso de devolución' || s === 'en proceso de devolucion') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        En proceso de devolución
      </span>
    );
  }
  if (s === 'in_transit' || s === 'en_transito' || s === 'en_camino') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        En tránsito
      </span>
    );
  }
  if (s === 'shipped' || s === 'enviado' || s === 'enviados') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
        Enviado
      </span>
    );
  }
  if (s === 'processing' || s === 'por_enviar' || s === 'en_proceso' || s === 'en_preparacion') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
        Por enviar
      </span>
    );
  }
  if (s === 'paid' || s === 'pagado') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        Por enviar (Pagado)
      </span>
    );
  }
  if (s === 'pending_payment' || s === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        Pendiente Pago
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
      {status || 'Desconocido'}
    </span>
  );
}

export default function OrderTable({ orders, onViewDetail, onDeleteOrder, onUpdateStatus }) {
  const { formatCurrency } = useCurrency();
  const { locale = 'es' } = useI18n();
  const [filter, setFilter] = useState("all"); // 'all' | 'por_enviar' | 'enviados' | 'en_transito' | 'entregados' | 'cancelados'

  const confirmedWithLabelOrders = (orders || []).filter(isOrderConfirmedWithLabel);

  if (confirmedWithLabelOrders.length === 0) return <EmptyState title="No hay pedidos registrados" />;

  const isPorEnviar = (order) => {
    const key = getOrderStatusKey(order);
    return key === 'processing';
  };
  const isEnviados = (order) => {
    const key = getOrderStatusKey(order);
    return key === 'shipped';
  };
  const isEnTransito = (order) => {
    const key = getOrderStatusKey(order);
    return key === 'in_transit';
  };
  const isEntregados = (order) => {
    const key = getOrderStatusKey(order);
    return key === 'delivered';
  };
  const isReembolsados = (order) => {
    const key = getOrderStatusKey(order);
    return key === 'refunded';
  };
  const isCancelados = (order) => {
    const key = getOrderStatusKey(order);
    return key === 'cancelled';
  };

  const filteredOrders = confirmedWithLabelOrders.filter((order) => {
    if (filter === "all") return true;
    if (filter === "por_enviar") return isPorEnviar(order);
    if (filter === "enviados") return isEnviados(order);
    if (filter === "en_transito") return isEnTransito(order);
    if (filter === "entregados") return isEntregados(order);
    if (filter === "reembolsados") return isReembolsados(order);
    if (filter === "cancelados") return isCancelados(order);
    return true;
  });

  const buildOrderInfoItems = (order) => {
    const items = [
      { label: "Order ID", value: order.id, mono: true },
      { label: "Pedido cliente", value: `#${order.userOrderNumber || 1}`, mono: true },
    ];
    if (order.isStripeOrphan) {
      items.push({ label: "Sincronización Stripe", value: "Pago sin pedido en Firestore", tone: "warn" });
    } else if (order.syncBadge === "LOCAL_WITHOUT_STRIPE") {
      items.push({ label: "Sincronización Stripe", value: "Sin cobro en Stripe", tone: "error" });
    } else if (order.stripePaymentIntentId) {
      items.push({ label: "Stripe OK", value: order.stripePaymentIntentId, mono: true, tone: "ok" });
    }
    if (order.sendcloud_parcel_id || order.parcelId) {
      items.push({
        label: isProcessedWithOtherSendcloudApi(order) ? "Sendcloud (Otra API)" : "Sendcloud Parcel ID",
        value: String(order.sendcloud_parcel_id || order.parcelId),
        mono: true,
        tone: isProcessedWithOtherSendcloudApi(order) ? "warn" : "ok",
      });
    }
    if (order.invoiceData?.required) {
      items.push({
        label: "Factura solicitada",
        value: `${order.invoiceData.legalName || ""} (${order.invoiceData.taxId || "NIF"})`.trim(),
      });
    }
    if (order.discountCode) {
      items.push({ label: "Cupón", value: order.discountCode, mono: true });
    }
    return items;
  };

  const getOrderInfoTone = (order) => {
    if (order.syncBadge === "LOCAL_WITHOUT_STRIPE") return "error";
    if (order.isStripeOrphan || isProcessedWithOtherSendcloudApi(order)) return "warn";
    if (order.stripePaymentIntentId) return "ok";
    return "neutral";
  };

  const tabs = [
    { key: "all", label: "Todos", count: confirmedWithLabelOrders.length },
    { key: "por_enviar", label: "Por enviar", count: confirmedWithLabelOrders.filter(isPorEnviar).length },
    { key: "enviados", label: "Enviados", count: confirmedWithLabelOrders.filter(isEnviados).length },
    { key: "en_transito", label: "En tránsito", count: confirmedWithLabelOrders.filter(isEnTransito).length },
    { key: "entregados", label: "Entregados", count: confirmedWithLabelOrders.filter(isEntregados).length },
    { key: "reembolsados", label: "Reembolsados", count: confirmedWithLabelOrders.filter(isReembolsados).length },
    { key: "cancelados", label: "Cancelados", count: confirmedWithLabelOrders.filter(isCancelados).length },
  ];

  return (
    <div className="w-full space-y-1">
      {/* Tabs editoriales por estado de pedidos */}
      <div className="flex items-center gap-5 overflow-x-auto px-4 pt-3 border-b border-black/[0.06] text-xs scrollbar-none">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`pb-2.5 border-b-2 transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer ${
              filter === tab.key
                ? "border-slate-950 text-slate-950 font-bold"
                : "border-transparent text-slate-400 hover:text-slate-900 font-medium"
            }`}
          >
            <span>{tab.label}</span>
            <span className="text-[10px] font-mono opacity-70">
              ({tab.count})
            </span>
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 font-medium">
          No hay pedidos en la sección seleccionada.
        </div>
      ) : (
        <>
          {/* VISTA MÓVIL (md:hidden): Tarjetas táctiles y limpias sin scroll horizontal */}
          <div className="md:hidden divide-y divide-slate-200/50 bg-transparent">
            {filteredOrders.map((order) => {
              const customerName = order.shippingAddress?.firstName 
                ? `${order.shippingAddress.firstName} ${order.shippingAddress.lastName || ''}`.trim() 
                : (order.uid || 'Cliente');
              const dateStr = resolveOrderDate(order.createdAt || order.paidAt);

              return (
                <div key={order.id} className="p-4 space-y-2.5 hover:bg-white/40 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-slate-900 font-mono truncate max-w-[140px]">
                        #{order.id}
                      </span>
                      <AdminInfoButton
                        size="xs"
                        title={`Pedido #${order.userOrderNumber || 1}`}
                        statusTone={getOrderInfoTone(order)}
                        items={buildOrderInfoItems(order)}
                        align="left"
                        ariaLabel="Ver detalles técnicos de sincronización y facturación"
                      />
                    </div>
                    {renderStatusBadge(getOrderStatusKey(order) === 'refunded' ? 'refunded' : getOrderStatusKey(order) === 'cancelled' ? 'cancelled' : order.status, order)}
                  </div>

                  <div className="flex items-baseline justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700 truncate max-w-[180px]">{customerName}</span>
                    <span className="shrink-0 text-slate-400">{dateStr}</span>
                  </div>

                  {/* Selector rápido de estado en móvil */}
                  {onUpdateStatus && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-medium text-slate-500">Estado:</span>
                      {getOrderStatusKey(order) === 'refunded' ? (
                        <span className="text-xs font-bold text-purple-700 bg-purple-50/15 border border-purple-300/60 px-2.5 py-0.5 rounded-full cursor-default" title="Pedido reembolsado en Stripe">
                          ↩️ Reembolsado
                        </span>
                      ) : getOrderStatusKey(order) === 'cancelled' ? (
                        <span className="text-xs font-bold text-rose-700 bg-rose-50/15 border border-rose-300/60 px-2.5 py-0.5 rounded-full cursor-not-allowed" title="Pedido cancelado: inmutable">
                          🔒 Inmutable
                        </span>
                      ) : isOrderInReturn(order) ? (
                        <div className="flex flex-col items-end gap-1">
                          {isProcessedWithOtherSendcloudApi(order) && (
                            <span className="text-[10px] text-slate-500 font-mono italic">
                              (procesado con otra api de sendcloud)
                            </span>
                          )}
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              isProcessedWithOtherSendcloudApi(order)
                                ? "bg-white/75 text-slate-600 border border-slate-300/80"
                                : "bg-amber-50/15 text-amber-900 border border-amber-300/70"
                            }`}>
                              ↩️ En proceso de devolución
                            </span>
                            <Link
                              href={`/${locale}/admin/returns?orderId=${order.id}`}
                              className="text-[11px] font-bold text-slate-800 bg-white/80 hover:bg-white border border-white/90 px-2.5 py-0.5 rounded-full shadow-2xs"
                            >
                              Ver en Devoluciones ↗
                            </Link>
                          </div>
                        </div>
                      ) : hasSendcloudTakenControl(order) ? (
                        <div className="flex flex-col items-end gap-0.5">
                          {isProcessedWithOtherSendcloudApi(order) && (
                            <span className="text-[10px] text-slate-500 font-mono italic">
                              (procesado con otra api de sendcloud)
                            </span>
                          )}
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full cursor-default ${
                            isProcessedWithOtherSendcloudApi(order)
                              ? "bg-white/75 text-slate-600 border border-slate-300/80"
                              : "bg-amber-50/15 text-amber-800 border border-amber-300/70"
                          }`} title="En manos de Sendcloud: los estados de envío solo se actualizan automáticamente por webhook">
                            📦 En manos de Sendcloud
                          </span>
                        </div>
                      ) : (
                        <select
                          value={getOrderStatusKey(order)}
                          onChange={(e) => onUpdateStatus(order.id, e.target.value)}
                          className="text-xs bg-white/80 border border-white/90 rounded-full px-3 py-1 text-slate-800 font-bold focus:outline-none ring-1 ring-black/[0.05] cursor-pointer shadow-2xs"
                        >
                          <option value="processing">Confirmado / Por enviar</option>
                          {canAdminCancelOrder(order) && (
                            <option value="cancelled">Cancelar y reembolsar</option>
                          )}
                        </select>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-white/60">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Total</span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base font-extrabold text-slate-900">{order.total !== null && order.total !== undefined ? formatCurrency(order.total) : '—'}</span>
                        {getOrderStatusKey(order) === 'refunded' && (
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-50/15 px-2 py-0.5 rounded-full border border-purple-300/60">
                            Reembolsado
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {(order.sendcloud_parcel_id || order.parcelId || order.shippingLabelUrl) && (
                        isProcessedWithOtherSendcloudApi(order) ? (
                          <span
                            title="Etiqueta procesada con otra API de Sendcloud"
                            className="px-2.5 py-2 bg-white/60 text-slate-400 border border-white/80 text-xs font-bold rounded-full cursor-not-allowed flex items-center gap-1 opacity-75"
                          >
                            <span>🖨️</span>
                          </span>
                        ) : (
                          <a
                            href={order.sendcloud_parcel_id || order.parcelId ? `/api/sendcloud/label/${order.sendcloud_parcel_id || order.parcelId}` : order.shippingLabelUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Descargar / Imprimir Etiqueta PDF"
                            className="px-3 py-2 bg-white/75 hover:bg-white text-slate-800 border border-white/90 text-xs font-bold rounded-full transition flex items-center gap-1 shadow-2xs"
                          >
                            <span>🖨️</span>
                          </a>
                        )
                      )}
                      {onDeleteOrder && canAdminCancelOrder(order) && (
                        <button
                          onClick={() => onDeleteOrder(order.id)}
                          className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-500/10 rounded-full font-medium transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                      <button
                        onClick={() => onViewDetail(order.id)}
                        className="px-4 py-2 bg-gradient-to-b from-slate-800 to-slate-950 hover:from-slate-700 hover:to-slate-900 text-white text-xs font-bold rounded-full transition shadow-[0_6px_16px_-4px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.2)] cursor-pointer"
                      >
                        Ver Detalle
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* VISTA ESCRITORIO (hidden md:block): Tabla con badges y selector de estado interactivo */}
          <div className="hidden md:block overflow-x-auto bg-transparent">
            <table className="min-w-full divide-y divide-slate-200/50">
              <thead className="bg-white/50 backdrop-blur-md">
                <tr>
                  <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pedido</th>
                  <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Cliente</th>
                  <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Estado</th>
                  <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total</th>
                  <th className="px-6 py-3.5 text-right text-[11px] font-bold text-slate-500 uppercase tracking-wider">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40 bg-transparent">
                {filteredOrders.map(order => (
                  <tr key={order.id} className="hover:bg-white/55 transition-colors">
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-900 truncate max-w-[140px]">{order.id}</span>
                        <AdminInfoButton
                          size="xs"
                          title={`Pedido #${order.userOrderNumber || 1}`}
                          statusTone={getOrderInfoTone(order)}
                          items={buildOrderInfoItems(order)}
                          align="left"
                          ariaLabel="Ver estado Stripe, Sendcloud y facturación del pedido"
                        />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-600 font-medium">
                      {order.shippingAddress?.firstName ? `${order.shippingAddress.firstName} ${order.shippingAddress.lastName || ''}`.trim() : (order.uid || 'Cliente')}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-500">
                      {resolveOrderDate(order.createdAt || order.paidAt)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm">
                      <div className="flex flex-col gap-1.5 items-start">
                        {renderStatusBadge(getOrderStatusKey(order) === 'refunded' ? 'refunded' : getOrderStatusKey(order) === 'cancelled' ? 'cancelled' : order.status, order)}
                        {onUpdateStatus && (
                          getOrderStatusKey(order) === 'refunded' ? (
                            <span className="text-[11px] font-medium text-slate-500 cursor-default" title="Pedido reembolsado en Stripe">
                              Reembolsado
                            </span>
                          ) : getOrderStatusKey(order) === 'cancelled' ? (
                            <span className="text-[11px] font-medium text-rose-700 cursor-not-allowed" title="Pedido cancelado: inmutable">
                              Inmutable
                            </span>
                          ) : isOrderInReturn(order) ? (
                            <div className="flex flex-col items-start gap-1">
                              {isProcessedWithOtherSendcloudApi(order) && (
                                <span className="text-[10px] text-slate-500 font-mono italic">
                                  (procesado con otra api de sendcloud)
                                </span>
                              )}
                              <div className="flex items-center gap-3 flex-wrap">
                                <span className="text-[11px] font-medium text-amber-700">
                                  En proceso de devolución
                                </span>
                                <Link
                                  href={`/${locale}/admin/returns?orderId=${order.id}`}
                                  className="corux-nav-link text-[11px] font-semibold text-slate-900"
                                >
                                  Ver en Devoluciones ↗
                                </Link>
                              </div>
                            </div>
                          ) : hasSendcloudTakenControl(order) ? (
                            <div className="flex flex-col items-start gap-0.5">
                              {isProcessedWithOtherSendcloudApi(order) && (
                                <span className="text-[10px] text-slate-500 font-mono italic">
                                  (procesado con otra api de sendcloud)
                                </span>
                              )}
                              <span className="text-[11px] font-medium text-slate-500 cursor-default" title="En manos de Sendcloud: los estados de envío solo se actualizan automáticamente por webhook">
                                En manos de Sendcloud
                              </span>
                            </div>
                          ) : (
                            <select
                              value={getOrderStatusKey(order)}
                              onChange={(e) => onUpdateStatus(order.id, e.target.value)}
                              className="text-xs bg-white/55 border border-black/[0.08] rounded-md px-2.5 py-1 text-slate-800 font-medium hover:border-slate-400 focus:outline-none focus:border-slate-900 cursor-pointer transition"
                              title="Modificar estado del pedido"
                            >
                              <option value="processing">Confirmado / Por enviar</option>
                              {canAdminCancelOrder(order) && (
                                <option value="cancelled">Cancelar y reembolsar</option>
                              )}
                            </select>
                          )
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-bold text-slate-900">
                      <div className="flex items-baseline gap-1.5">
                        <span>{order.total !== null && order.total !== undefined ? formatCurrency(order.total) : '—'}</span>
                        {getOrderStatusKey(order) === 'refunded' && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            Reembolsado
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-medium space-x-3">
                      {(order.sendcloud_parcel_id || order.parcelId || order.shippingLabelUrl) && (
                        isProcessedWithOtherSendcloudApi(order) ? (
                          <span
                            title="Etiqueta procesada con otra API de Sendcloud"
                            className="inline-flex items-center gap-1 text-slate-400 text-xs font-medium cursor-not-allowed opacity-75"
                          >
                            <span>PDF</span>
                          </span>
                        ) : (
                          <a
                            href={order.sendcloud_parcel_id || order.parcelId ? `/api/sendcloud/label/${order.sendcloud_parcel_id || order.parcelId}` : order.shippingLabelUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Descargar / Imprimir Etiqueta PDF"
                            className="corux-nav-link inline-flex items-center gap-1 text-slate-600 hover:text-slate-950 text-xs font-semibold transition"
                          >
                            <span>PDF</span>
                          </a>
                        )
                      )}
                      <button onClick={() => onViewDetail(order.id)} className="corux-nav-link text-slate-950 font-semibold cursor-pointer">Ver</button>
                      {onDeleteOrder && canAdminCancelOrder(order) && (
                        <button onClick={() => onDeleteOrder(order.id)} className="corux-nav-link text-rose-600 hover:text-rose-800 font-medium cursor-pointer">Cancelar</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
