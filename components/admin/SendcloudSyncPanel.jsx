"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Package, ShieldCheck, AlertCircle, RefreshCw, Download, Truck } from 'lucide-react';
import toast from 'react-hot-toast';

export default function SendcloudSyncPanel() {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [productCount, setProductCount] = useState(null);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/admin/shipping/sendcloud-status', {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      // El conteo detallado de productos indexados se carga bajo demanda al sincronizar
      setStatus(data);
    } catch {
      setStatus({ configured: false, connected: false, message: 'Sendcloud no conectado. No data.' });
    } finally {
      setLoading(false);
    }
  };

  const handleSyncCatalog = async () => {
    setIsSyncing(true);
    const toastId = toast.loading('Sincronizando catálogo con Sendcloud...');
    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/admin/shipping/sendcloud-products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'sync-all' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Error al sincronizar con Sendcloud');
      }
      toast.success(`¡Sincronizado! ${data.count || 0} productos actualizados en Sendcloud`, { id: toastId });
      setProductCount(data.count ?? productCount);
      await fetchStatus();
    } catch (err) {
      toast.error(err.message || 'Fallo de sincronización', { id: toastId });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDownloadCsv = async () => {
    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/admin/shipping/sendcloud-products/csv', {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) {
        throw new Error('Error al generar archivo CSV de Sendcloud');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sendcloud_products_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Archivo CSV descargado. Listo para importar en Sendcloud.');
    } catch (err) {
      toast.error(err.message || 'Error al descargar CSV');
    }
  };

  useEffect(() => {
    if (user) {
      fetchStatus();
    }
  }, [user]);

  if (loading && !status) {
    return (
      <div className="p-4 liquid-glass-panel rounded-2xl text-xs text-slate-500 animate-pulse flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-slate-400 shrink-0" />
          <span>Verificando estado de Sendcloud...</span>
        </div>
      </div>
    );
  }

  const isConnected = status?.connected === true;

  if (isConnected) {
    return (
      <div className="p-4 bg-gradient-to-r from-emerald-50/15 via-emerald-400/10 to-teal-50/15 backdrop-blur-2xl saturate-[190%] border border-emerald-300/70 rounded-2xl text-emerald-950 text-xs space-y-3 shadow-[0_10px_28px_-8px_rgba(16,185,129,0.14),inset_0_1px_0_rgba(255,255,255,0.85)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <span className="font-bold">Sendcloud Conectado:</span>{' '}
              <span>
                Única fuente de verdad de estados logísticos activa
                {status.senderAddress?.city ? ` (Remitente: ${status.senderAddress.city}, ${status.senderAddress.country})` : ''}.
              </span>
              {productCount !== null && (
                <span className="ml-1.5 font-bold text-emerald-800">
                  · {productCount} {productCount === 1 ? 'producto sincronizado' : 'productos sincronizados'}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/40 text-emerald-900 px-2.5 py-0.5 rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
              Sendcloud Activo
            </span>
            <button
              type="button"
              onClick={fetchStatus}
              title="Refrescar estado"
              className="p-1.5 bg-white/60 hover:bg-white/90 border border-white/80 rounded-full text-emerald-800 transition cursor-pointer shadow-2xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Información y exportación CSV de catálogo */}
        <div className="pt-2.5 border-t border-emerald-300/50 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-emerald-900/90">
            📦 <strong>Especificaciones Dinámicas:</strong> Las prendas (SKU, peso, código HS aduanero y valor declarado) se asocian directamente en cada etiqueta emitida con Sendcloud.
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-b from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white rounded-full text-xs font-bold transition shadow-[0_6px_16px_-4px_rgba(5,150,105,0.35),inset_0_1px_0_rgba(255,255,255,0.3)] cursor-pointer"
              title="Descargar archivo CSV oficial con las 14 especificaciones para importación en Sendcloud"
            >
              <Download className="w-3.5 h-3.5 text-white" />
              <span>Descargar CSV para Sendcloud</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 bg-amber-50/15 backdrop-blur-2xl border border-amber-300/70 rounded-2xl text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_10px_28px_-8px_rgba(245,158,11,0.12),inset_0_1px_0_rgba(255,255,255,0.85)]">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <div className="font-extrabold text-amber-950 text-sm tracking-tight flex items-center gap-2">
            <span>Sendcloud no conectado. No data.</span>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/20 border border-amber-400/40 text-amber-900 px-2.5 py-0.5 rounded-full">
              Sin Conexión
            </span>
          </div>
          <p className="text-amber-900/90 mt-1 leading-relaxed">
            Las credenciales de Sendcloud (SENDCLOUD_PUBLIC_KEY, SENDCLOUD_SECRET_KEY, SENDCLOUD_WEBHOOK_SECRET) no están configuradas en Vercel. La emisión de etiquetas y la recepción de webhooks logísticos están desactivadas hasta su configuración.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={fetchStatus}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white/75 hover:bg-white border border-amber-300/70 rounded-full text-amber-950 font-semibold text-xs transition cursor-pointer self-start sm:self-auto shrink-0 shadow-2xs"
      >
        <RefreshCw className="w-3 h-3" />
        <span>Reintentar</span>
      </button>
    </div>
  );
}
