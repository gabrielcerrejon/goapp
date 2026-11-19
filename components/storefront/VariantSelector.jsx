"use client";

export default function VariantSelector({ variants, selectedVariantId, onSelect }) {
  if (!variants || variants.length <= 1) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-heading font-extrabold uppercase tracking-wider text-gray-900 dark:text-white">
        Color / Modelo
      </h3>
      <div className="flex flex-wrap gap-2">
        {variants.map((variant) => {
          const isSelected = variant.id === selectedVariantId;
          
          // Calculamos el stock total de la variante si tiene opciones internas
          let totalStock = variant.stock || 0;
          if (Array.isArray(variant.options) && variant.options.length > 0) {
             totalStock = variant.options.reduce((sum, opt) => sum + (Number(opt.stock) || 0), 0);
          }
          
          const isOutOfStock = totalStock === 0;
          
          // La etiqueta que ve el usuario será el Color de la variante, o el SKU si no le puso color.
          const label = variant.color || variant.sku || "Variante";

          return (
            <button
              key={variant.id}
              onClick={() => onSelect(variant.id)}
              className={`px-3.5 py-2 lg:px-4 lg:py-2.5 text-xs lg:text-sm font-heading font-bold uppercase tracking-[0.08em] border rounded-none transition-all flex items-center gap-2 ${
                isSelected 
                  ? "border-[#FF5E00] bg-[#FF5E00] text-black font-black" : 
                isOutOfStock 
                  ? "opacity-40 border-dashed border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900 text-gray-400 line-through" : 
                  "border-black/20 dark:border-white/20 bg-white dark:bg-[#0A1128] text-gray-800 dark:text-gray-200 hover:border-[#FF5E00] hover:text-[#FF5E00]"
              }`}
            >
              {variant.colorHex && (
                <span 
                  className="w-3 h-3 rounded-full border border-black/20 inline-block flex-shrink-0 shadow-2xs" 
                  style={{ backgroundColor: variant.colorHex }}
                />
              )}
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
