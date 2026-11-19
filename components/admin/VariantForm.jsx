"use client";
import { useState } from "react";
import OptionsGenerator from "./OptionsGenerator";

const COLOR_PALETTE = [
  { name: "Negro", hex: "#111827", code: "negro" },
  { name: "Blanco", hex: "#FFFFFF", code: "blanco", border: true },
  { name: "Gris", hex: "#9CA3AF", code: "gris" },
  { name: "Gris Marengo", hex: "#4B5563", code: "gris-marengo" },
  { name: "Azul Marino", hex: "#1E3A8A", code: "azul-marino" },
  { name: "Azul Real", hex: "#2563EB", code: "azul-real" },
  { name: "Celeste", hex: "#38BDF8", code: "celeste" },
  { name: "Verde Oliva", hex: "#4D7C0F", code: "verde-oliva" },
  { name: "Verde Bosque", hex: "#15803D", code: "verde-bosque" },
  { name: "Verde Menta", hex: "#34D399", code: "verde-menta" },
  { name: "Rojo", hex: "#DC2626", code: "rojo" },
  { name: "Granate", hex: "#881337", code: "granate" },
  { name: "Rosa", hex: "#F472B6", code: "rosa" },
  { name: "Naranja", hex: "#F97316", code: "naranja" },
  { name: "Amarillo", hex: "#EAB308", code: "amarillo" },
  { name: "Beige", hex: "#F5F5DC", code: "beige", border: true },
  { name: "Marrón", hex: "#78350F", code: "marron" },
  { name: "Morado", hex: "#7C3AED", code: "morado" },
  { name: "Lavanda", hex: "#C084FC", code: "lavanda" },
  { name: "Dorado", hex: "#D4AF37", code: "dorado" },
];

export default function VariantForm({ variant, product, variantsCount, onSubmit, isLoading }) {
  const initialOptions = Array.isArray(variant?.options) 
    ? variant.options 
    : variant?.options 
      ? Object.entries(variant.options).map(([k,v]) => ({ name: k, value: v, stock: variant.stock || 0 }))
      : [];

  const hasInitialOptions = initialOptions && initialOptions.length > 0;
  const [stockMode, setStockMode] = useState(hasInitialOptions ? "sizes" : (variant?.stock !== undefined ? "general" : "sizes"));

  const [formData, setFormData] = useState({
    sku: variant?.sku || "",
    price: variant?.price ?? "",
    compareAtPrice: variant?.originalPrice ?? variant?.compareAtPrice ?? "",
    originalPrice: variant?.originalPrice ?? variant?.compareAtPrice ?? "",
    stock: variant?.stock ?? 10,
    active: variant?.active ?? true,
    color: variant?.color || "",
    colorHex: variant?.colorHex || "",
    colorCode: variant?.colorCode || "",
    slug: variant?.slug || "",
    options: initialOptions,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({ 
      ...prev, 
      [name]: type === 'checkbox' ? checked : (type === 'number' && value !== '') ? Number(value) : value 
    }));
  };

  const handleSelectPaletteColor = (item) => {
    const baseSlug = (product?.slug || 'var');
    setFormData(prev => ({
      ...prev,
      color: item.name,
      colorHex: item.hex,
      colorCode: item.code,
      slug: `${baseSlug}-${item.code}`
    }));
  };

  const handleCustomColorChange = (e) => {
    const hex = e.target.value;
    const baseSlug = (product?.slug || 'var');
    const code = hex.replace('#', '').toLowerCase();
    setFormData(prev => {
      const activeColorName = prev.color || `Color #${code.toUpperCase()}`;
      const slugName = prev.color ? prev.color.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : `c-${code}`;
      return {
        ...prev,
        color: activeColorName,
        colorHex: hex,
        colorCode: code,
        slug: `${baseSlug}-${slugName}`
      };
    });
  };

  const handleColorNameChange = (e) => {
    const val = e.target.value;
    const baseSlug = (product?.slug || 'var');
    const code = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    setFormData(prev => ({
      ...prev,
      color: val,
      colorCode: code,
      slug: `${baseSlug}-${code}`
    }));
  };

  const handleOptionsChange = (newOptions) => {
    setFormData(prev => ({ ...prev, options: newOptions }));
  };

  const generateSKU = () => {
    let prefix = 'VAR';
    if (product?.name) {
      prefix = product.name.replace(/[^a-zA-Z0-9]/g, '').substring(0, 4).toUpperCase();
    }
    const count = (variantsCount || 0) + (variant ? 0 : 1);
    const seq = count.toString().padStart(3, '0');
    const rand = Math.random().toString(36).substring(2, 4).toUpperCase();
    const newSku = `${prefix}-${seq}-${rand}`;
    setFormData(prev => ({ ...prev, sku: newSku }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    let finalOptions = [];
    let finalStock = 0;

    if (stockMode === 'sizes') {
      finalOptions = formData.options.filter(opt => opt.name && opt.value);
      finalStock = finalOptions.reduce((sum, opt) => sum + (Number(opt.stock) || 0), 0);
    } else {
      finalOptions = [];
      finalStock = Number(formData.stock) || 0;
    }

    onSubmit({ 
      ...formData, 
      price: formData.price === "" ? 0 : Number(formData.price),
      compareAtPrice: formData.originalPrice !== undefined && formData.originalPrice !== ""
        ? Number(formData.originalPrice)
        : (formData.compareAtPrice === "" ? 0 : Number(formData.compareAtPrice)),
      originalPrice: formData.originalPrice !== undefined && formData.originalPrice !== ""
        ? Number(formData.originalPrice)
        : (formData.compareAtPrice === "" ? 0 : Number(formData.compareAtPrice)),
      options: finalOptions,
      stock: finalStock,
      stockType: stockMode
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 bg-white p-4 sm:p-6 rounded-2xl sm:rounded-lg border border-gray-200">
      
      {/* SELECTOR VISUAL DE COLOR Y SLUG */}
      <div className="bg-gray-50 p-4 rounded-lg border space-y-4">
        <div>
          <label className="block text-sm font-bold text-gray-800">Gama de Colores Visual</label>
          <p className="text-xs text-gray-500 mt-0.5">Elige un color visualmente para asignar su código y generar automáticamente el enlace (slug).</p>
        </div>

        {/* Paleta visual de círculos de color */}
        <div className="flex flex-wrap gap-2 items-center">
          {COLOR_PALETTE.map((item) => {
            const isSelected = formData.colorHex?.toLowerCase() === item.hex.toLowerCase();
            return (
              <button
                type="button"
                key={item.code}
                onClick={() => handleSelectPaletteColor(item)}
                title={`${item.name} (${item.code})`}
                className={`w-6 h-6 rounded-full transition-all relative flex items-center justify-center cursor-pointer ${
                  item.border ? 'border border-gray-300' : ''
                } ${
                  isSelected 
                    ? 'ring-2 ring-offset-1 ring-gray-900 scale-105 shadow-sm' 
                    : 'hover:scale-105 hover:shadow-2xs opacity-90 hover:opacity-100'
                }`}
                style={{ backgroundColor: item.hex }}
              >
                {isSelected && (
                  <svg 
                    className={`w-3 h-3 ${['#FFFFFF', '#F5F5DC', '#EAB308', '#38BDF8', '#34D399', '#C084FC'].includes(item.hex) ? 'text-gray-900' : 'text-white'}`} 
                    fill="none" 
                    viewBox="0 0 24 24" 
                    stroke="currentColor" 
                    strokeWidth={2.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            );
          })}

          {/* Selector de color personalizado */}
          <div className="flex items-center gap-1.5 pl-2 border-l border-gray-300">
            <label className="relative cursor-pointer flex items-center gap-1.5 bg-white border border-gray-300 px-2.5 py-1 rounded-md hover:bg-gray-100 text-xs font-medium text-gray-700 shadow-2xs">
              <input
                type="color"
                value={formData.colorHex || "#000000"}
                onChange={handleCustomColorChange}
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              />
              <span 
                className="w-3.5 h-3.5 rounded-full border border-gray-300 inline-block shadow-2xs" 
                style={{ backgroundColor: formData.colorHex || '#000000' }}
              />
              <span>Personalizado</span>
            </label>
          </div>
        </div>

        {/* Campos de texto resultantes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-200">
          <div>
            <label className="block text-xs font-medium text-gray-700">Nombre del Color / Modelo</label>
            <div className="mt-1 flex items-center gap-2">
              {formData.colorHex && (
                <span 
                  className="w-5 h-5 rounded-full border border-gray-300 flex-shrink-0 shadow-2xs" 
                  style={{ backgroundColor: formData.colorHex }} 
                />
              )}
              <input 
                required 
                type="text" 
                name="color" 
                placeholder="Ej: Azul Marino" 
                value={formData.color} 
                onChange={handleColorNameChange} 
                className="block w-full rounded-md border-gray-300 border px-3 py-1.5 text-sm focus:border-gray-900 focus:outline-none bg-white" 
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Código: <code className="bg-gray-200 px-1 py-0.5 rounded text-gray-800">{formData.colorCode || 'sin-color'}</code>
              {formData.colorHex && <span className="ml-2 font-mono text-gray-500">{formData.colorHex}</span>}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700">Enlace URL resultante (Slug)</label>
            <input 
              readOnly 
              type="text" 
              name="slug" 
              value={formData.slug} 
              className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-1.5 text-sm bg-gray-100 text-gray-600 font-mono cursor-not-allowed" 
            />
            <p className="text-xs text-gray-500 mt-1">Generado a partir del producto y el código de color.</p>
          </div>
        </div>
      </div>

      {/* SKU Y PRECIOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center justify-between">
            <label className="block text-sm font-medium text-gray-700">SKU de la Variante</label>
            {Boolean(variant?.id || variant?.sku) && (
              <span className="text-[10px] font-bold bg-gray-200 text-gray-700 px-2 py-0.5 rounded-full">
                Inmutable
              </span>
            )}
          </div>
          <div className="mt-1 flex rounded-md shadow-sm">
            <input 
              required 
              type="text" 
              name="sku" 
              readOnly={Boolean(variant?.id || variant?.sku)}
              disabled={Boolean(variant?.id || variant?.sku)}
              value={formData.sku} 
              onChange={handleChange} 
              className={`flex-1 min-w-0 block w-full px-3 py-2 border border-gray-300 text-sm font-mono uppercase focus:outline-none ${
                Boolean(variant?.id || variant?.sku)
                  ? 'rounded-md bg-gray-100 text-gray-600 cursor-not-allowed'
                  : 'rounded-none rounded-l-md bg-white focus:border-gray-900'
              }`} 
            />
            {!Boolean(variant?.id || variant?.sku) && (
              <button
                type="button"
                onClick={generateSKU}
                className="inline-flex items-center px-4 py-2 border border-l-0 border-gray-300 rounded-r-md bg-gray-50 text-gray-700 text-sm font-medium hover:bg-gray-100"
              >
                Generar
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {Boolean(variant?.id || variant?.sku)
              ? 'El SKU no puede modificarse una vez creada la variante.'
              : 'Identificador único. Autogenerado usando el nombre del producto.'}
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">Precio (en céntimos)</label>
          <input required type="number" name="price" min="0" value={formData.price} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
          <p className="text-xs text-gray-500 mt-1">Ej: 1500 = 15.00€</p>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">Precio habitual / de referencia tachado (en céntimos, opcional)</label>
          <input type="number" name="compareAtPrice" min="0" value={formData.compareAtPrice} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
          <p className="text-[11px] text-gray-500 mt-1">
            <span className="font-semibold text-gray-700">Aviso informativo sobre reducción de precios (Art. 20 LOCM reformado):</span> Si se indica descuento, la normativa exige que corresponda al precio más bajo aplicado durante los últimos 30 días.
          </p>
        </div>
      </div>

      {/* CONTROL DE STOCK E INVENTARIO DE LA VARIANTE */}
      <div className="bg-gray-50/80 p-4 rounded-xl border border-gray-200 space-y-4">
        <div>
          <label className="block text-sm font-bold text-gray-900">Control de Stock de la Variante</label>
          <p className="text-xs text-gray-500 mt-0.5">Elige si esta variante tiene stock general o stock desglosado por tallas.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setStockMode("general")}
            className={`p-3 rounded-lg border text-left transition flex items-start gap-3 cursor-pointer ${
              stockMode === "general"
                ? "border-black bg-white ring-2 ring-black/10 shadow-xs"
                : "border-gray-200 bg-white/60 hover:bg-white text-gray-600"
            }`}
          >
            <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
              stockMode === "general" ? "border-black bg-black text-white" : "border-gray-300"
            }`}>
              {stockMode === "general" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-gray-900">Stock General Único</div>
              <div className="text-[11px] text-gray-500 mt-0.5">Unidades globales para esta variante sin desglose de tallas.</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStockMode("sizes")}
            className={`p-3 rounded-lg border text-left transition flex items-start gap-3 cursor-pointer ${
              stockMode === "sizes"
                ? "border-black bg-white ring-2 ring-black/10 shadow-xs"
                : "border-gray-200 bg-white/60 hover:bg-white text-gray-600"
            }`}
          >
            <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
              stockMode === "sizes" ? "border-black bg-black text-white" : "border-gray-300"
            }`}>
              {stockMode === "sizes" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-gray-900">Stock por Tallas</div>
              <div className="text-[11px] text-gray-500 mt-0.5">Cada talla (S, M, L...) tiene su propio stock individual. Sin stock general.</div>
            </div>
          </button>
        </div>

        {stockMode === "general" ? (
          <div className="pt-3 border-t border-gray-200 space-y-1">
            <label className="block text-sm font-medium text-gray-700">Stock General de la Variante</label>
            <input 
              type="number" 
              name="stock" 
              min="0" 
              value={formData.stock} 
              onChange={handleChange} 
              className="mt-1 block w-full sm:w-48 rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white" 
            />
            <p className="text-xs text-gray-500 mt-1">Unidades totales disponibles para esta variante.</p>
          </div>
        ) : (
          <div className="pt-3 border-t border-gray-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900">
              <div>
                <span className="font-bold">Stock por tallas seleccionado:</span> El stock se gestiona por cada talla individual (sin stock general).
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-600 text-white rounded-full font-bold text-xs shrink-0 self-start sm:self-auto">
                <span>Stock Total:</span>
                <span>{(formData.options || []).reduce((sum, opt) => sum + (Number(opt.stock) || 0), 0)} uds</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-800 mb-2">Desglose de Tallas y sus Existencias</label>
              <OptionsGenerator options={formData.options} onChange={handleOptionsChange} />
            </div>
          </div>
        )}
      </div>

      <div className="border-t pt-4">
        <label className="flex items-center">
          <input type="checkbox" name="active" checked={formData.active} onChange={handleChange} className="h-4 w-4 rounded border-gray-300 text-gray-900" />
          <span className="ml-2 text-sm text-gray-900 font-medium">Activo (visible en la tienda)</span>
        </label>
      </div>

      <button disabled={isLoading} type="submit" className="w-full md:w-auto px-6 py-3 sm:py-2 bg-gray-900 text-white rounded-xl sm:rounded-md text-sm font-semibold hover:bg-black disabled:opacity-50 transition-colors">
        {isLoading ? 'Guardando...' : 'Guardar Variante'}
      </button>
    </form>
  );
}
