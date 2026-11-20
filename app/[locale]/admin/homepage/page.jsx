"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';
import HomepageEditor from '@/components/admin/HomepageEditor';
import LoadingState from '@/components/shared/LoadingState';
import toast from 'react-hot-toast';
import { getAdminHomepage, saveHomepageDraft, publishHomepage } from '@/services/homepage';
import useProducts from '@/hooks/useProducts';
import useCategories from '@/hooks/useCategories';
import { isProductUnderDemand } from '@/services/products';
import { ShieldAlert, RefreshCw } from 'lucide-react';

export default function AdminHomepagePage() {
  const { user } = useAuth();
  const [pageData, setPageData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [connectionError, setConnectionError] = useState(null);

  const { products: allProducts, isLoading: isLoadingProducts } = useProducts(null, 'all');
  const { categories, isLoading: isLoadingCategories } = useCategories();

  const fetchPage = async () => {
    setIsLoading(true);
    setConnectionError(null);
    try {
      const data = await getAdminHomepage(user, 'draft');
      if (!data) {
        throw new Error("No se pudo obtener la configuración de la portada.");
      }
      setPageData(data);
      setConnectionError(null);
    } catch (e) {
      console.error("[AdminHomepagePage] Error al cargar la página de inicio:", e);
      setConnectionError(e.message || 'Error al cargar la portada local.');
      toast.error('Error al cargar la portada local');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user === undefined) return;
    fetchPage();
  }, [user]);

  const handleSaveDraft = async (updatedPage, silent = false) => {
    setIsSaving(true);
    try {
      const saved = await saveHomepageDraft(updatedPage, user);
      setPageData(saved);
      if (!silent) toast.success('Borrador guardado correctamente en Firestore');
      return saved;
    } catch (e) {
      console.error("[AdminHomepagePage] Error al guardar borrador:", e);
      if (!silent) toast.error('Error al guardar borrador: ' + (e.message || ''));
      throw e;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async (updatedPage, silent = false) => {
    setIsSaving(true);
    try {
      const published = await publishHomepage(updatedPage, user);
      setPageData(published);
      if (!silent) toast.success('¡Página principal guardada y publicada en la web!');
      return published;
    } catch (e) {
      console.error("[AdminHomepagePage] Error al publicar portada:", e);
      if (!silent) toast.error('Error al publicar: ' + (e.message || ''));
      throw e;
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <LoadingState />;

  if (connectionError || !pageData) {
    return (
      <div className="w-full h-full min-h-[60vh] flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-xl p-8 rounded-2xl bg-amber-50/80 border border-amber-300 text-amber-950 space-y-5 shadow-sm backdrop-blur-md">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-amber-100 text-amber-800 shrink-0 border border-amber-200">
              <ShieldAlert className="w-6 h-6 text-amber-700" />
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-bold text-amber-950 tracking-tight">
                Editor Bloqueado: Conexión con Firestore no disponible
              </h3>
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                No es posible editar, guardar ni publicar la portada porque no hay conexión activa con la base de datos de Firebase Firestore o las credenciales del servidor no están configuradas.
              </p>
              {connectionError && (
                <div className="p-3 rounded-lg bg-amber-100/70 border border-amber-200 text-xs font-mono text-amber-900 break-words">
                  {connectionError}
                </div>
              )}
              <p className="text-[11px] text-amber-800">
                Por seguridad y para proteger los datos existentes, el editor no se abrirá con valores simulados ni sobreescribirá la portada real.
              </p>
            </div>
          </div>
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-amber-200/80">
            <button
              type="button"
              onClick={fetchPage}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-900 hover:bg-amber-950 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar conexión con Firestore
            </button>
          </div>
        </div>
      </div>
    );
  }

  const featuredProds = (allProducts || []).filter(
    p => (p.featured === true || p.featured === 'true' || p.featured === 1) && !isProductUnderDemand(p) && p.active !== false
  );
  const fallbackProds = (allProducts || []).filter(p => !isProductUnderDemand(p) && p.active !== false).slice(0, 8);
  const activeFeatured = featuredProds.length > 0 ? featuredProds : fallbackProds;
  const onDemandProds = (allProducts || []).filter(p => isProductUnderDemand(p) && p.active !== false);

  const sharedData = {
    products: activeFeatured,
    allProducts: allProducts || [],
    featuredProducts: activeFeatured,
    onDemandProducts: onDemandProds,
    categories: categories || [],
    isLoadingProducts: isLoadingProducts,
    isLoadingCategories: isLoadingCategories,
  };

  return (
    <div className="w-full h-full overflow-hidden">
      <HomepageEditor 
        pageData={pageData} 
        onSaveDraft={handleSaveDraft}
        onPublish={handlePublish}
        isSaving={isSaving}
        sharedData={sharedData}
      />
    </div>
  );
}
