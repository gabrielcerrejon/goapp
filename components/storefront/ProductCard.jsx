"use client";

import { useState, useEffect, useRef } from "react";
import Link from "@/components/shared/LocalizedLink";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/contexts/CurrencyContext";
import useCart from "@/hooks/useCart";
import toast from "react-hot-toast";
import { getShapeStyles } from "@/lib/builder/shapes";
import useI18n from "@/hooks/useI18n";
import { ChevronLeft, ChevronRight } from "lucide-react";
import QuickAddModal from "./QuickAddModal";
import CustomOrderModal from "./CustomOrderModal";
import { useAuth } from "@/contexts/AuthContext";
import { isDarkColor } from "@/lib/utils/colorContrast";
import { savePostLoginReturn } from "@/lib/utils/postLoginRedirect";


export default function ProductCard({ 
  product, 
  variant, 
  cardShape = "cuadrado_redondeado",
  cardStyle = "default",
  showQuickAdd = true,
  showRating = true,
  showBadge = true,
  showCategoryPill = true,
  buttonBgColor = "",
  buttonTextColor = "",
  buttonText = "",
  isInteractive = true,
  isMobile = false,
}) {
  const { formatCurrency } = useCurrency();
  const { t, translate, locale } = useI18n('Product');
  const { user, isAdmin } = useAuth();
  const router = useRouter();
  const cardRef = useRef(null);
  const [isQuickModalOpen, setIsQuickModalOpen] = useState(false);
  const [isCustomOrderModalOpen, setIsCustomOrderModalOpen] = useState(false);
  const [isClientMobile, setIsClientMobile] = useState(false);

  useEffect(() => {
    const check = () => {
      const isMob = typeof window !== "undefined" && (
        window.innerWidth < 768 ||
        window.matchMedia("(hover: none)").matches ||
        /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        Boolean(cardRef.current?.closest('[data-simulator="true"]') || cardRef.current?.closest('.builder-mobile-canvas'))
      );
      setIsClientMobile(isMob);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const isEffectiveMobile = Boolean(isMobile || isClientMobile);

  const cardImages = Array.isArray(product?.images) && product.images.length > 0
    ? product.images
    : [product?.image].filter(Boolean);
  const [currentCardImgIdx, setCurrentCardImgIdx] = useState(0);

  const handlePrevCardImage = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentCardImgIdx((prev) => (prev > 0 ? prev - 1 : cardImages.length - 1));
  };

  const handleNextCardImage = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentCardImgIdx((prev) => (prev < cardImages.length - 1 ? prev + 1 : 0));
  };

  const productHref = `/products/${product?.sku ? product.sku.toLowerCase() : (product?.slug || product?.id || '')}`;

  if (!product) return null;
  const image = cardImages[currentCardImgIdx] || cardImages[0];

  const price = variant?.price ?? product.price ?? 0;
  const originalPrice = variant?.originalPrice ?? variant?.compareAtPrice ?? product.originalPrice ?? product.compareAtPrice ?? null;
  const hasDiscount = Number(originalPrice) > Number(price);
  
  const rating = Number(product.rating || 0);
  const reviewCount = Number(product.reviewCount || 0);
  const roundedStars = Math.min(5, Math.max(0, Math.round(rating)));

  // Limpieza de emojis para garantizar que la etiqueta solo muestre texto puro
  const stripEmojis = (str) =>
    String(str || '')
      .replace(/\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uFE0F|\u200D/gu, '')
      .trim();

  // Solo mostrar la etiqueta si ha sido explícitamente seleccionada en el producto (sin emojis y sin fallback automático a Oferta)
  const badge = product.badge && stripEmojis(product.badge) ? stripEmojis(product.badge) : null;

  const shapeInfo = getShapeStyles(cardShape);

  let outerCardBorder = "rounded-xl";
  let buttonRadius = "rounded-none";
  if (cardShape === "cuadrado_esquinas" || cardShape === "square" || cardShape === "cuadrado") {
    outerCardBorder = "rounded-none";
    buttonRadius = "rounded-none";
  } else if (cardShape === "redondo" || cardShape === "round") {
    outerCardBorder = "rounded-2xl";
    buttonRadius = "rounded-full";
  }

  // Estilos de tarjeta configurables
  let styleClasses = "border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xs hover:border-neutral-300/80 dark:hover:border-neutral-700 ring-1 ring-black/5 dark:ring-white/5";
  if (cardStyle === "double_bezel") {
    styleClasses = "p-1.5 bg-neutral-100/80 dark:bg-neutral-950/80 rounded-[1.4rem] border border-neutral-200/70 dark:border-neutral-800 shadow-2xs hover:bg-neutral-200/60 dark:hover:bg-neutral-900/60";
  } else if (cardStyle === "flat") {
    styleClasses = "bg-neutral-50/60 dark:bg-neutral-900/60 border border-transparent hover:bg-neutral-100/60 dark:hover:bg-neutral-800/60 shadow-none";
  } else if (cardStyle === "bordered") {
    styleClasses = "bg-white dark:bg-neutral-900 border-2 border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-neutral-100 shadow-none";
  }

  const isCustomProduct = Boolean(
    product?.isCustomOrder || 
    product?.isCustomOrder === 'true' ||
    product?.orderType === 'custom' || 
    product?.orderType === 'bajo_pedido' ||
    product?.orderType === 'custom_order' ||
    product?.bajoPedido === true ||
    product?.bajoPedido === 'true' ||
    (typeof product?.brand === 'string' && product?.brand.trim().toUpperCase() === 'NOXA')
  );
  const isOutOfStock = !isCustomProduct && product.stock !== undefined && product.stock <= 0;
  // En móvil o en ancho_premium: arquitectura editorial minimalista (sin cuadrícula contenedora, imagen amplia y + limpio)
  const isAnchoPremium = cardShape === "ancho_premium" || cardShape === "wide_premium" || cardShape === "ancho" || cardStyle === "ancho_premium" || isEffectiveMobile;

  const handleQuickAdd = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) {
      toast.error(t("out_of_stock", "Producto agotado"));
      return;
    }
    if (isCustomProduct) {
      setIsCustomOrderModalOpen(true);
      return;
    }
    if (!user) {
      const loginUrl = savePostLoginReturn();
      toast('Inicia sesión para añadir prendas a tu cesta', { icon: '🔒' });
      router.push(loginUrl);
      return;
    }
    setIsQuickModalOpen(true);
  };

  if (isAnchoPremium) {
    return (
      <>
        <div ref={cardRef} className="group flex flex-col w-full bg-transparent overflow-hidden rounded-none border-0 shadow-none ring-0 relative select-none p-0">
          {/* FOTOGRAFÍA EDITORIAL CUADRADA A MARCO COMPLETO (OCUPA TODO EL ANCHO) */}
          <div className="w-full relative overflow-hidden rounded-none bg-neutral-100/60 dark:bg-neutral-900/60 aspect-square">
            {/* Badge sutil minimalista si aplica */}
            {isCustomProduct ? (
              <span className="absolute top-2 left-2 z-10 bg-neutral-900/90 text-white dark:bg-white/90 dark:text-neutral-900 text-[9px] font-mono font-semibold px-2 py-0.5 tracking-widest uppercase">
                Bajo Pedido
              </span>
            ) : showBadge && badge ? (
              <span className="absolute top-2 left-2 z-10 bg-neutral-900/90 text-white dark:bg-white/90 dark:text-neutral-900 text-[9px] font-mono font-semibold px-2 py-0.5 tracking-widest uppercase">
                {stripEmojis(translate(badge))}
              </span>
            ) : null}

            {isInteractive ? (
              <Link href={productHref} className="w-full h-full block">
                {image ? (
                  <img
                    src={image}
                    alt={product.name}
                    className="h-full w-full object-cover object-center pointer-events-none transition-transform duration-500 ease-out md:group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-neutral-100 dark:bg-neutral-800">
                    <span className="text-neutral-400 text-xs font-mono">{t("no_image", "Sin imagen")}</span>
                  </div>
                )}
              </Link>
            ) : image ? (
              <img
                src={image}
                alt={product.name}
                className="h-full w-full object-cover object-center pointer-events-none transition-transform duration-500 ease-out md:group-hover:scale-[1.02]"
                loading="lazy"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-neutral-100 dark:bg-neutral-800">
                <span className="text-neutral-400 text-xs font-mono">{t("no_image", "Sin imagen")}</span>
              </div>
            )}

            {/* Controles discretos de cambio de foto (solo en desktop para no tapar en móvil) */}
            {cardImages.length > 1 && !isEffectiveMobile && (
              <>
                <button
                  type="button"
                  onClick={handlePrevCardImage}
                  style={{ top: 'calc(50% - 14px)' }}
                  className="hidden md:flex absolute left-1.5 w-7 h-7 rounded-full bg-white/90 dark:bg-neutral-900/90 text-neutral-800 dark:text-neutral-200 shadow-xs items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 cursor-pointer no-tactile-transform hover:!transform-none"
                  title="Foto anterior"
                  aria-label="Foto anterior"
                >
                  <ChevronLeft className="w-3.5 h-3.5 -ml-0.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextCardImage}
                  style={{ top: 'calc(50% - 14px)' }}
                  className="hidden md:flex absolute right-1.5 w-7 h-7 rounded-full bg-white/90 dark:bg-neutral-900/90 text-neutral-800 dark:text-neutral-200 shadow-xs items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 cursor-pointer no-tactile-transform hover:!transform-none"
                  title="Foto siguiente"
                  aria-label="Foto siguiente"
                >
                  <ChevronRight className="w-3.5 h-3.5 -mr-0.5" />
                </button>
              </>
            )}

            {/* Puntos de foto si hay más de 1 imagen */}
            {cardImages.length > 1 && (
              <div className="absolute bottom-2 inset-x-0 flex justify-center items-center gap-1 z-10 pointer-events-auto">
                {cardImages.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setCurrentCardImgIdx(dotIdx);
                    }}
                    className={`h-1 rounded-full transition-all cursor-pointer ${
                      currentCardImgIdx === dotIdx ? 'w-4 bg-neutral-900 dark:bg-white shadow-xs' : 'w-1.5 bg-neutral-900/40 dark:bg-white/40 hover:bg-neutral-900/70 dark:hover:bg-white/70'
                    }`}
                    aria-label={`${t("go_to_photo", "Ir a foto")} ${dotIdx + 1}`}
                  />
                ))}
              </div>
            )}

            {/* Acción rápida editorial en hover en la parte inferior SOLO en desktop */}
            {showQuickAdd && !isEffectiveMobile && (
              <button
                type="button"
                onClick={handleQuickAdd}
                disabled={isOutOfStock}
                style={{
                  ...(!isOutOfStock && buttonBgColor ? { backgroundColor: buttonBgColor } : {}),
                  ...(!isOutOfStock && (buttonTextColor || buttonBgColor) ? { 
                    color: buttonTextColor || (isDarkColor(buttonBgColor) ? "#ffffff" : "#0A1128") 
                  } : {}),
                }}
                className={`hidden md:block absolute inset-x-0 bottom-0 py-2.5 px-3 text-[10px] sm:text-[11px] lg:text-xs lg:py-3 font-sans tracking-widest uppercase font-semibold text-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer pointer-events-auto z-10 ${
                  buttonBgColor
                    ? "hover:opacity-95"
                    : "bg-neutral-900/85 dark:bg-white/90 text-white dark:text-neutral-900"
                }`}
              >
                {isOutOfStock
                  ? t("out_of_stock", "Agotado")
                  : isCustomProduct
                  ? t("request_custom_order", "Solicitar por encargo")
                  : `+ ${buttonText ? translate(buttonText) : t("add", "Añadir a la cesta")}`}
              </button>
            )}
          </div>

          {/* INFORMACIÓN EDITORIAL MINIMALISTA */}
          <div className="pt-2.5 pb-1 flex flex-col items-start text-left space-y-0.5 w-full">
            {/* LÍNEA 1: NOMBRE EN MAYÚSCULAS BOLD */}
            {isInteractive ? (
              <Link href={productHref} className="block w-full">
                <h3 className="text-xs sm:text-[13px] font-bold font-sans tracking-[0.04em] uppercase text-neutral-900 dark:text-neutral-100 line-clamp-1 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors leading-snug">
                  {translate(product.name)}
                </h3>
              </Link>
            ) : (
              <h3 className="text-xs sm:text-[13px] font-bold font-sans tracking-[0.04em] uppercase text-neutral-900 dark:text-neutral-100 line-clamp-1 leading-snug">
                {translate(product.name)}
              </h3>
            )}

            {/* LÍNEA 2: DETALLES / CORTE / CATEGORÍA / TALLAS DISPONIBLES */}
            <p className="text-[10px] sm:text-[11px] font-sans font-normal uppercase tracking-[0.04em] text-neutral-500 dark:text-neutral-400 truncate w-full">
              {product.subtitle
                ? translate(product.subtitle).toUpperCase()
                : isCustomProduct
                ? (Array.isArray(product.sizes) && product.sizes.length > 0 ? `TALLAS DISPONIBLES: ${product.sizes.join(', ')}` : "CONFECCIÓN POR ENCARGO")
                : product.category
                ? translate(product.category).toUpperCase()
                : (product.brand ? product.brand.toUpperCase() : "EDICIÓN EXCLUSIVA")}
            </p>

            {/* LÍNEA 3: PRECIO Y EL BOTÓN + LIMPIO SIN BOTÓN REDONDEADO */}
            <div className="flex items-center justify-between w-full pt-1">
              <div className="flex items-baseline gap-1.5 leading-tight">
                {hasDiscount && (
                  <span
                    suppressHydrationWarning
                    className="text-[10px] sm:text-[11px] font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight"
                  >
                    {formatCurrency(originalPrice)}
                  </span>
                )}
                <span
                  suppressHydrationWarning
                  className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-neutral-100"
                >
                  {formatCurrency(price)}
                </span>
              </div>

              {showQuickAdd && (
                <button
                  type="button"
                  onClick={handleQuickAdd}
                  disabled={isOutOfStock}
                  className={`cursor-pointer transition-colors select-none p-0 bg-transparent border-0 shadow-none outline-none ${
                    isEffectiveMobile
                      ? "w-7 h-7 flex items-center justify-center text-xl font-mono font-light text-neutral-900 dark:text-neutral-100 hover:text-[#FF5E00] dark:hover:text-[#FF5E00] active:scale-90"
                      : buttonBgColor
                      ? "text-[10px] sm:text-[11px] lg:text-xs font-heading uppercase tracking-[0.08em] font-bold px-2 lg:px-2.5 py-0.5 lg:py-1 rounded-none hover:opacity-90 shadow-2xs"
                      : "text-[10px] sm:text-[11px] lg:text-xs font-heading uppercase tracking-[0.08em] font-bold px-2 lg:px-2.5 py-0.5 lg:py-1 rounded-none bg-[#0A1128] text-white dark:bg-white dark:text-[#0A1128] hover:opacity-90 shadow-2xs"
                  }`}
                  style={{
                    ...(!isEffectiveMobile && !isOutOfStock && buttonBgColor ? { backgroundColor: buttonBgColor } : {}),
                    ...(!isEffectiveMobile && !isOutOfStock && (buttonTextColor || buttonBgColor) ? { 
                      color: buttonTextColor || (isDarkColor(buttonBgColor) ? "#ffffff" : "#0A1128") 
                    } : {}),
                  }}
                  aria-label={
                    isOutOfStock
                      ? `${t("product_out_of_stock", "Producto agotado")}: ${product.name}`
                      : isCustomProduct
                      ? `${t("request_custom_order", "Solicitar por encargo")}: ${product.name}`
                      : `${buttonText || t("add", "Añadir")} ${product.name}`
                  }
                >
                  {isOutOfStock ? (
                    <span className="text-[10px] text-neutral-400">{isEffectiveMobile ? "✕" : t("out_of_stock", "Agotado")}</span>
                  ) : isEffectiveMobile ? (
                    <span className="text-xl font-mono leading-none font-normal">+</span>
                  ) : isCustomProduct ? (
                    <span>{t("request_custom_order", "Por encargo")} →</span>
                  ) : (
                    <span>+ {buttonText ? translate(buttonText) : t("add", "Añadir")}</span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {isCustomProduct ? (
          <CustomOrderModal
            isOpen={isCustomOrderModalOpen}
            onClose={() => setIsCustomOrderModalOpen(false)}
            product={product}
            initialSize={Array.isArray(product.sizes) && product.sizes.length > 0 ? product.sizes[0] : ""}
            initialType="custom_tailored"
          />
        ) : (
          <QuickAddModal
            isOpen={isQuickModalOpen}
            onClose={() => setIsQuickModalOpen(false)}
            product={product}
            initialVariant={variant}
          />
        )}
      </>
    );
  }

  const cardContent = (
    <div className={`w-full h-full flex flex-col justify-between overflow-hidden ${
      isEffectiveMobile 
        ? 'bg-transparent border-0 shadow-none ring-0 p-0 rounded-none' 
        : cardStyle === 'double_bezel' ? 'bg-white dark:bg-neutral-900 rounded-[calc(1.4rem-0.375rem)] shadow-2xs' : ''
    }`}>
      <div className={`w-full flex items-center justify-center relative ${
        isEffectiveMobile ? 'p-0 bg-transparent' : 'p-2.5 bg-neutral-50/70 dark:bg-neutral-950/40'
      }`}>
        {/* Badge superior: Bajo Pedido o Badge promocional */}
        {isCustomProduct ? (
          <span className="absolute top-3 left-3 z-10 bg-amber-500 text-black text-[10px] font-mono font-bold px-2 py-0.5 rounded-sm shadow-xs tracking-wider uppercase">
            Bajo Pedido
          </span>
        ) : showBadge && badge ? (
          <span className="absolute top-3 left-3 z-10 bg-gradient-to-r from-[#FF5E00] to-[#FFC000] text-black text-[10px] font-sans font-extrabold px-2 py-0.5 rounded-sm shadow-xs tracking-wider uppercase">
            {stripEmojis(translate(badge))}
          </span>
        ) : null}

        <div 
          className={`w-full bg-white dark:bg-neutral-900 flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] md:group-hover:scale-[1.015] relative overflow-hidden ${
            isEffectiveMobile ? 'aspect-square border-0 rounded-none shadow-none' : `border border-neutral-200/50 dark:border-neutral-800 shadow-2xs ${shapeInfo.className}`
          }`}
          style={isEffectiveMobile ? {} : shapeInfo.style}
        >
          {isInteractive ? (
            <Link href={productHref} className="w-full h-full block">
              {image ? (
                <img
                  src={image}
                  alt={product.name}
                  className="h-full w-full object-cover object-center pointer-events-none"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="text-neutral-400 text-xs font-mono">{t("no_image", "Sin imagen")}</span>
                </div>
              )}
            </Link>
          ) : image ? (
            <img
              src={image}
              alt={product.name}
              className="h-full w-full object-cover object-center pointer-events-none"
              loading="lazy"
            />
          ) : (
            <span className="text-neutral-400 text-xs font-mono">{t("no_image", "Sin imagen")}</span>
          )}

          {/* Flechas y puntos de cambio de foto si el producto tiene varias fotos */}
          {cardImages.length > 1 && !isEffectiveMobile && (
            <>
              <button
                type="button"
                onClick={handlePrevCardImage}
                style={{ top: 'calc(50% - 12px)' }}
                className="absolute left-1.5 w-6 h-6 rounded-full bg-white/85 hover:bg-white text-neutral-800 shadow-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 cursor-pointer no-tactile-transform hover:!transform-none active:!transform-none"
                title="Foto anterior"
                aria-label="Foto anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5 -ml-0.5" />
              </button>
              <button
                type="button"
                onClick={handleNextCardImage}
                style={{ top: 'calc(50% - 12px)' }}
                className="absolute right-1.5 w-6 h-6 rounded-full bg-white/85 hover:bg-white text-neutral-800 shadow-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 cursor-pointer no-tactile-transform hover:!transform-none active:!transform-none"
                title="Foto siguiente"
                aria-label="Foto siguiente"
              >
                <ChevronRight className="w-3.5 h-3.5 -mr-0.5" />
              </button>

              <div className="absolute bottom-1.5 inset-x-0 flex justify-center items-center gap-1 z-10 pointer-events-auto">
                {cardImages.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setCurrentCardImgIdx(dotIdx);
                    }}
                    className={`h-1 rounded-full transition-all cursor-pointer ${
                      currentCardImgIdx === dotIdx ? 'w-3.5 bg-neutral-900 shadow-xs' : 'w-1 bg-neutral-900/30 hover:bg-neutral-900/60'
                    }`}
                    aria-label={`${t("go_to_photo", "Ir a foto")} ${dotIdx + 1}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col flex-grow justify-between space-y-3">
        <div>
          {showCategoryPill && product.category && (
            <p className="text-[10px] uppercase font-sans font-medium tracking-widest text-neutral-400 dark:text-neutral-500 mb-0.5">
              {translate(product.category)}
            </p>
          )}

          {isInteractive ? (
            <Link href={productHref} className="block">
              <h3 className="text-sm font-heading font-bold text-neutral-900 dark:text-neutral-100 line-clamp-2 transition-colors hover:text-[#FF5E00] dark:hover:text-[#FF5E00]">
                {translate(product.name)}
              </h3>
            </Link>
          ) : (
            <h3 className="text-sm font-heading font-bold text-neutral-900 dark:text-neutral-100 line-clamp-2 transition-colors group-hover:text-[#FF5E00] dark:group-hover:text-[#FF5E00]">
              {translate(product.name)}
            </h3>
          )}

          {/* Ranking de estrellas 0 a 5 si está activo */}
          {showRating && (reviewCount > 0 ? (
            <div className="flex items-center gap-1.5 mt-1.5">
              <div className="flex text-amber-400 text-xs tracking-tighter" aria-label={`${rating.toFixed(1)} ${t("rating_out_of", "sobre 5")}`}>
                {"★".repeat(roundedStars) + "☆".repeat(5 - roundedStars)}
              </div>
              <span className="text-[11px] text-neutral-800 dark:text-neutral-200 font-bold">
                {rating.toFixed(1)}
              </span>
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                ({reviewCount})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 mt-1.5">
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-medium">
                {t("no_reviews", "Sin valoraciones")}
              </span>
            </div>
          ))}

          {product.description && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 mt-1.5 leading-relaxed">
              {translate(product.description.replace(/<[^>]*>?/gm, ''))}
            </p>
          )}
        </div>

        {/* Footer de la tarjeta con precio y botón "+ Añadir" */}
        <div className={`pt-2 flex items-center justify-between ${isEffectiveMobile ? 'border-0 pt-1' : 'border-t border-neutral-100 dark:border-neutral-800'}`}>
          <div className="flex items-baseline gap-1.5 flex-wrap leading-tight">
            {hasDiscount && (
              <span
                suppressHydrationWarning
                className="text-[11px] sm:text-xs font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight"
              >
                {formatCurrency(originalPrice)}
              </span>
            )}
            <span
              suppressHydrationWarning
              className="text-base font-bold text-neutral-900 dark:text-neutral-100"
            >
              {formatCurrency(price)}
            </span>
          </div>
          
          {showQuickAdd && (
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={isOutOfStock}
              style={{
                ...(!isEffectiveMobile && !isOutOfStock && buttonBgColor ? { backgroundColor: buttonBgColor } : {}),
                ...(!isEffectiveMobile && !isOutOfStock && (buttonTextColor || buttonBgColor) ? { 
                  color: buttonTextColor || (isDarkColor(buttonBgColor) ? "#ffffff" : "#0A1128") 
                } : {}),
              }}
              className={`cursor-pointer transition-colors select-none ${
                isEffectiveMobile
                  ? "w-7 h-7 flex items-center justify-center text-xl font-mono font-light text-neutral-900 dark:text-neutral-100 hover:text-[#FF5E00] dark:hover:text-[#FF5E00] active:scale-90 p-0 bg-transparent border-0 shadow-none outline-none"
                  : `tactile-btn text-xs lg:text-sm font-heading uppercase tracking-[0.06em] font-bold px-3 py-1.5 lg:px-4 lg:py-2 ${buttonRadius} flex items-center gap-1.5 transition-all duration-200 ${
                      isOutOfStock
                        ? "bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 border border-neutral-200 dark:border-neutral-700 cursor-not-allowed opacity-60"
                        : isCustomProduct
                        ? "bg-gradient-to-r from-[#FF5E00] to-[#FF8700] hover:from-[#FF8700] hover:to-[#FFC000] text-black font-bold shadow-2xs"
                        : buttonBgColor
                        ? "hover:opacity-90 shadow-2xs"
                        : "bg-[#0A1128] text-white dark:bg-white dark:text-[#0A1128] hover:bg-[#FF5E00] dark:hover:bg-[#FF5E00] dark:hover:text-white shadow-2xs"
                    }`
              }`}
              aria-label={isOutOfStock ? `${t("product_out_of_stock", "Producto agotado")}: ${product.name}` : isCustomProduct ? `${t("request_custom_order", "Solicitar por encargo")}: ${product.name}` : `${buttonText || t("add", "Añadir")} ${product.name}`}
            >
              {isOutOfStock ? (
                <span className={isEffectiveMobile ? "text-[10px] text-neutral-400" : ""}>{isEffectiveMobile ? "✕" : t("out_of_stock", "Agotado")}</span>
              ) : isEffectiveMobile ? (
                <span className="text-xl font-mono leading-none font-normal">+</span>
              ) : isCustomProduct ? (
                <>
                  <span className="text-sm leading-none font-normal">✂️</span>
                  <span>{t("request_custom_order", "Solicitar por encargo")}</span>
                </>
              ) : (
                <>
                  <span className="text-sm leading-none font-normal">+</span>
                  <span>{buttonText ? translate(buttonText) : t("add", "Añadir")}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div
        ref={cardRef}
        className={`group flex flex-col overflow-hidden relative ${
          isEffectiveMobile
            ? "border-0 bg-transparent shadow-none ring-0 p-0 rounded-none w-full select-none"
            : `tactile-card ${cardStyle === 'double_bezel' ? 'rounded-[1.4rem]' : outerCardBorder} ${styleClasses}`
        }`}
      >
        {cardContent}
      </div>

      {isCustomProduct ? (
        <CustomOrderModal
          isOpen={isCustomOrderModalOpen}
          onClose={() => setIsCustomOrderModalOpen(false)}
          product={product}
          initialSize={Array.isArray(product.sizes) && product.sizes.length > 0 ? product.sizes[0] : ""}
          initialType="custom_tailored"
        />
      ) : (
        <QuickAddModal
          isOpen={isQuickModalOpen}
          onClose={() => setIsQuickModalOpen(false)}
          product={product}
          initialVariant={variant}
        />
      )}
    </>
  );
}
