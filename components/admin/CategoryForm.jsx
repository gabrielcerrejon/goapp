"use client";

import { useState, useRef } from "react";
import { slugify } from "@/lib/utils/slugify";
import { 
  Upload, 
  Image as ImageIcon, 
  Trash2, 
  Link as LinkIcon, 
  Sparkles, 
  Check, 
  RefreshCw 
} from "lucide-react";
import { optimizeImage, processAndUploadBackgroundImage } from "@/lib/utils/imageOptimizer";


export default function CategoryForm({ category, onSubmit, isLoading, onCancel }) {
  const [formData, setFormData] = useState({
    name: category?.name || "",
    slug: category?.slug || "",
    description: category?.description || "",
    image: category?.image || "",
    active: category?.active ?? true,
    order: category?.order ?? 0,
  });

  const [inputUrl, setInputUrl] = useState(category?.image || "");
  const [imageTab, setImageTab] = useState("upload"); // 'upload' | 'url' | 'presets'
  const fileInputRef = useRef(null);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => {
      const newData = {
        ...prev,
        [name]: type === "checkbox" ? checked : type === "number" ? Number(value) : value,
      };
      if (name === "name" && !category) {
        newData.slug = slugify(value);
      }
      return newData;
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Por favor, selecciona un archivo de imagen válido.");
      return;
    }

    if (file.type === "image/gif" || file.name?.toLowerCase().endsWith(".gif")) {
      if (file.size > 5 * 1024 * 1024) {
        alert("El archivo GIF excede el límite máximo de 5 MB.");
        return;
      }

      try {
        const uploadedGif = await processAndUploadBackgroundImage(
          file,
          null,
          formData.image,
          "categories"
        );
        if (uploadedGif?.url) {
          setFormData((prev) => ({ ...prev, image: uploadedGif.url }));
          setInputUrl(uploadedGif.url);
          return;
        }
      } catch (uploadErr) {
        console.warn("Error subiendo GIF de categoría a Firebase Storage:", uploadErr);
      }
      return;
    }

    try {
      const optimized = await optimizeImage(file, {
        maxWidth: 1200,
        maxHeight: 1200,
        quality: 0.82,
        folder: "categories",
        slug: formData.slug || formData.name || "categoria",
        previousUrl: formData.image,
      });
      const finalUrl = optimized.url || optimized.dataUrl;
      setFormData((prev) => ({ ...prev, image: finalUrl }));
      setInputUrl(finalUrl);
    } catch (err) {
      console.error("Error optimizando imagen de categoría:", err);
    }
  };

  const handleApplyUrl = () => {
    if (!inputUrl.trim()) return;
    setFormData((prev) => ({ ...prev, image: inputUrl.trim() }));
  };

  const handleRemoveImage = () => {
    setFormData((prev) => ({ ...prev, image: "" }));
    setInputUrl("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(formData);
      }}
      className="space-y-6"
    >
      {/* SECCIÓN 1: IMAGEN DE LA CATEGORÍA */}
      <div className="p-1.5 bg-white/55 backdrop-blur-xl rounded-2xl border border-white/80 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)]">
        <div className="p-5 bg-white/75 rounded-xl border border-white/90">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/50">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 tracking-tight flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-slate-600" />
                Imagen de la Categoría
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Esta imagen se mostrará en el catálogo, en la cabecera de la sección y en la portada
              </p>
            </div>
            {formData.image && (
              <button
                type="button"
                onClick={handleRemoveImage}
                className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 font-semibold px-3 py-1 rounded-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Quitar imagen
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mt-4 items-start">
            {/* Vista Previa de la Imagen */}
            <div className="md:col-span-4 flex flex-col items-center">
              <div className="relative w-full aspect-4/3 max-w-[260px] rounded-xl overflow-hidden border border-white/90 bg-white/60 shadow-[0_4px_14px_rgba(15,23,42,0.06)] group flex items-center justify-center">
                {formData.image ? (
                  <>
                    <img
                      src={formData.image}
                      alt={formData.name || "Categoría"}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2.5">
                      <span className="text-[10px] font-semibold text-white bg-black/60 px-2 py-0.5 rounded-md backdrop-blur-xs">
                        Vista previa en tienda
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-4 text-slate-400">
                    <ImageIcon className="w-10 h-10 mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                    <p className="text-xs font-medium">Sin imagen asignada</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Sube una foto o pega una URL</p>
                  </div>
                )}
              </div>
            </div>

            {/* Métodos para cambiar la imagen */}
            <div className="md:col-span-8 space-y-4">
              {/* Pestañas de método */}
              <div className="liquid-glass-pill-bar flex flex-wrap sm:inline-flex p-1 text-xs gap-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setImageTab("upload")}
                  className={`flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 rounded-full font-semibold transition-all flex items-center justify-center gap-1.5 ${
                    imageTab === "upload"
                      ? "bg-white text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.08)]"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Subir desde equipo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageTab("url")}
                  className={`flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 rounded-full font-semibold transition-all flex items-center justify-center gap-1.5 ${
                    imageTab === "url"
                      ? "bg-white text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.08)]"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>URL externa</span>
                </button>
              </div>

              {/* Pestaña: Subir archivo */}
              {imageTab === "upload" && (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="category-image-file"
                  />
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300/80 hover:border-slate-900 rounded-xl p-5 text-center cursor-pointer bg-white/50 hover:bg-white/80 transition-colors"
                  >
                    <Upload className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                    <p className="text-xs font-semibold text-slate-800">
                      Haz clic para seleccionar una imagen
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Soporta JPG, PNG, WebP, AVIF o GIF animado (máx. 5 MB)
                    </p>
                  </div>
                </div>
              )}

              {/* Pestaña: URL externa */}
              {imageTab === "url" && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Enlace directo de la imagen (HTTP / HTTPS)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      placeholder="https://... o /uploads/categoria.webp"
                      value={inputUrl}
                      onChange={(e) => setInputUrl(e.target.value)}
                      className="flex-1 rounded-xl border border-white/90 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none bg-white/80"
                    />
                    <button
                      type="button"
                      onClick={handleApplyUrl}
                      className="px-4 py-2 bg-slate-900/95 text-white rounded-full text-xs font-semibold hover:bg-slate-800 transition shadow-[0_4px_12px_rgba(15,23,42,0.2)]"
                    >
                      Aplicar URL
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECCIÓN 2: DATOS BÁSICOS DE LA CATEGORÍA */}
      <div className="p-1.5 bg-white/55 backdrop-blur-xl rounded-2xl border border-white/80 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.9)]">
        <div className="p-5 bg-white/75 rounded-xl border border-white/90 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                Nombre de la Categoría
              </label>
              <input
                required
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="ej: Nombre de la categoría"
                className="w-full rounded-xl border border-white/90 bg-white/80 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                Enlace URL (Slug)
              </label>
              <input
                required
                type="text"
                name="slug"
                value={formData.slug}
                onChange={handleChange}
                placeholder="ej: mujer"
                className="w-full rounded-xl border border-white/90 bg-white/80 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
              Descripción
            </label>
            <textarea
              name="description"
              rows="2"
              value={formData.description}
              onChange={handleChange}
              placeholder="Breve reseña sobre esta colección de prendas..."
              className="w-full rounded-xl border border-white/90 bg-white/80 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-2 border-t border-slate-200/50">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                Orden de aparición
              </label>
              <input
                type="number"
                name="order"
                value={formData.order}
                onChange={handleChange}
                className="w-28 rounded-xl border border-white/90 bg-white/80 px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 sm:justify-end">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="active"
                  checked={formData.active}
                  onChange={handleChange}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span className="text-xs font-medium text-slate-800">
                  Visible en catálogo y tienda
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* BOTONES DE ACCIÓN */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-slate-200/50">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="w-full sm:w-auto px-4 py-2.5 bg-white/80 border border-white/90 text-slate-700 hover:bg-white hover:text-slate-900 rounded-full text-xs font-semibold tracking-tight transition shadow-[0_2px_6px_rgba(15,23,42,0.04)] disabled:opacity-50 text-center"
          >
            Cancelar
          </button>
        )}
        <button
          disabled={isLoading}
          type="submit"
          className="w-full sm:w-auto px-5 py-2.5 bg-slate-900/95 text-white rounded-full text-xs font-bold tracking-tight hover:bg-slate-800 disabled:opacity-50 transition shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] flex items-center justify-center gap-2"
        >
          {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
          <span>{isLoading ? "Guardando..." : category ? "Actualizar Categoría" : "Guardar Categoría"}</span>
        </button>
      </div>
    </form>
  );
}
