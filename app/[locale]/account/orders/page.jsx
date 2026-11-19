"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from '@/contexts/AuthContext';
import useOrders from "@/hooks/useOrders";
import useProducts from "@/hooks/useProducts";
import OrderList from '@/components/account/OrderList';
import ProductCard from '@/components/storefront/ProductCard';
import LoadingState from '@/components/shared/LoadingState';
import useI18n from '@/hooks/useI18n';
import toast from "react-hot-toast";
import LogisticsErrorAlertModal from "@/components/storefront/LogisticsErrorAlertModal";
import { subscribeFirstOrderDiscount, DEFAULT_FIRST_ORDER_DISCOUNT } from '@/services/promotions';
import { isOrderStripeConfirmed } from '@/services/orders';

export default function OrdersPage() {
  const { user } = useAuth();
  const { orders, isLoading } = useOrders(user?.uid);
  const { products, isLoading: isProductsLoading } = useProducts(null, 'featured');
  const { t, locale } = useI18n();
  const [copiedCode, setCopiedCode] = useState(false);
  const [firstOrderConfig, setFirstOrderConfig] = useState(DEFAULT_FIRST_ORDER_DISCOUNT);

  useEffect(() => {
    const unsub = subscribeFirstOrderDiscount((cfg) => {
      if (cfg) setFirstOrderConfig(cfg);
    });
    return () => unsub();
  }, []);

  // Purgar caché local si contenía borradores antiguos no confirmados
  useEffect(() => {
    if (typeof window !== 'undefined' && user?.uid) {
      try {
        const cacheKey = `user_orders_cache_${user.uid}`;
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const confirmed = parsed.filter(isOrderStripeConfirmed);
            sessionStorage.setItem(cacheKey, JSON.stringify(confirmed));
          }
        }
      } catch (e) {}
    }
  }, [user?.uid]);

  const handleCopyPromo = (code) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success(
        locale === 'es-ES' ? `¡Código ${code} copiado al portapapeles!` :
        locale === 'fr-FR' ? `Code ${code} copié !` :
        `Code ${code} copied to clipboard!`
      );
      setTimeout(() => setCopiedCode(false), 3000);
    }
  };

  if (isLoading && (!orders || orders.length === 0)) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="rounded-3xl bg-neutral-900 p-6 md:p-8 space-y-3">
          <div className="h-5 w-40 bg-neutral-800 rounded-full" />
          <div className="h-7 w-80 bg-neutral-800 rounded-lg" />
        </div>
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="p-6 bg-white dark:bg-[#0A1128] border border-neutral-200 dark:border-white/10 rounded-2xl space-y-3">
              <div className="h-4 w-28 bg-neutral-200 dark:bg-white/10 rounded" />
              <div className="h-14 w-full bg-neutral-100 dark:bg-white/5 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const displayOrders = (orders || []).filter(isOrderStripeConfirmed);
  const validOrders = displayOrders.filter(o => o.status !== 'cancelled' && o.status !== 'cancelado');
  const hasOrders = displayOrders.length > 0;
  const activeOrdersCount = validOrders.filter(o => ['paid', 'paid_verified', 'processing', 'preparando', 'shipped', 'enviado'].includes(String(o.status || '').toLowerCase())).length;
  const recommendedProducts = (products || []).slice(0, 4);

  return (
    <div className="space-y-8">
      {/* 1. VIP PRIVILEGE & INCENTIVE BANNER */}
      <div className="relative overflow-hidden rounded-none bg-neutral-950/90 dark:bg-white/[0.04] backdrop-blur-2xl text-white p-4 sm:p-6 md:p-8 shadow-[0_16px_48px_-16px_rgba(0,0,0,0.28)] border border-black/10 dark:border-white/10">
        {/* Brillo atmosférico neutro */}
        <div className="absolute inset-0 bg-gradient-to-br from-white/[0.07] via-transparent to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 border-l border-white/35 pl-2.5 text-neutral-300 text-xs font-mono font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 bg-white/75" />
              {!hasOrders ? t("Account.vip_badge", "Beneficio Exclusivo Miembros") : "Club Atelier · Miembro"}
            </div>
            
            {!hasOrders && firstOrderConfig?.enabled === true && Boolean(firstOrderConfig?.code) && Boolean(firstOrderConfig?.connectedToStripe === true || firstOrderConfig?.stripePromotionCodeId || firstOrderConfig?.stripeCouponId) ? (
              <>
                <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
                  Disfruta de un {firstOrderConfig.percentage}% de descuento en tu primer pedido
                </h2>
                <p className="text-neutral-300 text-xs md:text-sm leading-relaxed">
                  Aplica el cupón especial <strong className="text-amber-300 font-mono">{firstOrderConfig.code || ''}</strong> al finalizar tu primera compra para obtener este beneficio exclusivo.
                </p>
              </>
            ) : hasOrders ? (
              <>
                <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
                  ¡Gracias por formar parte de nuestra comunidad!
                </h2>
                <p className="text-neutral-300 text-xs md:text-sm leading-relaxed">
                  Tienes {validOrders.length} {validOrders.length === 1 ? 'pedido registrado' : 'pedidos registrados'}. Tienes envíos prioritarios y seguimiento logístico en vivo.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
                  {t("Account.promo_title", "Descubre colecciones exclusivas")}
                </h2>
                <p className="text-neutral-300 text-xs md:text-sm leading-relaxed">
                  Envíos express en 24/48h y 30 días de garantía en todas tus compras.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Chip de Cupón Copiable (solo si es su primer pedido y está habilitado) */}
            {!hasOrders && firstOrderConfig?.enabled === true && Boolean(firstOrderConfig?.code) && Boolean(firstOrderConfig?.connectedToStripe === true || firstOrderConfig?.stripePromotionCodeId || firstOrderConfig?.stripeCouponId) && (
              <button
                onClick={() => handleCopyPromo(firstOrderConfig.code || '')}
                className="group relative inline-flex items-center justify-between gap-3 px-4 py-3 bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-700/80 rounded-2xl transition-all cursor-pointer shadow-inner active:scale-95"
                title="Copiar cupón"
              >
                <div className="text-left">
                  <span className="block text-[10px] text-neutral-400 font-medium uppercase tracking-wider">
                    {copiedCode ? (locale === 'es-ES' ? '¡Copiado!' : 'Copied!') : (locale === 'es-ES' ? 'Toca para copiar' : 'Click to copy')}
                  </span>
                  <span className="font-mono text-sm font-bold text-amber-300 tracking-wider">
                    {firstOrderConfig.code || ''}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-xl bg-neutral-800 flex items-center justify-center text-neutral-300 group-hover:text-white group-hover:bg-neutral-700 transition-colors">
                  {copiedCode ? (
                    <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  )}
                </div>
              </button>
            )}

            {/* Acción CTA para explorar */}
            <Link
              href={`/${locale}/categories`}
              className="inline-flex items-center justify-center gap-2 py-2 border-b border-white/40 text-white hover:border-white font-heading uppercase tracking-wider font-bold text-xs transition-colors group"
            >
              <span>{t("Account.explore_catalog", "Explorar Catálogo")}</span>
              <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. SI TIENE PEDIDOS: Métricas Rápidas y Lista de Pedidos */}
      {hasOrders ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-neutral-900">
                {t("Account.my_orders_title", "Mis Pedidos")}
              </h1>
              <p className="text-xs md:text-sm text-neutral-500 mt-1">
                {t("Account.my_orders_subtitle", "Consulta el estado en tiempo real y gestiona tus pedidos recientes.")}
              </p>
            </div>

            {/* Píldoras de resumen */}
            <div className="flex items-center gap-3">
              <div className="px-3.5 py-1.5 bg-neutral-100 rounded-xl text-xs font-semibold text-neutral-700">
                {displayOrders.length} {displayOrders.length === 1 ? t("Account.order_single", "pedido") : t("Account.orders_plural", "pedidos")}
              </div>
              {activeOrdersCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 border border-blue-200/60 rounded-xl text-xs font-semibold text-blue-700">
                  <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping" />
                  {activeOrdersCount} {locale === 'es-ES' ? 'en tránsito' : 'in transit'}
                </div>
              )}
            </div>
          </div>

          <OrderList orders={displayOrders} />
        </div>
      ) : (
        /* 3. SI NO TIENE PEDIDOS: Estado Vacío Atractivo que Invita a Comprar */
        <div className="rounded-3xl border border-neutral-200/80 bg-gradient-to-b from-neutral-50/50 to-white p-5 sm:p-8 md:p-12 text-center shadow-xs">
          {/* Ilustración / Icono flotante con movimiento sutil */}
          <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-neutral-900 text-white shadow-xl shadow-neutral-950/10 transition-transform duration-500 hover:scale-105">
            <svg className="h-10 w-10 text-neutral-100" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          </div>

          <div className="max-w-md mx-auto space-y-3">
            <h2 className="text-2xl font-bold text-neutral-900 tracking-tight">
              {t("Account.empty_orders_title", "Tu historial de compras está listo para comenzar")}
            </h2>
            <p className="text-sm text-neutral-500 leading-relaxed">
              {t("Account.empty_orders_desc", "Aún no has realizado ningún pedido. Encuentra piezas diseñadas para acompañarte, con envíos express en 24/48h y 30 días de devolución garantizada.")}
            </p>
          </div>

          {/* CTA Principal */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href={`/${locale}/categories`}
              className="inline-flex items-center justify-center gap-2 py-2 border-b border-black/30 dark:border-white/30 hover:border-neutral-950 dark:hover:border-white text-neutral-950 dark:text-white font-heading uppercase tracking-wider font-bold text-sm transition-colors group"
            >
              <span>{t("Account.start_shopping", "Descubrir Colección Ahora")}</span>
              <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </Link>
          </div>

          {/* Categorías de Acceso Rápido */}
          <div className="mt-8 pt-8 border-t border-black/[0.06] dark:border-white/[0.08] max-w-lg mx-auto">
            <p className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-4">
              {t("Account.quick_explore", "Explora lo más buscado")}
            </p>
            <div className="flex flex-wrap justify-center gap-5">
              <Link
                href={`/${locale}/categories?sort=newest`}
                className="py-1 text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white border-b border-black/15 dark:border-white/15 hover:border-neutral-950 dark:hover:border-white transition-colors"
              >
                {locale === 'es-ES' ? 'Novedades de la semana' : 'New Arrivals'}
              </Link>
              <Link
                href={`/${locale}/categories?sort=bestsellers`}
                className="py-1 text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white border-b border-black/15 dark:border-white/15 hover:border-neutral-950 dark:hover:border-white transition-colors"
              >
                {locale === 'es-ES' ? 'Los Más Vendidos' : 'Best Sellers'}
              </Link>
              <Link
                href={`/${locale}/categories`}
                className="py-1 text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white border-b border-black/15 dark:border-white/15 hover:border-neutral-950 dark:hover:border-white transition-colors"
              >
                {locale === 'es-ES' ? 'Todas las Categorías' : 'All Categories'}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 4. SECCIÓN DE INSPIRACIÓN / NOVEDADES RECOMENDADAS (Para tentar al usuario a comprar siempre) */}
      <div className="pt-6 border-t border-neutral-200/80 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-amber-500 text-lg">✦</span>
              <h3 className="text-lg md:text-xl font-bold text-neutral-900">
                {t("Account.recommended_heading", "Inspiración para tu próximo look")}
              </h3>
            </div>
            <p className="text-xs md:text-sm text-neutral-500">
              {t("Account.recommended_subheading", "Piezas seleccionadas de nuestra última colección listas para enviar.")}
            </p>
          </div>

          <Link
            href={`/${locale}/categories`}
            className="text-xs font-bold text-neutral-900 hover:text-neutral-600 transition-colors inline-flex items-center gap-1 group"
          >
            <span>{t("Account.view_all_catalog", "Ver todo el catálogo")}</span>
            <svg className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        {/* Rejilla de productos recomendados */}
        {recommendedProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {recommendedProducts.map((prod) => (
              <div 
                key={prod.id} 
                className="transition-transform duration-300 hover:-translate-y-1"
              >
                <ProductCard 
                  product={prod} 
                  cardShape="cuadrado_redondeado" 
                  cardStyle="default"
                  showQuickAdd={true}
                  showRating={true}
                  showBadge={true}
                />
              </div>
            ))}
          </div>
        ) : (
          !isProductsLoading && (
            <div className="p-8 text-center bg-neutral-50 rounded-2xl border border-neutral-200/60">
              <p className="text-xs text-neutral-500">
                {locale === 'es-ES' ? 'Nuevas colecciones llegando muy pronto.' : 'New collections arriving soon.'}
              </p>
            </div>
          )
        )}
      </div>

      {/* 5. SELLO DE GARANTÍAS DE COMPRA */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6 border-t border-neutral-200/80">
        <div className="flex items-center gap-3 p-3.5 bg-white border border-neutral-200/60 rounded-2xl shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800 flex-shrink-0">
            🚚
          </div>
          <div>
            <p className="text-xs font-bold text-neutral-900">{locale === 'es-ES' ? 'Envío Express' : 'Express Delivery'}</p>
            <p className="text-[11px] text-neutral-500">{locale === 'es-ES' ? 'Entrega en 24-48h' : '24-48h arrival'}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 bg-white border border-neutral-200/60 rounded-2xl shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800 flex-shrink-0">
            🔄
          </div>
          <div>
            <p className="text-xs font-bold text-neutral-900">{locale === 'es-ES' ? 'Devolución Fácil' : 'Easy Returns'}</p>
            <p className="text-[11px] text-neutral-500">{locale === 'es-ES' ? '30 días sin coste' : '30 days free'}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 bg-white border border-neutral-200/60 rounded-2xl shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800 flex-shrink-0">
            🔒
          </div>
          <div>
            <p className="text-xs font-bold text-neutral-900">{locale === 'es-ES' ? 'Pago Seguro' : 'Secure Payment'}</p>
            <p className="text-[11px] text-neutral-500">{locale === 'es-ES' ? 'Encriptación 256-bit' : '256-bit SSL'}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 bg-white border border-neutral-200/60 rounded-2xl shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800 flex-shrink-0">
            💎
          </div>
          <div>
            <p className="text-xs font-bold text-neutral-900">{locale === 'es-ES' ? 'Calidad Exclusiva' : 'Premium Quality'}</p>
            <p className="text-[11px] text-neutral-500">{locale === 'es-ES' ? 'Materiales nobles' : 'Crafted with care'}</p>
          </div>
        </div>
      </div>
      <LogisticsErrorAlertModal />
    </div>
  );
}
