// components/storefront/ElementRenderer.jsx
import React from "react";
import Link from "next/link";

/**
 * ElementRenderer renders primitive storefront elements ensuring total responsiveness,
 * safe wrapping, text break, and no horizontal overflow on mobile screens.
 */
export default function ElementRenderer({ type, content, props = {}, className = "" }) {
  switch (type) {
    case "badge":
      if (!content) return null;
      return (
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium tracking-wide uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 max-w-full truncate ${className}`}
          {...props}
        >
          {content}
        </span>
      );

    case "heading":
      return (
        <h2
          className={`font-bold tracking-tight text-white break-words text-2xl sm:text-4xl lg:text-5xl leading-tight ${className}`}
          {...props}
        >
          {content}
        </h2>
      );

    case "paragraph":
      return (
        <p
          className={`text-neutral-300 text-sm sm:text-base lg:text-lg max-w-3xl leading-relaxed break-words ${className}`}
          {...props}
        >
          {content}
        </p>
      );

    case "button":
      const { href = "#", variant = "primary" } = props;
      const baseBtnStyles =
        "inline-flex items-center justify-center px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 active:scale-95 text-center min-w-0 max-w-full";
      
      const variantStyles =
        variant === "secondary"
          ? "bg-neutral-800/80 hover:bg-neutral-700/80 text-white border border-neutral-700 backdrop-blur-sm shadow-sm"
          : "bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/30";

      return (
        <Link href={href} className={`${baseBtnStyles} ${variantStyles} ${className}`}>
          <span className="truncate">{content}</span>
        </Link>
      );

    case "image":
      const { src, alt = "Imagen decorativa", aspectRatio = "aspect-video" } = props;
      if (!src) return null;
      return (
        <div className={`relative w-full overflow-hidden rounded-2xl ${aspectRatio} ${className}`}>
          <img
            src={src}
            alt={alt}
            loading="lazy"
            className="w-full h-full object-cover object-center transition-transform duration-500 hover:scale-105"
          />
        </div>
      );

    default:
      return <div className={`min-w-0 break-words ${className}`}>{content}</div>;
  }
}
