"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Minus, Plus, ShoppingBag, Check } from "lucide-react";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";
import { savePostLoginReturn } from "@/lib/utils/postLoginRedirect";
import useI18n from "@/hooks/useI18n";
import useCart from "@/hooks/useCart";
import { getVariantsByProductId } from "@/services/variants";
import toast from "react-hot-toast";

export default function QuickAddModal({
  isOpen,
  onClose,
  product,
  initialVariant = null,
}) {
  const { formatCurrency } = useCurrency();
  const { t, translate, locale } = useI18n("Product");
  const { addItem, items: cartItems } = useCart();
  const { user } = useAuth();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [variants, setVariants] = useState([]);
  const [isLoadingVariants, setIsLoadingVariants] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [selectedOptionIndex, setSelectedOptionIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const addButtonRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Cargar variantes si el producto tiene variantes y no están disponibles
  useEffect(() => {
    let isMounted = true;
    if (isOpen && product?.id) {
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        setVariants(product.variants);
        setSelectedVariantId(initialVariant?.id || product.variants[0]?.id || "");
      } else if (product.hasVariants) {
        setIsLoadingVariants(true);
        getVariantsByProductId(product.id)
          .then((vars) => {
            if (!isMounted) return;
            const validVars = Array.isArray(vars) ? vars : [];
            setVariants(validVars);
            if (validVars.length > 0) {
              setSelectedVariantId(initialVariant?.id || validVars[0]?.id || "");
            }
          })
          .catch((err) => {
            console.error("Error al cargar variantes para quick add:", err);
          })
          .finally(() => {
            if (isMounted) setIsLoadingVariants(false);
          });
      } else if (initialVariant) {
        setVariants([initialVariant]);
        setSelectedVariantId(initialVariant.id);
      } else {
        setVariants([]);
        setSelectedVariantId("");
      }
      // Reiniciar cantidad y opción
      setQuantity(1);
      setSelectedOptionIndex(0);
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen, product, initialVariant]);

  // Manejo de scroll y escape
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!mounted || !isOpen || !product) return null;

  const isVariantsMode = Boolean(product.hasVariants && variants.length > 0);
  const activeEntity = isVariantsMode
    ? variants.find((v) => v.id === selectedVariantId) || variants[0]
    : product;

  // Extraer lista de opciones (tallas, tamaños, etc.)
  let optionsList = [];
  if (Array.isArray(activeEntity?.options) && activeEntity.options.length > 0) {
    optionsList = activeEntity.options;
  } else if (Array.isArray(product?.options) && product.options.length > 0) {
    optionsList = product.options;
  } else if (Array.isArray(product?.sizes) && product.sizes.length > 0) {
    optionsList = product.sizes.map((size) => ({
      name: "Talla",
      value: size,
      stock: typeof product.stock === "number" ? product.stock : 10,
    }));
  }

  // Stock disponible del elemento seleccionado
  let availableStock = 0;
  if (optionsList.length > 0) {
    const chosen = optionsList[selectedOptionIndex] || optionsList[0];
    availableStock = typeof chosen?.stock === "number" ? chosen.stock : 10;
  } else {
    availableStock =
      typeof activeEntity?.stock === "number"
        ? activeEntity.stock
        : typeof product?.stock === "number"
        ? product.stock
        : 10;
  }

  const chosenOption = optionsList.length > 0 ? optionsList[selectedOptionIndex] : null;
  const chosenOptVal = chosenOption?.value || null;
  const targetVarId = isVariantsMode ? activeEntity?.id : (initialVariant?.id || null);

  const cartItemMatch = (cartItems || []).find((i) => {
    if (targetVarId && (i.variantId === targetVarId || i.id === targetVarId)) return true;
    if (i.productId === product.id) {
      if (chosenOptVal) {
        return i.reservedOptionValue === chosenOptVal || i.options?.[0]?.value === chosenOptVal;
      }
      return true;
    }
    return false;
  });

  const quantityAlreadyInCart = cartItemMatch ? (cartItemMatch.quantity || 0) : 0;
  const remainingStock = Math.max(0, availableStock - quantityAlreadyInCart);
  const isCustomProduct = Boolean(
    product?.isCustomOrder || 
    product?.isCustomOrder === 'true' ||
    product?.orderType === 'custom' || 
    product?.orderType === 'bajo_pedido' ||
    product?.orderType === 'custom_order' ||
    product?.bajoPedido === true ||
    product?.bajoPedido === 'true' ||
    (typeof product?.brand === 'string' && product?.brand.trim().toUpperCase() === 'NOXA') ||
    activeEntity?.isCustomOrder || 
    activeEntity?.orderType === 'custom' ||
    activeEntity?.orderType === 'bajo_pedido' ||
    activeEntity?.orderType === 'custom_order' ||
    activeEntity?.bajoPedido === true ||
    activeEntity?.bajoPedido === 'true'
  );
  const isEntityOutOfStock = !isCustomProduct && (availableStock <= 0 || remainingStock <= 0);
  const currentPrice = activeEntity?.price ?? product?.price ?? 0;
  const originalPrice = activeEntity?.originalPrice ?? activeEntity?.compareAtPrice ?? product?.originalPrice ?? product?.compareAtPrice ?? null;
  const hasDiscount = Number(originalPrice) > Number(currentPrice);

  const currentImage =
    (Array.isArray(activeEntity?.images) && activeEntity.images[0]) ||
    activeEntity?.image ||
    (Array.isArray(product?.images) && product.images[0]) ||
    product?.image ||
    "";

  // Manejador del cambio de variante (color/modelo/estilo)
  const handleSelectVariant = (varId) => {
    setSelectedVariantId(varId);
    setSelectedOptionIndex(0);
    setQuantity(1);
  };

  // Manejador del cambio de opción (talla)
  const handleSelectOption = (index) => {
    setSelectedOptionIndex(index);
    setQuantity(1);
  };

  const handleDecrement = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  const handleIncrement = () => {
    setQuantity((prev) => Math.min(Math.max(1, remainingStock), prev + 1));
  };

  // Confirmar y añadir a la cesta
  const handleConfirmAddToCart = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (isCustomProduct) {
      onClose();
      const chosenSize = chosenOption?.value || "";
      router.push(`/${locale || "es"}/encargos?product=${encodeURIComponent(product.id || "")}&name=${encodeURIComponent(product.name || "")}&size=${encodeURIComponent(chosenSize)}&type=custom_tailored`);
      return;
    }

    if (isEntityOutOfStock || remainingStock <= 0) {
      toast.error(
        quantityAlreadyInCart > 0
          ? translate("Ya tienes el máximo disponible en tu cesta")
          : t("out_of_stock", "Opción agotada")
      );
      return;
    }

    if (!user) {
      onClose();
      const loginUrl = savePostLoginReturn();
      toast('Inicia sesión para añadir prendas a tu cesta', { icon: '🔒' });
      router.push(loginUrl);
      return;
    }

    if (isAdding) return;
    setIsAdding(true);

    // 1. Obtener coordenadas del botón dentro del pop-up para la trayectoria brillante
    const btnEl = addButtonRef.current || e.currentTarget;
    const rect = btnEl.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;

    try {
      const chosenOpt = optionsList.length > 0 ? optionsList[selectedOptionIndex] : null;
      const variantIdToUse = isVariantsMode ? activeEntity?.id : (initialVariant?.id || null);
      const safeQuantity = Math.min(quantity, remainingStock);

      await addItem(product.id, variantIdToUse, safeQuantity, {
        name: product.name,
        price: currentPrice,
        image: currentImage,
        options: chosenOpt ? [chosenOpt] : null,
        stock: availableStock,
        availableStock: availableStock,
        skipAutoOpenCart: true, // Sincronizado con el impacto del proyectil en el carrito
      });

      // 2. Cerrar el pop-up inmediatamente tal y como se solicitó
      onClose();

      // 3. Disparar el puntero brillante con trayectoria parabólica hacia el carrito
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("fly-to-cart", {
            detail: {
              startX,
              startY,
              productName: product.name,
              productImage: currentImage,
            },
          })
        );
      }

      toast.success(
        `"${product.name}" ${t("added_to_cart", "añadido a tu cesta")}`,
        { duration: 1800 }
      );
    } catch (err) {
      console.error("[QuickAddModal] Error adding item:", err);
      toast.error(err.message || t("error_adding", "Error al añadir a la cesta"));
    } finally {
      setIsAdding(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#0A1128] rounded-2xl shadow-2xl border border-neutral-200/80 dark:border-neutral-800 overflow-hidden relative my-auto animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del Pop-up con botón cerrar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 dark:border-neutral-800/80">
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#FF5E00]">
              {translate("Añadir a la Cesta")}
            </span>
            <h2 id="quick-add-title" className="text-base font-heading font-bold text-neutral-900 dark:text-white">
              {translate("Selecciona tus opciones")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Resumen del Producto */}
        <div className="p-5 space-y-5">
          <div className="flex items-center gap-3.5 p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/60 dark:border-neutral-800">
            <div className="w-16 h-16 rounded-lg bg-white dark:bg-neutral-950 overflow-hidden shrink-0 border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-center">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={product.name}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <span className="text-neutral-400 text-[10px] font-mono">Sin imagen</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              {product.category && (
                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 dark:text-neutral-500 truncate">
                  {translate(product.category)}
                </p>
              )}
              <h3 className="text-sm font-heading font-bold text-neutral-900 dark:text-white truncate">
                {translate(product.name)}
              </h3>
              <div className="flex items-baseline gap-2 flex-wrap leading-tight mt-1">
                {hasDiscount && (
                  <span
                    suppressHydrationWarning
                    className="text-[11px] font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight"
                  >
                    {formatCurrency(originalPrice)}
                  </span>
                )}
                <div className="flex items-center gap-2">
                  <span suppressHydrationWarning className="text-base font-bold text-neutral-900 dark:text-white">
                    {formatCurrency(currentPrice)}
                  </span>
                  {isEntityOutOfStock ? (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400">
                      {t("out_of_stock", "Agotado")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {t("in_stock", "En stock")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Selector de Estilo / Color / Modelo si el producto tiene variantes */}
          {isVariantsMode && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-heading font-extrabold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                  {translate("Color / Modelo / Estilo")}
                </label>
                {isLoadingVariants && (
                  <span className="text-[10px] font-mono text-neutral-400 animate-pulse">
                    Cargando...
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const isSelected = v.id === selectedVariantId;
                  const label = v.color || v.sku || v.name || "Variante";
                  let vStock = v.stock ?? 0;
                  if (Array.isArray(v.options) && v.options.length > 0) {
                    vStock = v.options.reduce((sum, opt) => sum + (Number(opt.stock) || 0), 0);
                  }
                  const isVOutOfStock = vStock <= 0;

                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectVariant(v.id)}
                      disabled={isVOutOfStock}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-all flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? "border-[#FF5E00] bg-[#FF5E00] text-black font-extrabold shadow-xs"
                          : isVOutOfStock
                          ? "opacity-40 border-dashed border-neutral-300 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 text-neutral-400 line-through cursor-not-allowed"
                          : "border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:border-[#FF5E00] hover:text-[#FF5E00]"
                      }`}
                    >
                      {v.colorHex && (
                        <span
                          className="w-3 h-3 rounded-full border border-black/20 shrink-0 shadow-2xs"
                          style={{ backgroundColor: v.colorHex }}
                        />
                      )}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selector de Talla / Opción */}
          {optionsList.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-heading font-extrabold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                  {translate(optionsList[0]?.name || "Talla")}
                </label>
                <span className="text-[11px] font-mono text-neutral-500">
                  {availableStock > 0 ? `${availableStock} disponibles` : "Agotado"}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {optionsList.map((opt, idx) => {
                  const isOptSelected = idx === selectedOptionIndex;
                  const optStock = Number(opt.stock ?? 1);
                  const isOptOutOfStock = optStock <= 0;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectOption(idx)}
                      className={`min-w-[44px] px-3.5 py-2 text-xs font-bold rounded-lg border transition-all text-center cursor-pointer ${
                        isOptSelected
                          ? isOptOutOfStock
                            ? "border-[#FF5E00] bg-neutral-100 dark:bg-neutral-800 text-[#FF5E00] font-bold shadow-xs ring-2 ring-[#FF5E00]/40"
                            : "border-[#FF5E00] bg-[#FF5E00] text-black shadow-xs ring-2 ring-[#FF5E00]/20"
                          : isOptOutOfStock
                          ? "opacity-40 bg-neutral-100 dark:bg-neutral-900 text-neutral-400 border-neutral-200 dark:border-neutral-800 line-through hover:border-[#FF5E00] hover:text-[#FF5E00]"
                          : "border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:border-[#FF5E00]"
                      }`}
                      title={isOptOutOfStock ? translate("Talla agotada - Clic para solicitar por encargo") : undefined}
                    >
                      {opt.value}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selector de Cantidad */}
          <div className="space-y-2">
            <label className="text-xs font-heading font-extrabold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 block">
              {translate("Cantidad")}
            </label>
            <div className="flex items-center justify-between">
              <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 shadow-2xs overflow-hidden">
                <button
                  type="button"
                  onClick={handleDecrement}
                  disabled={quantity <= 1 || isEntityOutOfStock}
                  className="w-9 h-9 flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:text-[#FF5E00] hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
                  aria-label="Disminuir cantidad"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center font-mono font-bold text-sm text-neutral-900 dark:text-white select-none">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  disabled={quantity >= availableStock || isEntityOutOfStock}
                  className="w-9 h-9 flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:text-[#FF5E00] hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer"
                  aria-label="Aumentar cantidad"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="text-right">
                <p className="text-[11px] font-mono text-neutral-400">Total selección</p>
                <p className="text-sm font-bold text-neutral-900 dark:text-white">
                  {formatCurrency(currentPrice * quantity)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Botón de Confirmación / Solicitar por Encargo */}
        <div className="p-5 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 bg-neutral-50/50 dark:bg-neutral-950/40">
          {isCustomProduct ? (
            <button
              type="button"
              data-testid="quick-add-custom-order-btn"
              onClick={() => {
                onClose();
                const chosenSize = chosenOption?.value || "";
                router.push(`/${locale || "es"}/encargos?product=${encodeURIComponent(product.id || "")}&name=${encodeURIComponent(product.name || "")}&size=${encodeURIComponent(chosenSize)}&type=custom_tailored`);
              }}
              className="w-full py-3 px-5 rounded-xl text-sm font-heading italic font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer shadow-md bg-gradient-to-r from-[#FF5E00] to-[#FF8700] hover:from-[#FF8700] hover:to-[#FFC000] text-black"
            >
              <span>✂️</span>
              <span>{t("request_custom_order", "Solicitar por encargo")}</span>
            </button>
          ) : isEntityOutOfStock || availableStock <= 0 ? (
            <button
              type="button"
              data-testid="quick-add-custom-order-btn"
              onClick={() => {
                onClose();
                const chosenSize = chosenOption?.value || "";
                router.push(`/${locale || "es"}/encargos?product=${encodeURIComponent(product.id || "")}&name=${encodeURIComponent(product.name || "")}&size=${encodeURIComponent(chosenSize)}`);
              }}
              className="w-full py-3 px-5 rounded-xl text-sm font-heading italic font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer shadow-md bg-gradient-to-r from-[#FF5E00] to-[#FF8700] hover:from-[#FF8700] hover:to-[#FFC000] text-black"
            >
              <span>✂️</span>
              <span>{t("request_custom_order", "Solicitar por encargo")}</span>
            </button>
          ) : (
            <button
              ref={addButtonRef}
              id="quick-add-confirm-button"
              data-testid="quick-add-confirm-btn"
              type="button"
              onClick={handleConfirmAddToCart}
              disabled={isAdding}
              className="w-full py-3 px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer shadow-md bg-[#0A1128] text-white dark:bg-white dark:text-[#0A1128] hover:bg-[#FF5E00] dark:hover:bg-[#FF5E00] dark:hover:text-white active:scale-[0.98]"
            >
              {isAdding ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-current" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  {translate("Añadiendo...")}
                </span>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" />
                  <span>{translate("Añadir a la Cesta")}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
