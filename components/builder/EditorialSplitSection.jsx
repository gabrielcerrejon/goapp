"use client";

import { useRef, useState, useEffect } from "react";
import Link from "@/components/shared/LocalizedLink";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Sparkles, ArrowRight, Upload, Image as ImageIcon, Check, Loader2, Camera } from "lucide-react";
import useI18n from "@/hooks/useI18n";
import { getDevicePerformanceTier } from "@/lib/motion/performance";
import InlineSvg from "@/components/shared/InlineSvg";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import { processAndUploadProductImage, optimizeImage } from "@/lib/utils/imageOptimizer";
import useStoreConfig from "@/hooks/useStoreConfig";
import { isParentProjectFootprintActive } from "@/config/store.config";

export default function EditorialSplitSection({
  section,
  mode = "live",
  viewport = "desktop",
  isSelected = false,
  onSelect = () => {},
  onUpdateSection = () => {},
  onUpdateElement = () => {},
  sharedData = {},
}) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const containerRef = useRef(null);
  const imageFrameRef = useRef(null);
  const fileInputRef = useRef(null);
  const isEditMode = mode === "edit";
  const { translate } = useI18n();
  const { user } = useAuth();
  const [isUploading, setIsUploading] = useState(false);

  // Tilt & spotlight effect for the editorial image frame
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  // Extract content from containers if present, or fallback to section fields
  const containers = section?.containers || [];
  let headingEl = null;
  let paragraphEl = null;
  let badgeEl = null;
  let buttonEl = null;
  let imageEl = null;

  for (const cont of containers) {
    for (const el of cont.elements || []) {
      if (!headingEl && (el.type === "heading" || el.type === "HEADING")) headingEl = el;
      if (!paragraphEl && (el.type === "paragraph" || el.type === "text" || el.type === "PARAGRAPH")) paragraphEl = el;
      if (!badgeEl && (el.type === "badge" || el.type === "BADGE")) badgeEl = el;
      if (!buttonEl && (el.type === "button" || el.type === "BUTTON")) buttonEl = el;
      if (!imageEl && (el.type === "image" || el.type === "IMAGE")) imageEl = el;
    }
  }

  const headingText = headingEl?.content?.text || headingEl?.content?.title;
  const paragraphText = paragraphEl?.content?.text;
  const badgeText = badgeEl?.content?.text;
  const buttonElText = buttonEl?.content?.text;
  const buttonElUrl = buttonEl?.link?.url;
  const imageElSrc = imageEl?.content?.src;

  const eyebrow = badgeText ?? section?.eyebrow ?? section?.badge ?? "Nuestra Historia • Puro Reset";
  const title = headingText ?? section?.title ?? "De la compra-venta tradicional a emprender juntos";
  const subtitle = paragraphText ?? section?.subtitle ?? "";
  const buttonText = buttonElText ?? section?.buttonText ?? section?.ctaText ?? "Descubrir Colección";
  const buttonUrl = buttonElUrl ?? section?.buttonUrl ?? section?.ctaLink ?? "/categories";
  const isReverse = section?.reverse === true || section?.type === "image_text" || section?.layout === "image_left";
  const candidateImages = [
    typeof section?.image === "string" ? section.image.trim() : "",
    typeof section?.imageSrc === "string" ? section.imageSrc.trim() : "",
    typeof imageElSrc === "string" ? imageElSrc.trim() : "",
  ].filter(Boolean);
  const nonUnsplash = candidateImages.find((img) => !img.includes("images.unsplash.com") && !img.includes("unsplash"));
  const imageSrc = nonUnsplash || "";
  const imageAlt = imageEl?.content?.alt ?? section?.imageAlt ?? "Editorial Puro Reset";

  const handleTextUpdate = (field, newText) => {
    const trimmed = (newText || "").trim();
    const updates = { [field]: trimmed };
    if (section?.containers) {
      updates.containers = section.containers.map((cont) => ({
        ...cont,
        elements: (cont.elements || []).map((el) => {
          if (field === "eyebrow" && (el.type === "badge" || el.type === "BADGE")) {
            return { ...el, content: { ...el.content, text: trimmed } };
          }
          if (field === "title" && (el.type === "heading" || el.type === "HEADING")) {
            return { ...el, content: { ...el.content, text: trimmed, title: trimmed } };
          }
          if (field === "subtitle" && (el.type === "paragraph" || el.type === "text" || el.type === "PARAGRAPH")) {
            return { ...el, content: { ...el.content, text: trimmed } };
          }
          if (field === "buttonText" && (el.type === "button" || el.type === "BUTTON")) {
            return { ...el, content: { ...el.content, text: trimmed, label: trimmed } };
          }
          return el;
        }),
      }));
    }
    onUpdateSection(section?.id, updates);
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    const toastId = toast.loading("Optimizando y subiendo fotografía...");
    try {
      let newUrl = null;
      try {
        const result = await processAndUploadProductImage(file, user, { maxWidth: 800, maxHeight: 1000, quality: 0.72 });
        if (result?.url) newUrl = result.url;
      } catch (uploadErr) {
        console.warn("Storage upload failed, fallback to optimizeImage:", uploadErr);
      }

      if (!newUrl) {
        const optimized = await optimizeImage(file, { maxWidth: 800, maxHeight: 1000, quality: 0.72 });
        newUrl = optimized?.dataUrl;
      }

      if (newUrl) {
        const updates = { image: newUrl, imageSrc: newUrl };
        if (section?.containers && section.containers.length > 0) {
          let hasImage = false;
          updates.containers = section.containers.map((cont) => ({
            ...cont,
            elements: (cont.elements || []).map((el) => {
              if (el.type === "image" || el.type === "IMAGE") {
                hasImage = true;
                return { ...el, content: { ...el.content, src: newUrl } };
              }
              return el;
            }),
          }));
          if (!hasImage && updates.containers[0]) {
            updates.containers[0].elements = [
              ...(updates.containers[0].elements || []),
              {
                id: `el-img-${Date.now()}`,
                type: "image",
                content: { src: newUrl, alt: "Foto Editorial" },
              },
            ];
          }
        }
        onUpdateSection(section?.id, updates);
        toast.success("Foto actualizada correctamente", { id: toastId });
      } else {
        toast.error("No se pudo procesar la imagen", { id: toastId });
      }
    } catch (err) {
      console.error("Error al subir foto:", err);
      toast.error("Error al procesar la imagen", { id: toastId });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleMouseMove = (e) => {
    if (isEditMode || !imageFrameRef.current) return;
    const rect = imageFrameRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: x * 10, y: -y * 10 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
    setIsHovered(false);
  };

  // GSAP ScrollTrigger Entrance Animation
  useGSAP(
    () => {
      if (typeof window === "undefined" || !containerRef.current) return;
      const isSimulator = Boolean(
        window.__ANTIGRAVITY_SIMULATOR__ ||
          containerRef.current.closest("[data-simulator='true']") ||
          containerRef.current.closest(".builder-mobile-canvas")
      );
      const isEditorOrPreview = isEditMode || mode === "preview" || isSimulator;
      const perfTier = getDevicePerformanceTier();
      const isLowTier = perfTier === "low";
      const isReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isMobileMode = viewport === "mobile" || window.innerWidth < 768;

      if (isEditorOrPreview || isLowTier || isReduced || isMobileMode) {
        gsap.set(".editorial-split-anim", {
          clearProps: "all",
          opacity: 1,
          y: 0,
          filter: "none",
          visibility: "visible",
        });
        return;
      }

      gsap.registerPlugin(ScrollTrigger);
      const scroller = containerRef.current.closest("[data-simulator='true']") || window;

      gsap.fromTo(
        containerRef.current.querySelectorAll(".editorial-split-anim"),
        { y: 35, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          stagger: 0.12,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: containerRef.current,
            scroller,
            start: "top 88%",
            once: true,
          },
        }
      );
    },
    {
      scope: containerRef,
      dependencies: [isEditMode, mode, viewport],
    }
  );

  const paddingY = section?.style?.paddingY || "py-1 sm:py-2";
  const isSectionBgDark = sharedData?.isSectionBgDark || false;

  const maxWidthRaw = section?.style?.maxWidth || sharedData?.sectionMaxWidth || "max-w-7xl";
  const isCustomWidth = maxWidthRaw && !maxWidthRaw.startsWith("max-w-");
  const maxWidthClass = isCustomWidth ? "" : maxWidthRaw;
  const maxWidthStyle = isCustomWidth ? { maxWidth: maxWidthRaw } : {};

  return (
    <section
      id={section?.id || "editorial-split-section"}
      ref={containerRef}
      data-editable="block"
      data-editable-type="container"
      onClick={
        isEditMode
          ? (e) => {
              e.stopPropagation();
              onSelect("section", section?.id);
            }
          : undefined
      }
      style={maxWidthStyle}
      className={`w-full ${paddingY} px-4 sm:px-6 md:px-8 ${maxWidthClass} mx-auto transition-all relative ${
        isEditMode
          ? isSelected
            ? "ring-2 ring-emerald-500 rounded-3xl"
            : "hover:outline-dashed hover:outline-1 hover:outline-neutral-300 rounded-3xl"
          : ""
      }`}
    >
      {/* Badge identificativo en modo editor */}
      {isEditMode && isSelected && (
        <span className="absolute -top-3 left-6 z-30 bg-emerald-950 text-emerald-300 text-[9px] font-bold uppercase tracking-wider px-2.5 py-1 rounded shadow-md border border-emerald-600/50 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          <span>SECCIÓN EDITORIAL • {isReverse ? "FOTO IZQUIERDA" : "FOTO DERECHA"}</span>
        </span>
      )}

      {/* ELEMENTO INTERACTIVO DE FONDO NO MODIFICABLE: Ethereal glow Apple */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none -z-10" aria-hidden="true">
        <div
          className={`absolute ${
            isReverse ? "-top-[15%] -left-[10%]" : "-bottom-[15%] -right-[10%]"
          } w-[500px] h-[350px] rounded-full blur-[110px] opacity-25`}
          style={{
            background: isReverse
              ? "radial-gradient(circle, rgba(255, 94, 0, 0.28) 0%, rgba(249, 115, 22, 0.12) 50%, transparent 70%)"
              : "radial-gradient(circle, rgba(16, 185, 129, 0.25) 0%, rgba(59, 130, 246, 0.12) 50%, transparent 70%)",
          }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
        {/* COLUMNA DE TEXTO */}
        <div
          className={`lg:col-span-7 flex flex-col justify-center ${
            isReverse ? "lg:order-2" : "lg:order-1"
          }`}
        >
          {/* Eyebrow Pill Badge */}
          {eyebrow && (
            <div
              onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
              className={`editorial-split-anim inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-900/[0.04] dark:bg-white/[0.06] border border-neutral-900/10 dark:border-white/10 backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)] w-fit mb-5 ${
                isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded-full" : ""
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#FF5E00] animate-pulse shrink-0" />
              <span
                contentEditable={isEditMode}
                suppressContentEditableWarning={true}
                onBlur={(e) => handleTextUpdate("eyebrow", e.currentTarget.innerText)}
                className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-neutral-800 dark:text-neutral-200 outline-none"
              >
                {isEditMode ? eyebrow : translate(eyebrow)}
              </span>
            </div>
          )}

          {/* Titular Principal */}
          {title && (
            <h2
              onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onBlur={(e) => handleTextUpdate("title", e.currentTarget.innerText)}
              className={`editorial-split-anim text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.12] text-neutral-900 dark:text-white mb-6 outline-none ${
                isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded px-1 -mx-1" : ""
              }`}
            >
              {isEditMode ? title : translate(title)}
            </h2>
          )}

          {/* Párrafos de la historia */}
          {subtitle && (
            <div
              onClick={isEditMode ? (e) => { e.stopPropagation(); onSelect("section", section?.id); } : undefined}
              contentEditable={isEditMode}
              suppressContentEditableWarning={true}
              onBlur={(e) => handleTextUpdate("subtitle", e.currentTarget.innerText)}
              className={`editorial-split-anim text-base sm:text-lg leading-relaxed text-neutral-600 dark:text-neutral-300 space-y-4 max-w-2xl mb-8 whitespace-pre-line font-light outline-none ${
                isEditMode ? "cursor-text hover:outline-dashed hover:outline-1 hover:outline-emerald-500 rounded p-1 -m-1" : ""
              }`}
            >
              {isEditMode ? subtitle : translate(subtitle)}
            </div>
          )}

          {/* Botón CTA táctil estilo Apple */}
          {buttonText && (
            <div className="editorial-split-anim pt-1 flex items-center gap-4">
              {mode !== "live" ? (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect("section", section?.id);
                  }}
                  className="tactile-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-100 font-semibold text-sm transition-all shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                >
                  <span
                    contentEditable={isEditMode}
                    suppressContentEditableWarning={true}
                    onBlur={(e) => handleTextUpdate("buttonText", e.currentTarget.innerText)}
                    className="outline-none"
                  >
                    {isEditMode ? buttonText : translate(buttonText)}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </span>
              ) : (
                <Link
                  href={buttonUrl || "/categories"}
                  className="tactile-btn group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-100 font-semibold text-sm transition-all shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]"
                >
                  <span>{translate(buttonText)}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
              )}
            </div>
          )}
        </div>

        {/* COLUMNA DE IMAGEN EDITORIAL */}
        <div
          className={`lg:col-span-5 flex justify-center ${
            isReverse ? "lg:order-1" : "lg:order-2"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            className="hidden"
            onClick={(e) => {
              e.target.value = null;
            }}
            onChange={handleImageFileChange}
          />
          <div
            ref={imageFrameRef}
            onClick={
              isEditMode
                ? (e) => {
                    e.stopPropagation();
                    onSelect("section", section?.id);
                  }
                : undefined
            }
            onMouseMove={handleMouseMove}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={handleMouseLeave}
            style={{
              transform: isHovered
                ? `perspective(1000px) rotateY(${tilt.x}deg) rotateX(${tilt.y}deg) scale3d(1.015, 1.015, 1.015)`
                : "perspective(1000px) rotateY(0deg) rotateX(0deg) scale3d(1, 1, 1)",
              transition: isHovered ? "transform 0.1s ease-out" : "transform 0.5s ease-out",
            }}
            className="editorial-split-anim relative w-full max-w-lg aspect-[4/5] rounded-3xl overflow-hidden shadow-2xl border border-neutral-200/80 dark:border-white/10 ring-1 ring-black/5 bg-neutral-100 dark:bg-neutral-900 group"
          >
            {imageSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageSrc}
                alt={imageAlt}
                className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                loading="lazy"
              />
            ) : isEditMode ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-neutral-400 border-2 border-dashed border-neutral-300 dark:border-neutral-700 rounded-3xl">
                <ImageIcon className="w-12 h-12 mb-3 text-neutral-300 dark:text-neutral-600" />
                <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">Fotografía Editorial</p>
                <p className="text-[11px] text-neutral-400 mt-1">Toca el botón para subir una foto</p>
              </div>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-neutral-100 to-neutral-200 dark:from-neutral-900 dark:to-neutral-950 flex items-center justify-center" />
            )}

            {/* Botón flotante accesible en la esquina superior derecha */}
            {isEditMode && (
              <div className="absolute top-3 right-3 z-30 pointer-events-auto">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  disabled={isUploading}
                  className="px-3.5 py-2 rounded-full bg-black/85 backdrop-blur-md text-white border border-white/20 font-bold text-xs shadow-xl flex items-center gap-1.5 hover:bg-black hover:scale-105 active:scale-95 transition-all cursor-pointer"
                >
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>{isUploading ? "Subiendo..." : "Cambiar Foto"}</span>
                </button>
              </div>
            )}

            {/* Overlay central para cambiar foto en modo editor (móvil y PC) */}
            {isEditMode && (
              <div
                className={`absolute inset-0 z-20 transition-all flex flex-col items-center justify-center p-4 pointer-events-auto ${
                  imageSrc
                    ? isSelected
                      ? "bg-black/45 opacity-100"
                      : "bg-black/40 opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                    : "bg-black/25 opacity-100"
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  disabled={isUploading}
                  className="px-5 py-3 rounded-full bg-white text-neutral-900 font-bold text-xs shadow-2xl flex items-center gap-2 hover:scale-105 active:scale-95 transition-all cursor-pointer border border-neutral-200"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                      <span>Subiendo...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 text-emerald-600" />
                      <span>Cambiar Foto</span>
                    </>
                  )}
                </button>
                <p className="text-[11px] text-white/90 font-medium mt-2 drop-shadow text-center">
                  Toca para seleccionar o hacer una foto
                </p>
              </div>
            )}

            {/* Efecto Inner Highlight Apple en el borde superior */}
            <div className="absolute inset-0 pointer-events-none rounded-3xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]" />

            {/* Floating Glass Pill Badge en la esquina inferior */}
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none z-10">
              <span className="backdrop-blur-xl bg-black/50 text-white/95 border border-white/20 text-[11px] font-medium px-3 py-1 rounded-full shadow-lg">
                Puro Reset{showFootprint ? " • By Noxa" : ""}
              </span>
              <span className="backdrop-blur-xl bg-black/40 text-emerald-400 border border-emerald-400/30 text-[10px] font-mono px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-lg">
                <Check className="w-2.5 h-2.5" />
                <span>Original</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
