"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import { isProcessedWithOtherSendcloudApi } from "@/lib/shipping/trackingUrl";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import toast from "react-hot-toast";
import {
  RotateCcw,
  PackageCheck,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  AlertCircle,
  SlidersHorizontal,
  Eye,
  ExternalLink,
  FileDown,
  X,
  Calendar,
  ArrowRight,
  ShieldCheck,
  User as UserIcon,
  Tag,
  DollarSign,
  Maximize2,
  CreditCard,
  XCircle,
} from "lucide-react";

const STATUS_FILTERS = [
  { id: "all", label: "Todas" },
  { id: "pending", label: "Pendientes" },
  { id: "label_generated", label: "En Proceso" },
  { id: "picked_up", label: "Entregado al Repartidor" },
  { id: "refunded", label: "Reembolsadas" },
  { id: "rejected", label: "Rechazadas" },
];

function formatRefundDisplay(ret) {
  if (!ret) return "-";
  if (typeof ret.finalRefundAmount === "number" && ret.status === "refunded") {
    return `${Number(ret.finalRefundAmount).toFixed(2)} €`;
  }
  if (typeof ret.estimatedRefundAmountCents === "number") {
    return `${(ret.estimatedRefundAmountCents / 100).toFixed(2)} €`;
  }
  const raw = Number(ret.estimatedRefundAmount);
  if (isNaN(raw) || raw <= 0) return "-";
  // En devoluciones guardadas en céntimos (ej: 100 céntimos = 1.00 €)
  if (Number.isInteger(raw) && raw >= 100) {
    return `${(raw / 100).toFixed(2)} €`;
  }
  return `${raw.toFixed(2)} €`;
}

function formatItemPrice(it) {
  if (!it) return "0.00 €";
  const raw = Number(it.price) || 0;
  const euros = (Number.isInteger(raw) && raw >= 100) ? (raw / 100) : raw;
  return `${euros.toFixed(2)} €`;
}

export default function AdminReturnsPage() {
  const { user } = useAuth();
  const { locale } = useI18n();

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.location.replace(`/${locale || "es-ES"}/admin`);
    }
  }, [locale]);

  if (true) return null;

  const [returnsList, setReturnsList] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [selectedReturn, setSelectedReturn] = useState(null);
  const [returnDetailModalOpen, setReturnDetailModalOpen] = useState(false);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [previewImage, setPreviewImage] = useState(null);

  const fetchReturns = async () => {
    setLoading(true);
    try {
      const token = await user?.getIdToken();
      const url = selectedFilter === "all"
        ? "/api/admin/returns"
        : `/api/admin/returns?status=${encodeURIComponent(selectedFilter)}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      if (!res.ok) throw new Error("Error al cargar devoluciones");
      const data = await res.json();
      setReturnsList(data.returns || []);
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Error al obtener devoluciones");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenReceiveModal = async (ret) => {
    setSelectedReturn(ret);
    setReceiveModalOpen(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch(`/api/admin/returns/${ret.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedReturn({ ...data.returnRequest, order: data.order });
      }
    } catch (_) {}
  };

  const handleConfirmReceiveAndRefund = async () => {
    if (!selectedReturn) return;
    setIsProcessingAction(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch(`/api/admin/returns/${selectedReturn.id}/receive`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ locale }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Fallo al procesar la recepción y reembolso");

      toast.success(
        `Paquete recibido en almacén. Reembolso de ${Number(data.finalRefund || 0).toFixed(2)} € emitido con éxito en Stripe.`
      );
      setReceiveModalOpen(false);
      setReturnDetailModalOpen(false);
      fetchReturns();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Error procesando recepción y reembolso");
    } finally {
      setIsProcessingAction(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchReturns();
    }
  }, [user, selectedFilter]);

  const handleOpenDetail = async (ret) => {
    setSelectedReturn(ret);
    setReturnDetailModalOpen(true);
    // Cargar detalle fresco con pedido
    try {
      const token = await user?.getIdToken();
      const res = await fetch(`/api/admin/returns/${ret.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedReturn({ ...data.returnRequest, order: data.order });
      }
    } catch (_) {}
  };

  const handleApprove = async (retId, policyOverride = null) => {
    if (!confirm("¿Deseas aprobar esta solicitud de devolución? Si la tienda asume los costes, se emitirá la etiqueta de Sendcloud de forma inmediata.")) {
      return;
    }

    setIsProcessingAction(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch(`/api/admin/returns/${retId}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          returnCostPolicyOverride: policyOverride,
          locale,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Fallo al aprobar devolución");

      toast.success(
        data.status === "label_generated"
          ? "Devolución aprobada y etiqueta de Sendcloud emitida con éxito"
          : "Devolución aprobada. Se ha remitido el enlace de pago de la etiqueta al cliente"
      );

      setReturnDetailModalOpen(false);
      fetchReturns();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Error aprobando devolución");
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      toast.error("Debes indicar el motivo del rechazo");
      return;
    }

    setIsProcessingAction(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch(`/api/admin/returns/${selectedReturn.id}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rejectionReason: rejectionReason.trim(),
          locale,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Fallo al rechazar devolución");

      toast.success("Devolución rechazada correctamente");
      setRejectionModalOpen(false);
      setReturnDetailModalOpen(false);
      setRejectionReason("");
      fetchReturns();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Error rechazando devolución");
    } finally {
      setIsProcessingAction(false);
    }
  };

  const getStatusBadge = (st, ret = null) => {
    const isOtherApi = isProcessedWithOtherSendcloudApi(ret);
    const s = String(st || "").toLowerCase();
    const map = {
      pending: {
        label: "Pendiente Revisión",
        classes: "text-slate-700",
        dot: "bg-slate-400",
      },
      approved_pending_payment: {
        label: "Esperando Pago Portes",
        classes: "text-amber-700",
        dot: "bg-amber-500",
      },
      label_generated: {
        label: "En Proceso (Etiqueta)",
        classes: "text-slate-800",
        dot: "bg-slate-700",
      },
      picked_up: {
        label: "Entregado al Repartidor",
        classes: "text-slate-800",
        dot: "bg-slate-600",
      },
      received: {
        label: "Recibido en Almacén",
        classes: "text-slate-900",
        dot: "bg-slate-900",
      },
      refunded: {
        label: "Reembolsada",
        classes: "text-emerald-700",
        dot: "bg-emerald-600",
      },
      rejected: {
        label: "Rechazada",
        classes: "text-rose-700",
        dot: "bg-rose-600",
      },
      expired: {
        label: "Expirada (5 días)",
        classes: "text-slate-400",
        dot: "bg-slate-300",
      },
    };
    const b = map[s] || {
      label: st,
      classes: "text-slate-600",
      dot: "bg-slate-400",
    };

    if (isOtherApi) {
      return (
        <div className="flex flex-col items-start gap-0.5">
          <span className="text-[10px] text-slate-400 italic">
            (procesado con otra api de sendcloud)
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
            {b.label}
          </span>
        </div>
      );
    }

    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${b.classes}`}>
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${b.dot}`} />
        {b.label}
      </span>
    );
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-6 text-slate-900 pb-12 font-sans">
      <div className="liquid-glass-panel rounded-xl overflow-hidden">
        {/* Header */}
        <header className="p-5 sm:p-7 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-heading font-bold tracking-tight text-slate-950">
              Devoluciones
            </h1>
            <span className="text-xs font-mono text-slate-500 font-semibold">
              ({returnsList.length})
            </span>
            <AdminInfoButton
              variant="light"
              title="Logística & Reembolsos"
              subtitle="Control de etiquetas Sendcloud, cargo de portes y reembolsos Stripe."
              items={[
                { label: "Registros", value: String(returnsList.length) },
                { label: "Pasarela", value: "Sendcloud + Stripe", tone: "ok" },
              ]}
              align="left"
              ariaLabel="Ver información de logística y reembolsos"
            />
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={`/${locale}/admin/settings`}
              className="corux-nav-link inline-flex items-center gap-1.5 py-1 text-slate-600 hover:text-slate-950 text-xs font-semibold tracking-tight transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span>Política</span>
            </Link>
          </div>
        </header>

        {/* Tabs editoriales sin cápsulas ni naranjas */}
        <div className="px-5 sm:px-7 pt-2 border-b border-black/[0.06] flex items-center gap-6 overflow-x-auto scrollbar-none">
          {STATUS_FILTERS.map((f) => {
            const isActive = selectedFilter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setSelectedFilter(f.id)}
                className={`pb-3 pt-2 border-b-2 text-xs tracking-tight transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-slate-950 text-slate-950 font-bold"
                    : "border-transparent text-slate-400 hover:text-slate-900 font-medium"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Table Area */}
        <div className="p-4 sm:p-7 flex-1">
          {loading ? (
            <div className="p-16 text-center text-xs font-medium text-slate-500 flex flex-col items-center justify-center gap-3">
              <div className="w-5 h-5 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
              <span>Cargando solicitudes de devolución...</span>
            </div>
          ) : returnsList.length === 0 ? (
            <div className="p-16 text-center rounded-xl border border-black/[0.06] bg-white/30 backdrop-blur-md space-y-2">
              <RotateCcw className="w-7 h-7 text-slate-400 mx-auto opacity-60" />
              <p className="text-slate-700 text-sm font-medium">
                No hay devoluciones registradas con este filtro.
              </p>
              <p className="text-xs text-slate-500">
                Las solicitudes de clientes aparecerán aquí automáticamente.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-black/[0.08] text-slate-400 font-semibold uppercase tracking-[0.08em] text-[10px] font-mono">
                  <tr>
                    <th className="py-3 pr-4">Ref Devolución</th>
                    <th className="py-3 px-4">Pedido Original</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-4">Portes</th>
                    <th className="py-3 px-4">Reembolso Est.</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 pl-4 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] text-slate-700">
                  {returnsList.map((ret) => (
                    <tr key={ret.id} className="hover:bg-white/40 transition-colors">
                      <td className="py-4 pr-4">
                        <span className="font-mono text-[11px] font-medium text-slate-600 tracking-tight tabular-nums">
                          {ret.id}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <Link
                          href={`/${locale}/admin/orders/${ret.orderId}`}
                          className="corux-nav-link inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 hover:text-slate-950"
                        >
                          #{ret.userOrderNumber || ret.orderId?.slice(-6)}
                        </Link>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-semibold text-slate-900 text-xs">{ret.customerName || "Cliente"}</p>
                        <p className="text-[11px] text-slate-500">{ret.customerEmail}</p>
                      </td>
                      <td className="py-4 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                        {ret.createdAt ? new Date(ret.createdAt).toLocaleDateString(locale) : "-"}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            ret.returnCostPolicy === "store" ? "bg-emerald-600" : "bg-amber-500"
                          }`} />
                          {ret.returnCostPolicy === "store" ? "Tienda (Gratis)" : "Cliente"}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-semibold text-slate-950 text-xs tabular-nums whitespace-nowrap">
                        {formatRefundDisplay(ret)}
                      </td>
                      <td className="py-4 px-4">
                        {getStatusBadge(ret.status, ret)}
                      </td>
                      <td className="py-4 pl-4 text-right">
                        <div className="flex items-center justify-end gap-4">
                          {ret.status === "refunded" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Reembolsado</span>
                            </span>
                          ) : (ret.status !== "rejected" && ret.status !== "cancelled") ? (
                            <button
                              onClick={() => handleOpenReceiveModal(ret)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 hover:bg-neutral-800 text-white font-semibold text-xs tracking-tight transition-colors cursor-pointer whitespace-nowrap"
                              title="Confirmar recepción física y reembolsar en Stripe"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Recibir y Reembolsar</span>
                            </button>
                          ) : null}
                          <button
                            onClick={() => handleOpenDetail(ret)}
                            className="corux-nav-link inline-flex items-center gap-1.5 py-0.5 text-slate-600 hover:text-slate-950 font-semibold text-xs tracking-tight transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ver Detalle</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Detalle de Devolución */}
      {returnDetailModalOpen && selectedReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#0e1320]/95 backdrop-blur-2xl w-full max-w-3xl rounded-3xl border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.2)] overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.03]">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#FF7A29] px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10">
                    {selectedReturn.id}
                  </span>
                  {getStatusBadge(selectedReturn.status, selectedReturn)}
                </div>
                <h2 className="text-xl font-heading font-bold text-white mt-1.5">
                  Detalle de Devolución · Pedido #{selectedReturn.userOrderNumber || selectedReturn.orderId}
                </h2>
              </div>
              <button
                onClick={() => setReturnDetailModalOpen(false)}
                className="text-neutral-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
              {/* Resumen Superior */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-md">
                <div className="space-y-0.5">
                  <span className="text-neutral-400 block text-[10px] uppercase font-semibold tracking-wider">Cliente:</span>
                  <span className="font-semibold text-white text-xs">{selectedReturn.customerName}</span>
                  <span className="text-neutral-400 block text-[11px]">{selectedReturn.customerEmail}</span>
                </div>
                <div className="space-y-0.5">
                  <span className="text-neutral-400 block text-[10px] uppercase font-semibold tracking-wider">Coste de Transporte:</span>
                  <span className="font-semibold text-white text-xs">
                    {selectedReturn.returnCostPolicy === "store" ? "Asumido por la Tienda" : "A cargo del Cliente"}
                  </span>
                  {Boolean(Number(selectedReturn.labelCost) > 0) ? (
                    <span className="text-[#FF7A29] block text-[11px] font-medium">Tarifa: {Number(selectedReturn.labelCost).toFixed(2)} €</span>
                  ) : (
                    <span className="text-emerald-400 block text-[11px] font-medium">Tarifa: 0.00 € (Sin franqueo / Gratuita)</span>
                  )}
                </div>
                <div className="space-y-0.5">
                  <span className="text-neutral-400 block text-[10px] uppercase font-semibold tracking-wider">Reembolso Previsto:</span>
                  <span className="font-bold text-emerald-400 text-base">
                    {formatRefundDisplay(selectedReturn)}
                  </span>
                </div>
              </div>

              {/* Motivo del Cliente */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] space-y-1.5 backdrop-blur-md">
                <span className="text-[10px] uppercase text-neutral-400 font-semibold tracking-wider block">
                  Motivo indicado por el cliente:
                </span>
                <p className="text-xs sm:text-sm text-neutral-200 font-medium leading-relaxed">
                  {selectedReturn.reason || "Sin observaciones específicas"}
                </p>
              </div>

              {/* Prendas a devolver */}
              <div className="space-y-2.5">
                <span className="text-[10px] uppercase text-neutral-400 font-semibold tracking-wider block">
                  Artículos seleccionados para devolución:
                </span>
                <div className="space-y-2">
                  {Array.isArray(selectedReturn.items) && selectedReturn.items.map((it, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between hover:bg-white/[0.05] transition-colors">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-white text-xs">{it.name || it.title || "Prenda"}</p>
                        <p className="text-neutral-400 text-[11px]">
                          {it.size ? `Talla: ${it.size} · ` : ""}
                          {it.quantity ? `Cant: ${it.quantity} · ` : ""}
                          <span className="font-mono text-[10px]">SKU: {it.sku || it.sendcloudSku || "SKU-DEFAULT"}</span>
                        </p>
                      </div>
                      <span className="font-semibold text-white text-xs tabular-nums">
                        {formatItemPrice(it)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fotos subidas */}
              {Array.isArray(selectedReturn.images) && selectedReturn.images.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-[10px] uppercase text-neutral-400 font-semibold tracking-wider block">
                    Fotografías aportadas por el cliente ({selectedReturn.images.length}):
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {selectedReturn.images.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        onClick={() => setPreviewImage(imgUrl)}
                        className="w-20 h-20 rounded-xl overflow-hidden border border-white/20 cursor-pointer hover:border-[#FF5E00] transition-colors relative group shadow-sm"
                      >
                        <img src={imgUrl} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[11px] font-medium gap-1">
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Ver</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Datos de Sendcloud (si la etiqueta fue generada) */}
              {selectedReturn.returnParcelId && (
                <div className={`p-4 rounded-2xl space-y-3 border backdrop-blur-md ${
                  isProcessedWithOtherSendcloudApi(selectedReturn)
                    ? "bg-[#10141D]/90 border-neutral-700/60"
                    : "bg-blue-950/20 border-blue-500/30"
                }`}>
                  {isProcessedWithOtherSendcloudApi(selectedReturn) && (
                    <div className="text-[11px] text-neutral-400 italic">
                      (procesado con otra api de sendcloud)
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold flex items-center gap-2 ${
                      isProcessedWithOtherSendcloudApi(selectedReturn) ? "text-neutral-400" : "text-blue-300"
                    }`}>
                      <Package className="w-4 h-4" />
                      <span>Datos de Etiqueta Sendcloud</span>
                    </span>
                    <span className="text-[11px] text-neutral-400">
                      Carrier: {selectedReturn.carrier || "Sendcloud"}
                    </span>
                  </div>
                  <p className="text-neutral-300 text-xs">
                    <strong className="text-white font-medium">Tracking Number:</strong>{" "}
                    <span className={`font-mono font-semibold px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 ${
                      isProcessedWithOtherSendcloudApi(selectedReturn) ? "text-neutral-400" : "text-[#FF7A29]"
                    }`}>{selectedReturn.returnTrackingNumber || selectedReturn.returnParcelId}</span>
                  </p>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {selectedReturn.returnLabelUrl && (
                      isProcessedWithOtherSendcloudApi(selectedReturn) ? (
                        <span
                          title="Etiqueta procesada con otra API de Sendcloud"
                          className="px-4 py-2 rounded-xl bg-neutral-800 text-neutral-400 font-medium text-xs border border-neutral-700 cursor-not-allowed opacity-80 inline-flex items-center gap-1.5"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Etiqueta PDF (Otra API)</span>
                        </span>
                      ) : (
                        <a
                          href={selectedReturn.returnLabelUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-b from-[#FF5E00] to-[#E05200] text-white font-semibold text-xs tracking-tight shadow-[0_2px_10px_rgba(255,94,0,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] border border-white/20 active:scale-[0.98] transition-all"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Descargar Etiqueta PDF</span>
                        </a>
                      )
                    )}
                    {selectedReturn.returnTrackingUrl && (
                      <a
                        href={selectedReturn.returnTrackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white font-medium text-xs tracking-tight border border-white/15 backdrop-blur-md active:scale-[0.98] transition-all"
                      >
                        <span>Tracking Transportista</span>
                        <ExternalLink className="w-3.5 h-3.5 text-neutral-300" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Historial de Auditoría */}
              {Array.isArray(selectedReturn.history) && selectedReturn.history.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[10px] uppercase text-neutral-400 font-semibold tracking-wider block">
                    Historial de Estados y Auditoría:
                  </span>
                  <div className="space-y-1.5 text-xs">
                    {selectedReturn.history.map((h, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.05] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-neutral-300">
                        <span className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-white text-[11px] font-semibold uppercase">
                            {h.status}
                          </span>
                          <span className="text-neutral-300">{h.note}</span>
                        </span>
                        <span className="text-neutral-500 text-[11px] whitespace-nowrap">
                          {new Date(h.date).toLocaleString(locale)} ({h.actor})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-6 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-white/[0.02]">
              <button
                type="button"
                onClick={() => setReturnDetailModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                Cerrar
              </button>

              {selectedReturn.status === "pending" && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isProcessingAction}
                    onClick={() => setRejectionModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Rechazar</span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessingAction}
                    onClick={() => handleApprove(selectedReturn.id)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#FF5E00] to-[#E05200] text-white font-semibold text-xs tracking-tight shadow-[0_2px_12px_rgba(255,94,0,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] border border-white/20 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isProcessingAction ? "Aprobando..." : "Aprobar Devolución"}</span>
                  </button>
                </div>
              )}

              {selectedReturn.status !== "refunded" && selectedReturn.status !== "rejected" && selectedReturn.status !== "cancelled" && (
                <button
                  type="button"
                  disabled={isProcessingAction}
                  onClick={() => {
                    setReturnDetailModalOpen(false);
                    handleOpenReceiveModal(selectedReturn);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-semibold text-xs tracking-tight shadow-[0_2px_12px_rgba(16,185,129,0.3),inset_0_1px_0_rgba(255,255,255,0.35)] border border-emerald-400/40 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>Confirmar Recepción y Devolver Importe</span>
                </button>
              )}

              {selectedReturn.status === "refunded" && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-medium backdrop-blur-md">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Recepción confirmada y reembolso emitido en Stripe (Pedido bloqueado e inmutable)</span>
                </div>
              )}

              {selectedReturn.status === "approved_pending_payment" && (
                <button
                  type="button"
                  disabled={isProcessingAction}
                  onClick={() => handleApprove(selectedReturn.id, "store")}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-semibold text-xs tracking-tight shadow-[0_2px_12px_rgba(16,185,129,0.3),inset_0_1px_0_rgba(255,255,255,0.35)] border border-emerald-400/40 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Asumir portes como tienda y emitir etiqueta</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Recepción y Desglose de Reembolso Stripe */}
      {receiveModalOpen && selectedReturn && (() => {
        const items = Array.isArray(selectedReturn.items) && selectedReturn.items.length > 0 ? selectedReturn.items : [];
        let itemsSubtotalEuros = 0;
        for (const it of items) {
          const rawP = Number(it.price) || 0;
          const pEuros = (Number.isInteger(rawP) && rawP >= 100) ? (rawP / 100) : rawP;
          itemsSubtotalEuros += pEuros * (Number(it.quantity) || 1);
        }
        if (itemsSubtotalEuros <= 0) {
          if (typeof selectedReturn.estimatedRefundAmountCents === "number") {
            itemsSubtotalEuros = selectedReturn.estimatedRefundAmountCents / 100;
          } else {
            const est = Number(selectedReturn.estimatedRefundAmount) || 0;
            itemsSubtotalEuros = (Number.isInteger(est) && est >= 100) ? (est / 100) : est;
          }
        }
        itemsSubtotalEuros = Math.round(itemsSubtotalEuros * 100) / 100;

        // Gastos de envío originales del pedido
        const order = selectedReturn.order || {};
        const rawShip = order.shippingCost !== undefined 
          ? order.shippingCost 
          : (order.shipping !== undefined ? order.shipping : (selectedReturn.originalShippingAmount || 0));
        const shipNum = Number(rawShip) || 0;
        const originalShippingEuros = (Number.isInteger(shipNum) && shipNum >= 100) ? (shipNum / 100) : shipNum;

        // Comprobar si es devolución completa (Art. 107.1 TRLGDCU)
        const isFullReturn = selectedReturn.isFullReturn !== undefined 
          ? selectedReturn.isFullReturn 
          : (Array.isArray(order.items) && order.items.length > 0 ? items.length >= order.items.length : true);

        const addedShippingEuros = isFullReturn ? originalShippingEuros : 0;

        // Coste de la etiqueta de devolución
        const labelCostNum = Number(selectedReturn.labelCost) || 0;
        const isCustomer = selectedReturn.returnCostPolicy === 'customer';
        const deductionEuros = (isCustomer && labelCostNum > 0) ? labelCostNum : 0;

        // Reembolso final
        const rawFinalRefund = Math.max(0, (itemsSubtotalEuros + addedShippingEuros) - deductionEuros);
        const finalRefundEuros = Number(rawFinalRefund.toFixed(2));

        return (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
            <div className="bg-[#0e1320]/95 backdrop-blur-2xl w-full max-w-xl rounded-3xl border border-white/15 p-6 sm:p-8 space-y-6 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.2)]">
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold border border-emerald-500/30 backdrop-blur-md shadow-[0_0_12px_rgba(16,185,129,0.15)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Recepción en Almacén & Reembolso Stripe</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-heading font-bold text-white tracking-tight">
                    Confirmar Recepción y Desglose de Reembolso
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Devolución #{selectedReturn.id} · Pedido #{selectedReturn.userOrderNumber || selectedReturn.orderId}
                  </p>
                </div>
                <button
                  onClick={() => setReceiveModalOpen(false)}
                  className="text-neutral-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Cerrar modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Lista resumida de prendas devueltas */}
              <div className="space-y-2">
                <span className="text-[10px] uppercase text-neutral-400 font-semibold tracking-wider block">
                  Prendas recibidas para devolución:
                </span>
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.06] divide-y divide-white/[0.05] space-y-2">
                  {items.map((it, idx) => {
                    const rawP = Number(it.price) || 0;
                    const pEuros = (Number.isInteger(rawP) && rawP >= 100) ? (rawP / 100) : rawP;
                    const q = Number(it.quantity) || 1;
                    return (
                      <div key={idx} className="flex justify-between items-center text-xs text-neutral-300 pt-2 first:pt-0">
                        <div>
                          <span className="font-semibold text-white">{q}x {it.name || it.title || "Prenda"}</span>
                          {it.size && <span className="text-neutral-400 ml-1.5 text-[11px]">({it.size})</span>}
                        </div>
                        <span className="font-semibold text-neutral-200 tabular-nums">
                          {(pEuros * q).toFixed(2)} €
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Desglose Económico del Reembolso */}
              <div className="p-4 sm:p-5 rounded-2xl bg-black/30 border border-white/[0.08] space-y-3 text-xs backdrop-blur-md">
                <div className="flex justify-between text-neutral-300">
                  <span className="font-normal">Subtotal prendas devueltas:</span>
                  <span className="font-semibold text-white tabular-nums">+{itemsSubtotalEuros.toFixed(2)} €</span>
                </div>

                {isFullReturn && originalShippingEuros > 0 && (
                  <div className="flex justify-between text-neutral-300">
                    <div className="space-y-0.5">
                      <span className="font-normal">Envío original incluido (Devolución total):</span>
                      <span className="block text-[11px] text-neutral-400">
                        Art. 107.1 TRLGDCU - Reintegro íntegro del transporte original
                      </span>
                    </div>
                    <span className="font-semibold text-white tabular-nums">+{originalShippingEuros.toFixed(2)} €</span>
                  </div>
                )}

                <div className="flex justify-between items-center text-neutral-300">
                  <div className="space-y-0.5">
                    <span className="font-normal">Gastos de envío de la devolución:</span>
                    <span className="block text-[11px] text-neutral-400">
                      {deductionEuros > 0 
                        ? "Deducido de la liquidación (A cargo del cliente)" 
                        : "0.00 € (Sin franqueo / Asumido por la tienda)"}
                    </span>
                  </div>
                  <span className={`font-semibold tabular-nums ${
                    deductionEuros > 0 ? "text-rose-400" : "text-emerald-400"
                  }`}>
                    {deductionEuros > 0 ? `-${deductionEuros.toFixed(2)} €` : "0.00 € (Gratis)"}
                  </span>
                </div>

                <div className="pt-3 border-t border-white/[0.08] flex justify-between items-baseline">
                  <span className="text-sm font-semibold text-white tracking-tight">
                    Total a reembolsar en Stripe:
                  </span>
                  <span className="text-xl font-heading font-bold text-emerald-400 tabular-nums">
                    {finalRefundEuros.toFixed(2)} €
                  </span>
                </div>
              </div>

              {/* Aviso legal y de seguridad de catálogo */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Al confirmar la recepción, se procesará la llamada directa y segura a la API de Stripe al método original de pago del cliente. Este proceso está blindado y se completará con éxito incluso si algún producto devuelto ha sido archivado o eliminado del catálogo de la tienda.
                </p>
              </div>

              {/* Acciones */}
              <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={isProcessingAction}
                  onClick={() => setReceiveModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isProcessingAction}
                  onClick={handleConfirmReceiveAndRefund}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-semibold text-xs tracking-tight shadow-[0_2px_12px_rgba(16,185,129,0.3),inset_0_1px_0_rgba(255,255,255,0.35)] border border-emerald-400/40 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{isProcessingAction ? "Procesando Reembolso Stripe..." : "Aceptar y Efectuar Reembolso"}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal de Motivo de Rechazo */}
      {rejectionModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#0e1320]/95 backdrop-blur-2xl w-full max-w-md rounded-3xl border border-rose-500/30 p-6 space-y-4 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.15)]">
            <div className="flex items-center gap-2 text-rose-400">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="text-lg font-heading font-bold text-white">
                Rechazar Solicitud de Devolución
              </h3>
            </div>
            <p className="text-xs text-neutral-300 leading-relaxed">
              Indica el motivo legal o comercial por el cual no se admite la devolución. Este texto será remitido por correo electrónico al cliente.
            </p>
            <textarea
              rows={4}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Ejemplo: Las fotos evidencian que la prenda ha sido usada y carece de las etiquetas y precintos originales obligatorios..."
              className="w-full text-xs p-3.5 rounded-2xl border border-white/15 bg-black/40 text-white placeholder-neutral-500 focus:outline-none focus:border-rose-400/80 transition-colors"
              required
            />
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRejectionModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isProcessingAction || !rejectionReason.trim()}
                onClick={handleReject}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs tracking-tight shadow-[0_2px_12px_rgba(225,29,72,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] border border-rose-400/40 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{isProcessingAction ? "Rechazando..." : "Confirmar Rechazo"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lightbox de Foto */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md cursor-zoom-out animate-fadeIn"
        >
          <div className="max-w-3xl max-h-[90vh] relative">
            <img src={previewImage} alt="Foto ampliada" className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/15" />
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute top-3 right-3 text-white p-2 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md transition-colors"
              aria-label="Cerrar vista previa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
