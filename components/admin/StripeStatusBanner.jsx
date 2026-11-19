"use client";

import React from 'react';
import useI18n from '@/hooks/useI18n';
import {
  KeyRound,
  ShieldAlert,
  Webhook,
  AlertTriangle,
  WifiOff,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';

export default function StripeStatusBanner({
  stripeStatus,
  lastUpdatedAt,
  onRetry,
  isRefreshing = false,
  compact = false,
  isUsingCachedData = false,
  warning = null,
}) {
  const { locale } = useI18n();
  const lang = ['es-ES', 'en-US', 'fr-FR'].includes(locale) ? locale : 'es-ES';

  if (!stripeStatus) return null;

  const stateCode = stripeStatus.stateCode || 5;
  const isConnected = stateCode === 6 && stripeStatus.isConnected;
  const effectiveWarning = warning || stripeStatus.warning || null;
  const showResilientCachedBanner = Boolean(
    !isConnected && (isUsingCachedData || effectiveWarning || stateCode === 5)
  );
  const localizedMsg =
    stripeStatus.messages?.[lang] ||
    stripeStatus.message ||
    'Usando datos cacheados de Stripe';

  const webhookHealth = stripeStatus.webhookHealth;

  // Modo resiliente: usando datos cacheados de Stripe (sin romper el diseño minimalista)
  if (showResilientCachedBanner) {
    return (
      <div
        className="p-3.5 rounded-2xl border border-amber-300/60 bg-amber-50/15 backdrop-blur-2xl saturate-[180%] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-800 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.85)] transition-all"
        data-testid={`stripe-status-state-${stateCode}`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-bold tracking-tight text-slate-900">
            {effectiveWarning || 'Usando datos cacheados de Stripe'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-900 border border-amber-400/40">
            CACHÉ ACTIVA
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono">
          {lastUpdatedAt && (
            <span className="text-slate-500">
              {lang === 'en-US' ? 'Cached:' : lang === 'fr-FR' ? 'En cache :' : 'Última lectura:'}{' '}
              {new Date(lastUpdatedAt).toLocaleTimeString(lang, {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 hover:bg-white text-slate-800 border border-white/90 text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>
                {lang === 'en-US' ? 'Sync now' : lang === 'fr-FR' ? 'Synchroniser' : 'Sincronizar'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Si está en estado 6 (Conectado correctamente)
  if (isConnected) {
    const isLive = Boolean(stripeStatus.isLivemode);
    return (
      <div className="space-y-2.5 w-full">
        <div
          className={`p-3.5 rounded-2xl border backdrop-blur-2xl saturate-[190%] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs transition-all ${
            isLive
              ? 'bg-gradient-to-r from-emerald-50/15 via-emerald-400/10 to-teal-50/15 border-emerald-300/70 text-emerald-950 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.16),inset_0_1px_0_rgba(255,255,255,0.85)]'
              : 'bg-slate-900/90 border-white/15 text-amber-300 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.3),inset_0_1px_0_rgba(255,255,255,0.1)]'
          }`}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${isLive ? 'text-emerald-600' : 'text-amber-400'}`}
            />
            <span className="font-bold tracking-tight uppercase">
              {isLive
                ? lang === 'en-US'
                  ? 'STRIPE LIVE MODE ACTIVE'
                  : lang === 'fr-FR'
                  ? 'MODE LIVE STRIPE ACTIF'
                  : 'MODO LIVE ACTIVO (PRODUCCIÓN STRIPE)'
                : lang === 'en-US'
                ? 'STRIPE TEST MODE ACTIVE'
                : lang === 'fr-FR'
                ? 'MODE TEST STRIPE ACTIF'
                : 'MODO TEST ACTIVO (STRIPE TESTMODE)'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] ${
                isLive
                  ? 'bg-emerald-500/20 text-emerald-900 border border-emerald-400/40'
                  : 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
              }`}
            >
              {isLive ? 'LIVE' : 'TEST'}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono opacity-85">
            {webhookHealth?.lastEvent && (
              <span className="truncate max-w-[260px]" title={webhookHealth.lastEvent.eventId}>
                Webhook: {webhookHealth.lastEvent.eventType} ✓
              </span>
            )}
            {lastUpdatedAt && (
              <span>
                {lang === 'en-US' ? 'Updated:' : lang === 'fr-FR' ? 'Mis à jour :' : 'Actualizado:'}{' '}
                {new Date(lastUpdatedAt).toLocaleTimeString(lang, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        {/* Aviso si el webhook está configurado pero tiene advertencia de inactividad o error previo */}
        {webhookHealth?.hasWarning && webhookHealth?.lastError && (
          <div className="p-3.5 bg-amber-50/15 backdrop-blur-xl border border-amber-300/70 rounded-2xl text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-bold">
                  {lang === 'en-US'
                    ? 'Webhook notice:'
                    : lang === 'fr-FR'
                    ? 'Alerte Webhook :'
                    : 'Aviso de Webhook:'}
                </span>{' '}
                <span>{webhookHealth.warningMessage?.[lang] || webhookHealth.warningMessage?.['es-ES']}</span>
              </div>
            </div>
            {webhookHealth.lastEvent && (
              <span className="text-[11px] font-mono text-amber-800 shrink-0">
                Último evento: {webhookHealth.lastEvent.eventType} (
                {new Date(webhookHealth.lastEvent.processedAt).toLocaleDateString(lang)})
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Estados 1 al 5: Sin conexión válida -> Mostrar ilustración/icono y mensaje claro ("No data")
  const iconMap = {
    1: KeyRound,
    2: ShieldAlert,
    3: Webhook,
    4: AlertTriangle,
    5: WifiOff,
  };
  const IconComp = iconMap[stateCode] || WifiOff;

  return (
    <div
      className={`w-full rounded-3xl border border-rose-200/80 bg-rose-500/10 backdrop-blur-2xl ${
        compact ? 'p-5' : 'p-8 sm:p-10'
      } text-center space-y-4 shadow-[0_12px_32px_-8px_rgba(225,29,72,0.08),inset_0_1px_0_rgba(255,255,255,0.85)]`}
      data-testid={`stripe-status-state-${stateCode}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-300/70 text-rose-700 flex items-center justify-center mx-auto shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
        <IconComp className="w-6 h-6 stroke-[2]" />
      </div>

      <div className="space-y-1.5 max-w-lg mx-auto">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-rose-500/15 border border-rose-300/60 text-rose-900">
          Estado Stripe #{stateCode} · {stripeStatus.status}
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
          {localizedMsg}
        </h3>
        {stripeStatus.errorDetail && (
          <p className="text-xs text-slate-600 font-mono">{stripeStatus.errorDetail}</p>
        )}
        {stateCode === 4 && webhookHealth && (
          <div className="text-xs text-slate-700 bg-white/75 backdrop-blur-xl rounded-2xl p-3.5 border border-rose-200/80 mt-2 text-left font-mono space-y-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
            <div>
              <strong>Último evento recibido:</strong>{' '}
              {webhookHealth.lastEvent
                ? `${webhookHealth.lastEvent.eventType} (${webhookHealth.lastEvent.eventId})`
                : 'Ninguno registrado'}
            </div>
            <div>
              <strong>Último error:</strong>{' '}
              {webhookHealth.lastError
                ? `${webhookHealth.lastError.errorMessage} (${webhookHealth.lastError.occurredAt})`
                : 'Sin entregas confirmadas'}
            </div>
          </div>
        )}
      </div>

      {onRetry && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onRetry}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50 shadow-[0_8px_20px_-4px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.2)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>
              {lang === 'en-US'
                ? 'Retry connection'
                : lang === 'fr-FR'
                ? 'Réessayer la connexion'
                : 'Reintentar conexión'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
