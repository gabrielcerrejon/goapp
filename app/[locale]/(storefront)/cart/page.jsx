"use client";

import { useAuth } from '@/contexts/AuthContext';
import useCart from "@/hooks/useCart";
import CartItem from '@/components/storefront/CartItem';
import EmptyState from '@/components/shared/EmptyState';
import LoadingState from '@/components/shared/LoadingState';
import { useCurrency } from "@/contexts/CurrencyContext";
import { useI18n } from "@/hooks/useI18n";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  VisaLogo,
  MastercardLogo,
  AmexLogo,
  ApplePayLogo,
  GooglePayLogo,
  BizumLogo,
} from '@/components/shared/PaymentLogos';
import { subscribeFreeShippingConfig, getCachedFreeShippingConfig } from '@/services/promotions';
import useStoreConfig from '@/hooks/useStoreConfig';
import { getReturnsPolicy } from '@/lib/settings/returnsPolicy';

export default function CartPage() {
  const storeConfig = useStoreConfig();
  const returnsPolicy = getReturnsPolicy(storeConfig);
  const withdrawalDays = returnsPolicy.withdrawalDays || 14;
  const { formatCurrency } = useCurrency();
  const { t, locale } = useI18n('Cart');
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const { 
    items: cartItems, 
    selectedItems,
    unselectedItems,
    selectedItemCount,
    selectedSubtotal,
    allAvailableSelected,
    isLoading: cartLoading, 
    removeItem, 
    updateQuantity,
    toggleItemSelection,
    selectAll,
    hasUnavailableItems,
    removeUnavailableItems
  } = useCart();

  const [freeShippingConfig, setFreeShippingConfig] = useState(getCachedFreeShippingConfig());
  useEffect(() => {
    const unsub = subscribeFreeShippingConfig((cfg) => {
      if (cfg) setFreeShippingConfig(cfg);
    });
    return () => unsub();
  }, []);

  const subtotalToPay = selectedSubtotal;
  const isFreeShippingEnabled = freeShippingConfig?.enabled === true;
  const FREE_SHIPPING_GOAL = Number(
    freeShippingConfig?.minAmountCents ??
    (Number(freeShippingConfig?.minAmount ?? 0) * 100)
  );
  const qualifiesForFreeShipping = isFreeShippingEnabled && subtotalToPay >= FREE_SHIPPING_GOAL;
  const amountToFreeShipping = !isFreeShippingEnabled ? 0 : Math.max(0, FREE_SHIPPING_GOAL - subtotalToPay);
  const freeShippingProgress =
    FREE_SHIPPING_GOAL <= 0
      ? 100
      : Math.min(100, Math.round((subtotalToPay / FREE_SHIPPING_GOAL) * 100));
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  // Prefetch de la ruta de checkout
  useEffect(() => {
    if (locale) {
      router.prefetch(`/${locale}/checkout`);
    }
  }, [locale, router]);

  if (cartLoading && (!cartItems || cartItems.length === 0)) {
    return <LoadingState message={t('loading_cart', 'Cargando tu cesta...')} />;
  }

  if (!cartItems || cartItems.length === 0) {
    return (
      <div className="w-full max-w-7xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
        <div className="bg-white dark:bg-neutral-900 p-8 shadow-sm rounded-2xl border border-neutral-200 dark:border-neutral-800">
          <EmptyState 
            title={t('empty_cart', 'Tu carrito está vacío')} 
            description={t('empty_cart_desc', 'Parece que aún no has añadido nada a tu cesta.')} 
            actionLabel={t('continue_shopping', 'Seguir Comprando')} 
            onAction={() => router.push(`/${locale}/categories`)} 
          />
        </div>
      </div>
    );
  }

  const handleCheckout = () => {
    if (isCheckingOut || hasUnavailableItems || selectedItemCount === 0) return;
    if (!user && process.env.NODE_ENV !== 'development') {
      toast('Inicia sesión o regístrate para tramitar tu pedido', { icon: '🔒' });
      router.push(`/${locale}/login?redirect=checkout`);
      return;
    }
    setIsCheckingOut(true);
    router.push(`/${locale}/checkout`);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-gray-900">{t('page_title', 'Carrito de compras')}</h1>

      {/* Banner de aviso si hay artículos no disponibles o expirados */}
      {hasUnavailableItems && (
        <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200/80 p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="text-xl">⚠️</span>
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  Prendas no disponibles o reserva caducada en tu cesta
                </p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Algunos artículos han sido retirados del catálogo, están agotados o han superado los 7 días de reserva. Debes eliminarlos para tramitar el pedido.
                </p>
              </div>
            </div>
            <button
              onClick={removeUnavailableItems}
              className="self-start sm:self-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors shadow-xs whitespace-nowrap cursor-pointer"
            >
              Limpiar cesta no disponible
            </button>
          </div>
        </div>
      )}

      <div className="mt-8 lg:grid lg:grid-cols-12 lg:items-start lg:gap-x-12 xl:gap-x-16">
        {/* Lado Izquierdo: Lista de Productos */}
        <section aria-labelledby="cart-heading" className="lg:col-span-7 xl:col-span-8">
          <h2 id="cart-heading" className="sr-only">{t('items_in_cart', 'Artículos en tu carrito')}</h2>

          {/* Barra de Selección Rápida */}
          <div className="flex items-center justify-between pb-3 px-1 border-b border-gray-200 mb-2">
            <button
              type="button"
              onClick={() => selectAll(!allAvailableSelected)}
              className="flex items-center gap-2.5 text-xs font-semibold text-gray-700 hover:text-black cursor-pointer group select-none"
            >
              <span className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                allAvailableSelected ? 'bg-neutral-900 border-neutral-900 text-white' : 'border-gray-300 bg-white group-hover:border-gray-400'
              }`}>
                {allAvailableSelected && (
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </span>
              <span>{allAvailableSelected ? 'Deseleccionar todos' : 'Seleccionar todos los artículos'}</span>
            </button>
            <span className="text-xs text-gray-500 font-mono">
              <strong className="text-gray-900 font-bold">{selectedItemCount}</strong> de {cartItems.length} listos para pagar
            </span>
          </div>

          <div className="divide-y divide-gray-200 border-b border-gray-200 bg-white">
            {cartItems.map((item) => (
              <CartItem 
                key={item.variantId || item.id} 
                item={item} 
                onUpdate={updateQuantity} 
                onRemove={removeItem}
                onToggleSelect={toggleItemSelection} 
              />
            ))}
          </div>
        </section>

        {/* Lado Derecho: Resumen y Complementos (Sticky) */}
        <section 
          aria-labelledby="summary-heading" 
          className="mt-16 rounded-lg bg-gray-50 px-4 py-6 sm:p-6 lg:col-span-5 xl:col-span-4 lg:mt-0 lg:p-8 sticky top-24 border border-gray-200"
        >
          <h2 id="summary-heading" className="text-lg font-medium text-gray-900">
            {t('order_summary', 'Resumen del pedido')}
          </h2>

          {/* Barra de progreso de Envío Gratis */}
          {isFreeShippingEnabled && (
            <div className="mt-4 p-3.5 rounded-xl bg-white border border-gray-200/80 shadow-2xs space-y-2 text-xs">
              <div className="flex justify-between items-center">
                {amountToFreeShipping > 0 ? (
                  <p className="text-gray-700">
                    Añade <strong className="text-gray-900 font-bold">{formatCurrency(amountToFreeShipping)}</strong> más para <strong className="text-gray-900">Envío Gratis</strong>
                  </p>
                ) : (
                  <p className="font-bold text-emerald-700 flex items-center gap-1.5">
                    <span>🎉</span> ¡Has conseguido Envío Gratis{FREE_SHIPPING_GOAL > 0 ? ` (pedido ≥ ${formatCurrency(FREE_SHIPPING_GOAL)})` : ''}!
                  </p>
                )}
                {FREE_SHIPPING_GOAL > 0 && (
                  <span className="text-[10px] text-gray-400 font-mono">Meta: {formatCurrency(FREE_SHIPPING_GOAL)}</span>
                )}
              </div>
              <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${amountToFreeShipping === 0 ? 'bg-emerald-600' : 'bg-gray-900'}`}
                  style={{ width: `${freeShippingProgress}%` }}
                />
              </div>
            </div>
          )}

          <dl className="mt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <dt className="text-sm text-gray-600">{t('subtotal', 'Subtotal')}</dt>
                <span className="text-[11px] text-gray-400">
                  {selectedItemCount} {selectedItemCount === 1 ? 'artículo' : 'artículos'}
                  {unselectedItems.length > 0 && ` (${unselectedItems.length} guardados en cesta)`}
                </span>
              </div>
              <dd className="text-sm font-medium text-gray-900">{formatCurrency(subtotalToPay)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-sm text-gray-600">{t('shipping', 'Envío')}</dt>
              <dd className="text-sm font-semibold">
                {selectedItemCount === 0 ? (
                  <span className="text-gray-400">-</span>
                ) : qualifiesForFreeShipping ? (
                  <span className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full text-xs">
                    GRATIS
                  </span>
                ) : (
                  <span className="text-gray-700">Desde 3,89 €</span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-4">
              <dt className="text-base font-bold text-gray-900">{t('total', 'Total a pagar')}</dt>
              <dd className="text-base font-bold text-gray-900">
                {selectedItemCount === 0 
                  ? formatCurrency(0)
                  : formatCurrency(qualifiesForFreeShipping ? subtotalToPay : subtotalToPay + 389)}
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <button 
              onClick={handleCheckout} 
              disabled={isCheckingOut || hasUnavailableItems || selectedItemCount === 0}
              className="w-full rounded-md border border-transparent bg-gray-900 px-4 py-4 text-base font-bold text-white shadow-sm hover:bg-black focus:outline-none focus:ring-2 focus:ring-gray-900 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {hasUnavailableItems 
                ? 'Elimina prendas no disponibles' 
                : selectedItemCount === 0
                ? 'Selecciona qué pagar'
                : (isCheckingOut ? t('processing', 'Procesando...') : `${t('checkout', 'Finalizar Compra')} (${selectedItemCount})`)}
            </button>
            {hasUnavailableItems && (
              <p className="text-xs text-rose-600 font-medium text-center mt-2">
                No puedes finalizar la compra con prendas no disponibles en la cesta.
              </p>
            )}
            {!hasUnavailableItems && selectedItemCount === 0 && (
              <p className="text-xs text-amber-700 font-medium text-center mt-2">
                Selecciona al menos 1 artículo para proceder al pago.
              </p>
            )}
          </div>

          {/* Complementos Informativos */}
          <div className="mt-8 space-y-4 pt-6 border-t border-gray-200">
            <div className="flex items-start space-x-3">
              <svg className="h-5 w-5 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm text-gray-600"><strong>Pago 100% seguro.</strong> Tus datos están cifrados y protegidos.</p>
            </div>
            <div className="flex items-start space-x-3">
              <svg className="h-5 w-5 text-blue-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
              </svg>
              <p className="text-sm text-gray-600"><strong>{locale === 'en-US' ? 'Return guarantee.' : locale === 'fr-FR' ? 'Garantie de retour.' : 'Garantía de devolución.'}</strong>{' '}{locale === 'en-US' ? `You have ${withdrawalDays} days to change your mind.` : locale === 'fr-FR' ? `Vous disposez de ${withdrawalDays} jours pour changer d'avis.` : `Tienes ${withdrawalDays} días naturales para cambiar de opinión.`}</p>
            </div>
            <div className="flex items-start space-x-3">
              <svg className="h-5 w-5 text-purple-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              <p className="text-sm text-gray-600"><strong>Envío prioritario disponible.</strong> Recíbelo en 24/48h.</p>
            </div>

            <div className="pt-4 border-t border-gray-100 flex items-center justify-center gap-2 flex-wrap opacity-80">
              <VisaLogo className="h-5 w-auto" />
              <MastercardLogo className="h-5 w-auto" />
              <AmexLogo className="h-5 w-auto" />
              <ApplePayLogo className="h-5 w-auto" />
              <GooglePayLogo className="h-5 w-auto" />
              <BizumLogo className="h-5 w-auto" />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
