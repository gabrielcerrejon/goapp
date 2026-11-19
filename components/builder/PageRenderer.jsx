"use client";

import React, { useState, useEffect } from "react";
import SectionRenderer from "./SectionRenderer";
import SectionDividerHandle from "./SectionDividerHandle";
import SectionDividerVisual from "./SectionDividerVisual";
import { normalizeSection, getViewportForWidth } from "@/lib/builder/viewport";
import { preloadUsedFonts } from "@/src/fonts/registry";

class SectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.warn("[SectionErrorBoundary] Recovered from section error:", error?.message, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.mode === "edit") {
        return (
          <div className="p-4 my-2 border border-dashed border-amber-300 bg-amber-50/50 rounded-lg text-xs text-amber-800">
            Aviso: Esta sección tuvo una incidencia de renderizado temporal.
          </div>
        );
      }
      return null;
    }
    return this.props.children;
  }
}

const CANONICAL_MOBILE_WIDTH = 390;
const CANONICAL_DESKTOP_WIDTH = 1920;

export default function PageRenderer({
  pageData,
  sharedData = {},
  mode = "live",
  viewport = "desktop",
  selectedId = null,
  selectedType = null,
  onSelect = () => {},
  onUpdateElement = () => {},
  onDeleteElement = () => {},
  onDuplicateElement = () => {},
  onQuickAction = () => {},
  onUpdateSection = () => {},
}) {
  const [liveViewport, setLiveViewport] = useState("desktop");
  const [isMounted, setIsMounted] = useState(false);
  const [mobileZoom, setMobileZoom] = useState(1);
  const [desktopZoom, setDesktopZoom] = useState(1);
  const [isInsideSimulator, setIsInsideSimulator] = useState(false);
  const wrapperRef = React.useRef(null);

  useEffect(() => {
    setIsMounted(true);
    if (pageData && typeof window !== "undefined") {
      preloadUsedFonts(pageData);
    }
    if (wrapperRef.current && wrapperRef.current.closest('[data-simulator="true"]')) {
      setIsInsideSimulator(true);
    }
    if (mode !== "live" || typeof window === "undefined") return;

    const updateViewport = () => {
      const w = document.documentElement.clientWidth || window.innerWidth;
      const vp = getViewportForWidth(window.innerWidth);
      setLiveViewport(vp);
      if (vp === "mobile" && w > 0) {
        setMobileZoom(w / CANONICAL_MOBILE_WIDTH);
        setDesktopZoom(1);
      } else if (vp === "desktop" && w > 0) {
        setMobileZoom(1);
        if (w < CANONICAL_DESKTOP_WIDTH) {
          setDesktopZoom(w / CANONICAL_DESKTOP_WIDTH);
        } else {
          setDesktopZoom(1);
        }
      } else {
        setMobileZoom(1);
        setDesktopZoom(1);
      }
    };

    updateViewport();

    const mqMobile = window.matchMedia("(max-width: 767px)");
    const mqTablet = window.matchMedia("(min-width: 768px) and (max-width: 1023px)");
    const mqDesktop = window.matchMedia("(min-width: 1024px)");

    if (typeof mqMobile.addEventListener === "function") {
      mqMobile.addEventListener("change", updateViewport);
      mqTablet.addEventListener("change", updateViewport);
      mqDesktop.addEventListener("change", updateViewport);
    } else if (typeof mqMobile.addListener === "function") {
      mqMobile.addListener(updateViewport);
      mqTablet.addListener(updateViewport);
      mqDesktop.addListener(updateViewport);
    }

    window.addEventListener("resize", updateViewport, { passive: true });

    return () => {
      if (typeof mqMobile.removeEventListener === "function") {
        mqMobile.removeEventListener("change", updateViewport);
        mqTablet.removeEventListener("change", updateViewport);
        mqDesktop.removeEventListener("change", updateViewport);
      } else if (typeof mqMobile.removeListener === "function") {
        mqMobile.removeListener(updateViewport);
        mqTablet.removeListener(updateViewport);
        mqDesktop.removeListener(updateViewport);
      }
      window.removeEventListener("resize", updateViewport);
    };
  }, [mode]);

  useEffect(() => {
    if (pageData && typeof window !== "undefined") {
      preloadUsedFonts(pageData);
    }
  }, [pageData]);

  const effectiveViewport = mode === "edit"
    ? viewport
    : viewport !== "desktop"
    ? viewport
    : isMounted
    ? liveViewport
    : "desktop";

  const enrichedSharedData = React.useMemo(
    () => ({ ...sharedData, isClientMounted: isMounted }),
    [sharedData, isMounted]
  );

  if (!pageData || !pageData.sections || pageData.sections.length === 0) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-gray-500">
        <p className="text-lg">No hay secciones configuradas en esta página.</p>
      </div>
    );
  }

  // Sort and normalize sections by order
  const sortedSections = [...pageData.sections]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((sec) => normalizeSection(sec));

  const useCanonicalMobileScale =
    mode === "live" &&
    isMounted &&
    effectiveViewport === "mobile" &&
    !isInsideSimulator &&
    viewport === "desktop";

  const hasYgtSections = sortedSections.some(
    (s) => s.id?.includes("ygt") || s.type?.includes("ygt") || s.type === "facets_preview"
  );

  const useCanonicalDesktopScale =
    !hasYgtSections &&
    mode === "live" &&
    isMounted &&
    effectiveViewport === "desktop" &&
    !isInsideSimulator &&
    viewport === "desktop" &&
    desktopZoom < 1;

  const canonicalContainerStyle = useCanonicalMobileScale
    ? {
        width: `${CANONICAL_MOBILE_WIDTH}px`,
        maxWidth: `${CANONICAL_MOBILE_WIDTH}px`,
        zoom: mobileZoom,
        overflowX: "hidden",
      }
    : useCanonicalDesktopScale
    ? {
        width: `${CANONICAL_DESKTOP_WIDTH}px`,
        maxWidth: `${CANONICAL_DESKTOP_WIDTH}px`,
        zoom: desktopZoom,
        overflowX: "hidden",
        margin: "0 auto",
      }
    : undefined;

  return (
    <div
      ref={wrapperRef}
      className={hasYgtSections && mode === "live" ? "contents" : "flex flex-col w-full min-h-screen overflow-x-hidden"}
      data-active-viewport={effectiveViewport}
      style={canonicalContainerStyle}
    >
      {/* Margen superior interactivo para la primera sección */}
      {mode === "edit" && sortedSections.length > 0 && (
        <SectionDividerHandle
          isTopHandle={true}
          section={sortedSections[0]}
          viewport={effectiveViewport}
          selectedId={selectedId}
          onSelect={onSelect}
          onUpdateSection={onUpdateSection}
          sharedData={enrichedSharedData}
        />
      )}

      {sortedSections.map((section, index) => {
        const prevSection = sortedSections[index - 1] || null;
        const nextSection = sortedSections[index + 1] || null;
        const dividerConfig = section.divider || section.style?.divider;
        const hasPrevDivider = Boolean(prevSection && (prevSection.divider?.type || prevSection.style?.divider?.type) && (prevSection.divider?.type !== "none" && prevSection.style?.divider?.type !== "none"));

        return (
          <React.Fragment key={section.id}>
            <SectionErrorBoundary mode={mode}>
              <SectionRenderer
                section={section}
                isFirst={index === 0}
                hasPrevDivider={hasPrevDivider}
                sharedData={enrichedSharedData}
                mode={mode}
                viewport={effectiveViewport}
                selectedId={selectedId}
                onSelect={onSelect}
                onUpdateElement={onUpdateElement}
                onDeleteElement={onDeleteElement}
                onDuplicateElement={onDuplicateElement}
                onQuickAction={onQuickAction}
                onUpdateSection={onUpdateSection}
              />
            </SectionErrorBoundary>

            {/* Separador visual entre secciones (tanto en tienda viva como en modo editor) */}
            {nextSection && dividerConfig && dividerConfig.type && dividerConfig.type !== "none" && (
              <SectionDividerVisual
                section={section}
                nextSection={nextSection}
                divider={dividerConfig}
                mode={mode}
                viewport={effectiveViewport}
                sharedData={enrichedSharedData}
                onOpenCustomizer={mode === "edit" ? () => onSelect("divider", section.id) : null}
              />
            )}

            {mode === "edit" && nextSection && (
              <SectionDividerHandle
                section={section}
                nextSection={nextSection}
                viewport={effectiveViewport}
                selectedId={selectedId}
                selectedType={selectedType}
                onSelect={onSelect}
                onUpdateSection={onUpdateSection}
                sharedData={enrichedSharedData}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
