"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';
import BrandTable from '@/components/admin/BrandTable';
import BrandForm from '@/components/admin/BrandForm';
import LoadingState from '@/components/shared/LoadingState';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import toast from 'react-hot-toast';
import { 
  getAdminBrands, 
  deleteAdminBrand, 
  createAdminBrand, 
  updateAdminBrand,
  reorderAdminBrands
} from '@/services/brands';
import { Plus, Flame, Sparkles } from 'lucide-react';

export default function AdminBrandsPage() {
  const { user } = useAuth();
  const [brands, setBrands] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.location.replace('/admin');
    }
  }, []);

  if (true) return null;
  const [isReordering, setIsReordering] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingBrand, setEditingBrand] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchBrands = async () => {
    try {
      const data = await getAdminBrands(user);
      setBrands(data || []);
    } catch (e) {
      toast.error('Error al cargar marcas');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, [user]);

  const handleDelete = async (id) => {
    if (!confirm('¿Estás seguro de que deseas eliminar esta marca del catálogo y carrusel?')) return;
    try {
      setBrands((prev) => prev.filter((b) => b.id !== id && b.slug !== id));
      await deleteAdminBrand(id, user);
      toast.success('Marca eliminada con éxito');
      fetchBrands();
    } catch (e) {
      toast.error('Error al eliminar marca');
      fetchBrands();
    }
  };

  const handleToggleActive = async (brand) => {
    const nextActive = brand.active === false;
    const actionLabel = nextActive ? 'activada' : 'ocultada';

    setBrands((prev) =>
      prev.map((b) => (b.id === brand.id || (brand.slug && b.slug === brand.slug) ? { ...b, active: nextActive } : b))
    );

    try {
      await updateAdminBrand(brand.id, { ...brand, active: nextActive }, user);
      toast.success(`Marca "${brand.name}" ${actionLabel} en la tienda y carrusel`, {
        id: `brand-active-${brand.id}`,
      });
    } catch (e) {
      console.error('Error al alternar visibilidad de la marca:', e);
      toast.error('No se pudo cambiar el estado de la marca');
      fetchBrands();
    }
  };

  const handleSave = async (formData) => {
    setIsSaving(true);
    try {
      if (editingBrand?.id) {
        await updateAdminBrand(editingBrand.id, formData, user);
        toast.success(`Marca "${formData.name}" actualizada con éxito`);
      } else {
        await createAdminBrand(formData, user);
        toast.success(`Marca "${formData.name}" creada con éxito`);
      }
      setShowForm(false);
      setEditingBrand(null);
      fetchBrands();
    } catch (e) {
      toast.error('Error al guardar la marca');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReorder = async (newOrderedBrands) => {
    if (!Array.isArray(newOrderedBrands) || newOrderedBrands.length === 0) return;
    
    const reorderedWithIndices = newOrderedBrands.map((brand, idx) => ({
      ...brand,
      order: idx,
    }));

    setBrands(reorderedWithIndices);
    setIsReordering(true);

    try {
      await reorderAdminBrands(reorderedWithIndices, user);
      toast.success('Orden de marcas guardado en la web y carrusel', {
        id: 'brand-order-toast',
        duration: 2000,
      });
    } catch (err) {
      console.error('Error al guardar orden de marcas:', err);
      toast.error('No se pudo guardar el nuevo orden de marcas');
      fetchBrands();
    } finally {
      setIsReordering(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingBrand(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEdit = (brand) => {
    setEditingBrand(brand);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingBrand(null);
  };

  if (isLoading) return <LoadingState />;

  // MODO EDICIÓN / CREACIÓN
  if (showForm) {
    return (
      <div className="space-y-6 pb-12 max-w-4xl mx-auto animate-fade-in">
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel px-5 py-4">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <Flame className="w-5 h-5 text-[#FF5E00]" />
              <span>{editingBrand ? `Editar Marca: ${editingBrand.name}` : "Crear Nueva Marca"}</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {editingBrand
                ? "Modifica la descripción, fotografía de fondo, modalidad bajo pedido y logo con colores del carrusel"
                : "Configura una nueva firma oficial, sus imágenes y su comportamiento operativo"}
            </p>
          </div>
        </div>

        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-4 sm:p-6">
            <BrandForm
              brand={editingBrand}
              onSubmit={handleSave}
              onCancel={handleCloseForm}
              isLoading={isSaving}
            />
          </div>
        </div>
      </div>
    );
  }

  // MODO LISTA
  const activeCount = brands.filter((b) => b.active !== false).length;
  const hiddenCount = brands.filter((b) => b.active === false).length;

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#FF5E00]" />
            <span>Marcas</span>
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-white/80 text-slate-700 text-xs font-semibold border border-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
            {activeCount} activas
          </span>
          <AdminInfoButton
            title="Editor de Marcas y Carrusel"
            subtitle="Gestiona firmas del catálogo, fondos editoriales, orden del carrusel, colores en reposo y brillo al tocar."
            items={[
              { label: "Total marcas", value: String(brands.length) },
              { label: "Activas", value: String(activeCount), tone: "ok" },
              { label: "Ocultas", value: String(hiddenCount), tone: hiddenCount > 0 ? "warn" : "neutral" },
              { label: "Reordenar", value: "Arrastra desde el icono lateral para fijar el orden" },
            ]}
            align="left"
            ariaLabel="Ver información del editor de marcas"
          />
        </div>

        <button
          onClick={handleOpenCreate}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900/95 hover:bg-slate-800 rounded-full transition-all shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] active:scale-[0.98] cursor-pointer corux-tactile"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Nueva Marca</span>
        </button>
      </div>

      <BrandTable
        brands={brands}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
        onReorder={handleReorder}
        onToggleActive={handleToggleActive}
        isReordering={isReordering}
      />
    </div>
  );
}
