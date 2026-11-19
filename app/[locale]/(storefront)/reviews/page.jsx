"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getProductsRealtime } from "@/services/products";
import { getAllReviewsRealtime } from "@/services/reviews";
import ProductReviewModal from "@/components/storefront/ProductReviewModal";
import ProductCardSkeleton from "@/components/shared/ProductCardSkeleton";
import { useI18n } from "@/hooks/useI18n";
import toast from "react-hot-toast";
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from "@/lib/constants/avatars";

export default function ReviewsPage() {
  const { t, translate, locale } = useI18n('Reviews');
  const [products, setProducts] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reviewModalProduct, setReviewModalProduct] = useState(null);

  useEffect(() => {
    let unsubReviews = () => {};
    const unsubProducts = getProductsRealtime(null, (prods) => {
      setProducts(prods);
      setIsLoading(false);
    }, (err) => {
      console.error("Error loading products:", err);
      setIsLoading(false);
    });

    unsubReviews = getAllReviewsRealtime((revs) => {
      setReviews(revs);
    });

    return () => {
      unsubProducts();
      unsubReviews();
    };
  }, []);

  const handleReviewSubmitted = ({ productId, rating }) => {
    toast.success(`⭐ ¡Gracias! Valoración de ${rating}★ registrada.`);
  };

  const sortedProducts = [...products].sort((a, b) => (b.rating || 0) - (a.rating || 0));

  const averageStoreRating = products.length > 0
    ? (products.reduce((acc, p) => acc + (p.rating || 5), 0) / products.length).toFixed(1)
    : "4.9";

  return (
    <div className="min-h-screen bg-neutral-50/40 py-10 sm:py-14">
      <main className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10">
        
        {/* Cabecera Principal */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-neutral-200 shadow-xs flex flex-col md:flex-row justify-between md:items-end gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-amber-400 text-lg">★★★★★</span>
              <span className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                {translate('Ranking Oficial de Calidad · Puntuación Media')} {averageStoreRating}★
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
              {t('title', 'Opiniones y Experiencias de Clientes')}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 max-w-xl leading-relaxed">
              {t('subtitle', 'Puntuaciones verificadas de 0 a 5 estrellas calculadas en base a las opiniones de compradores reales y experiencias de entrega en Taquillas InPost.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => setReviewModalProduct(products[0] || null)}
              className="px-4 py-2.5 rounded-xl bg-neutral-900 text-white text-xs font-bold hover:bg-neutral-800 transition-colors shadow-xs flex items-center gap-1.5"
            >
              <span>+</span>
              <span>{t('write_review', 'Escribir una Opinión')}</span>
            </button>
          </div>
        </div>

        {/* Tabla de Ranking Oficial (Leaderboard) */}
        <section className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-7 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-neutral-100 gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900">
                {translate('Leaderboard: Productos Mejor Valorados')}
              </h2>
              <p className="text-xs text-neutral-500">{translate('Ordenados en tiempo real según la satisfacción de clientes')}</p>
            </div>
            <span className="text-xs font-mono text-neutral-400">
              {products.length} {translate('productos clasificados')}
            </span>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-center gap-4 p-3 bg-neutral-50 rounded-xl animate-pulse">
                  <div className="w-8 h-8 bg-neutral-200 rounded" />
                  <div className="w-16 h-16 bg-neutral-200 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="w-1/3 h-4 bg-neutral-200 rounded" />
                    <div className="w-1/4 h-3 bg-neutral-200 rounded" />
                  </div>
                  <div className="w-24 h-8 bg-neutral-200 rounded-lg" />
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {sortedProducts.map((p, rankIdx) => {
                const rating = Number(p.rating || 5);
                const roundedStars = Math.min(5, Math.max(1, Math.round(rating)));
                const reviewCount = p.reviewCount !== undefined ? p.reviewCount : 0;

                return (
                  <div key={p.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <span className={`text-base sm:text-lg font-black font-mono w-7 text-center shrink-0 ${
                        rankIdx === 0 ? "text-amber-500" : rankIdx === 1 ? "text-neutral-400" : rankIdx === 2 ? "text-amber-700" : "text-neutral-300"
                      }`}>
                        #{rankIdx + 1}
                      </span>

                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                        {p.images?.[0] ? (
                          <img src={p.images[0]} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400">IMG</div>
                        )}
                      </div>

                      <div className="min-w-0">
                        {p.category && (
                          <p className="text-[10px] uppercase font-mono tracking-wider text-neutral-400">
                            {p.category}
                          </p>
                        )}
                        <h3 className="font-bold text-sm sm:text-base text-neutral-900 truncate">
                          {p.name}
                        </h3>

                        <div className="flex items-center gap-2 mt-1">
                          <div className="flex text-amber-400 text-xs tracking-tighter" aria-label={`Calificación: ${rating.toFixed(1)} de 5`}>
                            {"★".repeat(roundedStars) + "☆".repeat(5 - roundedStars)}
                          </div>
                          <span className="text-xs font-black text-neutral-900">{rating.toFixed(1)} / 5.0</span>
                          <span className="text-[11px] text-neutral-400">({reviewCount} opiniones)</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                      <Link
                        href={`/products/${p.sku ? p.sku.toLowerCase() : p.slug}`}
                        className="text-xs font-semibold px-3.5 py-2 rounded-xl border border-neutral-300 hover:bg-neutral-100 transition-colors shadow-2xs"
                      >
                        Ver Ficha
                      </Link>
                      <button
                        onClick={() => setReviewModalProduct(p)}
                        className="text-xs font-bold px-3.5 py-2 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 transition-colors shadow-2xs flex items-center gap-1"
                      >
                        <span>★</span>
                        <span>Valorar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Listado de Últimas Valoraciones de Clientes */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900">
              Últimas Valoraciones Emitidas ({reviews.length})
            </h2>
            <span className="text-xs text-neutral-400">Entregas verificadas con InPost</span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="p-5 bg-white rounded-xl border border-neutral-200 space-y-3 animate-pulse">
                  <div className="h-4 bg-neutral-200 rounded w-1/3" />
                  <div className="h-3 bg-neutral-200 rounded w-full" />
                  <div className="h-3 bg-neutral-200 rounded w-2/3" />
                </div>
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="p-8 bg-white rounded-xl border border-neutral-200 text-center text-xs text-neutral-500">
              Aún no hay valoraciones publicadas. ¡Sé el primero en calificar un producto tras recibir tu pedido!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviews.map((r) => {
                const dateStr = r.createdAt
                  ? typeof r.createdAt === 'number'
                    ? new Date(r.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
                    : r.createdAt
                  : t("recent", "Reciente");
                const rating = Number(r.rating || 5);
                const roundedStars = Math.min(5, Math.max(1, Math.round(rating)));

                return (
                  <div key={r.id} className="p-5 bg-white rounded-xl border border-neutral-200 space-y-2.5 shadow-2xs hover:shadow-xs transition-shadow">
                    <div className="flex justify-between items-start gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolveAvatarUrl(r.authorPhoto || r.avatarUrl)}
                          alt={r.authorName || "Cliente"}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = DEFAULT_AVATAR_URL;
                          }}
                          className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-neutral-200 bg-neutral-100"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-xs text-neutral-900 truncate">
                              {r.authorName || r.displayName || (r.verifiedPurchase ? "Comprador Verificado" : "Cliente")}
                            </p>
                            {r.verifiedPurchase && (
                              <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-medium shrink-0">
                                ✓ Verificado
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-0.5 truncate">
                            {r.productName || "Producto de la tienda"} &middot; {dateStr}
                          </p>
                        </div>
                      </div>
                      <div className="flex text-amber-400 text-xs shrink-0">
                        {"★".repeat(roundedStars) + "☆".repeat(5 - roundedStars)}
                      </div>
                    </div>

                    <p className="text-xs text-neutral-700 italic leading-relaxed">
                      "{r.comment || r.message || "Excelente compra"}"
                    </p>

                    {r.deliveryExperience && (
                      <p className="text-[11px] text-neutral-500 pt-2 border-t border-neutral-100 flex items-center gap-1.5">
                        <span>📍</span>
                        <span>{r.deliveryExperience}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Modal de Feedback / Reseña */}
        {reviewModalProduct && (
          <ProductReviewModal
            isOpen={!!reviewModalProduct}
            onClose={() => setReviewModalProduct(null)}
            product={reviewModalProduct}
            onReviewSubmitted={handleReviewSubmitted}
          />
        )}
      </main>
    </div>
  );
}
