"use client";

import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import QuantitySelector from "./QuantitySelector";

export default function CartItem({ item, onUpdate, onRemove, onToggleSelect, showSelection = true }) {
  const { formatCurrency } = useCurrency();
  const { t } = useI18n("Cart");
  if (!item) return null;
  
  const image = item.image;
  const price = item.price || 0;
  const isAvailable = item.isAvailable !== false;
  const isSelected = item.selectedForCheckout !== false;
  
  return (
    <div className={`flex items-start py-5 border-b last:border-0 transition-all ${
      !isAvailable 
        ? 'opacity-70 bg-rose-50/30 rounded-xl px-2 my-1' 
        : !isSelected 
        ? 'opacity-65 bg-neutral-50/60 rounded-xl px-2 my-1 hover:opacity-90' 
        : ''
    }`}>
      {/* Checkbox de selección: Pagar ahora o dejar en el carrito */}
      {showSelection && (
        <div className="pt-2 pr-3 flex-shrink-0">
          <label 
            className={`flex items-center cursor-pointer select-none group/check ${!isAvailable ? 'opacity-40 cursor-not-allowed' : ''}`}
            title={
              !isAvailable
                ? t("item_unavailable", "Prenda no disponible para pagar")
                : isSelected
                ? t("uncheck_item", "Desmarcar para dejar en el carrito sin pagar")
                : t("check_item", "Marcar para pagar esta prenda")
            }
          >
            <input
              type="checkbox"
              disabled={!isAvailable}
              checked={isSelected && isAvailable}
              onChange={(e) => onToggleSelect && onToggleSelect(item.variantId || item.id, e.target.checked)}
              className="sr-only"
            />
            <div className={`w-5 h-5 rounded-sm border flex items-center justify-center transition-all duration-150 ${
              isSelected && isAvailable
                ? "bg-gradient-to-r from-[#FF5E00] to-[#FFC000] border-[#FF5E00] text-black shadow-xs"
                : "bg-white dark:bg-[#0A1128] border-neutral-300 dark:border-neutral-700 hover:border-[#FF5E00] text-transparent"
            }`}>
              <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>
          </label>
        </div>
      )}

      <div className={`h-24 w-24 flex-shrink-0 overflow-hidden rounded-sm border bg-gray-100 dark:bg-[#121826] flex items-center justify-center relative ${
        !isAvailable ? 'border-rose-300 filter grayscale' : 'border-gray-200 dark:border-gray-800'
      }`}>
        {image ? (
          <img src={image} alt={item.name} className="h-full w-full object-cover object-center" />
        ) : (
          <span className="text-gray-400 text-xs font-mono">{t("no_image", "Sin imagen")}</span>
        )}
        {!isAvailable && (
          <div className="absolute inset-0 bg-[#0A0E17]/80 flex items-center justify-center p-1 text-center">
            <span className="text-[9px] font-bold text-white uppercase tracking-wider bg-rose-600 px-1.5 py-0.5 rounded-sm shadow-xs font-mono">
              {t("not_available", "No disponible")}
            </span>
          </div>
        )}
      </div>

      <div className="ml-4 flex flex-1 flex-col justify-between">
        <div>
          <div className="flex justify-between items-start text-base font-medium">
            <h3 className={`line-clamp-1 font-heading font-extrabold uppercase tracking-tight text-neutral-900 dark:text-white ${!isAvailable ? 'line-through text-gray-400' : ''}`}>
              {item.name}
            </h3>
            <p className="ml-4 whitespace-nowrap text-sm font-mono font-bold text-[#FF5E00]">
              {formatCurrency(price * item.quantity)}
            </p>
          </div>

          {/* Opciones y Tallas */}
          {item.options && item.options.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {item.options.map((opt, idx) => (
                <span key={idx} className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-semibold bg-neutral-100 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-white/10 uppercase">
                  {opt.name}: <span className="font-bold ml-1 text-neutral-900 dark:text-white">{opt.value}</span>
                </span>
              ))}
            </div>
          )}

          {/* Estado de Disponibilidad / Selección / Cuenta atrás de Reserva */}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!isAvailable ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-900">
                <svg className="w-3 h-3 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>{item.errorReason || 'Prenda no disponible en catálogo'}</span>
              </span>
            ) : !isSelected ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-mono font-semibold bg-neutral-200/80 dark:bg-zinc-800 text-neutral-700 dark:text-zinc-300 border border-neutral-300 dark:border-zinc-700">
                <span>📦</span> {t("stays_in_cart", "Se queda en el carrito")}
              </span>
            ) : item.countdownText ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-[#FF5E00]/10 text-[#FF5E00] border border-[#FF5E00]/30">
                <svg className="w-2.5 h-2.5 text-[#FF5E00] animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>RESERVA: {item.countdownText}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[10px] font-mono font-medium bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/60">
                <span>✓</span> {t("ready_to_pay", "Listo para pagar")}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-1 items-end justify-between text-sm mt-3 pt-2">
          {isAvailable ? (
            <div className="flex flex-col gap-1">
              <QuantitySelector 
                quantity={item.quantity} 
                max={typeof item.maxStock === 'number' ? item.maxStock : (typeof item.stock === 'number' ? item.stock : 10)} 
                onChange={(q) => onUpdate(item.variantId || item.id, q)} 
              />
              {typeof (item.maxStock || item.stock) === 'number' && item.quantity >= (item.maxStock || item.stock) && (
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono font-medium">
                  {t("max_available", "Máx. disponible")}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-rose-600 font-semibold italic">
              {t("must_remove_item", "Debes retirar este artículo")}
            </span>
          )}

          <div className="flex">
            <button
              type="button"
              onClick={() => onRemove(item.variantId || item.id)}
              className="text-xs font-mono font-semibold text-zinc-500 hover:text-rose-500 transition-colors cursor-pointer hover:underline uppercase"
            >
              {t("delete_item", "Eliminar")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
