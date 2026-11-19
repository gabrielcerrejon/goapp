"use client";

import React from "react";
import VantaBackground from "@/components/motion/VantaBackground";
import { useI18n } from "@/hooks/useI18n";
import Link from "@/components/shared/LocalizedLink";
import { ArrowUpRight } from "lucide-react";
import InlineSvg from "@/components/shared/InlineSvg";

export default function AboutHaloVariant({
  section = {},
  content = {},
  viewport = "desktop",
}) {
  const { translate } = useI18n();
  const eyebrow = content.eyebrow || "MANIFIESTO & VISIÓN";
  const title = content.title || "No solo creamos prendas,\nconstruimos ecosistemas de diseño.";
  const description =
    content.description ||
    "Un espacio donde la arquitectura textil contemporánea, los materiales de alta fidelidad y la artesanía ética convergen para redefinir el estándar.";
  const ctaText = content.ctaText || "Conoce Nuestra Historia";
  const ctaLink = content.ctaLink || "/about";

  const isImageBg = section?.style?.backgroundType === "image" || section?.style?.backgroundType === "gif";
  const customBg = (section?.style?.backgroundType === "solid" && section?.style?.backgroundColor) ? section.style.backgroundColor : null;

  return (
    <section 
      style={customBg ? { backgroundColor: customBg } : undefined}
      className={`relative w-full overflow-hidden ${isImageBg ? "bg-transparent" : customBg ? "" : "bg-[#0a0a0a]"} text-white transition-colors duration-300`}
    >
      <VantaBackground
        effect="halo"
        options={{
          baseColor: 0x10b981,
          backgroundColor: 0x0a0a0a,
          amplitudeFactor: 1.2,
          size: 1.5,
        }}
        className="min-h-[70vh] sm:min-h-[85vh] flex items-center justify-center text-white"
      >
        <div className="container mx-auto px-4 py-20 flex flex-col items-center text-center relative z-10">
          {eyebrow && (
            <div className="rounded-full px-4 py-1.5 text-[10px] uppercase tracking-[0.2em] font-medium border border-emerald-500/30 bg-emerald-950/40 text-emerald-300 backdrop-blur-md mb-6 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block mr-2 animate-pulse" />
              {translate(eyebrow)}
            </div>
          )}

          <h2 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tighter mb-6 max-w-4xl leading-[1.08] whitespace-pre-line text-white">
            {(content.svg || section.svg) ? (
              <InlineSvg
                svg={content.svg || section.svg}
                height={content.svgHeight || section.svgHeight || "56px"}
                colorMode={content.svgColorMode || section.svgColorMode || "original"}
                fallbackText={title}
                className="inline-flex justify-center"
              />
            ) : (
              translate(title)
            )}
          </h2>

          {description && (
            <p className="text-sm sm:text-base md:text-lg text-neutral-300 max-w-2xl font-light leading-relaxed mb-8 whitespace-pre-line">
              {translate(description)}
            </p>
          )}

          {ctaText && (
            <Link
              href={ctaLink}
              className="group inline-flex items-center gap-3 pl-6 pr-2 py-2 rounded-full bg-white text-black font-semibold text-xs tracking-wide hover:bg-neutral-100 transition-all duration-300 active:scale-[0.98] shadow-lg"
            >
              <span>{translate(ctaText)}</span>
              <span className="w-7 h-7 rounded-full bg-black/10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-[0.5px] group-hover:scale-105">
                <ArrowUpRight className="w-3.5 h-3.5 text-black" />
              </span>
            </Link>
          )}
        </div>
      </VantaBackground>
    </section>
  );
}
