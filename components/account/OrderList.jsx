"use client";

import Link from "next/link";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import { isProcessedWithOtherSendcloudApi } from "@/lib/shipping/trackingUrl";

export default function OrderList({ orders }) {
  const { formatCurrency } = useCurrency();
  const { t, locale } = useI18n();

  if (!orders || orders.length === 0) {
    return null;
  }

  // Traductor y estilizador de estados con puntos de luz
  const getStatusBadge = (status, order = {}) => {
    const isLogisticsCancelled = Boolean(
      order.isCancelledDueToLogistics ||
      order.reason === 'error_logistico_inesperado' ||
      order.cancelledReason === 'error_logistico_inesperado' ||
      order.cancellationReason === 'error_logistico_sendcloud' ||
      order.cancellationReason === 'etiqueta_anulada_en_sendcloud' ||
      order.reason === 'error_logistico_sendcloud' ||
      String(order.cancellationReason || '').includes('logistico') ||
      String(order.cancellationReason || '').includes('sendcloud')
    );
    const map = {
      paid: {
        label: locale === 'es-ES' ? 'Pagado · En preparación' : locale === 'fr-FR' ? 'Payé · En préparation' : 'Paid · Processing',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        dotClass: 'bg-emerald-500',
        ping: true,
      },
      paid_verified: {
        label: locale === 'es-ES' ? 'Pagado · En preparación' : locale === 'fr-FR' ? 'Payé · En préparation' : 'Paid · Processing',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        dotClass: 'bg-emerald-500',
        ping: true,
      },
      pending: { 
        label: locale === 'es-ES' ? 'Pendiente' : locale === 'fr-FR' ? 'En attente' : 'Pending', 
        classes: 'bg-amber-50 text-amber-700 border-amber-200/80',
        dotClass: 'bg-amber-500',
        ping: true,
      },
      processing: { 
        label: locale === 'es-ES' ? 'Preparado para envío' : locale === 'fr-FR' ? 'Préparé pour expédition' : 'Prepared for shipping', 
        classes: 'bg-blue-50 text-blue-700 border-blue-200/80',
        dotClass: 'bg-blue-500',
        ping: true,
      },
      preparando: { 
        label: locale === 'es-ES' ? 'Preparado para envío' : locale === 'fr-FR' ? 'Préparé pour expédition' : 'Prepared for shipping', 
        classes: 'bg-blue-50 text-blue-700 border-blue-200/80',
        dotClass: 'bg-blue-500',
        ping: true,
      },
      shipped: { 
        label: locale === 'es-ES' ? 'En camino / En reparto' : locale === 'fr-FR' ? 'En route / En livraison' : 'Out for delivery', 
        classes: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        dotClass: 'bg-indigo-500',
        ping: true,
      },
      'en tránsito': { 
        label: locale === 'es-ES' ? 'En camino / En reparto' : locale === 'fr-FR' ? 'En route / En livraison' : 'Out for delivery', 
        classes: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        dotClass: 'bg-indigo-500',
        ping: true,
      },
      enviado: { 
        label: locale === 'es-ES' ? 'En camino / En reparto' : locale === 'fr-FR' ? 'En route / En livraison' : 'Out for delivery', 
        classes: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        dotClass: 'bg-indigo-500',
        ping: true,
      },
      delivered: { 
        label: locale === 'es-ES' ? 'Entregado' : locale === 'fr-FR' ? 'Livré' : 'Delivered', 
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        dotClass: 'bg-emerald-500',
        ping: false,
      },
      'en proceso de devolución': {
        label: locale === 'es-ES' ? 'En proceso de devolución' : locale === 'fr-FR' ? 'En cours de retour' : 'Return in progress',
        classes: 'bg-amber-50 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500',
        ping: true,
      },
      'en proceso de devolucion': {
        label: locale === 'es-ES' ? 'En proceso de devolución' : locale === 'fr-FR' ? 'En cours de retour' : 'Return in progress',
        classes: 'bg-amber-50 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500',
        ping: true,
      },
      label_generated: {
        label: locale === 'es-ES' ? 'En proceso de devolución' : locale === 'fr-FR' ? 'En cours de retour' : 'Return in progress',
        classes: 'bg-amber-50 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500',
        ping: true,
      },
      'entregado al repartidor': {
        label: locale === 'es-ES' ? 'Entregado al repartidor' : locale === 'fr-FR' ? 'Remis au livreur' : 'Handed to courier',
        classes: 'bg-blue-50 text-blue-700 border-blue-200/80',
        dotClass: 'bg-blue-500',
        ping: true,
      },
      picked_up: {
        label: locale === 'es-ES' ? 'Entregado al repartidor' : locale === 'fr-FR' ? 'Remis au livreur' : 'Handed to courier',
        classes: 'bg-blue-50 text-blue-700 border-blue-200/80',
        dotClass: 'bg-blue-500',
        ping: true,
      },
      entregado: { 
        label: locale === 'es-ES' ? 'Entregado' : locale === 'fr-FR' ? 'Livré' : 'Delivered', 
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        dotClass: 'bg-emerald-500',
        ping: false,
      },
      refunded: {
        label: locale === 'es-ES' ? 'Reembolsado' : locale === 'fr-FR' ? 'Remboursé' : 'Refunded',
        classes: 'bg-purple-50 text-purple-700 border-purple-200/80',
        dotClass: 'bg-purple-500',
        ping: false,
      },
      reembolsado: {
        label: locale === 'es-ES' ? 'Reembolsado' : locale === 'fr-FR' ? 'Remboursé' : 'Refunded',
        classes: 'bg-purple-50 text-purple-700 border-purple-200/80',
        dotClass: 'bg-purple-500',
        ping: false,
      },
      expired: {
        label: locale === 'es-ES' ? 'Expirado' : locale === 'fr-FR' ? 'Expiré' : 'Expired',
        classes: 'bg-neutral-100 text-neutral-700 border-neutral-300',
        dotClass: 'bg-neutral-400',
        ping: false,
      },
      cancelled: { 
        label: isLogisticsCancelled
          ? (locale === 'es-ES' ? 'Error logístico (Reembolsado)' : locale === 'fr-FR' ? 'Erreur logistique (Remboursé)' : 'Logistics Error (Refunded)')
          : (locale === 'es-ES' ? 'Cancelado' : locale === 'fr-FR' ? 'Annulé' : 'Cancelled'), 
        classes: isLogisticsCancelled ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: isLogisticsCancelled ? 'bg-amber-500' : 'bg-rose-500',
        ping: false,
      },
      cancelado: { 
        label: isLogisticsCancelled
          ? (locale === 'es-ES' ? 'Error logístico (Reembolsado)' : locale === 'fr-FR' ? 'Erreur logistique (Remboursé)' : 'Logistics Error (Refunded)')
          : (locale === 'es-ES' ? 'Cancelado' : locale === 'fr-FR' ? 'Annulé' : 'Cancelled'), 
        classes: isLogisticsCancelled ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: isLogisticsCancelled ? 'bg-amber-500' : 'bg-rose-500',
        ping: false,
      }
    };
    const isCancelled =
      String(order.status || status || '').toLowerCase().includes('cancel') ||
      String(order.shippingStatus || '').toLowerCase().includes('cancel') ||
      String(order.status || status || '').toLowerCase() === 'expired' ||
      String(order.status || status || '').toLowerCase() === 'stock_reservation_failed' ||
      String(order.status || status || '').toLowerCase() === 'payment_failed' ||
      order.payment?.status === 'canceled' ||
      order.payment?.status === 'refunded' ||
      order.refundStatus === 'succeeded' ||
      order.stockRestored === true ||
      Boolean(order.cancellationReason);

    const isRefunded =
      order.payment?.status === 'refunded' ||
      order.refundStatus === 'succeeded' ||
      String(order.status || '').toLowerCase().trim() === 'refunded' ||
      String(order.status || '').toLowerCase().trim() === 'reembolsado';

    const isHandedToCarrier = (
      order.shippingStatus === 'entregado al repartidor' ||
      order.shippingStatus === 'entregado_al_repartidor' ||
      order.returnStatus === 'picked_up'
    );
    const isReturnInProgress = (
      order.shippingStatus === 'en proceso de devolución' ||
      order.shippingStatus === 'en proceso de devolucion' ||
      (order.returnStatus === 'label_generated' && !order.withdrawalExpired)
    );
    const isExpiredReturn = order.returnStatus === 'expired' || order.withdrawalExpired;

    const rawStatus = isRefunded
      ? 'refunded'
      : isCancelled
      ? 'cancelled'
      : isHandedToCarrier
      ? 'entregado al repartidor'
      : isReturnInProgress
      ? 'en proceso de devolución'
      : isExpiredReturn
      ? 'delivered'
      : (order.shippingStatus || status || '');
    const normalizedStatus = String(rawStatus).toLowerCase();
    const s = map[normalizedStatus] || (normalizedStatus.includes('cancel') ? map.cancelled : null) || { 
      label: rawStatus, 
      classes: 'bg-neutral-100 text-neutral-700 border-neutral-200', 
      dotClass: 'bg-neutral-400', 
      ping: false 
    };

    const isOtherApi = isProcessedWithOtherSendcloudApi(order);
    if (isOtherApi) {
      return (
        <div className="flex flex-col items-start gap-1">
          <span className="text-[10px] text-neutral-500 font-mono italic leading-none">
            (procesado con otra api de sendcloud)
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border bg-neutral-100 text-neutral-600 border-neutral-300">
            <span className="relative flex h-2 w-2">
              <span className="relative inline-flex rounded-full h-2 w-2 bg-neutral-400" />
            </span>
            {s.label}
          </span>
        </div>
      );
    }

    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${s.classes}`}>
        <span className="relative flex h-2 w-2">
          {s.ping && (
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${s.dotClass}`} />
          )}
          <span className={`relative inline-flex rounded-full h-2 w-2 ${s.dotClass}`} />
        </span>
        {s.label}
      </span>
    );
  };

  const resolveOrderDate = (order) => {
    const raw = order.paidAt || order.createdAt || order.updatedAt;
    if (!raw) return null;
    if (typeof raw.toDate === 'function') return raw.toDate();
    if (typeof raw.toMillis === 'function') return new Date(raw.toMillis());
    const sec = raw._seconds ?? raw.seconds ?? order.createdAt?._seconds ?? order.createdAt?.seconds ?? order.paidAt?._seconds ?? order.paidAt?.seconds;
    if (typeof sec === 'number') return new Date(sec * 1000);
    if (typeof raw === 'number') return new Date(raw);
    const parsed = new Date(raw);
    return isNaN(parsed.getTime()) ? null : parsed;
  };

  return (
    <div className="space-y-4">
      {orders.map((order) => {
        const orderDate = resolveOrderDate(order);
        const formattedDate = orderDate ? orderDate.toLocaleDateString(locale, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        }) : '';

        const items = Array.isArray(order.items) ? order.items : [];
        const previewItems = items.slice(0, 4);
        const remainingCount = items.length - 4;

        return (
          <div 
            key={order.id} 
            className="group bg-white rounded-2xl border border-neutral-200/80 p-5 md:p-6 shadow-2xs hover:shadow-md hover:border-neutral-300 transition-all duration-200"
          >
            {/* Header del Pedido */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                  </svg>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-neutral-900 text-sm md:text-base break-all">
                      {order.id}
                    </p>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-900 text-white shrink-0">
                      Pedido #{order.userOrderNumber || 1}
                    </span>
                    {order.discountCode && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                        🏷️ {order.discountCode}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {formattedDate} {order.items ? `• ${order.items.length} ${order.items.length === 1 ? 'artículo' : 'artículos'}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 w-full sm:w-auto">
                <div>{getStatusBadge(order.status, order)}</div>
                <div className="text-right">
                  <p className="text-xs text-neutral-400 font-medium">{t("Common.total", "Total")}</p>
                  <p className="font-bold text-neutral-900 text-base md:text-lg">
                    {formatCurrency(order.total || 0)}
                  </p>
                </div>
              </div>
            </div>

            {Boolean(order.isCancelledDueToLogistics || order.reason === 'error_logistico_inesperado' || order.cancelledReason === 'error_logistico_inesperado') && (
              <div className="my-3 p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/90 text-xs text-amber-950 flex items-start gap-2.5">
                <span className="text-base">⚠️</span>
                <div className="space-y-0.5">
                  <p className="font-bold text-amber-900">
                    Incidencia logística imprevista · Reembolso Stripe procesado
                  </p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Hemos devuelto automáticamente el importe gastado a tu método de pago por imposibilidad en el reparto.
                  </p>
                </div>
              </div>
            )}

            {/* Vista Previa de Productos */}
            {items.length > 0 && (
              <div className="py-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3 overflow-x-auto py-1">
                  {previewItems.map((item, idx) => {
                    const imgSrc = item.image || item.images?.[0];
                    return (
                      <div 
                        key={idx} 
                        className="relative group/thumb flex-shrink-0 w-14 h-14 md:w-16 md:h-16 rounded-xl bg-neutral-50 border border-neutral-200/80 overflow-hidden"
                      >
                        {imgSrc ? (
                          <img 
                            src={imgSrc} 
                            alt={item.name || 'Producto'} 
                            className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-200" 
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-400 text-xs">
                            👗
                          </div>
                        )}
                        {item.quantity > 1 && (
                          <span className="absolute bottom-1 right-1 bg-neutral-900/80 backdrop-blur-xs text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            x{item.quantity}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {remainingCount > 0 && (
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center justify-center text-xs font-bold text-neutral-600">
                      +{remainingCount}
                    </div>
                  )}
                </div>

                {/* Acciones Rápidas */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end pt-2 sm:pt-0">
                  <Link
                    href={`/${locale}/categories`}
                    className="flex-1 sm:flex-none text-center px-4 py-2 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors"
                  >
                    {t("Account.buy_again", "Comprar de nuevo")}
                  </Link>
                  <Link
                    href={`/${locale}/account/orders/${order.id}`}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-black rounded-xl transition-all active:scale-95 group/btn"
                  >
                    <span>{t("Account.track_order", "Seguimiento y Detalles")}</span>
                    <svg className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              </div>
            )}

            {/* Si no hay array de items detallado */}
            {items.length === 0 && (
              <div className="py-3 flex justify-end">
                <Link
                  href={`/${locale}/account/orders/${order.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-black rounded-xl transition-all"
                >
                  <span>{t("Account.track_order", "Ver Detalles")}</span>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
