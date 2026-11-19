"use client";

import EmptyState from "@/components/shared/EmptyState";
import ProductCard from "./ProductCard";
import { ProductGridSkeleton } from "@/components/shared/ProductCardSkeleton";

export default function ProductGrid({
  products,
  variants = {},
  emptyMessage = "No se encontraron productos.",
  isMobile = false,
  isLoading = false,
  cardShape = "cuadrado_redondeado",
  cardStyle = "default",
  columnsDesktop = 4,
  columnsMobile = 2,
  gap = "normal",
  showQuickAdd = true,
  showRating = true,
  showBadge = true,
  showCategoryPill = true,
  alignment = "left",
  blockSize = "medium",
  isInteractive = true,
  buttonBgColor,
  buttonTextColor,
  buttonText,
}) {
  if (isLoading || products === null || products === undefined) {
    return <ProductGridSkeleton count={isMobile ? 4 : 8} isMobile={isMobile} />;
  }

  if (products.length === 0) {
    return <EmptyState title="Sin Productos" description={emptyMessage} />;
  }

  // Adaptar columnas según tamaño de bloque si se proporciona
  let targetCols = columnsDesktop;
  let targetGap = gap;
  if (blockSize === "small") {
    targetCols = 5;
    targetGap = "compact";
  } else if (blockSize === "large") {
    targetCols = 3;
    targetGap = "relaxed";
  } else if (blockSize === "xlarge") {
    targetCols = 2;
    targetGap = "relaxed";
  } else if (blockSize === "medium") {
    targetCols = 4;
  }

  // Clases dinámicas de columnas
  let desktopCols = "md:grid-cols-3 lg:grid-cols-4";
  if (targetCols === 2) desktopCols = "sm:grid-cols-2";
  else if (targetCols === 3) desktopCols = "sm:grid-cols-2 lg:grid-cols-3";
  else if (targetCols === 4) desktopCols = "grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
  else if (targetCols === 5) desktopCols = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";

  const mobileCols = columnsMobile === 1 ? "grid-cols-1" : "grid-cols-2";

  const isAnchoPremium = cardShape === "ancho_premium" || cardShape === "wide_premium" || cardShape === "ancho" || cardStyle === "ancho_premium";

  // Clases dinámicas de espaciado
  let gapClass = "gap-4 md:gap-6";
  if (targetGap === "compact") gapClass = "gap-2.5 md:gap-3.5";
  else if (targetGap === "relaxed") gapClass = "gap-6 md:gap-8";

  if (isAnchoPremium) {
    if (targetGap === "compact") gapClass = "gap-2.5 sm:gap-3.5";
    else if (targetGap === "relaxed") gapClass = "gap-5 sm:gap-6 md:gap-8";
    else gapClass = "gap-3 sm:gap-4 md:gap-5 lg:gap-6";
  }

  const alignClass =
    alignment === "center"
      ? "justify-center"
      : alignment === "right"
      ? "justify-end"
      : "justify-start";

  const gridClass = isMobile
    ? `w-full grid ${mobileCols} ${targetGap === "compact" ? "gap-2" : "gap-3"}`
    : `w-full grid ${mobileCols} ${desktopCols} ${gapClass} ${alignClass}`;

  return (
    <div className={gridClass}>
      {products.map((product) => (
        <ProductCard
          key={product.id || product.slug}
          product={product}
          variant={variants[product.id]}
          cardShape={cardShape}
          cardStyle={cardStyle}
          showQuickAdd={showQuickAdd}
          showRating={showRating}
          showBadge={showBadge}
          showCategoryPill={showCategoryPill}
          isInteractive={isInteractive}
          buttonBgColor={buttonBgColor}
          buttonTextColor={buttonTextColor}
          buttonText={buttonText}
          isMobile={isMobile}
        />
      ))}
    </div>
  );
}
