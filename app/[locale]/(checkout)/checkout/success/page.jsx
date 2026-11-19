"use client";

import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import useCart from '@/hooks/useCart';
import useI18n from '@/hooks/useI18n';
import { useCurrency } from '@/contexts/CurrencyContext';

export default function CheckoutSuccessPage() {
  const searchParams = useSearchParams();
  const rawOrderId = searchParams.get('orderId') || searchParams.get('order_id');
  const sessionId = searchParams.get('session_id') || searchParams.get('payment_intent') || searchParams.get('sessionId');
  const { locale } = useI18n();
  const { formatCurrency } = useCurrency();
  const router = useRouter();
  const { removePurchased } = useCart();

  const [isLoading, setIsLoading] = useState(true);
  const [verificationData, setVerificationData] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function verifyWithStripe() {
      if (!sessionId && !rawOrderId) {
        if (isMounted) {
          setIsLoading(false);
          setErrorMessage('No se encontró ningún identificador de pago o pedido.');
        }
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        const queryParams = new URLSearchParams();
        if (sessionId) {
          if (sessionId.startsWith('pi_')) {
            queryParams.set('payment_intent', sessionId);
          } else {
            queryParams.set('session_id', sessionId);
          }
        }
        if (rawOrderId) queryParams.set('orderId', rawOrderId);

        let attempts = 0;
        const maxAttempts = 10;
        let finalData = null;

        while (isMounted && attempts < maxAttempts) {
          const res = await fetch(`/api/stripe/verify-session?${queryParams.toString()}`);
          const data = await res.json();
          finalData = data;

          if (res.ok && data?.verified && data?.success) {
            break;
          }

          if (data?.pending) {
            attempts++;
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }

          break;
        }

        if (!isMounted) return;

        if (finalData?.verified && finalData?.success) {
          setVerificationData(finalData);
          // Vaciar los artículos pagados de la cesta
          if (finalData?.order?.items?.length) {
            const purchasedIds = finalData.order.items.map((i) => i.variantId || i.id || i.productId);
            removePurchased(purchasedIds).catch(() => {});
          }
        } else {
          setErrorMessage(
            finalData?.error || 'Stripe no ha confirmado la recepción del cobro. El pedido no ha sido procesado.'
          );
        }
      } catch (err) {
        console.error('[Checkout Success] Error verificando sesión:', err);
        if (isMounted) {
          setErrorMessage('Error al conectar con la pasarela de Stripe para verificar el cobro.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    verifyWithStripe();

    return () => {
      isMounted = false;
    };
  }, [sessionId, rawOrderId, removePurchased]);

  // 1. Estado de carga / Verificación en caliente con Stripe
  if (isLoading) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-16 bg-neutral-50/50">
        <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-neutral-200/80 shadow-xs text-center space-y-4">
          <div className="relative w-14 h-14 mx-auto">
            <div className="w-14 h-14 border-3 border-neutral-200 border-t-black rounded-full animate-spin" />
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold">💳</span>
          </div>
          <div>
            <h2 className="text-base font-bold text-neutral-900">
              Verificando pago seguro con Stripe...
            </h2>
            <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">
              Consultando la confirmación bancaria y la autenticación 3D Secure en tiempo real. Por favor, no cierres esta ventana.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 2. Estado de Error / Pago no confirmado en Stripe (Golden Rule: Prohibido dar por pagado)
  if (errorMessage || !verificationData?.verified) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-16 bg-neutral-50/50">
        <div className="w-full max-w-lg bg-white p-6 sm:p-8 rounded-2xl border border-rose-200 shadow-sm text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-2xl">
            ⚠️
          </div>
          <div className="space-y-2">
            <h1 className="text-lg sm:text-xl font-bold text-neutral-900">
              El pago no pudo confirmarse en Stripe
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-md mx-auto">
              {errorMessage || 'Stripe no ha autorizado el cobro de esta transacción. Tu pedido NO se ha procesado ni se ha guardado como pagado.'}
            </p>
          </div>

          <div className="p-3.5 bg-neutral-50 border border-neutral-200 rounded-xl text-left text-xs space-y-1.5">
            <p className="font-semibold text-neutral-800 flex items-center gap-1.5">
              <span>🛡️</span> Control de Seguridad Financiera:
            </p>
            <p className="text-neutral-500 text-[11px] leading-relaxed">
              Tus artículos siguen guardados en tu cesta. Puedes revisar los datos de tu tarjeta, comprobar que tu banco permite compras online o elegir otro método de pago.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href={`/${locale}/checkout`}
              className="flex-1 py-3 px-4 bg-black text-white hover:bg-neutral-800 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-xs text-center"
            >
              Reintentar Pago en Checkout
            </Link>
            <Link
              href={`/${locale}/categories`}
              className="py-3 px-4 bg-white text-neutral-700 hover:bg-neutral-100 border border-neutral-300 rounded-xl font-semibold text-xs transition-colors text-center"
            >
              Volver a la tienda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 3. Pantalla de Pedido Confirmado (100% Responsive, Datos Reales de Stripe y Firestore)
  const order = verificationData.order || {};
  const orderId = verificationData.orderId || order.id || rawOrderId;
  const items = Array.isArray(order.items) ? order.items : [];
  const shippingAddress = order.shippingAddress || null;
  const pickupPoint = order.pickupPoint || null;
  const customerEmail = verificationData.customerEmail || order.customerEmail || order.customer?.email || 'tu email registrado';

  return (
    <div className="min-h-screen bg-neutral-50/60 py-8 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6">

        {/* Cabecera Principal de Éxito */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-neutral-200/90 shadow-2xs text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/70 border border-emerald-300 text-emerald-800 text-xs font-bold">
            <svg className="w-3.5 h-3.5 text-emerald-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
            </svg>
            <span>Pago 100% verificado por Stripe</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900">
            ¡Muchas gracias por tu compra!
          </h1>

          <p className="text-xs sm:text-sm text-neutral-600 max-w-md mx-auto leading-relaxed">
            Hemos recibido tu pago y tu pedido <strong className="font-mono text-neutral-900">#{orderId}</strong> está siendo preparado en nuestro taller.
          </p>

          <p className="text-[11px] sm:text-xs text-neutral-500">
            Enviamos la factura y confirmación de envío a: <strong className="text-neutral-800">{customerEmail}</strong>
          </p>
        </div>

        {/* Resumen del Pedido y Artículos */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-5">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900">
              Detalle del Pedido
            </h2>
            <span className="text-xs font-mono font-bold text-neutral-500">
              #{orderId}
            </span>
          </div>

          {/* Listado de Productos */}
          {items.length > 0 && (
            <div className="divide-y divide-neutral-100">
              {items.map((item, idx) => (
                <div key={idx} className="py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-lg bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-neutral-400 text-[10px]">
                          Foto
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-900 truncate">{item.name}</p>
                      {item.options && item.options.length > 0 && (
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          {item.options.map((o) => `${o.name}: ${o.value}`).join(' · ')}
                        </p>
                      )}
                      <p className="text-[11px] text-neutral-500">Cantidad: {item.quantity}</p>
                    </div>
                  </div>
                  <span className="font-bold text-neutral-900 shrink-0 font-mono">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Destino y Logística */}
          <div className="pt-4 border-t border-neutral-100 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-1">
              <span className="font-bold text-neutral-800 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <span>📦</span> Entrega
              </span>
              {pickupPoint ? (
                <div>
                  <p className="font-bold text-neutral-900">Taquilla / Punto InPost</p>
                  <p className="text-neutral-600 text-[11px]">{pickupPoint.pointName}</p>
                  <p className="text-neutral-500 text-[11px]">{pickupPoint.pointAddress}</p>
                </div>
              ) : shippingAddress ? (
                <div>
                  <p className="font-bold text-neutral-900">
                    {shippingAddress.firstName} {shippingAddress.lastName}
                  </p>
                  <p className="text-neutral-600 text-[11px]">{shippingAddress.address || shippingAddress.street}</p>
                  <p className="text-neutral-500 text-[11px]">
                    {shippingAddress.postalCode} {shippingAddress.city} ({shippingAddress.country || 'España'})
                  </p>
                </div>
              ) : (
                <p className="text-neutral-500">Dirección registrada con tu cuenta</p>
              )}
            </div>

            <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-1">
              <span className="font-bold text-neutral-800 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                <span>💳</span> Pago Confirmado
              </span>
              <p className="font-bold text-neutral-900">
                Total pagado: {formatCurrency(order.total || verificationData.amountTotal * 100)}
              </p>
              <p className="text-emerald-700 font-semibold text-[11px]">
                Estado: Pagado en Stripe
              </p>
              <p className="text-neutral-500 text-[10px] font-mono">
                Pasarela: Stripe Seguro SSL 256-bit
              </p>
            </div>
          </div>

          {/* Botones de Acción */}
          <div className="pt-4 flex flex-col sm:flex-row gap-3">
            <Link
              href={`/${locale}/account/orders`}
              className="flex-1 py-3.5 px-4 bg-black text-white hover:bg-neutral-800 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-xs text-center"
            >
              Ver mis pedidos y seguimiento
            </Link>
            <Link
              href={`/${locale}/categories`}
              className="py-3.5 px-6 bg-white text-neutral-800 hover:bg-neutral-100 border border-neutral-300 rounded-xl font-semibold text-xs transition-colors text-center"
            >
              Seguir comprando
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}
