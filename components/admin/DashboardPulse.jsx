"use client";

import React from 'react';
import Link from 'next/link';
import useI18n from '@/hooks/useI18n';
import { useCurrency } from '@/contexts/CurrencyContext';
import { 
  ShoppingBag, 
  ArrowRight, 
  AlertCircle, 
  CheckCircle2, 
  Package, 
  Star, 
  ExternalLink,
  Clock,
  Sparkles
} from 'lucide-react';

export default function DashboardPulse({ stats }) {
  const { locale } = useI18n();
  const { formatCurrency } = useCurrency();

  if (!stats) return null;

  const {
    recentOrders = [],
    criticalInventory = [],
    totalReviews = 0,
    averageRating = 0,
    recentReviews = [],
    totalOrders = 0,
    totalProducts = 0,
    outOfStockCount = 0,
    lowStockCount = 0
  } = stats;

  const getStatusBadge = (status) => {
    const s = String(status || '').toLowerCase();
    if (s.includes('cancel') || s === 'canceled' || s === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
          Cancelado
        </span>
      );
    }
    if (s.includes('entregad') || s === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          Entregado
        </span>
      );
    }
    if (s.includes('tránsito') || s.includes('camino') || s === 'in_transit' || s === 'shipped') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
          En tránsito
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        {status || 'Pendiente'}
      </span>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 pt-2 w-full max-w-full min-w-0">
      
      {/* PANEL 1: ÚLTIMOS PEDIDOS REGISTRADOS */}
      <div>
        <div className="p-4 sm:p-5 liquid-glass-panel liquid-glass-interactive rounded-xl flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-black/[0.06]">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-4 h-4 text-slate-400 stroke-[1.75] shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
                    Últimos Pedidos
                  </h3>
                  <p className="text-xs text-slate-500">
                    Transacciones recientes registradas en la tienda
                  </p>
                </div>
              </div>

              <Link
                href={`/${locale}/admin/orders`}
                className="corux-nav-link inline-flex items-center gap-1 py-0.5 text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors"
              >
                Ver todos ({totalOrders})
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Listado de pedidos */}
            <div className="divide-y divide-slate-200/50 mt-2">
              {recentOrders.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                  <p className="text-sm font-medium">Aún no se han registrado pedidos en la tienda.</p>
                </div>
              ) : (
                recentOrders.map((order) => (
                  <div
                    key={order.id}
                    className="py-3.5 flex items-center justify-between gap-4 hover:bg-white/55 -mx-2 px-2.5 rounded-xl transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {order.customerName}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          #{order.id.slice(-6)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span className="truncate max-w-[160px] sm:max-w-[200px]">
                          {order.firstItemName} {order.itemCount > 1 ? `+${order.itemCount - 1}` : ''}
                        </span>
                        <span>•</span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(order.createdAt?.seconds ? order.createdAt.seconds * 1000 : order.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {getStatusBadge(order.status)}
                      <span className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatCurrency(order.total)}
                      </span>
                      <Link
                        href={`/${locale}/admin/orders/${order.id}`}
                        className="text-slate-400 hover:text-slate-900 transition-colors p-1.5 rounded-lg hover:bg-white/70"
                        title="Ver detalle"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 mt-2 border-t border-white/70 flex items-center justify-between text-xs text-slate-500">
            <span>Total procesado: <strong className="text-slate-900">{formatCurrency(stats.totalRevenue || 0)}</strong></span>
            <span>Ratio entrega: <strong className="text-emerald-700">{totalOrders > 0 ? `${Math.round((stats.deliveredOrders / totalOrders) * 100)}%` : '100%'}</strong></span>
          </div>
        </div>
      </div>

      {/* PANEL 2: MONITOR DE CATÁLOGO & SATISFACCIÓN */}
      <div className="liquid-glass-bezel">
        <div className="p-4 sm:p-5 liquid-glass-panel liquid-glass-interactive rounded-[18px] flex flex-col justify-between h-full space-y-4 sm:space-y-5">
          
          {/* SECCIÓN A: SALUD DE INVENTARIO */}
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06]">
              <div className="flex items-center gap-2.5">
                <Package className="w-4 h-4 text-slate-400 stroke-[1.75] shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
                    Alertas de Stock
                  </h3>
                  <p className="text-xs text-slate-500">
                    Prendas que requieren reposición inmediata
                  </p>
                </div>
              </div>

              <Link
                href={`/${locale}/admin/products`}
                className="corux-nav-link inline-flex items-center gap-1 py-0.5 text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors"
              >
                Gestionar ({totalProducts})
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="mt-3 space-y-2.5">
              {criticalInventory.length === 0 ? (
                <div className="py-3.5 px-3 rounded-lg bg-white/40 backdrop-blur-md border border-black/[0.06] flex items-center gap-2.5 text-xs text-slate-700 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Todos los artículos del catálogo disponen de inventario suficiente.</span>
                </div>
              ) : (
                criticalInventory.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-white/45 backdrop-blur-md border border-black/[0.06] gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.images?.[0] ? (
                        <img
                          src={item.images[0]}
                          alt={item.name}
                          className="w-9 h-9 rounded-md object-cover border border-black/[0.06] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-md bg-slate-200/70 flex items-center justify-center shrink-0 text-slate-500">
                          <Package className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {item.category || 'General'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {(item.stock || 0) === 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                          Agotado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          {item.stock} uds restantes
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* SECCIÓN B: REPUTACIÓN Y VALORACIONES REALES */}
          <div className="pt-3 border-t border-white/70">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Satisfacción de Clientes
                </span>
              </div>
              <Link
                href={`/${locale}/admin/reviews`}
                className="text-xs font-semibold text-slate-700 hover:text-slate-950 transition-colors"
              >
                Ver reseñas ({totalReviews})
              </Link>
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white/60 backdrop-blur-md border border-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
              <div className="flex items-center gap-3">
                <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {averageRating > 0 ? averageRating.toFixed(1) : '—'}
                </div>
                <div>
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= Math.round(averageRating)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {totalReviews > 0 ? (totalReviews === 1 ? '1 opinión auténtica' : `${totalReviews} opiniones auténticas`) : 'Sin opiniones aún'}
                  </p>
                </div>
              </div>

              {recentReviews[0] && (
                <div className="max-w-[180px] sm:max-w-[220px] text-right truncate">
                  <p className="text-[11px] italic text-slate-600 truncate">
                    "{recentReviews[0].comment}"
                  </p>
                  <div className="flex items-center justify-end gap-1.5 mt-0.5">
                    {recentReviews[0].authorPhoto && (
                      <img
                        src={recentReviews[0].authorPhoto}
                        alt="Avatar"
                        className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
                      />
                    )}
                    <p className="text-[10px] text-slate-400 truncate">
                      — {recentReviews[0].authorName}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}
