"use client";

import React from 'react';
import Link from 'next/link';
import useI18n from '@/hooks/useI18n';
import { 
  Star, 
  MessageSquare, 
  ArrowRight, 
  CheckCircle2, 
  Truck, 
  ExternalLink, 
  Sparkles,
  Package,
  Clock,
  CornerDownRight
} from 'lucide-react';

export default function DashboardReviews({ stats }) {
  const { locale } = useI18n();

  if (!stats) return null;

  const {
    totalReviews = 0,
    averageRating = 0,
    recentReviews = [],
    reviews = []
  } = stats;

  const displayReviews = recentReviews.length > 0 ? recentReviews : (reviews || []).slice(0, 4);

  // Calcular distribución de estrellas
  const allRevs = reviews.length > 0 ? reviews : recentReviews;
  const ratingCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  allRevs.forEach((r) => {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5)));
    ratingCounts[star] = (ratingCounts[star] || 0) + 1;
  });

  const positiveReviewsCount = (ratingCounts[5] || 0) + (ratingCounts[4] || 0);
  const positivePercentage = totalReviews > 0 ? Math.round((positiveReviewsCount / totalReviews) * 100) : 100;

  const formatDate = (val) => {
    if (!val) return 'Reciente';
    try {
      const ms = typeof val === 'number' ? val : (val.seconds ? val.seconds * 1000 : Date.parse(val));
      if (isNaN(ms)) return 'Reciente';
      return new Date(ms).toLocaleDateString(locale === 'es-ES' ? 'es-ES' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return 'Reciente';
    }
  };

  return (
    <div className="w-full max-w-full min-w-0">
      <div className="transition-all">
        <div className="p-4 sm:p-6 liquid-glass-panel rounded-xl">
          
          {/* HEADER DE LA SECCIÓN DE RESEÑAS */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-black/[0.06]">
            <div className="flex items-center gap-3">
              <Star className="w-4 h-4 text-slate-400 stroke-[1.75] shrink-0" />
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                    Reseñas y Satisfacción de Clientes
                  </h2>
                  <span className="text-xs font-mono font-semibold text-slate-600">
                    ★ {averageRating > 0 ? averageRating.toFixed(1) : '5.0'} / 5.0
                  </span>
                  {totalReviews > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <CheckCircle2 className="w-3 h-3 text-slate-400" />
                      {positivePercentage}% positivas
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Opiniones de compradores verificados, valoración de prendas y experiencia de entrega
                </p>
              </div>
            </div>

            <Link
              href={`/${locale}/admin/reviews`}
              className="corux-nav-link inline-flex items-center gap-1.5 py-0.5 text-slate-700 hover:text-slate-950 text-xs font-semibold transition-colors self-start sm:self-auto group"
            >
              <span>Gestionar Reseñas ({totalReviews})</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>

          {/* CUERPO PRINCIPAL: RESUMEN DE RATING + TARJETAS DE OPINIONES */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 pt-5">
            
            {/* COLUMNA IZQUIERDA (lg:col-span-4): DESGLOSE DE PUNTUACIÓN */}
            <div className="lg:col-span-4 bg-white/60 backdrop-blur-xl rounded-2xl p-4 sm:p-5 border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Índice de Satisfacción
                </span>

                <div className="flex items-baseline gap-2.5 mt-1.5">
                  <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                    {averageRating > 0 ? averageRating.toFixed(1) : '—'}
                  </span>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= Math.round(averageRating || 5)
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Basado en {totalReviews} {totalReviews === 1 ? 'reseña real' : 'reseñas reales'}
                    </p>
                  </div>
                </div>

                {/* BARRAS DE DISTRIBUCIÓN DE ESTRELLAS */}
                <div className="space-y-1.5 mt-5">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = ratingCounts[star] || 0;
                    const pct = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                    return (
                      <div key={star} className="flex items-center gap-2 text-xs">
                        <span className="w-5 text-slate-500 font-medium text-[11px] flex items-center justify-end gap-0.5">
                          {star} <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400 inline" />
                        </span>
                        <div className="flex-1 h-2 bg-slate-200/70 rounded-full overflow-hidden shadow-inner">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-6 text-[10px] text-slate-400 tabular-nums text-right">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* PIE DEL RESUMEN */}
              <div className="pt-4 mt-4 border-t border-white/70 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1.5 text-emerald-700 font-medium text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  100% Compras Verificadas
                </span>
                <Link
                  href={`/${locale}/admin/reviews`}
                  className="text-[11px] font-semibold text-slate-700 hover:text-black underline underline-offset-2 transition-colors"
                >
                  Filtrar por estrella
                </Link>
              </div>
            </div>

            {/* COLUMNA DERECHA (lg:col-span-8): LISTADO DE RESEÑAS RECIENTES */}
            <div className="lg:col-span-8">
              {displayReviews.length === 0 ? (
                <div className="h-full min-h-[200px] flex flex-col items-center justify-center p-8 rounded-2xl bg-white/50 backdrop-blur-xl border border-dashed border-slate-300/70 text-center">
                  <div className="w-12 h-12 rounded-full bg-white/80 border border-white flex items-center justify-center text-slate-400 mb-3 shadow-xs">
                    <MessageSquare className="w-5 h-5 stroke-[1.5]" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Aún no se han recibido reseñas
                  </h3>
                  <p className="text-xs text-slate-500 max-w-sm mt-1">
                    Las opiniones que los clientes publiquen al recibir sus prendas se sincronizarán aquí automáticamente para su revisión y respuesta.
                  </p>
                  <Link
                    href={`/${locale}/admin/reviews`}
                    className="mt-4 px-4 py-1.5 bg-white/80 hover:bg-white text-slate-800 text-xs font-semibold rounded-full transition-all border border-white/90 shadow-xs"
                  >
                    Ver panel de reseñas
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {displayReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3.5 bg-white/60 hover:bg-white/85 backdrop-blur-xl rounded-2xl border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] flex flex-col justify-between transition-all duration-300 space-y-3"
                    >
                      {/* CABECERA DE LA RESEÑA (AUTOR + RATING + FECHA) */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {rev.authorPhoto ? (
                              <img
                                src={rev.authorPhoto}
                                alt={rev.authorName || 'Cliente'}
                                className="w-7 h-7 rounded-full object-cover border border-white/80 shrink-0"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-slate-200/80 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                                {(rev.authorName || 'C').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {rev.authorName || 'Cliente'}
                              </p>
                              {rev.verifiedPurchase && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700">
                                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                  Comprador verificado
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="flex items-center gap-0.5 text-amber-400 justify-end">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3 h-3 ${
                                    star <= (Number(rev.rating) || 5)
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10px] text-slate-400">
                              {formatDate(rev.createdAt)}
                            </span>
                          </div>
                        </div>

                        {/* COMENTARIO DEL CLIENTE */}
                        <div className="relative pl-3 border-l-2 border-slate-300/80 py-0.5 my-2">
                          <p className="text-xs text-slate-800 italic leading-relaxed line-clamp-3">
                            "{rev.comment}"
                          </p>
                        </div>

                        {/* BADGES DE ENTREGA Y DETALLES */}
                        {rev.deliveryExperience && (
                          <div className="mt-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-white/80 text-slate-700 border border-white/90 shadow-2xs">
                              <Truck className="w-3 h-3 text-slate-500" />
                              {rev.deliveryExperience}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* PIE DE LA TARJETA: PRODUCTO VINCULADO + ENLACE */}
                      <div className="pt-2.5 border-t border-white/70 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          {rev.productImage ? (
                            <img
                              src={rev.productImage}
                              alt={rev.productName || 'Prenda'}
                              className="w-5 h-5 rounded-md object-cover border border-white/80 shrink-0"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="text-[11px] font-medium text-slate-600 truncate">
                            {rev.productName || 'Prenda de catálogo'}
                          </span>
                        </div>

                        <Link
                          href={`/${locale}/admin/reviews`}
                          className="text-[11px] font-semibold text-slate-900 hover:text-black flex items-center gap-1 shrink-0 transition-colors"
                          title="Gestionar reseña"
                        >
                          {rev.adminReply ? (
                            <span className="text-emerald-700 font-medium">Respondida</span>
                          ) : (
                            <span>Responder</span>
                          )}
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      </div>
    </div>
  );
}
