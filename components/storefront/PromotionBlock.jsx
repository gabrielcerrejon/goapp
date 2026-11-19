"use client";

import Link from "next/link";

export default function PromotionBlock({ promotion }) {
  if (!promotion) return null;

  return (
    <div className="flex flex-col md:flex-row items-center bg-[#0A1128] text-white rounded-xl overflow-hidden border border-[#1F2937] shadow-sm my-6">
      {promotion.image && (
        <div className="w-full md:w-1/2 h-64 md:h-auto self-stretch overflow-hidden">
          <img 
            src={promotion.image} 
            alt={promotion.title} 
            className="w-full h-full object-cover filter contrast-110 hover:scale-105 transition-transform duration-500" 
          />
        </div>
      )}
      <div className={`p-8 md:p-12 flex flex-col justify-center ${promotion.image ? 'md:w-1/2' : 'w-full text-center items-center'}`}>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-black/60 border border-[#1F2937] rounded-sm mb-3 w-max">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E00] animate-pulse" />
          <span className="text-[10px] font-mono text-[#FFC000] uppercase tracking-widest font-bold">
            PROMO FLASH // PURO RESET
          </span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-heading italic font-extrabold uppercase text-white mb-3 tracking-tight">
          {promotion.title}
        </h2>
        {promotion.subtitle && (
          <p className="text-sm sm:text-base text-gray-300 mb-6 leading-relaxed font-sans">
            {promotion.subtitle}
          </p>
        )}
        {promotion.ctaText && promotion.ctaUrl && (
          <Link 
            href={promotion.ctaUrl}
            className="inline-block bg-gradient-to-r from-[#FF5E00] to-[#FFC000] text-black font-bold text-xs uppercase tracking-widest px-6 py-3 rounded-md hover:brightness-110 transition-all duration-200 shadow-md w-max"
          >
            {promotion.ctaText} →
          </Link>
        )}
      </div>
    </div>
  );
}

