"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';
import ProductTable from '@/components/admin/ProductTable';
import ClearCatalogModal from '@/components/admin/ClearCatalogModal';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import toast from 'react-hot-toast';
import {
  getAdminProducts,
  updateAdminProduct,
  deleteAdminProduct,
  clearAllProducts,
  syncAllProductsToStripe,
  syncSingleProductToStripe,
  syncAllProductsToSendcloud,
  syncSingleProductToSendcloud,
} from '@/services/products';
import { Trash2, Plus, RefreshCw, Truck, Download } from 'lucide-react';

export default function AdminProductsPage() {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isSyncingStripe, setIsSyncingStripe] = useState(false);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);

  const fetchProducts = async () => {
    try {
      const prods = await getAdminProducts(user, true);
      setProducts(prods || []);
    } catch (e) {
      toast.error('Failed to load products');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [user?.uid]);

  const handleDelete = async (id) => {
    if (!confirm('¿Seguro que deseas eliminar este producto?')) return;
    try {
      await deleteAdminProduct(id, user);
      toast.success('Producto eliminado con éxito');
      await fetchProducts();
    } catch (e) {
      toast.error('Error al eliminar producto');
    }
  };

  const handleToggleActive = async (product) => {
    const isCurrentlyActive = product.active !== false;
    const nextActive = !isCurrentlyActive;

    // Actualización optimista inmediata en la UI
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, active: nextActive } : p))
    );

    try {
      const updated = await updateAdminProduct(product.id, { active: nextActive }, user);
      if (updated && updated.id) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, ...updated, active: nextActive } : p))
        );
      }
      toast.success(nextActive ? 'Producto activado' : 'Producto desactivado (oculto en tienda)');
    } catch (e) {
      toast.error('Error al actualizar estado activo');
      await fetchProducts();
    }
  };

  const handleToggleFeatured = async (product) => {
    const isCurrentlyFeatured = Boolean(product.featured === true || product.featured === 'true' || product.featured === 1);
    const nextFeatured = !isCurrentlyFeatured;

    // Actualización optimista inmediata en la UI
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, featured: nextFeatured } : p))
    );

    try {
      const updated = await updateAdminProduct(product.id, { featured: nextFeatured }, user);
      if (updated && updated.id) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, ...updated, featured: nextFeatured } : p))
        );
      }
      toast.success(nextFeatured ? 'Prenda destacada en la tienda' : 'Prenda quitada de destacados');
    } catch (e) {
      toast.error('Error al actualizar estado destacado');
      await fetchProducts();
    }
  };

  const handleUpdateBadge = async (product, nextBadge) => {
    const cleanBadge = String(nextBadge || '').trim();

    // Actualización optimista inmediata en la UI
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, badge: cleanBadge } : p))
    );

    try {
      const updated = await updateAdminProduct(product.id, { badge: cleanBadge }, user);
      if (updated && updated.id) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, ...updated, badge: cleanBadge } : p))
        );
      }
      if (cleanBadge) {
        toast.success(`Etiqueta "${cleanBadge}" activada`);
      } else {
        toast.success('Etiqueta desactivada');
      }
    } catch (e) {
      toast.error('Error al actualizar la etiqueta');
      await fetchProducts();
    }
  };

  const handleSyncSendcloud = async () => {
    setIsActionLoading(true);
    const toastId = toast.loading('Sincronizando catálogo con Sendcloud...');
    try {
      const res = await syncAllProductsToSendcloud(user);
      toast.success(`¡Sincronizado! ${res.count} productos actualizados en Sendcloud`, { id: toastId });
      await fetchProducts();
    } catch (e) {
      toast.error(e.message || 'Error al sincronizar con Sendcloud', { id: toastId });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDownloadSendcloudCsv = async () => {
    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/admin/shipping/sendcloud-products/csv', {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) throw new Error('Error al generar CSV de Sendcloud');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sendcloud_products_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('CSV oficial de Sendcloud descargado');
    } catch (e) {
      toast.error(e.message || 'Error al descargar CSV');
    }
  };

  const handleSyncStripe = async () => {
    setIsSyncingStripe(true);
    const toastId = toast.loading('Sincronizando catálogo con la cuenta activa de Stripe...');
    try {
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'sync-stripe' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al migrar catálogo a Stripe');

      const count = data.syncedCount || data.count || products.length;
      const accMsg = data.stripeAccountId ? ` (${data.stripeAccountId})` : '';
      toast.success(`¡Catálogo sincronizado con Stripe! ${count} artículos vinculados a la cuenta conectada${accMsg}.`, { id: toastId, duration: 5000 });
      await fetchProducts();
    } catch (e) {
      console.error('[AdminProductsPage] Error sincronizando con Stripe:', e);
      toast.error(e.message || 'Error al sincronizar con Stripe', { id: toastId });
    } finally {
      setIsSyncingStripe(false);
    }
  };

  const handleClearAll = async () => {
    if (!confirm('¿Seguro que deseas eliminar TODOS los productos? El catálogo quedará completamente vacío sin artículos de prueba.')) return;
    setIsActionLoading(true);
    try {
      await clearAllProducts(user);
      toast.success('Catálogo vaciado por completo');
      await fetchProducts();
    } catch (e) {
      toast.error('Error al vaciar los productos');
    } finally {
      setIsActionLoading(false);
    }
  };

  if (isLoading && products.length === 0) {
    return (
      <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0 animate-pulse">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-36 bg-white/60 rounded-lg" />
            <div className="h-4 w-64 bg-white/60 rounded" />
          </div>
        </div>
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel rounded-[18px] p-6 space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 w-full bg-white/50 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const stripeSyncedCount = products.filter((p) =>
    p.stripeSyncedInActiveAccount !== undefined ? Boolean(p.stripeSyncedInActiveAccount) : Boolean(p.stripeProductId && p.stripePriceId)
  ).length;
  const sendcloudSyncedCount = products.filter((p) => Boolean(p.sendcloudSynced === true || p.sendcloudProductId)).length;
  const hasPendingIntegrations = products.length > 0 && (stripeSyncedCount < products.length || sendcloudSyncedCount < products.length);

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200/70">
        <div className="flex items-center gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Productos</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 text-slate-600 border border-slate-200/80">
                {products.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Crear, editar, destacar y gestionar el catálogo
            </p>
          </div>

          <AdminInfoButton
            title="Integraciones y Utilidades"
            subtitle="Sincronización automática al guardar y acciones avanzadas"
            statusTone={hasPendingIntegrations ? "warn" : products.length > 0 ? "ok" : "neutral"}
            align="left"
            widthClass="w-80 sm:w-96"
            items={[
              {
                label: "Stripe",
                value: `${stripeSyncedCount} / ${products.length} OK`,
                tone: stripeSyncedCount === products.length ? "ok" : "warn",
              },
              {
                label: "Sendcloud",
                value: `${sendcloudSyncedCount} / ${products.length} OK`,
                tone: sendcloudSyncedCount === products.length ? "ok" : "warn",
              },
            ]}
          >
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleSyncStripe}
                disabled={isSyncingStripe || isActionLoading}
                className="w-full px-3.5 py-2 border border-emerald-200 text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${isSyncingStripe ? 'animate-spin' : ''}`} />
                <span>{isSyncingStripe ? 'Sincronizando Stripe...' : 'Migrar a Stripe'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSendcloudCsv}
                className="w-full px-3.5 py-2 border border-sky-200 text-sky-800 bg-sky-50/70 hover:bg-sky-100 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>Descargar CSV Sendcloud</span>
              </button>

              <button
                type="button"
                onClick={() => setIsClearModalOpen(true)}
                disabled={isActionLoading || products.length === 0}
                className="w-full px-3.5 py-2 border border-rose-200 text-rose-700 bg-rose-50/60 hover:bg-rose-100 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar Catálogo</span>
              </button>
            </div>
          </AdminInfoButton>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Link
            href="/admin/products/new"
            className="flex-1 sm:flex-initial bg-neutral-950 hover:bg-neutral-800 text-white px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.3)] corux-tactile"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Producto</span>
          </Link>
        </div>
      </div>

      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel rounded-[18px] overflow-hidden">
          <ProductTable 
            products={products} 
            onDelete={handleDelete} 
            onToggleActive={handleToggleActive}
            onToggleFeatured={handleToggleFeatured}
            onUpdateBadge={handleUpdateBadge} 
          />
        </div>
      </div>
      <ClearCatalogModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        onSuccess={fetchProducts}
        productCount={products.length}
      />
    </div>
  );
}
