// components/admin/HomepageEditor.jsx
"use client";

import React, { useState, useEffect, useCallback } from "react";
import { getPageConfig, savePageConfig, SUPPORTED_PAGES } from "@/services/pages";
import LayersTree from "./LayersTree";
import Inspector from "./Inspector";
import RealisticPhone from "./RealisticPhone";
import PageRenderer from "@/components/builder/PageRenderer";

export default function HomepageEditor() {
  // Page selector state: 'home' | 'collections' | 'about'
  const [currentPage, setCurrentPage] = useState("home");
  const [sections, setSections] = useState([]);
  const [selectedSectionId, setSelectedSectionId] = useState(null);

  // Viewport mode: 'desktop' | 'mobile'
  const [viewportMode, setViewportMode] = useState("desktop");

  // Status & loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [notification, setNotification] = useState(null);

  // Load page configuration whenever currentPage changes
  const loadPageData = useCallback(async (pageId) => {
    setIsLoading(true);
    setSelectedSectionId(null); // Reset block selection in Inspector and LayersTree
    try {
      const config = await getPageConfig(pageId);
      setSections(config?.sections || []);
      setIsDirty(false);
    } catch (err) {
      console.error(`Error loading page "${pageId}":`, err);
      showNotification("error", `Error al cargar la página "${pageId}".`);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPageData(currentPage);
  }, [currentPage, loadPageData]);

  // Toast / notification helper
  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 3500);
  };

  // Switch page handler with dirty confirmation check
  const handlePageChange = (newPageId) => {
    if (newPageId === currentPage) return;
    if (isDirty) {
      const confirmLeave = window.confirm(
        "Tienes cambios sin guardar en esta página. ¿Deseas descartarlos y cambiar de página?"
      );
      if (!confirmLeave) return;
    }
    setCurrentPage(newPageId);
  };

  // Save current page configuration
  const handleSave = async () => {
    setIsSaving(true);
    try {
      await savePageConfig(currentPage, { sections });
      setIsDirty(false);
      const activePageInfo = SUPPORTED_PAGES.find((p) => p.id === currentPage);
      showNotification("success", `Página "${activePageInfo?.label || currentPage}" guardada con éxito.`);
    } catch (err) {
      console.error("Error al guardar página:", err);
      showNotification("error", "Error al guardar los cambios: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Section manipulation handlers
  const handleSelectSection = (id) => {
    setSelectedSectionId(id);
  };

  const handleUpdateSection = (updatedSection) => {
    setSections((prev) =>
      prev.map((sec) => (sec.id === updatedSection.id ? updatedSection : sec))
    );
    setIsDirty(true);
  };

  const handleAddSection = () => {
    const newId = `section-${Date.now()}`;
    const newSection = {
      id: newId,
      type: "hero",
      title: "Nuevo Título de Sección",
      subtitle: "Edita este texto desde el inspector lateral derecho.",
      badge: "✨ Novedad",
      buttonText: "Acción Principal",
      buttonLink: "#",
      align: "center",
      paddingY: "py-16 sm:py-24",
      backgroundColor: "bg-neutral-900",
    };
    setSections((prev) => [...prev, newSection]);
    setSelectedSectionId(newId);
    setIsDirty(true);
  };

  const handleDeleteSection = (idToDelete) => {
    setSections((prev) => prev.filter((sec) => sec.id !== idToDelete));
    if (selectedSectionId === idToDelete) {
      setSelectedSectionId(null);
    }
    setIsDirty(true);
  };

  const handleMoveSection = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sections.length) return;
    const reordered = [...sections];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setSections(reordered);
    setIsDirty(true);
  };

  const handleDuplicateSection = (idToDuplicate) => {
    const original = sections.find((s) => s.id === idToDuplicate);
    if (!original) return;
    const duplicated = {
      ...JSON.parse(JSON.stringify(original)),
      id: `section-${Date.now()}`,
      title: `${original.title || "Sección"} (Copia)`,
    };
    const index = sections.findIndex((s) => s.id === idToDuplicate);
    const newSections = [...sections];
    newSections.splice(index + 1, 0, duplicated);
    setSections(newSections);
    setSelectedSectionId(duplicated.id);
    setIsDirty(true);
  };

  const activeSection = sections.find((s) => s.id === selectedSectionId) || null;
  const activePageMeta = SUPPORTED_PAGES.find((p) => p.id === currentPage);

  return (
    <div className="flex flex-col h-screen w-full bg-neutral-950 text-neutral-100 overflow-hidden font-sans">
      
      {/* ========================================================================= */}
      {/* 1. TOP TOOLBAR: Minimalist Page Selector, Viewport Switcher & Actions     */}
      {/* ========================================================================= */}
      <header className="h-14 border-b border-neutral-800 bg-neutral-900/90 backdrop-blur-md px-4 flex items-center justify-between z-40 shrink-0">
        
        {/* Left: Branding & Elegant Multi-Page Selector */}
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50 animate-pulse" />
            <span className="font-bold text-sm tracking-wide text-white">Visual Editor</span>
          </div>

          <div className="h-4 w-px bg-neutral-800" />

          {/* SUTILE PAGE SELECTOR */}
          <div className="flex items-center space-x-2">
            <label htmlFor="page-selector" className="text-xs text-neutral-400 font-medium">
              Página:
            </label>
            <div className="relative">
              <select
                id="page-selector"
                value={currentPage}
                onChange={(e) => handlePageChange(e.target.value)}
                className="appearance-none bg-neutral-800 hover:bg-neutral-750 text-neutral-200 hover:text-white border border-neutral-700/80 hover:border-emerald-500/50 rounded-lg pl-3 pr-8 py-1.5 text-xs font-medium cursor-pointer transition-all focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-sm"
              >
                {SUPPORTED_PAGES.map((page) => (
                  <option key={page.id} value={page.id} className="bg-neutral-900 text-neutral-200">
                    {page.label}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-neutral-400">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>

            {/* Dirty indicator */}
            {isDirty && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                Cambios pendientes
              </span>
            )}
          </div>
        </div>

        {/* Center: Responsive Viewport Switcher (Desktop vs Mobile 390px) */}
        <div className="flex items-center space-x-1 bg-neutral-950/80 p-1 rounded-xl border border-neutral-800">
          {/* Desktop Mode Button */}
          <button
            onClick={() => setViewportMode("desktop")}
            className={`flex items-center space-x-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              viewportMode === "desktop"
                ? "bg-neutral-800 text-emerald-400 shadow-sm"
                : "text-neutral-400 hover:text-white"
            }`}
            title="Vista de escritorio (100% fluido)"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span className="hidden sm:inline">Desktop</span>
          </button>

          {/* Mobile Mode Button (Realistic 390px) */}
          <button
            onClick={() => setViewportMode("mobile")}
            className={`flex items-center space-x-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              viewportMode === "mobile"
                ? "bg-neutral-800 text-emerald-400 shadow-sm"
                : "text-neutral-400 hover:text-white"
            }`}
            title="Vista móvil iPhone (390px)"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
            <span className="hidden sm:inline">Móvil (390px)</span>
          </button>
        </div>

        {/* Right: Public Preview Link & Save Button */}
        <div className="flex items-center space-x-3">
          {/* Public Storefront Preview Link */}
          {activePageMeta && (
            <a
              href={activePageMeta.path}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-neutral-400 hover:text-white flex items-center space-x-1 px-2.5 py-1.5 rounded-lg hover:bg-neutral-800 transition-colors"
              title="Abrir página pública en una nueva pestaña"
            >
              <span>Ver Tienda</span>
              <svg className="w-3 h-3 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          )}

          {/* Save Button */}
          <button
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className={`flex items-center space-x-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              isSaving
                ? "bg-emerald-700 text-neutral-200 cursor-wait opacity-80"
                : "bg-emerald-500 hover:bg-emerald-400 text-neutral-950 shadow-md shadow-emerald-500/20 active:scale-95"
            }`}
          >
            {isSaving ? (
              <>
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                </svg>
                <span>Guardar Cambios</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. NOTIFICATION TOAST                                                      */}
      {/* ========================================================================= */}
      {notification && (
        <div
          className={`fixed top-16 right-6 z-50 px-4 py-2.5 rounded-xl shadow-2xl text-xs font-medium border flex items-center space-x-2 transition-all transform animate-bounce ${
            notification.type === "success"
              ? "bg-emerald-950 text-emerald-300 border-emerald-500/40"
              : "bg-red-950 text-red-300 border-red-500/40"
          }`}
        >
          <span>{notification.type === "success" ? "✓" : "⚠"}</span>
          <span>{notification.message}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. MAIN WORKSPACE: Layers Tree (Left) | Canvas (Center) | Inspector (Right) */}
      {/* ========================================================================= */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Sidebar: Layers Tree */}
        <aside className="w-64 shrink-0 h-full overflow-hidden hidden md:block">
          <LayersTree
            sections={sections}
            selectedSectionId={selectedSectionId}
            onSelectSection={handleSelectSection}
            onAddSection={handleAddSection}
            onDeleteSection={handleDeleteSection}
            onMoveSection={handleMoveSection}
            onDuplicateSection={handleDuplicateSection}
          />
        </aside>

        {/* Center Canvas Area with Responsive Viewport Control */}
        <main className="flex-1 h-full overflow-y-auto bg-neutral-950 relative flex flex-col items-center justify-start p-4 sm:p-6">
          
          {isLoading ? (
            <div className="flex flex-col items-center justify-center my-auto space-y-3">
              <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-neutral-400">Cargando configuración de {currentPage}...</p>
            </div>
          ) : (
            <div className="w-full flex justify-center">
              {viewportMode === "desktop" ? (
                /* Desktop Canvas: Full width fluid container with overflow prevention */
                <div className="w-full max-w-6xl rounded-2xl border border-neutral-800 bg-neutral-950 shadow-2xl overflow-hidden min-w-0">
                  <div className="px-4 py-2 bg-neutral-900/60 border-b border-neutral-800 text-[11px] text-neutral-400 flex items-center justify-between select-none">
                    <span className="font-mono text-emerald-400">Lienzo Desktop (100% fluido)</span>
                    <span>{sections.length} secciones configuradas</span>
                  </div>
                  <PageRenderer
                    sections={sections}
                    selectedSectionId={selectedSectionId}
                    onSelectSection={handleSelectSection}
                    isInteractive={true}
                  />
                </div>
              ) : (
                /* Mobile Canvas: Realistic iPhone frame with 390px width */
                <div className="flex flex-col items-center">
                  <div className="text-[11px] text-neutral-400 font-mono mb-2 bg-neutral-900 px-3 py-1 rounded-full border border-neutral-800">
                    Simulación Móvil Realista (390px)
                  </div>
                  <RealisticPhone>
                    <PageRenderer
                      sections={sections}
                      selectedSectionId={selectedSectionId}
                      onSelectSection={handleSelectSection}
                      isInteractive={true}
                    />
                  </RealisticPhone>
                </div>
              )}
            </div>
          )}

        </main>

        {/* Right Sidebar: Inspector */}
        <aside className="w-80 shrink-0 h-full overflow-hidden hidden lg:block">
          <Inspector
            selectedSection={activeSection}
            onUpdateSection={handleUpdateSection}
            onClose={() => setSelectedSectionId(null)}
          />
        </aside>

      </div>
    </div>
  );
}
