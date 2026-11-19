"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import PageRenderer from "@/components/builder/PageRenderer";
import RealisticLaptop from "./mockups/RealisticLaptop";
import RealisticTablet from "./mockups/RealisticTablet";
import RealisticPhone from "./mockups/RealisticPhone";
import Inspector from "./Inspector";
import SectionLibrary from "./SectionLibrary";
import ElementLibrary from "./ElementLibrary";
import {
  createSectionPreset,
  createElementPreset,
  cloneSection,
  cloneElement,
  SECTION_TYPES,
} from "@/lib/builder/schema";
import { normalizeElement, normalizeSection } from "@/lib/builder/viewport";
import CatalogCanvasPreview from "./CatalogCanvasPreview";
import CatalogInspector from "./CatalogInspector";
import AboutCanvasPreview from "./AboutCanvasPreview";
import BrandsCanvasPreview from "./BrandsCanvasPreview";
import BrandsInspector from "./BrandsInspector";
import EditorStaticHeader from "./EditorStaticHeader";
import EditorStaticFooter from "./EditorStaticFooter";
import { 
  getCatalogSettings, 
  saveCatalogDraft, 
  publishCatalogConfig, 
  DEFAULT_CATALOG_CONFIG 
} from "@/services/catalogSettings";
import {
  getAdminAbout,
  saveAboutDraft,
  publishAbout,
  DEFAULT_ABOUT_PAGE,
} from "@/services/about";
import {
  getBrandsSettings,
  saveBrandsDraft,
  publishBrandsConfig,
  DEFAULT_BRANDS_CONFIG,
} from "@/services/brandsPage";
import {
  Layers,
  Plus,
  Monitor,
  Tablet,
  Smartphone,
  Sliders,
  Save,
  UploadCloud,
  Edit3,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Trash2,
  Copy,
  RotateCcw,
  Sparkles,
  Layout,
  ExternalLink,
  Undo2,
  Redo2,
  ShoppingBag,
  Home,
  LayoutGrid,
  BookOpen,
  Lock,
  Languages,
  HelpCircle,
  Zap,
  Palette,
  Sun,
  Moon,
  Check,
  GripVertical,
  X,
  Flame,
  Camera,
  Loader2,
} from "lucide-react";
import { processAndUploadProductImage, optimizeImage } from "@/lib/utils/imageOptimizer";
import EditorModeModal from "./EditorModeModal";
import SimpleEditorView from "./SimpleEditorView";
import { useAuth } from "@/contexts/AuthContext";
import {
  extractTextsFromPage,
  extractTextsFromAbout,
  extractTextsFromCatalog,
  translateTextsBatchOnline,
} from "@/services/translations";
import {
  THEME_LIGHT_TONES,
  THEME_DARK_TONES,
  DEFAULT_LIGHT_TONE,
  DEFAULT_DARK_TONE,
} from "@/config/themePresets";
import { fetchStoreSettings, updateAdminSettings } from "@/services/settings";
import { ensureBrandMarqueeSection, ensureJaguarPawSection } from "@/services/homepage";

export default function HomepageEditor({
  pageData,
  onSaveDraft = () => {},
  onPublish = () => {},
  isSaving = false,
  sharedData = {},
}) {
  const { user } = useAuth();
  const [currentPage, setCurrentPage] = useState(() => pageData);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [viewport, setViewport] = useState("desktop"); // 'desktop' | 'mobile'
  const [zoomScale, setZoomScale] = useState(1);
  const [leftTab, setLeftTab] = useState("sections_list"); // 'sections_list' | 'add_section' | 'add_element'
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(true);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);

  // Estados de Tono y Previsualización de Tema (Claro / Oscuro)
  const [editorPreviewTheme, setEditorPreviewTheme] = useState("light"); // 'light' | 'dark'
  const [themeLightTone, setThemeLightTone] = useState(
    sharedData?.storeConfig?.themeLightTone || DEFAULT_LIGHT_TONE
  );
  const [themeDarkTone, setThemeDarkTone] = useState(
    sharedData?.storeConfig?.themeDarkTone || DEFAULT_DARK_TONE
  );
  const [activeToneTab, setActiveToneTab] = useState("light"); // 'light' | 'dark'

  // Estados para el editor móvil interactivo y dinámico
  const [mobileTab, setMobileTab] = useState("sections"); // 'sections' | 'preview' | 'theme'
  const [mobileDraggedIndex, setMobileDraggedIndex] = useState(null);
  const [mobileExpandedSectionId, setMobileExpandedSectionId] = useState(null);
  const [mobileShowAddModal, setMobileShowAddModal] = useState(false);
  const [mobilePreviewTheme, setMobilePreviewTheme] = useState("light");

  const activePreviewTheme = viewport === "mobile" && mobileTab === "preview" ? mobilePreviewTheme : editorPreviewTheme;
  useEffect(() => {
    fetchStoreSettings()
      .then((cfg) => {
        if (cfg) {
          if (cfg.themeLightTone) setThemeLightTone(cfg.themeLightTone);
          if (cfg.themeDarkTone) setThemeDarkTone(cfg.themeDarkTone);
          if (cfg.defaultTheme && ["light", "dark"].includes(cfg.defaultTheme)) {
            setEditorPreviewTheme(cfg.defaultTheme);
          }
        }
      })
      .catch((err) => console.warn("Error fetching store theme settings:", err));
  }, []);

  const handleSelectThemeTone = async (mode, hex) => {
    if (mode === "light") {
      setThemeLightTone(hex);
      setEditorPreviewTheme("light");
      try {
        await updateAdminSettings({ themeLightTone: hex }, user);
        toast.success("Tono claro actualizado");
      } catch (err) {
        console.warn("Error saving light tone:", err);
      }
    } else {
      setThemeDarkTone(hex);
      setEditorPreviewTheme("dark");
      try {
        await updateAdminSettings({ themeDarkTone: hex }, user);
        toast.success("Tono oscuro actualizado");
      } catch (err) {
        console.warn("Error saving dark tone:", err);
      }
    }
  };

  // Modo de experiencia: 'easy' (Modo Fácil) | 'pro' (Modo Pro)
  const [editorExperienceMode, setEditorExperienceMode] = useState("easy");
  const [showModeModal, setShowModeModal] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("admin_editor_experience_mode");
      if (!saved) {
        setShowModeModal(true);
      } else {
        setEditorExperienceMode(saved);
      }
    }
  }, []);

  const handleSelectExperienceMode = (mode, remember) => {
    setEditorExperienceMode(mode);
    setShowModeModal(false);
    if (remember && typeof window !== "undefined") {
      localStorage.setItem("admin_editor_experience_mode", mode);
    }
  };

  // Modo de edición: Portada, Catálogo, Marcas o Sobre Nosotros
  const [activePageMode, setActivePageMode] = useState("home"); // 'home' | 'catalog' | 'brands' | 'about'
  const [catalogConfig, setCatalogConfig] = useState(DEFAULT_CATALOG_CONFIG);
  const [catalogPast, setCatalogPast] = useState([]);
  const [catalogFuture, setCatalogFuture] = useState([]);
  const [selectedCatalogSection, setSelectedCatalogSection] = useState("cards"); // 'cards' | 'layout' | 'filters' | 'header' | 'banner'
  const [isCatalogSaving, setIsCatalogSaving] = useState(false);

  // Estado para la página de Marcas
  const [brandsConfig, setBrandsConfig] = useState(DEFAULT_BRANDS_CONFIG);
  const [brandsPast, setBrandsPast] = useState([]);
  const [brandsFuture, setBrandsFuture] = useState([]);
  const [selectedBrandsSection, setSelectedBrandsSection] = useState("header"); // 'header' | 'marquee' | 'backgrounds' | 'brand-[slug]'
  const [isBrandsSaving, setIsBrandsSaving] = useState(false);

  // Estados de estado de publicación/guardado para cada sección ('published' | 'saved' | 'unsaved')
  const [homeStatus, setHomeStatus] = useState(pageData?.status === "published" ? "published" : "saved");
  const [catalogStatus, setCatalogStatus] = useState("published");
  const [brandsStatus, setBrandsStatus] = useState("published");
  const [aboutStatus, setAboutStatus] = useState("published");

  const currentStatus =
    activePageMode === "catalog"
      ? catalogStatus
      : activePageMode === "brands"
      ? brandsStatus
      : activePageMode === "about"
      ? aboutStatus
      : homeStatus;

  // Estado para la página Sobre Nosotros (About Us)
  const [aboutData, setAboutData] = useState(DEFAULT_ABOUT_PAGE);
  const [aboutPast, setAboutPast] = useState([]);
  const [aboutFuture, setAboutFuture] = useState([]);
  const [selectedAboutSectionId, setSelectedAboutSectionId] = useState(null);
  const [isAboutSaving, setIsAboutSaving] = useState(false);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [expandedAboutMobileSection, setExpandedAboutMobileSection] = useState(null);
  const [isMobileUploadingAboutImage, setIsMobileUploadingAboutImage] = useState(false);
  const isInitialMount = useRef(true);

  const editorSharedData = useMemo(() => ({
    ...sharedData,
    catalogConfig,
    previewTheme: activePreviewTheme,
    isDarkTheme: activePreviewTheme === "dark",
    storeConfig: {
      ...(sharedData?.storeConfig || {}),
      themeLightTone,
      themeDarkTone,
    },
  }), [sharedData, activePreviewTheme, themeLightTone, themeDarkTone, catalogConfig]);

  const handleUpdateAboutSectionField = (secId, field, value) => {
    const updatedSections = (aboutData?.sections || []).map((sec) => {
      if (sec.id === secId) {
        const updated = { ...sec, [field]: value };
        if (field === "image" || field === "imageSrc") {
          updated.image = value;
          updated.imageSrc = value;
        }
        if (sec.containers) {
          let hasImageEl = false;
          updated.containers = sec.containers.map((cont) => ({
            ...cont,
            elements: (cont.elements || []).map((el) => {
              if (field === "title" && (el.type === "heading" || el.type === "HEADING")) {
                return { ...el, content: { ...el.content, text: value, title: value } };
              }
              if (field === "subtitle" && (el.type === "paragraph" || el.type === "text" || el.type === "PARAGRAPH")) {
                return { ...el, content: { ...el.content, text: value } };
              }
              if (field === "eyebrow" && (el.type === "badge" || el.type === "BADGE")) {
                return { ...el, content: { ...el.content, text: value } };
              }
              if ((field === "image" || field === "imageSrc") && (el.type === "image" || el.type === "IMAGE")) {
                hasImageEl = true;
                return { ...el, content: { ...el.content, src: value } };
              }
              return el;
            }),
          }));
          if ((field === "image" || field === "imageSrc") && !hasImageEl && updated.containers[0]) {
            updated.containers[0].elements = [
              ...(updated.containers[0].elements || []),
              { id: `el-img-${Date.now()}`, type: "image", content: { src: value, alt: "Foto Editorial" } },
            ];
          }
        }
        return updated;
      }
      return sec;
    });
    handleUpdateAboutData({ ...aboutData, sections: updatedSections });
  };

  // Auto-guardado en segundo plano con debounce de 1000ms para 'Sobre Nosotros'
  useEffect(() => {
    if (isInitialMount.current) return;
    if (aboutStatus !== "unsaved") return;

    const timer = setTimeout(async () => {
      setIsAutoSaving(true);
      try {
        await saveAboutDraft(aboutData, user);
        setAboutStatus("saved");
      } catch (err) {
        console.warn("Auto-save about draft error:", err);
      } finally {
        setIsAutoSaving(false);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [aboutData, aboutStatus, user]);

  const handleMobileAboutImageUpload = async (secId, file) => {
    if (!file) return;
    setIsMobileUploadingAboutImage(true);
    const toastId = toast.loading("Optimizando y subiendo fotografía...");
    try {
      let finalUrl = null;
      try {
        const res = await processAndUploadProductImage(file, user, { maxWidth: 800, maxHeight: 1000, quality: 0.72 });
        if (res?.url) finalUrl = res.url;
      } catch (uploadErr) {
        console.warn("Storage upload failed, fallback to optimizeImage:", uploadErr);
      }
      if (!finalUrl) {
        const opt = await optimizeImage(file, { maxWidth: 800, maxHeight: 1000, quality: 0.72 });
        finalUrl = opt?.dataUrl;
      }
      if (finalUrl) {
        handleUpdateAboutSectionField(secId, "image", finalUrl);
        toast.success("Foto actualizada correctamente", { id: toastId });
      } else {
        toast.error("No se pudo procesar la imagen", { id: toastId });
      }
    } catch (err) {
      console.error(err);
      toast.error("Error al subir foto", { id: toastId });
    } finally {
      setIsMobileUploadingAboutImage(false);
    }
  };

  // Sincronizar estado publicado de Portada cuando pageData cambia
  useEffect(() => {
    if (pageData?.status === "published") {
      setHomeStatus("published");
    }
  }, [pageData?.status, pageData?.updatedAt]);

  // Carga inicial de la configuración del catálogo, marcas y sobre nosotros
  useEffect(() => {
    getCatalogSettings("draft")
      .then((cfg) => {
        if (cfg) {
          setCatalogConfig(cfg);
          setCatalogStatus("published");
        }
      })
      .catch((err) => console.error("Error al cargar configuración de catálogo:", err));

    getBrandsSettings("draft")
      .then((cfg) => {
        if (cfg) {
          setBrandsConfig(cfg);
          setBrandsStatus("published");
        }
      })
      .catch((err) => console.error("Error al cargar configuración de Marcas:", err));

    getAdminAbout(user, "draft")
      .then((data) => {
        if (data) {
          setAboutData(data);
          setAboutStatus("published");
          if (data.sections?.length > 0) {
            setSelectedAboutSectionId((prev) => prev || data.sections[0].id);
          }
        }
      })
      .catch((err) => console.error("Error al cargar configuración de Sobre Nosotros:", err));

    const timer = setTimeout(() => {
      isInitialMount.current = false;
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const handleUpdateCatalogConfig = (updatedCfg, addToHistory = true) => {
    if (addToHistory && catalogConfig) {
      setCatalogPast((prev) => [...prev.slice(-30), catalogConfig]);
      setCatalogFuture([]);
    }
    setCatalogConfig(updatedCfg);
    setCatalogStatus("unsaved");
  };

  const handleUpdateBrandsConfig = (updatedCfg, addToHistory = true) => {
    if (addToHistory && brandsConfig) {
      setBrandsPast((prev) => [...prev.slice(-30), brandsConfig]);
      setBrandsFuture([]);
    }
    setBrandsConfig(updatedCfg);
    setBrandsStatus("unsaved");
  };

  const handleUpdateAboutData = (updatedData, addToHistory = true) => {
    if (addToHistory && aboutData) {
      setAboutPast((prev) => [...prev.slice(-30), aboutData]);
      setAboutFuture([]);
    }
    setAboutData(updatedData);
    setAboutStatus("unsaved");
  };



  const handleSaveAction = async () => {
    if (activePageMode === "catalog") {
      try {
        await saveCatalogDraft(catalogConfig, user);
        setCatalogStatus("saved");
        toast.success("Borrador del catálogo guardado en Firestore");
      } catch (err) {
        console.error("Error saving catalog draft:", err);
        toast.error("Error al guardar borrador del catálogo");
      }
    } else if (activePageMode === "brands") {
      try {
        await saveBrandsDraft(brandsConfig, user);
        setBrandsStatus("saved");
        toast.success("Borrador de 'Marcas' guardado en Firestore");
      } catch (err) {
        console.error("Error saving brands draft:", err);
        toast.error("Error al guardar borrador de Marcas");
      }
    } else if (activePageMode === "about") {
      try {
        await saveAboutDraft(aboutData, user);
        setAboutStatus("saved");
        toast.success("Borrador de 'Sobre Nosotros' guardado en Firestore");
      } catch (err) {
        console.error("Error saving about draft:", err);
        toast.error("Error al guardar borrador de Sobre Nosotros");
      }
    } else {
      try {
        await onSaveDraft(currentPage);
        setHomeStatus("saved");
      } catch (err) {
        console.error("Error al guardar borrador de portada:", err);
      }
    }
  };

  const handlePublishAction = async () => {
    if (activePageMode === "catalog") {
      setIsCatalogSaving(true);
      try {
        await publishCatalogConfig(catalogConfig, user);
        setCatalogStatus("published");
        toast.success("¡Catálogo publicado en Firestore y en la tienda!");
      } catch (err) {
        console.error("Error publishing catalog:", err);
        toast.error("Error al publicar el catálogo");
      } finally {
        setIsCatalogSaving(false);
      }
    } else if (activePageMode === "brands") {
      setIsBrandsSaving(true);
      try {
        await publishBrandsConfig(brandsConfig, user);
        setBrandsStatus("published");
        toast.success("¡Página de Marcas publicada en Firestore y en la tienda!");
      } catch (err) {
        console.error("Error publishing brands page:", err);
        toast.error("Error al publicar Marcas");
      } finally {
        setIsBrandsSaving(false);
      }
    } else if (activePageMode === "about") {
      setIsAboutSaving(true);
      try {
        await publishAbout(aboutData, user);
        setAboutStatus("published");
        toast.success("¡Página 'Sobre Nosotros' publicada en Firestore y en la tienda!");
      } catch (err) {
        console.error("Error publishing about page:", err);
        toast.error("Error al publicar Sobre Nosotros");
      } finally {
        setIsAboutSaving(false);
      }
    } else {
      try {
        await onPublish(currentPage);
        setHomeStatus("published");
      } catch (err) {
        console.error("Error al publicar portada:", err);
      }
    }
  };

  const [isTranslatingPage, setIsTranslatingPage] = useState(false);

  const handleTranslatePageAction = async () => {
    setIsTranslatingPage(true);
    const toastId = toast.loading("Extrayendo textos y traduciendo con IA...");
    try {
      let pageTexts = [];
      if (activePageMode === "home") {
        pageTexts = extractTextsFromPage(currentPage);
      } else if (activePageMode === "about") {
        pageTexts = extractTextsFromAbout(aboutData);
      } else if (activePageMode === "catalog") {
        pageTexts = extractTextsFromCatalog(catalogConfig);
      }

      if (pageTexts.length === 0) {
        toast.success("No hay textos para traducir en esta página", { id: toastId });
        return;
      }

      await translateTextsBatchOnline(pageTexts, "es", ["en-US", "fr-FR"]);
      toast.success(`¡${pageTexts.length} textos traducidos al inglés y francés!`, { id: toastId });
    } catch (err) {
      console.error("Error al traducir la página:", err);
      toast.error("Error al traducir la página", { id: toastId });
    } finally {
      setIsTranslatingPage(false);
    }
  };

  // Centralized selection state
  const [selectedType, setSelectedType] = useState(null); // 'section' | 'container' | 'element' | null
  const [selectedId, setSelectedId] = useState(null);

  // Sync internal state safely when parent updates externally
  const prevPageDataRef = useRef(pageData);
  useEffect(() => {
    if (pageData && pageData !== prevPageDataRef.current) {
      prevPageDataRef.current = pageData;
      setCurrentPage(pageData);
    }
  }, [pageData]);

  const isAboutMode = activePageMode === "about";
  const activeSections = useMemo(() => {
    return isAboutMode ? (aboutData?.sections || []) : (currentPage?.sections || []);
  }, [isAboutMode, aboutData?.sections, currentPage?.sections]);

  const sections = activeSections;

  const sortedSections = useMemo(() => {
    return [...activeSections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [activeSections]);

  const firstSectionId = sortedSections[0]?.id;
  const isFirstSectionSelected = selectedType === "section" && selectedId === firstSectionId;
  const selectedSectionObj = selectedType === "section" ? sortedSections.find((s) => s.id === selectedId) : null;

  // Central update dispatcher with undo history
  const updatePage = (mutatedPage, addToHistory = true) => {
    if (addToHistory && currentPage) {
      setPast((prev) => [...prev.slice(-30), currentPage]);
      setFuture([]);
    }
    const updated = {
      ...mutatedPage,
      updatedAt: new Date().toISOString(),
    };
    setCurrentPage(updated);
    setHomeStatus("unsaved");
  };

  const updateActiveSections = (updatedSections, addToHistory = true) => {
    if (isAboutMode) {
      handleUpdateAboutData({ ...aboutData, sections: updatedSections }, addToHistory);
    } else {
      updatePage({ ...currentPage, sections: updatedSections }, addToHistory);
    }
  };

  const handleUndo = () => {
    if (activePageMode === "catalog") {
      if (catalogPast.length === 0) return;
      const previous = catalogPast[catalogPast.length - 1];
      const newPast = catalogPast.slice(0, catalogPast.length - 1);
      setCatalogPast(newPast);
      setCatalogFuture((prev) => [catalogConfig, ...prev]);
      setCatalogConfig(previous);
      setCatalogStatus("unsaved");
      toast.success("Cambio deshecho en catálogo (Ctrl+Z)", { id: "undo-toast", duration: 1500 });
    } else if (activePageMode === "brands") {
      if (brandsPast.length === 0) return;
      const previous = brandsPast[brandsPast.length - 1];
      const newPast = brandsPast.slice(0, brandsPast.length - 1);
      setBrandsPast(newPast);
      setBrandsFuture((prev) => [brandsConfig, ...prev]);
      setBrandsConfig(previous);
      setBrandsStatus("unsaved");
      toast.success("Cambio deshecho en Marcas (Ctrl+Z)", { id: "undo-toast", duration: 1500 });
    } else if (activePageMode === "about") {
      if (aboutPast.length === 0) return;
      const previous = aboutPast[aboutPast.length - 1];
      const newPast = aboutPast.slice(0, aboutPast.length - 1);
      setAboutPast(newPast);
      setAboutFuture((prev) => [aboutData, ...prev]);
      setAboutData(previous);
      setAboutStatus("unsaved");
      toast.success("Cambio deshecho en Sobre Nosotros (Ctrl+Z)", { id: "undo-toast", duration: 1500 });
    } else {
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      const newPast = past.slice(0, past.length - 1);
      setPast(newPast);
      setFuture((prev) => [currentPage, ...prev]);
      setCurrentPage(previous);
      setHomeStatus("unsaved");
      toast.success("Cambio deshecho (Ctrl+Z)", { id: "undo-toast", duration: 1500 });
    }
  };

  const handleRedo = () => {
    if (activePageMode === "catalog") {
      if (catalogFuture.length === 0) return;
      const next = catalogFuture[0];
      const newFuture = catalogFuture.slice(1);
      setCatalogFuture(newFuture);
      setCatalogPast((prev) => [...prev, catalogConfig]);
      setCatalogConfig(next);
      setCatalogStatus("unsaved");
      toast.success("Cambio rehecho en catálogo (Ctrl+Y)", { id: "redo-toast", duration: 1500 });
    } else if (activePageMode === "brands") {
      if (brandsFuture.length === 0) return;
      const next = brandsFuture[0];
      const newFuture = brandsFuture.slice(1);
      setBrandsFuture(newFuture);
      setBrandsPast((prev) => [...prev, brandsConfig]);
      setBrandsConfig(next);
      setBrandsStatus("unsaved");
      toast.success("Cambio rehecho en Marcas (Ctrl+Y)", { id: "redo-toast", duration: 1500 });
    } else if (activePageMode === "about") {
      if (aboutFuture.length === 0) return;
      const next = aboutFuture[0];
      const newFuture = aboutFuture.slice(1);
      setAboutFuture(newFuture);
      setAboutPast((prev) => [...prev, aboutData]);
      setAboutData(next);
      setAboutStatus("unsaved");
      toast.success("Cambio rehecho en Sobre Nosotros (Ctrl+Y)", { id: "redo-toast", duration: 1500 });
    } else {
      if (future.length === 0) return;
      const next = future[0];
      const newFuture = future.slice(1);
      setFuture(newFuture);
      setPast((prev) => [...prev, currentPage]);
      setCurrentPage(next);
      setHomeStatus("unsaved");
      toast.success("Cambio rehecho (Ctrl+Y)", { id: "redo-toast", duration: 1500 });
    }
  };

  // Keyboard shortcut listener for Ctrl+Z and Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const handleKeyDown = (e) => {
      const target = e.target;
      const isInput =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveAction();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [past, future, currentPage, catalogPast, catalogFuture, catalogConfig, brandsPast, brandsFuture, brandsConfig, aboutPast, aboutFuture, aboutData, activePageMode, homeStatus, catalogStatus, brandsStatus, aboutStatus]);

  // Central selection handler
  const handleSelect = (type, id) => {
    setSelectedType(type);
    setSelectedId(id);
    if (!isRightPanelOpen) setIsRightPanelOpen(true);
  };

  const handleDeselect = () => {
    setSelectedType(null);
    setSelectedId(null);
  };

  // Find currently selected item
  let selectedItem = null;
  let selectedParentContainer = null;
  let selectedParentSection = null;

  if (selectedType === "system_header" || selectedId === "system-header") {
    selectedItem = {
      id: "system-header",
      name: "Cabecera (Header)",
      type: "system_header",
      isSystemBlock: true,
    };
  } else if (selectedType === "system_footer" || selectedId === "system-footer") {
    selectedItem = {
      id: "system-footer",
      name: "Pie de Página (Footer)",
      type: "system_footer",
      isSystemBlock: true,
    };
  } else if (selectedType === "divider") {
    const foundSec = sections.find((s) => s.id === selectedId) || null;
    const secIdx = sortedSections.findIndex((s) => s.id === selectedId);
    const nextSec = secIdx >= 0 ? sortedSections[secIdx + 1] || null : null;
    if (foundSec) {
      selectedItem = {
        ...foundSec,
        isDividerSelected: true,
        nextSection: nextSec,
      };
      selectedParentSection = foundSec;
    }
  } else if (selectedType === "section") {
    selectedItem = sections.find((s) => s.id === selectedId) || null;
  } else if (selectedType === "container") {
    for (const sec of sections) {
      const found = sec.containers?.find((c) => c.id === selectedId);
      if (found) {
        selectedItem = found;
        selectedParentSection = sec;
        break;
      }
    }
  } else if (selectedType === "element") {
    for (const sec of sections) {
      for (const cont of sec.containers || []) {
        const found = cont.elements?.find((el) => el.id === selectedId);
        if (found) {
          selectedItem = found;
          selectedParentContainer = cont;
          selectedParentSection = sec;
          break;
        }
      }
      if (selectedItem) break;
    }
  }

  // ================= MUTATIONS =================

  // Reorder sections
  const handleReorderSections = (newSections) => {
    const reordered = newSections.map((s, idx) => ({ ...s, order: idx }));
    updateActiveSections(reordered);
  };

  const handleMoveSection = (index, newIndex) => {
    if (newIndex < 0 || newIndex >= sortedSections.length) return;
    const items = [...sortedSections];
    const [moved] = items.splice(index, 1);
    items.splice(newIndex, 0, moved);
    const reordered = items.map((s, idx) => ({ ...s, order: idx }));
    updateActiveSections(reordered);
  };

  // Lógica de arrastrar y soltar dinámica en tiempo real para móvil
  const handleMobileDragStart = (idx, e) => {
    setMobileDraggedIndex(idx);
    if (e?.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(idx));
    }
    if (typeof window !== "undefined" && window.navigator?.vibrate) {
      window.navigator.vibrate(20);
    }
  };

  const handleMobileDynamicMove = (fromIdx, toIdx) => {
    if (fromIdx === null || toIdx === null || fromIdx === toIdx) return;
    if (toIdx < 0 || toIdx >= sortedSections.length) return;

    const items = [...sortedSections];
    const [moved] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, moved);
    const reordered = items.map((s, idx) => ({ ...s, order: idx }));

    setMobileDraggedIndex(toIdx);
    // Actualización dinámica fluida en el lienzo sin saturar el historial paso a paso:
    updateActiveSections(reordered, false);
  };

  const handleMobileDragEnd = () => {
    if (mobileDraggedIndex !== null) {
      const reordered = sortedSections.map((s, idx) => ({ ...s, order: idx }));
      // Al soltar se guarda la posición final permanentemente y activa el auto-guardado en la web:
      updateActiveSections(reordered, true);
      setMobileDraggedIndex(null);
      if (typeof window !== "undefined" && window.navigator?.vibrate) {
        window.navigator.vibrate(30);
      }
    }
  };

  const getSectionElements = (section) => {
    const list = [];
    (section?.containers || []).forEach((cont) => {
      (cont.elements || []).forEach((el) => list.push(el));
    });
    return list;
  };

  // Add section from library
  const handleAddSection = (type) => {
    const newSec = createSectionPreset(type);
    newSec.order = sections.length;
    const updated = [...sections, newSec];
    updateActiveSections(updated);
    handleSelect("section", newSec.id);
    setLeftTab("sections_list");
  };

  // Get currently visible section on the simulator canvas or user selection
  const getVisibleSection = () => {
    if (typeof document === "undefined" || !sections || sections.length === 0) return null;

    // 1. If an element or container is selected, its parent section takes top priority
    if (selectedParentSection) {
      return selectedParentSection;
    }
    // 2. If a section is selected, use it
    if (selectedType === "section" && selectedId) {
      const found = sections.find((s) => s.id === selectedId);
      if (found) return found;
    }

    // 3. Otherwise detect which section is currently centered/visible in the simulator canvas!
    try {
      const simulator = document.querySelector('[data-simulator="true"]');
      if (simulator) {
        const simRect = simulator.getBoundingClientRect();
        const simCenterY = simRect.top + simRect.height / 2;

        let bestSection = null;
        let minDistance = Infinity;

        // Candidate sections that support arbitrary elements
        const containerSections = isAboutMode
          ? sections
          : sections.filter((s) => !s.isComplex && s.type !== "brand_marquee");
        const candidateSections = containerSections.length > 0 ? containerSections : sections;

        for (const sec of candidateSections) {
          const el = document.getElementById(sec.id);
          if (el) {
            const rect = el.getBoundingClientRect();
            // If the section covers the center of simulator viewport
            if (rect.top <= simCenterY && rect.bottom >= simCenterY) {
              return sec;
            }
            // Otherwise find the section whose center is closest to viewport center
            const secCenterY = rect.top + rect.height / 2;
            const dist = Math.abs(secCenterY - simCenterY);
            if (dist < minDistance) {
              minDistance = dist;
              bestSection = sec;
            }
          }
        }
        if (bestSection) return bestSection;
      }
    } catch (e) {
      console.warn("Could not calculate visible section:", e);
    }

    return sections[0] || null;
  };

  // Add element from library
  const handleAddElement = (type) => {
    const newEl = createElementPreset(type);

    const targetSection = getVisibleSection() || sections[0];

    if (!targetSection || sections.length === 0) {
      const defaultSec = createSectionPreset(SECTION_TYPES.BLANK);
      defaultSec.containers[0].elements.push(newEl);
      updateActiveSections([defaultSec]);
      handleSelect("element", newEl.id);
      setLeftTab("sections_list");
      return;
    }

    const targetSectionId = targetSection.id;
    let targetContainerId = null;
    let insertAfterElementId = null;

    if (selectedType === "element" && selectedParentSection?.id === targetSectionId) {
      targetContainerId = selectedParentContainer?.id;
      insertAfterElementId = selectedId;
    } else if (selectedType === "container" && selectedParentSection?.id === targetSectionId) {
      targetContainerId = selectedId;
    }

    const updatedSections = sections.map((sec) => {
      if (sec.id === targetSectionId) {
        const containers = [...(sec.containers || [])];
        if (containers.length === 0) {
          containers.push({ id: `cont_${Date.now()}`, layout: "flex-col", elements: [newEl] });
        } else {
          const targetContIdx = targetContainerId
            ? containers.findIndex((c) => c.id === targetContainerId)
            : 0;
          const contIdx = targetContIdx !== -1 ? targetContIdx : 0;
          const curElements = [...(containers[contIdx].elements || [])];

          if (insertAfterElementId) {
            const elIdx = curElements.findIndex((e) => e.id === insertAfterElementId);
            if (elIdx !== -1) {
              curElements.splice(elIdx + 1, 0, newEl);
            } else {
              curElements.push(newEl);
            }
          } else {
            curElements.push(newEl);
          }

          containers[contIdx] = {
            ...containers[contIdx],
            elements: curElements,
          };
        }
        return { ...sec, containers };
      }
      return sec;
    });

    updateActiveSections(updatedSections);
    handleSelect("element", newEl.id);
    setLeftTab("sections_list");
    toast.success(`Añadido ${type} a "${targetSection.name || targetSection.type || 'sección'}"`);

    // Center the new element in the simulator view
    setTimeout(() => {
      const elDom = document.getElementById(newEl.id);
      if (elDom) {
        elDom.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 120);
  };

  // Duplicate Section
  const handleDuplicateSection = (sectionId) => {
    const secIdx = sections.findIndex((s) => s.id === sectionId);
    if (secIdx === -1) return;
    const cloned = cloneSection(sections[secIdx]);
    cloned.id = isAboutMode ? `about_sec_${Date.now()}` : cloned.id;
    const updated = [...sections];
    updated.splice(secIdx + 1, 0, cloned);
    const reordered = updated.map((s, idx) => ({ ...s, order: idx }));
    updateActiveSections(reordered);
    handleSelect("section", cloned.id);
  };

  // Delete Section
  const handleDeleteSection = (sectionId) => {
    if (!confirm(isAboutMode ? "¿Eliminar esta sección de Sobre Nosotros?" : "¿Eliminar esta sección de la portada?")) return;
    const filtered = sections.filter((s) => s.id !== sectionId);
    const reordered = filtered.map((s, idx) => ({ ...s, order: idx }));
    updateActiveSections(reordered);
    if (selectedId === sectionId) handleDeselect();
  };

  // Toggle Section Visibility
  const handleToggleSectionVisibility = (sectionId) => {
    const updated = sections.map((s) => {
      if (s.id === sectionId) {
        const isCurrentlyHidden =
          s.visible === false ||
          s.enabled === false ||
          (s.visibility?.desktop === false && s.visibility?.mobile === false) ||
          s.visibility?.active === false ||
          (s.responsive?.hideOnDesktop === true && s.responsive?.hideOnMobile === true);

        const shouldShow = isCurrentlyHidden;

        return {
          ...s,
          enabled: shouldShow,
          visible: shouldShow,
          visibility: {
            ...(s.visibility || {}),
            desktop: shouldShow,
            mobile: shouldShow,
            active: shouldShow,
          },
          responsive: {
            ...(s.responsive || {}),
            hideOnDesktop: !shouldShow,
            hideOnMobile: !shouldShow,
          },
        };
      }
      return s;
    });
    updateActiveSections(updated);
  };

  // Rename Section
  const handleRenameSection = (sectionId, newName) => {
    const updated = sections.map((s) => (s.id === sectionId ? { ...s, name: newName } : s));
    updateActiveSections(updated);
  };

  // Duplicate Element
  const handleDuplicateElement = (elementId) => {
    let duplicatedId = null;
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const updatedSections = targetSections.map((sec) => {
      const containers = (sec.containers || []).map((cont) => {
        const elIdx = (cont.elements || []).findIndex((el) => el.id === elementId);
        if (elIdx !== -1) {
          const cloned = cloneElement(cont.elements[elIdx]);
          duplicatedId = cloned.id;
          const newElements = [...cont.elements];
          newElements.splice(elIdx + 1, 0, cloned);
          return { ...cont, elements: newElements };
        }
        return cont;
      });
      return { ...sec, containers };
    });

    if (duplicatedId) {
      if (activePageMode === "about") {
        handleUpdateAboutData({ ...aboutData, sections: updatedSections });
      } else {
        updateActiveSections(updatedSections);
      }
      handleSelect("element", duplicatedId);
    }
  };

  // Delete Element
  const handleDeleteElement = (elementId) => {
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const updatedSections = targetSections.map((sec) => {
      const containers = (sec.containers || []).map((cont) => {
        return {
          ...cont,
          elements: (cont.elements || []).filter((el) => el.id !== elementId),
        };
      });
      return { ...sec, containers };
    });
    if (activePageMode === "about") {
      handleUpdateAboutData({ ...aboutData, sections: updatedSections });
    } else {
      updateActiveSections(updatedSections);
    }
    if (selectedId === elementId) handleDeselect();
  };

  // Update Element properties
  const handleUpdateElement = (elementId, updates) => {
    if (activePageMode === "about") {
      const currentSections = aboutData?.sections || [];
      const updatedSections = currentSections.map((sec) => {
        let titleUpdate = null;
        let subtitleUpdate = null;
        let eyebrowUpdate = null;
        let imageUpdate = null;
        let buttonTextUpdate = null;
        let buttonUrlUpdate = null;

        const containers = (sec.containers || []).map((cont) => {
          const elements = (cont.elements || []).map((el) => {
            if (el.id === elementId) {
              const merged = {
                ...el,
                ...updates,
                content: updates.content ? { ...el.content, ...updates.content } : el.content,
                style: updates.style ? { ...el.style, ...updates.style } : el.style,
                responsive: updates.responsive ? { ...el.responsive, ...updates.responsive } : el.responsive,
                visibility: updates.visibility ? { ...el.visibility, ...updates.visibility } : el.visibility,
                viewports: updates.viewports
                  ? {
                      desktop: { ...(el.viewports?.desktop || {}), ...(updates.viewports.desktop || {}) },
                      tablet: { ...(el.viewports?.tablet || {}), ...(updates.viewports.tablet || {}) },
                      mobile: { ...(el.viewports?.mobile || {}), ...(updates.viewports.mobile || {}) },
                    }
                  : el.viewports,
              };
              const norm = normalizeElement(merged);
              const textVal = norm.content?.text ?? norm.content?.title;
              if (textVal !== undefined) {
                if (el.type === "heading" || el.type === "HEADING") titleUpdate = textVal;
                if (el.type === "paragraph" || el.type === "text" || el.type === "PARAGRAPH") subtitleUpdate = textVal;
                if (el.type === "badge" || el.type === "BADGE") eyebrowUpdate = textVal;
              }
              if (norm.content?.src !== undefined && (el.type === "image" || el.type === "IMAGE")) {
                imageUpdate = norm.content.src;
              }
              if (el.type === "button" || el.type === "BUTTON") {
                if (norm.content?.text) buttonTextUpdate = norm.content.text;
                if (norm.link?.url) buttonUrlUpdate = norm.link.url;
              }
              return norm;
            }
            return el;
          });
          return { ...cont, elements };
        });

        const updatedSec = { ...sec, containers };
        if (titleUpdate !== null) updatedSec.title = titleUpdate;
        if (subtitleUpdate !== null) updatedSec.subtitle = subtitleUpdate;
        if (eyebrowUpdate !== null) updatedSec.eyebrow = eyebrowUpdate;
        if (imageUpdate !== null) {
          updatedSec.image = imageUpdate;
          updatedSec.imageSrc = imageUpdate;
        }
        if (buttonTextUpdate !== null) updatedSec.buttonText = buttonTextUpdate;
        if (buttonUrlUpdate !== null) updatedSec.buttonUrl = buttonUrlUpdate;

        return updatedSec;
      });
      handleUpdateAboutData({ ...aboutData, sections: updatedSections });
      return;
    }

    const updatedSections = sections.map((sec) => {
      const containers = (sec.containers || []).map((cont) => {
        const elements = (cont.elements || []).map((el) => {
          if (el.id === elementId) {
            const merged = {
              ...el,
              ...updates,
              content: updates.content ? { ...el.content, ...updates.content } : el.content,
              style: updates.style ? { ...el.style, ...updates.style } : el.style,
              responsive: updates.responsive ? { ...el.responsive, ...updates.responsive } : el.responsive,
              visibility: updates.visibility ? { ...el.visibility, ...updates.visibility } : el.visibility,
              viewports: updates.viewports
                ? {
                    desktop: { ...(el.viewports?.desktop || {}), ...(updates.viewports.desktop || {}) },
                    tablet: { ...(el.viewports?.tablet || {}), ...(updates.viewports.tablet || {}) },
                    mobile: { ...(el.viewports?.mobile || {}), ...(updates.viewports.mobile || {}) },
                  }
                : el.viewports,
            };
            return normalizeElement(merged);
          }
          return el;
        });
        return { ...cont, elements };
      });
      return { ...sec, containers };
    });
    updateActiveSections(updatedSections);
  };

  // Quick Action dispatcher from Canvas
  const handleCanvasQuickAction = (action, id, type) => {
    if (type === "section") {
      if (action === "duplicate") handleDuplicateSection(id);
      if (action === "delete") handleDeleteSection(id);
      if (action === "hide") handleToggleSectionVisibility(id);
      if (action === "add_element") {
        handleSelect("section", id);
        setLeftTab("add_element");
        setIsLeftPanelOpen(true);
      }
    }
  };

  // Inspector property update dispatcher
  const handleInspectorUpdate = (updates) => {
    if (!selectedType || !selectedId) return;

    if (selectedType === "section" || selectedType === "divider") {
      const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
      const updated = targetSections.map((s) => {
        if (s.id === selectedId) {
          const newDivider = updates.divider || (updates.style && updates.style.divider) || s.divider;
          const merged = {
            ...s,
            ...updates,
            divider: newDivider,
            visibility: updates.visibility ? { ...(s.visibility || {}), ...updates.visibility } : s.visibility,
            responsive: updates.responsive ? { ...(s.responsive || {}), ...updates.responsive } : s.responsive,
            style: {
              ...(s.style || {}),
              ...(updates.style || {}),
              ...(newDivider !== undefined ? { divider: newDivider } : {}),
            },
            viewports: updates.viewports
              ? {
                  desktop: { ...(s.viewports?.desktop || {}), ...(updates.viewports.desktop || {}) },
                  tablet: { ...(s.viewports?.tablet || {}), ...(updates.viewports.tablet || {}) },
                  mobile: { ...(s.viewports?.mobile || {}), ...(updates.viewports.mobile || {}) },
                }
              : s.viewports,
          };
          if (updates.image !== undefined || updates.imageSrc !== undefined) {
            const resolvedImg = updates.image ?? updates.imageSrc ?? "";
            merged.image = resolvedImg;
            merged.imageSrc = resolvedImg;
          }
          return normalizeSection(merged);
        }
        return s;
      });
      if (activePageMode === "about") {
        handleUpdateAboutData({ ...aboutData, sections: updated });
      } else {
        updateActiveSections(updated);
      }
    } else if (selectedType === "container") {
      const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
      const updated = targetSections.map((sec) => {
        const containers = (sec.containers || []).map((c) =>
          c.id === selectedId ? { ...c, ...updates } : c
        );
        return { ...sec, containers };
      });
      if (activePageMode === "about") {
        handleUpdateAboutData({ ...aboutData, sections: updated });
      } else {
        updateActiveSections(updated);
      }
    } else if (selectedType === "element") {
      handleUpdateElement(selectedId, updates);
    }
  };

  // Direct Section update dispatcher (for drag-to-resize divider and inspectors)
  const handleUpdateSection = (sectionId, updates, addToHistory = true) => {
    if (activePageMode === "about") {
      const currentSections = aboutData?.sections || [];
      const updated = currentSections.map((s) => {
        if (s.id === sectionId) {
          const merged = {
            ...s,
            ...updates,
            visibility: updates.visibility ? { ...(s.visibility || {}), ...updates.visibility } : s.visibility,
            responsive: updates.responsive ? { ...(s.responsive || {}), ...updates.responsive } : s.responsive,
            style: updates.style ? { ...(s.style || {}), ...updates.style } : s.style,
            viewports: updates.viewports
              ? {
                  desktop: { ...(s.viewports?.desktop || {}), ...(updates.viewports.desktop || {}) },
                  tablet: { ...(s.viewports?.tablet || {}), ...(updates.viewports.tablet || {}) },
                  mobile: { ...(s.viewports?.mobile || {}), ...(updates.viewports.mobile || {}) },
                }
              : s.viewports,
          };
          if (updates.image !== undefined || updates.imageSrc !== undefined) {
            const resolvedImg = updates.image ?? updates.imageSrc ?? "";
            merged.image = resolvedImg;
            merged.imageSrc = resolvedImg;
          }
          return normalizeSection(merged);
        }
        return s;
      });
      handleUpdateAboutData({ ...aboutData, sections: updated }, addToHistory);
      return;
    }

    const updated = sections.map((s) => {
      if (s.id === sectionId) {
        const merged = {
          ...s,
          ...updates,
          visibility: updates.visibility ? { ...(s.visibility || {}), ...updates.visibility } : s.visibility,
          responsive: updates.responsive ? { ...(s.responsive || {}), ...updates.responsive } : s.responsive,
          style: updates.style ? { ...(s.style || {}), ...updates.style } : s.style,
          viewports: updates.viewports
            ? {
                desktop: { ...(s.viewports?.desktop || {}), ...(updates.viewports.desktop || {}) },
                tablet: { ...(s.viewports?.tablet || {}), ...(updates.viewports.tablet || {}) },
                mobile: { ...(s.viewports?.mobile || {}), ...(updates.viewports.mobile || {}) },
              }
            : s.viewports,
        };
        if (updates.image !== undefined || updates.imageSrc !== undefined) {
          const resolvedImg = updates.image ?? updates.imageSrc ?? "";
          merged.image = resolvedImg;
          merged.imageSrc = resolvedImg;
        }
        return normalizeSection(merged);
      }
      return s;
    });
    updateActiveSections(updated, addToHistory);
  };

  // Bocadillo flotante sobresaliente para la sección superior (con sombra sutil y posición no recortada)
  const floatingSectionToolbar = isFirstSectionSelected && selectedSectionObj ? (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute ${viewport === "desktop" ? "-top-5 left-10" : "-top-5 left-1/2 -translate-x-1/2"} z-50 flex items-center bg-slate-900 text-white text-xs px-3 py-1.5 rounded-lg shadow-2xl shadow-black/70 border border-slate-700/80 select-none gap-3 animate-in fade-in zoom-in-95 duration-150 whitespace-nowrap`}
    >
      <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5">
        <span className="max-w-[150px] sm:max-w-[200px] truncate">SECCIÓN: {selectedSectionObj.name || selectedSectionObj.type}</span>
        <span className="text-[10px] text-gray-300 font-normal border-l border-slate-700 pl-1.5 flex items-center gap-1">
          <Monitor className={`w-3 h-3 ${selectedSectionObj.visibility?.desktop !== false ? "text-emerald-400" : "text-gray-500 line-through"}`} />
          <Smartphone className={`w-3 h-3 ${selectedSectionObj.visibility?.mobile !== false ? "text-emerald-400" : "text-gray-500 line-through"}`} />
        </span>
      </span>
      <div className="flex items-center gap-1.5 border-l border-slate-700 pl-2">
        <button
          type="button"
          title="Añadir Elemento a esta Sección"
          onClick={() => handleCanvasQuickAction("add_element", selectedSectionObj.id, "section")}
          className="hover:text-blue-200 text-xs px-1 text-blue-300 font-semibold flex items-center gap-1"
        >
          <Plus className="w-3 h-3" />
          <span>+ Elemento</span>
        </button>
        <button
          type="button"
          title="Duplicar Sección"
          onClick={() => handleCanvasQuickAction("duplicate", selectedSectionObj.id, "section")}
          className="hover:text-blue-300 text-xs px-1 flex items-center gap-1"
        >
          <Copy className="w-3 h-3" />
          <span className="hidden sm:inline">Duplicar</span>
        </button>
        <button
          type="button"
          title={selectedSectionObj.visibility?.active === false ? "Mostrar Sección en la web" : "Ocultar Sección"}
          onClick={() => handleCanvasQuickAction("hide", selectedSectionObj.id, "section")}
          className="hover:text-blue-300 text-xs px-1 flex items-center gap-1"
        >
          {selectedSectionObj.visibility?.active === false ? (
            <EyeOff className="w-3 h-3 text-amber-400" />
          ) : (
            <Eye className="w-3 h-3" />
          )}
          <span>{selectedSectionObj.visibility?.active === false ? "Oculta" : "Visible"}</span>
        </button>
        <button
          type="button"
          title="Eliminar Sección"
          onClick={() => handleCanvasQuickAction("delete", selectedSectionObj.id, "section")}
          className="hover:text-red-300 text-xs px-1 text-red-400 flex items-center gap-1"
        >
          <Trash2 className="w-3 h-3" />
          <span>Eliminar</span>
        </button>
      </div>
    </div>
  ) : null;

  return (
    <>
      {/* ========================================================================= */}
      {/* A. VERSIÓN MÓVIL HIPER-INTERACTIVA (EXCLUSIVA PARA SMARTPHONES / MÓVIL) */}
      {/* ========================================================================= */}
      <div className="block lg:hidden w-full h-full min-h-screen bg-slate-50 text-gray-900 overflow-y-auto flex flex-col">
        {/* Barra superior móvil con separación amplia del botón de hamburguesa Admin */}
        <header className="bg-white/85 backdrop-blur-2xl border-b border-slate-200/80 px-3 pl-28 sm:pl-32 py-2.5 flex items-center justify-between shrink-0 sticky top-0 z-40 shadow-[0_4px_20px_-6px_rgba(15,23,42,0.08)] gap-2">
          <div>
            <div className="flex items-center gap-1 mb-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setActivePageMode("home")}
                className="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-neutral-950 text-white shadow-xs"
              >
                Inicio (/)
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900">
                {activePageMode === "catalog"
                  ? "Catálogo"
                  : activePageMode === "about"
                  ? "Sobre Nosotros"
                  : "Página de Inicio"}
              </span>
              <span className="text-[10px]">
                {isAutoSaving ? (
                  <span className="text-blue-600 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping" />
                    Auto-guardando...
                  </span>
                ) : currentStatus === "published" ? (
                  <span className="text-emerald-600 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Publicado
                  </span>
                ) : currentStatus === "saved" ? (
                  <span className="text-amber-600 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Borrador
                  </span>
                ) : (
                  <span className="text-amber-600 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Sin guardar
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isTranslatingPage || isSaving || isCatalogSaving || isAboutSaving}
              onClick={handleTranslatePageAction}
              title="Traducir con IA"
              className="w-8 h-8 border border-emerald-200 bg-emerald-50 text-emerald-700 rounded-full text-xs font-semibold flex items-center justify-center transition-colors disabled:opacity-50 corux-tactile"
            >
              <Languages className={`w-3.5 h-3.5 text-emerald-600 ${isTranslatingPage ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              disabled={isSaving || isCatalogSaving || isAboutSaving}
              onClick={handleSaveAction}
              className="px-3 py-1.5 border border-slate-200/90 rounded-full text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1 shadow-2xs transition-all corux-tactile"
            >
              <Save className="w-3.5 h-3.5 text-slate-500" />
              <span>Guardar</span>
            </button>
            <button
              type="button"
              disabled={isSaving || isCatalogSaving || isAboutSaving}
              onClick={handlePublishAction}
              className="px-3.5 py-1.5 bg-neutral-950 text-white rounded-full text-xs font-bold hover:bg-neutral-800 disabled:opacity-50 flex items-center gap-1 shadow-xs transition-all corux-tactile"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>{isSaving || isCatalogSaving || isAboutSaving ? "..." : "Publicar"}</span>
            </button>
          </div>
        </header>

        {/* Pestañas de modo móvil: Bloques, Vista Previa, Tono y Tema (solo en página de inicio) */}
        {activePageMode === "home" && (
          <div className="bg-white border-b border-gray-200 px-3 py-1.5 sticky top-[57px] z-30 shadow-2xs">
            <div className="flex items-center bg-gray-100 p-0.5 rounded-xl w-full">
              <button
                type="button"
                onClick={() => setMobileTab("sections")}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  mobileTab === "sections" ? "bg-white text-black shadow-xs" : "text-gray-500 hover:text-black"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Bloques ({sortedSections.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("preview")}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  mobileTab === "preview" ? "bg-white text-blue-600 shadow-xs" : "text-gray-500 hover:text-black"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Vista Previa</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("theme")}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  mobileTab === "theme" ? "bg-white text-amber-600 shadow-xs" : "text-gray-500 hover:text-black"
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Tono y Tema</span>
              </button>
            </div>
          </div>
        )}

        {/* Contenedor principal de la versión móvil */}
        <div className="p-3.5 space-y-4 flex-1 overflow-y-auto">
          {activePageMode === "catalog" ? (
            <div className="space-y-4">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-xs">
                <p className="font-bold">Ajustes Rápidos de Catálogo</p>
                <p className="text-[11px] text-blue-800/90 mt-0.5">
                  Cambia la silueta de las tarjetas y las columnas para la tienda online.
                </p>
              </div>

              {/* Forma de tarjetas */}
              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-gray-800">Silueta de Tarjetas</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "cuadrado_redondeado", label: "Redondeado" },
                    { id: "cuadrado_esquinas", label: "Recto" },
                    { id: "redondo", label: "Circular" },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleUpdateCatalogConfig({
                        ...catalogConfig,
                        cards: { ...(catalogConfig.cards || {}), shape: s.id }
                      })}
                      className={`py-1.5 px-2 text-xs font-bold rounded-lg border ${
                        (catalogConfig.cards?.shape || "cuadrado_redondeado") === s.id
                          ? "bg-black text-white border-black"
                          : "bg-gray-50 text-gray-700 border-gray-200"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Columnas en móvil */}
              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-gray-800">Columnas en Teléfono Móvil</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: 1, label: "1 Columna (Grande)" },
                    { val: 2, label: "2 Columnas (Normal)" },
                  ].map((c) => (
                    <button
                      key={c.val}
                      type="button"
                      onClick={() => handleUpdateCatalogConfig({
                        ...catalogConfig,
                        layout: { ...(catalogConfig.layout || {}), columnsMobile: c.val }
                      })}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border ${
                        (catalogConfig.layout?.columnsMobile || 2) === c.val
                          ? "bg-black text-white border-black"
                          : "bg-gray-50 text-gray-700 border-gray-200"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : activePageMode === "about" ? (
            <div className="space-y-4">
              <div className="p-3 bg-neutral-100 border border-neutral-200 rounded-xl text-neutral-900 text-xs">
                <p className="font-bold flex items-center gap-1.5 text-neutral-900">
                  <Sparkles className="w-3.5 h-3.5 text-neutral-700" />
                  <span>Sobre Nosotros — Editor Móvil</span>
                </p>
                <p className="text-[11px] text-neutral-600 mt-0.5 leading-relaxed">
                  Toca cualquier bloque para editar sus textos o cambiar la fotografía directamente desde tu móvil.
                </p>
              </div>

              {/* Secciones de Sobre Nosotros */}
              {(aboutData?.sections || []).map((sec, idx) => {
                const isExpanded = expandedAboutMobileSection === sec.id;
                const isImageSection = sec.type === "text_image" || sec.type === "image_text" || sec.id === "about-sec-origen" || sec.id === "about-sec-pantera";
                const isLetterSection = sec.type === "about_letter" || sec.id === "about-sec-carta";
                const currentImg = sec.image || (sec.containers?.[0]?.elements?.find(e => e.type === "image")?.content?.src);

                return (
                  <div key={sec.id || idx} className="bg-white border border-gray-200 rounded-xl shadow-2xs overflow-hidden">
                    <div 
                      onClick={() => setExpandedAboutMobileSection(isExpanded ? null : sec.id)}
                      className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="text-xs font-bold text-gray-900 truncate">{sec.name || "Sección Editorial"}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5 truncate">{sec.title || sec.eyebrow || "Toca para desplegar y editar"}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const newSections = (aboutData?.sections || []).map((s, sIdx) =>
                              sIdx === idx ? { ...s, enabled: s.enabled === false ? true : false } : s
                            );
                            handleUpdateAboutData({ ...aboutData, sections: newSections });
                          }}
                          className={`text-xs px-2.5 py-1 rounded-lg font-bold ${
                            sec.enabled !== false ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {sec.enabled !== false ? "Visible" : "Oculto"}
                        </button>
                        <span className="text-gray-400">
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-3.5 bg-gray-50 border-t border-gray-200 space-y-3">
                        {/* Eyebrow */}
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                            Insignia / Etiqueta Superior
                          </label>
                          <input
                            type="text"
                            value={sec.eyebrow || ""}
                            onChange={(e) => handleUpdateAboutSectionField(sec.id, "eyebrow", e.target.value)}
                            placeholder="Ej: Nuestra Historia • De la pasión al proyecto"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white focus:ring-2 focus:ring-black"
                          />
                        </div>

                        {/* Titular */}
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                            Título Principal
                          </label>
                          <input
                            type="text"
                            value={sec.title || ""}
                            onChange={(e) => handleUpdateAboutSectionField(sec.id, "title", e.target.value)}
                            placeholder="Título de la sección..."
                            className="w-full px-2.5 py-1.5 text-xs font-bold rounded-lg border border-gray-200 bg-white focus:ring-2 focus:ring-black"
                          />
                        </div>

                        {/* Subtítulo / Párrafos */}
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                            Párrafos / Historia
                          </label>
                          <textarea
                            rows={3}
                            value={sec.subtitle || ""}
                            onChange={(e) => handleUpdateAboutSectionField(sec.id, "subtitle", e.target.value)}
                            placeholder="Escribe la historia o contenido..."
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white focus:ring-2 focus:ring-black"
                          />
                        </div>

                        {/* Bloque de Foto para Secciones Editoriales con Imagen */}
                        {isImageSection && (
                          <div className="pt-2 border-t border-gray-200 space-y-2">
                            <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider">
                              Fotografía Editorial
                            </label>
                            <div className="flex items-center gap-3">
                              {currentImg ? (
                                <img
                                  src={currentImg}
                                  alt="Preview"
                                  className="w-14 h-16 object-cover rounded-lg border border-gray-300 shadow-2xs shrink-0"
                                />
                              ) : (
                                <div className="w-14 h-16 rounded-lg bg-gray-200 flex items-center justify-center text-gray-400 shrink-0">
                                  <Camera className="w-5 h-5" />
                                </div>
                              )}
                              <div className="flex-1">
                                <input
                                  type="file"
                                  id={`mobile-about-img-${sec.id}`}
                                  accept="image/*"
                                  className="hidden"
                                  disabled={isMobileUploadingAboutImage}
                                  onChange={(e) => handleMobileAboutImageUpload(sec.id, e.target.files?.[0])}
                                />
                                <label
                                  htmlFor={`mobile-about-img-${sec.id}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black text-white text-xs font-bold cursor-pointer hover:bg-neutral-800 transition-colors shadow-xs"
                                >
                                  {isMobileUploadingAboutImage ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                                      <span>Subiendo...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Camera className="w-3.5 h-3.5 text-emerald-400" />
                                      <span>Cambiar Foto</span>
                                    </>
                                  )}
                                </label>
                                <p className="text-[10px] text-gray-400 mt-1">Cámara o galería de tu teléfono</p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Campos para Carta Editorial */}
                        {isLetterSection && (
                          <div className="pt-2 border-t border-gray-200 space-y-2">
                            <div>
                              <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                                Firma
                              </label>
                              <input
                                type="text"
                                value={sec.signature || ""}
                                onChange={(e) => handleUpdateAboutSectionField(sec.id, "signature", e.target.value)}
                                placeholder="El equipo de Puro Reset."
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                                Cargo / Subtítulo de Firma
                              </label>
                              <input
                                type="text"
                                value={sec.signatureRole || ""}
                                onChange={(e) => handleUpdateAboutSectionField(sec.id, "signatureRole", e.target.value)}
                                placeholder="Fundadores & Equipo"
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : mobileTab === "preview" ? (
            /* ================= PESTAÑA: VISTA PREVIA EN VIVO ================= */
            <div className="space-y-3 pb-8">
              {/* Barra de control de la vista previa */}
              <div className="p-2.5 bg-white border border-gray-200 rounded-xl flex items-center justify-between shadow-2xs">
                <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  Simulador de Tienda
                </span>
                <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setMobilePreviewTheme("light")}
                    className={`px-2 py-1 rounded-md font-bold transition-all flex items-center gap-1 ${
                      mobilePreviewTheme === "light" ? "bg-white text-amber-900 shadow-2xs" : "text-gray-500"
                    }`}
                  >
                    <Sun className="w-3 h-3 text-amber-500" />
                    <span>Claro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePreviewTheme("dark")}
                    className={`px-2 py-1 rounded-md font-bold transition-all flex items-center gap-1 ${
                      mobilePreviewTheme === "dark" ? "bg-neutral-900 text-white shadow-2xs" : "text-gray-500"
                    }`}
                  >
                    <Moon className="w-3 h-3 text-indigo-400" />
                    <span>Oscuro</span>
                  </button>
                </div>
              </div>

              {/* Renderizador de página real en directo */}
              <div className={`w-full rounded-2xl overflow-hidden border border-gray-200 shadow-sm ${
                mobilePreviewTheme === "dark" ? "dark bg-neutral-950 text-neutral-100" : "bg-white text-gray-900"
              }`}>
                <EditorStaticHeader
                  isSelected={selectedId === "system-header"}
                  onSelect={handleSelect}
                  viewport="mobile"
                />
                <PageRenderer
                  pageData={currentPage}
                  sharedData={editorSharedData}
                  mode="live"
                  viewport="mobile"
                />
                <EditorStaticFooter
                  isSelected={selectedId === "system-footer"}
                  onSelect={handleSelect}
                  viewport="mobile"
                />
              </div>
            </div>
          ) : mobileTab === "theme" ? (
            /* ================= PESTAÑA: TONO Y TEMA ================= */
            <div className="space-y-4 pb-8">
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-950">
                <p className="font-bold flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-amber-600" />
                  <span>Personalidad Visual y Tonalidad</span>
                </p>
                <p className="text-[11px] text-amber-800/90 mt-0.5">
                  Elige los tonos curados para tu tienda. Los cambios se guardan al instante y son visibles para todos los visitantes.
                </p>
              </div>

              {/* Selector de Modo de Tema */}
              <div className="bg-white p-3.5 border border-gray-200 rounded-xl space-y-3 shadow-2xs">
                <p className="text-xs font-bold text-gray-800">Modo de Visualización</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveToneTab("light")}
                    className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all ${
                      activeToneTab === "light"
                        ? "border-amber-400 bg-amber-50/80 text-amber-950 shadow-2xs ring-1 ring-amber-400/40"
                        : "border-gray-200 bg-gray-50 text-gray-600"
                    }`}
                  >
                    <Sun className="w-4 h-4 text-amber-500" />
                    <span>Tonos Claros</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveToneTab("dark")}
                    className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all ${
                      activeToneTab === "dark"
                        ? "border-indigo-400 bg-indigo-50/80 text-indigo-950 shadow-2xs ring-1 ring-indigo-400/40"
                        : "border-gray-200 bg-gray-50 text-gray-600"
                    }`}
                  >
                    <Moon className="w-4 h-4 text-indigo-500" />
                    <span>Tonos Oscuros</span>
                  </button>
                </div>
              </div>

              {/* Tonos seleccionables */}
              <div className="bg-white p-3.5 border border-gray-200 rounded-xl space-y-2.5 shadow-2xs">
                <p className="text-xs font-bold text-gray-800">
                  {activeToneTab === "light" ? "Elige el Tono Claro" : "Elige el Tono Oscuro"}
                </p>
                <div className="space-y-2">
                  {(activeToneTab === "light" ? THEME_LIGHT_TONES : THEME_DARK_TONES).map((t) => {
                    const isSelected = activeToneTab === "light" ? themeLightTone === t.hex : themeDarkTone === t.hex;
                    return (
                      <div
                        key={t.id}
                        onClick={() => handleSelectThemeTone(activeToneTab, t.hex)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                          isSelected
                            ? "border-black bg-neutral-50 shadow-xs ring-1 ring-black/10"
                            : "border-gray-200 hover:border-gray-300 bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg shadow-2xs border shrink-0 flex items-center justify-center"
                            style={{ backgroundColor: t.hex, borderColor: t.borderHex }}
                          >
                            {isSelected && <Check className="w-4 h-4 text-emerald-600" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-gray-900">{t.name}</span>
                              <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.2 rounded font-semibold">{t.badge}</span>
                            </div>
                            <p className="text-[11px] text-gray-500 truncate">{t.description}</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-gray-400 uppercase shrink-0">{t.hex}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* ================= PESTAÑA: BLOQUES Y EDICIÓN INTERACTIVA ================= */
            <>
              {/* Barra superior de acciones para bloques */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileShowAddModal(true)}
                  className="flex-1 py-2 px-3 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>Añadir Nuevo Bloque</span>
                </button>
                <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-white shrink-0 shadow-2xs">
                  <button
                    type="button"
                    disabled={past.length === 0}
                    onClick={handleUndo}
                    title="Deshacer cambio"
                    className="p-2 hover:bg-gray-100 disabled:opacity-25 text-gray-700 transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-px h-4 bg-gray-200" />
                  <button
                    type="button"
                    disabled={future.length === 0}
                    onClick={handleRedo}
                    title="Rehacer cambio"
                    className="p-2 hover:bg-gray-100 disabled:opacity-25 text-gray-700 transition-colors"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Guía rápida de agarre y suelta */}
              <div className="p-2.5 bg-blue-50/80 border border-blue-200/80 rounded-xl text-[11px] text-blue-900 flex items-center gap-2 shadow-2xs">
                <GripVertical className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  <strong>Arrastra desde ⠿</strong> para mover y colocar los bloques en tiempo real. Toca <strong>✏️ Editar</strong> para cambiar textos y fotos.
                </span>
              </div>

              {/* Lista interactiva de secciones con Drag and Drop y Reordenación Dinámica */}
              <div className="space-y-2.5 pb-12">
                {sortedSections.length === 0 ? (
                  <div className="p-8 text-center text-gray-400 bg-white rounded-xl border border-dashed border-gray-200 text-xs">
                    No hay bloques en la portada actualmente. Pulsa "Añadir Nuevo Bloque" para comenzar.
                  </div>
                ) : (
                  sortedSections.map((section, idx) => {
                    const isHidden =
                      (section.visibility?.desktop === false && section.visibility?.mobile === false) ||
                      section.visibility?.active === false ||
                      (section.responsive?.hideOnDesktop === true && section.responsive?.hideOnMobile === true);

                    const isDraggingThis = mobileDraggedIndex === idx;
                    const isExpanded = mobileExpandedSectionId === section.id;

                    const secElements = getSectionElements(section);
                    const headingEl = secElements.find((el) => el.type === "heading" || el.content?.title || el.content?.text);
                    const buttonEl = secElements.find((el) => el.type === "button" || el.content?.label);
                    const gridEl = secElements.find((el) => el.type === "product_grid" || el.type === "category_grid");

                    return (
                      <div
                        key={section.id}
                        data-section-index={idx}
                        draggable={true}
                        onDragStart={(e) => handleMobileDragStart(idx, e)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (mobileDraggedIndex !== null && mobileDraggedIndex !== idx) {
                            handleMobileDynamicMove(mobileDraggedIndex, idx);
                          }
                        }}
                        onDragEnd={handleMobileDragEnd}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleMobileDragEnd();
                        }}
                        className={`rounded-2xl border transition-all duration-200 ease-out select-none overflow-hidden ${
                          isDraggingThis
                            ? "opacity-90 scale-[1.02] shadow-xl border-blue-500 bg-blue-50/70 ring-2 ring-blue-400/50 z-30"
                            : isHidden
                            ? "border-dashed border-gray-300 opacity-60 bg-gray-50/50"
                            : isExpanded
                            ? "border-gray-300 shadow-sm bg-white ring-1 ring-black/5"
                            : "border-gray-200 shadow-2xs hover:border-gray-300 bg-white"
                        }`}
                      >
                        {/* Cabecera del bloque con agarrador, info y acciones */}
                        <div className="p-3 flex items-center justify-between gap-2">
                          {/* Agarrador táctil dinámico */}
                          <div
                            className="w-8 h-8 -ml-1 flex items-center justify-center text-gray-400 hover:text-gray-800 active:text-blue-600 cursor-grab active:cursor-grabbing touch-none select-none shrink-0 rounded-lg hover:bg-gray-100 transition-colors"
                            title="Mantén pulsado y arrastra para reordenar dinámicamente"
                            onTouchStart={(e) => handleMobileDragStart(idx, e)}
                            onTouchMove={(e) => {
                              if (mobileDraggedIndex === null) return;
                              const touch = e.touches[0];
                              const targetElement = document.elementFromPoint(touch.clientX, touch.clientY);
                              const sectionCard = targetElement?.closest("[data-section-index]");
                              if (sectionCard) {
                                const overIndex = parseInt(sectionCard.getAttribute("data-section-index"), 10);
                                if (!isNaN(overIndex) && overIndex !== mobileDraggedIndex) {
                                  handleMobileDynamicMove(mobileDraggedIndex, overIndex);
                                }
                              }
                            }}
                            onTouchEnd={handleMobileDragEnd}
                          >
                            <GripVertical className="w-4 h-4 text-gray-400" />
                          </div>

                          {/* Número de orden y nombre */}
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="w-5 h-5 rounded-md bg-gray-100 text-gray-600 text-[11px] font-bold font-mono flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-gray-900 truncate">
                                {section.name || section.type}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[10px] text-gray-400 uppercase font-mono truncate max-w-[120px]">
                                  {section.type}
                                </span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                                    isHidden ? "bg-gray-200 text-gray-600" : "bg-emerald-100 text-emerald-800"
                                  }`}
                                >
                                  {isHidden ? "Oculto" : "Visible"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Botón Editar y Botones de Movimiento / Visibilidad */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setMobileExpandedSectionId(isExpanded ? null : section.id)}
                              className={`px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                                isExpanded
                                  ? "bg-black text-white shadow-xs"
                                  : "bg-gray-100 hover:bg-gray-200 text-gray-700"
                              }`}
                              title={isExpanded ? "Cerrar edición" : "Editar este bloque"}
                            >
                              <Edit3 className="w-3 h-3" />
                              <span className="text-[11px]">{isExpanded ? "Cerrar" : "Editar"}</span>
                            </button>

                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveSection(idx, idx - 1)}
                              title="Subir posición"
                              className="w-7 h-7 rounded-lg border border-gray-200 hover:bg-gray-100 disabled:opacity-20 flex items-center justify-center text-gray-700 transition-colors"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === sortedSections.length - 1}
                              onClick={() => handleMoveSection(idx, idx + 1)}
                              title="Bajar posición"
                              className="w-7 h-7 rounded-lg border border-gray-200 hover:bg-gray-100 disabled:opacity-20 flex items-center justify-center text-gray-700 transition-colors"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleSectionVisibility(section.id)}
                              title={isHidden ? "Mostrar en la tienda" : "Ocultar en la tienda"}
                              className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                                isHidden
                                  ? "border-amber-300 bg-amber-50 text-amber-700"
                                  : "border-gray-200 hover:bg-gray-100 text-gray-700"
                              }`}
                            >
                              {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>

                        {/* ================= PANEL DE EDICIÓN RÁPIDA DESPLEGABLE ================= */}
                        {isExpanded && (
                          <div className="p-3.5 bg-gray-50 border-t border-gray-200 space-y-3.5 animate-fadeIn">
                            {/* Renombrar Sección */}
                            <div>
                              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                                Nombre del Bloque
                              </label>
                              <input
                                type="text"
                                value={section.name || ""}
                                onChange={(e) => handleRenameSection(section.id, e.target.value)}
                                className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 bg-white focus:ring-2 focus:ring-black"
                                placeholder="Ej: Novedades de Temporada"
                              />
                            </div>

                            {/* Editar Título, Subtítulo y Badge si tiene elemento de texto */}
                            {headingEl && (
                              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2.5">
                                <p className="text-[11px] font-bold text-gray-800 uppercase tracking-wider">
                                  Contenido de Texto
                                </p>
                                <div>
                                  <label className="block text-[10px] text-gray-500 font-semibold mb-0.5">Título Principal</label>
                                  <input
                                    type="text"
                                    value={headingEl.content?.title || headingEl.content?.text || ""}
                                    onChange={(e) => handleUpdateElement(headingEl.id, {
                                      content: { ...headingEl.content, title: e.target.value, text: e.target.value }
                                    })}
                                    className="w-full px-2.5 py-1.5 text-xs font-bold rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-black"
                                    placeholder="Título de la sección..."
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-gray-500 font-semibold mb-0.5">Subtítulo / Bajada</label>
                                  <textarea
                                    rows={2}
                                    value={headingEl.content?.subtitle || headingEl.content?.description || ""}
                                    onChange={(e) => handleUpdateElement(headingEl.id, {
                                      content: { ...headingEl.content, subtitle: e.target.value, description: e.target.value }
                                    })}
                                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-black"
                                    placeholder="Descripción o subtítulo..."
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-gray-500 font-semibold mb-0.5">Etiqueta / Badge</label>
                                  <input
                                    type="text"
                                    value={headingEl.content?.badge || ""}
                                    onChange={(e) => handleUpdateElement(headingEl.id, {
                                      content: { ...headingEl.content, badge: e.target.value }
                                    })}
                                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-black uppercase font-mono"
                                    placeholder="Ej: NUEVA COLECCIÓN"
                                  />
                                </div>
                              </div>
                            )}

                            {/* Editar Botón Principal si tiene botón */}
                            {buttonEl && (
                              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2.5">
                                <p className="text-[11px] font-bold text-gray-800 uppercase tracking-wider">
                                  Botón de Acción (CTA)
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[10px] text-gray-500 font-semibold mb-0.5">Texto del Botón</label>
                                    <input
                                      type="text"
                                      value={buttonEl.content?.label || ""}
                                      onChange={(e) => handleUpdateElement(buttonEl.id, {
                                        content: { ...buttonEl.content, label: e.target.value }
                                      })}
                                      className="w-full px-2.5 py-1.5 text-xs font-bold rounded-lg border border-gray-200 bg-gray-50 focus:bg-white"
                                      placeholder="Comprar ahora"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-gray-500 font-semibold mb-0.5">Enlace Destino</label>
                                    <input
                                      type="text"
                                      value={buttonEl.content?.link || ""}
                                      onChange={(e) => handleUpdateElement(buttonEl.id, {
                                        content: { ...buttonEl.content, link: e.target.value }
                                      })}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-gray-50 focus:bg-white font-mono"
                                      placeholder="/categories"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Opciones de Rejilla (Productos o Categorías) */}
                            {gridEl && (
                              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2.5">
                                <p className="text-[11px] font-bold text-gray-800 uppercase tracking-wider">
                                  Silueta de Tarjetas del Catálogo
                                </p>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {[
                                    { id: "cuadrado_redondeado", label: "Redondeado" },
                                    { id: "cuadrado_esquinas", label: "Recto" },
                                    { id: "redondo", label: "Circular" },
                                  ].map((sh) => (
                                    <button
                                      key={sh.id}
                                      type="button"
                                      onClick={() => handleUpdateElement(gridEl.id, {
                                        style: { ...gridEl.style, cardShape: sh.id },
                                        content: { ...gridEl.content, cardShape: sh.id },
                                      })}
                                      className={`py-1 px-1.5 text-[11px] font-bold rounded-lg border ${
                                        (gridEl.style?.cardShape || gridEl.content?.cardShape || "cuadrado_redondeado") === sh.id
                                          ? "bg-black text-white border-black"
                                          : "bg-gray-50 text-gray-700 border-gray-200"
                                      }`}
                                    >
                                      {sh.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Acciones de Duplicar y Eliminar Bloque */}
                            <div className="flex items-center gap-2 pt-1 border-t border-gray-200">
                              <button
                                type="button"
                                onClick={() => {
                                  handleDuplicateSection(section.id);
                                  toast.success("Bloque duplicado");
                                }}
                                className="flex-1 py-1.5 px-3 bg-white border border-gray-200 hover:bg-gray-100 text-gray-800 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Duplicar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSection(section.id)}
                                className="py-1.5 px-3 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Eliminar</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal emergente para Añadir Bloque desde el Móvil */}
        {mobileShowAddModal && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
            <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[85vh] overflow-y-auto flex flex-col shadow-2xl">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-black text-white flex items-center justify-center font-bold">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Añadir Nuevo Bloque</h3>
                    <p className="text-[11px] text-gray-500">Elige la sección que deseas incorporar a la portada</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileShowAddModal(false)}
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-2.5 overflow-y-auto">
                {[
                  {
                    type: SECTION_TYPES.HERO_BANNER,
                    title: "Portada Hero Principal",
                    desc: "Gran banner de bienvenida con imagen de fondo, título, subtítulo y botón de compra.",
                    icon: "🌟",
                  },
                  {
                    type: SECTION_TYPES.FEATURED_PRODUCTS,
                    title: "Productos Destacados",
                    desc: "Muestra la cuadrícula de tus prendas y artículos destacados en portada.",
                    icon: "🛍️",
                  },
                  {
                    type: SECTION_TYPES.BLACK_FRIDAY,
                    title: "Edición Black Friday (Minimalista)",
                    desc: "Sección editorial interactiva de Black Friday con cuenta atrás en vivo y drop curado.",
                    icon: "⚡",
                  },
                  {
                    type: SECTION_TYPES.ON_DEMAND_PRODUCTS,
                    title: "Productos bajo pedido",
                    desc: "Muestra la cuadrícula de tus prendas y artículos confeccionados bajo encargo.",
                    icon: "✂️",
                  },
                  {
                    type: SECTION_TYPES.CATEGORIES,
                    title: "Carrusel de Categorías",
                    desc: "Carrusel táctil deslizable con las categorías y colecciones de la tienda.",
                    icon: "📂",
                  },
                  {
                    type: SECTION_TYPES.PROMO_BANNER,
                    title: "Banner Promocional",
                    desc: "Anuncio de ofertas de temporada, cupones o envíos especiales.",
                    icon: "📣",
                  },
                  {
                    type: SECTION_TYPES.EDITORIAL_TEXT,
                    title: "Texto Editorial / Manifiesto",
                    desc: "Bloque de tipografía cuidada para transmitir el espíritu y diseño de tu marca.",
                    icon: "📖",
                  },
                  {
                    type: SECTION_TYPES.TESTIMONIALS,
                    title: "Reseñas de Clientes",
                    desc: "Carrusel con reseñas reales de compradores y redirección directa a cada producto.",
                    icon: "⭐",
                  },
                ].map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => {
                      handleAddSection(item.type);
                      setMobileShowAddModal(false);
                      toast.success(`¡${item.title} añadido!`);
                    }}
                    className="w-full p-3.5 rounded-xl border border-gray-200 hover:border-black bg-white hover:bg-neutral-50/70 transition-all flex items-start gap-3.5 text-left cursor-pointer group shadow-2xs"
                  >
                    <span className="text-2xl p-2 rounded-xl bg-gray-100 group-hover:bg-white group-hover:shadow-2xs transition-colors shrink-0">
                      {item.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-gray-900 group-hover:text-black">{item.title}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{item.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* B. EDITOR VISUAL AVANZADO (EXCLUSIVAMENTE EN PC / ORDENADOR >= 1024px) */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-col h-full w-full bg-gray-100 overflow-hidden text-gray-900">
      
      {/* ================= 1. TOP BAR ================= */}
      <header className="h-14 bg-white/85 backdrop-blur-2xl border-b border-slate-200/80 px-2 sm:px-4 pl-28 sm:pl-32 flex items-center justify-between shrink-0 z-40 select-none gap-1.5 sm:gap-2 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
        
        {/* Izquierda: Info & Selector de Página (Página de Inicio / Catálogo) */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
          {/* Botón de Secciones (solo útil en Modo Pro para el panel lateral de capas) */}
          {editorExperienceMode === "pro" && (
            <button
              type="button"
              onClick={() => setIsLeftPanelOpen(!isLeftPanelOpen)}
              className={`p-1.5 sm:px-3 rounded-full border text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 corux-tactile ${
                isLeftPanelOpen ? "bg-neutral-950 text-white border-neutral-950" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
              title="Panel lateral de Secciones"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Secciones</span>
            </button>
          )}

          {/* Indicador de Página Activa: Solo las páginas de frontend que realmente existen */}
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-full border border-slate-200/80 shrink-0">
            <button
              type="button"
              onClick={() => setActivePageMode("home")}
              title="Página de Inicio (/)"
              className="px-3 py-1 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 bg-white text-slate-950 shadow-xs ring-1 ring-black/5"
            >
              <Home className="w-3.5 h-3.5 text-neutral-800" />
              <span>Inicio</span>
              <span className="text-[10px] font-mono text-neutral-400">(/)</span>
            </button>
          </div>

          {/* Estado de sincronización compacto */}
          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/80 text-[10px] shrink-0 font-medium whitespace-nowrap">
            {isAutoSaving ? (
              <span className="text-blue-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping shrink-0" />
                Guardando...
              </span>
            ) : currentStatus === "published" ? (
              <span className="text-emerald-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                En línea
              </span>
            ) : currentStatus === "saved" ? (
              <span className="text-amber-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                Borrador
              </span>
            ) : (
              <span className="text-amber-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                Modificado
              </span>
            )}
          </div>
        </div>

        {/* Centro: Selector de Modo (Fácil vs Pro) y Viewport */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-full border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setEditorExperienceMode("easy");
                if (typeof window !== "undefined") localStorage.setItem("admin_editor_experience_mode", "easy");
              }}
              className={`p-1.5 sm:px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition-all corux-tactile ${
                editorExperienceMode === "easy"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
              title="Modo Fácil: Para editar sin líos técnicos"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Fácil</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditorExperienceMode("pro");
                if (typeof window !== "undefined") localStorage.setItem("admin_editor_experience_mode", "pro");
              }}
              className={`p-1.5 sm:px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition-all corux-tactile ${
                editorExperienceMode === "pro"
                  ? "bg-neutral-950 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
              title="Modo Pro: Control milimétrico, simulador y capas"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Pro</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowModeModal(true)}
            className="w-7 h-7 text-slate-500 hover:text-slate-950 hover:bg-slate-100 border border-slate-200/80 rounded-lg transition-colors flex items-center justify-center font-serif italic font-bold text-xs corux-tactile cursor-pointer"
            title="Cambiar modo de edición o ver diferencias"
            aria-label="Información de modos de edición"
          >
            i
          </button>

          {/* Viewport (solo en Modo Pro) */}
          {editorExperienceMode === "pro" && (
            <div className="hidden sm:flex items-center bg-slate-100/90 p-0.5 rounded-full border border-slate-200/80 text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                className={`p-1 px-2.5 rounded-full transition-all flex items-center gap-1 corux-tactile ${
                  viewport === "desktop" ? "bg-white shadow-xs text-slate-950 font-semibold" : "text-slate-500 hover:text-slate-950"
                }`}
                title="Vista Ordenador"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline text-[11px]">PC</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport("tablet")}
                className={`p-1 px-2.5 rounded-full transition-all flex items-center gap-1 corux-tactile ${
                  viewport === "tablet" ? "bg-white shadow-xs text-slate-950 font-semibold" : "text-slate-500 hover:text-slate-950"
                }`}
                title="Vista Tablet"
              >
                <Tablet className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline text-[11px]">Tablet</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                className={`p-1 px-2.5 rounded-full transition-all flex items-center gap-1 corux-tactile ${
                  viewport === "mobile" ? "bg-white shadow-xs text-slate-950 font-semibold" : "text-slate-500 hover:text-slate-950"
                }`}
                title="Vista Móvil"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline text-[11px]">Móvil</span>
              </button>
            </div>
          )}

          {/* Selector de Previsualización de Tema en Simulador (Claro / Oscuro) */}
          {editorExperienceMode === "pro" && (
            <div className="hidden sm:flex items-center bg-slate-100/90 p-0.5 rounded-full border border-slate-200/80 text-xs font-medium">
              <button
                type="button"
                onClick={() => setEditorPreviewTheme("light")}
                className={`p-1 px-2.5 rounded-full transition-all flex items-center gap-1.5 cursor-pointer corux-tactile ${
                  editorPreviewTheme === "light"
                    ? "bg-white shadow-xs text-amber-900 font-semibold"
                    : "text-slate-500 hover:text-slate-950"
                }`}
                title="Previsualizar simulador en Tema Claro"
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span className="hidden 2xl:inline text-[11px]">Claro</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorPreviewTheme("dark")}
                className={`p-1 px-2.5 rounded-full transition-all flex items-center gap-1.5 cursor-pointer corux-tactile ${
                  editorPreviewTheme === "dark"
                    ? "bg-neutral-950 shadow-xs text-white font-semibold"
                    : "text-slate-500 hover:text-slate-950"
                }`}
                title="Previsualizar simulador en Tema Oscuro"
              >
                <Moon className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden 2xl:inline text-[11px]">Oscuro</span>
              </button>
            </div>
          )}
        </div>

        {/* Derecha: Deshacer/Rehacer, Traducir, Guardar y Publicar */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Undo/Redo */}
          <div className="flex items-center border border-slate-200/80 rounded-full overflow-hidden bg-white shrink-0">
            <button
              type="button"
              disabled={activePageMode === "catalog" ? catalogPast.length === 0 : activePageMode === "about" ? aboutPast.length === 0 : past.length === 0}
              onClick={handleUndo}
              title="Deshacer cambio (Ctrl+Z)"
              className="p-1.5 px-2.5 hover:bg-slate-100 disabled:opacity-30 text-slate-700 transition-colors flex items-center gap-1 text-xs cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-slate-200" />
            <button
              type="button"
              disabled={activePageMode === "catalog" ? catalogFuture.length === 0 : activePageMode === "about" ? aboutFuture.length === 0 : future.length === 0}
              onClick={handleRedo}
              title="Rehacer cambio (Ctrl+Y)"
              className="p-1.5 px-2.5 hover:bg-slate-100 disabled:opacity-30 text-slate-700 transition-colors flex items-center gap-1 text-xs cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Traducir */}
          <button
            type="button"
            disabled={isTranslatingPage || isSaving || isCatalogSaving || isAboutSaving}
            onClick={handleTranslatePageAction}
            title="Auto-traducir todos los textos al inglés y francés con IA"
            className="p-1.5 sm:px-3 py-1.5 border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-800 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 shrink-0 corux-tactile"
          >
            <Languages className={`w-3.5 h-3.5 text-emerald-600 ${isTranslatingPage ? "animate-spin" : ""}`} />
            <span className="hidden xl:inline">{isTranslatingPage ? "Traduciendo..." : "Traducir"}</span>
          </button>

          {/* Botón Guardar Borrador */}
          <button
            type="button"
            disabled={isSaving || isCatalogSaving || isAboutSaving}
            onClick={handleSaveAction}
            title="Guardar borrador (Ctrl+S)"
            className="p-1.5 sm:px-3 py-1.5 bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50 text-slate-800 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 shrink-0 cursor-pointer corux-tactile"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden xl:inline">Guardar</span>
          </button>

          {/* Botón Publicar */}
          <button
            type="button"
            disabled={isSaving || isCatalogSaving || isAboutSaving || isBrandsSaving}
            onClick={handlePublishAction}
            title={
              activePageMode === "catalog"
                ? "Publicar catálogo y colecciones en la tienda"
                : activePageMode === "brands"
                ? "Publicar página de marcas en la tienda"
                : activePageMode === "about"
                ? "Publicar página Sobre Nosotros en la tienda"
                : "Publicar portada en la tienda"
            }
            className="p-1.5 sm:px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white rounded-full text-xs font-bold shadow-xs disabled:opacity-50 flex items-center gap-1.5 transition-all shrink-0 cursor-pointer corux-tactile"
          >
            <UploadCloud className="w-3.5 h-3.5 text-white" />
            <span className="hidden xl:inline">{isSaving || isCatalogSaving || isAboutSaving || isBrandsSaving ? "Publicando..." : "Publicar"}</span>
          </button>

          {/* Panel de Edición lateral (solo en Pro) */}
          {editorExperienceMode === "pro" && (
            <button
              type="button"
              onClick={() => setIsRightPanelOpen(!isRightPanelOpen)}
              className={`p-1.5 px-2.5 rounded-full border text-xs font-semibold transition-all flex items-center gap-1 shrink-0 corux-tactile ${
                isRightPanelOpen ? "bg-neutral-950 text-white border-neutral-950" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
              title="Panel lateral de propiedades"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Ajustes</span>
            </button>
          )}
        </div>
      </header>

      {/* ================= WORKSPACE BODY: MODO FÁCIL VS MODO PRO ================= */}
      {editorExperienceMode === "easy" ? (
        <SimpleEditorView
          currentPage={currentPage}
          onUpdatePage={updatePage}
          aboutData={aboutData}
          onUpdateAbout={(newAbout) => {
            handleUpdateAboutData(newAbout);
          }}
          catalogConfig={catalogConfig}
          onUpdateCatalog={(newCatalog) => {
            handleUpdateCatalogConfig(newCatalog);
          }}
          brandsConfig={brandsConfig}
          onUpdateBrands={(newBrands) => {
            handleUpdateBrandsConfig(newBrands);
          }}
          activePageMode={activePageMode}
          setActivePageMode={setActivePageMode}
          onSaveDraft={handleSaveAction}
          onPublish={handlePublishAction}
          isSaving={isSaving || isCatalogSaving || isBrandsSaving || isAboutSaving}
          onSwitchToPro={() => {
            setEditorExperienceMode("pro");
            if (typeof window !== "undefined") localStorage.setItem("admin_editor_experience_mode", "pro");
          }}
          sharedData={editorSharedData}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={activePageMode === "catalog" ? catalogPast.length > 0 : activePageMode === "brands" ? brandsPast.length > 0 : activePageMode === "about" ? aboutPast.length > 0 : past.length > 0}
          canRedo={activePageMode === "catalog" ? catalogFuture.length > 0 : activePageMode === "brands" ? brandsFuture.length > 0 : activePageMode === "about" ? aboutFuture.length > 0 : future.length > 0}
          previewTheme={editorPreviewTheme}
          onTogglePreviewTheme={setEditorPreviewTheme}
          themeLightTone={themeLightTone}
          themeDarkTone={themeDarkTone}
          onSelectThemeTone={handleSelectThemeTone}
        />
      ) : (
        <div className="flex-1 flex overflow-hidden relative">

        {/* ================= 2. LEFT PANEL ================= */}
        {isLeftPanelOpen && (
          <aside className="w-80 bg-white border-r flex flex-col shrink-0 z-30 shadow-xs animate-in slide-in-from-left duration-150">
            {activePageMode === "catalog" ? (
              <div className="flex flex-col h-full">
                <div className="p-3.5 border-b bg-gray-50 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-bold text-gray-900">Secciones del Catálogo (6)</span>
                  </div>
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded-full">
                    Tienda
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-blue-950 text-xs">
                    <p className="font-bold">Personalización de Productos</p>
                    <p className="text-[11px] text-blue-800/90 mt-0.5 leading-relaxed">
                      Configura en tiempo real la silueta, columnas, espaciados y filtros de la tienda.
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    {[
                      { 
                        id: "category_marquee", 
                        num: 1,
                        label: "[COMPLEJO] Carrusel Categorías", 
                        icon: Zap, 
                        desc: (() => {
                          if (catalogConfig?.categoryMarquee?.enabled === false) return "Desactivado en tienda";
                          const vis = catalogConfig?.categoryMarquee?.visibility || {};
                          const dev = [];
                          if (vis.desktop !== false) dev.push("PC");
                          if (vis.tablet !== false) dev.push("Tab");
                          if (vis.mobile !== false) dev.push("Móv");
                          return dev.length === 3 ? "1:1 Continuo (Todos)" : `Visible: ${dev.join("+") || "Ninguno"}`;
                        })(),
                        badge: catalogConfig?.categoryMarquee?.enabled !== false ? "Activo" : "Oculto",
                        badgeColor: catalogConfig?.categoryMarquee?.enabled !== false ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-600",
                        toggleable: true,
                        isComplex: true,
                      },
                      { 
                        id: "cards", 
                        num: 2,
                        label: "Silueta y Estilo de Tarjetas", 
                        icon: Sparkles, 
                        desc: `Forma: ${catalogConfig?.cards?.shape || 'cuadrado'} | ${catalogConfig?.cards?.style || 'double_bezel'}`,
                        badge: "Visible",
                        badgeColor: "bg-emerald-100 text-emerald-800"
                      },
                      { 
                        id: "layout", 
                        num: 3,
                        label: "Columnas y Cuadrícula", 
                        icon: LayoutGrid, 
                        desc: `${catalogConfig?.layout?.columnsDesktop || 4} cols PC / ${catalogConfig?.layout?.columnsMobile || 2} cols Móvil`,
                        badge: "Visible",
                        badgeColor: "bg-emerald-100 text-emerald-800"
                      },
                      { 
                        id: "filters", 
                        num: 4,
                        label: "Filtros y Categorías", 
                        icon: Sliders, 
                        desc: `Ubicación: ${catalogConfig?.layout?.filtersPosition === 'top' ? 'Barra Superior' : 'Barra Lateral'}`,
                        badge: "Visible",
                        badgeColor: "bg-emerald-100 text-emerald-800"
                      },
                      { 
                        id: "header", 
                        num: 5,
                        label: "Cabecera y Títulos", 
                        icon: Edit3, 
                        desc: `"${catalogConfig?.title || 'Catálogo de Productos'}"`,
                        badge: "Visible",
                        badgeColor: "bg-emerald-100 text-emerald-800"
                      },
                      { 
                        id: "banner", 
                        num: 6,
                        label: "Banner Promocional", 
                        icon: Sparkles, 
                        desc: catalogConfig?.banner?.enabled ? (catalogConfig?.banner?.text || "Anuncio activo") : "Banner desactivado",
                        badge: catalogConfig?.banner?.enabled ? "Visible" : "Oculto",
                        badgeColor: catalogConfig?.banner?.enabled ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-600",
                        toggleable: true
                      },
                    ].map((sec) => (
                      <div
                        key={sec.id}
                        onClick={() => {
                          setSelectedCatalogSection(sec.id);
                          if (!isRightPanelOpen) setIsRightPanelOpen(true);
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                          selectedCatalogSection === sec.id
                            ? "bg-neutral-900 text-white border-neutral-900 shadow-xs"
                            : "bg-white text-gray-800 hover:border-gray-300 border-gray-200 shadow-2xs"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className={`w-5 h-5 rounded-md text-[10px] font-bold font-mono flex items-center justify-center shrink-0 ${
                            selectedCatalogSection === sec.id ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                          }`}>
                            {sec.num}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">{sec.label}</p>
                            <p className={`text-[10px] truncate mt-0.5 ${
                              selectedCatalogSection === sec.id ? "text-gray-300" : "text-gray-400"
                            }`}>
                              {sec.desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-medium ${
                            selectedCatalogSection === sec.id ? "bg-white/20 text-white" : sec.badgeColor
                          }`}>
                            {sec.badge}
                          </span>
                          {sec.toggleable && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (sec.id === "category_marquee") {
                                  handleUpdateCatalogConfig({
                                    ...catalogConfig,
                                    categoryMarquee: {
                                      ...(catalogConfig?.categoryMarquee || {}),
                                      enabled: catalogConfig?.categoryMarquee?.enabled === false,
                                    },
                                  });
                                } else {
                                  handleUpdateCatalogConfig({
                                    ...catalogConfig,
                                    banner: {
                                      ...(catalogConfig?.banner || {}),
                                      enabled: !catalogConfig?.banner?.enabled,
                                    },
                                  });
                                }
                              }}
                              title={
                                sec.id === "category_marquee"
                                  ? (catalogConfig?.categoryMarquee?.enabled !== false ? "Desactivar Carrusel" : "Activar Carrusel")
                                  : (catalogConfig?.banner?.enabled ? "Ocultar Banner" : "Mostrar Banner")
                              }
                              className={`p-1 rounded text-xs transition-colors ${
                                selectedCatalogSection === sec.id
                                  ? "hover:bg-white/20 text-white"
                                  : "hover:bg-gray-100 text-gray-600"
                              }`}
                            >
                              {(sec.id === "category_marquee" ? catalogConfig?.categoryMarquee?.enabled !== false : catalogConfig?.banner?.enabled) ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : activePageMode === "brands" ? (
              <div className="flex flex-col h-full">
                <div className="p-3.5 border-b bg-gray-50 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-[#FF5E00]" />
                    <span className="text-xs font-bold text-gray-900">Apartado de Marcas (3)</span>
                  </div>
                  <span className="text-[10px] bg-orange-100 text-orange-800 font-semibold px-2 py-0.5 rounded-full">
                    Firmas
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  <div className="p-3 bg-orange-50/70 border border-orange-200/80 rounded-xl text-orange-950 text-xs">
                    <p className="font-bold">Mural de Marcas Oficiales</p>
                    <p className="text-[11px] text-orange-800/90 mt-0.5 leading-relaxed">
                      Configura el carrusel superior a 60 FPS, los textos y los fondos fotográficos de las 7 marcas.
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    {[
                      {
                        id: "header",
                        num: 1,
                        label: "Cabecera y Textos",
                        desc: `"${brandsConfig?.title || 'MARCAS DEPORTIVAS Y STREETWEAR'}"`,
                        badge: "Visible",
                        badgeColor: "bg-emerald-100 text-emerald-800"
                      },
                      {
                        id: "marquee",
                        num: 2,
                        label: "Carrusel de Marcas (Marquee)",
                        desc: brandsConfig?.showMarquee ? "Cinta animada 60 FPS activa" : "Carrusel desactivado",
                        badge: brandsConfig?.showMarquee ? "Visible" : "Oculto",
                        badgeColor: brandsConfig?.showMarquee ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-600",
                        toggleable: true
                      },
                      {
                        id: "backgrounds",
                        num: 3,
                        label: "Fondos de las 7 Marcas",
                        desc: "Nike, Adidas, Lacoste, Puma, Converse, Under Armour, Noxa",
                        badge: "7 Firmas",
                        badgeColor: "bg-orange-100 text-orange-800"
                      }
                    ].map((sec) => (
                      <div
                        key={sec.id}
                        onClick={() => {
                          setSelectedBrandsSection(sec.id);
                          if (!isRightPanelOpen) setIsRightPanelOpen(true);
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                          selectedBrandsSection === sec.id
                            ? "bg-neutral-900 text-white border-neutral-900 shadow-xs"
                            : "bg-white text-gray-800 hover:border-gray-300 border-gray-200 shadow-2xs"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className={`w-5 h-5 rounded-md text-[10px] font-bold font-mono flex items-center justify-center shrink-0 ${
                            selectedBrandsSection === sec.id ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                          }`}>
                            {sec.num}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">{sec.label}</p>
                            <p className={`text-[10px] truncate mt-0.5 ${
                              selectedBrandsSection === sec.id ? "text-gray-300" : "text-gray-400"
                            }`}>
                              {sec.desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-medium ${
                            selectedBrandsSection === sec.id ? "bg-white/20 text-white" : sec.badgeColor
                          }`}>
                            {sec.badge}
                          </span>
                          {sec.toggleable && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateBrandsConfig({
                                  ...brandsConfig,
                                  showMarquee: !brandsConfig?.showMarquee,
                                });
                              }}
                              title={brandsConfig?.showMarquee ? "Ocultar Carrusel" : "Mostrar Carrusel"}
                              className={`p-1 rounded text-xs transition-colors ${
                                selectedBrandsSection === sec.id
                                  ? "hover:bg-white/20 text-white"
                                  : "hover:bg-gray-100 text-gray-600"
                              }`}
                            >
                              {brandsConfig?.showMarquee ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
            {/* Pestañas del Panel Izquierdo: Iconos limpios y espaciosos con Tooltips */}
            <div className="flex border-b text-xs font-semibold bg-gray-50 select-none">
              <button
                type="button"
                onClick={() => setLeftTab("sections_list")}
                title="Estructura y Secciones"
                className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center ${
                  leftTab === "sections_list"
                    ? "border-black text-black bg-white shadow-2xs"
                    : "border-transparent text-gray-400 hover:text-black hover:bg-gray-100/60"
                }`}
              >
                <Layers className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("add_section")}
                title="Añadir Nueva Sección"
                className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center ${
                  leftTab === "add_section"
                    ? "border-black text-black bg-white shadow-2xs"
                    : "border-transparent text-gray-400 hover:text-black hover:bg-gray-100/60"
                }`}
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("add_element")}
                title="Añadir Elemento a la Sección"
                className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center ${
                  leftTab === "add_element"
                    ? "border-black text-black bg-white shadow-2xs"
                    : "border-transparent text-gray-400 hover:text-black hover:bg-gray-100/60"
                }`}
              >
                <Layout className="w-4 h-4" />
              </button>
            </div>

            {/* Contenido del Panel Izquierdo */}
            <div className="flex-1 overflow-y-auto p-3">
              
              {/* Lista de Secciones */}
              {leftTab === "sections_list" && (
                <div className="space-y-3">
                  <div className="space-y-2 pt-1">
                    {/* Bloque Fijo de Sistema: Header */}
                    <div
                      onClick={() => handleSelect("system_header", "system-header")}
                      className={`p-3 rounded-xl border transition-all cursor-pointer ${
                        selectedId === "system-header"
                          ? "border-indigo-600 bg-indigo-50/50 shadow-xs ring-1 ring-indigo-600"
                          : "border-gray-200 bg-gray-50/70 hover:border-indigo-300 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className="w-5 h-5 rounded-md bg-indigo-100 flex items-center justify-center text-[10px] font-bold text-indigo-700 shrink-0">
                            <Lock className="w-3 h-3" />
                          </span>
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-gray-900 truncate">
                                Cabecera (Header)
                              </span>
                              <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                                Estático
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-500">
                              <span>Logotipo, navegación y carrito</span>
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] text-indigo-600 font-semibold shrink-0">
                          Fijo
                        </span>
                      </div>
                    </div>

                    {sortedSections.map((section, idx) => {
                      const isSelected = selectedId === section.id;
                      const isHidden =
                        (section.visibility?.desktop === false && section.visibility?.mobile === false) ||
                        section.visibility?.active === false ||
                        (section.responsive?.hideOnDesktop === true && section.responsive?.hideOnMobile === true);

                      const showOnDesktop = !isHidden && section.visibility?.desktop !== false && section.responsive?.hideOnDesktop !== true;
                      const showOnMobile = !isHidden && section.visibility?.mobile !== false && section.responsive?.hideOnMobile !== true;

                      return (
                        <div
                          key={section.id}
                          onClick={() => handleSelect("section", section.id)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? "border-black bg-gray-50 shadow-xs ring-1 ring-black"
                              : "border-gray-200 bg-white hover:border-gray-300"
                          } ${isHidden ? "opacity-40" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 overflow-hidden">
                              <span className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500 shrink-0">
                                {idx + 1}
                              </span>
                              <div className="overflow-hidden">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-xs text-gray-900 truncate block">
                                    {section.name || section.type}
                                  </span>
                                  {(section.type === "brand_marquee" || section.type === SECTION_TYPES.BRAND_MARQUEE) && (
                                    <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                                      Ineditable
                                    </span>
                                  )}
                                  {(section.type === "jaguar_paw" || section.type === SECTION_TYPES.JAGUAR_PAW || section.variant === "jaguar-paw" || section.id === "sec_jaguar_paw_canonical") && (
                                    <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 border border-amber-500/20 shrink-0">
                                      ⚡ Garra Reactiva
                                    </span>
                                  )}
                                  {(section.type === "black_friday" || section.type === SECTION_TYPES.BLACK_FRIDAY || section.variant === "black-friday" || section.id === "sec_black_friday_canonical") && (
                                    <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded bg-neutral-900 text-white border border-neutral-700 shrink-0">
                                      ⚡ Black Friday
                                    </span>
                                  )}
                                  {(section.type === "brands" || section.type === SECTION_TYPES.BRANDS) && (
                                    <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-200 shrink-0">
                                      7 Marcas
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  {isHidden ? (
                                    <span className="text-[9px] text-amber-700 font-medium flex items-center gap-0.5">
                                      <EyeOff className="w-2.5 h-2.5" /> Oculta en la web
                                    </span>
                                  ) : (
                                    <div className="flex items-center gap-1.5 text-[10px]">
                                      <span className={`flex items-center gap-0.5 ${showOnDesktop ? "text-gray-700 font-medium" : "text-gray-300 line-through"}`}>
                                        <Monitor className="w-2.5 h-2.5" /> PC
                                      </span>
                                      <span className="text-gray-300">•</span>
                                      <span className={`flex items-center gap-0.5 ${showOnMobile ? "text-gray-700 font-medium" : "text-gray-300 line-through"}`}>
                                        <Smartphone className="w-2.5 h-2.5" /> Móvil
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                title="Subir sección"
                                disabled={idx === 0}
                                onClick={(e) => {
                                   e.stopPropagation();
                                   handleMoveSection(idx, idx - 1);
                                }}
                                className="w-6 h-6 border rounded hover:bg-gray-100 flex items-center justify-center text-xs disabled:opacity-20 transition-colors"
                              >
                                <ChevronUp className="w-3.5 h-3.5 text-gray-600" />
                              </button>
                              <button
                                type="button"
                                title="Bajar sección"
                                disabled={idx === sortedSections.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveSection(idx, idx + 1);
                                }}
                                className="w-6 h-6 border rounded hover:bg-gray-100 flex items-center justify-center text-xs disabled:opacity-20 transition-colors"
                              >
                                <ChevronDown className="w-3.5 h-3.5 text-gray-600" />
                              </button>
                              <button
                                type="button"
                                title={isHidden ? "Mostrar en la web (Activar en PC y móvil)" : "Ocultar de la web (Desactivar)"}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleSectionVisibility(section.id);
                                }}
                                className={`p-1 rounded text-xs transition-colors ${
                                  isHidden ? "bg-amber-100 text-amber-800 hover:bg-amber-200" : "hover:bg-gray-100 text-gray-600"
                                }`}
                              >
                                {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                title="Eliminar sección"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteSection(section.id);
                                }}
                                className="p-1 hover:bg-red-50 text-red-500 rounded text-xs transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Bloque Fijo de Sistema: Footer */}
                    <div
                      onClick={() => handleSelect("system_footer", "system-footer")}
                      className={`p-3 rounded-xl border transition-all cursor-pointer ${
                        selectedId === "system-footer"
                          ? "border-indigo-600 bg-indigo-50/50 shadow-xs ring-1 ring-indigo-600"
                          : "border-gray-200 bg-gray-50/70 hover:border-indigo-300 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className="w-5 h-5 rounded-md bg-indigo-100 flex items-center justify-center text-[10px] font-bold text-indigo-700 shrink-0">
                            <Lock className="w-3 h-3" />
                          </span>
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-gray-900 truncate">
                                Pie de Página (Footer)
                              </span>
                              <span className="text-[9px] font-mono uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                                Estático
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-500">
                              <span>Manifiesto, legal, CIF y enlaces</span>
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] text-indigo-600 font-semibold shrink-0">
                          Fijo
                        </span>
                      </div>
                    </div>

                    {sections.length === 0 && (
                      <p className="text-xs text-gray-400 text-center py-8">
                        No hay secciones. Pulsa el botón de arriba para añadir tu primer bloque.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* AÑADIR SECCIONES */}
              {leftTab === "add_section" && (
                <SectionLibrary
                  onAddSection={handleAddSection}
                  onClose={() => setLeftTab("sections_list")}
                />
              )}

              {/* AÑADIR ELEMENTOS */}
              {leftTab === "add_element" && (
                <ElementLibrary
                  onAddElement={handleAddElement}
                  targetSectionName={getVisibleSection()?.name || selectedParentSection?.name || "Sección visible"}
                  onClose={() => setLeftTab("sections_list")}
                />
              )}


            </div>
            </>
            )}
          </aside>
        )}

        {/* ================= 3. CENTER: SIMULADOR REALISTA (PORTÁTIL 16:9 / IPHONE 19.5:9) ================= */}
        <main
          onClick={handleDeselect}
          data-lenis-prevent="true"
          className="flex-1 bg-slate-200/90 overflow-y-auto overscroll-y-contain p-4 md:p-8 flex flex-col items-center justify-start cursor-default select-none relative"
        >
          {/* Contenedor escalable con zoom */}
          <div
            style={
              zoomScale !== 1
                ? {
                    transform: `scale(${zoomScale})`,
                    transformOrigin: "top center",
                    transition: "transform 0.15s ease-out",
                  }
                : undefined
            }
            data-editor-zoom={zoomScale}
            className="w-full flex flex-col items-center justify-center my-auto relative"
          >
            {viewport === "desktop" ? (
              <RealisticLaptop
                floatingToolbar={activePageMode === "home" ? floatingSectionToolbar : null}
                previewTheme={editorPreviewTheme}
                previewLightTone={themeLightTone}
                previewDarkTone={themeDarkTone}
              >
                <div className="flex flex-col w-full min-h-full">
                  <EditorStaticHeader
                    isSelected={selectedId === "system-header"}
                    onSelect={handleSelect}
                    viewport="desktop"
                  />
                  {activePageMode === "catalog" ? (
                    <CatalogCanvasPreview
                      catalogConfig={catalogConfig}
                      sharedData={editorSharedData}
                      viewport={viewport}
                      selectedSection={selectedCatalogSection}
                      onSelectSection={setSelectedCatalogSection}
                      onUpdateCatalog={handleUpdateCatalogConfig}
                    />
                  ) : activePageMode === "brands" ? (
                    <BrandsCanvasPreview
                      brandsConfig={brandsConfig}
                      viewport={viewport}
                      selectedSection={selectedBrandsSection}
                      onSelectSection={setSelectedBrandsSection}
                      onUpdateBrands={handleUpdateBrandsConfig}
                    />
                  ) : activePageMode === "about" ? (
                    <AboutCanvasPreview
                      aboutData={aboutData}
                      viewport={viewport}
                      selectedId={selectedId}
                      selectedType={selectedType}
                      onSelect={handleSelect}
                      onSelectSection={(id) => handleSelect("section", id)}
                      onUpdateSection={handleUpdateSection}
                      onUpdateElement={handleUpdateElement}
                      onDeleteElement={handleDeleteElement}
                      onDuplicateElement={handleDuplicateElement}
                      onQuickAction={handleCanvasQuickAction}
                      onUpdateAbout={handleUpdateAboutData}
                      sharedData={editorSharedData}
                    />
                  ) : (
                    <PageRenderer
                      pageData={currentPage}
                      sharedData={editorSharedData}
                      mode="edit"
                      viewport={viewport}
                      selectedId={selectedId}
                      selectedType={selectedType}
                      onSelect={handleSelect}
                      onUpdateElement={handleUpdateElement}
                      onDeleteElement={handleDeleteElement}
                      onDuplicateElement={handleDuplicateElement}
                      onQuickAction={handleCanvasQuickAction}
                      onUpdateSection={handleUpdateSection}
                    />
                  )}
                  <EditorStaticFooter
                    isSelected={selectedId === "system-footer"}
                    onSelect={handleSelect}
                    viewport="desktop"
                  />
                </div>
              </RealisticLaptop>
            ) : viewport === "tablet" ? (
              <RealisticTablet
                floatingToolbar={activePageMode === "home" ? floatingSectionToolbar : null}
                previewTheme={editorPreviewTheme}
                previewLightTone={themeLightTone}
                previewDarkTone={themeDarkTone}
              >
                <div className="flex flex-col w-full min-h-full">
                  <EditorStaticHeader
                    isSelected={selectedId === "system-header"}
                    onSelect={handleSelect}
                    viewport="tablet"
                  />
                  {activePageMode === "catalog" ? (
                    <CatalogCanvasPreview
                      catalogConfig={catalogConfig}
                      sharedData={editorSharedData}
                      viewport={viewport}
                      selectedSection={selectedCatalogSection}
                      onSelectSection={setSelectedCatalogSection}
                      onUpdateCatalog={handleUpdateCatalogConfig}
                    />
                  ) : activePageMode === "brands" ? (
                    <BrandsCanvasPreview
                      brandsConfig={brandsConfig}
                      viewport={viewport}
                      selectedSection={selectedBrandsSection}
                      onSelectSection={setSelectedBrandsSection}
                      onUpdateBrands={handleUpdateBrandsConfig}
                    />
                  ) : activePageMode === "about" ? (
                    <AboutCanvasPreview
                      aboutData={aboutData}
                      viewport={viewport}
                      selectedId={selectedId}
                      selectedType={selectedType}
                      onSelect={handleSelect}
                      onSelectSection={(id) => handleSelect("section", id)}
                      onUpdateSection={handleUpdateSection}
                      onUpdateElement={handleUpdateElement}
                      onDeleteElement={handleDeleteElement}
                      onDuplicateElement={handleDuplicateElement}
                      onQuickAction={handleCanvasQuickAction}
                      onUpdateAbout={handleUpdateAboutData}
                      sharedData={editorSharedData}
                    />
                  ) : (
                    <PageRenderer
                      pageData={currentPage}
                      sharedData={editorSharedData}
                      mode="edit"
                      viewport={viewport}
                      selectedId={selectedId}
                      selectedType={selectedType}
                      onSelect={handleSelect}
                      onUpdateElement={handleUpdateElement}
                      onDeleteElement={handleDeleteElement}
                      onDuplicateElement={handleDuplicateElement}
                      onQuickAction={handleCanvasQuickAction}
                      onUpdateSection={handleUpdateSection}
                    />
                  )}
                  <EditorStaticFooter
                    isSelected={selectedId === "system-footer"}
                    onSelect={handleSelect}
                    viewport="tablet"
                  />
                </div>
              </RealisticTablet>
            ) : (
              <RealisticPhone
                floatingToolbar={activePageMode === "home" ? floatingSectionToolbar : null}
                previewTheme={editorPreviewTheme}
                previewLightTone={themeLightTone}
                previewDarkTone={themeDarkTone}
              >
                <div className="flex flex-col w-full min-h-full">
                  <EditorStaticHeader
                    isSelected={selectedId === "system-header"}
                    onSelect={handleSelect}
                    viewport="mobile"
                  />
                  {activePageMode === "catalog" ? (
                    <CatalogCanvasPreview
                      catalogConfig={catalogConfig}
                      sharedData={editorSharedData}
                      viewport={viewport}
                      selectedSection={selectedCatalogSection}
                      onSelectSection={setSelectedCatalogSection}
                      onUpdateCatalog={handleUpdateCatalogConfig}
                    />
                  ) : activePageMode === "brands" ? (
                    <BrandsCanvasPreview
                      brandsConfig={brandsConfig}
                      viewport={viewport}
                      selectedSection={selectedBrandsSection}
                      onSelectSection={setSelectedBrandsSection}
                      onUpdateBrands={handleUpdateBrandsConfig}
                    />
                  ) : activePageMode === "about" ? (
                    <AboutCanvasPreview
                      aboutData={aboutData}
                      viewport={viewport}
                      selectedId={selectedId}
                      selectedType={selectedType}
                      onSelect={handleSelect}
                      onSelectSection={(id) => handleSelect("section", id)}
                      onUpdateSection={handleUpdateSection}
                      onUpdateElement={handleUpdateElement}
                      onDeleteElement={handleDeleteElement}
                      onDuplicateElement={handleDuplicateElement}
                      onQuickAction={handleCanvasQuickAction}
                      onUpdateAbout={handleUpdateAboutData}
                      sharedData={editorSharedData}
                    />
                  ) : (
                    <PageRenderer
                      pageData={currentPage}
                      sharedData={editorSharedData}
                      mode="edit"
                      viewport={viewport}
                      selectedId={selectedId}
                      selectedType={selectedType}
                      onSelect={handleSelect}
                      onUpdateElement={handleUpdateElement}
                      onDeleteElement={handleDeleteElement}
                      onDuplicateElement={handleDuplicateElement}
                      onQuickAction={handleCanvasQuickAction}
                      onUpdateSection={handleUpdateSection}
                    />
                  )}
                  <EditorStaticFooter
                    isSelected={selectedId === "system-footer"}
                    onSelect={handleSelect}
                    viewport="mobile"
                  />
                </div>
              </RealisticPhone>
            )}
          </div>
        </main>

        {/* ================= 4. RIGHT PANEL: INSPECTOR FÁCIL ================= */}
        {isRightPanelOpen && (
          <aside className="w-80 bg-white border-l shrink-0 z-30 shadow-xs animate-in slide-in-from-right duration-150">
            {activePageMode === "catalog" ? (
              <CatalogInspector
                catalogConfig={catalogConfig}
                onChange={handleUpdateCatalogConfig}
                selectedSection={selectedCatalogSection}
                onSelectSection={setSelectedCatalogSection}
              />
            ) : activePageMode === "brands" ? (
              <BrandsInspector
                brandsConfig={brandsConfig}
                selectedSection={selectedBrandsSection}
                onSelectSection={setSelectedBrandsSection}
                onChange={handleUpdateBrandsConfig}
              />
            ) : (
              <Inspector
                selectedType={selectedType}
                selectedItem={selectedItem}
                onUpdate={handleInspectorUpdate}
                viewport={viewport}
                onViewportChange={setViewport}
                sharedData={editorSharedData}
                onDuplicate={() => {
                  if (selectedType === "section") handleDuplicateSection(selectedId);
                  if (selectedType === "element") handleDuplicateElement(selectedId);
                }}
                onDelete={() => {
                  if (selectedType === "section") handleDeleteSection(selectedId);
                  if (selectedType === "element") handleDeleteElement(selectedId);
                }}
                onDeselect={handleDeselect}
                onAddElement={() => handleCanvasQuickAction("add_element", selectedId, "section")}
              />
            )}
          </aside>
        )}
      </div>
      )}

      {/* Modal de Selección Inicial / On-Demand */}
      <EditorModeModal
        isOpen={showModeModal}
        currentMode={editorExperienceMode}
        onSelectMode={handleSelectExperienceMode}
        onClose={() => setShowModeModal(false)}
      />
    </div>
  </>
);
}
