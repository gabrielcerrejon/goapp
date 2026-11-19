// components/storefront/ProductReviewModal.jsx
"use client";

import React, { useState } from "react";
import { addReview } from "@/services/reviews";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import toast from "react-hot-toast";

/**
 * Modal interactivo para que los clientes valoren con 0 a 5 estrellas y feedback
 * los productos adquiridos tras recibir su pedido.
 */
export default function ProductReviewModal({
  isOpen,
  onClose,
  product,
  orderId,
  onReviewSubmitted = () => {},
}) {
  const { user } = useAuth();
  const { userData } = useUser(user?.uid);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [deliveryRating, setDeliveryRating] = useState("positive"); // 'positive' | 'neutral'
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !product) return null;

  const ratingLabels = {
    1: "1 estrella · Deficiente",
    2: "2 estrellas · Regular",
    3: "3 estrellas · Bueno",
    4: "4 estrellas · Muy bueno",
    5: "5 estrellas · ¡Excelente calidad!",
  };

  const currentDisplayRating = hoverRating || rating;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!comment.trim()) {
      toast.error("Por favor, escribe un breve comentario sobre el producto.");
      return;
    }

    setIsSubmitting(true);
    try {
      const fallbackName = user?.displayName || user?.email?.split('@')[0] || "Cliente";
      const userAvatar = userData?.avatarUrl || user?.photoURL || null;
      const reviewPayload = {
        rating: Number(rating),
        comment: comment.trim(),
        authorName: authorName.trim() || fallbackName,
        authorPhoto: userAvatar,
        orderId: orderId || null,
        deliveryExperience: deliveryRating === "positive" ? "Taquilla InPost rápida y cómoda" : "Estándar",
        createdAt: new Date().toISOString(),
      };

      const createdReview = await addReview(product.id, reviewPayload, user);
      toast.success("¡Gracias por tu opinión! Tu valoración ha sido publicada.");
      onReviewSubmitted({ 
        productId: product.id, 
        ...reviewPayload, 
        verifiedPurchase: createdReview?.verifiedPurchase ?? Boolean(orderId) 
      });
      onClose();
    } catch (err) {
      console.error("Error al publicar review:", err);
      toast.error("No se pudo guardar la valoración. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4 overflow-y-auto">
      <div 
        className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-neutral-200 space-y-6 relative transition-all animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Botón cerrar */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
          aria-label="Cerrar modal"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Cabecera */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 font-mono">
            Valoración de Compra Verificada
          </span>
          <h2 className="text-xl font-bold text-neutral-900 mt-0.5">
            ¿Qué te ha parecido el producto?
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Tu feedback ayuda a otros compradores y nos permite mejorar constantemente el catálogo.
          </p>
        </div>

        {/* Resumen del Producto a valorar */}
        <div className="flex items-center gap-3.5 p-3 bg-neutral-50 rounded-xl border border-neutral-200">
          <div className="w-14 h-14 rounded-lg bg-neutral-100 overflow-hidden shrink-0 border border-neutral-200">
            {product.image ? (
              <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400">IMG</div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-neutral-900 truncate">{product.name}</p>
            {orderId && (
              <p className="text-[11px] text-neutral-500 font-mono mt-0.5">Pedido: #{orderId}</p>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium mt-1">
              ✓ Compra entregada y verificada
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Selector de Estrellas Interactivo (0 a 5) */}
          <div className="text-center p-4 bg-neutral-50/60 rounded-xl border border-neutral-200 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700">
              Puntuación General (0 a 5 estrellas)
            </label>

            <div className="flex justify-center items-center gap-2 pt-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-1 focus:outline-none transition-transform hover:scale-125 duration-150"
                  aria-label={`Calificar con ${star} estrellas`}
                >
                  <svg
                    className={`w-8 h-8 transition-colors ${
                      star <= currentDisplayRating
                        ? "text-amber-400 fill-amber-400 filter drop-shadow-xs"
                        : "text-neutral-300 fill-none"
                    }`}
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                    />
                  </svg>
                </button>
              ))}
            </div>

            <p className="text-xs font-semibold text-neutral-800 transition-all h-4">
              {ratingLabels[currentDisplayRating] || `${currentDisplayRating} estrellas`}
            </p>
          </div>

          {/* Nombre / Alias del comprador */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Tu nombre o alias visible
            </label>
            <input
              type="text"
              placeholder="Ej. Carlos M. (o déjalo en blanco para anónimo)"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className="w-full rounded-lg border-neutral-300 shadow-2xs focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 text-xs p-2.5 border bg-white text-neutral-900 placeholder:text-neutral-400"
            />
          </div>

          {/* Comentario de Feedback */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-neutral-700">
                Tu opinión detallada <span className="text-rose-500">*</span>
              </label>
              <span className={`text-[10px] ${comment.length >= 500 ? 'text-rose-500 font-bold' : 'text-neutral-500'}`}>
                {comment.length}/500
              </span>
            </div>
            <textarea
              required
              rows={3}
              maxLength={500}
              placeholder="¿Qué tal la talla, el tejido o el acabado? ¿Recomendarías este producto a otros compradores?"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full rounded-lg border-neutral-300 shadow-2xs focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 text-xs p-2.5 border bg-white text-neutral-900 placeholder:text-neutral-400"
            />
          </div>

          {/* Feedback opcional del servicio de entrega InPost */}
          <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-2">
            <p className="font-semibold text-neutral-900 flex items-center gap-1.5">
              <span>📍</span> Experiencia de Recogida / Envío:
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeliveryRating("positive")}
                className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-medium transition-all ${
                  deliveryRating === "positive"
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-400"
                }`}
              >
                👍 Rápida y sin esperas
              </button>
              <button
                type="button"
                onClick={() => setDeliveryRating("neutral")}
                className={`flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-medium transition-all ${
                  deliveryRating === "neutral"
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-400"
                }`}
              >
                👌 Correcta
              </button>
            </div>
          </div>

          {/* Botones de acción */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold transition-colors disabled:opacity-50 shadow-xs flex items-center gap-2"
            >
              {isSubmitting ? (
                <span>Publicando...</span>
              ) : (
                <>
                  <span>Publicar Valoración</span>
                  <span>⭐</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
