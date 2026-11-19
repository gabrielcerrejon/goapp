"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import useI18n from '@/hooks/useI18n';
import StripeStatusBanner from './StripeStatusBanner';
import AdminInfoButton from './AdminInfoButton';
import {
  Search,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

export default function RevenueTable({
  initialRange = '30d',
  showHeading = true,
  showRangeSelector = true,
  showViewAllLink = false,
  className = '',
}) {
  const { user } = useAuth();
  const { formatCurrency } = useCurrency();
  const { locale } = useI18n();

  const [range, setRange] = useState(initialRange);
  const [revenueData, setRevenueData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'charge' | 'refund'

  const fetchRevenue = async (isManual = false, selectedRange = range) => {
    if (isManual) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch(`/api/admin/revenue?range=${selectedRange}${isManual ? '&force=true' : ''}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (res.ok) {
        setRevenueData(data);
      } else {
        console.warn('[RevenueTable] Error fetching revenue:', data?.error);
      }
    } catch (err) {
      console.error('[RevenueTable] Fetch error:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchRevenue(false, range);
  }, [user, range]);

  const stripeStatus = revenueData?.stripeStatus || null;
  const isConnected = Boolean(
    (revenueData?.connected && stripeStatus?.stateCode === 6) || Boolean(revenueData?.kpis)
  );
  const kpis = revenueData?.kpis || null;
  const transactions = revenueData?.transactions || [];

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (typeFilter !== 'all') {
        if (typeFilter === 'refund') {
          if (tx.type !== 'refund' && tx.status !== 'refunded' && (tx.refundedCents || 0) <= 0) return false;
        } else if (typeFilter === 'charge') {
          if (tx.type !== 'charge' && tx.status === 'refunded') return false;
        } else if (tx.type !== typeFilter) {
          return false;
        }
      }
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      return (
        tx.id.toLowerCase().includes(q) ||
        (tx.orderId && String(tx.orderId).toLowerCase().includes(q)) ||
        (tx.customerEmail && tx.customerEmail.toLowerCase().includes(q)) ||
        (tx.paymentMethod && tx.paymentMethod.toLowerCase().includes(q)) ||
        (tx.description && tx.description.toLowerCase().includes(q))
      );
    });
  }, [transactions, searchTerm, typeFilter]);

  return (
    <div className={className}>
      <div className="liquid-glass-panel rounded-xl overflow-hidden">
        {/* ─── CABECERA DEL PANEL ─── */}
        <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            {showHeading && (
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                  Ingresos
                </h2>
                <AdminInfoButton
                  size="xs"
                  title="Transacciones en Stripe"
                  subtitle="Desglose estricto de Stripe: ingresos brutos, comisión y beneficio neto limpio."
                  statusTone={!isConnected ? 'error' : kpis?.isLivemode === false ? 'warn' : 'ok'}
                  items={[
                    {
                      label: 'Modo Stripe',
                      value: !isConnected ? 'Sin conexión' : kpis?.isLivemode === false ? 'TESTMODE' : 'LIVEMODE',
                      tone: !isConnected ? 'error' : kpis?.isLivemode === false ? 'warn' : 'ok',
                    },
                  ]}
                  align="left"
                  ariaLabel="Ver estado y modo de Stripe"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Selector de Rango editorial sin cápsulas */}
            {showRangeSelector && (
              <div className="inline-flex items-center gap-3 text-xs font-mono border-b border-black/[0.08] pb-1">
                {[
                  { key: '7d', label: '7D' },
                  { key: '30d', label: '30D' },
                  { key: '90d', label: '90D' },
                  { key: '12m', label: '12M' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setRange(item.key)}
                    className={`pb-1 -mb-[5px] border-b-2 transition-colors cursor-pointer ${
                      range === item.key
                        ? 'border-slate-950 text-slate-950 font-semibold'
                        : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {/* Botón de Refrescar */}
            <button
              type="button"
              onClick={() => fetchRevenue(true, range)}
              className="p-1.5 text-slate-400 hover:text-slate-950 transition-colors cursor-pointer"
              title="Refrescar transacciones desde Stripe"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Enlace opcional a página completa */}
            {showViewAllLink && (
              <Link
                href={`/${locale}/admin/revenue`}
                className="corux-nav-link inline-flex items-center gap-1 py-0.5 text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors"
              >
                <span>Ver panel financiero</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </Link>
            )}
          </div>
        </div>

        {!isConnected ? (
          <div className="p-6">
            <StripeStatusBanner
              stripeStatus={stripeStatus}
              lastUpdatedAt={revenueData?.lastUpdatedAt}
              onRetry={() => fetchRevenue(true, range)}
              isRefreshing={isRefreshing}
              compact={true}
            />
          </div>
        ) : (
          <>
            {/* ─── FILTROS Y RESUMEN RÁPIDO DE TOTALES ─── */}
            <div className="p-3.5 sm:p-4 bg-white/30 backdrop-blur-md border-b border-black/[0.05] flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Resumen de Cifras del Periodo */}
              <div className="flex items-center gap-4 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Bruto Confirmado</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {formatCurrency(kpis?.totalGrossCents ?? 0)}
                  </span>
                </div>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Comisión Stripe</span>
                  <span className="font-semibold text-amber-700 text-sm">
                    -{formatCurrency(kpis?.totalFeesCents ?? 0)}
                  </span>
                </div>
                <span className="text-slate-300">•</span>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Neto Limpio</span>
                  <span className="font-black text-emerald-700 text-sm">
                    {formatCurrency(kpis?.totalNetCents ?? 0)}
                  </span>
                </div>
              </div>

              {/* Buscador y Selector */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por ID, pedido, email..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-black/[0.08] bg-white/60 focus:bg-white focus:border-slate-900 focus:outline-none w-full sm:w-56"
                  />
                </div>

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-md border border-black/[0.08] bg-white/60 font-medium text-slate-700 focus:border-slate-900 focus:outline-none cursor-pointer"
                >
                  <option value="all">Todos los movimientos</option>
                  <option value="charge">Solo Cobros</option>
                  <option value="refund">Solo Reembolsos</option>
                </select>
              </div>
            </div>

            {/* ─── VISTA DESKTOP (TABLA) ─── */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/50 backdrop-blur-md text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-white/70">
                  <tr>
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-4">Pedido / Cliente</th>
                    <th className="py-3 px-4 text-right">Bruto</th>
                    <th className="py-3 px-4 text-right">Comisión</th>
                    <th className="py-3 px-4 text-right">Neto</th>
                    <th className="py-3 px-4 text-right">Info</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/40">
                  {isLoading && !revenueData ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />
                          <span>Cargando transacciones...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        No se encontraron transacciones para el periodo seleccionado.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-white/55 transition-colors">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {new Date(tx.createdTimestamp).toLocaleDateString('es-ES', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-3 px-4">
                          {tx.orderId ? (
                            <div className="font-semibold text-slate-900">
                              Pedido #{tx.orderId}
                            </div>
                          ) : (
                            <div className="text-slate-500">{tx.description}</div>
                          )}
                          {tx.customerEmail && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                              {tx.customerEmail}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {tx.status === 'refunded' || tx.type === 'refund' || (tx.refundedCents || 0) > 0 ? (
                            <div className="flex flex-col items-end">
                              <span className="line-through text-slate-400 font-normal text-[11px]">
                                {formatCurrency(tx.grossCents)}
                              </span>
                              <span className="text-purple-700 font-bold">
                                {formatCurrency(Math.max(0, tx.grossCents - (tx.refundedCents || 0)))}
                              </span>
                            </div>
                          ) : (
                            formatCurrency(tx.grossCents)
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-amber-700 whitespace-nowrap">
                          -{formatCurrency(tx.feeCents)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-emerald-700 whitespace-nowrap">
                          {formatCurrency(tx.netCents)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <AdminInfoButton
                            size="xs"
                            title={tx.orderId ? `Pedido #${tx.orderId}` : 'Transacción Stripe'}
                            statusTone={tx.status === 'cancelled' ? 'error' : tx.status === 'refunded' || tx.type === 'refund' ? 'warn' : 'ok'}
                            items={[
                              { label: 'ID Stripe', value: tx.id, mono: true },
                              { label: 'Método', value: tx.paymentMethod || '—' },
                              { label: 'Estado', value: tx.status },
                            ]}
                            align="right"
                            ariaLabel={`Detalles Stripe de ${tx.id}`}
                          >
                            <a
                              href={`https://dashboard.stripe.com/payments/${tx.chargeId || tx.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 transition"
                            >
                              <span>Ver en Stripe</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </AdminInfoButton>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* ─── VISTA MÓVIL (CARDS) ─── */}
            <div className="md:hidden divide-y divide-slate-200/40 p-3 space-y-3">
              {filteredTransactions.length === 0 ? (
                <p className="py-6 text-center text-slate-400 text-xs">
                  No se encontraron transacciones para el periodo seleccionado.
                </p>
              ) : (
                filteredTransactions.map((tx) => (
                  <div key={tx.id} className="p-3.5 bg-white/60 backdrop-blur-xl rounded-2xl border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        {tx.orderId ? <p className="font-bold text-slate-900 truncate">Pedido #{tx.orderId}</p> : <p className="font-semibold text-slate-700 truncate">{tx.description}</p>}
                        {tx.customerEmail && <p className="text-[11px] text-slate-500 truncate">{tx.customerEmail}</p>}
                      </div>
                      <AdminInfoButton
                        size="xs"
                        title={tx.orderId ? `Pedido #${tx.orderId}` : 'Transacción Stripe'}
                        statusTone={tx.status === 'cancelled' ? 'error' : tx.status === 'refunded' || tx.type === 'refund' ? 'warn' : 'ok'}
                        items={[
                          { label: 'ID Stripe', value: tx.id, mono: true },
                          { label: 'Método', value: tx.paymentMethod || '—' },
                          { label: 'Estado', value: tx.status },
                        ]}
                        align="right"
                      >
                        <a
                          href={`https://dashboard.stripe.com/payments/${tx.chargeId || tx.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold"
                        >
                          <span>Ver en Stripe</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </AdminInfoButton>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/70 text-xs font-mono">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Bruto</span>
                        {tx.status === 'refunded' || tx.type === 'refund' || (tx.refundedCents || 0) > 0 ? (
                          <div className="flex flex-col">
                            <span className="line-through text-slate-400 text-[10px]">
                              {formatCurrency(tx.grossCents)}
                            </span>
                            <span className="font-bold text-purple-700">
                              {formatCurrency(Math.max(0, tx.grossCents - (tx.refundedCents || 0)))}
                            </span>
                          </div>
                        ) : (
                          <span className="font-bold text-slate-900">{formatCurrency(tx.grossCents)}</span>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Comisión</span>
                        <span className="font-semibold text-amber-700">-{formatCurrency(tx.feeCents)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Neto</span>
                        <span className="font-black text-emerald-700">{formatCurrency(tx.netCents)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
