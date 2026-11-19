"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import useCustomOrders from "@/hooks/useCustomOrders";
import useI18n from "@/hooks/useI18n";
import LoadingState from "@/components/shared/LoadingState";

const STATUS_BADGES = {
  nueva: {
    label: "En Revisión",
    bg: "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300",
    dot: "bg-blue-500",
    description: "Nuestros patronistas están revisando la disponibilidad y tejidos.",
  },
  en_revision: {
    label: "En Revisión Técnica",
    bg: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500",
    description: "Evaluando tiempos de confección y hormas en el taller.",
  },
  presupuestada: {
    label: "Confirmado · Presupuesto Listo",
    bg: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold",
    dot: "bg-emerald-500 animate-pulse",
    description: "Encargo confirmado. Puedes abonarlo para iniciar la confección.",
  },
  aceptada: {
    label: "Aceptado · Pendiente de Pago",
    bg: "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300",
    dot: "bg-indigo-500",
    description: "Pendiente de formalizar el pago seguro en Stripe.",
  },
  pagada: {
    label: "Pagado · Movido a Pedidos",
    bg: "bg-emerald-100 dark:bg-emerald-900/60 border-emerald-400 text-emerald-800 dark:text-emerald-200 font-bold",
    dot: "bg-emerald-500",
    description: "Pago verificado. Este encargo ha sido transferido a tu sección de Mis Pedidos.",
  },
  en_produccion: {
    label: "En Producción en Taller",
    bg: "bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 font-bold",
    dot: "bg-[#FF5E00]",
    description: "En confección artesanal en el taller.",
  },
  enviada: {
    label: "Enviado con Tracking",
    bg: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-bold",
    dot: "bg-sky-500",
    description: "Expedido hacia tu dirección de entrega.",
  },
  cancelada: {
    label: "Cancelada",
    bg: "bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400",
    dot: "bg-neutral-400",
    description: "Solicitud desestimada o cancelada.",
  },
};

export default function CustomOrdersPage() {
  const { user } = useAuth();
  const { customOrders, isLoading } = useCustomOrders();
  const { t, locale } = useI18n();

  if (isLoading && (!customOrders || customOrders.length === 0)) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="rounded-3xl bg-neutral-900 p-6 md:p-8 space-y-3">
          <div className="h-5 w-40 bg-neutral-800 rounded-full" />
          <div className="h-7 w-80 bg-neutral-800 rounded-lg" />
        </div>
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="p-6 bg-white dark:bg-[#0A1128] border border-neutral-200 dark:border-white/10 rounded-2xl space-y-3"
            >
              <div className="h-4 w-28 bg-neutral-200 dark:bg-white/10 rounded" />
              <div className="h-14 w-full bg-neutral-100 dark:bg-white/5 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Separación: encargos activos vs convertidos a pedidos
  const activeOrders = (customOrders || []).filter(
    (o) => !["pagada", "en_produccion", "enviada"].includes(o.status)
  );
  const paidMovedOrders = (customOrders || []).filter((o) =>
    ["pagada", "en_produccion", "enviada"].includes(o.status)
  );

  return (
    <div className="space-y-8">
      {/* 1. Header Hero */}
      <div className="relative overflow-hidden rounded-none bg-neutral-950/90 dark:bg-white/[0.04] backdrop-blur-2xl text-white p-6 md:p-8 shadow-[0_16px_48px_-16px_rgba(0,0,0,0.28)] border border-black/10 dark:border-white/10">
        <div className="absolute inset-0 bg-gradient-to-br from-white/[0.07] via-transparent to-transparent pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 border-l border-white/35 pl-2.5 text-neutral-300 text-xs font-mono font-bold uppercase tracking-wider">
              <span>{t("Account.custom_orders_badge", "Atelier & Encargos")}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-heading italic font-extrabold uppercase tracking-tight text-white">
              {t("Account.my_custom_orders", "Mis Encargos")}
            </h1>
            <p className="text-neutral-300 text-xs md:text-sm leading-relaxed">
              {t(
                "Account.custom_orders_desc",
                "Gestiona tus prendas personalizadas y solicitudes de tallas del atelier. Una vez confirmado por nuestro equipo, podrás realizar el pago seguro y se trasladará automáticamente a tus pedidos."
              )}
            </p>
          </div>
          <Link
            href={`/${locale}/encargos`}
            className="inline-flex items-center justify-center gap-2 py-2 border-b border-white/40 text-white hover:border-white font-heading uppercase font-extrabold text-xs tracking-wider transition-colors self-start md:self-auto cursor-pointer"
          >
            <span>+</span>
            <span>{t("Account.request_new_custom_order", "Nuevo Encargo")}</span>
          </Link>
        </div>
      </div>

      {/* 2. Sección de Encargos Activos */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <span>{t("Account.active_custom_orders", "Encargos en Tramitación")}</span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono font-bold">
              [{activeOrders.length}]
            </span>
          </h2>
        </div>

        {activeOrders.length === 0 ? (
          <div className="bg-white dark:bg-[#0A1128] border border-neutral-200 dark:border-white/10 rounded-2xl p-8 text-center space-y-4">
            <div className="w-12 h-12 bg-neutral-100 dark:bg-white/5 text-neutral-400 rounded-full flex items-center justify-center mx-auto text-xl">
              ✂️
            </div>
            <div className="space-y-1">
              <p className="font-bold text-neutral-900 dark:text-white text-sm">
                {t("Account.no_active_custom_orders", "No tienes ningún encargo en tramitación")}
              </p>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                {t(
                  "Account.no_active_custom_orders_sub",
                  "Si buscas una talla agotada o confección exclusiva, solicita una prenda por encargo."
                )}
              </p>
            </div>
            <Link
              href={`/${locale}/encargos`}
              className="inline-block text-xs font-bold text-[#FF5E00] hover:underline cursor-pointer"
            >
              {t("Account.explore_catalog", "Solicitar encargo o talla en el atelier →")}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {activeOrders.map((order) => {
              const statusCfg = STATUS_BADGES[order.status] || STATUS_BADGES.nueva;
              const isConfirmed = order.status === "presupuestada" || order.status === "confirmada";
              const formattedDate = order.createdAt
                ? new Date(order.createdAt).toLocaleDateString(locale, {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "Reciente";

              return (
                <div
                  key={order.id}
                  className={`bg-white dark:bg-[#0A1128] border rounded-2xl p-5 sm:p-6 transition-all ${
                    isConfirmed
                      ? "border-emerald-500/50 shadow-md shadow-emerald-500/5 ring-1 ring-emerald-500/30"
                      : "border-neutral-200 dark:border-white/10"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    {/* Imagen y Datos Principales */}
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      {order.productImage ? (
                        <img
                          src={order.productImage}
                          alt={order.productTitle || "Prenda"}
                          className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded-xl border border-neutral-200 dark:border-white/10 shrink-0 bg-neutral-100 dark:bg-neutral-800"
                        />
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 flex items-center justify-center text-2xl shrink-0">
                          ✂️
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#FF5E00] bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 rounded">
                            #{order.id}
                          </span>
                          <span className="text-[11px] text-neutral-400">· {formattedDate}</span>
                        </div>

                        <h3 className="font-heading italic font-bold text-base sm:text-lg text-neutral-900 dark:text-white uppercase truncate">
                          {order.productTitle || order.description || "Prenda por encargo"}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400">
                          <span>
                            <strong>Talla:</strong> {order.size || "A convenir"}
                          </span>
                          {order.color && (
                            <span>
                              <strong>Color:</strong> {order.color}
                            </span>
                          )}
                          <span>
                            <strong>Tipo:</strong>{" "}
                            {order.type === "custom_tailored" ? "A medida" : "Talla catálogo"}
                          </span>
                        </div>

                        {order.notes && (
                          <p className="text-xs text-neutral-500 italic line-clamp-2 pt-1">
                            &quot;{order.notes}&quot;
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Estado Badge */}
                    <div className="sm:text-right shrink-0">
                      <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border ${statusCfg.bg}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${statusCfg.dot}`} />
                        <span>{isConfirmed ? "Confirmado" : statusCfg.label}</span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-1 max-w-xs sm:ml-auto">
                        {statusCfg.description}
                      </p>
                    </div>
                  </div>

                  {/* Panel de Presupuesto y Pago si está Confirmado */}
                  {isConfirmed && (
                    <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-emerald-50/50 dark:bg-emerald-950/20 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 p-5 sm:p-6 rounded-b-2xl">
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Presupuesto Oficial Cerrado
                        </span>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-black text-neutral-900 dark:text-white">
                            {Number(order.quoteAmount || 0).toFixed(2)} €
                          </span>
                          <span className="text-xs text-neutral-500">
                            (IVA incluido · {order.quoteTimeframe || "7-12 días"})
                          </span>
                        </div>
                        {order.quoteNotes && (
                          <p className="text-xs text-neutral-600 dark:text-neutral-400">
                            {order.quoteNotes}
                          </p>
                        )}
                      </div>

                      <Link
                        href={`/${locale}/checkout?customOrderId=${order.id}`}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-heading italic font-extrabold text-xs uppercase tracking-wider shadow-lg hover:shadow-emerald-500/20 transition-all cursor-pointer shrink-0"
                      >
                        <span>Proceder al pago</span>
                        <span>→</span>
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Sección de Encargos Pagados y Movidos a Pedidos */}
      {paidMovedOrders.length > 0 && (
        <div className="space-y-4 pt-4 border-t border-neutral-200 dark:border-neutral-800">
          <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <span>{t("Account.moved_custom_orders", "Encargos Pagados (Transferidos a Pedidos)")}</span>
            <span className="text-xs bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 px-2 py-0.5 rounded-full font-mono">
              {paidMovedOrders.length}
            </span>
          </h2>

          <div className="grid grid-cols-1 gap-3">
            {paidMovedOrders.map((order) => {
              const targetOrderId = order.relatedOrderId || `ORD-${order.id.replace(/^CO-/, '')}`;
              return (
                <div
                  key={order.id}
                  className="bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                      ✓
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-900 dark:text-white truncate">
                        {order.productTitle || "Prenda por encargo"} (Talla: {order.size})
                      </p>
                      <p className="text-neutral-500 font-mono text-[11px]">
                        Ref: #{order.id} · Pagado ({Number(order.quoteAmount || 0).toFixed(2)} €)
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/${locale}/account/orders`}
                    className="inline-flex items-center gap-1.5 font-bold text-[#FF5E00] hover:underline cursor-pointer shrink-0"
                  >
                    <span>Ver en Mis Pedidos ({targetOrderId})</span>
                    <span>→</span>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
