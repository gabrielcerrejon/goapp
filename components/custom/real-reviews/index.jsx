"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Star,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Truck,
  MessageSquare,
} from "lucide-react";
import LocalizedLink from "@/components/shared/LocalizedLink";
import {
  getAllReviewsRealtime,
  enrichReviewsWithProducts,
} from "@/services/reviews";
import {
  DEFAULT_AVATAR_URL,
  resolveAvatarUrl,
} from "@/lib/constants/avatars";

const SAFE_EXTERNAL_ORIGIN_BASE = "https://corux.local";

function formatReviewDate(createdAt) {
  if (!createdAt) return "";
  try {
    const date =
      typeof createdAt?.toDate === "function"
        ? createdAt.toDate()
        : new Date(createdAt);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function resolveProductPath(review, productsList = []) {
  const matchedProduct =
    Array.isArray(productsList) && review?.productId
      ? productsList.find(
          (p) => p?.id === review.productId || p?.sku === review.productSku
        )
      : null;

  const sku = matchedProduct?.sku || review?.productSku || "";
  const slug = matchedProduct?.slug || review?.productSlug || "";
  const name = matchedProduct?.name || review?.productName || "Producto";
  const image =
    matchedProduct?.image ||
    matchedProduct?.images?.[0] ||
    review?.productImage ||
    "";

  const identifier = sku
    ? String(sku).trim().toLowerCase()
    : slug
      ? String(slug).trim()
      : "";

  const href = identifier ? `/products/${encodeURIComponent(identifier)}` : null;

  return {
    href,
    name,
    image,
    sku: sku ? String(sku).toUpperCase() : "",
  };
}

function getSafeImageSrc(src) {
  if (!src || typeof src !== "string") return "";
  const trimmed = src.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const parsed = new URL(trimmed, SAFE_EXTERNAL_ORIGIN_BASE);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return "";
  }
  return "";
}

function StarRow({ rating = 5, isDark = false }) {
  const safeRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  return (
    <div
      className="flex items-center gap-0.5"
      aria-label={`${safeRating} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`w-3.5 h-3.5 ${
            star <= safeRating
              ? "fill-amber-400 text-amber-400"
              : isDark
                ? "text-neutral-700"
                : "text-neutral-300"
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

/**
 * Componente editorial desacoplado de Reseñas Reales.
 * Lee las reseñas publicadas en tiempo real y enlaza cada valoración directamente con su producto.
 */
export default function RealReviewsShowcase({
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  sharedData = null,
  isDarkTheme = undefined,
  maxItems = 12,
  showAllReviewsLink = true,
  className = "",
}) {
  const isEditMode = mode === "edit";
  const allProducts = Array.isArray(sharedData?.allProducts)
    ? sharedData.allProducts
    : [];

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");
  const [domIsDark, setDomIsDark] = useState(false);

  const trackRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const hasInteractedRef = useRef(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncDomTheme = () => {
      setDomIsDark(document.documentElement.classList.contains("dark"));
    };
    syncDomTheme();
    const observer = new MutationObserver(syncDomTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const effectiveDark =
    sharedData?.isSectionBgDark !== undefined
      ? Boolean(sharedData.isSectionBgDark)
      : isDarkTheme !== undefined
        ? Boolean(isDarkTheme)
        : sharedData?.isDarkTheme !== undefined
          ? Boolean(sharedData.isDarkTheme)
          : domIsDark;

  useEffect(() => {
    let active = true;
    const unsubscribe = getAllReviewsRealtime(
      (incomingReviews) => {
        if (!active) return;
        const list = Array.isArray(incomingReviews) ? incomingReviews : [];
        const enriched =
          allProducts.length > 0
            ? enrichReviewsWithProducts(list, allProducts)
            : list;
        setReviews(enriched.slice(0, maxItems));
        setLoading(false);
      },
      null
    );

    return () => {
      active = false;
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    };
  }, [allProducts.length, maxItems]);

  const enrichedReviews = useMemo(() => {
    if (!reviews.length) return [];
    const base =
      allProducts.length > 0
        ? enrichReviewsWithProducts(reviews, allProducts)
        : reviews;
    return base.map((review) => ({
      ...review,
      productMeta: resolveProductPath(review, allProducts),
    }));
  }, [reviews, allProducts]);

  const stats = useMemo(() => {
    if (!enrichedReviews.length) return { average: "5.0", count: 0 };
    const total = enrichedReviews.reduce(
      (acc, r) => acc + (Number(r.rating) || 5),
      0
    );
    return {
      average: (total / enrichedReviews.length).toFixed(1),
      count: enrichedReviews.length,
    };
  }, [enrichedReviews]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const announceSlide = (index, total) => {
    if (!hasInteractedRef.current || total <= 0) return;
    setStatusAnnouncement(`Mostrando reseña ${index + 1} de ${total}`);
  };

  const scrollByCard = (direction) => {
    const track = trackRef.current;
    if (!track) return;
    hasInteractedRef.current = true;

    const firstCard = track.querySelector("[data-review-card='true']");
    const cardWidth = firstCard ? firstCard.getBoundingClientRect().width : 340;
    const gap = 20;
    const delta = (cardWidth + gap) * direction;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    track.scrollBy({
      left: delta,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });

    const nextIdx = Math.max(
      0,
      Math.min(enrichedReviews.length - 1, activeIndex + direction)
    );
    setActiveIndex(nextIdx);
    announceSlide(nextIdx, enrichedReviews.length);
  };

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track || !enrichedReviews.length) return;
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      const firstCard = track.querySelector("[data-review-card='true']");
      if (!firstCard) return;
      const step = firstCard.getBoundingClientRect().width + 20;
      if (step <= 0) return;
      const idx = Math.max(
        0,
        Math.min(
          enrichedReviews.length - 1,
          Math.round(track.scrollLeft / step)
        )
      );
      setActiveIndex(idx);
      if (hasInteractedRef.current) {
        announceSlide(idx, enrichedReviews.length);
      }
    }, 120);
  };

  const handleCardNavigationClick = (e) => {
    if (isEditMode) {
      e.preventDefault();
      e.stopPropagation();
      onSelect?.();
    }
  };

  const textPrimary = effectiveDark ? "text-white" : "text-neutral-900";
  const textSecondary = effectiveDark ? "text-neutral-300" : "text-neutral-600";
  const textMuted = effectiveDark ? "text-neutral-400" : "text-neutral-500";
  const shellBg = effectiveDark
    ? "bg-white/[0.05] ring-white/12"
    : "bg-neutral-100/80 ring-neutral-950/[0.06]";
  const cardBg = effectiveDark
    ? "bg-neutral-950/95 border-white/10 shadow-none"
    : "bg-white border-neutral-200/90 shadow-xs";
  const footerDivider = effectiveDark
    ? "border-white/10"
    : "border-neutral-200/80";
  const focusOutlineClass = effectiveDark
    ? "focus-visible:outline-white"
    : "focus-visible:outline-neutral-900";
  const skeletonTone = effectiveDark ? "bg-neutral-800" : "bg-neutral-200";

  return (
    <div
      className={`relative w-full ${className}`}
      onClick={
        isEditMode
          ? (e) => {
              e.stopPropagation();
              onSelect?.();
            }
          : undefined
      }
    >
      <style>{`
        .real-reviews-track {
          scrollbar-width: none;
          -ms-overflow-style: none;
          scroll-snap-type: x mandatory;
          overscroll-behavior-x: contain;
          touch-action: pan-x pan-y;
        }
        .real-reviews-track::-webkit-scrollbar {
          display: none;
        }
        @media (hover: hover) and (pointer: fine) {
          .real-review-card-link:hover .real-review-arrow {
            transform: translate(2px, -2px);
          }
          .real-review-shell:hover {
            transform: translateY(-2px);
          }
        }
      `}</style>

      {/* Cabecera editorial con métrica real */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-[0.14em] border ${
                effectiveDark
                  ? "bg-white/5 border-white/15 text-neutral-200"
                  : "bg-neutral-100 border-neutral-200 text-neutral-700"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
              Reseñas Verificadas
            </span>
            {stats.count > 0 && (
              <span className={`text-xs font-medium ${textMuted}`}>
                {stats.average} / 5 · {stats.count}{" "}
                {stats.count === 1 ? "valoración real" : "valoraciones reales"}
              </span>
            )}
          </div>
          <p className={`text-sm ${textSecondary}`}>
            Opiniones publicadas por clientes reales con acceso directo a cada producto.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {enrichedReviews.length > 1 && (
            <div className="flex items-center gap-1.5" role="group" aria-label="Controles del carrusel de reseñas">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  scrollByCard(-1);
                }}
                aria-label="Reseña anterior"
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-[transform,background-color,border-color] duration-200 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutlineClass} ${
                  effectiveDark
                    ? "bg-white/5 border-white/15 text-white hover:bg-white/10"
                    : "bg-white border-neutral-200 text-neutral-900 hover:bg-neutral-100"
                }`}
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  scrollByCard(1);
                }}
                aria-label="Siguiente reseña"
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-[transform,background-color,border-color] duration-200 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutlineClass} ${
                  effectiveDark
                    ? "bg-white/5 border-white/15 text-white hover:bg-white/10"
                    : "bg-white border-neutral-200 text-neutral-900 hover:bg-neutral-100"
                }`}
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {showAllReviewsLink && (
            <LocalizedLink
              href="/reviews"
              onClick={handleCardNavigationClick}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-[transform,background-color] duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutlineClass} ${
                effectiveDark
                  ? "bg-white text-neutral-950 border-white hover:bg-neutral-200"
                  : "bg-neutral-900 text-white border-neutral-900 hover:bg-neutral-800"
              }`}
            >
              Ver todas
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </LocalizedLink>
          )}
        </div>
      </div>

      {/* Estado de carga */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[0, 1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className={`rounded-2xl p-1.5 ring-1 ${shellBg} animate-pulse`}
            >
              <div
                className={`h-56 rounded-[calc(1rem-0.375rem)] border p-5 flex flex-col justify-between ${cardBg}`}
              >
                <div className="space-y-3">
                  <div className={`h-3.5 w-24 rounded ${skeletonTone}`} />
                  <div className={`h-3 w-full rounded ${skeletonTone}`} />
                  <div className={`h-3 w-4/5 rounded ${skeletonTone}`} />
                </div>
                <div className={`h-10 w-full rounded-xl ${skeletonTone}`} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Estado vacío real (sin reseñas publicadas todavía) */}
      {!loading && enrichedReviews.length === 0 && (
        <div className={`rounded-2xl p-1.5 ring-1 ${shellBg}`}>
          <div
            className={`rounded-[calc(1rem-0.375rem)] border px-6 py-10 text-center flex flex-col items-center gap-3 ${cardBg}`}
          >
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center border ${
                effectiveDark
                  ? "bg-white/5 border-white/10 text-neutral-200"
                  : "bg-neutral-100 border-neutral-200 text-neutral-700"
              }`}
            >
              <MessageSquare className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className={`text-base font-semibold ${textPrimary}`}>
              Aún no hay reseñas publicadas
            </p>
            <p className={`text-sm max-w-md ${textSecondary}`}>
              Cuando los primeros clientes completen su compra y publiquen su valoración, aparecerán aquí automáticamente con enlace directo a cada producto.
            </p>
            <LocalizedLink
              href="/reviews"
              onClick={handleCardNavigationClick}
              className={`mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutlineClass} ${
                effectiveDark
                  ? "border-white/20 text-white hover:bg-white/10"
                  : "border-neutral-300 text-neutral-900 hover:bg-neutral-100"
              }`}
            >
              Ir a Opiniones de Clientes
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </LocalizedLink>
          </div>
        </div>
      )}

      {/* Carrusel horizontal accesible con reseñas reales y redirección al producto */}
      {!loading && enrichedReviews.length > 0 && (
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="Reseñas reales de clientes"
          className="relative"
        >
          <div
            ref={trackRef}
            tabIndex={0}
            role="group"
            aria-label="Lista de reseñas"
            onScroll={handleTrackScroll}
            className={`real-reviews-track flex gap-5 overflow-x-auto pb-2 snap-x snap-mandatory focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutlineClass} rounded-2xl`}
          >
            {enrichedReviews.map((review, index) => {
              const productMeta = review.productMeta || {};
              const productHref = productMeta.href;
              const productThumb = getSafeImageSrc(productMeta.image);
              const avatarSrc = resolveAvatarUrl(
                review.authorPhoto || DEFAULT_AVATAR_URL
              );
              const dateLabel = formatReviewDate(review.createdAt);

              const cardWidthClass =
                viewport === "mobile"
                  ? "w-[85%] min-w-[270px]"
                  : "w-[86%] sm:w-[calc(50%-10px)] lg:w-[calc(33.333%-14px)] min-w-[280px]";

              return (
                <article
                  key={review.id || `${review.authorName || "rev"}-${index}`}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${index + 1} de ${enrichedReviews.length}`}
                  data-review-card="true"
                  className={`real-review-shell shrink-0 snap-start ${cardWidthClass} rounded-2xl p-1.5 ring-1 transition-transform duration-300 [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] ${shellBg}`}
                >
                  <div
                    className={`h-full rounded-[calc(1rem-0.375rem)] border p-5 flex flex-col justify-between gap-4 ${cardBg}`}
                  >
                    {/* Bloque superior: autor, fecha y valoración */}
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={avatarSrc}
                            alt={review.authorName || "Cliente"}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.src = DEFAULT_AVATAR_URL;
                            }}
                            className={`w-9 h-9 rounded-full object-cover border shrink-0 ${
                              effectiveDark
                                ? "border-white/15"
                                : "border-neutral-200"
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-sm font-semibold truncate ${textPrimary}`}
                              >
                                {review.authorName || "Cliente verificado"}
                              </span>
                              {review.verifiedPurchase !== false && (
                                <ShieldCheck
                                  className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                                  aria-label="Compra verificada"
                                />
                              )}
                            </div>
                            {dateLabel && (
                              <span className={`block text-[11px] ${textMuted}`}>
                                {dateLabel}
                              </span>
                            )}
                          </div>
                        </div>
                        <StarRow rating={review.rating} isDark={effectiveDark} />
                      </div>

                      {/* Comentario */}
                      <p
                        className={`text-sm leading-relaxed line-clamp-4 ${textSecondary}`}
                      >
                        “{review.comment || "Experiencia verificada con el producto."}”
                      </p>

                      {review.deliveryExperience?.rating && (
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ${
                            effectiveDark
                              ? "bg-white/5 text-neutral-300"
                              : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          <Truck className="w-3 h-3 shrink-0" aria-hidden="true" />
                          Entrega {review.deliveryExperience.rating}/5
                        </div>
                      )}

                      {review.adminReply?.text && (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs border ${
                            effectiveDark
                              ? "bg-white/[0.03] border-white/10 text-neutral-300"
                              : "bg-neutral-50 border-neutral-200/80 text-neutral-600"
                          }`}
                        >
                          <span className={`font-semibold ${textPrimary}`}>
                            Respuesta CoreReset:{" "}
                          </span>
                          <span className="line-clamp-2">
                            {review.adminReply.text}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Footer de redirección directa al producto */}
                    <div className={`pt-3.5 border-t ${footerDivider}`}>
                      {productHref ? (
                        <LocalizedLink
                          href={productHref}
                          onClick={handleCardNavigationClick}
                          aria-label={`Ver producto ${productMeta.name}`}
                          className={`real-review-card-link group flex items-center justify-between gap-3 rounded-xl p-2 -mx-2 transition-[background-color,transform] duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 ${focusOutlineClass} ${
                            effectiveDark
                              ? "hover:bg-white/[0.06]"
                              : "hover:bg-neutral-100/80"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {productThumb ? (
                              <img
                                src={productThumb}
                                alt={productMeta.name}
                                loading="lazy"
                                className={`w-10 h-10 rounded-lg object-cover border shrink-0 ${
                                  effectiveDark
                                    ? "border-white/10"
                                    : "border-neutral-200/80"
                                }`}
                              />
                            ) : (
                              <div
                                className={`w-10 h-10 rounded-lg flex items-center justify-center text-[10px] font-bold uppercase border shrink-0 ${
                                  effectiveDark
                                    ? "bg-white/5 border-white/10 text-neutral-300"
                                    : "bg-neutral-100 border-neutral-200 text-neutral-600"
                                }`}
                              >
                                CR
                              </div>
                            )}
                            <div className="min-w-0">
                              <span
                                className={`block text-[10px] font-semibold uppercase tracking-[0.12em] ${textMuted}`}
                              >
                                {productMeta.sku
                                  ? `Producto · ${productMeta.sku}`
                                  : "Producto valorado"}
                              </span>
                              <span
                                className={`block text-xs font-semibold truncate ${textPrimary}`}
                              >
                                {productMeta.name}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${textPrimary}`}
                          >
                            Ver
                            <ArrowUpRight
                              className="real-review-arrow w-3.5 h-3.5 transition-transform duration-200"
                              aria-hidden="true"
                            />
                          </span>
                        </LocalizedLink>
                      ) : (
                        <div className="flex items-center justify-between gap-2 py-1">
                          <span className={`text-xs font-medium truncate ${textMuted}`}>
                            {productMeta.name}
                          </span>
                          <LocalizedLink
                            href="/reviews"
                            onClick={handleCardNavigationClick}
                            className={`text-xs font-semibold shrink-0 hover:underline ${textPrimary}`}
                          >
                            Ver reseñas
                          </LocalizedLink>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Live region accesible para anunciar cambio de tarjeta tras navegación */}
          <div role="status" aria-live="polite" className="sr-only">
            {statusAnnouncement}
          </div>
        </div>
      )}
    </div>
  );
}
