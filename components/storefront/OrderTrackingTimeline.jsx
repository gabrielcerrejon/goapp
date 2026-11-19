// components/storefront/OrderTrackingTimeline.jsx
"use client";

import React, { useMemo } from "react";
import { calculateEstimatedDeliveryDate } from "@/services/shipping";
import useI18n from "@/hooks/useI18n";
import { isProcessedWithOtherSendcloudApi } from "@/lib/shipping/trackingUrl";

export default function OrderTrackingTimeline({ order, currentStatus }) {
  const { t, locale } = useI18n();
  if (!order) return null;

  const shippingStatus = currentStatus || order.shippingStatus || "preparando";
  const status = order.status || "processing";
  const trackingNumber = order.trackingNumber || null;
  const isLocker = order.shippingMethod === "inpost_pudo" || !!order.pickupPoint;

  const normShipping = String(shippingStatus || '').toLowerCase();
  const normStatus = String(status || '').toLowerCase();

  const isCancelled = normStatus === 'cancelled' || normStatus === 'cancelado' || normShipping.includes('cancel');
  const isDelivered = normStatus === 'delivered' || normStatus === 'entregado' || normShipping.includes('entreg') || normShipping.includes('deliver');
  const isReadyForPickup = normShipping.includes('pickup') || normShipping.includes('recog') || normShipping === 'ready_for_pickup';
  const isTransit = normStatus === 'shipped' || normStatus === 'en_camino' || normShipping.includes('tránsito') || normShipping.includes('transito') || normShipping.includes('reparto') || normShipping.includes('camino') || normShipping.includes('enviado') || normShipping.includes('transit') || normShipping.includes('route');
  const isPrepared = normStatus === 'processing' || normShipping.includes('prepar') || normShipping.includes('listo') || normShipping.includes('label');

  const resolvedTrackingUrl =
    order.trackingUrl ||
    (trackingNumber
      ? `https://tracking.sendcloud.sc/forward?code=${encodeURIComponent(trackingNumber)}`
      : null);

  // 1. Cálculo de ETA (Tiempo Estimado de Llegada)
  const etaInfo = useMemo(() => {
    if (order.estimatedDeliveryDate?.formattedText) {
      return order.estimatedDeliveryDate.formattedText;
    }
    const computed = calculateEstimatedDeliveryDate(order.createdAt, order.shippingMethod);
    return computed.formattedText;
  }, [order.createdAt, order.shippingMethod, order.estimatedDeliveryDate]);

  // 2. Determinación del hito activo (1 a 4)
  const activeStep = useMemo(() => {
    if (isDelivered || isReadyForPickup) return 4;
    if (isTransit) return 3;
    if (isPrepared) return 2;
    return 1;
  }, [isDelivered, isReadyForPickup, isTransit, isPrepared]);

  // 3. Definición de los 4 hitos clave
  const steps = [
    {
      index: 1,
      name: locale === 'es-ES' ? "Pedido Confirmado" : locale === 'fr-FR' ? "Commande Confirmée" : "Order Confirmed",
      desc: locale === 'es-ES' ? "Pago verificado y aceptado" : locale === 'fr-FR' ? "Paiement vérifié et accepté" : "Payment verified and accepted",
      detail: order.createdAt
        ? new Date(order.createdAt?.seconds ? order.createdAt.seconds * 1000 : order.createdAt).toLocaleDateString(locale, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })
        : (locale === 'es-ES' ? "Completado" : locale === 'fr-FR' ? "Complété" : "Completed"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
        </svg>
      ),
    },
    {
      index: 2,
      name: locale === 'es-ES' ? "Preparado para envío" : locale === 'fr-FR' ? "Préparé pour expédition" : "Prepared for shipping",
      desc: trackingNumber 
        ? (locale === 'es-ES' ? "Etiqueta de envío emitida" : locale === 'fr-FR' ? "Étiquette d'expédition émise" : "Shipping label generated")
        : (locale === 'es-ES' ? "Preparando tu paquete" : locale === 'fr-FR' ? "Préparation de votre colis" : "Preparing your package"),
      detail: trackingNumber ? `Ref: ${trackingNumber.slice(0, 10)}...` : (locale === 'es-ES' ? "En almacén" : locale === 'fr-FR' ? "En entrepôt" : "In warehouse"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
    },
    {
      index: 3,
      name: locale === 'es-ES' ? "En camino / En reparto" : locale === 'fr-FR' ? "En route / En livraison" : "Out for delivery",
      desc: isLocker 
        ? (locale === 'es-ES' ? "En tránsito hacia la Taquilla" : locale === 'fr-FR' ? "En transit vers le Locker" : "In transit to Locker")
        : (locale === 'es-ES' ? "En ruta hacia tu dirección" : locale === 'fr-FR' ? "En route vers votre adresse" : "En route to your address"),
      detail: activeStep >= 3 ? (locale === 'es-ES' ? "En movimiento" : locale === 'fr-FR' ? "En transit" : "In motion") : (locale === 'es-ES' ? "Siguiente etapa" : locale === 'fr-FR' ? "Étape suivante" : "Next stage"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1m-6 0a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
        </svg>
      ),
    },
    {
      index: 4,
      name: isLocker ? (locale === 'es-ES' ? "Disponible en Taquilla" : locale === 'fr-FR' ? "Disponible en Locker" : "Available in Locker") : (locale === 'es-ES' ? "Entregado" : locale === 'fr-FR' ? "Livré" : "Delivered"),
      desc: isLocker ? (locale === 'es-ES' ? "Listo para retirar con PIN" : locale === 'fr-FR' ? "Prêt à être retiré avec PIN" : "Ready for pickup with PIN") : (locale === 'es-ES' ? "Entregado al destinatario" : locale === 'fr-FR' ? "Remis au destinataire" : "Delivered to recipient"),
      detail: activeStep === 4 ? (isReadyForPickup ? (locale === 'es-ES' ? "Esperando recogida" : locale === 'fr-FR' ? "En attente de retrait" : "Awaiting pickup") : (locale === 'es-ES' ? "Entregado con éxito" : locale === 'fr-FR' ? "Livré avec succès" : "Delivered successfully")) : (locale === 'es-ES' ? "Destino final" : locale === 'fr-FR' ? "Destination finale" : "Final destination"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
  ];

  // Porcentaje para la barra de progreso horizontal
  const progressPercent = Math.max(0, Math.min(100, ((activeStep - 1) / 3) * 100));

  // Badge descriptivo del estado actual
  const getStatusBadge = () => {
    if (isProcessedWithOtherSendcloudApi(order)) {
      const label = isCancelled
        ? (locale === 'es-ES' ? 'Cancelado / Envío anulado' : locale === 'fr-FR' ? 'Annulé' : 'Cancelled')
        : isDelivered
        ? (locale === 'es-ES' ? 'Entregado' : locale === 'fr-FR' ? 'Livré' : 'Delivered')
        : isReadyForPickup
        ? (locale === 'es-ES' ? 'Listo para recogida en Taquilla' : locale === 'fr-FR' ? 'Prêt pour retrait' : 'Ready for pickup')
        : isTransit
        ? (locale === 'es-ES' ? 'En camino / En reparto' : locale === 'fr-FR' ? 'En livraison' : 'Out for delivery')
        : isPrepared
        ? (locale === 'es-ES' ? 'Preparado para envío' : locale === 'fr-FR' ? 'Préparé pour expédition' : 'Prepared for shipping')
        : (locale === 'es-ES' ? 'Pedido Confirmado' : locale === 'fr-FR' ? 'Paiement Vérifié' : 'Payment Verified');

      return (
        <div className="flex flex-col items-start gap-1">
          <span className="text-[10px] text-neutral-500 font-mono italic leading-none">
            (procesado con otra api de sendcloud)
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-600 border border-neutral-300">
            <span className="w-2 h-2 rounded-full bg-neutral-400"></span>
            {label}
          </span>
        </div>
      );
    }

    if (isCancelled) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
          <span className="w-2 h-2 rounded-full bg-rose-600"></span>
          {locale === 'es-ES' ? 'Cancelado / Envío anulado' : locale === 'fr-FR' ? 'Annulé' : 'Cancelled'}
        </span>
      );
    }
    if (isDelivered) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
          {locale === 'es-ES' ? 'Entregado' : locale === 'fr-FR' ? 'Livré' : 'Delivered'}
        </span>
      );
    }
    if (isReadyForPickup) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
          {locale === 'es-ES' ? 'Listo para recogida en Taquilla' : locale === 'fr-FR' ? 'Prêt pour retrait' : 'Ready for pickup'}
        </span>
      );
    }
    if (isTransit) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
          <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping"></span>
          {locale === 'es-ES' ? 'En camino / En reparto' : locale === 'fr-FR' ? 'En livraison' : 'Out for delivery'}
        </span>
      );
    }
    if (isPrepared) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-800 border border-neutral-300">
          <span className="w-2 h-2 rounded-full bg-neutral-900"></span>
          {locale === 'es-ES' ? 'Preparado para envío' : locale === 'fr-FR' ? 'Préparé pour expédition' : 'Prepared for shipping'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300">
        <span className="w-2 h-2 rounded-full bg-neutral-400"></span>
        {locale === 'es-ES' ? 'Pedido Confirmado' : locale === 'fr-FR' ? 'Paiement Vérifié' : 'Payment Verified'}
      </span>
    );
  };

  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-7 shadow-xs space-y-6">
      {/* 1. Header del Rastreador: Estado, ETA y Botón de Seguimiento */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-100">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            {getStatusBadge()}
            <span className="text-xs text-neutral-500 font-mono">
              {locale === 'es-ES' ? 'Transportista' : locale === 'fr-FR' ? 'Transporteur' : 'Carrier'}: <strong className="text-neutral-800 font-semibold">{order.carrier || "Sendcloud"}</strong>
            </span>
          </div>
          <p className="text-sm font-medium text-neutral-700">
            {locale === 'es-ES' ? 'Llegada estimada' : locale === 'fr-FR' ? 'Arrivée estimée' : 'Estimated arrival'}:{" "}
            <span className="font-bold text-neutral-900">{etaInfo}</span>
          </p>
        </div>

        {/* Botón de seguimiento oficial conectado directamente a trackingUrl */}
        <div className="flex items-center gap-2 shrink-0">
          {resolvedTrackingUrl && !isCancelled ? (
            <a
              href={resolvedTrackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold transition-all shadow-2xs hover:border-neutral-400"
            >
              <span>{locale === 'es-ES' ? 'Ver seguimiento en vivo' : locale === 'fr-FR' ? 'Suivi en direct' : 'Live tracking'}</span>
              <svg className="w-3.5 h-3.5 text-neutral-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          ) : (
            <span className="text-xs text-neutral-400 italic bg-neutral-50 px-3 py-1.5 rounded-md border border-neutral-200">
              {locale === 'es-ES' ? 'Tracking en preparación...' : locale === 'fr-FR' ? 'Suivi en cours...' : 'Tracking in progress...'}
            </span>
          )}
        </div>
      </div>

      {/* 2. Stepper Horizontal para Desktop (sm:flex) */}
      <div className="hidden sm:block">
        <div className="relative">
          {/* Barra de progreso de fondo */}
          <div className="absolute top-4 left-6 right-6 h-0.5 bg-neutral-200 -z-0">
            <div
              className="h-full bg-neutral-900 transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* 4 Nodos */}
          <div className="relative z-10 flex justify-between">
            {steps.map((step) => {
              const isCompleted = step.index < activeStep;
              const isCurrent = step.index === activeStep;
              const isFuture = step.index > activeStep;

              return (
                <div key={step.index} className="flex flex-col items-center text-center max-w-[140px]">
                  {/* Círculo indicador */}
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isCompleted
                        ? "bg-neutral-900 text-white shadow-xs"
                        : isCurrent
                        ? "bg-white text-neutral-900 border-2 border-neutral-900 ring-4 ring-neutral-100 shadow-xs"
                        : "bg-neutral-100 text-neutral-400 border border-neutral-300"
                    }`}
                  >
                    {isCompleted ? (
                      <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      step.icon
                    )}
                  </div>

                  {/* Textos del paso */}
                  <p
                    className={`mt-2.5 text-xs font-semibold line-clamp-1 ${
                      isCurrent ? "text-neutral-900 font-bold" : isCompleted ? "text-neutral-800" : "text-neutral-400"
                    }`}
                  >
                    {step.name}
                  </p>
                  <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">{step.desc}</p>
                  <span className="text-[10px] text-neutral-400 font-mono mt-0.5">{step.detail}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Stepper Vertical Adaptado para Móvil (sm:hidden) */}
      <div className="block sm:hidden space-y-4">
        {steps.map((step, idx) => {
          const isCompleted = step.index < activeStep;
          const isCurrent = step.index === activeStep;
          const isFuture = step.index > activeStep;
          const isLast = idx === steps.length - 1;

          return (
            <div key={step.index} className="relative flex items-start gap-3">
              {/* Conector vertical */}
              {!isLast && (
                <div
                  className={`absolute left-4 top-8 -bottom-4 w-0.5 -ml-px ${
                    step.index < activeStep ? "bg-neutral-900" : "bg-neutral-200"
                  }`}
                />
              )}

              {/* Icono del paso */}
              <div
                className={`relative z-10 w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${
                  isCompleted
                    ? "bg-neutral-900 text-white"
                    : isCurrent
                    ? "bg-white text-neutral-900 border-2 border-neutral-900 ring-2 ring-neutral-100"
                    : "bg-neutral-100 text-neutral-400 border border-neutral-300"
                }`}
              >
                {isCompleted ? (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  step.icon
                )}
              </div>

              {/* Contenido del paso */}
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`text-xs font-semibold ${
                      isCurrent ? "text-neutral-900 font-bold" : isCompleted ? "text-neutral-800" : "text-neutral-400"
                    }`}
                  >
                    {step.name}
                  </p>
                  <span className="text-[10px] text-neutral-400 font-mono shrink-0">{step.detail}</span>
                </div>
                <p className="text-[11px] text-neutral-500 mt-0.5">{step.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Tarjeta informativa contextual inferior */}
      {isLocker && order.pickupPoint ? (
        <div className="p-3.5 bg-neutral-50 rounded-lg border border-neutral-200 text-xs text-neutral-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="text-base leading-none">📍</span>
            <div>
              <p className="font-semibold text-neutral-900">
                {locale === 'es-ES' ? 'Punto de Entrega' : locale === 'fr-FR' ? 'Point de Retrait' : 'Delivery Point'}: {order.pickupPoint.pointName}
              </p>
              <p className="text-neutral-500 mt-0.5">
                {order.pickupPoint.pointAddress}, {order.pickupPoint.pointPostalCode} {order.pickupPoint.pointCity}
              </p>
            </div>
          </div>
          <span className="text-[11px] bg-white text-neutral-600 px-2.5 py-1 rounded border border-neutral-200 font-medium shrink-0 self-start sm:self-center">
            {activeStep === 4 
              ? (locale === 'es-ES' ? "Código PIN enviado por SMS" : locale === 'fr-FR' ? "Code PIN envoyé par SMS" : "PIN code sent via SMS")
              : (locale === 'es-ES' ? "Recogida 24/7 con código" : locale === 'fr-FR' ? "Retrait 24/7 avec code" : "24/7 pickup with code")}
          </span>
        </div>
      ) : !trackingNumber ? (
        <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 text-xs text-neutral-600 flex items-center gap-2">
          <span className="text-neutral-400">⏳</span>
          <span>
            <strong>{locale === 'es-ES' ? 'Preparando tu paquete:' : locale === 'fr-FR' ? 'Préparation de votre colis :' : 'Preparing your package:'}</strong> {locale === 'es-ES' ? 'Nuestro equipo logístico está empaquetando tus artículos. Se asignará número de seguimiento en las próximas horas.' : locale === 'fr-FR' ? 'Notre équipe logistique prépare vos articles. Un numéro de suivi sera attribué prochainement.' : 'Our logistics team is packing your items. A tracking number will be assigned shortly.'}
          </span>
        </div>
      ) : null}
    </div>
  );
}
