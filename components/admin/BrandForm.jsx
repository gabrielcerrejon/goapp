"use client";

import React, { useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { slugify } from "@/lib/utils/slugify";
import BrandLogo from "@/components/brand/BrandLogos";
import { optimizeImage } from "@/lib/utils/imageOptimizer";
import { BRAND_PHOTO_PRESETS, getBrandHeroImage } from "@/services/brandBackgrounds";
import { BRAND_CATEGORY_LIST } from "@/data/brands";
import { 
  Upload, 
  Image as ImageIcon, 
  Trash2, 
  Scissors, 
  Layers, 
  Sparkles, 
  Check, 
  Loader2,
  RefreshCw,
  Info,
  Flame,
  Palette,
  LayoutGrid
} from "lucide-react";
import toast from "react-hot-toast";

const PRESET_CAROUSEL_COLORS = [
  { label: "Gris Estándar", hex: "#9ca3af" },
  { label: "Gris Oscuro", hex: "#4b5563" },
  { label: "Blanco", hex: "#ffffff" },
  { label: "Negro", hex: "#111111" },
  { label: "Naranja Noxa", hex: "#FF5E00" },
  { label: "Azul Deportivo", hex: "#0088FF" },
  { label: "Rojo Carmesí", hex: "#E11D48" },
  { label: "Verde Esmeralda", hex: "#10B981" },
];

const PRESET_GLOW_COLORS = [
  { label: "Naranja Fuego", hex: "#FF5E00" },
  { label: "Naranja Neón", hex: "#FF5500" },
  { label: "Azul Eléctrico", hex: "#0088FF" },
  { label: "Rojo Escarlata", hex: "#EF4444" },
  { label: "Rojo Carmesí", hex: "#E11D48" },
  { label: "Verde Neón", hex: "#10B981" },
  { label: "Violeta Tech", hex: "#8B5CF6" },
  { label: "Ámbar Dorado", hex: "#FFC000" },
  { label: "Blanco Puro", hex: "#FFFFFF" },
];

export default function BrandForm({
  brand,
  onSubmit,
  onCancel,
  isLoading = false,
}) {
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    name: brand?.name || "",
    slug: brand?.slug || "",
    description: brand?.description || "",
    tagline: brand?.tagline || "",
    category: brand?.category || "Líderes Mundiales",
    origin: brand?.origin || "",
    founded: brand?.founded || "",
    tagsText: Array.isArray(brand?.tags) ? brand.tags.join(", ") : "",
    orderType: brand?.orderType === "custom" || brand?.isCustomOnly ? "custom" : "generic",
    heroImage: brand?.heroImage || "",
    logoCarrusel: brand?.logoCarrusel || "",
    carouselColor: brand?.carouselColor || (brand?.slug === "noxa" ? "#FF5E00" : "#9ca3af"),
    glowColor: brand?.glowColor || brand?.colors?.accent || "#FF5E00",
    active: brand?.active !== false,
    order: typeof brand?.order === "number" ? brand.order : 0,
  });

  const [bgTab, setBgTab] = useState("upload"); // 'upload' | 'url' | 'presets'
  const [logoTab, setLogoTab] = useState("upload"); // 'upload' | 'url'
  const [isOptimizingBg, setIsOptimizingBg] = useState(false);
  const [isOptimizingLogo, setIsOptimizingLogo] = useState(false);
  const [isHoverTest, setIsHoverTest] = useState(false);

  const bgFileInputRef = useRef(null);
  const logoFileInputRef = useRef(null);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => {
      const val = type === "checkbox" ? checked : value;
      const updated = { ...prev, [name]: val };
      if (name === "name" && !brand) {
        updated.slug = slugify(value);
      }
      return updated;
    });
  };

  const handleUploadBg = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/") && !file.name?.toLowerCase().endsWith(".svg")) {
      toast.error("Por favor, selecciona un archivo de imagen válido.");
      return;
    }

    setIsOptimizingBg(true);
    try {
      const optimized = await optimizeImage(file, {
        maxWidth: 1920,
        maxHeight: 1080,
        quality: 0.82,
        folder: "brands",
        user,
        slug: formData.slug || formData.name || "marca-fondo",
        previousUrl: formData.heroImage,
      });
      setFormData((prev) => ({ ...prev, heroImage: optimized.url || optimized.dataUrl }));
      toast.success("Foto de fondo optimizada y subida correctamente");
    } catch (err) {
      console.error("Error optimizando imagen de fondo:", err);
      toast.error("Error al procesar la imagen");
    } finally {
      setIsOptimizingBg(false);
      if (bgFileInputRef.current) {
        bgFileInputRef.current.value = "";
      }
    }
  };

  const handleUploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/") && !file.name?.toLowerCase().endsWith(".svg")) {
      toast.error("Por favor, selecciona una imagen para el logotipo (PNG transparente o SVG).");
      return;
    }

    setIsOptimizingLogo(true);
    try {
      const isSvg = file.type === "image/svg+xml" || file.name?.toLowerCase().endsWith(".svg");
      const optimized = await optimizeImage(file, {
        maxWidth: 800,
        maxHeight: 400,
        quality: 0.95,
        format: isSvg ? "svg" : "image/png",
        folder: "brands",
        user,
        slug: `${formData.slug || formData.name || "marca"}-logo`,
        previousUrl: formData.logoCarrusel,
      });
      setFormData((prev) => ({ ...prev, logoCarrusel: optimized.url || optimized.dataUrl }));
      toast.success("Logotipo para carrusel listo");
    } catch (err) {
      console.error("Error optimizando logotipo:", err);
      toast.error("Error al procesar el logotipo");
    } finally {
      setIsOptimizingLogo(false);
      if (logoFileInputRef.current) {
        logoFileInputRef.current.value = "";
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error("El nombre de la marca es obligatorio.");
      return;
    }

    if (!formData.description.trim()) {
      toast.error("Añade una descripción para la marca.");
      return;
    }

    const cleanSlug = (formData.slug.trim() || slugify(formData.name)).toLowerCase();

    const tagsArray = formData.tagsText
      ? formData.tagsText.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

    const submission = {
      ...formData,
      slug: cleanSlug,
      tags: tagsArray,
      isCustomOnly: formData.orderType === "custom",
    };

    onSubmit(submission);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 animate-fade-in">
      {/* 1. DATOS BÁSICOS & IDENTIFICACIÓN */}
      <div className="space-y-4">
        <div className="border-b border-neutral-200/80 pb-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#FF5E00]" />
            <span>Identidad y Descripción de la Firma</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Configura los datos editoriales, nombres y categoría que verán los clientes en la tienda.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
              Nombre de la Marca <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="name"
              required
              value={formData.name}
              onChange={handleChange}
              placeholder="Ej: Nike, Adidas, NOXA..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
              Slug / Identificador URL <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="slug"
              required
              value={formData.slug}
              onChange={handleChange}
              placeholder="ej: nike, noxa"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm font-mono focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
            Descripción Editorial de la Marca <span className="text-red-500">*</span>
          </label>
          <textarea
            name="description"
            required
            rows={3}
            value={formData.description}
            onChange={handleChange}
            placeholder="Describe el legado, la propuesta de estilo o el tipo de prendas de esta firma..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm focus:border-[#FF5E00] focus:ring-1 focus:ring-[#FF5E00] outline-none leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
              Lema / Tagline
            </label>
            <input
              type="text"
              name="tagline"
              value={formData.tagline}
              onChange={handleChange}
              placeholder="Ej: Tecnología atlética y cultura urbana"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-xs focus:border-[#FF5E00] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
              Origen (Ciudad y País)
            </label>
            <input
              type="text"
              name="origin"
              value={formData.origin}
              onChange={handleChange}
              placeholder="Ej: Beaverton, Oregón (EE. UU.)"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-xs focus:border-[#FF5E00] outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
              Año de Fundación
            </label>
            <input
              type="text"
              name="founded"
              value={formData.founded}
              onChange={handleChange}
              placeholder="Ej: 1964"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-xs font-mono focus:border-[#FF5E00] outline-none"
            />
          </div>
        </div>

        {/* LISTA / CATEGORÍA EN LA WEB */}
        <div className="pt-2 border-t border-neutral-100">
          <label className="block text-xs font-bold text-neutral-800 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <LayoutGrid className="w-3.5 h-3.5 text-[#FF5E00]" />
            <span>Lista / Categoría en la Tienda <span className="text-red-500">*</span></span>
          </label>
          <p className="text-[11px] text-neutral-500 mb-2.5">
            Selecciona en cuál de las 5 listas de marcas aparecerá clasificada esta firma en la tienda:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {BRAND_CATEGORY_LIST.map((cat) => {
              const isSelected = formData.category === cat.name;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, category: cat.name }))}
                  className={`flex flex-col text-left p-3 rounded-xl border transition-all ${
                    isSelected
                      ? "border-[#FF5E00] bg-[#FF5E00]/10 text-neutral-900 ring-1 ring-[#FF5E00] shadow-xs"
                      : "border-neutral-200 bg-white hover:border-neutral-300 text-neutral-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900">{cat.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#FF5E00]" />}
                  </div>
                  <span className="text-[10px] text-neutral-500 mt-1">{cat.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. TIPO DE MARCA: BAJO PEDIDO VS GENÉRICA */}
      <div className="space-y-4 p-5 rounded-2xl bg-neutral-50/80 border border-neutral-200/90 shadow-2xs">
        <div>
          <label className="text-xs font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-2">
            <Scissors className="w-4 h-4 text-[#FF5E00]" />
            <span>Modalidad Operativa: ¿Marca Bajo Pedido o Genérica?</span>
          </label>
          <p className="text-xs text-neutral-500 mt-0.5">
            Define cómo se gestionan los pedidos y el stock de las prendas asociadas a esta marca.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Opción 1: Bajo Pedido */}
          <button
            type="button"
            onClick={() => setFormData((prev) => ({ ...prev, orderType: "custom" }))}
            className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
              formData.orderType === "custom"
                ? "bg-amber-50/90 border-[#FF5E00] ring-2 ring-[#FF5E00]/30 shadow-xs"
                : "bg-white border-neutral-200 hover:border-neutral-300 text-neutral-700"
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                formData.orderType === "custom" ? "border-[#FF5E00] bg-[#FF5E00] text-white" : "border-neutral-300"
              }`}
            >
              {formData.orderType === "custom" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                <span>✂️ Marca Bajo Pedido</span>
                <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-[#FF5E00]/15 text-[#FF5E00]">
                  Atelier / Encargo
                </span>
              </div>
              <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed">
                <strong>Todas sus prendas se piden bajo encargo exclusivo.</strong> Al crear productos para esta marca, no se exigirá stock físico por talla.
              </p>
            </div>
          </button>

          {/* Opción 2: Genérica */}
          <button
            type="button"
            onClick={() => setFormData((prev) => ({ ...prev, orderType: "generic" }))}
            className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3.5 cursor-pointer ${
              formData.orderType === "generic"
                ? "bg-sky-50/80 border-sky-600 ring-2 ring-sky-500/20 shadow-xs"
                : "bg-white border-neutral-200 hover:border-neutral-300 text-neutral-700"
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                formData.orderType === "generic" ? "border-sky-600 bg-sky-600 text-white" : "border-neutral-300"
              }`}
            >
              {formData.orderType === "generic" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                <span>📦 Marca Genérica</span>
                <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-neutral-200 text-neutral-700">
                  Mixta
                </span>
              </div>
              <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed">
                <strong>Puede tener tanto prendas usuales con stock en almacén como prendas bajo pedido.</strong> El creador del producto decide individualmente.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* 3. LOGOTIPO Y PERSONALIZACIÓN DEL CARRUSEL (logocarrusel, color y brillo) */}
      <div className="space-y-5 p-5 rounded-2xl bg-white border border-neutral-200 shadow-2xs">
        <div className="border-b border-neutral-200/80 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF5E00]" />
              <span>Configuración del Carrusel de Marcas (Brand Marquee)</span>
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Sube el &quot;logocarrusel&quot;, define el color en reposo y el color del brillo neón al tocar.
            </p>
          </div>

          {/* Test interactivo en vivo */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onMouseEnter={() => setIsHoverTest(true)}
              onMouseLeave={() => setIsHoverTest(false)}
              onClick={() => setIsHoverTest(!isHoverTest)}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                isHoverTest 
                  ? "bg-[#FF5E00] text-black shadow-md" 
                  : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isHoverTest ? "Brillo Activado" : "Probar Brillo"}</span>
            </button>
          </div>
        </div>

        {/* Previsualización en Tiempo Real del Carrusel */}
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div 
              className="w-28 h-14 rounded-xl bg-neutral-900/90 border border-white/10 flex items-center justify-center p-2 relative transition-all duration-300"
              style={{
                filter: isHoverTest 
                  ? `drop-shadow(0 0 10px ${formData.glowColor}) drop-shadow(0 0 20px ${formData.glowColor}80)` 
                  : "none",
                borderColor: isHoverTest ? formData.glowColor : "rgba(255,255,255,0.1)",
              }}
            >
              <BrandLogo 
                slug={formData.slug} 
                name={formData.name}
                logoCarrusel={formData.logoCarrusel}
                className="max-h-full max-w-full object-contain transition-colors duration-300"
                colorMode="currentColor"
                color={isHoverTest ? formData.glowColor : formData.carouselColor}
                style={{
                  color: isHoverTest ? formData.glowColor : formData.carouselColor,
                }}
              />
            </div>

            <div className="space-y-0.5">
              <span 
                className="text-xs font-mono font-bold uppercase tracking-wider block transition-colors duration-300"
                style={{
                  color: isHoverTest ? formData.glowColor : formData.carouselColor,
                  textShadow: isHoverTest ? `0 0 8px ${formData.glowColor}` : "none",
                }}
              >
                ● {formData.name || "Nombre de Marca"}
              </span>
              <p className="text-[11px] font-mono text-neutral-400">
                {isHoverTest ? "Estado Tocado / Hover (Brillando)" : "Estado en Reposo (Color Carrusel)"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="text-right">
              <span className="text-[10px] text-neutral-400 block uppercase">Reposo</span>
              <span className="font-bold text-white">{formData.carouselColor}</span>
            </div>
            <div className="w-px h-6 bg-white/20" />
            <div className="text-right">
              <span className="text-[10px] text-neutral-400 block uppercase">Brillo</span>
              <span className="font-bold text-[#FF5E00]">{formData.glowColor}</span>
            </div>
          </div>
        </div>

        {/* Subida del Logo Carrusel */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-neutral-800 uppercase tracking-wider">
              1. Archivo / Imagen &quot;logocarrusel&quot;
            </label>
            <div className="flex gap-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLogoTab("upload")}
                className={`px-2.5 py-1 rounded-lg transition ${
                  logoTab === "upload" ? "bg-neutral-900 text-white font-bold" : "text-neutral-500 hover:bg-neutral-100"
                }`}
              >
                Subir Archivo
              </button>
              <button
                type="button"
                onClick={() => setLogoTab("url")}
                className={`px-2.5 py-1 rounded-lg transition ${
                  logoTab === "url" ? "bg-neutral-900 text-white font-bold" : "text-neutral-500 hover:bg-neutral-100"
                }`}
              >
                URL Directa
              </button>
            </div>
          </div>

          {logoTab === "upload" ? (
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <label className="flex-1 w-full cursor-pointer p-4 border-2 border-dashed border-neutral-300 hover:border-[#FF5E00] rounded-xl bg-neutral-50 text-center transition flex flex-col items-center justify-center">
                <Upload className="w-5 h-5 text-neutral-500 mb-1" />
                <span className="text-xs font-bold text-neutral-800">
                  {isOptimizingLogo ? "Optimizando imagen..." : "Haz clic para subir logocarrusel (PNG transparente / SVG)"}
                </span>
                <span className="text-[11px] text-neutral-400 mt-0.5">
                  Recomendado: fondo transparente para aplicar el brillo neón limpiamente
                </span>
                <input
                  ref={logoFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLogo}
                  className="hidden"
                />
              </label>

              {formData.logoCarrusel && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, logoCarrusel: "" }))}
                  className="px-3 py-2 text-xs text-red-600 hover:bg-red-50 rounded-xl border border-red-200 transition font-semibold"
                >
                  Usar SVG por defecto
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                type="text"
                name="logoCarrusel"
                value={formData.logoCarrusel}
                onChange={handleChange}
                placeholder="https://... o /brand/mi-logo.png"
                className="flex-1 px-3.5 py-2 text-xs font-mono rounded-xl border border-neutral-300 focus:border-[#FF5E00] outline-none"
              />
              {formData.logoCarrusel && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, logoCarrusel: "" }))}
                  className="px-3 py-2 text-xs text-neutral-500 hover:bg-neutral-100 rounded-xl border border-neutral-200 transition"
                >
                  Limpiar
                </button>
              )}
            </div>
          )}
        </div>

        {/* Selectores de Color: Color del Carrusel + Color del Brillo */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-neutral-100">
          {/* Color en Reposo */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-neutral-800 uppercase tracking-wider flex items-center justify-between">
              <span>2. Color de la Marca en Carrusel (Reposo)</span>
              <span className="font-mono text-neutral-400">{formData.carouselColor}</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                name="carouselColor"
                value={formData.carouselColor}
                onChange={handleChange}
                className="w-10 h-10 rounded-xl border border-neutral-300 cursor-pointer p-0.5 shrink-0"
              />
              <input
                type="text"
                name="carouselColor"
                value={formData.carouselColor}
                onChange={handleChange}
                className="flex-1 px-3 py-2 rounded-xl border border-neutral-300 text-xs font-mono focus:border-[#FF5E00] outline-none"
                placeholder="#9ca3af"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_CAROUSEL_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, carouselColor: c.hex }))}
                  className="px-2 py-1 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-[10px] font-mono flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.hex }} />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Color del Brillo */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-neutral-800 uppercase tracking-wider flex items-center justify-between">
              <span>3. Color del Brillo Neón (Al Tocar / Hover)</span>
              <span className="font-mono text-[#FF5E00] font-bold">{formData.glowColor}</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                name="glowColor"
                value={formData.glowColor}
                onChange={handleChange}
                className="w-10 h-10 rounded-xl border border-neutral-300 cursor-pointer p-0.5 shrink-0"
              />
              <input
                type="text"
                name="glowColor"
                value={formData.glowColor}
                onChange={handleChange}
                className="flex-1 px-3 py-2 rounded-xl border border-neutral-300 text-xs font-mono focus:border-[#FF5E00] outline-none"
                placeholder="#FF5500"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PRESET_GLOW_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, glowColor: c.hex }))}
                  className="px-2 py-1 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-[10px] font-mono flex items-center gap-1.5 cursor-pointer"
                >
                  <span 
                    className="w-2.5 h-2.5 rounded-full shrink-0" 
                    style={{ backgroundColor: c.hex, boxShadow: `0 0 4px ${c.hex}` }} 
                  />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. IMAGEN DE FONDO (HERO IMAGE) */}
      <div className="space-y-4 p-5 rounded-2xl bg-white border border-neutral-200 shadow-2xs">
        <div className="border-b border-neutral-200/80 pb-2 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600" />
              <span>Fotografía de Fondo Editorial (Hero Image)</span>
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Fotografía de gran formato que se visualiza en la ficha y mural de la marca.
            </p>
          </div>

          <div className="flex gap-1 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setBgTab("upload")}
              className={`px-2.5 py-1 rounded-lg transition ${
                bgTab === "upload" ? "bg-neutral-900 text-white font-bold" : "text-neutral-500 hover:bg-neutral-100"
              }`}
            >
              Subir Foto
            </button>
            <button
              type="button"
              onClick={() => setBgTab("presets")}
              className={`px-2.5 py-1 rounded-lg transition ${
                bgTab === "presets" ? "bg-neutral-900 text-white font-bold" : "text-neutral-500 hover:bg-neutral-100"
              }`}
            >
              Presets
            </button>
            <button
              type="button"
              onClick={() => setBgTab("url")}
              className={`px-2.5 py-1 rounded-lg transition ${
                bgTab === "url" ? "bg-neutral-900 text-white font-bold" : "text-neutral-500 hover:bg-neutral-100"
              }`}
            >
              URL
            </button>
          </div>
        </div>

        {/* Previsualización del fondo */}
        {formData.heroImage && (
          <div className="relative h-40 sm:h-52 rounded-xl overflow-hidden border border-neutral-200 bg-neutral-950 group">
            <img 
              src={formData.heroImage} 
              alt="Fondo de marca" 
              className="w-full h-full object-cover object-center filter brightness-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-4">
              <div className="text-white">
                <span className="text-[11px] font-mono text-[#FF5E00] uppercase font-bold block">
                  {formData.name || "Marca"} • Fondo Editorial
                </span>
                <span className="text-xs opacity-80 truncate block max-w-md">
                  {formData.tagline || formData.description}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Selector según pestaña */}
        {bgTab === "upload" && (
          <label className="cursor-pointer p-5 border-2 border-dashed border-neutral-300 hover:border-[#FF5E00] rounded-xl bg-neutral-50 text-center transition flex flex-col items-center justify-center">
            <Upload className="w-5 h-5 text-neutral-500 mb-1" />
            <span className="text-xs font-bold text-neutral-800">
              {isOptimizingBg ? "Optimizando fotografía a WebP..." : "Subir nueva foto de fondo desde este dispositivo"}
            </span>
            <span className="text-[11px] text-neutral-400 mt-0.5">
              JPG, PNG o WebP. Se optimizará automáticamente a alta resolución.
            </span>
            <input
              ref={bgFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadBg}
              className="hidden"
            />
          </label>
        )}

        {bgTab === "presets" && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {BRAND_PHOTO_PRESETS.map((p) => (
              <button
                key={p.url}
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, heroImage: p.url }))}
                className={`p-2 rounded-xl border text-left transition flex flex-col gap-1.5 cursor-pointer ${
                  formData.heroImage === p.url
                    ? "border-[#FF5E00] ring-2 ring-[#FF5E00]/20 bg-[#FF5E00]/5 font-bold"
                    : "border-neutral-200 hover:border-neutral-300 bg-neutral-50"
                }`}
              >
                <div className="h-16 rounded-lg overflow-hidden bg-neutral-900 border border-neutral-200">
                  <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
                </div>
                <span className="text-[10px] text-neutral-700 truncate block">{p.label}</span>
              </button>
            ))}
          </div>
        )}

        {bgTab === "url" && (
          <input
            type="text"
            name="heroImage"
            value={formData.heroImage}
            onChange={handleChange}
            placeholder="https://... o /uploads/foto.webp"
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-xs font-mono focus:border-[#FF5E00] outline-none"
          />
        )}
      </div>

      {/* 5. TAGS & VISIBILIDAD */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-neutral-700 uppercase tracking-wider mb-1">
            Etiquetas / Tags (Separadas por comas)
          </label>
          <input
            type="text"
            name="tagsText"
            value={formData.tagsText}
            onChange={handleChange}
            placeholder="Streetwear, Air Tech, Sudaderas, Zapatillas"
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-xs focus:border-[#FF5E00] outline-none"
          />
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
          <div>
            <span className="text-xs font-bold text-neutral-800 block">Visibilidad en la Tienda</span>
            <span className="text-[11px] text-neutral-500">Muestra u oculta esta firma del carrusel y catálogo</span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              name="active"
              checked={formData.active}
              onChange={handleChange}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
          </label>
        </div>
      </div>

      {/* 6. BOTONES DE ACCIÓN */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-200">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoading}
          className="px-5 py-2.5 text-xs font-bold text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isLoading || isOptimizingBg || isOptimizingLogo}
          className="px-6 py-2.5 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 rounded-xl transition shadow-xs flex items-center gap-2 cursor-pointer"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Guardando marca...</span>
            </>
          ) : (
            <>
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{brand ? "Guardar Cambios" : "Crear Marca"}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
