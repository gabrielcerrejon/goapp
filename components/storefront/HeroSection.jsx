"use client";

import Link from "next/link";
import PuroResetLogo from "@/components/brand/PuroResetLogo";
import NoxaLogo from "@/components/brand/NoxaLogo";
import useStoreConfig from "@/hooks/useStoreConfig";
import { isParentProjectFootprintActive } from "@/config/store.config";

export default function HeroSection({ data }) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);

  if (!data) return null;

  const title = data.title || "PURO RESET.";
  const subtitle = data.subtitle || "WE SELL GANGAS.";
  const description = data.description || "Ropa de marca de la máxima calidad a precios ridículos. Unidades limitadas. Exclusividad de ocasión urbana.";
  const ctaText = data.ctaText || "VER EL DROP ACTUAL →";
  const ctaUrl = data.ctaUrl || "/categories";
  const secondaryCtaText = data.secondaryCtaText || "SOBRE NOSOTROS";
  const secondaryCtaUrl = data.secondaryCtaUrl || "/about";

  return (
    <div className="relative w-full min-h-[520px] sm:min-h-[600px] lg:min-h-[680px] bg-[#0A111C] text-white flex items-center overflow-hidden border-b border-[#23273A] rounded-xl sm:rounded-2xl my-4">
      {/* Background image & deep gradients */}
      {data.backgroundImage ? (
        <div className="absolute inset-0 w-full h-full overflow-hidden">
          <img 
            src={data.backgroundImage} 
            alt={title} 
            className="w-full h-full object-cover object-center filter contrast-125 opacity-40 select-none" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A111C] via-[#0A111C]/75 to-transparent sm:bg-gradient-to-r sm:from-[#0A111C] sm:via-[#0A111C]/80 sm:to-transparent z-10" />
        </div>
      ) : (
        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none">
          {/* Subtle architectural ambient kinetic glows */}
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-[#FF5E00]/15 rounded-full blur-3xl" />
          <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-[#0A1128]/80 rounded-full blur-3xl" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0A111C]/40 to-[#0A111C]" />
        </div>
      )}

      {/* Hero Content */}
      <div className="relative z-20 w-full px-6 sm:px-12 lg:px-16 py-16 sm:py-24 flex flex-col justify-center items-start max-w-4xl">
        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-black/60 border border-[#23273A] rounded-sm mb-6 shadow-sm">
          <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
          <span className="font-mono text-[10px] sm:text-xs tracking-[0.2em] text-[#FFC000] uppercase font-bold inline-flex items-center flex-wrap gap-1">
            DROP EN VIVO // PURO RESET {showFootprint && <span className="text-[#FF5E00] font-heading italic font-extrabold ml-1 inline-flex items-center gap-1">· BY <NoxaLogo className="h-3.5 w-auto inline-block -mt-0.5" /></span>}
          </span>
        </div>

        {/* Brand Main Heading */}
        <h1 className="font-heading italic font-black text-4xl sm:text-6xl lg:text-7xl uppercase tracking-tight text-white leading-none">
          {title}
        </h1>

        {/* Subtitle */}
        <p className="mt-3 font-heading italic font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-wider text-[#FF5E00]">
          {subtitle}
        </p>

        {/* Description */}
        <p className="mt-4 max-w-xl text-sm sm:text-base text-gray-300 font-sans font-normal leading-relaxed">
          {description}
        </p>

        {/* CTAs */}
        <div className="mt-8 flex flex-wrap gap-4 items-center">
          <Link 
            href={ctaUrl}
            data-preserve-color="true"
            className="rounded-md bg-gradient-to-r from-[#FF5E00] to-[#FFC000] px-7 py-3.5 text-xs sm:text-sm font-heading italic font-extrabold text-black shadow-lg shadow-orange-500/20 hover:brightness-105 active:scale-[0.98] transition-all uppercase tracking-wider"
          >
            {ctaText}
          </Link>

          <Link 
            href={secondaryCtaUrl}
            className="rounded-md border border-[#23273A] bg-black/40 hover:bg-white/10 px-6 py-3.5 text-xs sm:text-sm font-heading font-bold text-white transition-all uppercase tracking-wider"
          >
            {secondaryCtaText}
          </Link>
        </div>
      </div>
    </div>
  );
}
