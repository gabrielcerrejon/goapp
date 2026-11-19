"use client";
import { useState } from "react";

export default function PromotionForm({ promotion, onSubmit, isLoading }) {
  const [formData, setFormData] = useState({
    title: promotion?.title || "",
    subtitle: promotion?.subtitle || "",
    description: promotion?.description || "",
    image: promotion?.image || "",
    ctaText: promotion?.ctaText || "",
    ctaUrl: promotion?.ctaUrl || "",
    active: promotion?.active ?? true,
    order: promotion?.order || 0,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : type === 'number' ? Number(value) : value }));
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(formData); }} className="space-y-6 bg-white p-4 sm:p-6 rounded-2xl sm:rounded-lg border border-gray-200">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Título</label>
          <input required type="text" name="title" value={formData.title} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Subtítulo</label>
          <input type="text" name="subtitle" value={formData.subtitle} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
        </div>
      </div>
      
      <div>
        <label className="block text-sm font-medium text-gray-700">Descripción</label>
        <textarea name="description" rows="3" value={formData.description} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Texto del Botón (CTA)</label>
          <input type="text" name="ctaText" value={formData.ctaText} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Enlace del Botón (URL)</label>
          <input type="text" name="ctaUrl" value={formData.ctaUrl} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">URL de Imagen</label>
          <input type="text" name="image" value={formData.image} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Orden de aparición</label>
          <input type="number" name="order" value={formData.order} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900" />
        </div>
      </div>

      <label className="flex items-center">
        <input type="checkbox" name="active" checked={formData.active} onChange={handleChange} className="h-4 w-4 rounded border-gray-300 text-gray-900" />
        <span className="ml-2 text-sm text-gray-900">Activo</span>
      </label>

      <button disabled={isLoading} type="submit" className="w-full sm:w-auto px-6 py-3 sm:py-2 bg-gray-900 text-white rounded-xl sm:rounded-md text-sm font-medium hover:bg-black disabled:opacity-50 transition-colors">
        {isLoading ? 'Guardando...' : 'Guardar Promoción'}
      </button>
    </form>
  );
}
