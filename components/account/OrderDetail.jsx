"use client";

import React, { useState, useEffect } from "react";
import { useCurrency } from "@/contexts/CurrencyContext";
import OrderTrackingTimeline from "@/components/storefront/OrderTrackingTimeline";
import ProductReviewModal from "@/components/storefront/ProductReviewModal";
import CancelOrderModal from "./CancelOrderModal";
import WithdrawalModal from "./WithdrawalModal";
import DropOffPointFinder from "./DropOffPointFinder";
import useI18n from "@/hooks/useI18n";
import useStoreConfig from "@/hooks/useStoreConfig";
import {
  getCarrierTrackingUrl,
  hasSendcloudTakenControl,
  canCustomerCancelOrder,
  isOrderDelivered,
  isUnstampedPost,
  isProcessedWithOtherSendcloudApi,
} from "@/services/shipping";
import { getOrderReturn, createReturnCheckoutSession, cancelOrderReturn } from "@/services/orders";
import toast from "react-hot-toast";

export default function OrderDetail({ order }) {
  const { formatCurrency } = useCurrency();
  const { t, translate, locale } = useI18n();
  const storeConfig = useStoreConfig();
  const [currentOrder, setCurrentOrder] = useState(order);
  const [returnDetails, setReturnDetails] = useState(null);
  const [isPayingReturnLabel, setIsPayingReturnLabel] = useState(false);
  const [isCancellingReturn, setIsCancellingReturn] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isWithdrawalModalOpen, setIsWithdrawalModalOpen] = useState(false);
  const [selectedProductToReview, setSelectedProductToReview] = useState(null);
  const [reviewedProductIds, setReviewedProductIds] = useState([]);
  const [copiedTracking, setCopiedTracking] = useState(false);

  useEffect(() => {
    if (order) {
      setCurrentOrder(order);
    }
  }, [order]);

  useEffect(() => {
    let isMounted = true;
    if (currentOrder?.id && (currentOrder?.returnId || currentOrder?.withdrawalRequested || currentOrder?.returnStatus)) {
      getOrderReturn(currentOrder.id)
        .then((res) => {
          if (isMounted && res?.returnRequest) {
            setReturnDetails(res.returnRequest);
          }
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [currentOrder?.id, currentOrder?.returnId, currentOrder?.withdrawalRequested, currentOrder?.returnStatus]);

  const handlePayReturnLabel = async () => {
    setIsPayingReturnLabel(true);
    try {
      const res = await createReturnCheckoutSession(currentOrder.id, locale);
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      }
    } catch (err) {
      toast.error(err.message || "Error al iniciar el pago de la etiqueta");
      setIsPayingReturnLabel(false);
    }
  };

  if (!currentOrder) return null;

  const cleanOrderId = String(currentOrder?.id || '').replace(/^RET-/, '');

  const isReturnCancelled =
    currentOrder.returnStatus === 'cancelled' ||
    returnDetails?.status === 'cancelled';

  const isReturnOrder = !isReturnCancelled && Boolean(
    currentOrder.returnId ||
    currentOrder.withdrawalRequested ||
    currentOrder.returnStatus ||
    returnDetails
  );

  const isCancelled =
    String(currentOrder.status || '').toLowerCase().includes('cancel') ||
    String(currentOrder.shippingStatus || '').toLowerCase().includes('cancel') ||
    String(currentOrder.status || '').toLowerCase() === 'expired' ||
    String(currentOrder.status || '').toLowerCase() === 'stock_reservation_failed' ||
    String(currentOrder.status || '').toLowerCase() === 'payment_failed' ||
    currentOrder.payment?.status === 'canceled' ||
    Boolean(currentOrder.cancellationReason) ||
    (!isReturnOrder && (
      currentOrder.payment?.status === 'refunded' ||
      currentOrder.refundStatus === 'succeeded' ||
      currentOrder.stockRestored === true
    ));
  const isLogisticsCancelled = Boolean(
    currentOrder.isCancelledDueToLogistics ||
    currentOrder.reason === 'error_logistico_inesperado' ||
    currentOrder.cancelledReason === 'error_logistico_inesperado' ||
    currentOrder.cancellationReason === 'error_logistico_sendcloud' ||
    currentOrder.cancellationReason === 'etiqueta_anulada_en_sendcloud' ||
    currentOrder.reason === 'error_logistico_sendcloud' ||
    String(currentOrder.cancellationReason || '').includes('logistico') ||
    String(currentOrder.cancellationReason || '').includes('sendcloud')
  );

  const isUnstamped = isUnstampedPost(currentOrder);

  const resolvedTrackingUrl = isUnstamped
    ? null
    : (currentOrder.trackingUrl ||
       (currentOrder.carrier
         ? getCarrierTrackingUrl(currentOrder.trackingNumber, currentOrder.carrier)
         : (currentOrder.trackingNumber
             ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(currentOrder.trackingNumber)}`
             : null)));

  const handleCopyTracking = (trackingCode) => {
    if (!trackingCode) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(trackingCode);
      setCopiedTracking(true);
      toast.success(locale === 'es-ES' ? 'Número de seguimiento copiado' : 'Tracking number copied');
      setTimeout(() => setCopiedTracking(false), 2500);
    }
  };

  const contactPhone = storeConfig?.contactPhone || "+34 910 000 000";
  const cleanPhoneForTel = contactPhone.replace(/\s+/g, '');

  const isOtherSendcloudApi =
    isProcessedWithOtherSendcloudApi(currentOrder) ||
    isProcessedWithOtherSendcloudApi(returnDetails);

  // Badges de estado unificados
  const getStatusBadge = (status) => {
    const map = {
      pending: { 
        label: locale === 'es-ES' ? "Pendiente" : locale === 'fr-FR' ? "En attente" : "Pending", 
        classes: "bg-amber-50 text-amber-900 border-amber-200" 
      },
      processing: { 
        label: locale === 'es-ES' ? "Preparado para envío" : locale === 'fr-FR' ? "Préparé pour expédition" : "Prepared for shipping", 
        classes: "bg-neutral-100 text-neutral-900 border-neutral-300" 
      },
      shipped: { 
        label: locale === 'es-ES' ? "En camino / En reparto" : locale === 'fr-FR' ? "En route / En livraison" : "Out for delivery", 
        classes: "bg-blue-50 text-blue-800 border-blue-200" 
      },
      delivered: { 
        label: locale === 'es-ES' ? "Entregado" : locale === 'fr-FR' ? "Livré" : "Delivered", 
        classes: "bg-emerald-50 text-emerald-800 border-emerald-200" 
      },
      'entregado al repartidor': {
        label: locale === 'es-ES' ? "Entregado al repartidor" : locale === 'fr-FR' ? "Remis au livreur" : "Handed to courier",
        classes: "bg-blue-50 text-blue-900 border-blue-300"
      },
      picked_up: {
        label: locale === 'es-ES' ? "Entregado al repartidor" : locale === 'fr-FR' ? "Remis au livreur" : "Handed to courier",
        classes: "bg-blue-50 text-blue-900 border-blue-300"
      },
      'en proceso de devolución': {
        label: locale === 'es-ES' ? "En proceso de devolución" : locale === 'fr-FR' ? "En cours de retour" : "Return in progress",
        classes: "bg-amber-50 text-amber-900 border-amber-300"
      },
      'en proceso de devolucion': {
        label: locale === 'es-ES' ? "En proceso de devolución" : locale === 'fr-FR' ? "En cours de retour" : "Return in progress",
        classes: "bg-amber-50 text-amber-900 border-amber-300"
      },
      label_generated: {
        label: locale === 'es-ES' ? "En proceso de devolución" : locale === 'fr-FR' ? "En cours de retour" : "Return in progress",
        classes: "bg-amber-50 text-amber-900 border-amber-300"
      },
      expired: {
        label: locale === 'es-ES' ? "Devolución expirada" : locale === 'fr-FR' ? "Retour expiré" : "Return expired",
        classes: "bg-neutral-100 text-neutral-700 border-neutral-300"
      },
      cancelled: { 
        label: isLogisticsCancelled
          ? (locale === 'es-ES' ? "Error Logístico (Reembolsado)" : locale === 'fr-FR' ? "Erreur Logistique (Remboursé)" : "Logistics Error (Refunded)")
          : (locale === 'es-ES' ? "Cancelado" : locale === 'fr-FR' ? "Annulé" : "Cancelled"), 
        classes: isLogisticsCancelled
          ? "bg-amber-50 text-amber-900 border-amber-300"
          : "bg-rose-50 text-rose-800 border-rose-200" 
      },
      refunded: { 
        label: isLogisticsCancelled
          ? (locale === 'es-ES' ? "Error Logístico (Reembolsado)" : locale === 'fr-FR' ? "Erreur Logistique (Remboursé)" : "Logistics Error (Refunded)")
          : (locale === 'es-ES' ? "Cancelado (Reembolsado)" : locale === 'fr-FR' ? "Annulé (Remboursé)" : "Cancelled (Refunded)"), 
        classes: isLogisticsCancelled
          ? "bg-amber-50 text-amber-900 border-amber-300"
          : "bg-rose-50 text-rose-800 border-rose-200" 
      },
      reembolsado: { 
        label: isLogisticsCancelled
          ? (locale === 'es-ES' ? "Error Logístico (Reembolsado)" : locale === 'fr-FR' ? "Erreur Logistique (Remboursé)" : "Logistics Error (Refunded)")
          : (locale === 'es-ES' ? "Cancelado (Reembolsado)" : locale === 'fr-FR' ? "Annulé (Remboursé)" : "Cancelled (Refunded)"), 
        classes: isLogisticsCancelled
          ? "bg-amber-50 text-amber-900 border-amber-300"
          : "bg-rose-50 text-rose-800 border-rose-200" 
      },
    };
    const norm = String(status || '').toLowerCase();
    const s = map[status] || map[norm] || (norm.includes('cancel') ? map.cancelled : null) || { label: status, classes: "bg-neutral-100 text-neutral-800 border-neutral-200" };

    if (isProcessedWithOtherSendcloudApi(currentOrder) || isProcessedWithOtherSendcloudApi(returnDetails)) {
      return (
        <div className="flex flex-col items-start gap-1">
          <span className="text-[10px] text-neutral-500 font-mono italic leading-none">
            (procesado con otra api de sendcloud)
          </span>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border bg-neutral-100 text-neutral-600 border-neutral-300">
            {s.label}
          </span>
        </div>
      );
    }

    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${s.classes}`}>
        {s.label}
      </span>
    );
  };

  const isDelivered =
    !isLogisticsCancelled &&
    !isCancelled &&
    isOrderDelivered(currentOrder);

  const isShippedOrInTransit =
    !isCancelled &&
    !isLogisticsCancelled &&
    !isDelivered &&
    hasSendcloudTakenControl(currentOrder);

  const currentShippingStatus =
    isCancelled
      ? "cancelled"
      : isDelivered
      ? "delivered"
      : currentOrder.shippingStatus ||
        (currentOrder.status === "delivered" || currentOrder.status === "entregado"
          ? "delivered"
          : currentOrder.status === "shipped"
          ? "in_transit"
          : currentOrder.status === "cancelled"
          ? "cancelled"
          : "label_created");

  const orderDate = order.createdAt?.seconds
    ? new Date(order.createdAt.seconds * 1000)
    : order.createdAt
    ? new Date(order.createdAt)
    : new Date();

  const activeReturnStatus = returnDetails?.status || currentOrder.returnStatus || (currentOrder.withdrawalRequested ? "label_generated" : null);

  const isReturnActive = !isReturnCancelled && Boolean(
    currentOrder.returnId ||
    currentOrder.withdrawalRequested ||
    currentOrder.returnStatus === 'label_generated' ||
    currentOrder.returnStatus === 'approved_pending_payment' ||
    currentOrder.returnStatus === 'pending' ||
    currentOrder.returnStatus === 'picked_up' ||
    currentOrder.returnStatus === 'in_transit' ||
    currentOrder.shippingStatus === 'en proceso de devolución' ||
    (returnDetails && returnDetails.status !== 'cancelled')
  );

  const isReturnHandedOver = Boolean(
    activeReturnStatus === 'picked_up' ||
    activeReturnStatus === 'in_transit' ||
    activeReturnStatus === 'delivered' ||
    activeReturnStatus === 'refunded' ||
    String(currentOrder.returnShippingStatus || returnDetails?.shippingStatus || '').toLowerCase().includes('picked') ||
    String(currentOrder.returnShippingStatus || returnDetails?.shippingStatus || '').toLowerCase().includes('repartidor') ||
    String(currentOrder.returnShippingStatus || returnDetails?.shippingStatus || '').toLowerCase().includes('reparto') ||
    String(currentOrder.returnShippingStatus || returnDetails?.shippingStatus || '').toLowerCase().includes('transit')
  );

  const returnDeadlineDate = returnDetails?.returnDeadline || currentOrder.returnDeadline;
  const isReturnExpired = Boolean(
    currentOrder.withdrawalExpired ||
    currentOrder.returnStatus === 'expired' ||
    returnDetails?.status === 'expired' ||
    (returnDeadlineDate && activeReturnStatus === 'label_generated' && new Date() > new Date(returnDeadlineDate))
  );

  // La devolución SOLO se puede cancelar hasta que no se envíe (escanee) la etiqueta
  const canCancelReturn =
    isReturnActive &&
    !isReturnExpired &&
    !isReturnHandedOver &&
    (activeReturnStatus === 'label_generated' || activeReturnStatus === 'pending' || activeReturnStatus === 'approved_pending_payment');

  // Una vez enviado el pedido (o con devolución activa), el usuario no puede cancelar el pedido principal.
  const canCancel =
    !isLogisticsCancelled &&
    !isReturnActive &&
    canCustomerCancelOrder(currentOrder);

  // Lo siguiente que podrá hacer el usuario será devolverlo cuando lo haya recibido.
  const canWithdraw =
    !isLogisticsCancelled &&
    !isCancelled &&
    !isReturnActive &&
    !isReturnExpired &&
    !currentOrder.withdrawalRequested &&
    !currentOrder.returnId &&
    isDelivered;

  const activeReturnLabelUrl =
    returnDetails?.returnLabelUrl ||
    currentOrder.returnLabelUrl ||
    (returnDetails?.returnParcelId ? `/api/sendcloud/label/${returnDetails.returnParcelId}` : null) ||
    (currentOrder.returnParcelId ? `/api/sendcloud/label/${currentOrder.returnParcelId}` : null);

  const activeLabelDownloadUrl = activeReturnLabelUrl
    ? (activeReturnLabelUrl.startsWith('/api/sendcloud/label/')
        ? `${activeReturnLabelUrl}${activeReturnLabelUrl.includes('?') ? '&' : '?'}download=1`
        : activeReturnLabelUrl)
    : null;

  const userPostalCode =
    currentOrder.shippingAddress?.postalCode ||
    order.shippingAddress?.postalCode ||
    currentOrder.shippingAddress?.zip ||
    order.shippingAddress?.zip ||
    currentOrder.postalCode ||
    order.postalCode ||
    "";

  const handleScrollToInstructions = () => {
    const el = document.getElementById("seccion-instrucciones-devolucion");
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCancelReturn = async () => {
    const confirmMsg = locale === 'es-ES'
      ? '¿Estás seguro de que deseas anular esta solicitud de devolución? La etiqueta de envío quedará desactivada.'
      : locale === 'fr-FR'
      ? 'Êtes-vous sûr de vouloir annuler cette demande de retour ? L\'étiquette d\'expédition sera désactivée.'
      : 'Are you sure you want to cancel this return request? The shipping label will be voided.';

    if (!window.confirm(confirmMsg)) return;

    setIsCancellingReturn(true);
    try {
      await cancelOrderReturn(cleanOrderId);
      toast.success(
        locale === 'es-ES'
          ? 'Devolución cancelada con éxito. El pedido continúa como entregado.'
          : locale === 'fr-FR'
          ? 'Retour annulé avec succès. La commande reste livrée.'
          : 'Return cancelled successfully. Order remains marked as delivered.'
      );
      setCurrentOrder((prev) => ({
        ...prev,
        shippingStatus: 'entregado',
        returnStatus: 'cancelled',
        withdrawalRequested: false,
        returnId: null,
        returnParcelId: null,
        returnTrackingNumber: null,
        returnTrackingUrl: null,
        returnLabelUrl: null,
      }));
      setReturnDetails(null);
    } catch (err) {
      toast.error(err.message || (locale === 'es-ES' ? 'Error al cancelar la devolución' : 'Error cancelling return'));
    } finally {
      setIsCancellingReturn(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tarjeta Integral de Estado de Devolución (Sendcloud & Stripe) */}
      {(currentOrder.withdrawalRequested || currentOrder.returnId || returnDetails) && (!isCancelled || isReturnOrder) && (
        (() => {
          const activeReturnStatus = returnDetails?.status || currentOrder.returnStatus || "pending";
          const labelUrl = returnDetails?.returnLabelUrl || currentOrder.returnLabelUrl || (returnDetails?.returnParcelId ? `/api/sendcloud/label/${returnDetails.returnParcelId}` : null);
          const trackingNumber = returnDetails?.returnTrackingNumber || currentOrder.returnTrackingNumber;
          const trackingUrl = returnDetails?.returnTrackingUrl || currentOrder.returnTrackingUrl;
          const carrier = returnDetails?.carrier || currentOrder.carrier || "Sendcloud";
          const labelCost = returnDetails?.labelCost || 4.95;
          const returnDeadline = returnDetails?.returnDeadline || currentOrder.returnDeadline;
          const deadlineObj = returnDeadline ? new Date(returnDeadline) : null;
          const formattedDeadline = deadlineObj && !isNaN(deadlineObj.getTime())
            ? deadlineObj.toLocaleDateString(locale === 'es-ES' ? 'es-ES' : locale === 'fr-FR' ? 'fr-FR' : 'en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })
            : null;

          if (isReturnExpired || activeReturnStatus === "expired") {
            return (
              <div className="bg-white border-2 border-neutral-300 rounded-3xl p-5 sm:p-7 shadow-xs space-y-3 animate-fadeIn">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-100 border border-neutral-300 text-neutral-800 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-neutral-500" />
                    <span>Plazo de Devolución Vencido</span>
                  </div>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                  La opción de devolución ha finalizado definitivamente
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                  Ha vencido el plazo improrrogable de 5 días hábiles establecido para entregar el paquete al transportista sin que se haya registrado el depósito. Conforme a las condiciones legales y la política de prevención de abusos, el trámite de devolución queda cerrado y este pedido queda registrado como entregado.
                </p>
              </div>
            );
          }

          if (activeReturnStatus === "rejected") {
            return (
              <div className="bg-white border-2 border-rose-300 rounded-3xl p-5 sm:p-7 shadow-xs space-y-3 animate-fadeIn">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-rose-600" />
                    <span>Devolución Denegada</span>
                  </div>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                  Tu solicitud de devolución no ha podido ser aceptada
                </h3>
                <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700">
                  <span className="font-bold text-neutral-900">Motivo indicado: </span>
                  <span>{returnDetails?.rejectionReason || "No cumple las condiciones de admisión para devolución."}</span>
                </div>
              </div>
            );
          }

          if (activeReturnStatus === "approved_pending_payment") {
            return (
              <div className="bg-white border-2 border-amber-300 rounded-3xl p-5 sm:p-7 shadow-xs space-y-4 animate-fadeIn">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>Devolución Aprobada · Pendiente de Pago de Etiqueta</span>
                  </div>
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                    Tu devolución ha sido aprobada
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    De conformidad con nuestras condiciones de venta, los gastos de transporte para la devolución corren a cargo del comprador ({formatCurrency(labelCost)}). Abona la etiqueta para recibirla al instante y poder entregar el paquete.
                  </p>
                </div>
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handlePayReturnLabel}
                    disabled={isPayingReturnLabel}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    <span>{isPayingReturnLabel ? "Conectando con Stripe..." : `Pagar Etiqueta (${formatCurrency(labelCost)})`}</span>
                  </button>
                </div>
              </div>
            );
          }

          if (activeReturnStatus === "label_generated") {
            return (
              <div id="seccion-instrucciones-devolucion" className="bg-white border-2 border-amber-300/80 rounded-3xl p-5 sm:p-7 shadow-xs space-y-5 animate-fadeIn scroll-mt-24">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>En Proceso de Devolución</span>
                  </div>
                  {trackingNumber && (
                    <span className="text-[11px] font-mono text-neutral-500">
                      Tracking Retorno: {trackingNumber} ({carrier})
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                    Tu etiqueta oficial de devolución ya está disponible
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Descarga e imprime la etiqueta generada. El importe de los portes no se cobra por adelantado y se liquidará directamente en el reembolso final.
                  </p>
                </div>

                {/* Aviso obligatorio de plazo de 5 días hábiles */}
                <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                    <span className="font-bold uppercase tracking-wider text-[11px] text-amber-900">
                      Plazo obligatorio de depósito: 5 días hábiles {formattedDeadline ? `(hasta el ${formattedDeadline})` : ''}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs leading-relaxed text-amber-900">
                    Debes depositar el paquete en la red del transportista antes de que venza este plazo. Si transcurren los 5 días hábiles sin que el paquete sea entregado físicamente, la posibilidad de devolver se cerrará para siempre y el pedido quedará como entregado de forma definitiva.
                  </p>
                </div>

                {/* Acciones de descarga y seguimiento */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {labelUrl && (
                    <a
                      href={labelUrl.startsWith('/api/sendcloud/label/') ? `${labelUrl}${labelUrl.includes('?') ? '&' : '?'}download=1` : labelUrl}
                      download={`etiqueta-devolucion-${cleanOrderId}.pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5E00] hover:bg-[#e05300] text-black font-extrabold text-xs transition-all shadow-xs cursor-pointer active:scale-95"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      <span>Descargar Etiqueta de Devolución (PDF)</span>
                    </a>
                  )}
                  {trackingUrl && (
                    <a
                      href={trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-neutral-300 text-neutral-800 text-xs font-bold hover:bg-neutral-50 transition-colors cursor-pointer"
                    >
                      <span>Seguimiento de Retorno &rarr;</span>
                    </a>
                  )}
                  {canCancelReturn && (
                    <button
                      type="button"
                      disabled={isCancellingReturn}
                      onClick={handleCancelReturn}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-neutral-300 text-neutral-600 hover:text-rose-700 hover:border-rose-300 hover:bg-rose-50/50 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ml-auto"
                    >
                      <span>✕</span>
                      <span>{isCancellingReturn ? 'Cancelando...' : 'Cancelar Devolución'}</span>
                    </button>
                  )}
                </div>

                {/* Tutorial y Buscador de Puntos de Entrega */}
                <div className="pt-2 border-t border-neutral-100">
                  <DropOffPointFinder
                    initialPostalCode={userPostalCode}
                    carrier={carrier}
                  />
                </div>
              </div>
            );
          }

          if (activeReturnStatus === "picked_up" || currentShippingStatus === "entregado al repartidor") {
            return (
              <div className="bg-white border-2 border-blue-300 rounded-3xl p-5 sm:p-7 shadow-xs space-y-3 animate-fadeIn">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                    <span>Entregado al Repartidor</span>
                  </div>
                  {trackingNumber && (
                    <span className="text-[11px] font-mono text-neutral-500">
                      Tracking: {trackingNumber} ({carrier})
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                  El paquete ha sido entregado al transportista
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                  Sendcloud ha confirmado que las prendas han sido depositadas y viajan en camino hacia nuestro almacén central. En cuanto el paquete sea recibido e inspeccionado por el equipo de la tienda, se procesará el reembolso correspondiente mediante Stripe al medio de pago original.
                </p>
              </div>
            );
          }

          if (activeReturnStatus === "refunded") {
            return (
              <div className="bg-white border-2 border-emerald-300 rounded-3xl p-5 sm:p-7 shadow-xs space-y-3 animate-fadeIn">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    <span>Devolución Reembolsada</span>
                  </div>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                  Reembolso procesado correctamente
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                  El importe de la devolución ha sido reintegrado mediante Stripe en el mismo medio de pago utilizado en la compra.
                </p>
              </div>
            );
          }

          // Estado pending por defecto
          return (
            <div className="bg-white border-2 border-blue-200 rounded-3xl p-5 sm:p-7 shadow-xs space-y-3 animate-fadeIn">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                  <span>Devolución en Trámite · En Revisión</span>
                </div>
                {currentOrder.withdrawalRequestedAt && (
                  <span className="text-[11px] font-mono text-neutral-500">
                    Registrado: {new Date(currentOrder.withdrawalRequestedAt).toLocaleDateString(locale)}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                Hemos registrado formalmente tu solicitud de devolución (Directiva UE 2023/2673 / Art. 102 TRLGDCU). Nuestro equipo la está revisando y recibirás la resolución y las instrucciones de envío en tu correo en un plazo de 24-48 horas.
              </p>
            </div>
          );
        })()
      )}

      {/* Aviso de Pedido Cancelado por el Cliente o Admin con Reembolso de Stripe */}
      {isCancelled && !isLogisticsCancelled && (
        <div className="bg-white border-2 border-rose-200 rounded-3xl p-5 sm:p-7 shadow-xs space-y-4 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-rose-600" />
              <span>Pedido Cancelado · Reembolso Stripe</span>
            </div>
            {currentOrder.refundId && currentOrder.refundId !== "simulated_refund" && (
              <span className="text-[11px] font-mono text-neutral-400">
                Ref Reembolso Stripe: {currentOrder.refundId}
              </span>
            )}
          </div>

          <div>
            <h3 className="text-lg sm:text-xl font-bold text-neutral-900 tracking-tight">
              Aviso sobre tu pedido: Cancelación confirmada
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Este pedido ha sido cancelado y su proceso de reembolso en Stripe se ha ejecutado de manera inmediata al método de pago original.
            </p>

            {currentOrder.cancellationReason && (
              <p className="mt-2.5 text-xs text-neutral-700">
                <strong>Motivo registrado en Stripe:</strong>{" "}
                <span className="font-semibold text-neutral-900">
                  {currentOrder.cancellationReason === "requested_by_customer"
                    ? "Solicitud del cliente / Cambio de opinión"
                    : currentOrder.cancellationReason === "duplicate"
                    ? "Pedido duplicado / Error en la compra"
                    : currentOrder.cancellationReason === "fraudulent"
                    ? "Sospecha de fraude / Cargo no reconocido"
                    : currentOrder.cancellationReason}
                </span>
              </p>
            )}

            {currentOrder.cancellationJustification && (
              <div className="mt-2.5 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700">
                <span className="font-bold text-neutral-900">Justificación aportada: </span>
                <span className="italic">"{currentOrder.cancellationJustification}"</span>
              </div>
            )}
          </div>

          {/* Tarjeta de Reembolso Automático */}
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs sm:text-sm text-emerald-950 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <span className="text-base">💳</span>
              <span>Reembolso total completado con Stripe</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              Hemos emitido la orden de reintegro por{" "}
              <strong>{formatCurrency(currentOrder.totalRefunded || currentOrder.total)}</strong>. Dependiendo de tu entidad bancaria, la acreditación será visible en tu cuenta en un plazo de 3 a 5 días hábiles.
            </p>
          </div>
        </div>
      )}

      {/* Aviso de Incidencia Logística Inesperada con Reembolso de Stripe y Teléfono */}
      {isLogisticsCancelled && (
        <div className="bg-white border-2 border-amber-300 rounded-3xl p-5 sm:p-7 shadow-md space-y-4 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>Incidencia Logística Inesperada</span>
            </div>
            {currentOrder.refundId && currentOrder.refundId !== 'simulated_refund' && (
              <span className="text-[11px] font-mono text-neutral-400">
                Ref Transacción: {currentOrder.refundId}
              </span>
            )}
          </div>

          <div>
            <h3 className="text-lg sm:text-xl font-bold text-neutral-900 tracking-tight">
              Aviso sobre tu pedido: Cancelación por error logístico imprevisto
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-neutral-700 leading-relaxed">
              Ha ocurrido un <strong>error logístico inesperado</strong> durante la tramitación del envío y no ha sido posible proceder con la entrega de los artículos. Lamentamos profundamente todas las molestias que esta situación te haya podido causar.
            </p>
          </div>

          {/* Tarjeta de Reembolso Automático */}
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs sm:text-sm text-emerald-950 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <span className="text-base">💳</span>
              <span>Reembolso íntegro automático procesado</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              Hemos procedido a <strong>devolverte automáticamente el importe total gastado</strong>
              {(currentOrder.totalRefunded || currentOrder.total) ? ` (${formatCurrency(currentOrder.totalRefunded || currentOrder.total)})` : ''} 
              directamente al método de pago original con el que realizaste la compra.
            </p>
          </div>

          {/* Tarjeta de Atención al Cliente con enlace directo por teléfono */}
          <div className="p-4 sm:p-5 rounded-2xl bg-neutral-50 border border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <p className="font-bold text-neutral-900 text-sm">¿Tienes alguna duda o incidencia con la devolución?</p>
              <p className="text-neutral-600 leading-relaxed max-w-lg">
                Si experimentas cualquier inconveniente con el reintegro o requieres asistencia personalizada, llámanos directamente al teléfono de atención al cliente:
              </p>
            </div>
            <a
              href={`tel:${cleanPhoneForTel}`}
              className="shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-neutral-900 text-white font-bold hover:bg-black transition-all shadow-xs active:scale-95"
            >
              <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              <span>{contactPhone}</span>
            </a>
          </div>
        </div>
      )}

      {/* 1. Cabecera del Pedido */}
      <div className="bg-white p-5 sm:p-7 rounded-xl border border-neutral-200 shadow-xs flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-neutral-900 break-all">
              {locale === 'es-ES' ? 'Pedido' : locale === 'fr-FR' ? 'Commande' : 'Order'} #{cleanOrderId}
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-neutral-900 text-white">
              Pedido #{currentOrder.userOrderNumber || 1}
            </span>
            {getStatusBadge(
              isCancelled
                ? (currentOrder.payment?.status === 'refunded' ? 'refunded' : 'cancelled')
                : isReturnExpired
                ? (currentOrder.status || 'delivered')
                : (currentShippingStatus === 'entregado al repartidor' || activeReturnStatus === 'picked_up')
                ? 'entregado al repartidor'
                : (currentOrder.shippingStatus === 'en proceso de devolución' || activeReturnStatus === 'label_generated'
                  ? 'en proceso de devolución'
                  : currentOrder.status)
            )}
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 mt-1">
            {locale === 'es-ES' ? 'Realizado el ' : locale === 'fr-FR' ? 'Passée le ' : 'Placed on '}
            {orderDate.toLocaleDateString(locale, {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          {canCancel && (
            <button
              type="button"
              onClick={() => setIsCancelModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 transition-all cursor-pointer shadow-2xs active:scale-95"
            >
              <span>✕</span>
              <span>{locale === 'es-ES' ? 'Cancelar Pedido' : locale === 'fr-FR' ? 'Annuler la commande' : 'Cancel Order'}</span>
            </button>
          )}

          {canWithdraw && (
            <button
              type="button"
              onClick={() => setIsWithdrawalModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-900 transition-all cursor-pointer shadow-2xs active:scale-95"
            >
              <span>{locale === 'es-ES' ? 'Solicitar Devolución (14 días)' : locale === 'fr-FR' ? 'Demander un retour (14j)' : 'Request Return (14 days)'}</span>
            </button>
          )}

          {/* Botones de acción durante la devolución */}
          {isReturnActive && !isReturnExpired && activeReturnStatus === 'label_generated' && (
            <>
              <button
                type="button"
                onClick={handleScrollToInstructions}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-900 transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                <svg className="w-3.5 h-3.5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{locale === 'es-ES' ? 'Ver Instrucciones' : locale === 'fr-FR' ? 'Voir instructions' : 'View Instructions'}</span>
              </button>

              {activeReturnLabelUrl && (
                isOtherSendcloudApi ? (
                  <span
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-neutral-100 border border-neutral-300 text-neutral-500 cursor-not-allowed shadow-2xs"
                    title="(procesado con otra api de sendcloud)"
                  >
                    <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    <span>{locale === 'es-ES' ? 'Etiqueta no disponible (otra API)' : 'Label unavailable (other API)'}</span>
                  </span>
                ) : (
                  <a
                    href={activeLabelDownloadUrl || activeReturnLabelUrl}
                    download={`etiqueta-devolucion-${cleanOrderId}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF5E00] hover:bg-[#e05300] text-black transition-all cursor-pointer shadow-2xs active:scale-95"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    <span>{locale === 'es-ES' ? 'Descargar Etiqueta' : locale === 'fr-FR' ? 'Télécharger l\'étiquette' : 'Download Label'}</span>
                  </a>
                )
              )}

              {canCancelReturn && (
                <button
                  type="button"
                  disabled={isCancellingReturn}
                  onClick={handleCancelReturn}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 hover:text-rose-700 hover:border-rose-300 transition-all cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
                >
                  <span>✕</span>
                  <span>{isCancellingReturn ? (locale === 'es-ES' ? 'Cancelando...' : 'Cancelling...') : (locale === 'es-ES' ? 'Cancelar Devolución' : locale === 'fr-FR' ? 'Annuler le retour' : 'Cancel Return')}</span>
                </button>
              )}
            </>
          )}

          {isShippedOrInTransit && !isDelivered && !isCancelled && !isLogisticsCancelled && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-50/80 text-blue-900 border border-blue-200">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"></span>
              <span>
                {locale === 'es-ES'
                  ? 'En reparto · Podrás tramitar la devolución tras recibirlo'
                  : locale === 'fr-FR'
                  ? 'En cours de livraison · Retour possible après réception'
                  : 'In transit · Return available once delivered'}
              </span>
            </span>
          )}

          {isReturnExpired && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-neutral-100 text-neutral-600 border border-neutral-200">
              <span>{locale === 'es-ES' ? 'Plazo de devolución finalizado' : locale === 'fr-FR' ? 'Délai de retour expiré' : 'Return deadline expired'}</span>
            </span>
          )}

          {!isReturnExpired && (currentOrder.withdrawalRequested || currentOrder.returnId) && activeReturnStatus !== 'refunded' && activeReturnStatus !== 'rejected' && (
            isOtherSendcloudApi ? (
              <div className="flex flex-col items-start gap-1">
                <span className="text-[10px] text-neutral-500 font-mono italic leading-none">
                  (procesado con otra api de sendcloud)
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border bg-neutral-100 text-neutral-600 border-neutral-300">
                  <span>{
                    activeReturnStatus === 'picked_up' || currentShippingStatus === 'entregado al repartidor'
                      ? (locale === 'es-ES' ? 'Entregado al repartidor · Devolución en camino' : locale === 'fr-FR' ? 'Remis au livreur · Retour en cours' : 'Handed to courier · Return in transit')
                      : (locale === 'es-ES' ? 'En proceso de devolución' : locale === 'fr-FR' ? 'En cours de retour' : 'Return in progress')
                  }</span>
                </span>
              </div>
            ) : (
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                activeReturnStatus === 'picked_up' || currentShippingStatus === 'entregado al repartidor'
                  ? 'bg-blue-50 text-blue-900 border-blue-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                <span>{
                  activeReturnStatus === 'picked_up' || currentShippingStatus === 'entregado al repartidor'
                    ? (locale === 'es-ES' ? 'Entregado al repartidor · Devolución en camino' : locale === 'fr-FR' ? 'Remis au livreur · Retour en cours' : 'Handed to courier · Return in transit')
                    : (locale === 'es-ES' ? 'En proceso de devolución' : locale === 'fr-FR' ? 'En cours de retour' : 'Return in progress')
                }</span>
              </span>
            )
          )}

          {(resolvedTrackingUrl || (isUnstamped && (currentOrder.shippingStatus || currentOrder.shippedAt))) && !isLogisticsCancelled && !isCancelled && (
            isUnstamped ? (
              <span
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-neutral-100 text-neutral-500 border border-neutral-200 cursor-default shadow-2xs"
                title={locale === 'es-ES' ? 'Envío ordinario sin franqueo · Sin seguimiento telemático' : 'Unstamped letter · No online tracking'}
              >
                <span>{locale === 'es-ES' ? 'Rastrear estado del envío' : locale === 'fr-FR' ? "Suivre l'état de l'envoi" : 'Track shipment status'}</span>
                <span className="text-[10px] text-neutral-400 font-normal">({locale === 'es-ES' ? 'Sin seguimiento' : 'No tracking'})</span>
              </span>
            ) : (
              <a
                href={resolvedTrackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 transition-colors shadow-2xs group"
              >
                <span>{locale === 'es-ES' ? 'Rastrear estado del envío' : locale === 'fr-FR' ? "Suivre l'état de l'envoi" : 'Track shipment status'}</span>
                <svg className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            )
          )}
        </div>
      </div>

      {/* 2. Módulo de Rastreo de Pedido (Tracking Mode) */}
      {!isLogisticsCancelled && !isCancelled && (
        <OrderTrackingTimeline order={currentOrder} currentStatus={currentShippingStatus} />
      )}

      {/* 3. Pestaña / Bloque de Feedback tras recibir el pedido */}
      {isDelivered && (
        <div className="bg-gradient-to-r from-neutral-900 to-neutral-800 text-white p-5 sm:p-6 rounded-xl shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-amber-400 text-base">★★★★★</span>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {locale === 'es-ES' ? 'Tu opinión cuenta' : locale === 'fr-FR' ? 'Votre avis compte' : 'Your opinion matters'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {locale === 'es-ES' ? '¿Qué te han parecido los productos de tu pedido?' : locale === 'fr-FR' ? 'Que pensez-vous des articles de votre commande ?' : 'What did you think of the products in your order?'}
            </h3>
            <p className="text-xs text-neutral-300 max-w-xl">
              {locale === 'es-ES' ? 'Califica cada artículo con estrellas de 0 a 5 y deja un breve comentario para actualizar el ranking oficial de la tienda.' : locale === 'fr-FR' ? 'Évaluez chaque article avec des étoiles de 0 à 5 et laissez un avis pour mettre à jour le classement officiel de la boutique.' : 'Rate each item with stars from 0 to 5 and leave a short comment to update the store ranking.'}
            </p>
          </div>

          {order.items?.[0] && !reviewedProductIds.includes(order.items[0].productId || order.items[0].id) && (
            <button
              onClick={() => setSelectedProductToReview(order.items[0])}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-white text-neutral-900 hover:bg-neutral-100 text-xs font-bold transition-all shadow-xs flex items-center gap-2"
            >
              <span>⭐ {locale === 'es-ES' ? 'Dejar Opinión y Calificar' : locale === 'fr-FR' ? 'Laisser un Avis' : 'Leave a Review'}</span>
            </button>
          )}
        </div>
      )}

      {/* 4. Bloque Principal: Artículos Adquiridos y Valoraciones */}
      <div className="bg-white p-5 sm:p-7 rounded-xl border border-neutral-200 shadow-xs space-y-6">
        <div>
          <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider mb-4">
            {locale === 'es-ES' ? 'Artículos del Pedido' : locale === 'fr-FR' ? 'Articles de la Commande' : 'Order Items'} ({order.items?.length || 0})
          </h3>

          <div className="divide-y divide-neutral-100">
            {order.items?.map((item, idx) => {
              const pId = item.productId || item.id || `item-${idx}`;
              const isReviewed = reviewedProductIds.includes(pId);

              return (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between py-4 first:pt-0 last:pb-0 gap-4">
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 bg-neutral-100 rounded-lg overflow-hidden shrink-0 border border-neutral-200">
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover object-center" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400">
                          IMG
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm sm:text-base text-neutral-900 truncate">
                        {translate(item.name)}
                      </p>
                      {item.options && item.options.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {item.options.map((opt, oIdx) => (
                            <span
                              key={oIdx}
                              className="inline-flex items-center text-[10px] sm:text-xs font-medium bg-neutral-100 text-neutral-700 px-2 py-0.5 rounded border border-neutral-200"
                            >
                              {opt.name}: <strong className="ml-1 text-neutral-900">{opt.value}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-neutral-500 mt-1">
                        {locale === 'es-ES' ? 'Cantidad' : locale === 'fr-FR' ? 'Quantité' : 'Quantity'}: <strong className="text-neutral-800">{item.quantity}</strong> · {locale === 'es-ES' ? 'Precio unitario' : locale === 'fr-FR' ? 'Prix unitaire' : 'Unit price'}: {formatCurrency(item.price)}
                      </p>
                    </div>
                  </div>

                  {/* Acciones de valoración y Precio */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 self-end sm:self-center shrink-0">
                    {/* Botón de Feedback / Valorar */}
                    {isReviewed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                        <span>✓</span> {locale === 'es-ES' ? 'Calificado con éxito' : locale === 'fr-FR' ? 'Évalué avec succès' : 'Successfully reviewed'} ⭐
                      </span>
                    ) : (
                      <button
                        onClick={() => setSelectedProductToReview({ ...item, id: pId })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-900 hover:text-white hover:border-neutral-900 text-neutral-700 text-xs font-semibold transition-all shadow-2xs"
                      >
                        <span className="text-amber-500">★</span>
                        <span>{locale === 'es-ES' ? 'Opinar (0-5★)' : locale === 'fr-FR' ? 'Avis (0-5★)' : 'Review (0-5★)'}</span>
                      </button>
                    )}

                    <p className="font-bold text-sm sm:text-base text-neutral-900 text-right">
                      {formatCurrency(item.price * item.quantity)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 5. Doble Columna: Lugar de Entrega y Desglose Económico */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-neutral-100">
          {/* Columna Izquierda: Punto de Entrega */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
              {locale === 'es-ES' ? 'Destino de Entrega' : locale === 'fr-FR' ? 'Destination de Livraison' : 'Delivery Destination'}
            </h3>

            {order.pickupPoint ? (
              <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-neutral-900 flex items-center gap-1.5">
                    <span>📍</span> Taquilla InPost 24/7
                  </span>
                  <span className="text-[10px] bg-emerald-50 text-emerald-800 font-semibold px-2 py-0.5 rounded border border-emerald-200">
                    PUDO Locker
                  </span>
                </div>

                <div className="space-y-0.5">
                  <p className="font-semibold text-neutral-900 text-xs sm:text-sm">
                    {order.pickupPoint.pointName}
                  </p>
                  <p className="text-xs text-neutral-600">
                    {order.pickupPoint.pointAddress}
                  </p>
                  <p className="text-xs text-neutral-600">
                    {order.pickupPoint.pointPostalCode} {order.pickupPoint.pointCity}
                  </p>
                </div>

                <p className="text-[11px] text-neutral-500 pt-2 border-t border-neutral-200/60 italic">
                  📲 Recibirás un SMS con tu código PIN de 6 dígitos cuando el transportista deposite el paquete en la taquilla.
                </p>
              </div>
            ) : order.shippingAddress ? (
              <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-neutral-900 flex items-center gap-1.5">
                    <span>🏠</span> {locale === 'es-ES' ? 'Entrega en Domicilio' : locale === 'fr-FR' ? 'Livraison à Domicile' : 'Home Delivery'}
                  </span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                    isUnstamped 
                      ? "bg-amber-50 text-amber-900 border-amber-200" 
                      : "bg-blue-50 text-blue-800 border-blue-200"
                  }`}>
                    {isUnstamped 
                      ? (locale === 'es-ES' ? "Sin franqueo (Modo Prueba)" : locale === 'fr-FR' ? "Sans affranchissement" : "Unstamped Post")
                      : (currentOrder.carrier || order.carrier || (locale === 'es-ES' ? "Transportista asignado" : locale === 'fr-FR' ? "Transporteur assigné" : "Assigned carrier"))}
                  </span>
                </div>

                <div className="space-y-0.5 text-xs sm:text-sm">
                  <p className="font-semibold text-neutral-900">
                    {order.shippingAddress.firstName} {order.shippingAddress.lastName}
                  </p>
                  <p className="text-neutral-600">{order.shippingAddress.address}</p>
                  <p className="text-neutral-600">
                    {order.shippingAddress.postalCode} {order.shippingAddress.city}, {order.shippingAddress.country}
                  </p>
                  {order.shippingAddress.phone && (
                    <p className="text-[11px] text-neutral-500 font-mono pt-1">
                      📞 {order.shippingAddress.phone}
                    </p>
                  )}
                </div>

                <p className="text-[11px] text-neutral-500 pt-2 border-t border-neutral-200/60 italic">
                  📦 {locale === 'es-ES' ? 'Entrega directa por mensajero en la puerta del domicilio indicado.' : locale === 'fr-FR' ? 'Livraison directe par coursier à l\'adresse indiquée.' : 'Direct courier delivery to your specified home address.'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-neutral-500 italic">Sin dirección especificada.</p>
            )}

            {order.trackingNumber ? (
              <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-neutral-500 font-medium">
                    {isUnstamped ? (locale === 'es-ES' ? 'Sin franqueo' : 'Unstamped') : (order.carrier || (locale === 'es-ES' ? 'Transportista' : 'Carrier'))}:
                  </span>
                  <span className="font-mono font-bold text-neutral-900 bg-white px-2.5 py-1 rounded border border-neutral-200 select-all tracking-wider">
                    {order.trackingNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyTracking(order.trackingNumber)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 active:scale-95 transition-all cursor-pointer shadow-2xs"
                    title={locale === 'es-ES' ? 'Copiar número de seguimiento' : 'Copy tracking number'}
                  >
                    {copiedTracking ? (
                      <>
                        <span className="text-emerald-600 font-bold">✓</span>
                        <span className="text-emerald-700 font-bold">{locale === 'es-ES' ? '¡Copiado!' : 'Copied!'}</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5 text-neutral-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        <span>{locale === 'es-ES' ? 'Copiar' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>
                {resolvedTrackingUrl ? (
                  <a
                    href={resolvedTrackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-neutral-900 font-semibold hover:underline group shrink-0"
                  >
                    <span>{locale === 'es-ES' ? 'Rastrear estado del envío' : locale === 'fr-FR' ? "Suivre l'état de l'envoi" : 'Track shipment status'}</span>
                    <span className="group-hover:translate-x-0.5 transition-transform">↗</span>
                  </a>
                ) : (
                  <span className="text-neutral-500 italic text-[11px]">
                    {locale === 'es-ES' ? 'Sin seguimiento telemático' : 'No online tracking'}
                  </span>
                )}
              </div>
            ) : isUnstamped ? (
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between text-xs text-neutral-600">
                <span className="flex items-center gap-1.5">
                  <span>✉️</span> {locale === 'es-ES' ? 'Envío sin franqueo (Carta ordinaria) · Sin seguimiento telemático' : 'Unstamped letter · No online tracking'}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider bg-neutral-200 text-neutral-700 px-2 py-0.5 rounded">
                  {locale === 'es-ES' ? 'Modo Prueba' : 'Test Mode'}
                </span>
              </div>
            ) : null}
          </div>

          {/* Columna Derecha: Resumen de Costes */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
              {locale === 'es-ES' ? 'Resumen del Pedido' : locale === 'fr-FR' ? 'Résumé de la Commande' : 'Order Summary'}
            </h3>

            <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2.5 text-xs sm:text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>{locale === 'es-ES' ? 'Subtotal artículos' : locale === 'fr-FR' ? 'Sous-total articles' : 'Items subtotal'}</span>
                <span className="font-medium text-neutral-900">
                  {formatCurrency(order.subtotal !== undefined ? order.subtotal : order.total)}
                </span>
              </div>

              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium bg-emerald-50/70 p-2 rounded-lg border border-emerald-100">
                  <span className="flex items-center gap-1">
                    🏷️ {locale === 'es-ES' ? 'Descuento 1.er Pedido' : 'First Order Discount'} ({order.discountCode || 'PROMO'})
                  </span>
                  <span className="font-bold">-{formatCurrency(order.discount)}</span>
                </div>
              )}

              <div className="flex justify-between text-neutral-600">
                <span>
                  {locale === 'es-ES' ? 'Envío' : locale === 'fr-FR' ? 'Livraison' : 'Shipping'} ({order.shippingMethod === "inpost_pudo" ? (locale === 'es-ES' ? "Taquilla InPost" : locale === 'fr-FR' ? "Locker InPost" : "InPost Locker") : (locale === 'es-ES' ? "A Domicilio" : locale === 'fr-FR' ? "À Domicile" : "Home Delivery")})
                </span>
                <span className="font-medium text-neutral-900">
                  {formatCurrency(
                    order.shippingCost !== undefined
                      ? order.shippingCost
                      : order.shipping !== undefined
                      ? order.shipping
                      : 0
                  )}
                </span>
              </div>

              {order.paymentFee > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>{locale === 'es-ES' ? 'Gastos de gestión de pago' : locale === 'fr-FR' ? 'Frais de gestion de paiement' : 'Payment processing fee'}</span>
                  <span className="font-medium text-neutral-900">
                    +{formatCurrency(order.paymentFee)}
                  </span>
                </div>
              )}

              {isLogisticsCancelled && (
                <div className="flex justify-between text-emerald-800 font-semibold bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                  <span className="flex items-center gap-1.5">
                    <span>💳</span>
                    <span>Reembolso de Pago (Error Logístico)</span>
                  </span>
                  <span>-{formatCurrency(order.totalRefunded || order.total || 0)}</span>
                </div>
              )}

              <div className="flex justify-between items-baseline pt-3 border-t border-neutral-200 text-sm sm:text-base font-bold text-neutral-900">
                <span>{locale === 'es-ES' ? 'Total abonado' : locale === 'fr-FR' ? 'Total payé' : 'Total paid'}</span>
                <span className="text-lg font-black">{formatCurrency(order.total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Ventana Modal de Valoración y Feedback */}
      <ProductReviewModal
        isOpen={!!selectedProductToReview}
        onClose={() => setSelectedProductToReview(null)}
        product={selectedProductToReview}
        orderId={currentOrder.id}
        onReviewSubmitted={(rev) => {
          setReviewedProductIds((prev) => [...prev, rev.productId]);
        }}
      />

      {/* Ventana Modal de Cancelación y Reembolso Stripe */}
      <CancelOrderModal
        order={currentOrder}
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        onOrderCancelled={(updated) => setCurrentOrder(updated)}
      />

      {/* Ventana Modal de Desistimiento en Línea (Directiva UE 2023/2673) */}
      <WithdrawalModal
        order={currentOrder}
        isOpen={isWithdrawalModalOpen}
        onClose={() => setIsWithdrawalModalOpen(false)}
        onWithdrawalSubmitted={(updatedOrder, returnReq) => {
          setCurrentOrder(updatedOrder);
          if (returnReq) setReturnDetails(returnReq);
        }}
      />
    </div>
  );
}
