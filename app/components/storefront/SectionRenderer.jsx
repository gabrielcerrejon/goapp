// components/storefront/SectionRenderer.jsx
"use client";

import React from "react";
import ElementRenderer from "./ElementRenderer";

export default function SectionRenderer({
  section,
  isSelected = false,
  onSelect = null,
  isInteractive = false,
}) {
  if (!section) return null;

  const {
    id,
    type = "hero",
    title,
    subtitle,
    badge,
    buttonText,
    buttonLink = "#",
    secondaryButtonText,
    secondaryButtonLink = "#",
    backgroundImage: rawBgImage,
    align = "center",
    paddingY = "py-16 sm:py-24",
    items = [],
    bgOverlay = "bg-black/60",
    backgroundColor = "bg-neutral-950",
  } = section;

  const backgroundImage = section?.style?.backgroundImage || rawBgImage;
  const overlayMode = section?.style?.backgroundOverlay;
  const computedOverlay =
    overlayMode === "oscurecer" || overlayMode === "dark"
      ? "bg-black/50"
      : overlayMode === "aclarar" || overlayMode === "light"
      ? "bg-white/60"
      : overlayMode === "nada" || overlayMode === "none"
      ? ""
      : bgOverlay;

  // Alignment helper classes
  const alignClasses =
    align === "left"
      ? "text-left items-start"
      : align === "right"
      ? "text-right items-end"
      : "text-center items-center";

  // Section wrapper for editor selection outline
  const editorWrapperClasses = isInteractive
    ? `relative cursor-pointer transition-all duration-200 ${
        isSelected
          ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-neutral-950 shadow-xl"
          : "hover:ring-1 hover:ring-emerald-500/50"
      }`
    : "relative";

  const handleSectionClick = (e) => {
    if (isInteractive && onSelect) {
      e.stopPropagation();
      onSelect(id);
    }
  };

  // 1. HERO SECTION
  if (type === "hero") {
    return (
      <section
        id={id}
        onClick={handleSectionClick}
        className={`${editorWrapperClasses} w-full min-w-0 overflow-x-hidden ${paddingY} ${backgroundColor} relative flex items-center justify-center`}
      >
        {/* Background Image / Overlay */}
        {backgroundImage && (
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none flex items-center justify-center">
            <img
              src={backgroundImage}
              alt=""
              className="w-full h-full pointer-events-none select-none"
              style={{
                objectFit: section?.style?.backgroundFit || "cover",
                objectPosition: section?.style?.backgroundPosition || "center",
              }}
            />
            <div className={`absolute inset-0 ${computedOverlay}`} />
          </div>
        )}

        <div className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
          <div className={`flex flex-col ${alignClasses} space-y-5 sm:space-y-6 min-w-0`}>
            {badge && <ElementRenderer type="badge" content={badge} />}
            
            {title && (
              <ElementRenderer
                type="heading"
                content={title}
                className="max-w-4xl text-3xl sm:text-5xl lg:text-6xl font-extrabold"
              />
            )}

            {subtitle && (
              <ElementRenderer
                type="paragraph"
                content={subtitle}
                className="text-neutral-200"
              />
            )}

            {(buttonText || secondaryButtonText) && (
              <div className="flex flex-wrap gap-3 sm:gap-4 pt-2 w-full justify-center min-w-0">
                {buttonText && (
                  <ElementRenderer
                    type="button"
                    content={buttonText}
                    props={{ href: buttonLink, variant: "primary" }}
                  />
                )}
                {secondaryButtonText && (
                  <ElementRenderer
                    type="button"
                    content={secondaryButtonText}
                    props={{ href: secondaryButtonLink, variant: "secondary" }}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // 2. BANNER SECTION (Compact hero or header)
  if (type === "banner") {
    return (
      <section
        id={id}
        onClick={handleSectionClick}
        className={`${editorWrapperClasses} w-full min-w-0 overflow-x-hidden ${paddingY} ${backgroundColor} relative border-b border-neutral-800/80`}
      >
        {backgroundImage && (
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none flex items-center justify-center">
            <img
              src={backgroundImage}
              alt=""
              className="w-full h-full pointer-events-none select-none"
              style={{
                objectFit: section?.style?.backgroundFit || "cover",
                objectPosition: section?.style?.backgroundPosition || "center",
              }}
            />
            <div className={`absolute inset-0 ${computedOverlay}`} />
          </div>
        )}

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
          <div className={`flex flex-col ${alignClasses} space-y-3 sm:space-y-4 min-w-0`}>
            {badge && <ElementRenderer type="badge" content={badge} />}
            {title && (
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight break-words">
                {title}
              </h1>
            )}
            {subtitle && (
              <p className="text-xs sm:text-sm md:text-base text-neutral-300 max-w-2xl break-words">
                {subtitle}
              </p>
            )}
            {buttonText && (
              <div className="pt-1">
                <ElementRenderer
                  type="button"
                  content={buttonText}
                  props={{ href: buttonLink, variant: "secondary" }}
                />
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // 3. FEATURES SECTION (Grid of Cards)
  if (type === "features") {
    return (
      <section
        id={id}
        onClick={handleSectionClick}
        className={`${editorWrapperClasses} w-full min-w-0 overflow-x-hidden ${paddingY} ${backgroundColor} border-b border-neutral-800/40`}
      >
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-16 min-w-0">
            {badge && <ElementRenderer type="badge" content={badge} className="mb-3" />}
            {title && (
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white tracking-tight break-words">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-3 text-sm sm:text-base text-neutral-400 break-words">
                {subtitle}
              </p>
            )}
          </div>

          {/* Cards Grid */}
          {items && items.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 min-w-0">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="group relative p-6 sm:p-8 rounded-2xl bg-neutral-900/60 border border-neutral-800 hover:border-emerald-500/40 transition-all duration-300 flex flex-col justify-between min-w-0 shadow-sm hover:shadow-emerald-500/5"
                >
                  <div className="space-y-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                      <span className="text-lg">✨</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-tight break-words">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed break-words">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  // 4. STATS SECTION
  if (type === "stats") {
    return (
      <section
        id={id}
        onClick={handleSectionClick}
        className={`${editorWrapperClasses} w-full min-w-0 overflow-x-hidden ${paddingY} bg-neutral-900/40 border-y border-neutral-800`}
      >
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
          {(title || subtitle) && (
            <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12 min-w-0">
              {title && (
                <h2 className="text-xl sm:text-3xl font-bold text-white tracking-tight break-words">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-2 text-xs sm:text-sm text-neutral-400 break-words">
                  {subtitle}
                </p>
              )}
            </div>
          )}

          {items && items.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 min-w-0">
              {items.map((stat, idx) => (
                <div
                  key={idx}
                  className="p-5 sm:p-6 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-center flex flex-col items-center justify-center min-w-0"
                >
                  <span className="text-2xl sm:text-4xl font-extrabold text-emerald-400 font-mono tracking-tight break-words">
                    {stat.value}
                  </span>
                  <span className="text-[11px] sm:text-xs text-neutral-400 font-medium mt-1 uppercase tracking-wider break-words">
                    {stat.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  // 5. CALL TO ACTION (CTA) SECTION
  if (type === "cta") {
    return (
      <section
        id={id}
        onClick={handleSectionClick}
        className={`${editorWrapperClasses} w-full min-w-0 overflow-x-hidden ${paddingY} relative`}
      >
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
          <div
            className={`p-8 sm:p-12 lg:p-16 rounded-3xl ${backgroundColor} text-center space-y-6 min-w-0 shadow-2xl relative overflow-hidden`}
          >
            <div className="relative z-10 max-w-2xl mx-auto space-y-4 min-w-0">
              {title && (
                <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight break-words">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-sm sm:text-base text-neutral-300 break-words">
                  {subtitle}
                </p>
              )}
              {buttonText && (
                <div className="pt-2">
                  <ElementRenderer
                    type="button"
                    content={buttonText}
                    props={{ href: buttonLink, variant: "primary" }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 6. GENERIC / FALLBACK SECTION
  return (
    <section
      id={id}
      onClick={handleSectionClick}
      className={`${editorWrapperClasses} w-full min-w-0 overflow-x-hidden ${paddingY} ${backgroundColor}`}
    >
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 min-w-0">
        <h2 className="text-2xl font-bold text-white break-words">{title || "Sección Personalizada"}</h2>
        {subtitle && <p className="text-neutral-400 mt-2 break-words">{subtitle}</p>}
      </div>
    </section>
  );
}
