"use client";

import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import useI18n from '@/hooks/useI18n';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

export default function StripeSyncPanel({ syncStatus, onSyncCompleted }) {
  const { user } = useAuth();
  const { formatCurrency } = useCurrency();
  const { locale } = useI18n();
  const [syncingKey, setSyncingKey] = useState(null);

  if (!syncStatus) return null;

  const orphanStripeCharges = syncStatus.stripeChargesWithoutLocalOrder || [];
  const localWithoutStripe = syncStatus.localPaidOrdersWithoutStripeCharge || [];
  const isSynced = syncStatus.isSynced && orphanStripeCharges.length === 0 && localWithoutStripe.length === 0;

  const handleSyncItem = async (payload, keyLabel) => {
    setSyncingKey(keyLabel);
    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/admin/stripe/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo sincronizar la referencia con Stripe');
      }
      toast.success(data.message || 'Sincronización desde Stripe completada');
      if (typeof onSyncCompleted === 'function') {
        await onSyncCompleted(data.syncStatus);
      }
    } catch (err) {
      toast.error(err.message || 'Error al sincronizar desde Stripe');
    } finally {
      setSyncingKey(null);
    }
  };

  if (isSynced) {
    return (
      <div className="p-3.5 bg-gradient-to-r from-emerald-50/15 via-emerald-400/10 to-teal-50/15 backdrop-blur-2xl border border-emerald-300/70 rounded-2xl text-emerald-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.14),inset_0_1px_0_rgba(255,255,255,0.85)]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Estado de sincronización:</strong> Todas las referencias coinciden al 100% con Stripe (
            <strong>{syncStatus.syncedOrdersCount || 0}</strong> pagos conciliados · 0 pagos sin pedido · 0 pedidos locales sin cobro en Stripe).
          </span>
        </div>
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/40 text-emerald-900 px-2.5 py-0.5 rounded-full shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
          Stripe Fuente Única
        </span>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-5 bg-amber-50/15 backdrop-blur-2xl border border-amber-300/70 rounded-2xl space-y-4 text-xs shadow-[0_10px_28px_-8px_rgba(245,158,11,0.12),inset_0_1px_0_rgba(255,255,255,0.85)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ArrowRightLeft className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-extrabold text-amber-950 text-sm tracking-tight">
              Pagos no procesados y conciliación (Stripe ⇄ Firebase)
            </h3>
            <p className="text-amber-900/90 mt-0.5">
              Se han detectado referencias desalineadas entre cobros de Stripe y documentos operativos de pedidos. Stripe manda siempre.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSyncItem({ syncAll: true }, 'sync_all')}
          disabled={Boolean(syncingKey)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-black text-white font-bold text-xs transition-all cursor-pointer disabled:opacity-50 shrink-0 shadow-[0_8px_20px_-4px_rgba(15,23,42,0.25),inset_0_1px_0_rgba(255,255,255,0.25)]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncingKey === 'sync_all' ? 'animate-spin' : ''}`} />
          <span>Sincronizar todo desde Stripe</span>
        </button>
      </div>

      {/* 1. Cobros en Stripe sin pedido local ("Pago sin pedido") */}
      {orphanStripeCharges.length > 0 && (
        <div className="space-y-2">
          <div className="font-bold text-amber-950 uppercase tracking-wider text-[10px]">
            Pagos no procesados en Stripe sin pedido local ({orphanStripeCharges.length})
          </div>
          <div className="divide-y divide-amber-200/70 bg-white/80 backdrop-blur-xl rounded-2xl border border-white/90 overflow-hidden shadow-xs">
            {orphanStripeCharges.map((item) => {
              const key = item.paymentIntentId || item.chargeId;
              return (
                <div
                  key={key}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-rose-50/15 border border-rose-300/60 text-rose-800 font-bold text-[10px]">
                        Pago sin pedido
                      </span>
                      <span className="font-mono font-bold text-slate-900">{key}</span>
                      {typeof item.amountCents === 'number' && (
                        <span className="font-mono font-black text-emerald-700">
                          {formatCurrency(item.amountCents)}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 text-[11px]">{item.reason}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleSyncItem(
                        {
                          paymentIntentId: item.paymentIntentId,
                          chargeId: item.chargeId,
                          localOrderId: item.localOrderId,
                        },
                        key
                      )
                    }
                    disabled={Boolean(syncingKey)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingKey === key ? 'animate-spin' : ''}`} />
                    <span>Sincronizar desde Stripe</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Pedidos locales sin cobro en la cuenta activa de Stripe */}
      {localWithoutStripe.length > 0 && (
        <div className="space-y-2">
          <div className="font-bold text-amber-950 uppercase tracking-wider text-[10px]">
            Referencias locales sin cobro en Stripe ({localWithoutStripe.length})
          </div>
          <div className="divide-y divide-amber-200/70 bg-white/80 backdrop-blur-xl rounded-2xl border border-white/90 overflow-hidden shadow-xs">
            {localWithoutStripe.map((item) => {
              const key = item.localOrderId || item.paymentIntentId;
              return (
                <div
                  key={key}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-300/60 text-amber-900 font-bold text-[10px]">
                        Sin cobro en Stripe
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        Pedido #{item.orderNumber || item.localOrderId}
                      </span>
                      {item.paymentIntentId && (
                        <span className="font-mono text-slate-500 text-[11px]">
                          Ref: {item.paymentIntentId}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 text-[11px]">{item.reason}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleSyncItem(
                        {
                          localOrderId: item.localOrderId,
                          paymentIntentId: item.paymentIntentId,
                        },
                        key
                      )
                    }
                    disabled={Boolean(syncingKey)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingKey === key ? 'animate-spin' : ''}`} />
                    <span>Sincronizar desde Stripe</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
