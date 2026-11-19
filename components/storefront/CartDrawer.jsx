// components/storefront/CartDrawer.jsx
"use client";

import React, { useState, useEffect } from "react";
import Link from "@/components/shared/LocalizedLink";
import { useRouter, usePathname } from "next/navigation";
import useCart from "@/hooks/useCart";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import CartItem from "./CartItem";
import toast from "react-hot-toast";
import { subscribeFreeShippingConfig, getCachedFreeShippingConfig } from "@/services/promotions";

export default function CartDrawer() {
  const {
    items,
    selectedItems,
    unselectedItems,
    selectedItemCount,
    selectedSubtotal,
    allAvailableSelected,
    isCartOpen,
    closeCart,
    updateQuantity,
    removeItem,
    toggleItemSelection,
    selectAll,
    removeUnavailableItems,
    hasUnavailableItems,
    itemCount,
  } = useCart();
  const { formatCurrency } = useCurrency();
  const { t, locale } = useI18n('Cart');
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = useState(false);
  const [freeShippingConfig, setFreeShippingConfig] = useState(getCachedFreeShippingConfig());

  // Cerrar el drawer automáticamente al cambiar de ruta
  useEffect(() => {
    if (isCartOpen) {
      closeCart();
    }
  }, [pathname]);

  // Suscribirse a la configuración de envío gratuito solo cuando el cajón esté abierto
  useEffect(() => {
    if (!isCartOpen) return;
    const unsub = subscribeFreeShippingConfig((cfg) => {
      if (cfg) setFreeShippingConfig(cfg);
    });
    return () => unsub();
  }, [isCartOpen]);

  // Prefetch de la ruta de checkout tan pronto como la cesta esté abierta
  useEffect(() => {
    if (isCartOpen && locale) {
      router.prefetch(`/${locale}/checkout`);
    }
  }, [isCartOpen, locale, router]);

  // Resetear estado si se cierra el drawer
  useEffect(() => {
    if (!isCartOpen) {
      setIsNavigating(false);
    }
  }, [isCartOpen]);

  // Cerrar al pulsar Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isCartOpen) {
        closeCart();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCartOpen, closeCart]);

  // Bloquear scroll de fondo cuando el drawer está abierto
  useEffect(() => {
    if (isCartOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isCartOpen]);

  const subtotalToPay = selectedSubtotal;
  const isFreeShippingEnabled = freeShippingConfig?.enabled === true;
  const freeShippingThreshold = Number(
    freeShippingConfig?.minAmountCents ?? 
    (Number(freeShippingConfig?.minAmount ?? 0) * 100)
  );
  const isUniversalFreeShipping = isFreeShippingEnabled && freeShippingThreshold === 0;
  const amountToFreeShipping = isUniversalFreeShipping ? 0 : Math.max(0, freeShippingThreshold - subtotalToPay);
  const freeShippingProgress = isUniversalFreeShipping 
    ? 100 
    : (freeShippingThreshold > 0 ? Math.min(100, Math.round((subtotalToPay / freeShippingThreshold) * 100)) : 100);

  const handleCheckout = () => {
    if (hasUnavailableItems || isNavigating || selectedItemCount === 0) return;
    setIsNavigating(true);

    // Si el usuario no está autenticado (y no es entorno de desarrollo), requerir login con aviso claro
    if (!user && process.env.NODE_ENV !== 'development') {
      toast('Inicia sesión o regístrate para tramitar tu pedido', { icon: '🔒' });
      closeCart();
      router.push(`/${locale}/login?redirect=checkout`);
      return;
    }

    const targetUrl = `/${locale}/checkout`;

    // Navegación fluida a la pasarela de pago segura
    try {
      router.push(targetUrl);
    } catch (e) {
      window.location.assign(targetUrl);
      return;
    }

    // Fallback de seguridad: asegurar cierre y forzar redirección si Next.js no completó la transición
    const timer = setTimeout(() => {
      closeCart();
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/checkout')) {
        window.location.assign(targetUrl);
      }
    }, 450);

    return () => clearTimeout(timer);
  };

  return (
    <>
      {/* Backdrop con desenfoque Liquid Glass */}
      <div
        onClick={closeCart}
        className={`fixed inset-0 z-50 bg-neutral-950/25 backdrop-blur-xs transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isCartOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        aria-hidden="true"
      />

      {/* Drawer deslizable derecho */}
      <aside
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-white/95 dark:bg-neutral-900/95 backdrop-blur-2xl shadow-2xl flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] border-l border-white/60 dark:border-neutral-800 ${
          isCartOpen ? "translate-x-0" : "translate-x-full"
        }`}
        role="dialog"
        aria-label={t("title", "Tu Cesta")}
        aria-modal="true"
      >
        {/* Barra de progreso sutil si está navegando al checkout */}
        {isNavigating && (
          <div className="absolute top-0 inset-x-0 h-1 bg-neutral-200 dark:bg-neutral-700 overflow-hidden z-30">
            <div className="h-full bg-neutral-900 dark:bg-white w-1/2 animate-pulse" />
          </div>
        )}

        {/* 1. Cabecera */}
        <div className="p-5 border-b border-neutral-100/80 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{t("title", "Tu Cesta")}</h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-200/80 dark:border-neutral-700 font-mono">
              {itemCount}
            </span>
          </div>

          <button
            onClick={closeCart}
            className="tactile-btn p-2 rounded-none border border-black/15 dark:border-white/15 text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label={t("close_cart", "Cerrar cesta")}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 2. Barra de Progreso Dinámica de 'Envío Gratis' */}
        {isFreeShippingEnabled ? (
          <div className="p-4 bg-neutral-50/60 dark:bg-neutral-950/40 border-b border-neutral-100/80 dark:border-neutral-800 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              {isUniversalFreeShipping ? (
                <p className="font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>🎉</span> {t("free_shipping_universal", "¡Envío Gratis incluido en todos tus pedidos!")}
                </p>
              ) : amountToFreeShipping > 0 ? (
                <p className="text-neutral-700 dark:text-neutral-300">
                  {t("add_more_for_free_shipping", "Añade")} <strong suppressHydrationWarning className="text-neutral-900 dark:text-neutral-100 font-bold">{formatCurrency(amountToFreeShipping)}</strong> {t("free_shipping_goal", "más para conseguir Envío Gratis")}
                </p>
              ) : (
                <p className="font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>🎉</span> {t("free_shipping_unlocked", "¡Has conseguido Envío Gratis!")}
                </p>
              )}
              {!isUniversalFreeShipping && (
                <span suppressHydrationWarning className="text-[10px] text-neutral-400 dark:text-neutral-500 font-mono">
                  {t("goal_amount", "Meta:")} {formatCurrency(freeShippingThreshold)}
                </span>
              )}
            </div>

            <div className="w-full bg-neutral-200/70 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  amountToFreeShipping === 0 || isUniversalFreeShipping ? "bg-emerald-500" : "bg-gradient-to-r from-[#FF5E00] to-[#FFC000]"
                }`}
                style={{ width: `${freeShippingProgress}%` }}
              />
            </div>
          </div>
        ) : null}

        {/* Alerta de prendas agotadas o no disponibles */}
        {hasUnavailableItems && (
          <div className="mx-5 my-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-1.5 font-medium min-w-0">
              <span className="text-sm">⚠️</span>
              <span className="truncate">{t("unavailable_alert", "Prendas no disponibles en tu cesta")}</span>
            </div>
            <button 
              type="button"
              onClick={removeUnavailableItems}
              className="text-[11px] font-bold text-rose-700 hover:text-rose-950 underline whitespace-nowrap cursor-pointer"
            >
              {t("clear_cart", "Limpiar cesta")}
            </button>
          </div>
        )}

        {/* Barra de Selección Rápida */}
        {items.length > 0 && (
          <div className="px-5 py-2.5 bg-neutral-50/70 border-b border-neutral-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => selectAll(!allAvailableSelected)}
              className="flex items-center gap-2 font-medium text-neutral-700 hover:text-neutral-950 transition-colors group cursor-pointer"
            >
              <span className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                allAvailableSelected ? 'bg-neutral-900 border-neutral-900 text-white' : 'border-neutral-300 bg-white group-hover:border-neutral-400'
              }`}>
                {allAvailableSelected && (
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </span>
              <span>{allAvailableSelected ? t("deselect_all", "Deseleccionar todos") : t("select_all", "Seleccionar todos")}</span>
            </button>

            <span className="text-[11px] font-medium text-neutral-500">
              <strong className="text-neutral-900 font-bold">{selectedItemCount}</strong> / {items.length} {t("of_for_checkout", "para pagar")}
            </span>
          </div>
        )}

        {/* 3. Cuerpo con scroll interno */}
        <div className="flex-1 overflow-y-auto px-5 py-4 divide-y divide-neutral-100">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-4">
              <div className="w-16 h-16 rounded-full bg-neutral-100/80 flex items-center justify-center text-neutral-400 text-2xl">
                🛒
              </div>
              <div>
                <p className="text-sm font-bold text-neutral-900">{t("empty_cart", "Tu carrito está vacío")}</p>
                <p className="text-xs text-neutral-500 mt-1 max-w-xs">
                  {t("empty_cart_desc", "Parece que aún no has añadido nada a tu cesta.")}
                </p>
              </div>
              <button
                onClick={() => {
                  closeCart();
                  router.push(`/${locale}/categories`);
                }}
                className="btn-liquid-glass mt-2 px-5 py-2.5 rounded-none border border-black/25 dark:border-white/25 text-xs font-heading uppercase tracking-[0.08em] font-bold text-neutral-900 dark:text-neutral-100 shadow-xs cursor-pointer"
              >
                {t("continue_shopping", "Seguir Comprando")}
              </button>
            </div>
          ) : (
            items.map((item) => (
              <CartItem
                key={item.variantId || item.id}
                item={item}
                onUpdate={updateQuantity}
                onRemove={removeItem}
                onToggleSelect={toggleItemSelection}
              />
            ))
          )}
        </div>

        {/* 4. Pie del Panel: Subtotal, Botón de Checkout */}
        {items.length > 0 && (
          <div className="p-5 border-t border-neutral-100/80 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md space-y-3 shadow-lg">
            <div className="flex justify-between items-baseline text-sm">
              <div className="flex flex-col">
                <span className="text-neutral-500 dark:text-neutral-400 font-medium">{t("subtotal", "Subtotal")}</span>
                <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                  {selectedItemCount} {selectedItemCount === 1 ? t("selected_item", "artículo seleccionado") : t("selected_items", "artículos seleccionados")}
                  {unselectedItems.length > 0 && ` (${unselectedItems.length} ${t("on_hold", "en espera")})`}
                </span>
              </div>
              <span className="text-lg font-black text-neutral-900 dark:text-neutral-100">
                {formatCurrency(subtotalToPay)}
              </span>
            </div>

            <button
              onClick={handleCheckout}
              disabled={hasUnavailableItems || isNavigating || selectedItemCount === 0}
              className={`tactile-btn w-full py-3.5 lg:py-4 px-4 rounded-none text-sm lg:text-base font-heading font-black shadow-md flex items-center justify-center gap-2 transition-all duration-200 uppercase tracking-[0.12em] ${
                hasUnavailableItems || selectedItemCount === 0
                  ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 cursor-not-allowed' 
                  : isNavigating
                  ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 opacity-90 cursor-wait'
                  : 'bg-gradient-to-r from-[#FF5E00] to-[#FFC000] text-black hover:brightness-105 shadow-orange-500/20 cursor-pointer active:scale-[0.99]'
              }`}
            >
              {isNavigating ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white dark:text-neutral-900" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{t("navigating_to_checkout", "Accediendo al pago seguro...")}</span>
                </>
              ) : (
                <>
                  <span>
                    {hasUnavailableItems 
                      ? t("remove_unavailable_prompt", "Retira prendas no disponibles") 
                      : selectedItemCount === 0
                      ? t("select_what_to_pay", "Selecciona qué pagar")
                      : `${t("checkout", "Finalizar Compra")} (${selectedItemCount})`}
                  </span>
                  {!hasUnavailableItems && selectedItemCount > 0 && <span>&rarr;</span>}
                </>
              )}
            </button>

            {hasUnavailableItems && (
              <p className="text-[11px] text-center text-rose-600 dark:text-rose-400 font-medium">
                {t("remove_unavailable_notice", "Elimina los artículos descatalogados o agotados para continuar.")}
              </p>
            )}

            <button
              onClick={closeCart}
              className="btn-liquid-glass w-full py-2.5 rounded-none border border-black/20 dark:border-white/20 text-xs font-heading uppercase tracking-[0.08em] font-bold text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white text-center"
            >
              {t("continue_shopping", "Seguir Comprando")}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
