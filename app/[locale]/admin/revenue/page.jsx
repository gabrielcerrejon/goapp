"use client";

import { useEffect, useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import useI18n from '@/hooks/useI18n';
import StripeStatusBanner from '@/components/admin/StripeStatusBanner';
import StripeSyncPanel from '@/components/admin/StripeSyncPanel';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import {
  TrendingUp,
  CreditCard,
  Percent,
  Wallet,
  RefreshCw,
  Search,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';

const RevenueCharts = dynamic(() => import('@/components/admin/RevenueCharts'), {
  ssr: false,
  loading: () => (
    <div className="h-72 liquid-glass-panel rounded-3xl animate-pulse flex items-center justify-center text-slate-400 text-xs">
      Cargando gráfico financiero de Stripe...
    </div>
  ),
});

export default function AdminRevenuePage() {
  const { user } = useAuth();
  const { formatCurrency } = useCurrency();
  const { locale } = useI18n();

  const [revenueData, setRevenueData] = useState(null);
  const [range, setRange] = useState('30d');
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
        console.warn('[Admin Revenue] Error fetching revenue:', data?.error);
      }
    } catch (err) {
      console.error('[Admin Revenue] Fetch error:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchRevenue(false, range);
  }, [user]);

  const stripeStatus = revenueData?.stripeStatus || null;
  const isConnected = Boolean(
    (revenueData?.connected && stripeStatus?.stateCode === 6) || Boolean(revenueData?.kpis)
  );
  const kpis = revenueData?.kpis || null;
  const timeline = revenueData?.timeline || [];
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
    <div className="space-y-6 sm:space-y-8 pb-12 w-full max-w-full min-w-0">
      {/* ─── CABECERA LIMPIA CON BOTÓN "i" DE STRIPE ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Ingresos
          </h1>
          <AdminInfoButton
            title="Integración y Auditoría Stripe"
            subtitle="Datos leídos de Stripe (balance, charges y balance_transactions)."
            statusTone={!isConnected ? 'error' : kpis?.isLivemode === false ? 'warn' : 'ok'}
            widthClass="w-[92vw] sm:w-[460px]"
            align="left"
            items={[
              {
                label: 'Estado Stripe',
                value: isConnected
                  ? kpis?.isLivemode === false
                    ? 'Conectado (Testmode)'
                    : 'Conectado (Livemode)'
                  : 'Sin conexión',
                tone: !isConnected ? 'error' : kpis?.isLivemode === false ? 'warn' : 'ok',
              },
              {
                label: 'Comisiones',
                value: 'Suma exacta desde balance_transactions',
              },
            ]}
            ariaLabel="Ver estado y sincronización de Stripe"
          >
            <div className="space-y-3 pt-1">
              <StripeStatusBanner
                stripeStatus={stripeStatus}
                lastUpdatedAt={revenueData?.lastUpdatedAt}
                onRetry={() => fetchRevenue(true)}
                isRefreshing={isRefreshing}
                compact={true}
              />
              {isConnected && revenueData?.syncStatus && (
                <StripeSyncPanel
                  syncStatus={revenueData.syncStatus}
                  onSyncCompleted={() => fetchRevenue(true)}
                />
              )}
              <a
                href="https://dashboard.stripe.com/payments"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
              >
                <span>Abrir Panel Oficial Stripe</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </AdminInfoButton>
        </div>

        <button
          type="button"
          onClick={() => fetchRevenue(true)}
          disabled={isRefreshing || isLoading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/75 hover:bg-white border border-white/90 ring-1 ring-black/[0.04] text-slate-700 text-xs font-bold transition-all shadow-[0_4px_14px_-4px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] cursor-pointer disabled:opacity-50 corux-tactile"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{isRefreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      </div>

      {/* ─── CONTENIDO FINANCIERO: SOLO SI ESTÁ CONECTADO EN ESTADO 6 ─── */}
      {!isConnected ? (
        <div className="liquid-glass-bezel">
          <div className="p-8 liquid-glass-panel rounded-[18px] text-center text-slate-500 text-xs font-medium">
            {stripeStatus?.message || 'No hay conexión activa con Stripe. Métricas económicas bloqueadas (No data).'}
          </div>
        </div>
      ) : (
        <>
          {/* ─── TARJETAS DE KPIS PRINCIPALES (LEÍDAS EXCLUSIVAMENTE DE STRIPE) ─── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Ingresos Brutos */}
            <div className="liquid-glass-bezel">
              <div className="p-5 liquid-glass-panel liquid-glass-interactive rounded-[18px] space-y-2 h-full">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-bold uppercase tracking-wider">Ingresos Brutos</span>
                  <div className="p-2 rounded-xl bg-white/75 border border-white/90 text-slate-900 shadow-2xs">
                    <CreditCard className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">
                  {formatCurrency(kpis?.totalGrossCents ?? 0)}
                </div>
                <p className="text-[11px] text-slate-500">
                  Total recaudado en <strong className="text-slate-800">{kpis?.chargesCount ?? 0}</strong> cobros exitosos
                </p>
              </div>
            </div>

            {/* KPI 2: Comisiones de Stripe */}
            <div className="liquid-glass-bezel">
              <div className="p-5 liquid-glass-panel liquid-glass-interactive rounded-[18px] space-y-2 h-full">
                <div className="flex items-center justify-between text-amber-700">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Comisiones Stripe</span>
                  <div className="p-2 rounded-xl bg-amber-50/15 text-amber-700 border border-amber-300/60">
                    <Percent className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-amber-800 font-mono tracking-tight">
                  -{formatCurrency(kpis?.totalFeesCents ?? 0)}
                </div>
                <p className="text-[11px] text-slate-500">
                  Comisiones pasarela
                </p>
              </div>
            </div>

            {/* KPI 3: Beneficio Neto Real */}
            <div className="liquid-glass-bezel">
              <div className="p-5 liquid-glass-panel liquid-glass-interactive rounded-[18px] space-y-2 relative overflow-hidden h-full">
                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-400/20 rounded-full blur-2xl pointer-events-none" />
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Beneficio Neto</span>
                  <div className="p-2 rounded-xl bg-emerald-50/15 text-emerald-700 border border-emerald-300/60">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-emerald-800 font-mono tracking-tight">
                  {formatCurrency(kpis?.totalNetCents ?? 0)}
                </div>
                <p className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Neto disponible
                </p>
              </div>
            </div>

            {/* KPI 4: Saldo en Stripe (Disponible + Pendiente) */}
            <div className="liquid-glass-bezel">
              <div className="p-5 liquid-glass-panel liquid-glass-interactive rounded-[18px] space-y-2 h-full">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-bold uppercase tracking-wider">Saldo en Stripe</span>
                  <div className="p-2 rounded-xl bg-white/75 border border-white/90 text-slate-900 shadow-2xs">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">
                  {formatCurrency(kpis?.availableBalanceCents ?? 0)}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-white/70">
                  <span>En tránsito (pendiente):</span>
                  <span className="font-mono font-bold text-slate-700">
                    {formatCurrency(kpis?.pendingBalanceCents ?? 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ─── FILTRO DE PERIODO Y GRÁFICO DE GANANCIAS ACUMULADAS ─── */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Evolución Temporal de Ingresos (Stripe)
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-full liquid-glass-pill-bar self-start sm:self-auto">
              {[
                { id: '7d', label: '7 días' },
                { id: '30d', label: '30 días' },
                { id: '90d', label: '90 días' },
                { id: '12m', label: '12 meses' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setRange(item.id);
                    fetchRevenue(false, item.id);
                  }}
                  className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                    range === item.id
                      ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)] font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <RevenueCharts timeline={timeline} />

          {/* ─── TABLA DETALLADA DE TRANSACCIONES DE STRIPE ─── */}
          <div className="liquid-glass-bezel">
            <div className="liquid-glass-panel rounded-[18px] overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-white/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 tracking-tight">
                    Movimientos
                  </h2>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  {/* Buscador */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por ID, pedido, email..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-8 pr-3 py-1.5 text-xs rounded-full border border-white/90 bg-white/75 focus:bg-white focus:outline-none ring-1 ring-black/[0.05] w-full sm:w-64"
                    />
                  </div>

                  {/* Selector de Tipo */}
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="px-3.5 py-1.5 text-xs rounded-full border border-white/90 bg-white/75 font-semibold text-slate-700 ring-1 ring-black/[0.05] cursor-pointer"
                  >
                    <option value="all">Todos los movimientos</option>
                    <option value="charge">Solo Cobros</option>
                    <option value="refund">Solo Reembolsos</option>
                  </select>
                </div>
              </div>

              {/* Vista Desktop (Tabla) */}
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
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                          No se encontraron transacciones para el filtro seleccionado.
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
                              ariaLabel={`Detalles técnicos de ${tx.id}`}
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

              {/* Vista Móvil (Cards) */}
              <div className="md:hidden divide-y divide-slate-200/40 p-3 space-y-3">
                {filteredTransactions.length === 0 ? (
                  <p className="py-6 text-center text-slate-400 text-xs">
                    No se encontraron transacciones en Stripe.
                  </p>
                ) : (
                  filteredTransactions.map((tx) => (
                    <div key={tx.id} className="p-3.5 bg-white/60 backdrop-blur-xl rounded-2xl border border-white/85 space-y-2">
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
                          <span className="font-bold text-slate-900">{formatCurrency(tx.grossCents)}</span>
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
            </div>
          </div>
        </>
      )}
    </div>
  );
}
