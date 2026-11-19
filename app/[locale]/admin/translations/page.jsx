"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import toast from "react-hot-toast";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import {
  Languages,
  Sparkles,
  RefreshCw,
  Search,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Filter,
  Check,
  X,
  Layers,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import {
  getStoredTranslations,
  saveTranslationItem,
  saveTranslationsBatch,
  deleteTranslationItem,
  translateTextOnline,
  translateTextsBatchOnline,
  extractTextsFromPage,
  extractTextsFromAbout,
  extractTextsFromCatalog,
  generateTranslationId,
} from "@/services/translations";
import { getHomepage } from "@/services/homepage";
import { getAboutPage } from "@/services/about";
import { getCatalogSettings } from "@/services/catalogSettings";
import { getAdminProducts } from "@/services/products";
import { getAdminCategories } from "@/services/categories";
import { TRANSLATIONS_MAP } from "@/hooks/useI18n";

export default function AdminTranslationsPage() {
  const [translationsList, setTranslationsList] = useState([]);
  const [extractedTexts, setExtractedTexts] = useState(new Map()); // text -> source
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState("all"); // 'all' | 'pending' | 'missing_en' | 'missing_fr' | 'complete'
  const [isTranslatingAll, setIsTranslatingAll] = useState(false);
  const [translationProgress, setTranslationProgress] = useState({ current: 0, total: 0 });
  const [rowLoading, setRowLoading] = useState({});
  const [editingRows, setEditingRows] = useState({});

  // Modal para añadir traducción manual
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSourceText, setNewSourceText] = useState("");
  const [newEnText, setNewEnText] = useState("");
  const [newFrText, setNewFrText] = useState("");
  const [isTranslatingModal, setIsTranslatingModal] = useState(false);

  const [isLoading, setIsLoading] = useState(true);

  // Carga única y eficiente de textos y traducciones almacenadas (evita 6 listeners permanentes)
  const loadData = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);
    try {
      const [storedList, homeData, aboutData, catSettings, categories, products] = await Promise.all([
        getStoredTranslations(forceRefresh),
        getHomepage("published").catch(() => null),
        getAboutPage("published").catch(() => null),
        getCatalogSettings("published").catch(() => null),
        getAdminCategories().catch(() => []),
        getAdminProducts(null, forceRefresh).catch(() => []),
      ]);

      if (storedList) {
        setTranslationsList(storedList);
      }

      const textSources = new Map();
      Object.keys(TRANSLATIONS_MAP || {}).forEach((t) => {
        textSources.set(t.trim(), "Sistema / Base");
      });

      if (homeData) {
        const homeTexts = extractTextsFromPage(homeData);
        homeTexts.forEach((t) => textSources.set(t.trim(), "Página de Inicio"));
      }
      if (aboutData) {
        const aboutTexts = extractTextsFromAbout(aboutData);
        aboutTexts.forEach((t) => textSources.set(t.trim(), "Sobre Nosotros"));
      }
      if (catSettings) {
        const catTexts = extractTextsFromCatalog(catSettings);
        catTexts.forEach((t) => textSources.set(t.trim(), "Catálogo"));
      }
      if (Array.isArray(categories)) {
        categories.forEach((c) => {
          if (c.name) textSources.set(c.name.trim(), "Categorías");
        });
      }
      if (Array.isArray(products)) {
        products.forEach((p) => {
          if (p.name) textSources.set(p.name.trim(), "Productos");
        });
      }

      setExtractedTexts(textSources);
    } catch (err) {
      console.error("Error loading translations data:", err);
      toast.error("Error al cargar los textos para traducción");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // 3. Unificar todos los textos identificados con sus traducciones
  const mergedItems = useMemo(() => {
    const map = new Map();

    // 1. Agregar textos detectados de la tienda
    extractedTexts.forEach((source, text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const staticEntry = TRANSLATIONS_MAP[trimmed] || TRANSLATIONS_MAP[trimmed.replace(/\s+/g, ' ')] || {};
      map.set(trimmed, {
        id: generateTranslationId(trimmed),
        sourceText: trimmed,
        en: staticEntry["en-US"] || "",
        fr: staticEntry["fr-FR"] || "",
        source: source || "Tienda",
        isStored: false,
      });
    });

    // 2. Sobrescribir / Añadir traducciones almacenadas en BD
    translationsList.forEach((item) => {
      if (!item?.sourceText) return;
      const trimmed = item.sourceText.trim();
      const existing = map.get(trimmed) || map.get(trimmed.replace(/\s+/g, ' '));
      map.set(trimmed, {
        id: item.id || generateTranslationId(trimmed),
        sourceText: trimmed,
        en: item.translations?.["en-US"] || existing?.en || "",
        fr: item.translations?.["fr-FR"] || existing?.fr || "",
        source: existing?.source || "Personalizado",
        isStored: true,
      });
    });

    return Array.from(map.values());
  }, [extractedTexts, translationsList]);

  // Estadísticas globales
  const stats = useMemo(() => {
    const total = mergedItems.length;
    let completeEn = 0;
    let completeFr = 0;
    let fullyComplete = 0;

    mergedItems.forEach((item) => {
      const hasEn = Boolean(item.en && item.en.trim());
      const hasFr = Boolean(item.fr && item.fr.trim());
      if (hasEn) completeEn++;
      if (hasFr) completeFr++;
      if (hasEn && hasFr) fullyComplete++;
    });

    const percentEn = total > 0 ? Math.round((completeEn / total) * 100) : 100;
    const percentFr = total > 0 ? Math.round((completeFr / total) * 100) : 100;

    return {
      total,
      completeEn,
      percentEn,
      completeFr,
      percentFr,
      fullyComplete,
      pending: total - fullyComplete,
    };
  }, [mergedItems]);

  // Filtrado de elementos
  const filteredItems = useMemo(() => {
    return mergedItems.filter((item) => {
      // Filtro de texto
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchSrc = item.sourceText.toLowerCase().includes(q);
        const matchEn = (item.en || "").toLowerCase().includes(q);
        const matchFr = (item.fr || "").toLowerCase().includes(q);
        if (!matchSrc && !matchEn && !matchFr) return false;
      }

      // Filtro por modo
      if (filterMode === "pending") {
        return !item.en?.trim() || !item.fr?.trim();
      }
      if (filterMode === "missing_en") {
        return !item.en?.trim();
      }
      if (filterMode === "missing_fr") {
        return !item.fr?.trim();
      }
      if (filterMode === "complete") {
        return Boolean(item.en?.trim() && item.fr?.trim());
      }
      return true;
    });
  }, [mergedItems, searchQuery, filterMode]);

  // Auto-traducir todo con IA
  const handleTranslateAll = async () => {
    const pendingList = mergedItems
      .filter((item) => !item.en?.trim() || !item.fr?.trim())
      .map((item) => item.sourceText);

    if (pendingList.length === 0) {
      toast.success("¡Todos los textos ya están traducidos al inglés y francés!");
      return;
    }

    setIsTranslatingAll(true);
    setTranslationProgress({ current: 0, total: pendingList.length });
    const toastId = toast.loading(`Traduciendo 0 de ${pendingList.length} textos con IA...`);

    try {
      const allResults = await translateTextsBatchOnline(
        pendingList,
        "es",
        ["en-US", "fr-FR"],
        (current, total) => {
          setTranslationProgress({ current, total });
          toast.loading(`Traduciendo ${current} de ${total} textos...`, { id: toastId });
        }
      );

      if (allResults && Object.keys(allResults).length > 0) {
        setTranslationsList((prev) => {
          const prevMap = new Map((prev || []).map((i) => [i.sourceText?.trim(), i]));
          Object.entries(allResults).forEach(([src, trans]) => {
            const trimmed = src.trim();
            const existing = prevMap.get(trimmed);
            prevMap.set(trimmed, {
              id: existing?.id || generateTranslationId(trimmed),
              sourceText: trimmed,
              translations: {
                ...(existing?.translations || {}),
                "en-US": trans["en-US"] || existing?.translations?.["en-US"] || "",
                "fr-FR": trans["fr-FR"] || existing?.translations?.["fr-FR"] || "",
              },
              updatedAt: new Date().toISOString(),
            });
          });
          return Array.from(prevMap.values());
        });
      }

      toast.success(`¡${pendingList.length} textos traducidos y sincronizados correctamente!`, {
        id: toastId,
      });
    } catch (error) {
      toast.error("Hubo un problema al traducir los textos.", { id: toastId });
    } finally {
      setIsTranslatingAll(false);
      setTranslationProgress({ current: 0, total: 0 });
    }
  };

  // Auto-traducir un solo elemento
  const handleAutoTranslateRow = async (item) => {
    setRowLoading((prev) => ({ ...prev, [item.id]: true }));
    try {
      const trans = await translateTextOnline(item.sourceText, "es", ["en-US", "fr-FR"]);
      toast.success("Traducción generada y guardada");
      const enText = trans["en-US"] || item.en;
      const frText = trans["fr-FR"] || item.fr;

      setTranslationsList((prev) => {
        const next = [...(prev || [])];
        const idx = next.findIndex((t) => t.sourceText?.trim() === item.sourceText?.trim());
        const updated = {
          id: item.id,
          sourceText: item.sourceText,
          translations: { "en-US": enText, "fr-FR": frText },
          updatedAt: new Date().toISOString(),
        };
        if (idx >= 0) next[idx] = updated;
        else next.push(updated);
        return next;
      });

      setEditingRows((prev) => ({
        ...prev,
        [item.id]: {
          en: enText,
          fr: frText,
        },
      }));
    } catch (e) {
      toast.error("Error al traducir el texto");
    } finally {
      setRowLoading((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  // Guardar edición manual de una fila
  const handleSaveRow = async (item) => {
    const edits = editingRows[item.id] || {};
    const enVal = edits.en !== undefined ? edits.en : item.en;
    const frVal = edits.fr !== undefined ? edits.fr : item.fr;

    setRowLoading((prev) => ({ ...prev, [item.id]: true }));
    try {
      const payload = {
        id: item.id,
        sourceText: item.sourceText,
        translations: {
          "en-US": enVal,
          "fr-FR": frVal,
        },
      };
      await saveTranslationItem(payload);

      setTranslationsList((prev) => {
        const next = [...(prev || [])];
        const idx = next.findIndex((t) => (t.id && t.id === item.id) || t.sourceText?.trim() === item.sourceText?.trim());
        const updated = {
          ...payload,
          updatedAt: new Date().toISOString(),
        };
        if (idx >= 0) next[idx] = updated;
        else next.push(updated);
        return next;
      });

      toast.success("Traducción guardada");
      // Limpiar estado de edición
      setEditingRows((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    } catch (e) {
      toast.error("Error al guardar la traducción");
    } finally {
      setRowLoading((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  // Eliminar traducción de BD
  const handleDeleteRow = async (item) => {
    if (!confirm(`¿Eliminar la traducción personalizada de "${item.sourceText}"?`)) return;
    try {
      await deleteTranslationItem(item.id);
      setTranslationsList((prev) => (prev || []).filter((t) => t.id !== item.id && t.sourceText?.trim() !== item.sourceText?.trim()));
      toast.success("Traducción eliminada");
    } catch (e) {
      toast.error("Error al eliminar");
    }
  };

  // Auto-traducir dentro del modal de nuevo texto
  const handleAutoTranslateInModal = async () => {
    if (!newSourceText.trim()) {
      toast.error("Escribe primero el texto original en español");
      return;
    }
    setIsTranslatingModal(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: newSourceText.trim(),
          from: "es",
          targets: ["en-US", "fr-FR"],
        }),
      });
      const data = await res.json();
      const match = data?.translations?.[newSourceText.trim()] || {};
      if (match["en-US"]) setNewEnText(match["en-US"]);
      if (match["fr-FR"]) setNewFrText(match["fr-FR"]);
      toast.success("Traducción generada con IA");
    } catch (e) {
      toast.error("Error al traducir");
    } finally {
      setIsTranslatingModal(false);
    }
  };

  // Guardar nuevo texto desde el modal
  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!newSourceText.trim()) return;

    try {
      const newItem = {
        id: generateTranslationId(newSourceText.trim()),
        sourceText: newSourceText.trim(),
        translations: {
          "en-US": newEnText.trim(),
          "fr-FR": newFrText.trim(),
        },
      };
      await saveTranslationItem(newItem);
      setTranslationsList((prev) => {
        const next = [...(prev || [])];
        const idx = next.findIndex((t) => t.sourceText?.trim() === newItem.sourceText);
        const updated = { ...newItem, updatedAt: new Date().toISOString() };
        if (idx >= 0) next[idx] = updated;
        else next.push(updated);
        return next;
      });
      toast.success("Traducción añadida correctamente");
      setShowAddModal(false);
      setNewSourceText("");
      setNewEnText("");
      setNewFrText("");
    } catch (e) {
      toast.error("Error al guardar");
    }
  };

  return (
    <div className="w-full max-w-7xl min-w-0 mx-auto space-y-5 sm:space-y-6 pb-16">
      {/* ─── CABECERA PRINCIPAL ─── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Traducciones
          </h1>
          <AdminInfoButton
            title="Traducciones y Sincronización"
            subtitle="Traducción automática y sincronizada de la tienda (ES, EN y FR)."
            align="left"
            ariaLabel="Ver acciones de sincronización de traducciones"
          >
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={isLoading}
              className="w-full justify-center px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? "animate-spin" : ""}`} />
              <span>Refrescar fuentes</span>
            </button>
          </AdminInfoButton>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap w-full md:w-auto">
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex-1 md:flex-initial justify-center px-3.5 py-2 bg-white/80 border border-white/95 text-slate-700 hover:bg-white rounded-full text-xs font-semibold flex items-center gap-2 transition-all shadow-2xs cursor-pointer"
          >
            <Plus className="w-4 h-4 text-slate-500" />
            <span>Añadir Texto</span>
          </button>

          <button
            type="button"
            disabled={isTranslatingAll}
            onClick={handleTranslateAll}
            className="flex-1 md:flex-initial justify-center px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-full text-xs font-bold flex items-center gap-2 transition-all shadow-[0_6px_18px_-4px_rgba(16,185,129,0.35)] disabled:opacity-50 cursor-pointer corux-tactile"
          >
            <Sparkles className={`w-4 h-4 ${isTranslatingAll ? "animate-spin" : ""}`} />
            <span>
              {isTranslatingAll
                ? `Traduciendo (${translationProgress.current}/${translationProgress.total})...`
                : "Auto-traducir todo con IA"}
            </span>
          </button>
        </div>
      </div>

      {/* ─── TARJETAS DE ESTADO Y MÉTRICAS ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Textos */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">
              Total de Textos
            </span>
            <div className="mt-1.5 sm:mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">{stats.total}</span>
              <span className="text-[11px] sm:text-xs text-slate-500 font-medium">Detectados</span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-1.5 sm:mt-2 line-clamp-1 sm:line-clamp-none">
              Inicio, catálogo, sobre nosotros y productos
            </p>
          </div>
        </div>

        {/* Inglés */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em] flex items-center gap-1 sm:gap-1.5">
                <span>🇬🇧</span> Inglés
              </span>
              <span className="text-xs font-bold text-emerald-600">{stats.percentEn}%</span>
            </div>
            <div className="mt-1.5 sm:mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">{stats.completeEn}</span>
              <span className="text-[11px] sm:text-xs text-slate-500 font-medium">de {stats.total}</span>
            </div>
            <div className="w-full bg-slate-200/60 h-1.5 rounded-full mt-2.5 sm:mt-3 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.percentEn}%` }}
              />
            </div>
          </div>
        </div>

        {/* Francés */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em] flex items-center gap-1 sm:gap-1.5">
                <span>🇫🇷</span> Francés
              </span>
              <span className="text-xs font-bold text-emerald-600">{stats.percentFr}%</span>
            </div>
            <div className="mt-1.5 sm:mt-2 flex items-baseline justify-between">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">{stats.completeFr}</span>
              <span className="text-[11px] sm:text-xs text-slate-500 font-medium">de {stats.total}</span>
            </div>
            <div className="w-full bg-slate-200/60 h-1.5 rounded-full mt-2.5 sm:mt-3 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.percentFr}%` }}
              />
            </div>
          </div>
        </div>

        {/* Estado Global */}
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel liquid-glass-interactive p-3.5 sm:p-5 h-full flex flex-col justify-between">
            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">
              Sincronización
            </span>
            <div className="mt-1.5 sm:mt-2 flex items-center gap-1.5 sm:gap-2">
              {stats.pending === 0 ? (
                <>
                  <CheckCircle2 className="w-5 h-5 sm:w-7 sm:h-7 text-emerald-500 shrink-0" />
                  <span className="text-sm sm:text-lg font-bold text-slate-900">100% Ok</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-5 h-5 sm:w-7 sm:h-7 text-amber-500 shrink-0" />
                  <span className="text-sm sm:text-lg font-bold text-amber-600">
                    {stats.pending} pendientes
                  </span>
                </>
              )}
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-400 mt-1.5 sm:mt-2 line-clamp-1 sm:line-clamp-none">
              Traducción automática activa
            </p>
          </div>
        </div>
      </div>

      {/* ─── FILTROS Y BÚSQUEDA ─── */}
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Buscador */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por texto en ES, EN o FR..."
              className="w-full pl-9 pr-4 py-2 bg-white/80 border border-white/90 rounded-full text-xs focus:bg-white focus:ring-1 focus:ring-slate-900 outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Pestañas de Filtro */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
            {[
              { id: "all", label: `Todos (${mergedItems.length})` },
              { id: "pending", label: `Pendientes (${stats.pending})` },
              { id: "missing_en", label: "Falta Inglés" },
              { id: "missing_fr", label: "Falta Francés" },
              { id: "complete", label: `Completos (${stats.fullyComplete})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  filterMode === tab.id
                    ? "bg-slate-900/95 text-white shadow-[0_4px_12px_rgba(15,23,42,0.2)]"
                    : "bg-white/75 text-slate-600 hover:bg-white border border-white/90"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ─── TABLA DE TRADUCCIONES ─── */}
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white/45 backdrop-blur-md border-b border-slate-200/50 text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">
                  <th className="py-3.5 px-4 w-[34%]">Texto Original (Español)</th>
                  <th className="py-3.5 px-4 w-[28%]">
                    <span className="flex items-center gap-1">
                      <span>🇬🇧</span> Inglés (en-US)
                    </span>
                  </th>
                  <th className="py-3.5 px-4 w-[28%]">
                    <span className="flex items-center gap-1">
                      <span>🇫🇷</span> Francés (fr-FR)
                    </span>
                  </th>
                  <th className="py-3.5 px-4 text-right w-[10%]">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40 text-xs">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-slate-400">
                      <p className="text-sm font-medium">No se encontraron textos que coincidan</p>
                      <p className="text-xs mt-1">Prueba con otra búsqueda o pulsa "Añadir Texto"</p>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isLoading = rowLoading[item.id];
                    const edits = editingRows[item.id] || {};
                    const currentEn = edits.en !== undefined ? edits.en : item.en;
                    const currentFr = edits.fr !== undefined ? edits.fr : item.fr;
                    const isModified = edits.en !== undefined || edits.fr !== undefined;

                    return (
                      <tr key={item.id} className="hover:bg-white/55 transition-colors group">
                        {/* Original (Español) */}
                        <td className="py-3 px-4 align-top">
                          <div className="font-medium text-slate-900 whitespace-pre-line leading-relaxed max-w-sm">
                            {item.sourceText}
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/80 text-slate-600 border border-white/90">
                              {item.source}
                            </span>
                            {item.isStored && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-50/15 text-emerald-800 border border-emerald-500/25">
                                Personalizado
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Inglés */}
                        <td className="py-3 px-4 align-top">
                          <div className="space-y-1">
                            <textarea
                              rows={2}
                              value={currentEn || ""}
                              placeholder="Traducción en inglés..."
                              onChange={(e) =>
                                setEditingRows((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...(prev[item.id] || {}),
                                    en: e.target.value,
                                  },
                                }))
                              }
                              className={`w-full p-2 border rounded-xl text-xs leading-relaxed outline-none transition-all ${
                                currentEn
                                  ? "bg-white/80 border-white/90 focus:border-slate-900"
                                  : "bg-amber-50/60 border-amber-200 placeholder-amber-400"
                              }`}
                            />
                          </div>
                        </td>

                        {/* Francés */}
                        <td className="py-3 px-4 align-top">
                          <div className="space-y-1">
                            <textarea
                              rows={2}
                              value={currentFr || ""}
                              placeholder="Traducción en francés..."
                              onChange={(e) =>
                                setEditingRows((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...(prev[item.id] || {}),
                                    fr: e.target.value,
                                  },
                                }))
                              }
                              className={`w-full p-2 border rounded-xl text-xs leading-relaxed outline-none transition-all ${
                                currentFr
                                  ? "bg-white/80 border-white/90 focus:border-slate-900"
                                  : "bg-amber-50/60 border-amber-200 placeholder-amber-400"
                              }`}
                            />
                          </div>
                        </td>

                        {/* Acciones */}
                        <td className="py-3 px-4 align-top text-right">
                          <div className="flex items-center justify-end gap-1.5 pt-1">
                            {/* Botón Auto-traducir fila con IA */}
                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() => handleAutoTranslateRow(item)}
                              title="Traducir automáticamente con IA"
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50/15 rounded-lg transition-colors disabled:opacity-40"
                            >
                              <Sparkles className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
                            </button>

                            {/* Botón Guardar cambios si fue editado */}
                            {isModified && (
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleSaveRow(item)}
                                title="Guardar traducción"
                                className="p-1.5 bg-slate-900/95 text-white hover:bg-slate-800 rounded-lg transition-colors shadow-2xs"
                              >
                                <Save className="w-4 h-4" />
                              </button>
                            )}

                            {/* Botón Eliminar si es personalizado */}
                            {item.isStored && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(item)}
                                title="Eliminar traducción personalizada"
                                className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Vista móvil: Tarjetas de traducción */}
          <div className="md:hidden divide-y divide-slate-200/40">
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                <p className="text-sm font-medium">No se encontraron textos que coincidan</p>
                <p className="text-xs mt-1">Prueba con otra búsqueda o pulsa "Añadir Texto"</p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const isLoading = rowLoading[item.id];
                const edits = editingRows[item.id] || {};
                const currentEn = edits.en !== undefined ? edits.en : item.en;
                const currentFr = edits.fr !== undefined ? edits.fr : item.fr;
                const isModified = edits.en !== undefined || edits.fr !== undefined;

                return (
                  <div key={item.id} className="p-4 space-y-3 hover:bg-white/45 transition-colors">
                    {/* Origen y texto original */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/80 text-slate-600 border border-white/90">
                          {item.source}
                        </span>
                        {item.isStored && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-50/15 text-emerald-800 border border-emerald-500/25">
                            Personalizado
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 leading-relaxed whitespace-pre-line bg-white/75 p-2.5 rounded-xl border border-white/90">
                        {item.sourceText}
                      </div>
                    </div>

                    {/* Campos de traducción EN y FR */}
                    <div className="space-y-2.5">
                      <div>
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 mb-1">
                          <span>🇬🇧</span>
                          <span>Inglés (en-US)</span>
                        </label>
                        <textarea
                          rows={2}
                          value={currentEn || ""}
                          placeholder="Traducción en inglés..."
                          onChange={(e) =>
                            setEditingRows((prev) => ({
                              ...prev,
                              [item.id]: {
                                ...(prev[item.id] || {}),
                                en: e.target.value,
                              },
                            }))
                          }
                          className={`w-full p-2.5 border rounded-xl text-xs leading-relaxed outline-none transition-all ${
                            currentEn
                              ? "bg-white/80 border-white/90 focus:border-slate-900"
                              : "bg-amber-50/60 border-amber-200 placeholder-amber-400"
                          }`}
                        />
                      </div>

                      <div>
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 mb-1">
                          <span>🇫🇷</span>
                          <span>Francés (fr-FR)</span>
                        </label>
                        <textarea
                          rows={2}
                          value={currentFr || ""}
                          placeholder="Traducción en francés..."
                          onChange={(e) =>
                            setEditingRows((prev) => ({
                              ...prev,
                              [item.id]: {
                                ...(prev[item.id] || {}),
                                fr: e.target.value,
                              },
                            }))
                          }
                          className={`w-full p-2.5 border rounded-xl text-xs leading-relaxed outline-none transition-all ${
                            currentFr
                              ? "bg-white/80 border-white/90 focus:border-slate-900"
                              : "bg-amber-50/60 border-amber-200 placeholder-amber-400"
                          }`}
                        />
                      </div>
                    </div>

                    {/* Botones de acción táctiles en móvil */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleAutoTranslateRow(item)}
                        className="flex-1 py-2.5 px-3 bg-emerald-50/15 text-emerald-800 border border-emerald-500/25 hover:bg-emerald-500/20 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                        <span>Auto-traducir</span>
                      </button>

                      {isModified && (
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => handleSaveRow(item)}
                          className="flex-1 py-2.5 px-3 bg-slate-900/95 text-white hover:bg-slate-800 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Guardar</span>
                        </button>
                      )}

                      {item.isStored && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(item)}
                          title="Eliminar traducción"
                          className="p-2.5 text-rose-500 hover:bg-rose-500/10 rounded-full border border-rose-500/25 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ─── MODAL: AÑADIR NUEVA TRADUCCIÓN ─── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="liquid-glass-bezel max-w-lg w-full">
            <div className="liquid-glass-panel max-h-[90vh] overflow-y-auto p-4 sm:p-6 bg-white/90 backdrop-blur-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200/50">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-800 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Languages className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-sm sm:text-base text-slate-900">Añadir Nueva Traducción</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Texto Original en Español *
                  </label>
                  <textarea
                    rows={2}
                    value={newSourceText}
                    onChange={(e) => setNewSourceText(e.target.value)}
                    placeholder="Ej: Nueva colección de abrigos de lana"
                    className="w-full border border-white/90 bg-white/85 rounded-xl p-2.5 text-xs focus:ring-1 focus:ring-slate-900 outline-none"
                    required
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isTranslatingModal || !newSourceText.trim()}
                    onClick={handleAutoTranslateInModal}
                    className="px-3.5 py-1.5 bg-emerald-50/15 text-emerald-800 border border-emerald-500/25 hover:bg-emerald-500/20 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${isTranslatingModal ? "animate-spin" : ""}`} />
                    <span>{isTranslatingModal ? "Traduciendo..." : "Auto-traducir con IA"}</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Traducción en Inglés (en-US)
                  </label>
                  <textarea
                    rows={2}
                    value={newEnText}
                    onChange={(e) => setNewEnText(e.target.value)}
                    placeholder="Ej: New wool coat collection"
                    className="w-full border border-white/90 bg-white/85 rounded-xl p-2.5 text-xs focus:ring-1 focus:ring-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Traducción en Francés (fr-FR)
                  </label>
                  <textarea
                    rows={2}
                    value={newFrText}
                    onChange={(e) => setNewFrText(e.target.value)}
                    placeholder="Ej: Nouvelle collection de manteaux en laine"
                    className="w-full border border-white/90 bg-white/85 rounded-xl p-2.5 text-xs focus:ring-1 focus:ring-slate-900 outline-none"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-200/50">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 border border-white/90 bg-white/80 rounded-full text-xs font-semibold text-slate-600 hover:bg-white transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 sm:py-2 bg-slate-900/95 hover:bg-slate-800 text-white rounded-full text-xs font-bold shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35)] transition-colors"
                  >
                    Guardar Traducción
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
