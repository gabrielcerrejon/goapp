"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';
import CategoryTable from '@/components/admin/CategoryTable';
import CategoryForm from '@/components/admin/CategoryForm';
import LoadingState from '@/components/shared/LoadingState';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import toast from 'react-hot-toast';
import { 
  getAdminCategories, 
  deleteAdminCategory, 
  createAdminCategory, 
  updateAdminCategory,
  reorderAdminCategories
} from '@/services/categories';
import { Plus, X, FolderTree, Sparkles } from 'lucide-react';

export default function AdminCategoriesPage() {
  const { user } = useAuth();
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isReordering, setIsReordering] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.location.replace('/admin');
    }
  }, []);

  if (true) return null;

  const fetchCategories = async () => {
    try {
      const data = await getAdminCategories(user);
      setCategories(data || []);
    } catch (e) {
      toast.error('Error al cargar categorías');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [user]);

  const handleDelete = async (id) => {
    if (!confirm('¿Estás seguro de que deseas eliminar esta categoría?')) return;
    try {
      await deleteAdminCategory(id, user);
      toast.success('Categoría eliminada con éxito');
      fetchCategories();
    } catch (e) {
      toast.error('Error al eliminar categoría');
    }
  };

  const handleSave = async (formData) => {
    setIsSaving(true);
    try {
      if (editingCategory?.id) {
        await updateAdminCategory(editingCategory.id, formData, user);
        toast.success('Imagen y datos de la categoría actualizados');
      } else {
        await createAdminCategory(formData, user);
        toast.success('Categoría creada con éxito');
      }
      setShowForm(false);
      setEditingCategory(null);
      fetchCategories();
    } catch (e) {
      toast.error('Error al guardar la categoría');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReorder = async (newOrderedCategories) => {
    if (!Array.isArray(newOrderedCategories) || newOrderedCategories.length === 0) return;
    
    // Asignación de índices 0, 1, 2, ...
    const reorderedWithIndices = newOrderedCategories.map((cat, idx) => ({
      ...cat,
      order: idx,
    }));

    // Actualización optimista inmediata
    setCategories(reorderedWithIndices);
    setIsReordering(true);

    try {
      await reorderAdminCategories(reorderedWithIndices, user);
      toast.success('Orden de categorías guardado en la web (0, 1, 2...)', {
        id: 'category-order-toast',
        duration: 2000,
      });
    } catch (err) {
      console.error('Error al guardar orden de categorías:', err);
      toast.error('No se pudo guardar el nuevo orden');
      fetchCategories(); // revertir en caso de fallo
    } finally {
      setIsReordering(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEdit = (cat) => {
    setEditingCategory(cat);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingCategory(null);
  };

  if (isLoading) return <LoadingState />;

  // MODO EDICIÓN / CREACIÓN: Solo se muestra el formulario del editor con opción de cancelar
  if (showForm) {
    return (
      <div className="space-y-6 pb-12 max-w-4xl mx-auto animate-fade-in">
        {/* Cabecera del Editor */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel px-5 py-4">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <FolderTree className="w-5 h-5 text-slate-700" />
              <span>{editingCategory ? `Editar Categoría: ${editingCategory.name}` : "Crear Nueva Categoría"}</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {editingCategory
                ? "Modifica el nombre, descripción, orden, visibilidad e imagen de portada de la colección"
                : "Configura los datos y fotografía de portada para una nueva sección del catálogo"}
            </p>
          </div>
        </div>

        {/* Contenedor del Formulario */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-4 sm:p-6">
            <CategoryForm
              category={editingCategory}
              onSubmit={handleSave}
              onCancel={handleCloseForm}
              isLoading={isSaving}
            />
          </div>
        </div>
      </div>
    );
  }

  // MODO LISTA: Se muestra la tabla completa de categorías
  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* Cabecera Principal */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Categorías
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-white/80 text-slate-700 text-xs font-semibold border border-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
            {categories.length}
          </span>
          <AdminInfoButton
            title="Categorías y Colecciones"
            subtitle="Gestiona la estructura de catálogo, orden en la tienda, slugs y fotografía principal."
            items={[
              { label: "Total categorías", value: String(categories.length) },
              { label: "Reordenar", value: "Arrastra para fijar el orden exacto" },
            ]}
            align="left"
            ariaLabel="Ver información de categorías"
          />
        </div>

        <button
          onClick={handleOpenCreate}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900/95 hover:bg-slate-800 rounded-full transition-all shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] active:scale-[0.98] cursor-pointer corux-tactile"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Nueva Categoría</span>
        </button>
      </div>

      {/* Tabla de Categorías con soporte de preview de imagen y reordenación drag & drop */}
      <CategoryTable
        categories={categories}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
        onReorder={handleReorder}
        isReordering={isReordering}
      />
    </div>
  );
}
