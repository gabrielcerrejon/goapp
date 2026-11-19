"use client";

import ElementRenderer from "./ElementRenderer";
import MobileCardCarousel from "./MobileCardCarousel";

export default function ContainerRenderer({
  container,
  sharedData = {},
  mode = "live",
  viewport = "desktop",
  selectedId = null,
  onSelect = () => {},
  onUpdateElement = () => {},
  onDeleteElement = () => {},
  onDuplicateElement = () => {},
}) {
  if (!container || !container.elements) return null;

  const isEditMode = mode === "edit";
  const isSelected = selectedId === container.id;

  const { layout = "flex-col", style = {}, elements = [] } = container;

  const isMultiColumnLayout =
    layout === "grid-2" ||
    layout === "grid-3" ||
    layout === "grid-4" ||
    layout === "cards";

  // Group elements into logical cards for multi-column carousels on mobile
  const getMobileCarouselCards = () => {
    if (!elements || elements.length <= 1) return null;

    // Special case: paired headings + paragraphs (e.g., TWO_COLUMNS with 4 items, THREE_COLUMNS with 6 items)
    const isHeadingParagraphPairs =
      (layout === "grid-3" && elements.length === 6 && elements[0].type === "heading" && elements[1].type === "paragraph") ||
      (layout === "grid-2" && elements.length === 4 && elements[0].type === "heading" && elements[1].type === "paragraph");

    if (isHeadingParagraphPairs) {
      const pairs = [];
      for (let i = 0; i < elements.length; i += 2) {
        pairs.push([elements[i], elements[i + 1]].filter(Boolean));
      }
      return pairs;
    }

    // Default: each element is its own slide
    return elements.map((el) => [el]);
  };

  const mobileCards = isMultiColumnLayout ? getMobileCarouselCards() : null;
  const shouldRenderMobileCarousel = Boolean(mobileCards && mobileCards.length > 1);

  // Desktop layout classes
  let desktopLayoutClasses = "flex flex-col";
  if (layout === "flex-row") desktopLayoutClasses = "flex flex-col md:flex-row md:items-center";
  else if (layout === "stack") desktopLayoutClasses = "flex flex-col items-center justify-center text-center";
  else if (layout === "grid-2") desktopLayoutClasses = "grid grid-cols-1 md:grid-cols-2";
  else if (layout === "grid-3") desktopLayoutClasses = "grid grid-cols-1 md:grid-cols-3";
  else if (layout === "grid-4") desktopLayoutClasses = "grid grid-cols-2 md:grid-cols-4";
  else if (layout === "grid-5") desktopLayoutClasses = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5";
  else if (layout === "cards") desktopLayoutClasses = "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4";

  const hasAnchoPremiumGrid = container.elements?.some(
    (el) =>
      (el.type === "product_grid" || el.type === "category_grid") &&
      (el.style?.cardShape === "ancho_premium" || el.content?.cardShape === "ancho_premium")
  ) || sharedData?.sectionCardShape === "ancho_premium";

  const rawMaxWidth = hasAnchoPremiumGrid
    ? "max-w-full px-3 sm:px-6 md:px-8 lg:px-10"
    : style.maxWidth || sharedData?.sectionMaxWidth || "max-w-7xl";
  const isCustomWidth = rawMaxWidth && !rawMaxWidth.startsWith("max-w-");
  const maxWidthClass = isCustomWidth ? "" : rawMaxWidth;
  const maxWidthStyle = isCustomWidth ? { maxWidth: rawMaxWidth } : {};
  const paddingClass = hasAnchoPremiumGrid ? "px-3 sm:px-6 md:px-8 lg:px-10" : "px-4";
  const effectiveMaxWidthClass = hasAnchoPremiumGrid ? "max-w-full" : maxWidthClass;
  const gap = container.gap || (layout === "stack" ? "gap-4" : "gap-6");
  const mobileStackClasses = layout === "stack" ? "items-center justify-center text-center" : "";

  const hasSelectedChild = Boolean(
    isEditMode &&
    selectedId &&
    container.elements?.some((el) => el.id === selectedId)
  );

  const containerProps = isEditMode
    ? {
        onClick: (e) => {
          e.stopPropagation();
          if (sharedData?.sectionId) {
            onSelect("section", sharedData.sectionId);
          } else {
            onSelect("container", container.id);
          }
        },
        style: {
          ...maxWidthStyle,
          ...(hasSelectedChild ? { zIndex: 50, position: "relative" } : {}),
        },
        className: `w-full mx-auto ${paddingClass} ${effectiveMaxWidthClass} relative transition-all ${
          hasSelectedChild ? "overflow-visible" : ""
        } ${
          isSelected ? "outline-dashed outline-2 outline-indigo-500 outline-offset-2 rounded-lg" : ""
        }`,
      }
    : {
        style: maxWidthStyle,
        className: `w-full mx-auto ${paddingClass} ${effectiveMaxWidthClass} relative`,
      };

  const renderElement = (el, forcedViewport = null) => (
    <ElementRenderer
      key={el.id}
      element={el}
      sharedData={sharedData}
      mode={mode}
      viewport={forcedViewport || viewport}
      selectedId={selectedId}
      onSelect={onSelect}
      onUpdateElement={onUpdateElement}
      onDeleteElement={onDeleteElement}
      onDuplicateElement={onDuplicateElement}
    />
  );

  const carouselConfig = container.style?.carousel || container.carousel || sharedData?.sectionCarousel || {};

  const renderMobileCarousel = () => (
    <MobileCardCarousel
      itemCount={mobileCards.length}
      className="w-full"
      showArrows={carouselConfig.showArrows !== false}
      autoPlay={Boolean(carouselConfig.autoPlay)}
      autoPlayInterval={carouselConfig.autoPlayInterval || 3500}
      slideOneByOne={Boolean(carouselConfig.slideOneByOne)}
      peek={!carouselConfig.slideOneByOne}
    >
      {mobileCards.map((cardElements, cardIdx) => (
        <div
          key={cardIdx}
          className={`w-full h-full p-2 sm:p-5 rounded-2xl flex flex-col justify-between gap-3 min-h-[170px] ${
            carouselConfig.slideOneByOne ? "w-full min-w-full" : ""
          }`}
        >
          {cardElements.map((el) => renderElement(el, "mobile"))}
        </div>
      ))}
    </MobileCardCarousel>
  );

  const renderMobileElements = () => (
    <div className={`w-full flex flex-col ${mobileStackClasses} ${gap}`}>
      {elements.map((el) => renderElement(el, "mobile"))}
    </div>
  );

  const renderDesktopElements = () => (
    <div className={`w-full ${desktopLayoutClasses} ${gap}`}>
      {elements.map((el) => renderElement(el, "desktop"))}
    </div>
  );

  const renderResponsiveLiveElements = () => (
    <div className={`w-full ${desktopLayoutClasses} ${gap}`}>
      {elements.map((el) => renderElement(el, viewport))}
    </div>
  );

  // 1. Modo editor con viewport explícito
  if (isEditMode) {
    if (viewport === "mobile") {
      return (
        <div {...containerProps}>
          {isSelected && (
            <span className="absolute -top-5 right-2 z-20 bg-indigo-600 text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow-xs select-none">
              CONTAINER ({layout})
            </span>
          )}
          {shouldRenderMobileCarousel ? renderMobileCarousel() : renderMobileElements()}
        </div>
      );
    }

    if (viewport === "tablet") {
      return (
        <div {...containerProps}>
          {isSelected && (
            <span className="absolute -top-5 right-2 z-20 bg-indigo-600 text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow-xs select-none">
              CONTAINER ({layout})
            </span>
          )}
          <div className={`w-full ${desktopLayoutClasses} ${gap}`}>
            {elements.map((el) => renderElement(el, "tablet"))}
          </div>
        </div>
      );
    }

    // viewport === "desktop" en editor: SIEMPRE bloques colocados (rejilla/flex), NUNCA carrusel
    return (
      <div {...containerProps}>
        {isSelected && (
          <span className="absolute -top-5 right-2 z-20 bg-indigo-600 text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow-xs select-none">
            CONTAINER ({layout})
          </span>
        )}
        {renderDesktopElements()}
      </div>
    );
  }

  // 2. Modo web en vivo (storefront responsivo)
  return (
    <div {...containerProps}>
      {shouldRenderMobileCarousel ? (
        <>
          {/* Versión móvil (< 768px): Carrusel scrolleable táctil */}
          <div className="block md:hidden w-full">
            {renderMobileCarousel()}
          </div>
          {/* Versión ordenador (>= 768px): Bloques colocados estáticos */}
          <div className="hidden md:block w-full">
            {renderDesktopElements()}
          </div>
        </>
      ) : (
        renderResponsiveLiveElements()
      )}
    </div>
  );
}
