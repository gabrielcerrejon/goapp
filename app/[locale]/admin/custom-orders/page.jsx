"use client";

import React, { useState, useEffect } from "react";
import useI18n from "@/hooks/useI18n";
import { useAuth } from "@/contexts/AuthContext";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import toast from "react-hot-toast";

const STATUS_CONFIG = {
  nueva: {
    label: "Nueva",
    bg: "text-slate-800 font-semibold",
    dot: "bg-slate-900",
  },
  en_revision: {
    label: "En Revisión",
    bg: "text-amber-700 font-semibold",
    dot: "bg-amber-500",
  },
  presupuestada: {
    label: "Confirmada (Presupuestada)",
    bg: "text-slate-900 font-semibold",
    dot: "bg-slate-600",
  },
  aceptada: {
    label: "Aceptada",
    bg: "text-slate-900 font-semibold",
    dot: "bg-slate-800",
  },
  pagada: {
    label: "Pagada (Stripe)",
    bg: "text-emerald-700 font-semibold",
    dot: "bg-emerald-600",
  },
  en_produccion: {
    label: "En Producción",
    bg: "text-slate-900 font-semibold",
    dot: "bg-amber-600",
  },
  enviada: {
    label: "Enviada",
    bg: "text-slate-800 font-semibold",
    dot: "bg-emerald-500",
  },
  cancelada: {
    label: "Cancelada",
    bg: "text-rose-700 font-semibold",
    dot: "bg-rose-600",
  },
};

export default function AdminCustomOrdersPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.location.replace(`/${locale || "es-ES"}/admin`);
    }
  }, [locale]);

  if (true) return null;

  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Formulario de presupuesto
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteTimeframe, setQuoteTimeframe] = useState("7-12 días laborables");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [isQuoting, setIsQuoting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const getAuthToken = async () => {
    try {
      if (user && typeof user.getIdToken === "function") {
        return await user.getIdToken();
      }
      const { auth } = await import("@/lib/firebase/client");
      if (auth?.currentUser && typeof auth.currentUser.getIdToken === "function") {
        return await auth.currentUser.getIdToken();
      }
    } catch (e) {
      console.warn("[AdminCustomOrdersPage] Error obteniendo token de autenticación:", e);
    }
    return null;
  };

  const fetchOrders = async () => {
    // Si la autenticación aún se está inicializando, esperar antes de disparar la consulta
    if (user === undefined) return;

    if (!user) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (searchTerm.trim()) params.set("search", searchTerm.trim());

      const res = await fetch(`/api/admin/custom-orders?${params.toString()}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al cargar solicitudes.");

      setOrders(data.orders || []);
    } catch (err) {
      console.error("[AdminCustomOrdersPage] Error:", err);
      toast.error(err.message || "Error al cargar las solicitudes.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user !== undefined) {
      fetchOrders();
    }
  }, [user, statusFilter, typeFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchOrders();
  };

  const handleOpenDetail = (order) => {
    setSelectedOrder(order);
    const defaultAmount = order.quoteAmount
      ? String(order.quoteAmount)
      : order.productPrice
      ? String(Number(order.productPrice).toFixed(2))
      : "";
    setQuoteAmount(defaultAmount);
    setQuoteTimeframe(order.quoteTimeframe || "7-12 días laborables");
    setQuoteNotes(order.quoteNotes || "");
  };

  // 1. Emitir presupuesto y generar enlace de pago de Stripe
  const handleGenerateQuote = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;

    if (selectedOrder.status === "cancelada") {
      toast.error("Este encargo está cancelado y no admite emisión de presupuestos.");
      return;
    }

    const amountNum = parseFloat(quoteAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error("Indica un importe de presupuesto válido mayor a 0.");
      return;
    }

    setIsQuoting(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/admin/custom-orders/${selectedOrder.id}/quote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          quoteAmount: amountNum,
          quoteTimeframe,
          quoteNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al generar presupuesto.");

      toast.success("¡Encargo confirmado y presupuesto enviado al cliente!");
      fetchOrders();
      setSelectedOrder((prev) => ({
        ...prev,
        status: "presupuestada",
        quoteAmount: amountNum,
        quoteTimeframe,
        quoteNotes,
        stripePaymentUrl: data.quote?.stripePaymentUrl,
        stripeSessionId: data.quote?.stripeSessionId,
      }));
    } catch (err) {
      console.error("[handleGenerateQuote] Error:", err);
      toast.error(err.message || "Error al emitir presupuesto.");
    } finally {
      setIsQuoting(false);
    }
  };

  // 2. Cambio directo de estado
  const handleChangeStatus = async (newStatus, extraPayload = {}) => {
    if (!selectedOrder) return;

    if (selectedOrder.status === "cancelada") {
      toast.error("Los encargos cancelados son inmutables y no admiten cambios de estado.");
      return;
    }

    setIsUpdatingStatus(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/admin/custom-orders/${selectedOrder.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          status: newStatus,
          ...extraPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al actualizar estado.");

      toast.success(`Estado actualizado a: ${STATUS_CONFIG[newStatus]?.label || newStatus}`);
      fetchOrders();
      setSelectedOrder(data.order);
    } catch (err) {
      console.error("[handleChangeStatus] Error:", err);
      toast.error(err.message || "Error al cambiar de estado.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Contadores métricos
  const totalCount = orders.length;
  const newCount = orders.filter((o) => o.status === "nueva").length;
  const quotedCount = orders.filter((o) => o.status === "presupuestada").length;
  const inProductionCount = orders.filter((o) => o.status === "en_produccion").length;
  const paidCount = orders.filter((o) => o.status === "pagada").length;
  const cancelledCount = orders.filter((o) => o.status === "cancelada").length;

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Prendas por Encargo
          </h1>
          <AdminInfoButton
            title="Taller & Solicitudes de Talla"
            subtitle="Revisión de viabilidad, presupuestación Stripe y seguimiento en taller."
            items={[
              { label: "Total solicitudes", value: String(totalCount) },
              { label: "Nuevas", value: String(newCount) },
              { label: "Presupuestadas", value: String(quotedCount) },
              { label: "Pagadas (Stripe)", value: String(paidCount), tone: "ok" },
              { label: "En taller", value: String(inProductionCount) },
              { label: "Canceladas", value: String(cancelledCount), tone: cancelledCount > 0 ? "warn" : "neutral" },
            ]}
            align="left"
            ariaLabel="Ver desglose de encargos y estados"
          />
        </div>

        <span className="text-xs font-mono font-semibold text-slate-500">
          Total: {totalCount}
        </span>
      </div>

      {/* Barra de Filtros y Búsqueda */}
      <div>
        <div className="liquid-glass-panel rounded-xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex flex-wrap gap-3 w-full md:w-auto">
            {/* Filtro Estado */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-md border border-black/[0.08] text-xs font-medium bg-white/60 text-slate-800 focus:border-slate-900 outline-none"
            >
              <option value="all">Todos los estados</option>
              <option value="nueva">Nuevas</option>
              <option value="en_revision">En Revisión</option>
              <option value="presupuestada">Presupuestadas</option>
              <option value="pagada">Pagadas (Stripe)</option>
              <option value="en_produccion">En Producción</option>
              <option value="enviada">Enviadas</option>
              <option value="cancelada">Canceladas</option>
            </select>

            {/* Filtro Tipo */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-1.5 rounded-md border border-black/[0.08] text-xs font-medium bg-white/60 text-slate-800 focus:border-slate-900 outline-none"
            >
              <option value="all">Todos los tipos</option>
              <option value="custom_tailored">Encargo a medida (Bespoke)</option>
              <option value="size_request">Solicitud de talla (Catálogo)</option>
            </select>
          </div>

          {/* Buscador */}
          <form onSubmit={handleSearchSubmit} className="flex gap-2 w-full md:w-80">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por cliente, email, ref..."
              className="flex-1 px-3 py-1.5 rounded-md border border-black/[0.08] bg-white/60 text-xs text-slate-800 focus:border-slate-900 outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-neutral-950 text-white rounded-md text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Filtrar
            </button>
          </form>
        </div>
      </div>

      {/* Tabla de Solicitudes */}
      <div>
        <div className="liquid-glass-panel rounded-xl overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-500 font-mono">
              Cargando solicitudes de encargo...
            </div>
          ) : orders.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <div className="text-3xl">📭</div>
              <p className="text-sm font-bold text-slate-700">No se encontraron solicitudes con estos filtros</p>
              <p className="text-xs text-slate-400">Las solicitudes que los clientes envíen aparecerán aquí en tiempo real.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/45 backdrop-blur-md border-b border-slate-200/50 text-slate-500 font-mono uppercase tracking-[0.06em] text-[10px]">
                  <tr>
                    <th className="px-4 py-3.5">ID / Fecha</th>
                    <th className="px-4 py-3.5">Cliente</th>
                    <th className="px-4 py-3.5">Tipo</th>
                    <th className="px-4 py-3.5">Prenda & Talla</th>
                    <th className="px-4 py-3.5">Estado</th>
                    <th className="px-4 py-3.5">Presupuesto</th>
                    <th className="px-4 py-3.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/40">
                  {orders.map((order) => {
                    const cfg = STATUS_CONFIG[order.status] || { label: order.status, bg: "bg-white/80 text-slate-700" };
                    return (
                      <tr key={order.id} className="hover:bg-white/55 transition-colors">
                        <td className="px-4 py-3.5 font-mono">
                          <div className="font-bold text-slate-900">{order.id}</div>
                          <div className="text-[10px] text-slate-400">
                            {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{order.customerName}</div>
                          <div className="text-[11px] text-slate-500">{order.customerEmail}</div>
                          {order.customerPhone && (
                            <div className="text-[10px] text-slate-400 font-mono">Tel: {order.customerPhone}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="text-[11px] font-mono font-medium text-slate-600 uppercase tracking-wider whitespace-nowrap">
                            {order.type === "custom_tailored" ? "A Medida" : "Talla Catálogo"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900 max-w-[180px] truncate">{order.productTitle}</div>
                          <div className="text-[11px] text-slate-500 font-mono font-medium">
                            Talla: {order.size} {order.color ? `· ${order.color}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] whitespace-nowrap ${cfg.bg}`}>
                            {cfg.dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />}
                            {cfg.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono">
                          {order.quoteAmount ? (
                            <span className="font-bold text-slate-900">{order.quoteAmount.toFixed(2)} €</span>
                          ) : (
                            <span className="text-slate-400 italic">Pendiente</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {order.status === "cancelada" ? (
                            <button
                              onClick={() => handleOpenDetail(order)}
                              className="corux-nav-link py-0.5 text-slate-600 hover:text-slate-950 font-semibold text-[11px] transition-colors cursor-pointer"
                            >
                              Ver Detalle
                            </button>
                          ) : (
                            <button
                              onClick={() => handleOpenDetail(order)}
                              className="corux-nav-link py-0.5 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer"
                            >
                              Gestionar →
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal / Drawer de Gestión Completa */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="liquid-glass-bezel max-w-2xl w-full my-8">
            <div className="liquid-glass-panel p-6 sm:p-8 space-y-6 relative bg-white/90 backdrop-blur-2xl">
              {/* Header del modal */}
              <div className="flex items-start justify-between border-b border-slate-200/50 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#FF5E00]">#{selectedOrder.id}</span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] border font-bold ${
                        STATUS_CONFIG[selectedOrder.status]?.bg || "bg-white/80"
                      }`}
                    >
                      {STATUS_CONFIG[selectedOrder.status]?.dot && (
                        <span className={`w-1.5 h-1.5 rounded-full ${STATUS_CONFIG[selectedOrder.status]?.dot}`} />
                      )}
                      {STATUS_CONFIG[selectedOrder.status]?.label || selectedOrder.status}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">{selectedOrder.productTitle}</h2>
                  <div className="text-xs text-slate-500">
                    Cliente: <strong>{selectedOrder.customerName}</strong> ({selectedOrder.customerEmail})
                  </div>
                </div>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-white/80 transition"
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>

              {/* Aviso si el encargo está cancelado */}
              {selectedOrder.status === "cancelada" && (
                <div className="p-3.5 bg-rose-50/90 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/50 rounded-2xl flex items-start gap-3 text-xs text-rose-900 dark:text-rose-200">
                  <span className="text-base select-none">🔒</span>
                  <div className="space-y-0.5">
                    <p className="font-bold">Encargo Cancelado — Expediente Inmutable</p>
                    <p className="text-[11px] text-rose-700 dark:text-rose-300">
                      Este encargo se encuentra formalmente cancelado. Una vez cancelado, el expediente es definitivo y no admite modificaciones de estado, presupuestación ni expediciones.
                    </p>
                  </div>
                </div>
              )}

              {/* Ficha técnica del encargo */}
              <div className="p-4 bg-white/75 rounded-2xl border border-white/90 shadow-2xs text-xs space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500">Tipo:</span>{" "}
                    <strong>{selectedOrder.type === "custom_tailored" ? "Confección a Medida" : "Talla de Catálogo"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Talla requerida:</span>{" "}
                    <strong className="text-[#FF5E00] font-mono text-sm">{selectedOrder.size}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Color preferente:</span>{" "}
                    <strong>{selectedOrder.color || "No especificado"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Teléfono:</span>{" "}
                    <strong>{selectedOrder.customerPhone || "No indicado"}</strong>
                  </div>
                </div>
                {selectedOrder.notes && (
                  <div className="pt-2 border-t border-slate-200/50">
                    <span className="text-slate-500 block mb-1">Notas del cliente:</span>
                    <p className="bg-white/85 p-2.5 rounded-xl border border-white/90 text-slate-700 leading-relaxed">
                      {selectedOrder.notes}
                    </p>
                  </div>
                )}
                {selectedOrder.referenceImages && selectedOrder.referenceImages.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/50">
                    <span className="text-slate-500 block mb-1">Imágenes de referencia:</span>
                    <div className="flex gap-2">
                      {selectedOrder.referenceImages.map((img, i) => (
                        <a key={i} href={img} target="_blank" rel="noreferrer" className="text-blue-600 underline text-[11px]">
                          Ver imagen {i + 1} ↗
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Selector de Transición de Estado Rápido */}
              <div className="space-y-2">
                <label className="text-xs font-mono font-bold text-slate-500 uppercase tracking-wider block">
                  Cambiar Estado del Encargo
                </label>
                {selectedOrder.status === "cancelada" ? (
                  <div className="p-3 bg-slate-100 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    <span className="font-mono text-[11px]">🚫</span>
                    <span>El encargo se encuentra en estado definitivo <strong>Cancelada</strong>. No se permite reactivar ni transferir a otro estado.</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {["en_revision", "en_produccion", "cancelada"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleChangeStatus(st)}
                        disabled={isUpdatingStatus || selectedOrder.status === st}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                          selectedOrder.status === st
                            ? "bg-slate-900 text-white shadow-xs"
                            : "bg-white/80 text-slate-700 hover:bg-white border border-white/90"
                        }`}
                      >
                        Pasar a {STATUS_CONFIG[st]?.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Módulo de Presupuesto y Enlace de Pago Stripe */}
              {selectedOrder.status === "cancelada" ? (
                <div className="p-4 bg-slate-100/60 dark:bg-slate-900/30 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2 select-none">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="text-sm">💳</span>
                      <h3 className="text-xs font-bold uppercase tracking-wider">
                        Presupuesto y Cobro por Stripe
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 px-2.5 py-0.5 rounded-full border border-slate-300/80 bg-white/70">
                      Inhabilitado
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    No es posible emitir presupuestos ni generar enlaces de pago de Stripe para un expediente cancelado.
                  </p>
                </div>
              ) : (
                <div className="p-4 bg-purple-500/10 rounded-2xl border border-purple-500/25 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">💳</span>
                      <h3 className="text-xs font-bold text-purple-950 uppercase tracking-wider">
                        Confirmación de Encargo y Presupuesto Oficial
                      </h3>
                    </div>
                    {selectedOrder.status !== "nueva" && (
                      <span className="text-[10px] font-mono text-purple-800 font-bold bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 rounded-full">
                        Presupuesto Listo
                      </span>
                    )}
                  </div>

                  {selectedOrder.status !== "nueva" && (
                    <div className="p-3 bg-white/85 dark:bg-slate-900/60 rounded-xl border border-purple-500/25 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 dark:text-slate-400 font-semibold">Enlace de Checkout para el Cliente:</span>
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${typeof window !== "undefined" ? window.location.origin : ""}/${locale}/checkout?customOrderId=${selectedOrder.id}`;
                            navigator.clipboard.writeText(url);
                            toast.success("Enlace de checkout copiado al portapapeles");
                          }}
                          className="text-purple-700 dark:text-purple-400 font-bold hover:underline cursor-pointer"
                        >
                          Copiar Enlace de Checkout 📋
                        </button>
                      </div>
                      <span className="block text-purple-600 dark:text-purple-400 font-mono text-[11px] truncate">
                        {typeof window !== "undefined" ? `${window.location.origin}/${locale}/checkout?customOrderId=${selectedOrder.id}` : `/checkout?customOrderId=${selectedOrder.id}`}
                      </span>
                      <p className="text-[11px] text-slate-500 leading-tight">
                        Al pulsar &quot;Confirmar Encargo&quot;, el cliente recibe este enlace por email y en su cuenta para completar el pago con el checkout habitual. Una vez pagado, pasa automáticamente a la sección de Pedidos para emisión de etiqueta con Sendcloud.
                      </p>
                    </div>
                  )}

                  <form onSubmit={handleGenerateQuote} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Importe en Euros (EUR)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={quoteAmount}
                        onChange={(e) => setQuoteAmount(e.target.value)}
                        placeholder="Ej. 120.00"
                        className="w-full px-3 py-2 rounded-xl border border-purple-300/80 bg-white/90 focus:border-[#FF5E00] outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Plazo de entrega estimado</label>
                      <input
                        type="text"
                        value={quoteTimeframe}
                        onChange={(e) => setQuoteTimeframe(e.target.value)}
                        placeholder="Ej. 7-12 días laborables"
                        className="w-full px-3 py-2 rounded-xl border border-purple-300/80 bg-white/90 focus:border-[#FF5E00] outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-slate-700 font-bold mb-1">Desglose o notas para el cliente (Opcional)</label>
                      <input
                        type="text"
                        value={quoteNotes}
                        onChange={(e) => setQuoteNotes(e.target.value)}
                        placeholder="Ej. Incluye tejido técnico hidrófugo y patronaje a medida."
                        className="w-full px-3 py-2 rounded-xl border border-purple-300/80 bg-white/90 focus:border-[#FF5E00] outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={isQuoting}
                        className="w-full py-2.5 rounded-full bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-[0_6px_18px_-4px_rgba(126,34,206,0.35)] disabled:opacity-50 cursor-pointer"
                      >
                        {isQuoting ? "Confirmando encargo y notificando al cliente..." : "Confirmar Encargo y Enviar Enlace al Cliente →"}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
