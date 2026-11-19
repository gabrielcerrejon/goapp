"use client";
import { useState } from "react";
import Link from "next/link";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import {
  getCarrierTrackingUrl,
  isUnstampedPost,
  isOrderInReturn,
  canAdminCancelOrder,
  isProcessedWithOtherSendcloudApi,
} from "@/services/shipping";

export function formatPaymentMethodString(pm) {
  if (!pm) return 'Tarjeta bancaria';
  if (typeof pm === 'string') return pm;
  if (typeof pm === 'object') {
    const brand = pm.brand ? pm.brand.charAt(0).toUpperCase() + pm.brand.slice(1) : (pm.type ? pm.type.toUpperCase() : 'Tarjeta');
    const last4 = pm.last4 ? ` •••• ${pm.last4}` : '';
    return `${brand}${last4}`.trim() || 'Tarjeta bancaria';
  }
  return String(pm);
}

export function hasSendcloudTakenControl(orderData) {
  if (!orderData) return false;
  const statusId = Number(orderData.sendcloudStatusId ?? orderData.statusId);
  // Estados de Sendcloud donde el paquete ya está con transportista / en ruta / en taquilla / entregado:
  // 3 (En route to sorting center), 4, 5, 6, 7 (Handover/Sorting), 11 (Delivered), 12 (Awaiting pickup), 22 (Driver en route), 62 (Sorting), 91 (En route)
  if ([3, 4, 5, 6, 7, 11, 12, 22, 62, 91].includes(statusId)) {
    return true;
  }
  const shipStatus = String(orderData.shippingStatus || '').toLowerCase();
  if (['enviado', 'shipped', 'en tránsito', 'in_transit', 'listo para recoger', 'entregado', 'delivered'].includes(shipStatus)) {
    return true;
  }
  const ordStatus = String(orderData.status || '').toLowerCase();
  if (['shipped', 'in_transit', 'delivered'].includes(ordStatus)) {
    return true;
  }
  return false;
}

export default function OrderDetailAdmin({ order, onUpdateStatus }) {
  const { formatCurrency } = useCurrency();
  const { locale = 'es' } = useI18n();
  const [status, setStatus] = useState(order?.status || 'processing');
  if (!order) return null;

  const shippingCost = order.shippingCost !== undefined ? order.shippingCost : (order.shipping !== undefined ? order.shipping : 0);
  const subtotal = order.subtotal !== undefined ? order.subtotal : order.total;

  const getShippingBadge = (st) => {
    const isOtherApi = isProcessedWithOtherSendcloudApi(currentOrder);
    let label = st || "Pendiente";
    let badgeColor = "bg-white/75 text-slate-800 border border-white/90";
    switch (st) {
      case "label_created":
        label = "Etiqueta Creada";
        badgeColor = "bg-blue-50/15 text-blue-800 border border-blue-300/60";
        break;
      case "in_transit":
        label = "En Tránsito";
        badgeColor = "bg-amber-50/15 text-amber-800 border border-amber-300/60";
        break;
      case "ready_for_pickup":
        label = "En Taquilla InPost";
        badgeColor = "bg-purple-50/15 text-purple-800 border border-purple-300/60";
        break;
      case "delivered":
        label = "Entregado";
        badgeColor = "bg-emerald-50/15 text-emerald-800 border border-emerald-300/60";
        break;
      case "entregado al repartidor":
        label = "Entregado al repartidor";
        badgeColor = "bg-blue-50/15 text-blue-800 border border-blue-300/60";
        break;
      case "en proceso de devolución":
        label = "En proceso de devolución";
        badgeColor = "bg-amber-50/15 text-amber-800 border border-amber-300/60";
        break;
    }

    if (isOtherApi) {
      return (
        <div className="flex flex-col items-start gap-0.5">
          <span className="text-[10px] text-slate-500 font-mono italic">
            (procesado con otra api de sendcloud)
          </span>
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-white/75 text-slate-600 border border-slate-300/80">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            {label}
          </span>
        </div>
      );
    }
    return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold backdrop-blur-md ${badgeColor}`}>{label}</span>;
  };

  const [isGeneratingLabel, setIsGeneratingLabel] = useState(false);
  const [currentOrder, setCurrentOrder] = useState(order);
  const isRefunded =
    String(currentOrder?.status || '').toLowerCase().trim() === 'refunded' ||
    String(currentOrder?.status || '').toLowerCase().trim() === 'reembolsado' ||
    currentOrder?.payment?.status === 'refunded' ||
    currentOrder?.stripePaymentStatus === 'refunded' ||
    currentOrder?.refundStatus === 'succeeded' ||
    currentOrder?.syncBadge === 'REFUNDED' ||
    currentOrder?.isLocked === true ||
    currentOrder?.locked === true ||
    currentOrder?.cannotBeModified === true ||
    (typeof currentOrder?.refundAmount === 'number' && currentOrder.refundAmount > 0) ||
    (typeof currentOrder?.refundedAmount === 'number' && currentOrder.refundedAmount > 0);

  const isCanceled =
    !isRefunded &&
    (String(currentOrder?.status || '').toLowerCase().includes('cancel') ||
     String(currentOrder?.shippingStatus || '').toLowerCase().includes('cancel') ||
     currentOrder?.stockRestored === true);
  const [billingError, setBillingError] = useState(
    order?.sendcloudError ||
      (order?.shippingError &&
      (order.shippingError.includes('método de pago') || order.shippingError.includes('no_valid_payment_method'))
        ? order.shippingError
        : null)
  );

  const activeParcelId = currentOrder.sendcloud_parcel_id || currentOrder.parcelId;
  const labelPdfUrl = activeParcelId ? `/api/sendcloud/label/${activeParcelId}` : currentOrder.shippingLabelUrl;

  const handleGenerateLabel = async () => {
    setIsGeneratingLabel(true);
    try {
      const auth = (await import("@/lib/firebase/client")).auth;
      const token = await auth.currentUser?.getIdToken();

      const res = await fetch(`/api/admin/orders/${order.id}/generate-label`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setBillingError(null);
        setCurrentOrder((prev) => ({
          ...prev,
          sendcloud_parcel_id: data.parcelId,
          parcelId: data.parcelId,
          shippingLabelUrl: data.shippingLabelUrl,
          trackingNumber: data.trackingNumber,
          carrier: data.carrier,
          shippingStatus: "label_created",
        }));
        const toast = (await import("react-hot-toast")).default;
        toast.success("¡Etiqueta de mensajería generada con éxito!");
      } else {
        const errorMsg = data.error || "Error al generar la etiqueta";
        if (
          data.code === 'no_valid_payment_method' ||
          errorMsg.includes('no tienes un método de pago válido') ||
          errorMsg.includes('no_valid_payment_method')
        ) {
          setBillingError(errorMsg);
        }
        const toast = (await import("react-hot-toast")).default;
        toast.error(errorMsg, { duration: 8000 });
      }
    } catch (err) {
      console.error("Error generando etiqueta:", err);
      const toast = (await import("react-hot-toast")).default;
      toast.error("Error al conectar con el servidor logístico");
    } finally {
      setIsGeneratingLabel(false);
    }
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-6 p-4 sm:p-6">
      {/* Alerta de Error de Método de Pago de Sendcloud */}
      {billingError && (
        <div className="p-4 bg-amber-50/15 backdrop-blur-xl border border-amber-300/80 rounded-2xl text-amber-950 text-xs sm:text-sm flex items-start gap-3 shadow-xs">
          <span className="text-2xl flex-shrink-0">⚠️</span>
          <div className="flex-1">
            <p className="font-bold text-amber-900 text-sm">Aviso de Facturación de Sendcloud</p>
            <p className="mt-1 leading-relaxed text-amber-900">{billingError}</p>
            <div className="mt-2.5">
              <a
                href="https://panel.sendcloud.sc/v2/user/billing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 underline hover:text-black"
              >
                Configuración &gt; Facturación en Sendcloud ↗
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start border-b border-white/70 pb-4 sm:pb-6 gap-3 sm:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 break-all">Pedido #{currentOrder.id}</h2>
            <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-bold bg-slate-900 text-white shadow-2xs">
              Pedido #{currentOrder.userOrderNumber || 1} del cliente
            </span>
            {currentOrder.discountCode && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-800 border border-emerald-300/60">
                🏷️ {currentOrder.discountCode}
              </span>
            )}
            {currentOrder.shippingStatus && getShippingBadge(currentOrder.shippingStatus)}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">Realizado: {new Date(currentOrder.createdAt?.seconds ? currentOrder.createdAt.seconds * 1000 : currentOrder.createdAt).toLocaleString()}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Botón Directo para Descargar / Imprimir Etiqueta PDF generada con Sendcloud */}
          {activeParcelId || currentOrder.shippingLabelUrl ? (
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              {isProcessedWithOtherSendcloudApi(currentOrder) ? (
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-[10px] text-slate-500 font-mono italic">
                    (procesado con otra api de sendcloud)
                  </span>
                  <span
                    title="Etiqueta procesada con otra API de Sendcloud"
                    className="px-4 py-2 bg-white/60 text-slate-400 border border-white/80 rounded-full text-xs sm:text-sm font-bold cursor-not-allowed flex items-center gap-1.5 opacity-75"
                  >
                    <span>🖨️</span>
                    <span>Etiqueta PDF (Otra API)</span>
                  </span>
                </div>
              ) : (
                <a
                  href={labelPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-initial justify-center bg-gradient-to-b from-slate-800 to-slate-950 hover:from-slate-700 hover:to-slate-900 text-white px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shadow-[0_6px_16px_-4px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.2)] text-center"
                >
                  <span>🖨️</span>
                  <span>Descargar / Imprimir Etiqueta PDF</span>
                </a>
              )}
              {!isProcessedWithOtherSendcloudApi(currentOrder) && (
                <button
                  type="button"
                  onClick={handleGenerateLabel}
                  disabled={isGeneratingLabel || isRefunded || isCanceled}
                  title="Regenerar etiqueta"
                  className="px-3 py-2 bg-white/75 hover:bg-white text-slate-700 rounded-full text-xs font-medium border border-white/90 shadow-2xs transition-colors disabled:opacity-50"
                >
                  {isGeneratingLabel ? "..." : "🔄"}
                </button>
              )}
            </div>
          ) : sendcloudStatus?.configured === false ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/80 rounded-full bg-white/60 text-xs font-semibold text-slate-600 shadow-2xs" title="Credenciales no configuradas">
              <span>📦</span>
              <span>Sendcloud no conectado. No data.</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGenerateLabel}
              disabled={isGeneratingLabel || isCanceled || isRefunded}
              className="w-full sm:w-auto justify-center bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-white px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-[0_6px_16px_-4px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.3)]"
            >
              {isGeneratingLabel ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-white" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <span>Generando...</span>
                </>
              ) : (
                <>
                  <span>📦</span>
                  <span>Generar Etiqueta Sendcloud</span>
                </>
              )}
            </button>
          )}

          {isRefunded ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-purple-300/70 rounded-full bg-purple-50/15 backdrop-blur-md text-xs sm:text-sm font-semibold text-purple-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] cursor-default" title="Pedido reembolsado en Stripe: inmutable">
              <span>↩️</span>
              <span>Reembolsado en Stripe (Inmutable)</span>
            </div>
          ) : isCanceled ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-300/70 rounded-full bg-rose-50/15 backdrop-blur-md text-xs sm:text-sm font-semibold text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] cursor-not-allowed" title="Pedido cancelado: inmutable en todas las capas">
              <span>🔒</span>
              <span>Cancelado (Inmutable)</span>
            </div>
          ) : isOrderInReturn(currentOrder) ? (
            <div className="flex flex-col items-start gap-1">
              {isProcessedWithOtherSendcloudApi(currentOrder) && (
                <span className="text-[10px] text-slate-500 font-mono italic">
                  (procesado con otra api de sendcloud)
                </span>
              )}
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-xs ${
                  isProcessedWithOtherSendcloudApi(currentOrder)
                    ? "bg-white/75 text-slate-600 border border-slate-300/80"
                    : "bg-amber-50/15 text-amber-900 border border-amber-300/70"
                }`}>
                  <span>↩️</span>
                  <span>En proceso de devolución</span>
                </span>
                <Link
                  href={`/${locale}/admin/returns?orderId=${currentOrder.id}`}
                  className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs sm:text-sm font-bold rounded-full shadow-xs transition"
                >
                  Ver en Devoluciones ↗
                </Link>
              </div>
            </div>
          ) : hasSendcloudTakenControl(currentOrder) ? (
            <div className="flex flex-col items-start gap-1">
              {isProcessedWithOtherSendcloudApi(currentOrder) && (
                <span className="text-[10px] text-slate-500 font-mono italic">
                  (procesado con otra api de sendcloud)
                </span>
              )}
              <div className={`inline-flex items-center gap-1.5 px-3.5 py-2 border rounded-full text-xs sm:text-sm font-semibold shadow-xs ${
                isProcessedWithOtherSendcloudApi(currentOrder)
                  ? "bg-white/75 text-slate-600 border border-slate-300/80"
                  : "bg-amber-50/15 text-amber-900 border border-amber-300/70"
              }`} title="El paquete ha sido recogido por Sendcloud: el estado solo lo actualiza el webhook logístico">
                <span>📦</span>
                <span>En manos de Sendcloud (Control Logístico Activo)</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <select value={status} onChange={e=>setStatus(e.target.value)} className="flex-1 sm:flex-initial rounded-full border-white/90 border px-3.5 py-2 text-xs sm:text-sm bg-white/80 ring-1 ring-black/[0.05] font-semibold">
                <option value="processing">Confirmado / Por enviar</option>
                {canAdminCancelOrder(currentOrder) && (
                  <option value="cancelled">Cancelar y reembolsar</option>
                )}
              </select>
              <button onClick={() => onUpdateStatus && onUpdateStatus(status)} className="px-4 py-2 bg-white/80 text-slate-900 border border-white/90 ring-1 ring-black/[0.05] rounded-full text-xs sm:text-sm font-semibold hover:bg-white transition-colors cursor-pointer shadow-2xs">Actualizar</button>
            </div>
          )}
        </div>
      </div>
      
      <div>
        <h3 className="font-bold text-slate-900 mb-4 uppercase tracking-wider text-xs">Artículos del Pedido</h3>
        <div className="space-y-3">
          {order.items?.map((item, idx) => (
            <div key={idx} className="flex items-center text-sm p-3 rounded-2xl bg-white/60 backdrop-blur-md border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
              <div className="w-12 h-12 bg-slate-100 rounded-xl mr-4 flex-shrink-0 overflow-hidden border border-white/80">
                {item.image ? <img src={item.image} alt={item.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">IMG</div>}
              </div>
              <div className="flex-1">
                <p className="font-semibold text-slate-900">{item.name}</p>
                {item.options && item.options.length > 0 && (
                  <p className="text-xs text-slate-500">
                    {item.options.map(o => `${o.name}: ${o.value}`).join(', ')}
                  </p>
                )}
                <p className="text-xs text-slate-500">Cant: {item.quantity}</p>
              </div>
              <div className="font-bold text-slate-900 text-right">
                {formatCurrency(item.price * item.quantity)}
              </div>
            </div>
          ))}
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 pt-2">
        {/* Bloque Logístico y Punto de Recogida */}
        <div>
          <h3 className="font-bold text-slate-900 mb-4 uppercase tracking-wider text-xs">Logística y Destino</h3>
          <p className="text-sm mb-2 break-all"><span className="text-slate-500">UID:</span> {order.uid}</p>

          {/* Si el comprador seleccionó taquilla o punto InPost */}
          {order.pickupPoint ? (
            <div className="bg-white/60 backdrop-blur-xl p-4 rounded-2xl border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] space-y-2 mb-3">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1">
                  <span>📍</span> Taquilla / Punto InPost
                </span>
                <span className="text-[10px] bg-emerald-500/15 text-emerald-800 border border-emerald-300/60 font-semibold px-2.5 py-0.5 rounded-full">
                  PUDO Locker
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{order.pickupPoint.pointName}</p>
              <p className="text-xs text-slate-600">{order.pickupPoint.pointAddress}</p>
              <p className="text-xs text-slate-600">{order.pickupPoint.pointPostalCode} {order.pickupPoint.pointCity}</p>
              {order.pickupPoint.pointId && (
                <p className="text-[11px] text-slate-500 font-mono">ID: {order.pickupPoint.pointId}</p>
              )}
            </div>
          ) : order.shippingAddress ? (
            <div className="bg-white/60 backdrop-blur-xl p-4 rounded-2xl border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] space-y-2 mb-3">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1">
                  <span>🏠</span> Entrega en Domicilio
                </span>
                <span className="text-[10px] bg-blue-50/15 text-blue-800 border border-blue-300/60 font-semibold px-2.5 py-0.5 rounded-full">
                  {isUnstampedPost(order) ? "Sin franqueo (Modo Prueba)" : (order.carrier || "Sendcloud")}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{order.shippingAddress.firstName} {order.shippingAddress.lastName}</p>
              <p className="text-xs text-slate-600">{order.shippingAddress.address}</p>
              <p className="text-xs text-slate-600">{order.shippingAddress.postalCode} {order.shippingAddress.city}, {order.shippingAddress.country}</p>
              {order.shippingAddress.phone && (
                <p className="text-[11px] text-slate-500 font-mono">📞 {order.shippingAddress.phone}</p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 mb-3">Sin dirección registrada.</p>
          )}

          {/* Factura Oficial Solicitada */}
          {order.invoiceData?.required && (
            <div className="bg-amber-500/10 backdrop-blur-xl p-4 rounded-2xl border border-amber-300/70 space-y-2 mb-3">
              <div className="flex justify-between items-start">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <span>📄</span> Factura Oficial Ordinaria Solicitada
                </span>
                <span className="text-[10px] bg-amber-500/20 text-amber-900 font-bold px-2.5 py-0.5 rounded-full">
                  Empresa / Autónomo
                </span>
              </div>
              <div className="text-xs text-slate-800 space-y-1">
                <div><span className="text-slate-500">Razón Social:</span> <strong className="font-semibold">{order.invoiceData.legalName}</strong></div>
                <div><span className="text-slate-500">NIF / CIF:</span> <strong className="font-mono">{order.invoiceData.taxId}</strong></div>
                {order.invoiceData.billingAddress && (
                  <div>
                    <span className="text-slate-500">Dirección Fiscal:</span>{" "}
                    <span>{order.invoiceData.billingAddress.street || order.invoiceData.billingAddress.address}, {order.invoiceData.billingAddress.postalCode} {order.invoiceData.billingAddress.city} ({order.invoiceData.billingAddress.country || "España"})</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Información de Seguimiento */}
          {currentOrder.trackingNumber && !isUnstampedPost(currentOrder) && (
            <div className="bg-white/60 backdrop-blur-xl p-3.5 rounded-2xl border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] text-xs flex justify-between items-center">
              <div>
                <span className="text-slate-500">{currentOrder.carrier || "Transportista"}: </span>
                <strong className="text-slate-900 font-mono">{currentOrder.trackingNumber}</strong>
              </div>
              <a
                href={
                  currentOrder.trackingUrl ||
                  (currentOrder.carrier
                    ? getCarrierTrackingUrl(currentOrder.trackingNumber, currentOrder.carrier)
                    : (currentOrder.trackingNumber
                        ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(currentOrder.trackingNumber)}`
                        : '#'))
                }
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-600 hover:underline font-bold"
              >
                Rastrear estado del envío ↗
              </a>
            </div>
          )}
          {isUnstampedPost(currentOrder) && (
            <div className="bg-white/60 backdrop-blur-xl p-3.5 rounded-2xl border border-white/85 text-xs flex justify-between items-center text-slate-500">
              <span>✉️ Envío sin franqueo (Carta ordinaria) · Sin seguimiento telemático</span>
              <span className="text-[10px] font-bold bg-slate-200/80 text-slate-700 px-2 py-0.5 rounded-full">Modo Prueba</span>
            </div>
          )}
        </div>

          {/* Totales con desglose de portes */}
          <div>
            <h3 className="font-bold text-slate-900 mb-4 uppercase tracking-wider text-xs">Totales del Pedido</h3>
            <div className="space-y-2 text-sm bg-white/60 backdrop-blur-xl p-4 rounded-2xl border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium bg-emerald-500/10 p-2 rounded-xl border border-emerald-300/60">
                  <span>Descuento 1.er Pedido ({order.discountCode || 'PROMO'})</span>
                  <span className="font-bold">-{formatCurrency(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Envío ({order.shippingMethod === 'inpost_pudo' ? 'Taquilla InPost' : 'Domicilio'})</span>
                <span className="font-medium text-slate-900">{formatCurrency(shippingCost)}</span>
              </div>
              {order.paymentFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Gastos de gestión de pago ({order.paymentFeePercentage || 2}%)</span>
                  <span className="font-medium text-slate-900">+{formatCurrency(order.paymentFee)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 pt-3 border-t border-white/70 text-base">
                <span>Total Cobrado</span>
                <span>{formatCurrency(order.total)}</span>
              </div>
            </div>

            {/* Tarjeta de Auditoría Financiera de Stripe (Fuente de la Verdad — Obsidian Liquid Glass) */}
            <div className="admin-navy-sidebar mt-4 p-4 rounded-2xl border border-white/15 bg-[#0A1128] backdrop-blur-2xl text-white space-y-3 shadow-[0_16px_36px_-8px_rgba(2,6,23,0.3),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-base">💳</span>
                  <span className="text-xs font-bold tracking-tight text-white uppercase">
                    Auditoría Financiera Stripe
                  </span>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                  isRefunded
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    : order.stripePaymentStatus === 'failed'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                }`}>
                  {isRefunded ? '↩️ Reembolsado en Stripe' : order.stripePaymentStatus === 'failed' ? '❌ Fallido' : '⚡ 100% Verificado'}
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                {order.stripePaymentIntentId && (
                  <div className="flex justify-between items-center text-slate-300">
                    <span className="text-slate-400">ID Pago Stripe:</span>
                    <a
                      href={`https://dashboard.stripe.com/payments/${order.stripePaymentIntentId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-amber-300 hover:underline inline-flex items-center gap-1"
                    >
                      <span>{order.stripePaymentIntentId.slice(0, 16)}...</span>
                      <span className="text-[10px]">↗</span>
                    </a>
                  </div>
                )}

                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-400">Método de pago:</span>
                  <span className="font-semibold text-white">
                    {formatPaymentMethodString(currentOrder?.stripePaymentMethod || order?.stripePaymentMethod || order?.paymentMethod)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-400">Importe Bruto:</span>
                  <span className="font-mono font-bold text-white">
                    {formatCurrency(order.stripeGrossAmountCents || order.total || 0)}
                  </span>
                </div>

                {isRefunded && (
                  <div className="flex justify-between text-purple-300">
                    <span className="text-slate-400">Importe Reembolsado:</span>
                    <span className="font-mono font-bold text-purple-300">
                      -{formatCurrency(order.refundedCents || (order.refundAmount ? order.refundAmount * 100 : order.total) || 0)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-amber-300">
                  <span className="text-slate-400">Comisión exacta Stripe:</span>
                  <span className="font-mono font-semibold">
                    -{formatCurrency(order.stripeFeeCents || Math.round((order.stripeFee || 0) * 100))}
                  </span>
                </div>

                <div className="flex justify-between text-emerald-400 font-bold pt-2 border-t border-white/10 text-sm">
                  <span>Beneficio Neto Real:</span>
                  <span className="font-mono">
                    {formatCurrency(order.stripeNetCents || Math.round((order.stripeNet || (order.total / 100)) * 100))}
                  </span>
                </div>

                {order.stripeBalanceTransactionId && (
                  <div className="pt-1 text-[10px] text-slate-400 font-mono truncate">
                    Txn: {order.stripeBalanceTransactionId}
                  </div>
                )}
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}
