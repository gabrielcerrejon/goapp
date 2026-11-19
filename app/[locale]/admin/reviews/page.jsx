"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import { useCurrency } from "@/contexts/CurrencyContext";
import { getAllReviewsRealtime, replyToReview, deleteAdminReply, deleteReview } from "@/services/reviews";
import { getAdminProducts } from "@/services/products";
import { getCategoriesRealtime } from "@/services/categories";
import useStoreConfig from "@/hooks/useStoreConfig";
import toast from "react-hot-toast";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from "@/lib/constants/avatars";
import {
  Star,
  MessageSquare,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  ExternalLink,
  ChevronDown,
  Trash2,
  Send,
  CornerDownRight,
  Sparkles,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";

export default function AdminReviewsPage() {
  const { user, isAdmin } = useAuth();
  const { locale, t } = useI18n();
  const { formatCurrency } = useCurrency();
  const storeConfig = useStoreConfig();

  const [reviews, setReviews] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filtros
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all"); // 'all' | 'pending' | 'replied'
  const [selectedRating, setSelectedRating] = useState("all"); // 'all' | '5' | '4' | '3_or_less'
  const [searchQuery, setSearchQuery] = useState("");

  // Estado de edición/respuesta inline
  const [activeReplyId, setActiveReplyId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Carga en tiempo real de reseñas, productos y categorías
  useEffect(() => {
    let unsubReviews = () => {};
    let unsubCats = () => {};

    try {
      const authUserWithRole = user ? { ...user, isAdmin: Boolean(isAdmin || user?.isAdmin || user?.role === 'admin') } : null;
      unsubReviews = getAllReviewsRealtime((revs) => {
        setReviews(revs || []);
        setLoading(false);
      }, authUserWithRole);
    } catch (e) {
      console.error("Error subscribiendo a reviews:", e);
      setLoading(false);
    }

    try {
      unsubCats = getCategoriesRealtime((cats) => {
        setCategories(cats || []);
      });
    } catch (e) {
      console.error("Error cargando categorías:", e);
    }

    getAdminProducts(user).then((prods) => {
      const validProds = prods || [];
      setProducts(validProds);
      setReviews((prev) => {
        if (!prev || prev.length === 0) return prev;
        const prodMap = new Map(validProds.map((p) => [p.id, p]));
        return prev.map((rev) => {
          const prod = prodMap.get(rev.productId);
          if (!prod) return rev;
          return {
            ...rev,
            productName: prod.name || rev.productName,
            productSlug: prod.slug || rev.productSlug,
            productImage: prod.images?.[0] || rev.productImage,
            productPrice: typeof prod.price === "number" ? prod.price : rev.productPrice,
            categoryId: prod.categoryId || rev.categoryId,
            categoryName: prod.category || rev.categoryName,
          };
        });
      });
    });

    return () => {
      if (typeof unsubReviews === "function") unsubReviews();
      if (typeof unsubCats === "function") unsubCats();
    };
  }, [user?.uid]);

  // Lista de productos filtrados según la categoría seleccionada para el selector de prendas
  const filteredProductsForSelect = useMemo(() => {
    if (selectedCategory === "all") return products;
    return products.filter((p) => p.categoryId === selectedCategory || p.category === selectedCategory);
  }, [products, selectedCategory]);

  // Si cambia la categoría, resetear la prenda seleccionada si ya no pertenece
  useEffect(() => {
    if (selectedProduct !== "all") {
      const match = filteredProductsForSelect.some((p) => p.id === selectedProduct);
      if (!match) setSelectedProduct("all");
    }
  }, [selectedCategory, filteredProductsForSelect, selectedProduct]);

  // Métricas y estadísticas globales
  const stats = useMemo(() => {
    if (!reviews.length) {
      return {
        avgRating: "—",
        total: 0,
        repliedCount: 0,
        pendingCount: 0,
        responseRate: 0,
        ratingDist: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        topProduct: null,
      };
    }

    const total = reviews.length;
    const sumRating = reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
    const avgRating = (sumRating / total).toFixed(1);

    const repliedCount = reviews.filter((r) => Boolean(r.adminReply)).length;
    const pendingCount = total - repliedCount;
    const responseRate = Math.round((repliedCount / total) * 100);

    const ratingDist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      ratingDist[star] = (ratingDist[star] || 0) + 1;
    });

    // Prenda más comentada o mejor valorada
    const countByProd = {};
    reviews.forEach((r) => {
      if (r.productId) {
        countByProd[r.productId] = (countByProd[r.productId] || 0) + 1;
      }
    });
    let topProdId = null;
    let maxReviews = 0;
    Object.entries(countByProd).forEach(([pid, cnt]) => {
      if (cnt > maxReviews) {
        maxReviews = cnt;
        topProdId = pid;
      }
    });
    const topProduct = products.find((p) => p.id === topProdId) || null;

    return {
      avgRating,
      total,
      repliedCount,
      pendingCount,
      responseRate,
      ratingDist,
      topProduct,
    };
  }, [reviews, products]);

  // Filtrado de reseñas para la lista
  const filteredReviews = useMemo(() => {
    return reviews.filter((rev) => {
      // Filtro por categoría
      if (selectedCategory !== "all") {
        const catMatch =
          rev.categoryId === selectedCategory ||
          rev.categoryName === selectedCategory ||
          products.some((p) => p.id === rev.productId && (p.categoryId === selectedCategory || p.category === selectedCategory));
        if (!catMatch) return false;
      }

      // Filtro por prenda específica
      if (selectedProduct !== "all") {
        if (rev.productId !== selectedProduct) return false;
      }

      // Filtro por estado de respuesta
      if (selectedStatus === "pending" && Boolean(rev.adminReply)) return false;
      if (selectedStatus === "replied" && !Boolean(rev.adminReply)) return false;

      // Filtro por estrellas
      if (selectedRating !== "all") {
        const star = Math.round(rev.rating || 5);
        if (selectedRating === "5" && star !== 5) return false;
        if (selectedRating === "4" && star !== 4) return false;
        if (selectedRating === "3_or_less" && star > 3) return false;
      }

      // Búsqueda por texto
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesAuthor = (rev.authorName || rev.displayName || "").toLowerCase().includes(q);
        const matchesComment = (rev.comment || rev.message || "").toLowerCase().includes(q);
        const matchesProduct = (rev.productName || "").toLowerCase().includes(q);
        const matchesReply = (rev.adminReply || "").toLowerCase().includes(q);
        if (!matchesAuthor && !matchesComment && !matchesProduct && !matchesReply) return false;
      }

      return true;
    });
  }, [reviews, selectedCategory, selectedProduct, selectedStatus, selectedRating, searchQuery, products]);

  // Manejo de envío de respuesta de la tienda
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
      const businessName = storeConfig?.storeName || "Corux";
      await replyToReview(review.productId, review.id, replyText.trim(), businessName);
      toast.success("Respuesta de la empresa guardada con éxito");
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
    if (!confirm("¿Deseas eliminar la respuesta pública de la tienda a esta reseña?")) return;
    try {
      await deleteAdminReply(review.productId, review.id);
      toast.success("Respuesta eliminada");
    } catch (err) {
      toast.error("Error al eliminar la respuesta");
    }
  };

  const handleDeleteReview = async (review) => {
    const author = review.authorName || review.displayName || "este cliente";
    const prodName = review.productName || "este producto";
    if (!confirm(`¿Estás seguro de que deseas eliminar permanentemente la reseña de "${author}" para "${prodName}"? Esta acción no se puede deshacer.`)) {
      return;
    }

    setDeletingId(review.id);
    try {
      await deleteReview(review.productId, review.id);
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
      toast.success("Reseña eliminada correctamente");
    } catch (err) {
      console.error("Error al eliminar la reseña:", err);
      toast.error(err?.message || "Error al eliminar la reseña");
    } finally {
      setDeletingId(null);
    }
  };

  const quickReplies = [
    "¡Muchísimas gracias por tu valoración! Nos alegra que disfrutes del tejido y la confección.",
    "Agradecemos enormemente tus amables palabras. Cuidamos cada detalle de patronaje y envío.",
    "Lamentamos que el corte no haya sido de tu agrado. Recuerda que dispones de cambios gratuitos.",
    "¡Nos complace saber que la recogida en taquilla InPost haya sido tan rápida y cómoda!",
  ];

  return (
    <div className="w-full max-w-7xl min-w-0 mx-auto space-y-6 sm:space-y-7 pb-16">
      {/* ─── ENCABEZADO PRINCIPAL ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Reseñas
          </h1>
          <AdminInfoButton
            title="Gestión de Reseñas"
            subtitle="Supervisa las valoraciones de clientes por prenda y responde directamente."
            statusTone="ok"
            items={[
              { label: "Estado", value: "Sincronización en vivo", tone: "ok" },
              { label: "Pendientes", value: String(stats.pendingCount) },
            ]}
            align="left"
            ariaLabel="Ver información de reseñas"
          />
        </div>

        {/* Resumen rápido de pendientes */}
        {stats.pendingCount > 0 && (
          <div className="inline-flex items-center gap-1.5 text-amber-700 text-xs font-semibold">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              <strong>{stats.pendingCount}</strong> {stats.pendingCount === 1 ? "pendiente" : "pendientes"}
            </span>
          </div>
        )}
      </div>

      {/* ─── MÉTRICAS & TARJETAS KPI ─────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Calificación media global */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] mb-1.5 sm:mb-2">
              <span>Calificación Media</span>
              <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 fill-amber-400" />
            </div>
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">{stats.avgRating}</span>
              <span className="text-[10px] sm:text-xs text-slate-400 font-bold">{stats.total > 0 ? "/ 5.0" : ""}</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] sm:text-xs mt-1.5 sm:mt-2">
              {stats.total > 0 ? (
                <>
                  <span className="text-amber-400">
                    {"★".repeat(Math.round(Number(stats.avgRating) || 5)) +
                      "☆".repeat(5 - Math.round(Number(stats.avgRating) || 5))}
                  </span>
                  <span className="text-slate-400 text-[10px] sm:text-[11px] ml-1">({stats.total})</span>
                </>
              ) : (
                <span className="text-slate-400 text-[11px]">Sin opiniones</span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 2: Tasa de respuesta de tienda */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] mb-1.5 sm:mb-2">
              <span>Tasa de Respuesta</span>
              <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500" />
            </div>
            <div className="flex items-baseline gap-1.5 sm:gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight tabular-nums">{stats.responseRate}%</span>
              <span className="text-[10px] sm:text-xs text-emerald-600 font-semibold">{stats.repliedCount} resp.</span>
            </div>
            <div className="w-full bg-slate-200/60 rounded-full h-1.5 sm:h-2 mt-2 sm:mt-3 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.responseRate}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* KPI 3: Prenda con más comentarios */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] mb-1.5 sm:mb-2">
              <span>Prenda Más Comentada</span>
              <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {stats.topProduct ? stats.topProduct.name : "Sin opiniones aún"}
              </p>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate">
                {stats.topProduct ? stats.topProduct.category : "Esperando reseñas"}
              </p>
            </div>
            <div className="flex items-center gap-1 text-[10px] sm:text-xs text-indigo-600 font-medium mt-1.5 sm:mt-2">
              <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>Mayor actividad</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Distribución de 5 estrellas */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] mb-1">
              <span>Distribución</span>
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-500" />
            </div>
            <div className="space-y-1 text-xs">
              {[5, 4, 3].map((star) => {
                const count = stats.ratingDist[star] || 0;
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-500">
                    <span className="w-3.5 sm:w-4 font-bold text-slate-700">{star}★</span>
                    <div className="flex-1 bg-slate-200/60 rounded-full h-1.5 overflow-hidden">
                      <div className="bg-amber-400 h-1.5 rounded-full" style={{ width: `${pct}%` }}></div>
                    </div>
                    <span className="w-5 text-right font-medium">{count}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-[9px] sm:text-[10px] text-slate-400 mt-1 text-right">Excelencia</p>
          </div>
        </div>
      </div>

      {/* ─── BARRA DE FILTROS Y CONTROLES ─────────────────────────────── */}
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          {/* Fila 1: Filtro de Categorías en Pills rápidos */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              Categoría:
            </span>
            <button
              onClick={() => setSelectedCategory("all")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all ${
                selectedCategory === "all"
                  ? "bg-slate-900/95 text-white shadow-[0_4px_12px_rgba(15,23,42,0.2)]"
                  : "bg-white/75 text-slate-600 hover:bg-white border border-white/90"
              }`}
            >
              Todas ({reviews.length})
            </button>
            {categories.map((cat) => {
              const countInCat = reviews.filter(
                (r) =>
                  r.categoryId === cat.id ||
                  r.categoryName === cat.name ||
                  products.some((p) => p.id === r.productId && (p.categoryId === cat.id || p.category === cat.name))
              ).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all ${
                    selectedCategory === cat.id
                      ? "bg-slate-900/95 text-white shadow-[0_4px_12px_rgba(15,23,42,0.2)]"
                      : "bg-white/75 text-slate-600 hover:bg-white border border-white/90"
                  }`}
                >
                  {cat.name} ({countInCat})
                </button>
              );
            })}
          </div>

          {/* Fila 2: Selectores de Prenda Específica, Estado, Estrellas y Búsqueda */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-2 border-t border-slate-200/50">
            {/* Selector de Prenda / Producto Específico */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Prenda Específica
              </label>
              <div className="relative">
                <select
                  value={selectedProduct}
                  onChange={(e) => setSelectedProduct(e.target.value)}
                  className="w-full text-xs bg-white/80 border border-white/90 rounded-xl px-3 py-2 pr-8 text-slate-900 font-medium focus:outline-none focus:border-slate-900 appearance-none"
                >
                  <option value="all">Todas las prendas ({filteredProductsForSelect.length})</option>
                  {filteredProductsForSelect.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Selector de Estado de Respuesta */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Estado de Respuesta
              </label>
              <div className="relative">
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full text-xs bg-white/80 border border-white/90 rounded-xl px-3 py-2 pr-8 text-slate-900 font-medium focus:outline-none focus:border-slate-900 appearance-none"
                >
                  <option value="all">Todos los estados</option>
                  <option value="pending">Pendientes de respuesta ({stats.pendingCount})</option>
                  <option value="replied">Respondidas por tienda ({stats.repliedCount})</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Selector de Calificación en Estrellas */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Puntuación
              </label>
              <div className="relative">
                <select
                  value={selectedRating}
                  onChange={(e) => setSelectedRating(e.target.value)}
                  className="w-full text-xs bg-white/80 border border-white/90 rounded-xl px-3 py-2 pr-8 text-slate-900 font-medium focus:outline-none focus:border-slate-900 appearance-none"
                >
                  <option value="all">Todas las calificaciones</option>
                  <option value="5">Solo 5 estrellas ★★★★★</option>
                  <option value="4">Solo 4 estrellas ★★★★☆</option>
                  <option value="3_or_less">3 estrellas o menos</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Buscador libre */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Buscar texto
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar por cliente, comentario o prenda..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs bg-white/80 border border-white/90 rounded-xl pl-9 pr-3 py-2 text-slate-900 font-medium placeholder-slate-400 focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Resumen de filtros activos */}
          {(selectedCategory !== "all" || selectedProduct !== "all" || selectedStatus !== "all" || selectedRating !== "all" || searchQuery) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500 border-t border-slate-200/50">
              <span>
                Mostrando <strong>{filteredReviews.length}</strong> de {reviews.length} valoraciones
              </span>
              <button
                onClick={() => {
                  setSelectedCategory("all");
                  setSelectedProduct("all");
                  setSelectedStatus("all");
                  setSelectedRating("all");
                  setSearchQuery("");
                }}
                className="text-indigo-600 hover:text-indigo-800 font-semibold"
              >
                Limpiar todos los filtros
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ─── LISTADO DE RESEÑAS ───────────────────────────────────────── */}
      {loading ? (
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-12 text-center text-sm text-slate-500">
            Cargando opiniones de clientes en tiempo real...
          </div>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-12 text-center space-y-3">
            <MessageSquare className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">
              {reviews.length === 0 ? "Aún no hay opiniones registradas" : "No se encontraron reseñas con estos filtros"}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {reviews.length === 0
                ? "El sistema está configurado limpio y listo. En cuanto los clientes escriban valoraciones en la ficha de cada prenda, aparecerán aquí para que puedas revisarlas y responderlas en tiempo real."
                : "Ninguna opinión coincide con los filtros seleccionados. Prueba a seleccionar otra categoría o restablecer los filtros."}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((rev) => {
            const isReplying = activeReplyId === rev.id;
            const hasReply = Boolean(rev.adminReply);
            const stars = Math.min(5, Math.max(1, Math.round(rev.rating || 5)));

            return (
              <div
                key={rev.id}
                className="liquid-glass-bezel"
              >
                <div className="liquid-glass-panel p-4 sm:p-5 space-y-3.5 sm:space-y-4">
                  {/* Cabecera de la reseña: Prenda & Enlace + Calificación */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/50">
                    {/* Info de la Prenda */}
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-white/75 overflow-hidden border border-white/90 shrink-0 shadow-2xs">
                        {rev.productImage ? (
                          <img
                            src={rev.productImage}
                            alt={rev.productName || "Prenda"}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-bold">
                            IMG
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 hover:text-indigo-600 transition-colors">
                            {rev.productName || "Prenda de Colección"}
                          </span>
                          {(rev.productSku || rev.productSlug) && (
                            <Link
                              href={`/${locale}/products/${rev.productSku ? rev.productSku.toLowerCase() : rev.productSlug}`}
                              target="_blank"
                              className="text-slate-400 hover:text-slate-700 transition-colors"
                              title="Ver ficha de producto en tienda"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          {/* Indicador de producto inexistente o eliminado */}
                          {rev.productId && products.length > 0 && !products.some((p) => p.id === rev.productId) && (
                            <span className="text-[10px] bg-amber-50/15 text-amber-800 border border-amber-500/25 px-1.5 py-0.5 rounded font-medium">
                              Producto eliminado
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] bg-white/80 text-slate-600 border border-white/90 px-2 py-0.5 rounded-md font-medium">
                            {rev.categoryName || "Colección"}
                          </span>
                          {rev.productPrice > 0 && (
                            <span className="text-[11px] text-slate-400 font-semibold">
                              {formatCurrency(rev.productPrice)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Estrellas, Fecha y Botón Eliminar Reseña */}
                    <div className="flex items-center gap-2.5 sm:gap-3 self-end sm:self-auto">
                      <div className="text-right">
                        <div className="flex text-amber-400 text-sm">
                          {"★".repeat(stars) + "☆".repeat(5 - stars)}
                        </div>
                        <span className="text-[11px] text-slate-400 font-medium">
                          {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString() : "Reciente"}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteReview(rev)}
                        disabled={deletingId === rev.id}
                        className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition-colors border border-transparent hover:border-rose-500/25 cursor-pointer disabled:opacity-50"
                        title="Eliminar reseña de forma permanente"
                        aria-label="Eliminar reseña"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Contenido de la opinión del cliente */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={resolveAvatarUrl(rev.authorPhoto || rev.avatarUrl)}
                        alt={rev.authorName || "Avatar"}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = DEFAULT_AVATAR_URL;
                        }}
                        className="w-7 h-7 rounded-full object-cover shrink-0 ring-2 ring-white/90 bg-white/80 shadow-2xs"
                      />
                      <span className="text-xs font-bold text-slate-900">
                        {rev.authorName || rev.displayName || "Comprador Verificado"}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50/15 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          Compra verificada
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed italic bg-white/75 p-3 rounded-xl border border-white/90 shadow-2xs">
                      "{rev.comment || rev.message || "Excelente compra"}"
                    </p>

                    {rev.deliveryExperience && (
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <span>📍 Entrega:</span>
                        <span className="font-medium text-slate-600">{rev.deliveryExperience}</span>
                      </div>
                    )}
                  </div>

                  {/* ─── ZONA DE RESPUESTA DEL ADMINISTRADOR ────────────────── */}
                  <div className="pt-2">
                    {hasReply && !isReplying ? (
                      /* Tarjeta con respuesta existente de la empresa (monochrome, sin colores) */
                      <div className="bg-white/80 border border-white/90 rounded-xl p-3 sm:p-3.5 space-y-2 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm select-none">🏢</span>
                            <span className="text-xs font-extrabold text-slate-900 tracking-tight">
                              {rev.adminAuthor || storeConfig?.storeName || "Corux"}
                            </span>
                            <span className="text-[10px] bg-slate-900 text-white px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                              Respuesta de la empresa
                            </span>
                            {rev.repliedAt && (
                              <span className="text-[10px] text-slate-500 font-mono">
                                · {new Date(rev.repliedAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-auto">
                            <button
                              onClick={() => handleOpenReply(rev)}
                              className="text-xs font-semibold text-slate-700 hover:text-black transition-colors underline cursor-pointer"
                            >
                              Editar respuesta
                            </button>
                            <button
                              onClick={() => handleDeleteReply(rev)}
                              className="text-slate-400 hover:text-rose-600 transition-colors p-1 cursor-pointer"
                              title="Eliminar solo la respuesta de la tienda"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(rev)}
                              disabled={deletingId === rev.id}
                              className="text-xs font-semibold text-rose-600 hover:text-rose-800 transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                              title="Eliminar reseña de forma permanente"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Eliminar reseña</span>
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-slate-800 leading-relaxed pl-3.5 border-l-2 border-slate-900 font-normal">
                          {rev.adminReply}
                        </p>
                      </div>
                    ) : isReplying ? (
                      /* Formulario inline para redactar/editar respuesta en nombre de la empresa */
                      <div className="bg-white/80 border border-white/90 rounded-xl p-3.5 sm:p-4 space-y-3 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <CornerDownRight className="w-4 h-4 text-slate-800 shrink-0" />
                            Respuesta oficial de {storeConfig?.storeName || "Corux"} a {rev.authorName || "Cliente"}
                          </span>
                          <span className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                            Visible públicamente
                          </span>
                        </div>

                        {/* Plantillas de respuesta rápida */}
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Respuestas rápidas recomendadas:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {quickReplies.map((qr, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setReplyText(qr)}
                                className="text-[11px] bg-white/90 border border-white/95 hover:border-slate-900 text-slate-700 hover:text-black px-2.5 py-1 rounded-full transition-colors text-left cursor-pointer"
                              >
                                {qr.slice(0, 45)}...
                              </button>
                            ))}
                          </div>
                        </div>

                        <textarea
                          rows={3}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Escribe la respuesta oficial en nombre de ${storeConfig?.storeName || "Corux"}...`}
                          className="w-full text-xs p-3 bg-white/90 rounded-xl border border-white/95 focus:outline-none focus:ring-1 focus:ring-slate-900 leading-relaxed text-slate-900"
                        />

                        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleCancelReply}
                            className="w-full sm:w-auto px-3.5 py-2 sm:py-1.5 text-xs text-slate-600 hover:text-black font-medium text-center border border-white/90 bg-white/80 hover:bg-white rounded-full cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isSubmittingReply}
                            onClick={() => handleSaveReply(rev)}
                            className="w-full sm:w-auto px-4 py-2.5 sm:py-1.5 bg-slate-900/95 hover:bg-slate-800 text-white rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-[0_4px_12px_rgba(15,23,42,0.2)] disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{isSubmittingReply ? "Publicando..." : `Publicar como ${storeConfig?.storeName || "Corux"}`}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Botón para iniciar respuesta cuando no hay ninguna y botón para eliminar reseña */
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          onClick={() => handleOpenReply(rev)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white/80 hover:bg-white border border-white/90 rounded-full transition-colors cursor-pointer shadow-2xs"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                          <span>Responder a esta opinión</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteReview(rev)}
                          disabled={deletingId === rev.id}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 rounded-full transition-colors cursor-pointer disabled:opacity-50 border border-transparent hover:border-rose-500/25"
                          title="Eliminar reseña de forma permanente"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{deletingId === rev.id ? "Eliminando..." : "Eliminar reseña"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
