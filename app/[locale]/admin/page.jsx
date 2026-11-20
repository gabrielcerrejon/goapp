"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useAuth } from '@/contexts/AuthContext';
import useI18n from '@/hooks/useI18n';
import DashboardStats from '@/components/admin/DashboardStats';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import StripeStatusBanner from '@/components/admin/StripeStatusBanner';
import { subscribeAdminStats, getAdminStats } from '@/services/stats';
import { Plus, RefreshCw } from 'lucide-react';

const DashboardCharts = dynamic(() => import('@/components/admin/DashboardCharts'), {
  ssr: false,
  loading: () => (
    <div className="space-y-3 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-4 w-36 bg-white/60 rounded-md" />
        <div className="h-7 w-40 bg-white/60 rounded-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {[1, 2, 3].map((i) => (
          <div key={i} className="liquid-glass-bezel">
            <div className="liquid-glass-panel rounded-[18px] p-5 space-y-4">
              <div className="h-4 w-24 bg-slate-200/70 rounded-sm" />
              <div className="h-44 w-full bg-white/50 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  ),
});

const DashboardPulse = dynamic(() => import('@/components/admin/DashboardPulse'), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-pulse">
      {[1, 2].map((i) => (
        <div key={i} className="liquid-glass-bezel">
          <div className="liquid-glass-panel rounded-[18px] p-5 space-y-4">
            <div className="h-4 w-32 bg-slate-200/70 rounded-sm" />
            <div className="space-y-3">
              {[1, 2, 3].map((j) => (
                <div key={j} className="h-10 w-full bg-white/50 rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  ),
});

const DashboardReviews = dynamic(() => import('@/components/admin/DashboardReviews'), {
  ssr: false,
  loading: () => (
    <div className="liquid-glass-bezel animate-pulse">
      <div className="liquid-glass-panel rounded-[18px] p-5 space-y-4">
        <div className="h-5 w-48 bg-slate-200/70 rounded-sm" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 bg-white/50 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  ),
});

const RevenueTable = dynamic(() => import('@/components/admin/RevenueTable'), {
  ssr: false,
  loading: () => (
    <div className="h-64 liquid-glass-panel rounded-3xl animate-pulse flex items-center justify-center text-slate-500 text-xs font-medium">
      Cargando registro de transacciones de Stripe...
    </div>
  ),
});

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { locale } = useI18n();
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.removeItem('admin_stats_cache');
    } catch (_) {}

    if (user === undefined) return;
    if (!user) {
      setIsLoading(false);
      return;
    }

    let unsubscribe = () => {};

    const safetyTimer = setTimeout(() => {
      setIsLoading(false);
    }, 8000);

    unsubscribe = subscribeAdminStats(user, (data) => {
      clearTimeout(safetyTimer);
      if (data) setStats(data);
      setIsLoading(false);
    });

    return () => {
      clearTimeout(safetyTimer);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [user]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      const data = await getAdminStats(user, true);
      if (data) setStats(data);
    } catch (e) {
      console.error('Error refreshing stats:', e);
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  useEffect(() => {
    fetch('/api/admin/sync-architecture').catch(() => {});
  }, []);

  const stripeStatusObj =
    stats && typeof stats.stripeStatus === 'object' && stats.stripeStatus !== null
      ? stats.stripeStatus
      : stats && typeof stats.stripe?.status === 'object' && stats.stripe?.status !== null
      ? stats.stripe.status
      : null;
  const isStripeOk = Boolean((stats?.stripeConnected ?? stats?.stripe?.isConnected) && stripeStatusObj?.stateCode === 6);
  const stripeTone = !stats ? 'neutral' : isStripeOk ? 'ok' : stats.warning ? 'warn' : 'error';

  return (
    <div className="space-y-5 sm:space-y-7 pb-10 w-full max-w-full min-w-0">
      {/* HEADER PRINCIPAL LIMPIO ESTILO CORUXWEB */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 pb-3 border-b border-slate-200/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Panel Principal
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              Resumen diario de ventas, pedidos y catálogo
            </p>
          </div>
          {stats && (
            <AdminInfoButton
              title="Estado Stripe y Fuente de Datos"
              subtitle="Métricas económicas sincronizadas desde Stripe"
              statusTone={stripeTone}
              align="left"
              widthClass="w-80 sm:w-[440px]"
              items={[
                {
                  label: "Conexión Stripe",
                  value: isStripeOk
                    ? (stats.stripe?.isLivemode ? "Stripe OK · Producción (Live)" : "Stripe OK · Test")
                    : (stats.warning ? "Caché activa" : "Sin conexión"),
                  tone: isStripeOk ? "ok" : stats.warning ? "warn" : "error",
                },
                ...(stats.lastUpdatedAt
                  ? [
                      {
                        label: "Última lectura",
                        value: new Date(stats.lastUpdatedAt).toLocaleTimeString(locale || 'es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                        mono: true,
                      },
                    ]
                  : []),
              ]}
            >
              {stripeStatusObj ? (
                <StripeStatusBanner
                  stripeStatus={stripeStatusObj}
                  lastUpdatedAt={stats.lastUpdatedAt}
                  onRetry={handleManualRefresh}
                  isRefreshing={isRefreshing}
                  isUsingCachedData={!isStripeOk && Boolean(stats.warning || typeof stats.totalRevenue === 'number')}
                  warning={stats.warning}
                />
              ) : null}
            </AdminInfoButton>
          )}
        </div>

        {/* Acciones Rápidas del Administrador */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            onClick={handleManualRefresh}
            className="p-2 text-slate-500 hover:text-slate-950 transition-colors shrink-0 cursor-pointer corux-tactile"
            title="Refrescar métricas"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          <Link
            href={`/${locale}/admin/products/new`}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-white bg-neutral-950 hover:bg-neutral-800 rounded-md transition-colors corux-tactile"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2]" />
            <span>Nueva Función Freemium</span>
          </Link>
        </div>
      </div>

      {/* CONTENIDO PRINCIPAL: SKELETON O WIDGETS */}
      {isLoading && !stats ? (
        <div className="space-y-5 sm:space-y-7 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="liquid-glass-bezel">
                <div className="p-4 liquid-glass-panel rounded-[18px] space-y-3">
                  <div className="h-3 w-20 bg-slate-200/70 rounded-sm" />
                  <div className="h-7 w-28 bg-slate-300/70 rounded-md" />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="liquid-glass-bezel">
                <div className="p-5 liquid-glass-panel rounded-[18px] space-y-4">
                  <div className="h-4 w-28 bg-slate-200/70 rounded-sm" />
                  <div className="h-44 w-full bg-white/50 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : stats ? (
        <>
          {/* 1. RIBBON DE KPIs SUPERIOR + ESTADO DE CONEXIÓN Y SINCRONIZACIÓN DE STRIPE */}
          <DashboardStats
            stats={stats}
            onRefresh={handleManualRefresh}
            isRefreshing={isRefreshing}
          />

          {/* 2. LOS 3 GRÁFICOS EN LA MISMA FILA */}
          <DashboardCharts timelines={stats.timelines} stats={stats} />

          {/* 3. TABLA DE INGRESOS Y GANANCIAS NETAS/BRUTAS EN TIEMPO REAL */}
          <RevenueTable initialRange="30d" showViewAllLink={true} />

          {/* 4. ELEMENTOS OPERATIVOS (PEDIDOS RECIENTES, ALERTAS STOCK) */}
          <DashboardPulse stats={stats} />

          {/* 5. SECCIÓN DEDICADA DE RESEÑAS Y SATISFACCIÓN DE CLIENTES */}
          <DashboardReviews stats={stats} />
        </>
      ) : (
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel rounded-[18px] p-8 text-center text-slate-500">
            <p>No se encontraron datos disponibles en este momento.</p>
          </div>
        </div>
      )}
    </div>
  );
}
