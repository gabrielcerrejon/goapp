"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { subscribeOrderById } from "@/services/orders";
import OrderDetail from "@/components/account/OrderDetail";
import LoadingState from "@/components/shared/LoadingState";
import useI18n from "@/hooks/useI18n";

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const { t, locale } = useI18n();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!orderId) return;
    setIsLoading(true);
    const unsubscribe = subscribeOrderById(
      orderId,
      (data) => {
        if (data) {
          setOrder(data);
          setError(null);
        } else {
          setError("El pedido no existe o no se ha podido localizar.");
        }
        setIsLoading(false);
      },
      (err) => {
        setError("Error al cargar la información del pedido.");
        setIsLoading(false);
      }
    );

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [orderId]);

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center py-12 px-4">
        <LoadingState />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="w-12 h-12 rounded-full bg-neutral-100 text-neutral-400 mx-auto flex items-center justify-center mb-4">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-neutral-900 mb-2">Pedido No Encontrado</h2>
        <p className="text-sm text-neutral-500 mb-6">{error || "No pudimos localizar los datos del pedido."}</p>
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 transition-colors"
        >
          ← Volver a Mis Pedidos
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto py-2 sm:py-4 space-y-6">
      {/* Navegación superior sobria */}
      <div className="flex items-center justify-between">
        <Link
          href={`/${locale}/account/orders`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
          </svg>
          <span>{locale === 'es-ES' ? 'Volver a Mis Pedidos' : locale === 'fr-FR' ? 'Retour aux commandes' : 'Back to My Orders'}</span>
        </Link>

        <span className="text-xs text-neutral-400 font-mono break-all max-w-[200px] truncate">
          ID: {order.id}
        </span>
      </div>

      {/* Detalle del Pedido con Modo de Rastreo Integrado */}
      <OrderDetail order={order} />
    </div>
  );
}
