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
import { Line } from 'react-chartjs-2';
import { TrendingUp, Layers, BarChart2 } from 'lucide-react';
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

export default function RevenueCharts({ timeline = [] }) {
  const { formatCurrency } = useCurrency();
  const [viewMode, setViewMode] = useState('cumulative'); // 'cumulative' | 'daily'

  if (!timeline || timeline.length === 0) {
    return (
      <div className="p-6 liquid-glass-panel rounded-xl text-center text-slate-400">
        <TrendingUp className="w-8 h-8 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
        <p className="text-xs font-medium">No hay cobros de Stripe registrados para graficar aún.</p>
      </div>
    );
  }

  const labels = timeline.map((t) => t.label);
  const isCumulative = viewMode === 'cumulative';

  const grossData = isCumulative
    ? timeline.map((t) => t.grossCum)
    : timeline.map((t) => t.grossDaily);

  const netData = isCumulative
    ? timeline.map((t) => t.netCum)
    : timeline.map((t) => t.netDaily);

  const feeData = isCumulative
    ? timeline.map((t) => t.feeCum)
    : timeline.map((t) => t.feeDaily);

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Ingresos Brutos',
        data: grossData,
        borderColor: '#0f172a',
        backgroundColor: 'rgba(15, 23, 42, 0.04)',
        fill: false,
        tension: 0.35,
        borderWidth: 2.5,
        pointRadius: timeline.length <= 15 ? 4 : 2,
        pointHoverRadius: 6,
        pointBackgroundColor: '#0f172a',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
      },
      {
        label: 'Beneficio Neto (Limpio tras Stripe)',
        data: netData,
        borderColor: '#475569',
        backgroundColor: 'rgba(71, 85, 105, 0.12)',
        fill: true,
        tension: 0.35,
        borderWidth: 2,
        pointRadius: timeline.length <= 15 ? 3 : 1.5,
        pointHoverRadius: 5,
        pointBackgroundColor: '#334155',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      },
    ],
  };

  const chartOptions = {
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
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: 'rgba(9, 14, 28, 0.88)',
        titleColor: '#f8fafc',
        bodyColor: '#e2e8f0',
        titleFont: { size: 11, weight: '700', family: 'system-ui, sans-serif' },
        bodyFont: { size: 12, weight: '500', family: 'system-ui, sans-serif' },
        padding: { top: 10, bottom: 10, left: 14, right: 14 },
        cornerRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.16)',
        callbacks: {
          label: (context) => {
            const val = context.parsed.y;
            const dsLabel = context.dataset.label || '';
            return ` ${dsLabel}: ${formatCurrency(Math.round(val * 100))}`;
          },
          afterBody: (tooltipItems) => {
            if (tooltipItems.length > 0) {
              const idx = tooltipItems[0].dataIndex;
              const feeVal = feeData[idx] || 0;
              return [` Comisiones Stripe: -${formatCurrency(Math.round(feeVal * 100))}`];
            }
            return [];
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
          maxTicksLimit: 7,
        },
      },
      y: {
        grid: {
          color: 'rgba(15, 23, 42, 0.045)',
          drawTicks: false,
        },
        border: { display: false },
        ticks: {
          color: '#64748b',
          font: { size: 10, family: 'system-ui, sans-serif' },
          maxTicksLimit: 5,
          callback: (value) => formatCurrency(Math.round(value * 100)),
        },
      },
    },
  };

  const lastPoint = timeline[timeline.length - 1];
  const currentGross = isCumulative ? lastPoint?.grossCum : timeline.reduce((acc, p) => acc + p.grossDaily, 0);
  const currentNet = isCumulative ? lastPoint?.netCum : timeline.reduce((acc, p) => acc + p.netDaily, 0);
  const currentFees = isCumulative ? lastPoint?.feeCum : timeline.reduce((acc, p) => acc + p.feeDaily, 0);

  return (
    <div>
      <div className="liquid-glass-panel rounded-xl overflow-hidden">
        {/* Barra superior con selector de modo */}
        <div className="p-4 sm:p-5 border-b border-black/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                Curva Financiera de Stripe
              </h3>
              <span className="text-[11px] font-medium text-slate-500 font-mono">
                · 30 Días
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isCumulative
                ? 'Progresión acumulativa: muestra el crecimiento continuo de ingresos vs beneficios netos.'
                : 'Cobros diarios: importes cobrados día a día en Stripe.'}
            </p>
          </div>

          {/* Selector de modo sin cápsulas */}
          <div className="flex items-center gap-4 border-b border-black/[0.08] pb-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('cumulative')}
              className={`inline-flex items-center gap-1.5 pb-1 -mb-[5px] border-b-2 text-xs transition-colors cursor-pointer ${
                isCumulative
                  ? 'border-slate-950 text-slate-950 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Acumulado</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`inline-flex items-center gap-1.5 pb-1 -mb-[5px] border-b-2 text-xs transition-colors cursor-pointer ${
                !isCumulative
                  ? 'border-slate-950 text-slate-950 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Diario</span>
            </button>
          </div>
        </div>

        {/* Resumen dinámico del periodo */}
        <div className="px-5 py-3.5 bg-white/45 backdrop-blur-md border-b border-white/70 grid grid-cols-3 gap-2 sm:gap-4 text-xs">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              {isCumulative ? 'Total Bruto' : 'Bruto Periodo'}
            </span>
            <span className="text-sm sm:text-base font-extrabold text-slate-900 font-mono">
              {formatCurrency(Math.round((currentGross || 0) * 100))}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Comisiones Stripe
            </span>
            <span className="text-sm sm:text-base font-extrabold text-amber-700 font-mono">
              -{formatCurrency(Math.round((currentFees || 0) * 100))}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Beneficio Neto
            </span>
            <span className="text-sm sm:text-base font-extrabold text-emerald-700 font-mono">
              {formatCurrency(Math.round((currentNet || 0) * 100))}
            </span>
          </div>
        </div>

        {/* Gráfico Chart.js */}
        <div className="p-4 sm:p-5">
          <div className="h-64 sm:h-72 w-full">
            <Line data={chartData} options={chartOptions} />
          </div>

          {/* Leyenda interactiva personalizada */}
          <div className="mt-4 pt-3 border-t border-white/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-slate-900 inline-block" />
                <span className="text-slate-700 font-medium">Ingresos Brutos</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                <span className="text-slate-700 font-medium">Beneficio Neto</span>
              </div>
            </div>
            <span className="text-[11px] text-slate-400">
              Fuente: Stripe API <code className="font-mono text-[10px]">balance_transactions</code>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
