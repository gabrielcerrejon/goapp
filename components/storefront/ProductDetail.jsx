"use client";

import { useState, useRef, useEffect } from "react";
import VariantSelector from "./VariantSelector";
import CustomOrderModal from "./CustomOrderModal";
import QuantitySelector from "./QuantitySelector";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import { useStoreConfig } from "@/hooks/useStoreConfig";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import { addReview, checkUserHasPurchasedProduct, replyToReview, deleteAdminReply } from "@/services/reviews";
import { ChevronLeft, ChevronRight, CornerDownRight, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from "@/lib/constants/avatars";
import useCart from "@/hooks/useCart";



export default function ProductDetail({
  product,
  variants = [],
  reviews = [],
  onAddToCart,
  onAddToWishlist,
  isWishlisted = false,
}) {
  const storeConfig = useStoreConfig();
  const { formatCurrency } = useCurrency();
  const { t, translate, locale } = useI18n('Product');
  const { items: cartItems } = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState(variants[0]?.id || "");
  const [selectedOptionIndex, setSelectedOptionIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [isCustomOrderModalOpen, setIsCustomOrderModalOpen] = useState(false);
  const [customOrderInitialSize, setCustomOrderInitialSize] = useState("");

  // Carrusel / Slider de imágenes (hasta 5 fotos deslizables)
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState(null);
  const [touchEndX, setTouchEndX] = useState(null);

  const rawImages = Array.isArray(product?.images) ? product.images : [];
  const images = Array.from(new Set(rawImages.filter(img => typeof img === 'string' && img.trim().length > 0)));

  // Proporción de aspecto (aspect ratio) dinámico para respetar recortes de producto (3:4, 4:5, etc.)
  const [imageAspectRatios, setImageAspectRatios] = useState({});

  useEffect(() => {
    images.forEach((src, idx) => {
      if (!src) return;
      const img = new Image();
      img.src = src;
      if (img.complete && img.naturalWidth && img.naturalHeight) {
        const ratio = Number((img.naturalWidth / img.naturalHeight).toFixed(4));
        setImageAspectRatios((prev) => (prev[idx] === ratio ? prev : { ...prev, [idx]: ratio }));
      } else {
        img.onload = () => {
          if (img.naturalWidth && img.naturalHeight) {
            const ratio = Number((img.naturalWidth / img.naturalHeight).toFixed(4));
            setImageAspectRatios((prev) => (prev[idx] === ratio ? prev : { ...prev, [idx]: ratio }));
          }
        };
      }
    });
  }, [images]);

  const handleImageLoad = (idx, e) => {
    const { naturalWidth, naturalHeight } = e.target;
    if (naturalWidth && naturalHeight) {
      const ratio = Number((naturalWidth / naturalHeight).toFixed(4));
      setImageAspectRatios((prev) => (prev[idx] === ratio ? prev : { ...prev, [idx]: ratio }));
    }
  };

  // Relación de aspecto estable para la galería principal de la prenda
  // Permanece invariable al pasar de una foto a otra para que el contenedor y los botones no salten reactivamente
  const galleryAspectRatio =
    (product?.aspectRatio ? Number(product.aspectRatio) : null) ||
    imageAspectRatios[0] ||
    (3 / 4);

  const handleTouchStart = (e) => {
    setTouchEndX(null);
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e) => {
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStartX || !touchEndX) return;
    const distance = touchStartX - touchEndX;
    const minSwipeDistance = 40;
    if (distance > minSwipeDistance && activeImageIndex < images.length - 1) {
      setActiveImageIndex((prev) => prev + 1);
    } else if (distance < -minSwipeDistance && activeImageIndex > 0) {
      setActiveImageIndex((prev) => prev - 1);
    }
  };

  const handlePrevImage = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActiveImageIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1));
  };

  const handleNextImage = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActiveImageIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0));
  };

  // Gestión de Reseñas locales e interactivas
  const { user, isAdmin } = useAuth();
  const { userData } = useUser(user?.uid);
  const [localReviews, setLocalReviews] = useState(reviews || []);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewAuthor, setReviewAuthor] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [isUserVerifiedBuyer, setIsUserVerifiedBuyer] = useState(false);
  const [activeReplyId, setActiveReplyId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  const businessName = storeConfig?.storeName || "Corux";

  const handleOpenReply = (review) => {
    setActiveReplyId(review.id);
    setReplyText(review.adminReply || "");
  };

  const handleCancelReply = () => {
    setActiveReplyId(null);
    setReplyText("");
  };

  const handleSaveReply = async (review) => {
    if (!replyText.trim()) {
      toast.error("Por favor, escribe el texto de respuesta");
      return;
    }
    setIsSubmittingReply(true);
    try {
      await replyToReview(product.id, review.id, replyText.trim(), businessName);
      setLocalReviews((prev) =>
        prev.map((r) =>
          r.id === review.id
            ? { ...r, adminReply: replyText.trim(), repliedAt: Date.now(), adminAuthor: businessName }
            : r
        )
      );
      toast.success("{t('company_reply', 'Respuesta de la empresa')} guardada");
      setActiveReplyId(null);
      setReplyText("");
    } catch (err) {
      console.error(err);
      toast.error("Error al guardar la respuesta");
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleDeleteReply = async (review) => {
    if (!confirm("¿Deseas eliminar la respuesta de la empresa?")) return;
    try {
      await deleteAdminReply(product.id, review.id);
      setLocalReviews((prev) =>
        prev.map((r) => {
          if (r.id === review.id) {
            const copy = { ...r };
            delete copy.adminReply;
            delete copy.repliedAt;
            delete copy.adminAuthor;
            return copy;
          }
          return r;
        })
      );
      toast.success("Respuesta eliminada");
    } catch (err) {
      toast.error("Error al eliminar la respuesta");
    }
  };

  useEffect(() => {
    let isMounted = true;
    if (user && product?.id) {
      checkUserHasPurchasedProduct(user, product.id)
        .then((verified) => {
          if (isMounted) setIsUserVerifiedBuyer(Boolean(verified));
        })
        .catch(() => {
          if (isMounted) setIsUserVerifiedBuyer(false);
        });
    } else {
      setIsUserVerifiedBuyer(false);
    }
    return () => { isMounted = false; };
  }, [user, product?.id]);

  useEffect(() => {
    if (Array.isArray(reviews)) {
      setLocalReviews(reviews);
    }
  }, [reviews]);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      toast.error("Por favor, escribe un breve comentario");
      return;
    }
    setIsSubmittingReview(true);
    try {
      const fallbackName = user?.displayName || user?.email?.split('@')[0] || (isUserVerifiedBuyer ? "Comprador Verificado" : "Cliente");
      const userAvatar = resolveAvatarUrl(userData?.avatarUrl);
      const newRev = {
        authorName: reviewAuthor.trim() || fallbackName,
        authorPhoto: userAvatar,
        rating: Number(reviewRating),
        comment: reviewComment.trim(),
        deliveryExperience: isUserVerifiedBuyer ? "Taquilla InPost rápida y cómoda" : "",
      };
      
      // addReview verificará automáticamente en la base de datos de pedidos
      const res = await addReview(product.id, newRev, user);
      toast.success("¡Gracias por tu valoración!");
      
      const savedReview = res && res.id && res.rating ? res : { 
        ...newRev, 
        id: res?.id || 'rev-' + Date.now(), 
        authorPhoto: userAvatar,
        verifiedPurchase: res?.verifiedPurchase !== undefined ? res.verifiedPurchase : isUserVerifiedBuyer, 
        createdAt: Date.now() 
      };

      setLocalReviews(prev => [
        savedReview,
        ...prev.filter(r => r.id !== savedReview.id)
      ]);
      setShowReviewForm(false);
      setReviewComment("");
      setReviewAuthor("");
    } catch (err) {
      toast.error("Error al enviar la reseña");
    } finally {
      setIsSubmittingReview(false);
    }
  };



  if (!product) return null;

  const isVariantsMode = product.hasVariants && variants.length > 0;

  // Si estamos en modo variantes, usamos la seleccionada. Si no, usamos el producto base.
  const activeEntity = isVariantsMode
    ? variants.find((v) => v.id === selectedVariantId) || variants[0]
    : product;

  // Chequeamos si el ente activo (producto o variante) tiene opciones configuradas
  const activeOptions =
    (activeEntity && Array.isArray(activeEntity.options) && activeEntity.options.length > 0)
      ? activeEntity.options
      : (product && Array.isArray(product.options) && product.options.length > 0)
      ? product.options
      : (Array.isArray(product?.sizes) && product.sizes.length > 0)
      ? product.sizes.map((size) => ({
          name: "Talla",
          value: size,
          stock: typeof product.stock === "number" ? product.stock : 10,
        }))
      : [];

  const hasArrayOptions = activeOptions.length > 0;

  const currentOpt = hasArrayOptions
    ? (activeOptions[selectedOptionIndex] || activeOptions[0])
    : null;
  const currentOptVal = currentOpt?.value || null;
  const targetEntityId = isVariantsMode ? activeEntity?.id : product.id;

  let maxStock = 99;
  if (hasArrayOptions && currentOpt) {
    if (currentOpt.stock !== undefined && currentOpt.stock !== null && currentOpt.stock !== "") {
      maxStock = Math.max(0, Number(currentOpt.stock));
    } else if (typeof currentOpt.totalStock === "number") {
      maxStock = Math.max(0, Number(currentOpt.totalStock));
    } else {
      maxStock = 99;
    }
  } else if (activeEntity?.stock !== undefined && activeEntity?.stock !== null && activeEntity?.stock !== "") {
    maxStock = Math.max(0, Number(activeEntity.stock));
  } else if (typeof activeEntity?.totalStock === "number") {
    maxStock = Math.max(0, Number(activeEntity.totalStock));
  } else if (product?.stock !== undefined && product?.stock !== null && product?.stock !== "") {
    maxStock = Math.max(0, Number(product.stock));
  }

  const inCartItem = (cartItems || []).find((i) => {
    if (isVariantsMode && targetEntityId && (i.variantId === targetEntityId || i.id === targetEntityId)) return true;
    if (i.productId === product.id) {
      if (currentOptVal) {
        return i.reservedOptionValue === currentOptVal || i.options?.[0]?.value === currentOptVal;
      }
      return true;
    }
    return false;
  });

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
  const quantityInCart = inCartItem ? (inCartItem.quantity || 0) : 0;
  const remainingStock = isCustomProduct ? 99 : Math.max(0, maxStock - quantityInCart);
  const isOutOfStock = !isCustomProduct && (maxStock <= 0 || remainingStock <= 0);

  const handleAddToCart = async () => {
    if (isAdding || isCustomProduct || isOutOfStock || remainingStock <= 0) return;
    setIsAdding(true);
    let optionData = null;
    if (hasArrayOptions) {
      optionData = activeOptions[selectedOptionIndex] || activeOptions[0];
    }
    const safeQty = Math.min(quantity, remainingStock);

    try {
      if (!isVariantsMode) {
        await onAddToCart(product.id, safeQty, optionData, { isSimpleProduct: true, stock: maxStock, availableStock: maxStock });
      } else {
        await onAddToCart(activeEntity?.id, safeQty, optionData, { isSimpleProduct: false, stock: maxStock, availableStock: maxStock });
      }
    } finally {
      setIsAdding(false);
    }
  };

  const displayPrice = activeEntity ? activeEntity.price : 0;
  const originalPrice = activeEntity?.originalPrice ?? activeEntity?.compareAtPrice ?? product?.originalPrice ?? product?.compareAtPrice ?? null;
  const hasDiscount = Number(originalPrice) > Number(displayPrice);

  // Cálculo de rating para el producto
  const reviewList = Array.isArray(localReviews) ? localReviews : [];
  const hasReviews = reviewList.length > 0;
  const calculatedRating = hasReviews
    ? Number((reviewList.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviewList.length).toFixed(1))
    : 0;
  const roundedStars = Math.min(5, Math.max(0, Math.round(calculatedRating)));

  return (
    <div className="space-y-12">
      <div className="grid md:grid-cols-2 gap-8">
        {/* Image Gallery / Carrusel Deslizable */}
        <div className="space-y-3">
          <div 
            className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-2xl overflow-hidden relative border border-neutral-200/80 dark:border-neutral-800 group select-none shadow-xs [touch-action:pan-y]"
            style={{
              aspectRatio: `${galleryAspectRatio}`,
              maxHeight: '85vh',
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {images.length > 0 ? (
              <div 
                className="w-full h-full flex transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${activeImageIndex * 100}%)` }}
              >
                {images.map((img, idx) => (
                  <div key={idx} className="w-full h-full flex-shrink-0 relative bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center">
                    <img
                      src={img}
                      alt={`${product.name} ${idx + 1}`}
                      className="object-cover w-full h-full pointer-events-none"
                      loading={idx === 0 ? "eager" : "lazy"}
                      onLoad={(e) => handleImageLoad(idx, e)}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="w-full h-full min-h-[300px] flex items-center justify-center text-neutral-400 font-mono text-xs">
                Sin imagen
              </div>
            )}

            {/* Flechas de navegación (visibles si hay más de 1 imagen y solo al situar el ratón encima) */}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrevImage}
                  style={{ top: 'calc(50% - 18px)' }}
                  className="absolute left-3 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-neutral-900 shadow-md backdrop-blur-xs flex items-center justify-center transition-opacity duration-200 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto z-10 cursor-pointer no-tactile-transform hover:!transform-none active:!transform-none"
                  aria-label="Foto anterior"
                >
                  <ChevronLeft className="w-5 h-5 -ml-0.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextImage}
                  style={{ top: 'calc(50% - 18px)' }}
                  className="absolute right-3 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-neutral-900 shadow-md backdrop-blur-xs flex items-center justify-center transition-opacity duration-200 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto z-10 cursor-pointer no-tactile-transform hover:!transform-none active:!transform-none"
                  aria-label="Foto siguiente"
                >
                  <ChevronRight className="w-5 h-5 -mr-0.5" />
                </button>

                {/* Badge contador de fotos flotante */}
                <div className="absolute top-3 right-3 z-10 bg-neutral-900/75 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full shadow-xs tracking-wider">
                  {activeImageIndex + 1} / {images.length}
                </div>

                {/* Puntos (dots) de navegación en la base de la imagen */}
                <div className="absolute bottom-3 inset-x-0 flex justify-center items-center gap-1.5 z-10 pointer-events-none">
                  {images.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        activeImageIndex === idx 
                          ? 'w-5 bg-white shadow-xs' 
                          : 'w-1.5 bg-white/50 backdrop-blur-xs'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Fila de miniaturas clickables sincronizadas */}
          {images.length > 1 && (
            <div className="flex flex-row items-center gap-2.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar flex-nowrap">
              {images.map((img, i) => {
                const thumbRatio = imageAspectRatios[i] || galleryAspectRatio;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveImageIndex(i)}
                    style={{ aspectRatio: `${thumbRatio}` }}
                    className={`h-16 sm:h-20 rounded-xl overflow-hidden shrink-0 transition-all border-2 cursor-pointer ${
                      activeImageIndex === i 
                        ? 'border-neutral-900 dark:border-white ring-2 ring-neutral-900/20 dark:ring-white/20 scale-[1.02] shadow-xs' 
                        : 'border-neutral-200/80 dark:border-neutral-800 opacity-60 hover:opacity-100 hover:border-neutral-400 dark:hover:border-neutral-600'
                    }`}
                    aria-label={`Ver foto ${i + 1}`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} miniatura ${i + 1}`}
                      className="w-full h-full object-cover block pointer-events-none"
                      loading="lazy"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="space-y-6">
          <div>
            {/* Ranking de estrellas (0 a 5) */}
            {hasReviews ? (
              <div className="flex items-center gap-2 mb-2">
                <div className="flex text-amber-400 text-sm tracking-tight" aria-label={`Calificación: ${calculatedRating.toFixed(1)} sobre 5`}>
                  {"★".repeat(roundedStars) + "☆".repeat(5 - roundedStars)}
                </div>
                <span className="text-xs font-bold text-neutral-900">
                  {calculatedRating.toFixed(1)} / 5.0
                </span>
                <span className="text-xs text-neutral-400 font-medium">
                  ({reviewList.length} {reviewList.length === 1 ? "opinión verificada" : "opiniones verificadas"})
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-2">
                <div className="flex text-neutral-300 text-sm tracking-tight" aria-label="Sin opiniones aún">
                  ☆☆☆☆☆
                </div>
                <span className="text-xs text-neutral-400 font-medium">
                  Sin opiniones aún
                </span>
              </div>
            )}

            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">{translate(product.name)}</h1>
            <div className="mt-2.5 flex items-baseline gap-3 flex-wrap leading-tight">
              {hasDiscount && (
                <span
                  suppressHydrationWarning
                  className="text-base sm:text-lg font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight"
                >
                  {formatCurrency(originalPrice)}
                </span>
              )}
              <p suppressHydrationWarning className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
                {formatCurrency(displayPrice)}
              </p>
            </div>
          </div>

          <div
            className="prose text-neutral-600 text-sm"
            dangerouslySetInnerHTML={{ __html: translate(product.description || "") }}
          />

          {isVariantsMode && (
            <VariantSelector
              variants={variants}
              selectedVariantId={selectedVariantId}
              onSelect={(id) => {
                setSelectedVariantId(id);
                setSelectedOptionIndex(0);
                setQuantity(1);
              }}
            />
          )}

          {hasArrayOptions && (
            <div className="space-y-5">
              {Object.entries(
                activeOptions.reduce((acc, opt, idx) => {
                  const key = opt.name || "Opciones";
                  if (!acc[key]) acc[key] = [];
                  acc[key].push({ ...opt, originalIndex: idx });
                  return acc;
                }, {})
              ).map(([groupName, opts]) => (
                <div key={groupName} className="space-y-3">
                  <h3 className="text-sm font-medium text-neutral-900">{translate(groupName)}</h3>
                  <div className="flex flex-wrap gap-2">
                    {opts.map((opt) => {
                      const isOptSelected = opt.originalIndex === selectedOptionIndex;
                      const optStockNum = opt.stock !== undefined && opt.stock !== null && opt.stock !== ""
                        ? Number(opt.stock)
                        : (typeof opt.totalStock === "number" ? Number(opt.totalStock) : 99);
                      const optOutOfStock = !isCustomProduct && optStockNum <= 0;
                      return (
                        <button
                          key={opt.originalIndex}
                          type="button"
                          onClick={() => {
                            setSelectedOptionIndex(opt.originalIndex);
                            setQuantity(1);
                            setCustomOrderInitialSize(opt.value);
                          }}
                          className={`relative px-4 py-2 text-sm border rounded-lg transition-colors font-medium cursor-pointer ${
                            isOptSelected
                              ? optOutOfStock
                                ? "border-[#FF5E00] bg-neutral-100 dark:bg-neutral-800 text-[#FF5E00] font-bold shadow-xs ring-2 ring-[#FF5E00]/40"
                                : "border-[#FF5E00] bg-[#FF5E00] text-black font-bold shadow-xs"
                              : optOutOfStock
                              ? "opacity-40 bg-neutral-100 dark:bg-neutral-800/60 text-neutral-400 dark:text-neutral-500 border-neutral-200 dark:border-neutral-700 line-through hover:border-[#FF5E00] hover:text-[#FF5E00]"
                              : "border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:border-[#FF5E00]"
                          }`}
                          title={optOutOfStock ? translate("Talla agotada - Clic para solicitar por encargo") : undefined}
                        >
                          <span>{opt.value}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-1.5 flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        const currentOptOutOfStock = currentOpt && (currentOpt.stock !== undefined && currentOpt.stock !== null && currentOpt.stock !== "" ? Number(currentOpt.stock) <= 0 : false);
                        const outOpt = opts.find((o) => (o.stock !== undefined && o.stock !== null && o.stock !== "" ? Number(o.stock) <= 0 : false));
                        setCustomOrderInitialSize(currentOptOutOfStock ? (currentOpt?.value || "") : (outOpt?.value || ""));
                        setIsCustomOrderModalOpen(true);
                      }}
                      className="text-[#FF5E00] hover:underline font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>✂️</span>
                      <span>{translate("¿No encuentras tu talla o está agotada? Solicitar aquí →")}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col space-y-4">
            <label className="text-sm font-medium text-neutral-900">{t("quantity", "Cantidad")}</label>
            <QuantitySelector quantity={quantity} max={Math.max(1, remainingStock)} onChange={setQuantity} />
            <div className="flex items-center gap-2">
              <span className={`inline-block w-2 h-2 rounded-full ${
                isCustomProduct ? 'bg-amber-500 animate-pulse' : (isOutOfStock ? 'bg-rose-500' : 'bg-emerald-500')
              }`} />
              <span className={`text-xs font-semibold ${
                isCustomProduct ? 'text-amber-600 dark:text-amber-400' : (isOutOfStock ? 'text-rose-600' : 'text-emerald-700')
              }`}>
                {isCustomProduct
                  ? translate("Prenda Bajo Pedido · Confección bajo encargo")
                  : (isOutOfStock
                    ? (quantityInCart > 0 ? translate(`Máximo en tu cesta (${quantityInCart})`) : (currentOpt?.value ? translate(`Talla ${currentOpt.value} agotada`) : t("out_of_stock", "Agotado")))
                    : t("in_stock", "En stock"))}
              </span>
            </div>
          </div>

          <div className="flex space-x-3 pt-2">
            {isCustomProduct ? (
              <button
                type="button"
                data-testid="request-custom-order-btn"
                onClick={() => {
                  setCustomOrderInitialSize(currentOpt?.value || "");
                  setIsCustomOrderModalOpen(true);
                }}
                className="flex-1 bg-gradient-to-r from-[#FF5E00] to-[#FF8700] hover:from-[#FF8700] hover:to-[#FFC000] text-black font-heading font-black px-6 py-3.5 lg:py-4 rounded-none text-sm lg:text-base transition-all duration-200 lg:hover:-translate-y-0.5 lg:active:scale-[0.98] uppercase tracking-[0.12em] cursor-pointer flex items-center justify-center gap-2 border border-black/15"
              >
                <span>✂️</span>
                <span>{t("request_custom_order", "Solicitar por encargo")}</span>
              </button>
            ) : isOutOfStock ? (
              <button
                type="button"
                data-testid="request-custom-order-btn"
                onClick={() => {
                  setCustomOrderInitialSize(currentOpt?.value || "");
                  setIsCustomOrderModalOpen(true);
                }}
                className="flex-1 bg-gradient-to-r from-[#FF5E00] to-[#FF8700] hover:from-[#FF8700] hover:to-[#FFC000] text-black font-heading font-black px-6 py-3.5 lg:py-4 rounded-none text-sm lg:text-base transition-all duration-200 lg:hover:-translate-y-0.5 lg:active:scale-[0.98] uppercase tracking-[0.12em] cursor-pointer flex items-center justify-center gap-2 border border-black/15"
              >
                <span>✂️</span>
                <span>{t("request_custom_order", "Solicitar por encargo")}</span>
              </button>
            ) : (
              <button
                onClick={handleAddToCart}
                data-testid="add-to-cart-btn"
                disabled={isAdding}
                className="flex-1 bg-[#0A1128] dark:bg-white hover:bg-[#FF5E00] dark:hover:bg-[#FF5E00] text-white dark:text-neutral-950 hover:text-black dark:hover:text-black font-heading font-black px-6 py-3.5 lg:py-4 rounded-none text-sm lg:text-base lg:hover:-translate-y-0.5 lg:active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 border border-black/20 dark:border-white/20 uppercase tracking-[0.12em] cursor-pointer flex items-center justify-center gap-2"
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
                  t("add_to_cart", "Añadir a la Cesta")
                )}
              </button>
            )}
            <button
              onClick={() => onAddToWishlist(product.id)}
              className={`p-3.5 lg:p-4 border rounded-none transition-all duration-200 flex items-center justify-center group ${
                isWishlisted
                  ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-500"
                  : "border-black/20 dark:border-white/20 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:border-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-500"
              }`}
              title="Añadir a deseos"
            >
              <svg
                className={`w-5 h-5 lg:w-6 lg:h-6 transition-transform duration-300 ${
                  isWishlisted ? "scale-110" : "group-hover:scale-110"
                }`}
                fill={isWishlisted ? "currentColor" : "none"}
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth={isWishlisted ? 1.5 : 2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
                />
              </svg>
            </button>
          </div>

          {/* Características y Especificaciones Técnicas */}
          {(() => {
            const validCharacteristics = Object.entries(product.characteristics || {}).filter(
              ([key, val]) => val !== undefined && val !== null && String(val).trim().length > 0
            );
            const validFeatures = (product.features || []).filter(
              (feat) => feat && String(feat).trim().length > 0
            );
            const hasSpecifications = validCharacteristics.length > 0 || validFeatures.length > 0;

            if (!hasSpecifications) return null;

            return (
              <div className="pt-6 border-t border-neutral-200/80 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                  {translate("Características y Detalles")}
                </h3>

                {validFeatures.length > 0 && (
                  <ul className="space-y-2 text-xs text-neutral-600">
                    {validFeatures.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-neutral-900 font-bold shrink-0">•</span>
                        <span>{translate(feat)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {validCharacteristics.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    {validCharacteristics.map(([key, val]) => (
                      <div key={key} className="p-2.5 rounded-lg bg-neutral-50/80 border border-neutral-200/60 text-xs">
                        <span className="text-neutral-500 capitalize block text-[11px] font-medium">
                          {translate(key)}
                        </span>
                        <span className="text-neutral-900 font-semibold">
                          {String(val)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Pestaña / Sección de Opiniones y Ranking de Clientes */}
      <div className="border-t border-neutral-200 pt-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-neutral-900">
              Opiniones y Valoraciones ({reviewList.length})
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Valoraciones reales emitidas por clientes de esta prenda.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowReviewForm(prev => !prev)}
              className="px-4 py-2 lg:px-5 lg:py-2.5 bg-neutral-950 hover:bg-[#FF5E00] dark:bg-white dark:hover:bg-[#FF5E00] text-white hover:text-black dark:text-neutral-950 dark:hover:text-black rounded-none font-heading uppercase tracking-[0.08em] text-xs lg:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              <span>{showReviewForm ? "Cerrar formulario" : "Escribir opinión"}</span>
            </button>

            <div className="flex items-center gap-3 p-2.5 px-3.5 bg-neutral-50 rounded-xl border border-neutral-200">
              <div className="text-2xl font-black text-neutral-900">
                {hasReviews ? calculatedRating.toFixed(1) : "—"}
              </div>
              <div>
                <div className={`flex text-xs ${hasReviews ? "text-amber-400" : "text-neutral-300"}`}>
                  {hasReviews ? ("★".repeat(roundedStars) + "☆".repeat(5 - roundedStars)) : "☆☆☆☆☆"}
                </div>
                <p className="text-[11px] text-neutral-500">
                  {hasReviews ? "Satisfacción prenda" : "Sin valoraciones"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Formulario desplegable para emitir opinión */}
        {showReviewForm && (
          <form onSubmit={handleSubmitReview} className="p-5 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-4 transition-all">
            <h3 className="text-sm font-bold text-neutral-900">Publicar opinión sobre {product.name}</h3>

            <div className="p-3 rounded-xl border text-xs bg-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {isUserVerifiedBuyer ? (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                    <span className="text-emerald-800 font-semibold">
                      ✓ Compra verificada detectada en tu historial para este producto
                    </span>
                  </>
                ) : user ? (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0"></span>
                    <span className="text-neutral-600">
                      Opinión estándar (no se ha registrado un pedido de este producto en tu cuenta)
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-neutral-300 shrink-0"></span>
                    <span className="text-neutral-500">
                      Opinión general (inicia sesión si compraste esta prenda para verificarla)
                    </span>
                  </>
                )}
              </div>
              {isUserVerifiedBuyer && (
                <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0">
                  Verificado
                </span>
              )}
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Tu nombre o alias</label>
                <input
                  type="text"
                  placeholder="Ej: Marcos D."
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  className="w-full text-xs px-3 py-2 bg-white rounded-lg border border-neutral-300 focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Calificación</label>
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className={`text-lg transition-transform hover:scale-110 ${
                        star <= reviewRating ? "text-amber-400" : "text-neutral-300"
                      }`}
                    >
                      ★
                    </button>
                  ))}
                  <span className="text-xs text-neutral-600 font-semibold ml-2">{reviewRating} de 5 estrellas</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Tu valoración</label>
              <textarea
                rows={3}
                required
                placeholder="¿Qué tal te ha parecido la calidad del tejido, el corte o la entrega?"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full text-xs p-3 bg-white rounded-lg border border-neutral-300 focus:outline-none focus:border-neutral-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowReviewForm(false)}
                className="px-3.5 py-1.5 rounded-none border border-black/20 dark:border-white/20 text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white font-heading uppercase tracking-[0.08em] font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmittingReview}
                className="px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 rounded-none text-xs font-heading uppercase tracking-[0.08em] font-bold hover:bg-neutral-800 dark:hover:bg-neutral-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isSubmittingReview ? "Publicando..." : "Publicar opinión"}
              </button>
            </div>
          </form>
        )}

        {/* Listado de Reviews */}
        {reviewList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviewList.map((rev, idx) => (
              <div
                key={rev.id || idx}
                className="p-4 bg-white rounded-xl border border-neutral-200 space-y-3 shadow-2xs flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={resolveAvatarUrl(rev.authorPhoto || rev.avatarUrl)}
                        alt={rev.authorName || "Cliente"}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = DEFAULT_AVATAR_URL;
                        }}
                        className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-neutral-200 bg-neutral-100"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs text-neutral-900 truncate">
                            {rev.authorName || rev.displayName || (rev.verifiedPurchase ? "Comprador Verificado" : "Cliente")}
                          </span>
                          {rev.verifiedPurchase && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-medium flex items-center gap-1 shrink-0">
                              <span>✓</span> Compra verificada
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex text-amber-400 text-xs shrink-0">
                      {"★".repeat(Math.round(rev.rating || 5)) + "☆".repeat(5 - Math.round(rev.rating || 5))}
                    </div>
                  </div>

                  <p className="text-xs text-neutral-700 italic">"{rev.comment || rev.message || "Excelente calidad"}"</p>

                  {rev.deliveryExperience && (
                    <p className="text-[11px] text-neutral-400 border-t border-neutral-100 pt-1.5">
                      📍 Entrega: {rev.deliveryExperience}
                    </p>
                  )}
                </div>

                {/* Respuesta oficial de la empresa (estilo exclusivo monochrome, sin colores) */}
                {rev.adminReply && (
                  <div className="mt-3 p-3.5 bg-neutral-100/90 rounded-xl border border-neutral-300 text-xs space-y-2 relative">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm select-none">🏢</span>
                        <span className="font-extrabold text-neutral-900 text-xs tracking-tight">
                          {rev.adminAuthor || businessName}
                        </span>
                        <span className="text-[10px] bg-neutral-900 text-white px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                          Respuesta de la empresa
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {rev.repliedAt && (
                          <span className="text-[10px] text-neutral-500 font-mono">
                            {new Date(rev.repliedAt).toLocaleDateString(locale)}
                          </span>
                        )}
                        {isAdmin && (
                          <div className="flex items-center gap-1.5 ml-2">
                            <button
                              type="button"
                              onClick={() => handleOpenReply(rev)}
                              className="text-[11px] font-semibold text-neutral-600 hover:text-neutral-900 underline cursor-pointer"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteReply(rev)}
                              className="text-neutral-400 hover:text-red-600 p-0.5 cursor-pointer"
                              title="Eliminar respuesta"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="text-neutral-800 leading-relaxed pl-3.5 border-l-2 border-neutral-900 text-xs font-normal">
                      {rev.adminReply}
                    </p>
                  </div>
                )}

                {/* Si no tiene respuesta y el usuario es admin, mostrar botón para responder como la empresa */}
                {isAdmin && !rev.adminReply && activeReplyId !== rev.id && (
                  <div className="mt-2 pt-2 border-t border-neutral-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleOpenReply(rev)}
                      className="inline-flex items-center gap-1 text-[11px] font-heading uppercase tracking-[0.08em] font-bold text-neutral-800 hover:text-neutral-950 px-2.5 py-1 rounded-none bg-neutral-100 border border-black/20 hover:bg-neutral-200 transition-colors cursor-pointer"
                    >
                      <CornerDownRight className="w-3 h-3 text-neutral-700" />
                      <span>Responder como {businessName}</span>
                    </button>
                  </div>
                )}

                {/* Editor inline de respuesta de empresa (solo admin) */}
                {isAdmin && activeReplyId === rev.id && (
                  <div className="mt-3 p-3.5 bg-neutral-100 rounded-xl border border-neutral-300 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-900 flex items-center gap-1.5">
                        <CornerDownRight className="w-3.5 h-3.5 text-neutral-800" />
                        Respuesta oficial de {businessName}
                      </span>
                      <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-semibold">
                        Modo Administrador
                      </span>
                    </div>
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={3}
                      placeholder={`Escribe la respuesta en nombre de ${businessName}...`}
                      className="w-full text-xs p-2.5 bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-neutral-900 text-neutral-800 placeholder:text-neutral-400"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleCancelReply}
                        className="px-3 py-1 rounded-none text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white border border-black/25 dark:border-white/25 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-[11px] font-heading uppercase tracking-[0.08em] font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveReply(rev)}
                        disabled={isSubmittingReply}
                        className="px-3 py-1 rounded-none bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-100 text-white dark:text-neutral-900 text-[11px] font-heading uppercase tracking-[0.08em] font-bold shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        {isSubmittingReply ? "Guardando..." : `Publicar como ${businessName}`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 bg-neutral-50 dark:bg-neutral-900/60 rounded-xl border border-neutral-200 dark:border-neutral-800 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Aún no hay opiniones escritas para este artículo. ¡Sé el primero en valorarlo!
          </div>
        )}
      </div>

      {/* Modal de Solicitud de Talla / Encargo */}
      <CustomOrderModal
        isOpen={isCustomOrderModalOpen}
        onClose={() => setIsCustomOrderModalOpen(false)}
        product={product}
        initialSize={customOrderInitialSize}
        initialType={isCustomProduct ? "custom_tailored" : "size_request"}
      />
    </div>
  );
}
