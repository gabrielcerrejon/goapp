"use client";

import React from 'react';
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import AdminInfoButton from "./AdminInfoButton";
import {
  CreditCard,
  ShoppingBag,
  Users,
  Package,
} from "lucide-react";

export default function DashboardStats({ stats }) {
  const { formatCurrency } = useCurrency();
  const { locale } = useI18n();

  if (!stats) return null;

  const lowStockTotal = (stats.outOfStockCount || 0) + (stats.lowStockCount || 0);
  const stripeStatus =
    typeof stats.stripeStatus === 'object' && stats.stripeStatus !== null
      ? stats.stripeStatus
      : typeof stats.stripe?.status === 'object' && stats.stripe?.status !== null
      ? stats.stripe.status
      : null;
  const isStripeConnected = Boolean(
    (stats.stripeConnected ?? stats.stripe?.isConnected) && stripeStatus?.stateCode === 6
  );
  const hasRevenueData = isStripeConnected || typeof stats.totalRevenue === 'number';
  const hasOrdersData = isStripeConnected || typeof stats.totalOrders === 'number';

  const cards = [
    {
      label: locale === 'es-ES' ? "Ingresos" : locale === 'fr-FR' ? "Revenus" : "Revenue",
      value: hasRevenueData ? formatCurrency(stats.totalRevenue ?? 0) : "—",
      hint: hasRevenueData
        ? `Neto ${formatCurrency(stats.totalNetRevenue ?? stats.totalRevenue ?? 0)}`
        : "Sin datos",
      icon: CreditCard,
      colorClass: "text-slate-500",
      infoTitle: "Detalle Económico (Stripe)",
      infoTone: isStripeConnected ? "ok" : hasRevenueData ? "warn" : "error",
      infoItems: [
        { label: "Bruto", value: hasRevenueData ? formatCurrency(stats.totalRevenue ?? 0) : "—" },
        { label: "Neto estimado", value: hasRevenueData ? formatCurrency(stats.totalNetRevenue ?? 0) : "—", tone: "ok" },
        { label: "Comisiones", value: hasRevenueData ? `-${formatCurrency(stats.totalFees ?? 0)}` : "—" },
        {
          label: "Modo Stripe",
          value: isStripeConnected ? (stats.stripe?.isLivemode ? "Live" : "Test") : (hasRevenueData ? "Caché" : "Desconectado"),
          tone: isStripeConnected ? "ok" : "warn",
        },
      ],
    },
    {
      label: locale === 'es-ES' ? "Pedidos" : locale === 'fr-FR' ? "Commandes" : "Orders",
      value: hasOrdersData ? `${stats.totalOrders ?? 0}` : "—",
      hint: hasOrdersData && stats.totalOrders > 0 ? `${stats.deliveredOrders || 0} entregados` : "Periodo actual",
      icon: ShoppingBag,
      colorClass: "text-slate-500",
      infoTitle: "Detalle de Pedidos",
      infoTone: isStripeConnected ? "neutral" : "warn",
      infoItems: [
        { label: "Ticket medio", value: hasOrdersData ? formatCurrency(stats.averageOrderValue || 0) : "—" },
        { label: "Entregados", value: `${stats.deliveredOrders || 0}` },
        { label: "Fuente", value: isStripeConnected ? "Stripe Verificado" : "Caché local", tone: isStripeConnected ? "ok" : "warn" },
      ],
    },
    {
      label: locale === 'es-ES' ? "Usuarios" : locale === 'fr-FR' ? "Utilisateurs" : "Users",
      value: `${stats.totalUsers ?? stats.authenticatedUsers ?? 0}`,
      hint: `${stats.customerUsers || 0} clientes`,
      icon: Users,
      colorClass: "text-slate-500",
      infoTitle: "Desglose de Cuentas",
      infoTone: "neutral",
      infoItems: [
        { label: "Clientes", value: `${stats.customerUsers || 0}` },
        { label: "Administradores", value: `${stats.adminUsers || 0}` },
      ],
    },
    {
      label: locale === 'es-ES' ? "Catálogo" : locale === 'fr-FR' ? "Catalogue" : "Catalog",
      value: `${stats.totalProducts || 0}`,
      hint: lowStockTotal > 0 ? `${lowStockTotal} stock bajo` : "Stock ok",
      icon: Package,
      colorClass: "text-slate-500",
      infoTitle: "Estado del Inventario",
      infoTone: lowStockTotal > 0 ? "warn" : "ok",
      infoItems: [
        { label: "Prendas totales", value: `${stats.totalProducts || 0}` },
        { label: "Stock bajo / agotado", value: `${lowStockTotal}`, tone: lowStockTotal > 0 ? "warn" : "ok" },
      ],
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
      {cards.map((card, idx) => {
        const IconComponent = card.icon;
        return (
          <div
            key={idx}
            className="transition-all duration-300"
          >
            <div className="p-4 sm:p-5 liquid-glass-panel liquid-glass-interactive rounded-xl flex flex-col justify-between h-full">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <IconComponent className={`w-3.5 h-3.5 stroke-[1.75] shrink-0 ${card.colorClass}`} />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
                    {card.label}
                  </span>
                </div>
                <AdminInfoButton
                  title={card.infoTitle}
                  statusTone={card.infoTone}
                  size="xs"
                  items={card.infoItems}
                  ariaLabel={`Información sobre ${card.label}`}
                />
              </div>

              <div className="mt-3 sm:mt-4">
                <div className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 tabular-nums truncate">
                  {card.value}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 font-medium truncate">
                  {card.hint}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
