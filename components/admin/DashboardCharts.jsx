"use client";

import React, { useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import { Users, ShoppingBag, TrendingUp, Calendar, Activity } from 'lucide-react';
import { useCurrency } from '@/contexts/CurrencyContext';

try {
  ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Title,
    Tooltip,
    Legend,
    Filler
  );
} catch (e) {
  console.error('ChartJS Registration Error:', e);
}

export default function DashboardCharts({ timelines, stats }) {
  const { formatCurrency, currency } = useCurrency();
  const [selectedRange, setSelectedRange] = useState('30d');
  const [mode, setMode] = useState('cumulative'); // 'daily' | 'cumulative'

  const activeTimeline = timelines?.[selectedRange] || timelines?.['30d'] || timelines?.['14d'] || timelines?.['7d'];

  if (!activeTimeline || !activeTimeline.labels || activeTimeline.labels.length === 0) {
    return (
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel rounded-[18px] p-8 text-center text-slate-400">
          <Activity className="w-8 h-8 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
          <p className="text-sm font-medium">No hay registros cronológicos suficientes para graficar.</p>
        </div>
      </div>
    );
  }

  const { labels, users, orders, revenue } = activeTimeline;
  const isStripeConnected = Boolean(
    (stats?.stripe?.isConnected && stats?.stripeStatus?.stateCode === 6 && orders && revenue) ||
      (orders && revenue && Array.isArray(orders.daily) && Array.isArray(revenue.daily))
  );
  const disconnectedMsg = stats?.warning || stats?.stripeStatus?.message || 'Usando datos cacheados de Stripe';

  // Opciones comunes con estilo high-end minimalista
  const getCommonOptions = (formatter, stepSizeInteger = false) => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 600,
      easing: 'easeOutQuart',
    },
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(9, 14, 28, 0.88)',
        titleColor: '#f8fafc',
        bodyColor: '#e2e8f0',
        titleFont: { size: 11, weight: '600', family: 'system-ui, sans-serif' },
        bodyFont: { size: 12, weight: '500', family: 'system-ui, sans-serif' },
        padding: { top: 8, bottom: 8, left: 12, right: 12 },
        cornerRadius: 12,
        displayColors: false,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.16)',
        callbacks: {
          label: (context) => {
            const val = context.parsed.y;
            return formatter ? formatter(val) : `${val}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: '#64748b',
          font: { size: 10, family: 'system-ui, sans-serif' },
          maxRotation: 0,
          maxTicksLimit: 6,
        },
      },
      y: {
        grid: {
          color: 'rgba(15, 23, 42, 0.045)',
          drawTicks: false,
          borderDash: [3, 3],
        },
        border: { display: false },
        beginAtZero: true,
        ticks: {
          color: '#64748b',
          font: { size: 10, family: 'system-ui, sans-serif' },
          maxTicksLimit: 5,
          stepSize: stepSizeInteger ? 1 : undefined,
          precision: stepSizeInteger ? 0 : undefined,
          callback: (value) => {
            if (formatter && !stepSizeInteger) {
              return currency === 'USD' ? `$${value}` : `${value} €`;
            }
            return value;
          },
        },
      },
    },
  });

  // Datos Gráfico 1: Usuarios Registrados / Tiempo (Acumulada: Usuarios registrados totales / tiempo)
  const usersChartData = {
    labels,
    datasets: [
      {
        label: 'Usuarios Registrados Totales',
        data: users.cumulative,
        borderColor: '#334155',
        backgroundColor: (context) => {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return 'rgba(51, 65, 85, 0.08)';
          const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          gradient.addColorStop(0, 'rgba(51, 65, 85, 0.14)');
          gradient.addColorStop(1, 'rgba(51, 65, 85, 0.0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        borderWidth: 1.75,
        pointRadius: users.cumulative.length > 15 ? 0 : 2.5,
        pointHoverRadius: 4,
        pointBackgroundColor: '#0f172a',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      },
    ],
  };

  // Datos Gráfico 2: Pedidos / Tiempo
  const ordersSeries = isStripeConnected ? (mode === 'daily' ? orders.daily : orders.cumulative) : [];
  const ordersChartData = {
    labels,
    datasets: [
      {
        label: mode === 'daily' ? 'Pedidos Realizados' : 'Pedidos Acumulados',
        data: ordersSeries,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        hoverBackgroundColor: '#0f172a',
        borderRadius: 0,
        maxBarThickness: 10,
      },
    ],
  };

  // Datos Gráfico 3: Ingresos / Tiempo
  const revenueSeries = isStripeConnected ? (mode === 'daily' ? revenue.daily : revenue.cumulative) : [];
  const revenueChartData = {
    labels,
    datasets: [
      {
        label: mode === 'daily' ? 'Ingresos Diarios' : 'Ingresos Acumulados',
        data: revenueSeries,
        borderColor: '#0f172a',
        backgroundColor: (context) => {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return 'rgba(15, 23, 42, 0.08)';
          const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          gradient.addColorStop(0, 'rgba(15, 23, 42, 0.15)');
          gradient.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
          return gradient;
        },
        fill: true,
        tension: 0.35,
        borderWidth: 1.75,
        pointRadius: revenueSeries.length > 15 ? 0 : 2.5,
        pointHoverRadius: 4,
        pointBackgroundColor: '#0f172a',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      },
    ],
  };

  return (
    <div className="space-y-4 w-full max-w-full min-w-0 overflow-hidden">
      {/* Controles de Rango y Modo editoriales sin cápsulas */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2">
        <div>
          <h2 className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 uppercase">
            Evolución Cronológica
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
            Registro temporal de actividad exclusivamente real de la plataforma
          </p>
        </div>

        <div className="flex items-center gap-5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {/* Toggle Diario / Acumulado */}
          <div className="inline-flex items-center gap-3 text-xs shrink-0 border-b border-black/[0.08] pb-1">
            <button
              onClick={() => setMode('daily')}
              className={`pb-1 -mb-[5px] border-b-2 transition-colors cursor-pointer ${
                mode === 'daily'
                  ? 'border-slate-950 text-slate-950 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
              }`}
            >
              Diario
            </button>
            <button
              onClick={() => setMode('cumulative')}
              className={`pb-1 -mb-[5px] border-b-2 transition-colors cursor-pointer ${
                mode === 'cumulative'
                  ? 'border-slate-950 text-slate-950 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
              }`}
            >
              Acumulado
            </button>
          </div>

          <span className="w-px h-3.5 bg-black/10 shrink-0" aria-hidden="true" />

          {/* Rango 7D / 14D / 30D */}
          <div className="inline-flex items-center gap-3 text-xs font-mono shrink-0 border-b border-black/[0.08] pb-1">
            {['7d', '14d', '30d'].map((r) => (
              <button
                key={r}
                onClick={() => setSelectedRange(r)}
                className={`pb-1 -mb-[5px] border-b-2 uppercase transition-colors cursor-pointer ${
                  selectedRange === r
                    ? 'border-slate-950 text-slate-950 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Los 3 Gráficos en la MISMA FILA (Grid lg:grid-cols-3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        
        {/* GRÁFICO 1: AUTENTICADOS Y USUARIOS / TIEMPO */}
        <div>
          <div className="p-4 sm:p-5 liquid-glass-panel liquid-glass-interactive rounded-xl flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="w-3.5 h-3.5 text-slate-400 stroke-[1.75] shrink-0" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                    Autenticados
                  </span>
                </div>
                <span className="text-[11px] font-mono font-medium text-slate-500 shrink-0">
                  {users.totalNew > 0 ? `+${users.totalNew} en ${selectedRange}` : 'Sin altas'}
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {stats?.totalUsers ?? stats?.authenticatedUsers ?? users.currentTotal}
                </span>
                <span className="text-xs text-slate-500">
                  usuarios ({stats?.customerUsers ?? 0} estándar · {stats?.adminUsers ?? 0} admin)
                </span>
              </div>
            </div>

            <div className="h-48 mt-4">
              <Line
                data={usersChartData}
                options={getCommonOptions((val) => `${val} autenticados totales`, true)}
              />
            </div>
          </div>
        </div>

        {/* GRÁFICO 2: PEDIDOS / TIEMPO */}
        <div>
          <div className="p-4 sm:p-5 liquid-glass-panel liquid-glass-interactive rounded-xl flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShoppingBag className="w-3.5 h-3.5 text-slate-400 stroke-[1.75] shrink-0" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                    Pedidos / Fecha
                  </span>
                </div>
                <span className="text-[11px] font-mono font-medium text-slate-500 shrink-0">
                  {isStripeConnected ? `${orders.totalOrders} pedidos` : 'Sin datos'}
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {isStripeConnected ? orders.totalOrders : 'No data'}
                </span>
                <span className="text-xs text-slate-500">
                  {isStripeConnected ? 'órdenes verificadas en Stripe' : disconnectedMsg}
                </span>
              </div>
            </div>

            <div className="h-48 mt-4 flex items-center justify-center">
              {isStripeConnected ? (
                <div className="w-full h-full">
                  <Bar
                    data={ordersChartData}
                    options={getCommonOptions((val) => `${val} pedidos`, true)}
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-400 font-medium text-center px-4">
                  {disconnectedMsg}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* GRÁFICO 3: INGRESOS / TIEMPO */}
        <div>
          <div className="p-4 sm:p-5 liquid-glass-panel liquid-glass-interactive rounded-xl flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="w-3.5 h-3.5 text-slate-400 stroke-[1.75] shrink-0" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                    Ingresos / Fecha
                  </span>
                </div>
                <span className="text-[11px] font-mono font-medium text-slate-500 shrink-0">
                  {isStripeConnected ? formatCurrency(revenue.totalCents) : 'Sin datos'}
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {isStripeConnected ? formatCurrency(revenue.totalCents) : 'No data'}
                </span>
                <span className="text-xs text-slate-500">
                  {isStripeConnected ? (mode === 'daily' ? 'ingresos en ventana' : 'acumulado en ventana') : disconnectedMsg}
                </span>
              </div>
            </div>

            <div className="h-48 mt-4 flex items-center justify-center">
              {isStripeConnected ? (
                <div className="w-full h-full">
                  <Line
                    data={revenueChartData}
                    options={getCommonOptions((val) => formatCurrency(Math.round(val * 100)), false)}
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-400 font-medium text-center px-4">
                  {disconnectedMsg}
                </p>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
