"use client";

import { useState, useEffect, useRef, createContext, useContext } from "react";
import { isVeryLightColor, isColorRiskyForThemeSwitch, THEME_SWITCH_WARNING_MESSAGE, LIGHT_THEME_RESTRICTION_MESSAGE } from "@/lib/utils/colorContrast";
import { ELEMENT_TYPES, SECTION_TYPES } from "@/lib/builder/schema";
import { CATEGORY_SHAPE_OPTIONS, CATEGORY_SIZE_OPTIONS, SHAPE_OPTIONS } from "@/lib/builder/shapes";
import { designTokens } from "@/config/designSystem";
import BlackFridayProductPicker from "./BlackFridayProductPicker";
import {
  Pencil,
  Copy,
  Trash2,
  Minus,
  Sliders,
  ChevronUp,
  ChevronDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Palette,
  Layout,
  Eye,
  EyeOff,
  Monitor,
  Tablet,
  Smartphone,
  ExternalLink,
  Search,
  Sparkles,
  Code,
  Lock,
  ShieldAlert,
  Zap,
  Plus,
  Languages,
  LayoutGrid,
  Check,
  X,
  ShoppingBag,
  Image as ImageIcon,
  Upload,
  Loader2,
  RefreshCw,
  Move,
  MoveVertical,
  Maximize2,
  RotateCcw,
  Flame,
  Waves,
  Heart,
} from "lucide-react";
import { BRANDS, getLiveBrandsCache } from "@/data/brands";
import { getBrandsRealtime } from "@/services/brands";
import BrandLogo from "@/components/brand/BrandLogos";
import NoxaLogo from "@/components/brand/NoxaLogo";
import { saveCachedBrandBackgrounds, getBrandHeroImage } from "@/services/brandBackgrounds";
import { translateTextOnline } from "@/services/translations";
import { useAuth } from "@/contexts/AuthContext";
import useStoreConfig from "@/hooks/useStoreConfig";
import { isParentProjectFootprintActive } from "@/config/store.config";
import { updateAdminSettings } from "@/services/settings";
import { createAdminCategory, updateAdminCategory } from "@/services/categories";
import toast from "react-hot-toast";
import InteractiveGradientBackground from "@/components/builder/InteractiveGradientBackground";
import SvgFieldEditor from "@/components/admin/SvgFieldEditor";
import InlineSvg from "@/components/shared/InlineSvg";
import BackgroundImagePositioner from "@/components/admin/BackgroundImagePositioner";
import CarouselSettingsEditor from "@/components/admin/CarouselSettingsEditor";
import { processAndUploadBackgroundImage, deleteStorageFile, optimizeImage, readGifAsDataUrl } from "@/lib/utils/imageOptimizer";
import { getElementViewport, buildIsolatedElementUpdate } from "@/lib/builder/viewport";
import { DEFAULT_PURO_RESET_CARDS } from "@/components/builder/AntigravityBentoSection";
import TextStyleControls from "@/components/admin/TextStyleControls";
import TextGlowControls from "@/components/admin/TextGlowControls";
import TextEffectControls from "@/components/admin/TextEffectControls";

// Muestras de fotos eliminadas por petición del usuario
const SAMPLE_PHOTOS = [];

// Asistente interactivo de traducción rápida integrado en cada campo de texto
function InlineTranslator({ text }) {
  const [translations, setTranslations] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!text || typeof text !== "string" || !text.trim()) {
      setTranslations(null);
      return;
    }
    const trimmed = text.trim();
    try {
      const cached = localStorage.getItem("app_dynamic_translations");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed[trimmed]) {
          setTranslations(parsed[trimmed]);
          return;
        }
      }
    } catch (e) {}
    setTranslations(null);
  }, [text]);

  if (!text || typeof text !== "string" || !text.trim()) return null;

  const handleTranslate = async (e) => {
    e?.stopPropagation?.();
    setLoading(true);
    try {
      const result = await translateTextOnline(text.trim(), "es", ["en-US", "fr-FR"]);
      setTranslations(result);
      setIsOpen(true);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const hasTranslations = Boolean(translations?.["en-US"] || translations?.["fr-FR"]);

  return (
    <div className="mt-1.5 pt-1.5 border-t border-gray-100">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 text-[10px] font-semibold text-gray-500 hover:text-black transition-colors"
        >
          <Languages className="w-3 h-3 text-emerald-600" />
          <span>Traducción IA (EN/FR)</span>
          {hasTranslations ? (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Traducido" />
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Sin traducir" />
          )}
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={handleTranslate}
          className="text-[9px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-1 transition-colors disabled:opacity-50"
        >
          <Sparkles className={`w-2.5 h-2.5 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "..." : "Auto-traducir"}</span>
        </button>
      </div>

      {isOpen && (
        <div className="mt-1.5 space-y-1 bg-white p-2 rounded-lg border border-gray-200 text-[10px] shadow-2xs">
          <div>
            <span className="font-bold text-gray-500 flex items-center gap-1">
              <span>🇬🇧</span> EN:
            </span>
            <p className="text-gray-800 italic mt-0.5 whitespace-pre-line bg-gray-50 p-1 rounded border border-gray-100">
              {translations?.["en-US"] || "Pendiente de traducción"}
            </p>
          </div>
          <div>
            <span className="font-bold text-gray-500 flex items-center gap-1">
              <span>🇫🇷</span> FR:
            </span>
            <p className="text-gray-800 italic mt-0.5 whitespace-pre-line bg-gray-50 p-1 rounded border border-gray-100">
              {translations?.["fr-FR"] || "Pendiente de traducción"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// Componente selector de color interactivo reutilizable (paleta + hex personalizado)
const InspectorThemeContext = createContext({ isDarkTheme: false });

// Componente selector de color interactivo reutilizable (paleta + hex personalizado)
function ColorPickerInput({ label, value, onChange, palette, isTextColor, isDarkTheme: directDarkTheme }) {
  const { isDarkTheme: ctxDarkTheme } = useContext(InspectorThemeContext);
  const isDarkTheme = directDarkTheme !== undefined ? directDarkTheme : ctxDarkTheme;
  const isText = isTextColor !== undefined ? isTextColor : Boolean(label && /texto|cifra/i.test(label));

  const hex7 = (value && typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim()))
    ? (value.trim().length === 4 
        ? '#' + value.trim().slice(1).split('').map(c => c + c).join('').toLowerCase()
        : value.trim().toLowerCase())
    : "#000000";

  const handleApplyColor = (nextVal) => {
    if (!nextVal) {
      onChange("");
      return;
    }
    const cleanVal = typeof nextVal === "string" ? nextVal.trim() : nextVal;

    // Se eliminó la restricción de colores claros en tema claro: se permite cualquier color
    onChange(cleanVal);
  };

  const handleInputChange = (raw) => {
    if (!raw) {
      onChange("");
      return;
    }
    let val = raw.trim();
    if (!val.startsWith("#") && /^[0-9A-Fa-f]{3,8}$/.test(val)) {
      val = `#${val}`;
    }
    handleApplyColor(val);
  };

  const hasThemeWarning = isText && Boolean(value) && isColorRiskyForThemeSwitch(value);

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between">
          <label className="block text-[11px] font-semibold text-gray-700">{label}</label>
          {value && (
            <span className="text-[10px] font-mono text-gray-500 uppercase">{value}</span>
          )}
        </div>
      )}
      {/* Muestras rápidas de la paleta general */}
      <div className="flex flex-wrap gap-1.5">
        {palette.map((c) => (
          <button
            key={c.hex}
            type="button"
            title={c.label}
            onClick={() => handleApplyColor(c.hex)}
            className={`w-6 h-6 rounded-md border transition-transform hover:scale-110 shrink-0 ${
              value?.toLowerCase() === c.hex.toLowerCase()
                ? "ring-2 ring-black ring-offset-1 scale-105"
                : "border-gray-300"
            }`}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>
      {/* Selector nativo y código hex */}
      <div className="flex items-center gap-2 pt-0.5">
        <input
          type="color"
          value={hex7}
          onChange={(e) => handleApplyColor(e.target.value)}
          className="w-7 h-7 rounded border p-0.5 cursor-pointer bg-white shrink-0"
        />
        <input
          type="text"
          value={value || ""}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="#000000"
          className="flex-1 border rounded-md px-2 py-1 text-xs font-mono bg-white uppercase text-gray-800"
        />
      </div>
      {/* Aviso claro bajo el selector de color de texto */}
      {hasThemeWarning && (
        <div className="flex items-start gap-1.5 p-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] leading-snug mt-1">
          <span className="shrink-0 text-amber-600 dark:text-amber-400 font-bold">⚠️</span>
          <span>{THEME_SWITCH_WARNING_MESSAGE}</span>
        </div>
      )}
    </div>
  );
}

export default function Inspector({
  selectedType,
  selectedItem,
  onUpdate,
  onDuplicate,
  onDelete,
  onDeselect,
  viewport = "desktop",
  onViewportChange = () => {},
  sharedData = {},
  onAddElement,
}) {
  const { user } = useAuth();
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const [isUpdatingFootprint, setIsUpdatingFootprint] = useState(false);
  const [editorBrands, setEditorBrands] = useState(() => {
    const live = getLiveBrandsCache();
    return Array.isArray(live) && live.length > 0 ? live : BRANDS;
  });

  useEffect(() => {
    const unsub = getBrandsRealtime((brands) => {
      if (Array.isArray(brands) && brands.length > 0) {
        setEditorBrands(brands);
      }
    });
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, []);

  const handleToggleFootprint = async () => {
    try {
      setIsUpdatingFootprint(true);
      const nextVal = !showFootprint;
      await updateAdminSettings({ showParentProjectFootprint: nextVal }, user);
      toast.success(
        nextVal
          ? 'Huella de proyecto superior ("· BY NOXA") activada'
          : 'Huella de proyecto superior desactivada (modo PURO RESET 100% independiente)'
      );
    } catch (e) {
      toast.error('Error al actualizar la huella de proyecto');
    } finally {
      setIsUpdatingFootprint(false);
    }
  };
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advancedTab, setAdvancedTab] = useState("layout"); // 'layout' | 'visibility'
  const isMob = viewport === "mobile";
  const isTablet = viewport === "tablet";
  const isDesktop = viewport === "desktop";
  const [selectedTypoDevice, setSelectedTypoDevice] = useState(null);
  const [textColorThemeTab, setTextColorThemeTab] = useState(null);
  const activeDeviceTypography = selectedTypoDevice || (isMob ? "mobile" : isTablet ? "tablet" : "desktop");
  const activeDevicePosition = isMob ? "mobile" : isTablet ? "tablet" : "desktop";
  const [isUploadingBg, setIsUploadingBg] = useState(false);
  const bgFileInputRef = useRef(null);
  const bgImageInputRef = useRef(null);
  const bgGifInputRef = useRef(null);
  const elementImageInputRef = useRef(null);
  const bentoCardImageInputRef = useRef(null);
  const catInlineImageInputRef = useRef(null);
  const sectionImageInputRef = useRef(null);
  const [isOptimizingElementImg, setIsOptimizingElementImg] = useState(false);
  const [activeBentoCardIdx, setActiveBentoCardIdx] = useState(null);

  // Estado para gestión y creación rápida de categorías en Modo Pro
  const [showAddCatInline, setShowAddCatInline] = useState(false);
  const [editingCatInlineItem, setEditingCatInlineItem] = useState(null);
  const [newCatName, setNewCatName] = useState("");
  const [newCatSlug, setNewCatSlug] = useState("");
  const [newCatImage, setNewCatImage] = useState("");
  const [saveToStoreGlobal, setSaveToStoreGlobal] = useState(true);
  const [isSubmittingCat, setIsSubmittingCat] = useState(false);

  // Listener para llevar directamente al campo de texto pulsado en el canvas (ej. Bento Grid)
  useEffect(() => {
    const handleFocusField = (e) => {
      const { fieldId } = e.detail || {};
      if (!fieldId) return;

      setTimeout(() => {
        const el = document.getElementById(fieldId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.focus();
          el.classList.add("ring-2", "ring-emerald-500", "bg-emerald-50/70");
          setTimeout(() => {
            el.classList.remove("ring-2", "ring-emerald-500", "bg-emerald-50/70");
          }, 2000);
        }
      }, 150);
    };

    window.addEventListener("focus-inspector-field", handleFocusField);
    return () => window.removeEventListener("focus-inspector-field", handleFocusField);
  }, []);

  const palette = designTokens.palette;
  // El Inspector no recibe la sección padre: se asume fondo claro solo para el color mostrado por defecto.
  const isSectionBgDark = Boolean(sharedData?.isSectionBgDark);

  // Calculos canónicos de visibilidad por dispositivo para Secciones
  const isSectionHidden =
    selectedItem &&
    ((selectedItem.visibility?.desktop === false && selectedItem.visibility?.tablet === false && selectedItem.visibility?.mobile === false) ||
      selectedItem.visibility?.active === false ||
      (selectedItem.responsive?.hideOnDesktop === true && selectedItem.responsive?.hideOnTablet === true && selectedItem.responsive?.hideOnMobile === true) ||
      (selectedItem.viewports?.desktop?.hidden === true && selectedItem.viewports?.tablet?.hidden === true && selectedItem.viewports?.mobile?.hidden === true));

  const sectionShowDesktop =
    selectedItem &&
    !isSectionHidden &&
    selectedItem.visibility?.desktop !== false &&
    selectedItem.responsive?.hideOnDesktop !== true &&
    selectedItem.viewports?.desktop?.hidden !== true;

  const sectionShowTablet =
    selectedItem &&
    !isSectionHidden &&
    selectedItem.visibility?.tablet !== false &&
    selectedItem.responsive?.hideOnTablet !== true &&
    selectedItem.viewports?.tablet?.hidden !== true;

  const sectionShowMobile =
    selectedItem &&
    !isSectionHidden &&
    selectedItem.visibility?.mobile !== false &&
    selectedItem.responsive?.hideOnMobile !== true &&
    selectedItem.viewports?.mobile?.hidden !== true;

  const handleToggleSectionDevice = (device) => {
    let nextDesktop = sectionShowDesktop;
    let nextTablet = sectionShowTablet;
    let nextMobile = sectionShowMobile;

    if (device === "desktop") {
      nextDesktop = !sectionShowDesktop;
    } else if (device === "tablet") {
      nextTablet = !sectionShowTablet;
    } else if (device === "mobile") {
      nextMobile = !sectionShowMobile;
    }

    // Regla canónica: Si quito las 3 selecciones, se asume que he presionado el botón ocultar
    const allDisabled = !nextDesktop && !nextTablet && !nextMobile;

    onUpdate({
      visibility: {
        ...(selectedItem.visibility || {}),
        desktop: nextDesktop,
        tablet: nextTablet,
        mobile: nextMobile,
        active: !allDisabled,
      },
      responsive: {
        ...(selectedItem.responsive || {}),
        hideOnDesktop: !nextDesktop,
        hideOnTablet: !nextTablet,
        hideOnMobile: !nextMobile,
      },
      viewports: {
        ...(selectedItem.viewports || {}),
        desktop: { ...(selectedItem.viewports?.desktop || {}), hidden: !nextDesktop },
        tablet: { ...(selectedItem.viewports?.tablet || {}), hidden: !nextTablet },
        mobile: { ...(selectedItem.viewports?.mobile || {}), hidden: !nextMobile },
      },
    });
  };

  // Calculos canónicos de visibilidad por dispositivo para Elementos
  const isElementHidden =
    selectedItem &&
    (selectedItem.visibility?.active === false ||
      (selectedItem.responsive?.hideOnDesktop === true && selectedItem.responsive?.hideOnTablet === true && selectedItem.responsive?.hideOnMobile === true) ||
      (selectedItem.viewports?.desktop?.hidden === true && selectedItem.viewports?.tablet?.hidden === true && selectedItem.viewports?.mobile?.hidden === true));

  const elementShowDesktop =
    selectedItem && !isElementHidden && selectedItem.responsive?.hideOnDesktop !== true && selectedItem.viewports?.desktop?.hidden !== true;

  const elementShowTablet =
    selectedItem && !isElementHidden && selectedItem.responsive?.hideOnTablet !== true && selectedItem.viewports?.tablet?.hidden !== true;

  const elementShowMobile =
    selectedItem && !isElementHidden && selectedItem.responsive?.hideOnMobile !== true && selectedItem.viewports?.mobile?.hidden !== true;

  const handleToggleElementDevice = (device) => {
    let nextDesktop = elementShowDesktop;
    let nextTablet = elementShowTablet;
    let nextMobile = elementShowMobile;

    if (device === "desktop") {
      nextDesktop = !elementShowDesktop;
    } else if (device === "tablet") {
      nextTablet = !elementShowTablet;
    } else if (device === "mobile") {
      nextMobile = !elementShowMobile;
    }

    const allDisabled = !nextDesktop && !nextTablet && !nextMobile;

    onUpdate({
      visibility: {
        ...(selectedItem.visibility || {}),
        active: !allDisabled,
        desktop: nextDesktop,
        tablet: nextTablet,
        mobile: nextMobile,
      },
      responsive: {
        ...(selectedItem.responsive || {}),
        hideOnDesktop: !nextDesktop,
        hideOnTablet: !nextTablet,
        hideOnMobile: !nextMobile,
      },
      viewports: {
        ...(selectedItem.viewports || {}),
        desktop: { ...(selectedItem.viewports?.desktop || {}), hidden: !nextDesktop },
        tablet: { ...(selectedItem.viewports?.tablet || {}), hidden: !nextTablet },
        mobile: { ...(selectedItem.viewports?.mobile || {}), hidden: !nextMobile },
      },
    });
  };

  if (!selectedItem || !selectedType) {
    return (
      <div className="p-6 text-center text-gray-400 space-y-5 select-none">
        <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto text-gray-600">
          <Pencil className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-sm font-bold text-gray-800">Editor Visual</h4>
          <p className="text-xs text-gray-500 mt-1">
            Haz clic en cualquier título, botón, foto o sección en la pantalla central para cambiarlo al instante.
          </p>
        </div>

      </div>
    );
  }

  // ================= 0. BLOQUE ESTÁTICO DE SISTEMA: CABECERA (HEADER) =================
  if (selectedType === "system_header" || selectedItem?.type === "system_header" || selectedItem?.id === "system-header") {
    return (
      <div className="flex flex-col h-full bg-white text-xs text-gray-800">
        <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
              Bloque Estático • Ineditable
            </span>
            <h3 className="font-bold text-gray-900 text-sm mt-1">
              Cabecera (Header)
            </h3>
          </div>
          <div className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700">
            <Lock className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs space-y-2 text-indigo-950">
            <div className="flex items-center gap-2 font-bold text-indigo-900">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>Cabecera Global del Sistema</span>
            </div>
            <p className="text-[11px] text-indigo-900/80 leading-relaxed">
              La cabecera de la tienda se mantiene visible y fija en todas las páginas (Inicio, Catálogo, Marcas, Sobre Nosotros) para garantizar una navegación uniforme, fluida e intuitiva.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider block">
              Componentes del Bloque
            </label>
            <div className="space-y-1.5 text-xs text-gray-600">
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Logotipo de Marca</span>
                <span className="text-[10px] font-mono text-gray-500">{showFootprint ? "Puro Reset / Noxa" : "Puro Reset"}</span>
              </div>
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Navegación Principal</span>
                <span className="text-[10px] font-mono text-gray-500">Inicio, Catálogo, Marcas, Contacto</span>
              </div>
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Herramientas Globales</span>
                <span className="text-[10px] font-mono text-gray-500">Buscador, Moneda, Tema Oscuro/Claro</span>
              </div>
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Cajón de Carrito</span>
                <span className="text-[10px] font-mono text-gray-500">Slide-over interactivo con badge</span>
              </div>
            </div>
          </div>

          {/* Control Rápido: Huella de Proyecto Superior */}
          <div className="p-3.5 bg-neutral-900 text-white rounded-xl space-y-2.5 shadow-sm border border-neutral-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF5E00]" />
                <span className="font-bold text-xs text-white">Huella "BY NOXA"</span>
              </div>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                showFootprint
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                  : "bg-neutral-800 text-neutral-400 border-neutral-700"
              }`}>
                {showFootprint ? "Activa" : "Oculta"}
              </span>
            </div>
            <p className="text-[11px] text-neutral-300 leading-snug">
              {showFootprint
                ? "La huella '· BY NOXA' se muestra en el menú móvil, portadas y pie de página."
                : "La tienda opera como 'PURO RESET' de forma 100% independiente."}
            </p>
            <button
              type="button"
              disabled={isUpdatingFootprint}
              onClick={handleToggleFootprint}
              className={`w-full py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                showFootprint
                  ? "bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700"
                  : "bg-[#FF5E00] hover:bg-[#e05300] text-white shadow-sm"
              }`}
            >
              {isUpdatingFootprint ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : showFootprint ? (
                <span>Desactivar Huella de Proyecto</span>
              ) : (
                <span>Activar Huella de Proyecto</span>
              )}
            </button>
          </div>

          <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
            <p className="text-[11px] text-gray-600">
              Para cambiar el nombre comercial de la tienda, monedas admitidas o logotipo, puedes acceder al panel de Ajustes Generales.
            </p>
            <a
              href="/es-ES/admin/settings"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              <span>Ir a Ajustes Generales</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ================= 0. BLOQUE ESTÁTICO DE SISTEMA: PIE DE PÁGINA (FOOTER) =================
  if (selectedType === "system_footer" || selectedItem?.type === "system_footer" || selectedItem?.id === "system-footer") {
    return (
      <div className="flex flex-col h-full bg-white text-xs text-gray-800">
        <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
              Bloque Estático • Ineditable
            </span>
            <h3 className="font-bold text-gray-900 text-sm mt-1">
              Pie de Página (Footer)
            </h3>
          </div>
          <div className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700">
            <Lock className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs space-y-2 text-indigo-950">
            <div className="flex items-center gap-2 font-bold text-indigo-900">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>Pie de Página Global del Sistema</span>
            </div>
            <p className="text-[11px] text-indigo-900/80 leading-relaxed">
              El pie de página contiene los elementos de confianza, cumplimiento legal europeo y español (RGPD, LOPD, LSSI-CE), datos fiscales y enlaces de navegación secundaria.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider block">
              Contenido Legal y de Marca
            </label>
            <div className="space-y-1.5 text-xs text-gray-600">
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Manifiesto de Marca</span>
                <span className="text-[10px] font-mono text-gray-500">Ticker continuo 60 FPS</span>
              </div>
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Enlaces Normativos</span>
                <span className="text-[10px] font-mono text-gray-500">Aviso legal, Privacidad, Cookies</span>
              </div>
              <div className="p-2.5 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="font-medium text-gray-800">Datos Fiscales y CIF</span>
                <span className="text-[10px] font-mono text-gray-500">Por establecer</span>
              </div>
            </div>
          </div>

          <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
            <p className="text-[11px] text-gray-600">
              Los datos fiscales, dirección y políticas se configuran centralizadamente en la sección de Ajustes de la tienda.
            </p>
            <a
              href="/es-ES/admin/settings"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              <span>Ir a Ajustes de Tienda</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ================= 0.1 INSPECTOR EXCLUSIVO: DISEÑO DEL SEPARADOR ENTRE SECCIONES =================
  if (selectedType === "divider" || selectedItem?.isDividerSelected) {
    const currentDivider = selectedItem.divider || selectedItem.style?.divider || { type: "none" };
    const currentType = currentDivider.type || "none";
    const upperName = selectedItem.name || selectedItem.type || "Sección superior";
    const lowerName = selectedItem.nextSection?.name || selectedItem.nextSection?.type || "Sección inferior";

    const updateDivider = (patch) => {
      const nextDivider = {
        ...currentDivider,
        ...patch,
      };
      delete nextDivider.graphicColor;
      delete nextDivider.blurUpperColor;
      delete nextDivider.blurLowerColor;

      onUpdate({
        divider: nextDivider,
        style: {
          ...(selectedItem.style || {}),
          divider: nextDivider,
        },
      });
    };

    const isGraphic = ["waves", "zigzag", "curve", "slant", "triangle"].includes(currentType);

    return (
      <div className="flex flex-col h-full bg-white text-xs text-gray-800">
        {/* Cabecera del Inspector de Separador */}
        <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 inline-block">
              Diseño del Separador
            </span>
            <h3 className="font-bold text-gray-900 text-sm mt-1 truncate">
              Separación entre Secciones
            </h3>
          </div>
          {onDeselect && (
            <button
              type="button"
              onClick={onDeselect}
              title="Cerrar panel de separador"
              className="w-7 h-7 rounded-lg hover:bg-gray-200 flex items-center justify-center text-gray-500 hover:text-gray-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-4 space-y-5 overflow-y-auto flex-1">
          {/* Tarjeta de contexto con nombres de secciones conectadas */}
          <div className="p-3 bg-gradient-to-br from-indigo-50/70 to-blue-50/50 border border-indigo-100 rounded-xl space-y-2 text-indigo-950">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-900">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Conexión visual entre bloques</span>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-gray-700 bg-white/80 p-2 rounded-lg border border-indigo-100/60 shadow-2xs">
              <span className="truncate flex-1 font-semibold text-gray-900" title={upperName}>{upperName}</span>
              <span className="text-indigo-400 font-bold shrink-0">➔</span>
              <span className="truncate flex-1 font-semibold text-gray-900" title={lowerName}>{lowerName}</span>
            </div>
            <p className="text-[11px] text-indigo-900/80 leading-relaxed">
              Elige cómo se unen estas dos secciones en tu tienda: difuminado suave con desenfoque, un borde grueso o un diseño vectorial gráfico.
            </p>
          </div>

          {/* Selector principal de los 4 tipos de separador */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider block">
              Tipo de Transición
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "none", label: "Ninguno", desc: "Corte limpio plano", icon: "✖️" },
                { id: "blur", label: "Difuminado", desc: "Fundido y desenfoque", icon: "🌫️" },
                { id: "line", label: "Borde Grueso", desc: "Línea separadora", icon: "➖" },
                { id: "waves", label: "Diseño Gráfico", desc: "Olas, zigzag, curvas", icon: "〰️" },
              ].map((opt) => {
                const isActive = opt.id === "none"
                  ? currentType === "none"
                  : opt.id === "waves"
                  ? isGraphic
                  : currentType === opt.id;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (opt.id === "none") {
                        updateDivider({ type: "none" });
                      } else if (opt.id === "blur") {
                        updateDivider({
                          type: "blur",
                          blurHeight: currentDivider.blurHeight || 56,
                          blurIntensity: currentDivider.blurIntensity || "harmonic",
                        });
                      } else if (opt.id === "line") {
                        updateDivider({
                          type: "line",
                          lineThickness: currentDivider.lineThickness || 4,
                          lineWidth: currentDivider.lineWidth || "full",
                          linePaddingY: currentDivider.linePaddingY ?? 12,
                        });
                      } else if (opt.id === "waves") {
                        updateDivider({
                          type: isGraphic ? currentType : "waves",
                          graphicHeight: currentDivider.graphicHeight || 48,
                          flip: currentDivider.flip || false,
                        });
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                      isActive
                        ? "bg-neutral-900 text-white border-neutral-900 shadow-sm ring-1 ring-neutral-900"
                        : "bg-white text-gray-800 hover:bg-gray-50 border-gray-200 shadow-2xs"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="text-base">{opt.icon}</span>
                      {isActive && <Check className="w-3.5 h-3.5 text-white" />}
                    </div>
                    <div>
                      <p className={`text-xs font-bold ${isActive ? "text-white" : "text-gray-900"}`}>
                        {opt.label}
                      </p>
                      <p className={`text-[10px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-500"}`}>
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ================= 1. OPCIONES EXCLUSIVAS DE DIFUMINADO ================= */}
          {currentType === "blur" && (
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-4 animate-in fade-in-50 duration-150">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="font-bold text-gray-800 flex items-center gap-1.5">
                  <span>🌫️</span>
                  <span>Ajustes del Difuminado</span>
                </span>
                <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border text-gray-700">
                  {currentDivider.blurHeight || 56}px
                </span>
              </div>

              {/* Altura del Difuminado */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-gray-700">
                    Altura de la Transición
                  </label>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {currentDivider.blurHeight || 56}px
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[36, 56, 80, 110].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => updateDivider({ blurHeight: h })}
                      className={`py-1.5 text-[11px] font-bold rounded-lg border transition-all ${
                        (currentDivider.blurHeight || 56) === h
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      {h}px
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min="24"
                  max="160"
                  step="4"
                  value={currentDivider.blurHeight || 56}
                  onChange={(e) => updateDivider({ blurHeight: parseInt(e.target.value, 10) })}
                  className="w-full accent-neutral-900 cursor-pointer"
                />
              </div>

              {/* Intensidad del Desenfoque */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">
                  Intensidad del Desenfoque (Blur)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "subtle", label: "Sutil", desc: "Suave" },
                    { id: "harmonic", label: "Armónico", desc: "Equilibrado" },
                    { id: "strong", label: "Marcado", desc: "Profundo" },
                  ].map((inte) => (
                    <button
                      key={inte.id}
                      type="button"
                      onClick={() => updateDivider({ blurIntensity: inte.id })}
                      className={`p-2 rounded-lg border text-center transition-all ${
                        (currentDivider.blurIntensity || "harmonic") === inte.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-bold shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <p className="text-[11px] font-bold">{inte.label}</p>
                      <p className={`text-[9px] mt-0.5 ${
                        (currentDivider.blurIntensity || "harmonic") === inte.id ? "text-gray-300" : "text-gray-400"
                      }`}>
                        {inte.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Información de fusión directa de fondos */}
              <div className="pt-2 border-t border-gray-200">
                <div className="p-2.5 bg-white rounded-lg border border-gray-200 text-[11px] text-gray-600 space-y-1">
                  <p className="font-bold text-gray-800 flex items-center justify-between">
                    <span>Fusión directa entre fondos</span>
                    <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-bold uppercase">
                      Sin máscaras
                    </span>
                  </p>
                  <p className="text-[10px] text-gray-500 leading-relaxed">
                    El degradado funde exclusivamente el fondo de la sección superior con el de la inferior sin capas grises intermedias.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. OPCIONES EXCLUSIVAS DE BORDE GRUESO / LÍNEA ================= */}
          {currentType === "line" && (
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-4 animate-in fade-in-50 duration-150">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="font-bold text-gray-800 flex items-center gap-1.5">
                  <span>➖</span>
                  <span>Ajustes del Borde Separador</span>
                </span>
                <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border text-gray-700">
                  {currentDivider.lineThickness || 4}px
                </span>
              </div>

              {/* Grosor de la línea */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">
                  Grosor de la Línea
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 6].map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => updateDivider({ lineThickness: th })}
                      className={`py-1.5 text-[11px] font-bold rounded-lg border transition-all ${
                        (currentDivider.lineThickness || 4) === th
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      {th}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Anchura y estilo */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">
                  Anchura del Borde
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: "full", label: "Completa", desc: "100%" },
                    { id: "contained", label: "Contenida", desc: "Centrada" },
                    { id: "fade_edges", label: "Difuminada", desc: "Bordes fade" },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => updateDivider({ lineWidth: w.id })}
                      className={`p-2 rounded-lg border text-center transition-all ${
                        (currentDivider.lineWidth || "full") === w.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-bold shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <p className="text-[11px] font-bold">{w.label}</p>
                      <p className={`text-[9px] mt-0.5 ${
                        (currentDivider.lineWidth || "full") === w.id ? "text-gray-300" : "text-gray-400"
                      }`}>
                        {w.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Espaciado vertical del borde */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">
                  Margen Vertical
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[0, 8, 16, 24].map((pad) => (
                    <button
                      key={pad}
                      type="button"
                      onClick={() => updateDivider({ linePaddingY: pad })}
                      className={`py-1.5 text-[11px] font-bold rounded-lg border transition-all ${
                        (currentDivider.linePaddingY ?? 12) === pad
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      {pad}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Color del borde */}
              <div className="pt-2 border-t border-gray-200">
                <ColorPickerInput
                  label="Color del Borde"
                  value={currentDivider.lineColor || "#e5e7eb"}
                  onChange={(c) => updateDivider({ lineColor: c })}
                  palette={palette}
                />
              </div>
            </div>
          )}

          {/* ================= 3. OPCIONES EXCLUSIVAS DE DISEÑO GRÁFICO ================= */}
          {isGraphic && (
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-4 animate-in fade-in-50 duration-150">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="font-bold text-gray-800 flex items-center gap-1.5">
                  <span>〰️</span>
                  <span>Forma del Diseño Gráfico</span>
                </span>
                <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border text-gray-700">
                  {currentType}
                </span>
              </div>

              {/* Formas SVG vectoriales */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">
                  Silueta Vectorial
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { id: "waves", label: "Olas", icon: "🌊" },
                    { id: "zigzag", label: "Zigzag", icon: "⚡" },
                    { id: "curve", label: "Curva", icon: "⌒" },
                    { id: "slant", label: "Corte", icon: "╱" },
                    { id: "triangle", label: "Pico", icon: "▲" },
                  ].map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => updateDivider({ type: sh.id })}
                      className={`p-2 rounded-lg border text-center transition-all ${
                        currentType === sh.id
                          ? "bg-neutral-900 text-white border-neutral-900 font-bold shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <span className="text-sm block mb-0.5">{sh.icon}</span>
                      <span className="text-[10px] font-semibold block">{sh.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Altura del Gráfico */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-gray-700">
                    Altura del Gráfico
                  </label>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {currentDivider.graphicHeight || 48}px
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[28, 48, 72, 96].map((gh) => (
                    <button
                      key={gh}
                      type="button"
                      onClick={() => updateDivider({ graphicHeight: gh })}
                      className={`py-1.5 text-[11px] font-bold rounded-lg border transition-all ${
                        (currentDivider.graphicHeight || 48) === gh
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      {gh}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Invertir orientación */}
              <div className="pt-2 border-t border-gray-200 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-800">Invertir Orientación</p>
                  <p className="text-[10px] text-gray-500">Gira la silueta 180°</p>
                </div>
                <button
                  type="button"
                  onClick={() => updateDivider({ flip: !currentDivider.flip })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                    currentDivider.flip
                      ? "bg-neutral-900 text-white border-neutral-900"
                      : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{currentDivider.flip ? "Invertido" : "Normal"}</span>
                </button>
              </div>

              {/* Información de fusión directa de fondos */}
              <div className="pt-2 border-t border-gray-200">
                <div className="p-2.5 bg-white rounded-lg border border-gray-200 text-[11px] text-gray-600 space-y-1">
                  <p className="font-bold text-gray-800 flex items-center justify-between">
                    <span>Recorte directo sin máscaras</span>
                    <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-bold uppercase">
                      100% puro
                    </span>
                  </p>
                  <p className="text-[10px] text-gray-500 leading-relaxed">
                    La silueta se corta limpiamente entre el fondo de ambas secciones sin añadir capas ni tintes artificiales.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Botón para restablecer o quitar separador */}
          {currentType !== "none" && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => updateDivider({ type: "none" })}
                className="w-full py-2.5 px-3 border border-red-200 bg-red-50/50 hover:bg-red-50 text-red-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                <span>Quitar separador (Corte limpio)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ================= 0.2 INSPECTOR REDUCIDO: ELEMENTO COMPLEJO DE CÓDIGO (TIPO B) =================
  const isComplexElement =
    selectedType === "complex" ||
    (selectedType === "element" && (selectedItem?.type === "complex" || selectedItem?.category === "complex"));

  if (isComplexElement) {
    const complexTitle = selectedItem.name || selectedItem.content?.title || selectedItem.complexType || "Elemento Complejo";
    const complexTypeId = selectedItem.complexType || selectedItem.metadata?.complexType || "código";
    const isJaguarPawEl = complexTypeId === "jaguar_paw" || selectedItem.complexType === "jaguar_paw";
    const isBlackFridayEl = complexTypeId === "black_friday" || selectedItem.complexType === "black_friday";

    return (
      <div className="flex flex-col h-full bg-white text-xs text-gray-800">
        {/* Cabecera del Inspector Reducido */}
        <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300 flex items-center gap-1 w-max">
              <Code className="w-3 h-3 text-emerald-600" />
              <span>ELEMENTO COMPLEJO</span>
            </span>
            <h3 className="font-bold text-gray-900 text-sm mt-1 truncate max-w-[200px]">
              {complexTitle}
            </h3>
            <p className="text-[10px] font-mono text-gray-400 mt-0.5 truncate">
              ID: {selectedItem.id}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Duplicar"
              onClick={onDuplicate}
              className="p-1.5 hover:bg-gray-200 rounded text-gray-600 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Eliminar"
              onClick={onDelete}
              className="p-1.5 hover:bg-red-50 text-red-500 rounded transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Cerrar Inspector"
              onClick={onDeselect}
              className="p-1.5 hover:bg-gray-200 rounded text-gray-400 hover:text-black transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Cuerpo del Inspector Reducido */}
        <div className="p-4 space-y-5 overflow-y-auto flex-1">
          {/* Tarjeta explicativa de caja negra */}
          <div className="p-3.5 bg-neutral-950 text-white rounded-xl space-y-2 border border-emerald-500/30 shadow-sm">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Componente Programado</span>
            </div>
            <p className="text-[11px] text-neutral-300 leading-relaxed">
              Componente programado. Su contenido y comportamiento se gestionan mediante código.
            </p>
            <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-[10px] font-mono text-neutral-400">
              <span>Tipo registrado:</span>
              <span className="text-emerald-400 font-semibold">{complexTypeId}</span>
            </div>
          </div>

          {isBlackFridayEl && (
            <BlackFridayProductPicker
              allProducts={sharedData?.allProducts || []}
              isLoadingProducts={Boolean(sharedData?.isLoadingProducts)}
              selectedProductIds={selectedItem.metadata?.productIds || []}
              onChange={(nextIds) =>
                onUpdate({
                  metadata: { ...(selectedItem.metadata || {}), productIds: nextIds },
                })
              }
            />
          )}

          {/* Ajustes Exclusivos para Huella Jaguar Interactiva: Texto y Color de Destello */}
          {isJaguarPawEl && (
            <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-3.5">
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Configuración del Bloque</span>
                </label>
                <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                  Ineditable Interno
                </span>
              </div>

              {/* 1. Texto Acompañante */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-700 block">Texto Acompañante:</label>
                <input
                  type="text"
                  value={selectedItem.metadata?.text ?? selectedItem.content?.text ?? selectedItem.content?.title ?? "PURO RESET // DEPREDADOR"}
                  onChange={(e) => onUpdate({
                    content: { ...(selectedItem.content || {}), text: e.target.value, title: e.target.value },
                    metadata: { ...(selectedItem.metadata || {}), text: e.target.value },
                  })}
                  placeholder="Ej: PURO RESET // DEPREDADOR"
                  className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black font-semibold"
                />
                <InlineTranslator text={selectedItem.metadata?.text ?? selectedItem.content?.text} />
              </div>

              {/* 2. Color del Destello Interactivo */}
              <div className="space-y-2 pt-2 border-t border-gray-200/80">
                <label className="text-[11px] font-semibold text-gray-700 block flex items-center justify-between">
                  <span>Color del Destello Interactivo:</span>
                  <span className="font-mono text-[10px] text-gray-500 font-bold uppercase">
                    {selectedItem.metadata?.flashColor || "#FF5E00"}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={selectedItem.metadata?.flashColor || "#FF5E00"}
                    onChange={(e) => onUpdate({
                      metadata: { ...(selectedItem.metadata || {}), flashColor: e.target.value },
                      style: { ...(selectedItem.style || {}), flashColor: e.target.value },
                    })}
                    className="w-9 h-9 rounded-lg border border-gray-300 p-0.5 cursor-pointer bg-white"
                  />
                  <input
                    type="text"
                    value={selectedItem.metadata?.flashColor || "#FF5E00"}
                    onChange={(e) => onUpdate({
                      metadata: { ...(selectedItem.metadata || {}), flashColor: e.target.value },
                      style: { ...(selectedItem.style || {}), flashColor: e.target.value },
                    })}
                    placeholder="#FF5E00"
                    className="flex-1 border rounded-lg p-2 text-xs font-mono uppercase bg-white text-gray-900 focus:ring-1 focus:ring-black"
                  />
                </div>
                {/* Paleta rápida de alta energía */}
                <div className="flex items-center gap-1.5 pt-1">
                  {["#FF5E00", "#FF003C", "#00F0FF", "#00FF66", "#FFE600", "#9D00FF", "#FFFFFF"].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => onUpdate({
                        metadata: { ...(selectedItem.metadata || {}), flashColor: col },
                        style: { ...(selectedItem.style || {}), flashColor: col },
                      })}
                      className="w-5 h-5 rounded-full border border-gray-300 hover:scale-110 transition-transform cursor-pointer"
                      style={{ backgroundColor: col }}
                      title={col}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Controles Exclusivos: Visibilidad por Dispositivo */}
          <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-gray-200/80 pb-2">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-gray-700" />
                <span>Visibilidad por Dispositivo</span>
              </label>
              <span className="text-[10px] font-medium text-gray-500">
                {isMob ? "Móvil activo" : isTablet ? "Tablet activa" : "PC activa"}
              </span>
            </div>

            <div className="space-y-2">
              {/* Escritorio / PC */}
              <button
                type="button"
                onClick={() => handleToggleElementDevice("desktop")}
                className={`w-full flex items-center justify-between p-2.5 border rounded-lg transition-colors text-left ${
                  elementShowDesktop
                    ? "bg-slate-50 border-slate-500 font-semibold text-gray-900"
                    : "bg-white border-gray-200 text-gray-400 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-gray-600" />
                  <span className="text-xs">Escritorio / PC</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-gray-500">
                    {elementShowDesktop ? "Visible" : "Oculto"}
                  </span>
                  <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                    elementShowDesktop ? "bg-black text-white border-black font-bold" : "border-gray-300 bg-white"
                  }`}>
                    {elementShowDesktop ? "✓" : ""}
                  </span>
                </div>
              </button>

              {/* Tablet */}
              <button
                type="button"
                onClick={() => handleToggleElementDevice("tablet")}
                className={`w-full flex items-center justify-between p-2.5 border rounded-lg transition-colors text-left ${
                  elementShowTablet
                    ? "bg-slate-50 border-slate-500 font-semibold text-gray-900"
                    : "bg-white border-gray-200 text-gray-400 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Tablet className="w-4 h-4 text-gray-600" />
                  <span className="text-xs">Tablet</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-gray-500">
                    {elementShowTablet ? "Visible" : "Oculto"}
                  </span>
                  <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                    elementShowTablet ? "bg-black text-white border-black font-bold" : "border-gray-300 bg-white"
                  }`}>
                    {elementShowTablet ? "✓" : ""}
                  </span>
                </div>
              </button>

              {/* Móvil */}
              <button
                type="button"
                onClick={() => handleToggleElementDevice("mobile")}
                className={`w-full flex items-center justify-between p-2.5 border rounded-lg transition-colors text-left ${
                  elementShowMobile
                    ? "bg-slate-50 border-slate-500 font-semibold text-gray-900"
                    : "bg-white border-gray-200 text-gray-400 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-gray-600" />
                  <span className="text-xs">Móvil</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-gray-500">
                    {elementShowMobile ? "Visible" : "Oculto"}
                  </span>
                  <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                    elementShowMobile ? "bg-black text-white border-black font-bold" : "border-gray-300 bg-white"
                  }`}>
                    {elementShowMobile ? "✓" : ""}
                  </span>
                </div>
              </button>
            </div>

            {!elementShowDesktop && !elementShowTablet && !elementShowMobile && (
              <p className="text-[10px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200 flex items-center gap-1.5 mt-2">
                <EyeOff className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span>Al desmarcar todos, el elemento permanece completamente inactivo en la web.</span>
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isComplexSection = Boolean(
    selectedItem?.isComplex ||
    selectedItem?.antigravityLocked ||
    selectedItem?.type === "interactive-complex" ||
    selectedItem?.type === SECTION_TYPES.INTERACTIVE_COMPLEX ||
    selectedItem?.type === "black_friday" ||
    selectedItem?.type === SECTION_TYPES.BLACK_FRIDAY ||
    selectedItem?.variant === "black-friday" ||
    selectedItem?.id === "sec_black_friday_canonical" ||
    selectedItem?.metadata?.complexType === "black_friday"
  );

  const isJaguarPawSec = Boolean(
    selectedItem?.variant === "jaguar-paw" ||
    selectedItem?.variant === "jaguar_paw" ||
    selectedItem?.id === "sec_jaguar_paw_canonical" ||
    selectedItem?.complexType === "jaguar_paw"
  );

  const isBlackFridaySec = Boolean(
    selectedItem?.type === "black_friday" ||
    selectedItem?.type === SECTION_TYPES.BLACK_FRIDAY ||
    selectedItem?.variant === "black-friday" ||
    selectedItem?.id === "sec_black_friday_canonical" ||
    selectedItem?.complexType === "black_friday" ||
    selectedItem?.metadata?.complexType === "black_friday"
  );

  const isDarkTheme = Boolean(sharedData?.isDarkTheme);

  return (
    <InspectorThemeContext.Provider value={{ isDarkTheme }}>
    <div className="flex flex-col h-full bg-white text-xs text-gray-800">
      
      {/* Header amigable con iconos SVG */}
      <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
            {isComplexSection ? "Bloque Protegido" : selectedType === "section" ? "Sección" : selectedType === "element" ? "Elemento" : "Contenedor"}
          </span>
          <h3 className="font-bold text-gray-900 text-sm mt-1 truncate max-w-[200px]">
            {selectedItem.name || selectedItem.content?.text || selectedItem.type}
          </h3>
        </div>

        <div className="flex items-center gap-1">
          {!isComplexSection && (
            <>
              <button
                type="button"
                title="Duplicar"
                onClick={onDuplicate}
                className="p-1.5 hover:bg-gray-200 rounded text-gray-600 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Eliminar"
                onClick={onDelete}
                className="p-1.5 hover:bg-red-50 text-red-600 rounded transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {isComplexSection && (
            <span className="p-1 text-emerald-600 flex items-center gap-1" title="Sección Protegida Especial">
              <Lock className="w-3.5 h-3.5" />
            </span>
          )}
          <button
            type="button"
            title="Deseleccionar"
            onClick={onDeselect}
            className="p-1.5 hover:bg-gray-200 text-gray-400 rounded transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CUERPO DEL INSPECTOR */}
      <div className="p-4 space-y-5 overflow-y-auto flex-1 max-h-[calc(100vh-220px)]">

        {/* ================= 1. EDICIÓN BÁSICA Y VISUAL (CONFORMES A DESIGN.MD) ================= */}

        {/* 1.A. SECCIÓN INTERACTIVA COMPLEJA (INTERACTIVE COMPLEX) */}
        {selectedType === "section" && isComplexSection && (
          <div className="space-y-5">
            {/* Header del Bloque Especializado */}
            <div className="p-3.5 bg-neutral-950 text-white rounded-xl space-y-2 border border-emerald-500/30 shadow-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>INTERACTIVE COMPLEX</span>
                </div>
                <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-500/30">
                  {selectedItem.variant || "ESPECIALIZADO"}
                </span>
              </div>
              <p className="text-[11px] text-neutral-300 leading-relaxed font-light">
                Componente de experiencia visual especializada con <strong>física, motion y dirección artística protegida</strong>. Su composición y estilo visual se gestionan de forma nativa desde Antigravity.
              </p>
            </div>

            {/* 1. Visibilidad Directa: ON / OFF */}
            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-gray-600" />
                  <span>Visibilidad en la Tienda</span>
                </label>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  selectedItem.enabled !== false && selectedItem.visible !== false && !isSectionHidden
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}>
                  {selectedItem.enabled !== false && selectedItem.visible !== false && !isSectionHidden ? "ON" : "OFF"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const currentActive = selectedItem.enabled !== false && selectedItem.visible !== false && !isSectionHidden;
                  const nextState = !currentActive;
                  onUpdate({
                    enabled: nextState,
                    visible: nextState,
                    visibility: { ...(selectedItem.visibility || {}), active: nextState, desktop: nextState, mobile: nextState },
                    responsive: { ...(selectedItem.responsive || {}), hideOnDesktop: !nextState, hideOnMobile: !nextState }
                  });
                }}
                className={`w-full py-2 px-3 text-xs font-bold rounded-lg border transition-all flex items-center justify-center gap-2 ${
                  selectedItem.enabled !== false && selectedItem.visible !== false && !isSectionHidden
                    ? "bg-neutral-900 text-white border-neutral-900 shadow-xs"
                    : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100"
                }`}
              >
                {selectedItem.enabled !== false && selectedItem.visible !== false && !isSectionHidden ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Visible (Pulsar para ocultar)</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                    <span>Oculta (Pulsar para mostrar)</span>
                  </>
                )}
              </button>
            </div>

            {/* 2. Contenido Editable (Sin alterar la presentación) */}
            {isBlackFridaySec ? (
              <div className="space-y-4 pt-2 border-t border-gray-200">
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-gray-800 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-gray-600" />
                      <span>Visibilidad por Dispositivo</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleSectionDevice("desktop")}
                      className={`p-2 rounded-lg border text-[11px] font-semibold flex flex-col items-center gap-1 transition-colors ${
                        sectionShowDesktop
                          ? "bg-black text-white border-black"
                          : "bg-white text-gray-400 border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>PC</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSectionDevice("tablet")}
                      className={`p-2 rounded-lg border text-[11px] font-semibold flex flex-col items-center gap-1 transition-colors ${
                        sectionShowTablet
                          ? "bg-black text-white border-black"
                          : "bg-white text-gray-400 border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <Tablet className="w-3.5 h-3.5" />
                      <span>Tablet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSectionDevice("mobile")}
                      className={`p-2 rounded-lg border text-[11px] font-semibold flex flex-col items-center gap-1 transition-colors ${
                        sectionShowMobile
                          ? "bg-black text-white border-black"
                          : "bg-white text-gray-400 border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Móvil</span>
                    </button>
                  </div>
                </div>

                <BlackFridayProductPicker
                  allProducts={sharedData?.allProducts || []}
                  isLoadingProducts={Boolean(sharedData?.isLoadingProducts)}
                  selectedProductIds={selectedItem.metadata?.productIds || []}
                  onChange={(nextIds) =>
                    onUpdate({
                      metadata: { ...(selectedItem.metadata || {}), productIds: nextIds },
                    })
                  }
                />

                <div className="p-3.5 bg-slate-900 text-white rounded-xl border border-slate-700 text-xs space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Bloque Complejo Ineditable Internamente</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Esta sección Black Friday está protegida para preservar su diseño editorial y microinteracciones. Puedes activarla, reordenarla, duplicarla o controlar su visibilidad en PC, Tablet y Móvil.
                  </p>
                </div>
              </div>
            ) : isJaguarPawSec ? (
              <div className="space-y-4 pt-2 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                    <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Ajustes Permitidos</span>
                  </label>
                  <span className="text-[10px] text-emerald-700 font-mono font-bold bg-emerald-100 px-2 py-0.5 rounded-full">
                    Ineditable Interno
                  </span>
                </div>

                {/* Botón directo para añadir elementos como textos o imágenes por encima de la garra */}
                {onAddElement && (
                  <button
                    type="button"
                    onClick={onAddElement}
                    className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Añadir Elemento a esta Sección (Texto, Imagen...)</span>
                  </button>
                )}

                {/* 1. Texto Acompañante */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-gray-700 block">Texto Acompañante:</label>
                  <input
                    type="text"
                    value={selectedItem.metadata?.text ?? selectedItem.content?.text ?? selectedItem.content?.title ?? "PURO RESET // DEPREDADOR"}
                    onChange={(e) => onUpdate({
                      content: { ...(selectedItem.content || {}), text: e.target.value, title: e.target.value },
                      metadata: { ...(selectedItem.metadata || {}), text: e.target.value },
                    })}
                    placeholder="Ej: PURO RESET // DEPREDADOR"
                    className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black font-semibold"
                  />
                  <InlineTranslator text={selectedItem.metadata?.text ?? selectedItem.content?.text} />
                </div>

                {/* 2. Color del Destello Interactivo */}
                <div className="space-y-2 pt-2 border-t border-gray-200/80">
                  <label className="text-[11px] font-semibold text-gray-700 block flex items-center justify-between">
                    <span>Color del Destello Interactivo:</span>
                    <span className="font-mono text-[10px] text-gray-500 font-bold uppercase">
                      {selectedItem.metadata?.flashColor || "#FF5E00"}
                    </span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selectedItem.metadata?.flashColor || "#FF5E00"}
                      onChange={(e) => onUpdate({
                        metadata: { ...(selectedItem.metadata || {}), flashColor: e.target.value },
                        style: { ...(selectedItem.style || {}), flashColor: e.target.value },
                      })}
                      className="w-9 h-9 rounded-lg border border-gray-300 p-0.5 cursor-pointer bg-white"
                    />
                    <input
                      type="text"
                      value={selectedItem.metadata?.flashColor || "#FF5E00"}
                      onChange={(e) => onUpdate({
                        metadata: { ...(selectedItem.metadata || {}), flashColor: e.target.value },
                        style: { ...(selectedItem.style || {}), flashColor: e.target.value },
                      })}
                      placeholder="#FF5E00"
                      className="flex-1 border rounded-lg p-2 text-xs font-mono uppercase bg-white text-gray-900 focus:ring-1 focus:ring-black"
                    />
                  </div>
                  {/* Paleta rápida de alta energía */}
                  <div className="flex items-center gap-1.5 pt-1">
                    {["#FF5E00", "#FF003C", "#00F0FF", "#00FF66", "#FFE600", "#9D00FF", "#FFFFFF"].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => onUpdate({
                          metadata: { ...(selectedItem.metadata || {}), flashColor: col },
                          style: { ...(selectedItem.style || {}), flashColor: col },
                        })}
                        className="w-5 h-5 rounded-full border border-gray-300 hover:scale-110 transition-transform cursor-pointer"
                        style={{ backgroundColor: col }}
                        title={col}
                      />
                    ))}
                  </div>
                </div>

                {/* Nota de Blindaje Arquitectónico */}
                <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-neutral-600 text-[11px] space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-neutral-800">
                    <Lock className="w-3.5 h-3.5 text-neutral-600" />
                    <span>Dirección Artística Protegida</span>
                  </div>
                  <p className="leading-relaxed">
                    La geometría de la huella, garras, física de partículas y cálculo del haz reactivo están blindados por código. Desde el editor únicamente se permite personalizar el texto y el color del destello.
                  </p>
                </div>
              </div>
            ) : (
            <div className="space-y-3.5 pt-2 border-t border-gray-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Contenido del Bloque</span>
                </label>
                <span className="text-[10px] text-gray-400 font-mono">Presentación Fija</span>
              </div>

              {/* Eyebrow */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-700 block">Etiqueta Superior (Eyebrow):</label>
                <input
                  type="text"
                  value={selectedItem.content?.eyebrow ?? selectedItem.eyebrow ?? ""}
                  onChange={(e) => onUpdate({ 
                    eyebrow: e.target.value,
                    content: { ...(selectedItem.content || {}), eyebrow: e.target.value }
                  })}
                  placeholder="Ej: ARQUITECTURA & MATERIA"
                  className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black"
                />
                <InlineTranslator text={selectedItem.content?.eyebrow ?? selectedItem.eyebrow} />
              </div>

              {/* Título Principal */}
              <div className="space-y-1">
                <SvgFieldEditor
                  label="Título Principal"
                  text={selectedItem.content?.title ?? selectedItem.title ?? ""}
                  svg={selectedItem.content?.svg ?? selectedItem.svg ?? ""}
                  svgHeight={selectedItem.content?.svgHeight || selectedItem.svgHeight || "48px"}
                  svgColorMode={selectedItem.content?.svgColorMode || selectedItem.svgColorMode || "original"}
                  isMultiline={true}
                  placeholder="Titular de la experiencia"
                  onChangeText={(val) => onUpdate({ 
                    title: val,
                    content: { ...(selectedItem.content || {}), title: val }
                  })}
                  onChangeSvg={(val) => onUpdate({ 
                    svg: val,
                    content: { ...(selectedItem.content || {}), svg: val }
                  })}
                  onChangeSvgHeight={(val) => onUpdate({ 
                    svgHeight: val,
                    content: { ...(selectedItem.content || {}), svgHeight: val }
                  })}
                  onChangeSvgColorMode={(val) => onUpdate({ 
                    svgColorMode: val,
                    content: { ...(selectedItem.content || {}), svgColorMode: val }
                  })}
                />
              </div>

              {/* Párrafo Descriptivo */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-700 block">Descripción / Subtítulo:</label>
                <textarea
                  rows={3}
                  value={selectedItem.content?.description ?? selectedItem.description ?? selectedItem.subtitle ?? ""}
                  onChange={(e) => onUpdate({ 
                    description: e.target.value,
                    subtitle: e.target.value,
                    content: { ...(selectedItem.content || {}), description: e.target.value }
                  })}
                  placeholder="Narrativa o descripción explicativa"
                  className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black"
                />
                <InlineTranslator text={selectedItem.content?.description ?? selectedItem.description ?? selectedItem.subtitle} />
              </div>

              {/* CTA Botón */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <label className="text-[11px] font-semibold text-gray-700 block">Llamada a la Acción (CTA):</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-gray-500 block mb-0.5">Texto del Botón:</label>
                    <input
                      type="text"
                      value={selectedItem.content?.ctaText ?? selectedItem.ctaText ?? ""}
                      onChange={(e) => onUpdate({ 
                        ctaText: e.target.value,
                        content: { ...(selectedItem.content || {}), ctaText: e.target.value }
                      })}
                      placeholder="Ej: Descubrir Colección"
                      className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-500 block mb-0.5">Enlace de Destino:</label>
                    <input
                      type="text"
                      value={selectedItem.content?.ctaLink ?? selectedItem.ctaLink ?? ""}
                      onChange={(e) => onUpdate({ 
                        ctaLink: e.target.value,
                        content: { ...(selectedItem.content || {}), ctaLink: e.target.value }
                      })}
                      placeholder="Ej: /categories"
                      className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 font-mono focus:ring-1 focus:ring-black"
                    />
                  </div>
                </div>
                <InlineTranslator text={selectedItem.content?.ctaText ?? selectedItem.ctaText} />
              </div>

              {/* Tarjetas de Hardware / Bento del Bloque */}
              {(!selectedItem.variant || selectedItem.variant === "experience-orbit") && (
                <div className="space-y-3 pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-gray-800 uppercase tracking-wide flex items-center gap-1.5">
                      <LayoutGrid className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tarjetas Hardware Bento (3)</span>
                    </label>
                  </div>
                  
                  {((selectedItem.content?.cards && selectedItem.content.cards.length > 0)
                    ? selectedItem.content.cards
                    : [
                        { telemetry: "01 / SENSORIAL", title: "Tacto y Gravedad", description: "Acabados calibrados para ofrecer resistencia háptica y suavidad sin fricción en cada contacto." },
                        { telemetry: "02 / PUREZA", title: "Fibras Orgánicas", description: "Tejidos certificados de alto gramaje con trazabilidad total desde el origen hasta la prenda final." },
                        { telemetry: "03 / GARANTÍA", title: "Manufactura Cero Defecto", description: "Inspección minuciosa por artesanos dedicados. Respaldado por política de reposición vitalicia." }
                      ]
                  ).map((card, cIdx) => (
                    <div key={cIdx} className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-mono text-emerald-700 font-semibold">
                        <span>{card.telemetry || `0${cIdx + 1} / FEATURE`}</span>
                      </div>
                      <input
                        type="text"
                        value={card.title || ""}
                        onChange={(e) => {
                          const base = (selectedItem.content?.cards && selectedItem.content.cards.length > 0)
                            ? [...selectedItem.content.cards]
                            : [
                                { telemetry: "01 / SENSORIAL", title: "Tacto y Gravedad", description: "Acabados calibrados para ofrecer resistencia háptica y suavidad sin fricción en cada contacto." },
                                { telemetry: "02 / PUREZA", title: "Fibras Orgánicas", description: "Tejidos certificados de alto gramaje con trazabilidad total desde el origen hasta la prenda final." },
                                { telemetry: "03 / GARANTÍA", title: "Manufactura Cero Defecto", description: "Inspección minuciosa por artesanos dedicados. Respaldado por política de reposición vitalicia." }
                              ];
                          base[cIdx] = { ...base[cIdx], title: e.target.value };
                          onUpdate({ content: { ...(selectedItem.content || {}), cards: base } });
                        }}
                        placeholder="Título de la tarjeta"
                        className="w-full border rounded p-1.5 text-xs bg-white text-gray-900 font-medium"
                      />
                      <textarea
                        rows={2}
                        value={card.description || ""}
                        onChange={(e) => {
                          const base = (selectedItem.content?.cards && selectedItem.content.cards.length > 0)
                            ? [...selectedItem.content.cards]
                            : [
                                { telemetry: "01 / SENSORIAL", title: "Tacto y Gravedad", description: "Acabados calibrados para ofrecer resistencia háptica y suavidad sin fricción en cada contacto." },
                                { telemetry: "02 / PUREZA", title: "Fibras Orgánicas", description: "Tejidos certificados de alto gramaje con trazabilidad total desde el origen hasta la prenda final." },
                                { telemetry: "03 / GARANTÍA", title: "Manufactura Cero Defecto", description: "Inspección minuciosa por artesanos dedicados. Respaldado por política de reposición vitalicia." }
                              ];
                          base[cIdx] = { ...base[cIdx], description: e.target.value };
                          onUpdate({ content: { ...(selectedItem.content || {}), cards: base } });
                        }}
                        placeholder="Descripción"
                        className="w-full border rounded p-1.5 text-[11px] bg-white text-gray-700"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Nota de Blindaje Arquitectónico */}
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-neutral-600 text-[11px] space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-neutral-800">
                  <Lock className="w-3.5 h-3.5 text-neutral-600" />
                  <span>Dirección Artística Protegida</span>
                </div>
                <p className="leading-relaxed">
                  Para modificar la composición, el fondo interactivo, las animaciones o la disposición de este bloque, indícalo directamente en el chat de Antigravity.
                </p>
              </div>
            </div>
            )}
          </div>
        )}

        {/* 1.B2. SECCIÓN CARRUSEL DE MARCAS DINÁMICO */}
        {selectedType === "section" && (selectedItem.type === SECTION_TYPES.BRAND_MARQUEE || selectedItem.type === "brand_marquee" || selectedItem.id === "sec_brand_marquee_canonical") && (
          <div className="space-y-4">
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2 text-amber-950">
              <div className="flex items-center gap-2 font-bold text-amber-900 text-xs">
                <Zap className="w-4 h-4 text-amber-600" />
                <span>Carrusel de Marcas (Marquee Fluido 60 FPS)</span>
              </div>
              <p className="text-[11px] text-amber-900/80 leading-relaxed">
                Rotación continua con pausas interactivas y colores identificativos de cada firma. Puedes editar los textos de la cabecera directamente aquí o haciendo clic sobre ellos en el lienzo.
              </p>
            </div>

            {/* Configuración de Textos del Carrusel */}
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5">
              <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5 text-blue-600" />
                <span>Textos del Carrusel</span>
              </h4>

              {/* Subtítulo / Badge superior */}
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Subtítulo / Etiqueta Superior (Badge)
                </label>
                <input
                  type="text"
                  value={selectedItem.content?.badge ?? "COLECCIONES OFICIALES // 7 TITANES"}
                  onChange={(e) => onUpdate({
                    content: {
                      ...(selectedItem.content || {}),
                      badge: e.target.value,
                    },
                  })}
                  placeholder="COLECCIONES OFICIALES // 7 TITANES"
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black"
                />
              </div>

              {/* Título Principal */}
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Título Principal
                </label>
                <input
                  type="text"
                  value={selectedItem.content?.title ?? "Streetwear & Deporte Global"}
                  onChange={(e) => onUpdate({
                    content: {
                      ...(selectedItem.content || {}),
                      title: e.target.value,
                    },
                  })}
                  placeholder="Streetwear & Deporte Global"
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black font-semibold"
                />
              </div>

              {/* Píldora / Texto descriptivo */}
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Píldora / Texto de Ayuda
                </label>
                <input
                  type="text"
                  value={selectedItem.content?.pill ?? "Deslizable • Toca o arrastra para explorar"}
                  onChange={(e) => onUpdate({
                    content: {
                      ...(selectedItem.content || {}),
                      pill: e.target.value,
                    },
                  })}
                  placeholder="Deslizable • Toca o arrastra para explorar"
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black"
                />
              </div>

              {/* Texto del Enlace / Botón */}
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Texto del Enlace a Marcas
                </label>
                <input
                  type="text"
                  value={selectedItem.content?.linkText ?? "Ver todas las marcas"}
                  onChange={(e) => onUpdate({
                    content: {
                      ...(selectedItem.content || {}),
                      linkText: e.target.value,
                    },
                  })}
                  placeholder="Ver todas las marcas"
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black"
                />
              </div>
            </div>

            {/* Configuración de Firmas del Carrusel: Colores, Brillo Neón y Logos */}
            <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5">
              <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#FF5E00]" />
                <span>Firmas del Carrusel: Brillo Neón y Reposo</span>
              </h4>
              <p className="text-[11px] text-gray-500">
                Elige el color en reposo (por defecto todas grises menos NOXA) y el tono del brillo al tocar o hover de cada firma.
              </p>

              <div className="space-y-3">
                {editorBrands.map((brand) => {
                  const brandOv = selectedItem.content?.brandColors?.[brand.slug] || selectedItem.content?.brandColors?.[brand.id] || {};
                  const restColor = brandOv.carouselColor || brand.carouselColor || (brand.slug === "noxa" ? "#FF5E00" : "#9ca3af");
                  const glowColor = brandOv.glowColor || brand.glowColor || "#FF5E00";
                  const customLogo = brandOv.logoCarrusel !== undefined ? brandOv.logoCarrusel : (brand.logoCarrusel || "");

                  const handleUpdateBrandMarquee = (field, val) => {
                    const currentColors = selectedItem.content?.brandColors || {};
                    const currentBrand = currentColors[brand.slug] || {};
                    const updated = {
                      ...currentColors,
                      [brand.slug]: {
                        ...currentBrand,
                        [field]: val,
                      },
                    };
                    onUpdate({
                      content: {
                        ...(selectedItem.content || {}),
                        brandColors: updated,
                      },
                    });
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent("brand_colors_updated", { detail: updated }));
                    }
                  };

                  return (
                    <div key={brand.slug} className="p-3 bg-white rounded-xl border border-gray-200 shadow-2xs space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div 
                            className="w-8 h-7 rounded-lg bg-neutral-900 flex items-center justify-center p-1"
                            style={{ boxShadow: `0 0 8px ${glowColor}40` }}
                          >
                            <BrandLogo 
                              slug={brand.slug} 
                              name={brand.name}
                              logoCarrusel={customLogo}
                              className="max-h-full max-w-full object-contain" 
                              colorMode="currentColor" 
                              color={glowColor}
                              style={{ color: glowColor }} 
                            />
                          </div>
                          <div>
                            <span className="text-xs font-bold text-gray-900 block">{brand.name}</span>
                            <span className="text-[10px] text-gray-400 font-mono">/{brand.slug}</span>
                          </div>
                        </div>
                      </div>

                      {/* Color Reposo */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-600 block uppercase tracking-wider">
                          Color en Reposo:
                        </label>
                        <div className="flex items-center gap-1.5">
                          {["#9ca3af", "#ffffff", "#111111", "#FF5E00", "#0088FF", "#E11D48"].map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => handleUpdateBrandMarquee("carouselColor", c)}
                              className={`w-4 h-4 rounded-full border ${restColor.toLowerCase() === c.toLowerCase() ? "scale-125 border-black shadow-xs" : "border-gray-300"}`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                          <input
                            type="color"
                            value={restColor.startsWith("#") ? restColor : "#9ca3af"}
                            onChange={(e) => handleUpdateBrandMarquee("carouselColor", e.target.value)}
                            className="w-5 h-5 rounded p-0 border border-gray-300 cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-gray-500 ml-auto">{restColor}</span>
                        </div>
                      </div>

                      {/* Color Brillo Neón */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-[#FF5E00] block uppercase tracking-wider">
                          Tono de Brillo Neón:
                        </label>
                        <div className="flex items-center gap-1.5">
                          {["#FF5E00", "#FF5500", "#0088FF", "#EF4444", "#E11D48", "#10B981", "#8B5CF6"].map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => handleUpdateBrandMarquee("glowColor", c)}
                              className={`w-4 h-4 rounded-full border ${glowColor.toLowerCase() === c.toLowerCase() ? "scale-125 border-black ring-1 ring-[#FF5E00]" : "border-gray-300"}`}
                              style={{ backgroundColor: c, boxShadow: `0 0 4px ${c}50` }}
                            />
                          ))}
                          <input
                            type="color"
                            value={glowColor.startsWith("#") ? glowColor : "#FF5E00"}
                            onChange={(e) => handleUpdateBrandMarquee("glowColor", e.target.value)}
                            className="w-5 h-5 rounded p-0 border border-gray-300 cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-gray-500 ml-auto">{glowColor}</span>
                        </div>
                      </div>

                      {/* Logo Carrusel */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-600 block uppercase tracking-wider">
                          Logocarrusel (URL o Subir):
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="url"
                            placeholder="URL..."
                            value={customLogo}
                            onChange={(e) => handleUpdateBrandMarquee("logoCarrusel", e.target.value)}
                            className="flex-1 p-1.5 text-[11px] border rounded bg-gray-50 font-mono"
                          />
                          <label className="p-1.5 bg-gray-100 hover:bg-gray-200 border rounded cursor-pointer text-gray-700">
                            <Upload className="w-3 h-3" />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const opt = await optimizeImage(file, { maxWidth: 600, maxHeight: 300, quality: 0.9, folder: "brands", user });
                                  handleUpdateBrandMarquee("logoCarrusel", opt.url || opt.dataUrl);
                                } catch (err) {}
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 1.B3. SECCIÓN ESCAPARATE DE MARCAS OFICIALES (7 TITANES) */}
        {selectedType === "section" && (selectedItem.type === SECTION_TYPES.BRANDS || selectedItem.type === "brands" || selectedItem.id === "sec_brands_canonical") && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* Header explicativo */}
            <div className="p-3.5 bg-orange-50/80 border border-orange-200 rounded-xl space-y-1 text-orange-950">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-orange-900 text-xs">
                  <Flame className="w-4 h-4 text-[#FF5E00]" />
                  <span>Escaparate de Marcas Oficiales (7 Firmas)</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FF5E00] text-white">
                  7 Titanes
                </span>
              </div>
              <p className="text-[11px] text-orange-900/80 leading-relaxed">
                Mural editorial interactivo con las 7 firmas globales de culto (Nike, Adidas, Puma, Converse, Lacoste, Under Armour y NOXA).
              </p>
              <div className="pt-1">
                <a
                  href="/admin/brands"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5E00] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Gestionar Catálogo de Marcas (/admin/brands)</span>
                </a>
              </div>
            </div>

            {/* Titular y subtítulos */}
            <div className="space-y-3 p-3.5 bg-gray-50/80 rounded-xl border border-gray-200">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-700 block">Etiqueta Superior (Badge):</label>
                <input
                  type="text"
                  value={selectedItem.style?.badge || selectedItem.badge || (showFootprint ? "7 TITANES GLOBALES // PURO RESET · BY NOXA" : "7 TITANES GLOBALES // PURO RESET")}
                  onChange={(e) => onUpdate({
                    badge: e.target.value,
                    style: { ...(selectedItem.style || {}), badge: e.target.value }
                  })}
                  className="w-full text-xs px-3 py-2 border rounded-lg bg-white"
                />
                <InlineTranslator text={selectedItem.style?.badge || selectedItem.badge || ""} />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-700 block">Titular Principal:</label>
                <input
                  type="text"
                  value={selectedItem.style?.title || selectedItem.title || "MARCAS DE CULTO"}
                  onChange={(e) => onUpdate({
                    title: e.target.value,
                    style: { ...(selectedItem.style || {}), title: e.target.value }
                  })}
                  className="w-full text-xs font-bold px-3 py-2 border rounded-lg bg-white"
                />
                <InlineTranslator text={selectedItem.style?.title || selectedItem.title || ""} />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-gray-700 block">Subtítulo Descriptivo:</label>
                <textarea
                  rows={3}
                  value={selectedItem.style?.subtitle || selectedItem.subtitle || ""}
                  onChange={(e) => onUpdate({
                    subtitle: e.target.value,
                    style: { ...(selectedItem.style || {}), subtitle: e.target.value }
                  })}
                  className="w-full text-xs px-3 py-2 border rounded-lg bg-white"
                />
                <InlineTranslator text={selectedItem.style?.subtitle || selectedItem.subtitle || ""} />
              </div>
            </div>

            {/* Gestión Centralizada de Fondos de las Marcas (/admin/brands) */}
            <div className="p-3.5 bg-gray-50/90 rounded-xl border border-gray-200 space-y-3">
              <div className="flex items-center justify-between pb-1.5 border-b border-gray-200">
                <span className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#FF5E00]" />
                  <span>Fondos de las Marcas (Centralizado)</span>
                </span>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                Para mantener la máxima coherencia y evitar discrepancias entre la portada y la sección de marcas, las imágenes de fondo se gestionan exclusivamente desde el panel oficial de <strong>Marcas (/admin/brands)</strong>.
              </p>
              <a
                href="/admin/brands"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#FF5E00]" />
                <span>Gestionar Fondos en /admin/brands</span>
              </a>
            </div>
          </div>
        )}

        {/* 1.B. SECCIÓN BENTO GRID ESTANDARIZADA */}
        {selectedType === "section" && (selectedItem.type === SECTION_TYPES.BENTO_GRID || selectedItem.type === "bento_grid") && (
          <div className="space-y-5">
            {/* Cabecera Bento */}
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs uppercase tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Bento Grid Editorial (Double-Bezel)</span>
              </div>
              <p className="text-[11px] text-emerald-950 font-light leading-relaxed">
                Estructura double-bezel con transiciones automáticas en cascada (Scroll-Reveal) y botones táctiles responsive.
              </p>
            </div>

            {/* Opciones de Carrusel para Bento Grid (Solo visible en Móvil) */}
            {isMob && (
              <CarouselSettingsEditor
                carouselConfig={selectedItem.style?.carousel || selectedItem.carousel || {}}
                title="Opciones de Carrusel Móvil (Bento Grid)"
                subtitle="Controla las flechas, el avance automático y el deslizamiento en versión móvil (en ordenador se muestra como cuadrícula Bento de bloques colocados)."
                onChange={(newConfig) => {
                  onUpdate({
                    style: {
                      ...(selectedItem.style || {}),
                      carousel: newConfig,
                    },
                    carousel: newConfig,
                  });
                }}
              />
            )}

            {/* Título y Subtítulo de la sección */}
            <div className="space-y-4">
              <label className="text-xs font-bold text-gray-900 block uppercase tracking-wide">Cabecera de la Sección</label>

              {/* 1. Etiqueta Superior (Eyebrow) */}
              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">Etiqueta Superior (Eyebrow Badge):</label>
                <input
                  id="bento-field-eyebrow"
                  type="text"
                  value={selectedItem.eyebrow ?? "Nuestra Historia • De Noxa a Puro Reset"}
                  onChange={(e) => onUpdate({ eyebrow: e.target.value })}
                  placeholder="Nuestra Historia • De Noxa a Puro Reset"
                  className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black transition-all"
                />
                <InlineTranslator text={selectedItem.eyebrow} />
                <div className="pt-1">
                  <ColorPickerInput
                    label="Color de la Etiqueta"
                    value={selectedItem.eyebrowColor || selectedItem.style?.eyebrowColor || ""}
                    palette={palette}
                    onChange={(col) => onUpdate({
                      eyebrowColor: col,
                      style: { ...(selectedItem.style || {}), eyebrowColor: col }
                    })}
                  />
                </div>
              </div>

              {/* 2. Título de la Sección */}
              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2">
                <SvgFieldEditor
                  id="bento-field-title"
                  label="Título de la Sección"
                  text={selectedItem.title || ""}
                  svg={selectedItem.svg || ""}
                  svgHeight={selectedItem.svgHeight || "48px"}
                  svgColorMode={selectedItem.svgColorMode || "original"}
                  isMultiline={true}
                  placeholder="Resetear armarios sin vaciar bolsillos."
                  onChangeText={(val) => onUpdate({ title: val })}
                  onChangeSvg={(val) => onUpdate({ svg: val })}
                  onChangeSvgHeight={(val) => onUpdate({ svgHeight: val })}
                  onChangeSvgColorMode={(val) => onUpdate({ svgColorMode: val })}
                />
                <div className="pt-1">
                  <ColorPickerInput
                    label="Color del Texto del Título"
                    value={selectedItem.titleColor || selectedItem.style?.titleColor || ""}
                    palette={palette}
                    onChange={(col) => onUpdate({
                      titleColor: col,
                      style: { ...(selectedItem.style || {}), titleColor: col }
                    })}
                  />
                </div>
              </div>

              {/* 3. Subtítulo de la Sección */}
              <div className="p-3 bg-white border border-gray-200 rounded-xl space-y-2">
                <label className="text-[11px] font-semibold text-gray-700 block">Subtítulo:</label>
                <textarea
                  id="bento-field-subtitle"
                  rows={2}
                  value={selectedItem.subtitle || ""}
                  onChange={(e) => onUpdate({ subtitle: e.target.value })}
                  placeholder="Descripción de la filosofía..."
                  className="w-full border rounded-lg p-2 text-xs bg-white text-gray-900 focus:ring-1 focus:ring-black transition-all"
                />
                <InlineTranslator text={selectedItem.subtitle} />
                <div className="pt-1">
                  <ColorPickerInput
                    label="Color del Texto del Subtítulo"
                    value={selectedItem.subtitleColor || selectedItem.style?.subtitleColor || ""}
                    palette={palette}
                    onChange={(col) => onUpdate({
                      subtitleColor: col,
                      style: { ...(selectedItem.style || {}), subtitleColor: col }
                    })}
                  />
                </div>
              </div>
            </div>

            {/* Ajustes de Transición Scroll-Reveal */}
            <div className="p-3 bg-gray-50 border rounded-xl space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    Transición Scroll-Reveal (GSAP)
                  </span>
                  <span className="text-[10px] text-gray-500 block">Aparición limpia en cascada al hacer scroll</span>
                </div>
                <input
                  type="checkbox"
                  checked={selectedItem.scrollReveal?.enabled !== false}
                  onChange={(e) => onUpdate({
                    scrollReveal: {
                      ...(selectedItem.scrollReveal || {}),
                      enabled: e.target.checked
                    }
                  })}
                  className="h-4 w-4 rounded text-black cursor-pointer"
                />
              </label>

              {selectedItem.scrollReveal?.enabled !== false && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200">
                  <div>
                    <label className="text-[10px] text-gray-600 block mb-0.5 font-semibold">Retardo (Stagger):</label>
                    <select
                      value={selectedItem.scrollReveal?.stagger ?? 0.15}
                      onChange={(e) => onUpdate({
                        scrollReveal: {
                          ...(selectedItem.scrollReveal || {}),
                          stagger: Number(e.target.value)
                        }
                      })}
                      className="w-full border rounded p-1 text-xs bg-white"
                    >
                      <option value="0.10">Rápido (0.10s)</option>
                      <option value="0.15">Equilibrado (0.15s)</option>
                      <option value="0.25">Suave (0.25s)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-600 block mb-0.5 font-semibold">Duración:</label>
                    <select
                      value={selectedItem.scrollReveal?.duration ?? 1.2}
                      onChange={(e) => onUpdate({
                        scrollReveal: {
                          ...(selectedItem.scrollReveal || {}),
                          duration: Number(e.target.value)
                        }
                      })}
                      className="w-full border rounded p-1 text-xs bg-white"
                    >
                      <option value="0.8">0.8 segundos</option>
                      <option value="1.2">1.2 segundos</option>
                      <option value="1.6">1.6 segundos</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Tarjetas Bento y Botones Táctiles */}
            {(() => {
              const bentoCards = (selectedItem.cards && selectedItem.cards.length > 0)
                ? selectedItem.cards
                : DEFAULT_PURO_RESET_CARDS;

              const updateBentoCard = (cIdx, updates) => {
                const newCards = [...bentoCards];
                newCards[cIdx] = { ...newCards[cIdx], ...updates };
                onUpdate({ cards: newCards });
              };

              return (
                <div className="space-y-3 pt-2 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                      Tarjetas Bento ({bentoCards.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const newCards = [...bentoCards];
                        newCards.push({
                          id: `card_${Date.now().toString(36)}`,
                          colSpan: 4,
                          icon: "sparkles",
                          eyebrow: `0${newCards.length + 1} • NUEVO BLOQUE`,
                          title: "Nueva Característica",
                          description: "Explicación breve del valor o detalle de ingeniería.",
                          style: "light",
                          button: { enabled: true, text: "Ver más", url: "/categories" }
                        });
                        onUpdate({ cards: newCards });
                      }}
                      className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Añadir Tarjeta</span>
                    </button>
                  </div>

                  {/* Lista de tarjetas */}
                  <div className="space-y-3">
                    {bentoCards.map((card, cIdx) => (
                      <div key={card.id || cIdx} className="p-3 bg-neutral-50 border rounded-xl space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b pb-1.5">
                          <span className="font-bold text-neutral-800">
                            Tarjeta {cIdx + 1} ({card.colSpan || 4} cols)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const newCards = bentoCards.filter((_, idx) => idx !== cIdx);
                              onUpdate({ cards: newCards });
                            }}
                            className="text-red-500 hover:text-red-700 p-0.5"
                            title="Eliminar tarjeta"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {/* 1. Eyebrow de la tarjeta */}
                          <div className="p-2 bg-white border border-gray-200/80 rounded-lg space-y-1.5">
                            <label className="text-[10px] text-gray-600 font-semibold block">Etiqueta Superior (Eyebrow):</label>
                            <input
                              id={`bento-card-${cIdx}-eyebrow`}
                              type="text"
                              value={card.eyebrow || ""}
                              onChange={(e) => updateBentoCard(cIdx, { eyebrow: e.target.value })}
                              placeholder="ej: 01 • MANIFIESTO LOCAL"
                              className="w-full border rounded p-1.5 text-xs bg-white font-mono"
                            />
                            <div className="pt-0.5">
                              <ColorPickerInput
                                label="Color de la Etiqueta"
                                value={card.eyebrowColor || ""}
                                palette={palette}
                                onChange={(col) => updateBentoCard(cIdx, { eyebrowColor: col })}
                              />
                            </div>
                          </div>

                          {/* 2. Título de la tarjeta */}
                          <div className="p-2 bg-white border border-gray-200/80 rounded-lg space-y-1.5">
                            <SvgFieldEditor
                              id={`bento-card-${cIdx}-title`}
                              label="Título de la Tarjeta"
                              text={card.title || ""}
                              svg={card.svg || ""}
                              svgHeight={card.svgHeight || "32px"}
                              svgColorMode={card.svgColorMode || "original"}
                              isMultiline={true}
                              placeholder="Título de la tarjeta"
                              onChangeText={(val) => updateBentoCard(cIdx, { title: val })}
                              onChangeSvg={(val) => updateBentoCard(cIdx, { svg: val })}
                              onChangeSvgHeight={(val) => updateBentoCard(cIdx, { svgHeight: val })}
                              onChangeSvgColorMode={(val) => updateBentoCard(cIdx, { svgColorMode: val })}
                            />
                            <div className="pt-0.5">
                              <ColorPickerInput
                                label="Color del Texto del Título"
                                value={card.titleColor || ""}
                                palette={palette}
                                onChange={(col) => updateBentoCard(cIdx, { titleColor: col })}
                              />
                            </div>
                          </div>

                          {/* 3. Descripción de la tarjeta */}
                          <div className="p-2 bg-white border border-gray-200/80 rounded-lg space-y-1.5">
                            <label className="text-[10px] text-gray-600 font-semibold block">Descripción:</label>
                            <textarea
                              id={`bento-card-${cIdx}-description`}
                              rows={2}
                              value={card.description || ""}
                              onChange={(e) => updateBentoCard(cIdx, { description: e.target.value })}
                              placeholder="Descripción de la tarjeta"
                              className="w-full border rounded p-1.5 text-xs bg-white transition-all"
                            />
                            <InlineTranslator text={card.description} />
                            <div className="pt-0.5">
                              <ColorPickerInput
                                label="Color del Texto de la Descripción"
                                value={card.descriptionColor || ""}
                                palette={palette}
                                onChange={(col) => updateBentoCard(cIdx, { descriptionColor: col })}
                              />
                            </div>
                          </div>

                          {/* 4. Etiquetas de Microcontexto (Tags) */}
                          <div className="p-2 bg-white border border-gray-200/80 rounded-lg space-y-1.5">
                            <label className="text-[10px] text-gray-600 font-semibold block">Etiquetas / Tags (separadas por coma):</label>
                            <input
                              id={`bento-card-${cIdx}-tags`}
                              type="text"
                              value={Array.isArray(card.tags) ? card.tags.join(", ") : (card.tags || "")}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateBentoCard(cIdx, {
                                  tags: val.split(",").map((t) => t.trim()).filter(Boolean)
                                });
                              }}
                              placeholder="ej: Algodón, Upcycling, Edición Limitada"
                              className="w-full border rounded p-1.5 text-xs bg-white font-mono"
                            />
                          </div>

                          {/* 5. Firma y Cierre Editorial (Disponible para cualquier bloque Bento) */}
                          <div className="p-2 bg-white border border-gray-200/80 rounded-lg space-y-2">
                            <label className="flex items-center justify-between cursor-pointer">
                              <span className="text-[10px] text-gray-700 font-bold flex items-center gap-1.5">
                                <Heart className="w-3 h-3 text-[#FF5E00]" />
                                <span>Firma Editorial / Cierre de Equipo</span>
                              </span>
                              <input
                                type="checkbox"
                                checked={Boolean(card.signature || card.signatureRole || card.showSignature || card.colSpan === 12 || card.id === "card-philosophy")}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    updateBentoCard(cIdx, {
                                      showSignature: true,
                                      signature: card.signature || "El equipo de Puro Reset.",
                                      signatureRole: card.signatureRole || "Fundadores & Equipo • De Noxa a Puro Reset",
                                      signatureBadge: card.signatureBadge || "FIRMA OFICIAL",
                                    });
                                  } else {
                                    const copy = { ...card };
                                    delete copy.signature;
                                    delete copy.signatureRole;
                                    delete copy.signatureBadge;
                                    delete copy.showSignature;
                                    const newCards = [...bentoCards];
                                    newCards[cIdx] = copy;
                                    onUpdate({ cards: newCards });
                                  }
                                }}
                                className="rounded text-black h-3.5 w-3.5"
                              />
                            </label>

                            {Boolean(card.signature || card.signatureRole || card.showSignature || card.colSpan === 12 || card.id === "card-philosophy") && (
                              <div className="space-y-2 pt-1 border-t border-gray-100">
                                {/* Badge de Firma */}
                                <div>
                                  <label className="text-[9px] text-gray-500 font-semibold block mb-0.5">Etiqueta de Firma:</label>
                                  <input
                                    id={`bento-card-${cIdx}-signature-badge`}
                                    type="text"
                                    value={card.signatureBadge ?? "FIRMA OFICIAL"}
                                    onChange={(e) => updateBentoCard(cIdx, { signatureBadge: e.target.value })}
                                    placeholder="FIRMA OFICIAL"
                                    className="w-full border rounded p-1 text-xs bg-white font-mono uppercase tracking-wider"
                                  />
                                </div>

                                {/* Texto de Firma */}
                                <div>
                                  <label className="text-[9px] text-gray-500 font-semibold block mb-0.5">Texto de Firma:</label>
                                  <input
                                    id={`bento-card-${cIdx}-signature`}
                                    type="text"
                                    value={card.signature ?? "El equipo de Puro Reset."}
                                    onChange={(e) => updateBentoCard(cIdx, { signature: e.target.value })}
                                    placeholder="El equipo de Puro Reset."
                                    className="w-full border rounded p-1.5 text-xs bg-white font-serif italic"
                                  />
                                  <div className="pt-0.5">
                                    <ColorPickerInput
                                      label="Color de la Firma"
                                      value={card.signatureColor || ""}
                                      palette={palette}
                                      onChange={(col) => updateBentoCard(cIdx, { signatureColor: col })}
                                    />
                                  </div>
                                </div>

                                {/* Cargo / Subtítulo de Firma */}
                                <div className="pt-1 border-t border-gray-100">
                                  <label className="text-[9px] text-gray-500 font-semibold block mb-0.5">Cargo / Subtítulo de Firma:</label>
                                  <input
                                    id={`bento-card-${cIdx}-role`}
                                    type="text"
                                    value={card.signatureRole ?? "Fundadores & Equipo • De Noxa a Puro Reset"}
                                    onChange={(e) => updateBentoCard(cIdx, { signatureRole: e.target.value })}
                                    placeholder="Fundadores & Equipo • De Noxa a Puro Reset"
                                    className="w-full border rounded p-1.5 text-xs bg-white text-neutral-600"
                                  />
                                  <div className="pt-0.5">
                                    <ColorPickerInput
                                      label="Color del Subtítulo de Firma"
                                      value={card.signatureRoleColor || ""}
                                      palette={palette}
                                      onChange={(col) => updateBentoCard(cIdx, { signatureRoleColor: col })}
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Opciones de maquetación, estilo e icono */}
                        <div className={`grid ${isDesktop ? "grid-cols-3" : "grid-cols-2"} gap-1.5 pt-1`}>
                          {isDesktop && (
                            <div>
                              <label className="text-[10px] text-gray-500 block">Ancho (PC):</label>
                              <select
                                value={card.colSpan || 4}
                                onChange={(e) => updateBentoCard(cIdx, { colSpan: Number(e.target.value) })}
                                className="w-full border rounded p-1 text-[11px] bg-white font-semibold"
                              >
                                <option value="4">4 cols (Pequeña)</option>
                                <option value="6">6 cols (Media)</option>
                                <option value="8">8 cols (Grande)</option>
                                <option value="12">12 cols (Completa)</option>
                              </select>
                            </div>
                          )}

                          <div>
                            <label className="text-[10px] text-gray-500 block">Estilo:</label>
                            <select
                              value={card.style || "light"}
                              onChange={(e) => updateBentoCard(cIdx, { style: e.target.value })}
                              className="w-full border rounded p-1 text-[11px] bg-white"
                            >
                              <option value="light">Claro</option>
                              <option value="dark">Oscuro Premium</option>
                              <option value="glass_editorial">Glass Editorial</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 block">Icono:</label>
                            <select
                              value={card.icon || "zap"}
                              onChange={(e) => updateBentoCard(cIdx, { icon: e.target.value })}
                              className="w-full border rounded p-1 text-[11px] bg-white"
                            >
                              <option value="zap">⚡ Rayo</option>
                              <option value="sparkles">✨ Destellos</option>
                              <option value="shield">🛡️ Escudo</option>
                              <option value="star">★ Estrella</option>
                              <option value="heart">♥ Corazón</option>
                              <option value="flame">🔥 Fuego</option>
                              <option value="check">✓ Verificado</option>
                            </select>
                          </div>
                        </div>

                        {/* Imagen de la tarjeta Bento (opcional, subida desde dispositivo) */}
                        <div className="pt-2 border-t border-gray-200/60">
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] text-gray-500 font-semibold">Foto de la Tarjeta (opcional):</label>
                            {card.image && (
                              <button
                                type="button"
                                onClick={() => updateBentoCard(cIdx, { image: "" })}
                                className="text-[10px] text-red-500 hover:underline flex items-center gap-0.5"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                                <span>Quitar</span>
                              </button>
                            )}
                          </div>

                          {card.image ? (
                            <div className="relative rounded-lg overflow-hidden border h-20 bg-neutral-900 group">
                              <img src={card.image} alt="" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBentoCardIdx(cIdx);
                                  bentoCardImageInputRef.current?.click();
                                }}
                                className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[11px] font-bold gap-1"
                              >
                                <Upload className="w-3 h-3" />
                                <span>Cambiar foto</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveBentoCardIdx(cIdx);
                                bentoCardImageInputRef.current?.click();
                              }}
                              className="w-full py-1.5 px-2 border border-dashed border-gray-300 hover:border-black rounded-lg text-[11px] text-gray-700 font-semibold bg-white flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Upload className="w-3 h-3 text-gray-500" />
                              <span>Subir foto desde dispositivo</span>
                            </button>
                          )}
                        </div>

                        {/* Botón táctil responsive dentro de la tarjeta */}
                        <div className="pt-2 border-t border-gray-200/60">
                          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-neutral-800 mb-1">
                            <input
                              type="checkbox"
                              checked={card.button?.enabled !== false && !!card.button?.text}
                              onChange={(e) => {
                                updateBentoCard(cIdx, {
                                  button: {
                                    ...(card.button || {}),
                                    enabled: e.target.checked,
                                    text: e.target.checked ? (card.button?.text || "Explorar físicas") : "",
                                    url: card.button?.url || "/categories"
                                  }
                                });
                              }}
                              className="rounded text-black"
                            />
                            <span>Botón Táctil Editorial</span>
                          </label>

                          {card.button?.enabled !== false && card.button?.text !== undefined && (
                            <>
                              <div className="grid grid-cols-2 gap-1.5 mt-1">
                                <input
                                  id={`bento-card-${cIdx}-button`}
                                  type="text"
                                  value={card.button?.text || ""}
                                  onChange={(e) => {
                                    updateBentoCard(cIdx, {
                                      button: { ...(card.button || {}), text: e.target.value, enabled: true }
                                    });
                                  }}
                                  placeholder="Texto del botón"
                                  className="border rounded p-1 text-xs bg-white transition-all"
                                />
                                <input
                                  type="text"
                                  value={card.button?.url || ""}
                                  onChange={(e) => {
                                    updateBentoCard(cIdx, {
                                      button: { ...(card.button || {}), url: e.target.value }
                                    });
                                  }}
                                  placeholder="Enlace URL (/categories)"
                                  className="border rounded p-1 text-xs bg-white font-mono"
                                />
                              </div>
                              <InlineTranslator text={card.button?.text} />
                              <div className="pt-1">
                                <ColorPickerInput
                                  label="Color del Texto del Botón"
                                  value={card.button?.textColor || ""}
                                  palette={palette}
                                  onChange={(col) => {
                                    updateBentoCard(cIdx, {
                                      button: { ...(card.button || {}), textColor: col }
                                    });
                                  }}
                                />
                              </div>
                            </>
                          )}
                        </div>

                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <input
              ref={bentoCardImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file || activeBentoCardIdx === null) return;
                try {
                  const opt = await optimizeImage(file, { maxWidth: 1000, maxHeight: 1000, quality: 0.82, folder: "sections", user });
                  const newCards = [...(selectedItem.cards || [])];
                  newCards[activeBentoCardIdx] = { ...newCards[activeBentoCardIdx], image: opt.url || opt.dataUrl };
                  onUpdate({ cards: newCards });
                  toast.success("Foto de tarjeta Bento optimizada a WebP y guardada.");
                } catch (err) {
                  console.error(err);
                  toast.error("Error al optimizar la imagen");
                } finally {
                  if (e.target) e.target.value = "";
                }
              }}
            />
          </div>
        )}

        {/* 1.C. SECCIÓN REGULAR / ESTÁNDAR (FONDOS, ANCHO, ALTURA Y CONTENIDOS) */}
        {selectedType === "section" && !isComplexSection && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1">Nombre de la Sección</label>
              <input
                type="text"
                value={selectedItem.name || ""}
                onChange={(e) => onUpdate({ name: e.target.value })}
                className="w-full border rounded-lg p-2 text-xs focus:ring-1 focus:ring-black"
                placeholder="Ej: Ofertas de Temporada"
              />
            </div>

            {/* 1. EDICIÓN YOU GOT THIS: HERO PRINCIPAL */}
            {(selectedItem.type === "ygt_hero" || selectedItem.id === "sec_ygt_hero" || (selectedItem.type === "hero" && (selectedItem.content?.manifestoBadge === "YOU GOT THIS" || selectedItem.id?.includes("ygt")))) && (
              <div className="p-3.5 bg-neutral-900 text-white rounded-xl border border-neutral-800 space-y-3.5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
                  <span className="text-sm">🎮</span>
                  <div>
                    <h4 className="font-bold text-xs text-white uppercase tracking-wider">Hero: El Videojuego de tu Vida</h4>
                    <p className="text-[10px] text-neutral-400">Edita el titular, subtítulo, manifiesto y llamadas a la acción</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Etiqueta Superior (Eyebrow Tag)</label>
                  <input
                    type="text"
                    value={selectedItem.content?.tag ?? selectedItem.tag ?? "Sistema de Vida · Auditoría de Hábitos"}
                    onChange={(e) => onUpdate({
                      tag: e.target.value,
                      content: { ...(selectedItem.content || {}), tag: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Sistema de Vida · Auditoría de Hábitos..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Titular Principal</label>
                  <input
                    type="text"
                    value={selectedItem.content?.title ?? selectedItem.title ?? "El videojuego de tu vida."}
                    onChange={(e) => onUpdate({
                      title: e.target.value,
                      content: { ...(selectedItem.content || {}), title: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="El videojuego de tu vida."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Subtítulo / Filosofía</label>
                  <textarea
                    rows={3}
                    value={selectedItem.content?.subtitle ?? selectedItem.subtitle ?? "Tú eliges en qué niveles subes. Solo para ti. Sin algoritmos de validación externa, sin métricas vacías ni comparación social."}
                    onChange={(e) => onUpdate({
                      subtitle: e.target.value,
                      content: { ...(selectedItem.content || {}), subtitle: e.target.value }
                    })}
                    className="w-full p-2.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none leading-relaxed"
                    placeholder="Tú eliges en qué niveles subes..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Manifiesto</label>
                    <input
                      type="text"
                      value={selectedItem.content?.manifesto ?? selectedItem.manifesto ?? "Tú sabes la verdad, tú ves el progreso."}
                      onChange={(e) => onUpdate({
                        manifesto: e.target.value,
                        content: { ...(selectedItem.content || {}), manifesto: e.target.value }
                      })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white"
                      placeholder="Tú sabes la verdad..."
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Insignia Manifiesto</label>
                    <input
                      type="text"
                      value={selectedItem.content?.manifestoBadge ?? selectedItem.manifestoBadge ?? "YOU GOT THIS"}
                      onChange={(e) => onUpdate({
                        manifestoBadge: e.target.value,
                        content: { ...(selectedItem.content || {}), manifestoBadge: e.target.value }
                      })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white font-mono"
                      placeholder="YOU GOT THIS"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-800">
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Texto Botón Primario</label>
                    <input
                      type="text"
                      value={selectedItem.content?.ctaPrimaryText ?? selectedItem.ctaPrimaryText ?? "Iniciar Sesión con Google"}
                      onChange={(e) => onUpdate({
                        ctaPrimaryText: e.target.value,
                        content: { ...(selectedItem.content || {}), ctaPrimaryText: e.target.value }
                      })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Texto Botón Secundario</label>
                    <input
                      type="text"
                      value={selectedItem.content?.ctaSecondaryText ?? selectedItem.ctaSecondaryText ?? "Cómo funciona el sistema"}
                      onChange={(e) => onUpdate({
                        ctaSecondaryText: e.target.value,
                        content: { ...(selectedItem.content || {}), ctaSecondaryText: e.target.value }
                      })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2. EDICIÓN YOU GOT THIS: DEMOSTRACIÓN TABLERO DE NIVELES */}
            {(selectedItem.type === "facets_preview" || selectedItem.id === "sec_ygt_dashboard" || selectedItem.type === "ygt_dashboard") && (
              <div className="p-3.5 bg-neutral-900 text-white rounded-xl border border-neutral-800 space-y-3.5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
                  <span className="text-sm">📊</span>
                  <div>
                    <h4 className="font-bold text-xs text-white uppercase tracking-wider">Demostración: Tablero de Niveles</h4>
                    <p className="text-[10px] text-neutral-400">Edita la etiqueta, titular e indicador de compromiso del preview</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Insignia / Badge Superior</label>
                  <input
                    type="text"
                    value={selectedItem.content?.badge ?? selectedItem.badge ?? "Tablero Privado Personal"}
                    onChange={(e) => onUpdate({
                      badge: e.target.value,
                      content: { ...(selectedItem.content || {}), badge: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Tablero Privado Personal"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Titular del Tablero</label>
                  <input
                    type="text"
                    value={selectedItem.content?.title ?? selectedItem.title ?? "Tus Dimensiones & Niveles Reales"}
                    onChange={(e) => onUpdate({
                      title: e.target.value,
                      content: { ...(selectedItem.content || {}), title: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Tus Dimensiones & Niveles Reales"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Compromiso Global</label>
                  <input
                    type="text"
                    value={selectedItem.content?.commitment ?? selectedItem.commitment ?? "88%"}
                    onChange={(e) => onUpdate({
                      commitment: e.target.value,
                      content: { ...(selectedItem.content || {}), commitment: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none font-mono"
                    placeholder="88%"
                  />
                </div>
              </div>
            )}

            {/* 3. EDICIÓN YOU GOT THIS: PILARES DEL HÁBITO */}
            {(selectedItem.type === "ygt_pillars" || selectedItem.id === "sec_ygt_pillars") && (
              <div className="p-3.5 bg-neutral-900 text-white rounded-xl border border-neutral-800 space-y-3.5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
                  <span className="text-sm">🏛️</span>
                  <div>
                    <h4 className="font-bold text-xs text-white uppercase tracking-wider">Pilares: Arquitectura del Hábito</h4>
                    <p className="text-[10px] text-neutral-400">Edita la etiqueta y el titular de la sección de pilares</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Etiqueta Superior (Eyebrow)</label>
                  <input
                    type="text"
                    value={selectedItem.content?.eyebrow ?? selectedItem.eyebrow ?? "Arquitectura del Hábito"}
                    onChange={(e) => onUpdate({
                      eyebrow: e.target.value,
                      content: { ...(selectedItem.content || {}), eyebrow: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Arquitectura del Hábito"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Titular Principal</label>
                  <input
                    type="text"
                    value={selectedItem.content?.title ?? selectedItem.title ?? "Tres pilares fundamentales"}
                    onChange={(e) => onUpdate({
                      title: e.target.value,
                      content: { ...(selectedItem.content || {}), title: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Tres pilares fundamentales"
                  />
                </div>
              </div>
            )}

            {/* 4. EDICIÓN YOU GOT THIS: BANNER CTA FINAL */}
            {(selectedItem.type === "ygt_cta" || selectedItem.id === "sec_ygt_cta" || (selectedItem.type === "cta" && selectedItem.id?.includes("ygt"))) && (
              <div className="p-3.5 bg-neutral-900 text-white rounded-xl border border-neutral-800 space-y-3.5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
                  <span className="text-sm">🚀</span>
                  <div>
                    <h4 className="font-bold text-xs text-white uppercase tracking-wider">Banner CTA: ¿Listo para subir de nivel?</h4>
                    <p className="text-[10px] text-neutral-400">Edita los textos y la llamada a la acción final</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Etiqueta Superior (Eyebrow)</label>
                  <input
                    type="text"
                    value={selectedItem.content?.eyebrow ?? selectedItem.eyebrow ?? "Comienza Hoy Mismo"}
                    onChange={(e) => onUpdate({
                      eyebrow: e.target.value,
                      content: { ...(selectedItem.content || {}), eyebrow: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Comienza Hoy Mismo"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Titular Principal</label>
                  <input
                    type="text"
                    value={selectedItem.content?.title ?? selectedItem.title ?? "¿Listo para subir de nivel tu propia vida?"}
                    onChange={(e) => onUpdate({
                      title: e.target.value,
                      content: { ...(selectedItem.content || {}), title: e.target.value }
                    })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="¿Listo para subir de nivel tu propia vida?"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Subtítulo Descriptivo</label>
                  <textarea
                    rows={3}
                    value={selectedItem.content?.subtitle ?? selectedItem.subtitle ?? "Inicia sesión con tu cuenta de Google. Tu área personal es completamente gratuita, sin suscripciones y privada para ti."}
                    onChange={(e) => onUpdate({
                      subtitle: e.target.value,
                      content: { ...(selectedItem.content || {}), subtitle: e.target.value }
                    })}
                    className="w-full p-2.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none leading-relaxed"
                    placeholder="Inicia sesión con tu cuenta de Google..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-800">
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Texto del Botón</label>
                    <input
                      type="text"
                      value={selectedItem.content?.buttonText ?? selectedItem.buttonText ?? "Iniciar Sesión con Google"}
                      onChange={(e) => onUpdate({
                        buttonText: e.target.value,
                        content: { ...(selectedItem.content || {}), buttonText: e.target.value }
                      })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Enlace del Botón</label>
                    <input
                      type="text"
                      value={selectedItem.content?.buttonUrl ?? selectedItem.buttonUrl ?? "/login?redirect=/account/facets"}
                      onChange={(e) => onUpdate({
                        buttonUrl: e.target.value,
                        content: { ...(selectedItem.content || {}), buttonUrl: e.target.value }
                      })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white font-mono text-[10px]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 1. EDICIÓN DE CONTENIDO: CARTA EDITORIAL Y AGRADECIMIENTO */}
            {(selectedItem.type === "about_letter" || selectedItem.type === "letter" || selectedItem.id === "about-sec-carta") && (
              <div className="p-3.5 bg-neutral-900 text-white rounded-xl border border-neutral-800 space-y-3.5 shadow-sm">
                <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
                  <span className="text-sm">✉️</span>
                  <div>
                    <h4 className="font-bold text-xs text-white uppercase tracking-wider">Carta y Cierre Editorial</h4>
                    <p className="text-[10px] text-neutral-400">Edita los textos y la firma de agradecimiento del equipo</p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Etiqueta Superior (Eyebrow Badge)</label>
                  <input
                    type="text"
                    value={selectedItem.eyebrow ?? "Carta del Equipo • Con Gratitud"}
                    onChange={(e) => onUpdate({ eyebrow: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Carta del Equipo • Con Gratitud"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Titular Principal</label>
                  <input
                    type="text"
                    value={selectedItem.title ?? "Vestir a vuestra pantera interior y resetear vuestros armarios."}
                    onChange={(e) => onUpdate({ title: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none"
                    placeholder="Titular de la carta..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Texto de la Carta / Agradecimiento</label>
                  <textarea
                    rows={5}
                    value={selectedItem.subtitle ?? ""}
                    onChange={(e) => onUpdate({ subtitle: e.target.value })}
                    className="w-full p-2.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white focus:border-white focus:outline-none leading-relaxed"
                    placeholder="Escribe el mensaje o carta de agradecimiento..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-neutral-800">
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Firma</label>
                    <input
                      type="text"
                      value={selectedItem.signature ?? "El equipo de Puro Reset."}
                      onChange={(e) => onUpdate({ signature: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white font-serif italic"
                      placeholder="El equipo de Puro Reset."
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Rol / Subtítulo Firma</label>
                    <input
                      type="text"
                      value={selectedItem.signatureRole ?? "Fundadores & Equipo • De Noxa a Puro Reset"}
                      onChange={(e) => onUpdate({ signatureRole: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white"
                      placeholder="Fundadores & Equipo..."
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-neutral-800">
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Texto del Botón</label>
                    <input
                      type="text"
                      value={selectedItem.buttonText ?? "Explorar Toda la Colección"}
                      onChange={(e) => onUpdate({ buttonText: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white"
                      placeholder="Texto del botón"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-neutral-400 mb-1">Enlace del Botón</label>
                    <input
                      type="text"
                      value={selectedItem.buttonUrl ?? "/categories"}
                      onChange={(e) => onUpdate({ buttonUrl: e.target.value })}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-neutral-700 bg-neutral-800 text-white font-mono"
                      placeholder="/categories"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2. EDICIÓN DE CONTENIDO DIRECTO EN SECCIONES CON TEXTO E IMAGEN */}
            {(selectedItem.type === "text_image" || selectedItem.type === "image_text" || selectedItem.type === "about_split" || selectedItem.id?.startsWith("about-sec-")) && selectedItem.type !== SECTION_TYPES.BENTO_GRID && selectedItem.type !== "bento_grid" && selectedItem.type !== "about_letter" && selectedItem.id !== "about-sec-carta" && (
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5 shadow-2xs">
                <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-gray-900">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Contenido de la Sección</span>
                  </div>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">{selectedItem.type}</span>
                </div>

                {/* Eyebrow */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Etiqueta Superior (Eyebrow)</label>
                  <input
                    type="text"
                    value={
                      selectedItem.eyebrow ??
                      selectedItem.containers?.[0]?.elements?.find((e) => e.type === "badge")?.content?.text ??
                      ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                        ...cont,
                        elements: (cont.elements || []).map((el) =>
                          el.type === "badge" ? { ...el, content: { ...el.content, text: val } } : el
                        ),
                      }));
                      onUpdate({
                        eyebrow: val,
                        badge: val,
                        containers: updatedContainers,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-1 focus:ring-black"
                    placeholder="Nuestra Historia..."
                  />
                </div>

                {/* Título Principal */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Titular Principal</label>
                  <input
                    type="text"
                    value={
                      selectedItem.title ??
                      selectedItem.containers?.[0]?.elements?.find((e) => e.type === "heading")?.content?.text ??
                      ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                        ...cont,
                        elements: (cont.elements || []).map((el) =>
                          el.type === "heading" ? { ...el, content: { ...el.content, text: val } } : el
                        ),
                      }));
                      onUpdate({
                        title: val,
                        containers: updatedContainers,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white text-gray-900 font-bold focus:ring-1 focus:ring-black"
                    placeholder="Titular de la sección..."
                  />
                </div>

                {/* Texto / Párrafo */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Párrafo de Contenido</label>
                  <textarea
                    rows={4}
                    value={
                      selectedItem.subtitle ??
                      selectedItem.containers?.[0]?.elements?.find((e) => e.type === "paragraph" || e.type === "text")?.content?.text ??
                      ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                        ...cont,
                        elements: (cont.elements || []).map((el) =>
                          el.type === "paragraph" || el.type === "text"
                            ? { ...el, content: { ...el.content, text: val } }
                            : el
                        ),
                      }));
                      onUpdate({
                        subtitle: val,
                        containers: updatedContainers,
                      });
                    }}
                    className="w-full p-2 text-xs rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-1 focus:ring-black leading-relaxed"
                    placeholder="Escribe el texto de la sección..."
                  />
                </div>

                {/* Imagen de la Sección */}
                <div className="pt-1 border-t border-gray-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold text-gray-700">Fotografía de la Sección</label>
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold">
                      WebP Optimizado
                    </span>
                  </div>

                  {(() => {
                    const currentImg =
                      selectedItem.image ||
                      selectedItem.containers?.[0]?.elements?.find((e) => e.type === "image")?.content?.src ||
                      "";

                    return (
                      <div className="space-y-2">
                        {currentImg ? (
                          <div className="relative group/secimg rounded-xl overflow-hidden border border-gray-200 h-36 bg-neutral-900">
                            <img src={currentImg} alt="" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/secimg:opacity-100 transition-opacity flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => sectionImageInputRef.current?.click()}
                                className="px-3 py-1.5 bg-white text-black text-xs font-bold rounded-lg shadow-md hover:bg-neutral-100 flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Cambiar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                                    ...cont,
                                    elements: (cont.elements || []).map((el) =>
                                      el.type === "image" ? { ...el, content: { ...el.content, src: "" } } : el
                                    ),
                                  }));
                                  onUpdate({
                                    image: "",
                                    imageSrc: "",
                                    containers: updatedContainers,
                                  });
                                }}
                                className="px-3 py-1.5 bg-red-600 text-white text-xs font-bold rounded-lg shadow-md hover:bg-red-700 flex items-center gap-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Quitar</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => sectionImageInputRef.current?.click()}
                            className="w-full py-3 px-3 border-2 border-dashed border-gray-300 hover:border-black rounded-xl text-xs font-semibold text-gray-700 bg-white flex items-center justify-center gap-2 transition-colors"
                          >
                            <Upload className="w-4 h-4 text-gray-500" />
                            <span>Subir foto desde dispositivo</span>
                          </button>
                        )}

                        <input
                          type="text"
                          value={currentImg}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                              ...cont,
                              elements: (cont.elements || []).map((el) =>
                                el.type === "image" ? { ...el, content: { ...el.content, src: val } } : el
                              ),
                            }));
                            onUpdate({
                              image: val,
                              imageSrc: val,
                              containers: updatedContainers,
                            });
                          }}
                          placeholder="O pega URL de imagen (https://...)"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 bg-white font-mono text-gray-800"
                        />
                      </div>
                    );
                  })()}
                </div>

                {/* Input oculto para subida de fotos de la sección */}
                <input
                  ref={sectionImageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onClick={(e) => {
                    e.target.value = null;
                  }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setIsOptimizingElementImg(true);
                    try {
                      const optimized = await optimizeImage(file, { maxWidth: 800, maxHeight: 1000, quality: 0.72, folder: "sections", user });
                      const finalImgUrl = optimized.url || optimized.dataUrl;
                      const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                        ...cont,
                        elements: (cont.elements || []).map((el) =>
                          el.type === "image" ? { ...el, content: { ...el.content, src: finalImgUrl, alt: file.name.replace(/\.[^/.]+$/, "") } } : el
                        ),
                      }));
                      onUpdate({
                        image: finalImgUrl,
                        imageSrc: finalImgUrl,
                        imageAlt: file.name.replace(/\.[^/.]+$/, ""),
                        containers: updatedContainers,
                      });
                      toast.success(`Foto optimizada a WebP (${Math.round(optimized.size / 1024)} KB) y guardada.`);
                    } catch (err) {
                      console.error(err);
                      toast.error("Error al procesar la imagen seleccionada");
                    } finally {
                      setIsOptimizingElementImg(false);
                      if (e.target) e.target.value = "";
                    }
                  }}
                />

                {/* Botón de Acción */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-200/80">
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 mb-0.5">Texto del Botón</label>
                    <input
                      type="text"
                      value={
                        selectedItem.buttonText ??
                        selectedItem.containers?.[0]?.elements?.find((e) => e.type === "button")?.content?.text ??
                        ""
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                          ...cont,
                          elements: (cont.elements || []).map((el) =>
                            el.type === "button" ? { ...el, content: { ...el.content, text: val } } : el
                          ),
                        }));
                        onUpdate({
                          buttonText: val,
                          containers: updatedContainers,
                        });
                      }}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-gray-200 bg-white text-gray-900"
                      placeholder="Descubrir Colección"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-600 mb-0.5">Enlace del Botón</label>
                    <input
                      type="text"
                      value={
                        selectedItem.buttonUrl ??
                        selectedItem.containers?.[0]?.elements?.find((e) => e.type === "button")?.link?.url ??
                        ""
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                          ...cont,
                          elements: (cont.elements || []).map((el) =>
                            el.type === "button"
                              ? { ...el, link: { ...(el.link || {}), url: val }, content: { ...(el.content || {}), link: val } }
                              : el
                          ),
                        }));
                        onUpdate({
                          buttonUrl: val,
                          containers: updatedContainers,
                        });
                      }}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-gray-200 bg-white font-mono text-gray-800"
                      placeholder="/categories"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* CONTROL DE DISPOSITIVOS DIRECTO Y VISUAL */}
            <div className="p-3 bg-gray-50 border rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-gray-600" />
                  <span>Dispositivos donde se muestra</span>
                </label>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  !sectionShowDesktop && !sectionShowTablet && !sectionShowMobile
                    ? "bg-red-100 text-red-700"
                    : sectionShowDesktop && sectionShowTablet && sectionShowMobile
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-blue-100 text-blue-700"
                }`}>
                  {!sectionShowDesktop && !sectionShowTablet && !sectionShowMobile
                    ? "Oculta"
                    : sectionShowDesktop && sectionShowTablet && sectionShowMobile
                    ? "Todos"
                    : [
                        sectionShowDesktop ? "PC" : null,
                        sectionShowTablet ? "Tablet" : null,
                        sectionShowMobile ? "Móvil" : null,
                      ].filter(Boolean).join(" + ")}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleSectionDevice("desktop")}
                  className={`p-2 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                    sectionShowDesktop
                      ? "border-black bg-white shadow-xs ring-1 ring-black text-black"
                      : "border-gray-200 bg-gray-100/80 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Monitor className="w-3.5 h-3.5" />
                    <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] font-bold ${
                      sectionShowDesktop ? "bg-black text-white border-black" : "border-gray-300 bg-white"
                    }`}>
                      {sectionShowDesktop ? "✓" : ""}
                    </span>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold leading-tight">PC</p>
                    <p className="text-[9px] opacity-75">Ordenador</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleSectionDevice("tablet")}
                  className={`p-2 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                    sectionShowTablet
                      ? "border-black bg-white shadow-xs ring-1 ring-black text-black"
                      : "border-gray-200 bg-gray-100/80 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Tablet className="w-3.5 h-3.5" />
                    <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] font-bold ${
                      sectionShowTablet ? "bg-black text-white border-black" : "border-gray-300 bg-white"
                    }`}>
                      {sectionShowTablet ? "✓" : ""}
                    </span>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold leading-tight">Tablet</p>
                    <p className="text-[9px] opacity-75">iPad</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleSectionDevice("mobile")}
                  className={`p-2 rounded-lg border text-left flex flex-col gap-1 transition-all ${
                    sectionShowMobile
                      ? "border-black bg-white shadow-xs ring-1 ring-black text-black"
                      : "border-gray-200 bg-gray-100/80 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] font-bold ${
                      sectionShowMobile ? "bg-black text-white border-black" : "border-gray-300 bg-white"
                    }`}>
                      {sectionShowMobile ? "✓" : ""}
                    </span>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold leading-tight">Móvil</p>
                    <p className="text-[9px] opacity-75">Smartphone</p>
                  </div>
                </button>
              </div>

              {!sectionShowDesktop && !sectionShowTablet && !sectionShowMobile && (
                <div className="text-[10px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200 flex items-start gap-1.5 leading-tight">
                  <EyeOff className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Has desmarcado todos los dispositivos: la sección queda <strong>oculta en la web</strong> (igual que pulsar el ojo de la sección).
                  </span>
                </div>
              )}
            </div>

            {/* Opciones de Carrusel para Secciones con columnas (Galería, 2/3 columnas...). 
                Categorías y Productos Destacados se muestran siempre como rejilla, sin carrusel. */}
            {(() => {
              const isGridCollectionSec =
                selectedItem.type === SECTION_TYPES.CATEGORIES ||
                selectedItem.type === "categories" ||
                selectedItem.type === SECTION_TYPES.FEATURED_PRODUCTS ||
                selectedItem.type === "featured_products" ||
                selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS ||
                selectedItem.type === "on_demand_products";
              // Solo los contenedores multi-columna se convierten realmente en carrusel (ContainerRenderer)
              const hasCarouselContainers = (selectedItem.containers || []).some(
                (c) => c.layout === "grid-2" || c.layout === "grid-3" || c.layout === "grid-4" || c.layout === "cards"
              );
              const isCarouselSec = !isGridCollectionSec && hasCarouselContainers;

              if (!isCarouselSec || !isMob) return null;

              const secTitle = "Opciones de Carrusel Móvil (Columnas / Galería)";

              return (
                <CarouselSettingsEditor
                  carouselConfig={selectedItem.style?.carousel || selectedItem.carousel || {}}
                  title={secTitle}
                  subtitle="Configura las flechas táctiles, deslizamiento automático o avance 1 en 1 en versión móvil (en ordenador se muestran como bloques fijos colocados)."
                  onChange={(newConfig) => {
                    const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                      ...cont,
                      style: { ...(cont.style || {}), carousel: newConfig },
                      carousel: newConfig,
                      elements: (cont.elements || []).map((el) => ({
                        ...el,
                        style: { ...(el.style || {}), carousel: newConfig },
                        carousel: newConfig,
                      })),
                    }));
                    onUpdate({
                      style: {
                        ...(selectedItem.style || {}),
                        carousel: newConfig,
                      },
                      carousel: newConfig,
                      containers: updatedContainers,
                    });
                  }}
                />
              );
            })()}

            {/* Personalización de Fondo de la Sección: Sólido, Gradiente o Estampado */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-gray-500" />
                <span>Estilo y Fondo de la Sección</span>
              </label>

              {/* Selector de Modo: Sólido, Gradiente Reactivo, Estampado, Imagen, GIF */}
              <div className="grid grid-cols-5 gap-0.5 sm:gap-1 p-1 bg-gray-100 rounded-lg">
                {[
                  { id: "solid", label: "Sólido" },
                  { id: "interactive_gradient", label: "Gradiente" },
                  { id: "pattern", label: "Estampado" },
                  { id: "image", label: "Imagen" },
                  { id: "gif", label: "GIF" },
                ].map((tab) => {
                  const currentType = selectedItem.style?.backgroundType || "solid";
                  const bgUrl = selectedItem.style?.backgroundImage || "";
                  const isGifUrl = bgUrl.startsWith("data:image/gif") || bgUrl.toLowerCase().includes(".gif");

                  const active =
                    tab.id === "interactive_gradient"
                      ? (currentType === "interactive_gradient" || currentType === "interactive-gradient" || currentType === "gradient")
                      : tab.id === "solid"
                      ? (!currentType || currentType === "solid" || currentType === "default" || currentType === "translucent" || currentType.startsWith("glass"))
                      : tab.id === "image"
                      ? (currentType === "image" && !isGifUrl)
                      : tab.id === "gif"
                      ? (currentType === "gif" || (currentType === "image" && isGifUrl))
                      : currentType === tab.id;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onUpdate({ 
                        style: { 
                          ...selectedItem.style, 
                          backgroundType: tab.id,
                          surface: "default",
                        } 
                      })}
                      className={`py-1.5 px-0.5 text-center text-[10px] sm:text-[11px] font-semibold rounded-md transition-all truncate ${
                        active ? "bg-white text-black shadow-xs font-bold" : "text-gray-500 hover:text-black"
                      }`}
                      title={tab.id === "interactive_gradient" ? "Gradiente Reactivo" : tab.label}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* 1. MODO SÓLIDO */}
              {(!selectedItem.style?.backgroundType || selectedItem.style?.backgroundType === "solid" || selectedItem.style?.backgroundType === "default" || selectedItem.style?.backgroundType === "translucent" || selectedItem.style?.backgroundType?.startsWith("glass")) && (
                <div className="p-3 bg-gray-50 rounded-xl border space-y-2">
                  <ColorPickerInput
                    label="Color de Fondo"
                    value={selectedItem.style?.backgroundColor || "#ffffff"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, backgroundColor: val } })}
                    palette={palette}
                  />
                </div>
              )}

              {/* 2. MODO GRADIENTE REACTIVO (INTERACTIVO AL RATÓN) */}
              {(selectedItem.style?.backgroundType === "interactive_gradient" || selectedItem.style?.backgroundType === "interactive-gradient" || selectedItem.style?.backgroundType === "gradient") && (
                <div className="p-3 bg-gray-50 rounded-xl border space-y-3">
                  {/* Vista previa viva e interactiva */}
                  <div className="relative h-28 w-full rounded-xl overflow-hidden border border-gray-300 shadow-inner group cursor-crosshair">
                    <InteractiveGradientBackground
                      color1={selectedItem.style?.gradientFrom || selectedItem.style?.backgroundColor || "#090d16"}
                      color2={selectedItem.style?.gradientTo || "#3b82f6"}
                      intensity={selectedItem.style?.gradientIntensity || "medium"}
                      hasNoise={selectedItem.style?.gradientNoise !== false}
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-3 text-center">
                      <span className="text-[10px] font-mono tracking-wider uppercase text-white bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20 shadow-sm">
                        ✨ Vista Previa Interactiva
                      </span>
                      <span className="text-[9px] text-white/80 mt-1 font-medium drop-shadow-sm">
                        Mueve el cursor por aquí para ver la física de la luz
                      </span>
                    </div>
                  </div>

                  {/* Presets de diseño de alta gama */}
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Presets de Iluminación</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { label: "Cyber Blue", c1: "#090d16", c2: "#3b82f6" },
                        { label: "Aura Violet", c1: "#0c071e", c2: "#a855f7" },
                        { label: "Emerald Deep", c1: "#04140d", c2: "#10b981" },
                        { label: "Crimson Dark", c1: "#18060d", c2: "#f43f5e" },
                        { label: "Amber Glow", c1: "#160d04", c2: "#f59e0b" },
                        { label: "Luxe Light", c1: "#f1f5f9", c2: "#6366f1" },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => onUpdate({
                            style: {
                              ...selectedItem.style,
                              gradientFrom: preset.c1,
                              backgroundColor: preset.c1,
                              gradientTo: preset.c2,
                            }
                          })}
                          className="flex items-center gap-1.5 px-2 py-1.5 bg-white border border-gray-200 rounded-lg hover:border-gray-400 transition-all text-left group"
                        >
                          <div className="flex -space-x-1 shrink-0">
                            <span className="w-3 h-3 rounded-full border border-white shadow-xs" style={{ backgroundColor: preset.c1 }} />
                            <span className="w-3 h-3 rounded-full border border-white shadow-xs" style={{ backgroundColor: preset.c2 }} />
                          </div>
                          <span className="text-[10px] font-medium text-gray-700 truncate">{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <ColorPickerInput
                    label="Color 1: Fondo Base / Profundidad"
                    value={selectedItem.style?.gradientFrom || selectedItem.style?.backgroundColor || "#090d16"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, gradientFrom: val, backgroundColor: val } })}
                    palette={palette}
                  />

                  <ColorPickerInput
                    label="Color 2: Halo de Luz Reactivo (Sigue al Ratón)"
                    value={selectedItem.style?.gradientTo || "#3b82f6"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, gradientTo: val } })}
                    palette={palette}
                  />

                  {/* Intensidad del Reflejo */}
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">Intensidad del Reflejo</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "subtle", label: "Sutil" },
                        { id: "medium", label: "Medio" },
                        { id: "vibrant", label: "Vibrante" },
                      ].map((lvl) => {
                        const currentIntensity = selectedItem.style?.gradientIntensity || "medium";
                        const isCurrent = currentIntensity === lvl.id;
                        return (
                          <button
                            key={lvl.id}
                            type="button"
                            onClick={() => onUpdate({ style: { ...selectedItem.style, gradientIntensity: lvl.id } })}
                            className={`py-1.5 border rounded-md text-[11px] font-medium transition-colors ${
                              isCurrent ? "bg-black text-white font-bold" : "bg-white text-gray-700 hover:bg-gray-100"
                            }`}
                          >
                            {lvl.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Micro-Grano Anti-Banding */}
                  <div className="flex items-center justify-between pt-1 border-t border-gray-200">
                    <div>
                      <p className="text-[11px] font-semibold text-gray-800">Micro-Grano Cinematográfico</p>
                      <p className="text-[9px] text-gray-500">Elimina el banding mediante textura orgánica</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdate({ style: { ...selectedItem.style, gradientNoise: !(selectedItem.style?.gradientNoise !== false) } })}
                      className={`px-2.5 py-1 text-[10px] font-bold rounded-full transition-colors ${
                        selectedItem.style?.gradientNoise !== false ? "bg-emerald-600 text-white" : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {selectedItem.style?.gradientNoise !== false ? "Activo" : "Desactivado"}
                    </button>
                  </div>
                </div>
              )}

              {/* 3. MODO ESTAMPADO (2 Colores + Patrones estéticos y minimalistas) */}
              {selectedItem.style?.backgroundType === "pattern" && (
                <div className="p-3 bg-gray-50 rounded-xl border space-y-3">
                  {/* Selector de tipo de estampado */}
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Estampado Minimalista</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "dots", label: "Puntos" },
                        { id: "grid", label: "Cuadrícula" },
                        { id: "stripes", label: "Rayas" },
                        { id: "waves", label: "Ondulado" },
                        { id: "plus", label: "Cruces" },
                      ].map((pat) => (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() => onUpdate({ style: { ...selectedItem.style, patternType: pat.id } })}
                          className={`py-1.5 px-2 border rounded-md text-[11px] transition-colors ${
                            (selectedItem.style?.patternType || "dots") === pat.id
                              ? "bg-black text-white font-bold"
                              : "bg-white text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          {pat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ColorPickerInput
                    label="Color 1: Fondo Base"
                    value={selectedItem.style?.patternBg || selectedItem.style?.backgroundColor || "#ffffff"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, patternBg: val } })}
                    palette={palette}
                  />

                  <ColorPickerInput
                    label="Color 2: Estampado / Detalles"
                    value={selectedItem.style?.patternColor || "#cbd5e1"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, patternColor: val } })}
                    palette={palette}
                  />
                </div>
              )}

              {/* 4. MODO IMAGEN (Optimización WebP a resolución completa o GIF intacto hasta 5 MB) */}
              {selectedItem.style?.backgroundType === "image" && !(selectedItem.style?.backgroundImage?.startsWith("data:image/gif") || selectedItem.style?.backgroundImage?.toLowerCase().includes(".gif")) && (
                <div className="p-3 bg-gray-50 rounded-xl border space-y-3">
                  {/* Input de archivo oculto para imágenes */}
                  <input
                    ref={bgImageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml,image/gif"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;

                      if (!file.type.startsWith("image/") && !file.name?.toLowerCase().endsWith(".gif")) {
                        toast.error("Por favor, selecciona un archivo de imagen o GIF válido.");
                        e.target.value = "";
                        return;
                      }

                      const isGif = file.type === "image/gif" || file.name?.toLowerCase().endsWith(".gif");
                      if (isGif && file.size > 5 * 1024 * 1024) {
                        toast.error("El archivo GIF excede el tamaño máximo permitido de 5 MB.");
                        e.target.value = "";
                        return;
                      }

                      setIsUploadingBg(true);
                      const loadingToastId = toast.loading(isGif ? "Subiendo GIF animado (hasta 5 MB)..." : "Optimizando y convirtiendo a WebP...");

                      try {
                        const result = await processAndUploadBackgroundImage(file, user, selectedItem.style?.backgroundImage);
                        if (result && result.url) {
                          onUpdate({
                            style: {
                              ...selectedItem.style,
                              backgroundType: isGif ? "gif" : "image",
                              backgroundImage: result.url,
                              cropDesktop: null,
                              cropMobile: null,
                              backgroundFit: selectedItem.style?.backgroundFit || "contain",
                              backgroundPosition: selectedItem.style?.backgroundPosition || "center",
                              backgroundOverlay: selectedItem.style?.backgroundOverlay || "nada",
                              backgroundOverlayOpacity: selectedItem.style?.backgroundOverlayOpacity ?? 0.5,
                            },
                            viewports: {
                              ...(selectedItem.viewports || {}),
                              desktop: { ...(selectedItem.viewports?.desktop || {}), crop: null },
                              mobile: { ...(selectedItem.viewports?.mobile || {}), crop: null },
                            },
                          });

                          const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
                          toast.success(
                            isGif ? `GIF animado asignado con éxito (${sizeMb} MB)` : `Imagen WebP lista (${sizeMb} MB)`,
                            { id: loadingToastId }
                          );
                        }
                      } catch (err) {
                        console.error("Error optimizando imagen de fondo:", err);
                        toast.error(err.message || "Error al procesar la imagen de fondo", { id: loadingToastId });
                      } finally {
                        setIsUploadingBg(false);
                        e.target.value = "";
                      }
                    }}
                  />

                  {/* Vista previa o Caja de Carga */}
                  {selectedItem.style?.backgroundImage ? (
                    <div className="space-y-2">
                      <div className="relative h-32 w-full rounded-xl overflow-hidden border border-gray-300 shadow-inner group bg-neutral-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selectedItem.style.backgroundImage}
                          alt="Fondo de sección"
                          className="w-full h-full object-cover select-none"
                        />
                        {/* Simulación del overlay en la miniatura */}
                        {(selectedItem.style.backgroundOverlay === "oscurecer" || selectedItem.style.backgroundOverlay === "dark") && (
                          <div
                            className="absolute inset-0 bg-black pointer-events-none transition-opacity"
                            style={{ opacity: selectedItem.style.backgroundOverlayOpacity ?? 0.5 }}
                          />
                        )}
                        {(selectedItem.style.backgroundOverlay === "aclarar" || selectedItem.style.backgroundOverlay === "light") && (
                          <div
                            className="absolute inset-0 bg-white pointer-events-none transition-opacity"
                            style={{ opacity: selectedItem.style.backgroundOverlayOpacity ?? 0.6 }}
                          />
                        )}

                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white bg-black/70 backdrop-blur-xs px-2 py-0.5 rounded-md border border-white/20">
                            WEBP OPTIMIZADO
                          </span>
                        </div>

                        {/* Overlay hover con acciones */}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                          <button
                            type="button"
                            disabled={isUploadingBg}
                            onClick={() => bgImageInputRef.current?.click()}
                            className="px-2.5 py-1.5 bg-white text-black hover:bg-neutral-100 rounded-lg text-[11px] font-bold shadow-md flex items-center gap-1.5 transition-all"
                          >
                            <RefreshCw className={`w-3 h-3 ${isUploadingBg ? "animate-spin" : ""}`} />
                            <span>Cambiar</span>
                          </button>
                          <button
                            type="button"
                            disabled={isUploadingBg}
                            onClick={() => {
                              onUpdate({
                                style: {
                                  ...selectedItem.style,
                                  backgroundImage: "",
                                },
                              });
                              toast.success("Imagen de fondo eliminada");
                            }}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold shadow-md flex items-center gap-1.5 transition-all"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-gray-500 px-0.5">
                        <span className="truncate max-w-[200px] font-mono text-emerald-600 font-semibold">
                          ✓ WebP local · Cero Storage
                        </span>
                        <button
                          type="button"
                          onClick={() => bgImageInputRef.current?.click()}
                          className="text-blue-600 hover:underline font-semibold flex items-center gap-1"
                        >
                          <Upload className="w-2.5 h-2.5" />
                          <span>Reemplazar</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Dropzone vacío para subir */
                    <div
                      onClick={() => !isUploadingBg && bgImageInputRef.current?.click()}
                      className="border-2 border-dashed border-gray-300 hover:border-gray-500 rounded-xl p-4 text-center cursor-pointer bg-white transition-all group hover:bg-gray-50/50"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                          {isUploadingBg ? (
                            <Loader2 className="w-4 h-4 text-gray-700 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4 text-gray-600" />
                          )}
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-gray-800">
                            {isUploadingBg ? "Optimizando a WebP..." : "Subir Imagen (JPG, PNG, WebP)"}
                          </p>
                          <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                            Se comprime automáticamente a WebP a resolución completa sin ocupar espacio en la nube.
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-black text-white text-[10px] font-bold rounded-md group-hover:bg-gray-800 transition-colors shadow-2xs">
                          Seleccionar archivo
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Selector de Efecto / Superposición: Oscurecer, Aclarar o Nada */}
                  <div className="pt-2 border-t border-gray-200">
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1.5 flex items-center justify-between">
                      <span>Superposición / Contraste</span>
                      <span className="text-[10px] text-gray-500 font-normal">
                        {(selectedItem.style?.backgroundOverlay === "oscurecer" || selectedItem.style?.backgroundOverlay === "dark")
                          ? "Oscurecido (para texto blanco)"
                          : (selectedItem.style?.backgroundOverlay === "aclarar" || selectedItem.style?.backgroundOverlay === "light")
                          ? "Aclarado (para texto oscuro)"
                          : "Sin filtro (Original)"}
                      </span>
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "nada", label: "Nada", icon: "✨" },
                        { id: "oscurecer", label: "Oscurecer", icon: "🌙" },
                        { id: "aclarar", label: "Aclarar", icon: "☀️" },
                      ].map((opt) => {
                        const currentOverlay = selectedItem.style?.backgroundOverlay || "nada";
                        const isCurrent =
                          opt.id === "oscurecer"
                            ? (currentOverlay === "oscurecer" || currentOverlay === "dark")
                            : opt.id === "aclarar"
                            ? (currentOverlay === "aclarar" || currentOverlay === "light")
                            : (currentOverlay === "nada" || currentOverlay === "none" || !currentOverlay);

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdate({
                              style: {
                                ...selectedItem.style,
                                backgroundOverlay: opt.id,
                              }
                            })}
                            className={`py-2 px-2 border rounded-lg text-[11px] transition-all flex flex-col items-center gap-1 ${
                              isCurrent
                                ? "bg-black text-white border-black shadow-xs font-bold"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                            }`}
                          >
                            <span className="text-sm">{opt.icon}</span>
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Intensidad del filtro (si no es 'nada') */}
                  {(selectedItem.style?.backgroundOverlay === "oscurecer" ||
                    selectedItem.style?.backgroundOverlay === "dark" ||
                    selectedItem.style?.backgroundOverlay === "aclarar" ||
                    selectedItem.style?.backgroundOverlay === "light") && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between items-center text-[11px]">
                        <label className="font-semibold text-gray-700">Intensidad de la Capa</label>
                        <span className="font-mono text-gray-500 font-bold">
                          {Math.round((selectedItem.style?.backgroundOverlayOpacity ?? (selectedItem.style?.backgroundOverlay === "aclarar" || selectedItem.style?.backgroundOverlay === "light" ? 0.6 : 0.5)) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="0.9"
                        step="0.05"
                        value={selectedItem.style?.backgroundOverlayOpacity ?? (selectedItem.style?.backgroundOverlay === "aclarar" || selectedItem.style?.backgroundOverlay === "light" ? 0.6 : 0.5)}
                        onChange={(e) => onUpdate({
                          style: {
                            ...selectedItem.style,
                            backgroundOverlayOpacity: parseFloat(e.target.value),
                          }
                        })}
                        className="w-full accent-black cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Ajuste de la Imagen de Fondo: Sin recortar (contain), Cubrir (cover) o Ajustar al marco (fill) */}
                  <div className="pt-2 border-t border-gray-200">
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1.5 flex items-center justify-between">
                      <span>Ajuste de Imagen (Encuadre)</span>
                      <span className="text-[10px] text-gray-500 font-normal">
                        {selectedItem.style?.backgroundFit === "cover"
                          ? "Cubre todo el fondo"
                          : selectedItem.style?.backgroundFit === "fill"
                          ? "Ajustada al marco"
                          : "Sin recortar (100% entera)"}
                      </span>
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "contain", label: "Sin recortar", desc: "100% visible" },
                        { id: "cover", label: "Cubrir fondo", desc: "Llena sección" },
                        { id: "fill", label: "Al marco", desc: "Ajuste exacto" },
                      ].map((fitOpt) => {
                        const currentFit = selectedItem.style?.backgroundFit || "contain";
                        const isFitActive = currentFit === fitOpt.id;
                        return (
                          <button
                            key={fitOpt.id}
                            type="button"
                            onClick={() => onUpdate({
                              style: {
                                ...selectedItem.style,
                                backgroundFit: fitOpt.id,
                              }
                            })}
                            className={`p-1.5 border rounded-lg text-left transition-all ${
                              isFitActive
                                ? "bg-black text-white border-black shadow-xs font-bold"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                            }`}
                          >
                            <p className="text-[11px] font-semibold leading-tight">{fitOpt.label}</p>
                            <p className={`text-[9px] ${isFitActive ? "text-gray-300" : "text-gray-400"}`}>{fitOpt.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Posición del Fondo (Interactiva y por dispositivo Móvil / Ordenador) */}
                  <BackgroundImagePositioner
                    style={selectedItem.style}
                    viewports={selectedItem.viewports}
                    viewport={viewport}
                    onViewportChange={onViewportChange}
                    sectionId={selectedItem.id}
                    onUpdate={onUpdate}
                  />

                  {/* Altura / Frame Vertical de la Sección */}
                  <div className="pt-2 border-t border-gray-200 space-y-1.5">
                    <div className="flex justify-between items-center text-[11px]">
                      <label className="font-semibold text-gray-700">Altura del Frame Vertical</label>
                      <span className="font-mono text-gray-700 font-bold bg-gray-100 px-1.5 py-0.5 rounded text-[10px]">
                        {selectedItem.style?.minHeight
                          ? typeof selectedItem.style.minHeight === "number"
                            ? `${selectedItem.style.minHeight}px`
                            : selectedItem.style.minHeight
                          : "Automático"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[
                        { label: "Auto", val: 0 },
                        { label: "460px", val: 460 },
                        { label: "650px", val: 650 },
                        { label: "860px", val: 860 },
                        { label: "1000px", val: 1000 },
                      ].map((preset) => {
                        const currentVal = typeof selectedItem.style?.minHeight === "number" ? selectedItem.style.minHeight : 0;
                        const isPrActive = preset.val === 0 ? (!selectedItem.style?.minHeight || currentVal === 0) : currentVal === preset.val;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => onUpdate({
                              style: {
                                ...selectedItem.style,
                                minHeight: preset.val > 0 ? preset.val : undefined,
                              }
                            })}
                            className={`flex-1 py-1 text-[10px] rounded border font-semibold transition-all ${
                              isPrActive
                                ? "bg-black text-white border-black font-bold"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1200"
                      step="20"
                      value={typeof selectedItem.style?.minHeight === "number" ? selectedItem.style.minHeight : 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onUpdate({
                          style: {
                            ...selectedItem.style,
                            minHeight: val > 0 ? val : undefined,
                          }
                        });
                      }}
                      className="w-full accent-black cursor-pointer mt-1"
                    />
                  </div>
                </div>
              )}

              {/* 5. MODO GIF (Sube hasta 5 MB preservando todos los fotogramas y animación fluida) */}
              {(selectedItem.style?.backgroundType === "gif" || (selectedItem.style?.backgroundType === "image" && (selectedItem.style?.backgroundImage?.startsWith("data:image/gif") || selectedItem.style?.backgroundImage?.toLowerCase().includes(".gif")))) && (
                <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-200/70 space-y-3">
                  {/* Input de archivo oculto para GIFs */}
                  <input
                    ref={bgGifInputRef}
                    type="file"
                    accept="image/gif"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;

                      if (file.type !== "image/gif" && !file.name.toLowerCase().endsWith(".gif")) {
                        toast.error("Por favor, selecciona un archivo GIF animado válido (.gif).");
                        e.target.value = "";
                        return;
                      }

                      if (file.size > 5 * 1024 * 1024) {
                        toast.error("El archivo GIF excede el tamaño máximo permitido de 5 MB.");
                        e.target.value = "";
                        return;
                      }

                      setIsUploadingBg(true);
                      const loadingToastId = toast.loading("Subiendo GIF animado (hasta 5 MB)...");

                      try {
                        const result = await processAndUploadBackgroundImage(file, user, selectedItem.style?.backgroundImage);
                        if (result && result.url) {
                          onUpdate({
                            style: {
                              ...selectedItem.style,
                              backgroundType: "gif",
                              backgroundImage: result.url,
                              backgroundOverlay: selectedItem.style?.backgroundOverlay || "nada",
                              backgroundOverlayOpacity: selectedItem.style?.backgroundOverlayOpacity ?? 0.5,
                            },
                          });
                          const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
                          toast.success(`GIF animado subido con éxito (${sizeMb} MB)`, { id: loadingToastId });
                        }
                      } catch (err) {
                        console.error("Error al procesar GIF:", err);
                        toast.error(err.message || "Error al procesar el archivo GIF", { id: loadingToastId });
                      } finally {
                        setIsUploadingBg(false);
                        e.target.value = "";
                      }
                    }}
                  />

                  {/* Vista previa o Caja de Carga de GIF */}
                  {selectedItem.style?.backgroundImage ? (
                    <div className="space-y-2">
                      <div className="relative h-32 w-full rounded-xl overflow-hidden border border-purple-300 shadow-inner group bg-neutral-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selectedItem.style.backgroundImage}
                          alt="Fondo GIF de sección"
                          className="w-full h-full object-cover select-none"
                        />
                        {/* Simulación del overlay en la miniatura */}
                        {(selectedItem.style.backgroundOverlay === "oscurecer" || selectedItem.style.backgroundOverlay === "dark") && (
                          <div
                            className="absolute inset-0 bg-black pointer-events-none transition-opacity"
                            style={{ opacity: selectedItem.style.backgroundOverlayOpacity ?? 0.5 }}
                          />
                        )}
                        {(selectedItem.style.backgroundOverlay === "aclarar" || selectedItem.style.backgroundOverlay === "light") && (
                          <div
                            className="absolute inset-0 bg-white pointer-events-none transition-opacity"
                            style={{ opacity: selectedItem.style.backgroundOverlayOpacity ?? 0.6 }}
                          />
                        )}

                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white bg-purple-700/90 backdrop-blur-xs px-2 py-0.5 rounded-md border border-white/20">
                            GIF ANIMADO
                          </span>
                        </div>

                        {/* Overlay hover con acciones */}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                          <button
                            type="button"
                            disabled={isUploadingBg}
                            onClick={() => bgGifInputRef.current?.click()}
                            className="px-2.5 py-1.5 bg-white text-black hover:bg-neutral-100 rounded-lg text-[11px] font-bold shadow-md flex items-center gap-1.5 transition-all"
                          >
                            <RefreshCw className={`w-3 h-3 ${isUploadingBg ? "animate-spin" : ""}`} />
                            <span>Cambiar GIF</span>
                          </button>
                          <button
                            type="button"
                            disabled={isUploadingBg}
                            onClick={() => {
                              onUpdate({
                                style: {
                                  ...selectedItem.style,
                                  backgroundImage: "",
                                },
                              });
                              toast.success("GIF de fondo eliminado");
                            }}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold shadow-md flex items-center gap-1.5 transition-all"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-gray-500 px-0.5">
                        <span className="truncate max-w-[200px] font-mono text-purple-700 font-semibold">
                          ✓ GIF Animado · Cero Storage
                        </span>
                        <button
                          type="button"
                          onClick={() => bgGifInputRef.current?.click()}
                          className="text-purple-700 hover:underline font-semibold flex items-center gap-1"
                        >
                          <Upload className="w-2.5 h-2.5" />
                          <span>Reemplazar</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Dropzone vacío para subir GIF */
                    <div
                      onClick={() => !isUploadingBg && bgGifInputRef.current?.click()}
                      className="border-2 border-dashed border-purple-300 hover:border-purple-600 rounded-xl p-4 text-center cursor-pointer bg-white transition-all group hover:bg-purple-50/40"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-9 h-9 rounded-full bg-purple-100 flex items-center justify-center group-hover:scale-105 transition-transform text-purple-700">
                          {isUploadingBg ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-gray-800">
                            {isUploadingBg ? "Cargando GIF animado..." : "Subir GIF Animado (hasta 5 MB)"}
                          </p>
                          <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                            Conserva todos los fotogramas y la animación fluida en alta velocidad.
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-purple-700 text-white text-[10px] font-bold rounded-md group-hover:bg-purple-800 transition-colors shadow-2xs">
                          Seleccionar archivo .gif
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Selector de Efecto / Superposición: Oscurecer, Aclarar o Nada */}
                  <div className="pt-2 border-t border-purple-200/60">
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1.5 flex items-center justify-between">
                      <span>Superposición / Contraste</span>
                      <span className="text-[10px] text-gray-500 font-normal">
                        {(selectedItem.style?.backgroundOverlay === "oscurecer" || selectedItem.style?.backgroundOverlay === "dark")
                          ? "Oscurecido (para texto blanco)"
                          : (selectedItem.style?.backgroundOverlay === "aclarar" || selectedItem.style?.backgroundOverlay === "light")
                          ? "Aclarado (para texto oscuro)"
                          : "Sin filtro (Original)"}
                      </span>
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "nada", label: "Nada", icon: "✨" },
                        { id: "oscurecer", label: "Oscurecer", icon: "🌙" },
                        { id: "aclarar", label: "Aclarar", icon: "☀️" },
                      ].map((opt) => {
                        const currentOverlay = selectedItem.style?.backgroundOverlay || "nada";
                        const isCurrent =
                          opt.id === "oscurecer"
                            ? (currentOverlay === "oscurecer" || currentOverlay === "dark")
                            : opt.id === "aclarar"
                            ? (currentOverlay === "aclarar" || currentOverlay === "light")
                            : (currentOverlay === "nada" || currentOverlay === "none" || !currentOverlay);

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdate({
                              style: {
                                ...selectedItem.style,
                                backgroundOverlay: opt.id,
                              }
                            })}
                            className={`py-2 px-2 border rounded-lg text-[11px] transition-all flex flex-col items-center gap-1 ${
                              isCurrent
                                ? "bg-purple-800 text-white border-purple-800 shadow-xs font-bold"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-purple-50/50"
                            }`}
                          >
                            <span className="text-sm">{opt.icon}</span>
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Intensidad del filtro (si no es 'nada') */}
                  {(selectedItem.style?.backgroundOverlay === "oscurecer" ||
                    selectedItem.style?.backgroundOverlay === "dark" ||
                    selectedItem.style?.backgroundOverlay === "aclarar" ||
                    selectedItem.style?.backgroundOverlay === "light") && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex justify-between items-center text-[11px]">
                        <label className="font-semibold text-gray-700">Intensidad de la Capa</label>
                        <span className="font-mono text-gray-500 font-bold">
                          {Math.round((selectedItem.style?.backgroundOverlayOpacity ?? (selectedItem.style?.backgroundOverlay === "aclarar" || selectedItem.style?.backgroundOverlay === "light" ? 0.6 : 0.5)) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="0.9"
                        step="0.05"
                        value={selectedItem.style?.backgroundOverlayOpacity ?? (selectedItem.style?.backgroundOverlay === "aclarar" || selectedItem.style?.backgroundOverlay === "light" ? 0.6 : 0.5)}
                        onChange={(e) => onUpdate({
                          style: {
                            ...selectedItem.style,
                            backgroundOverlayOpacity: parseFloat(e.target.value),
                          }
                        })}
                        className="w-full accent-purple-700 cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Posición del Fondo (Interactiva y por dispositivo Móvil / Ordenador) */}
                  <BackgroundImagePositioner
                    style={selectedItem.style}
                    viewports={selectedItem.viewports}
                    viewport={viewport}
                    onViewportChange={onViewportChange}
                    sectionId={selectedItem.id}
                    onUpdate={onUpdate}
                  />
                </div>
              )}

              {/* Color de texto general de la sección */}
              <div className="pt-2 border-t border-gray-200">
                <ColorPickerInput
                  label="Color de Texto Predeterminado de la Sección"
                  value={selectedItem.style?.textColor || selectedItem.style?.color || ""}
                  onChange={(val) => onUpdate({ style: { ...selectedItem.style, textColor: val, color: val } })}
                  palette={palette}
                />
              </div>
            </div>

            {/* Espaciado / Altura de la sección (Interactivo en panel y en lienzo) */}
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/90 space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-gray-800">Espaciado de la Sección</label>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                  Lienzo & Inspector
                </span>
              </div>
              <p className="text-[11px] text-gray-500 leading-snug">
                Ajusta la separación arrastrando los divisores en el lienzo o usando los controles de precisión:
              </p>

              {/* Separación Superior (paddingTop) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-600 font-semibold text-[11px]">Separación Superior (paddingTop):</span>
                  <span className="font-mono font-bold text-neutral-900 bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs">
                    {typeof selectedItem.style?.paddingTop === "number"
                      ? `${selectedItem.style.paddingTop}px`
                      : "48px (Estándar)"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="0"
                    max="240"
                    step="4"
                    value={typeof selectedItem.style?.paddingTop === "number" ? selectedItem.style.paddingTop : 48}
                    onChange={(e) => onUpdate({
                      style: {
                        ...(selectedItem.style || {}),
                        paddingTop: Number(e.target.value),
                      }
                    })}
                    className="w-full accent-black cursor-pointer"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdate({
                        style: {
                          ...(selectedItem.style || {}),
                          paddingTop: 0,
                        }
                      })}
                      className="text-[10px] px-1.5 py-1 rounded bg-white border border-gray-200 hover:bg-gray-100 font-bold"
                      title="Quitar margen superior (0px)"
                    >
                      0px
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate({
                        style: {
                          ...(selectedItem.style || {}),
                          paddingTop: 48,
                        }
                      })}
                      className="text-[10px] px-1.5 py-1 rounded bg-white border border-gray-200 hover:bg-gray-100 font-semibold"
                      title="Espaciado estándar (48px)"
                    >
                      48px
                    </button>
                  </div>
                </div>
              </div>

              {/* Separación Inferior (paddingBottom) */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-600 font-semibold text-[11px]">Separación Inferior (paddingBottom):</span>
                  <span className="font-mono font-bold text-neutral-900 bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs">
                    {typeof selectedItem.style?.paddingBottom === "number"
                      ? `${selectedItem.style.paddingBottom}px`
                      : "48px (Estándar)"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="0"
                    max="240"
                    step="4"
                    value={typeof selectedItem.style?.paddingBottom === "number" ? selectedItem.style.paddingBottom : 48}
                    onChange={(e) => onUpdate({
                      style: {
                        ...(selectedItem.style || {}),
                        paddingBottom: Number(e.target.value),
                      }
                    })}
                    className="w-full accent-black cursor-pointer"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdate({
                        style: {
                          ...(selectedItem.style || {}),
                          paddingBottom: 0,
                        }
                      })}
                      className="text-[10px] px-1.5 py-1 rounded bg-white border border-gray-200 hover:bg-gray-100 font-bold"
                      title="Quitar margen inferior (0px)"
                    >
                      0px
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate({
                        style: {
                          ...(selectedItem.style || {}),
                          paddingBottom: 48,
                        }
                      })}
                      className="text-[10px] px-1.5 py-1 rounded bg-white border border-gray-200 hover:bg-gray-100 font-semibold"
                      title="Espaciado estándar (48px)"
                    >
                      48px
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Separador entre Secciones (Inferior) */}
            <div className="p-3.5 bg-gray-50 border rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Separador Inferior</span>
                </label>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-700 font-semibold">
                  {selectedItem.divider?.type === "blur"
                    ? "Difuminado"
                    : selectedItem.divider?.type === "line"
                    ? "Línea Sólida"
                    : ["waves", "zigzag", "curve", "slant", "triangle"].includes(selectedItem.divider?.type)
                    ? `Gráfico: ${selectedItem.divider?.type}`
                    : "Ninguno"}
                </span>
              </div>

              {/* Botones de Estilo de Separador */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "none", label: "Ninguno", icon: "❌" },
                  { id: "blur", label: "Difuminado", icon: "🌫️" },
                  { id: "line", label: "Línea", icon: "➖" },
                  { id: "waves", label: "Gráfico", icon: "〰️" },
                ].map((s) => {
                  const currentType = selectedItem.divider?.type || "none";
                  const isCurActive = s.id === "none"
                    ? currentType === "none"
                    : s.id === "waves"
                    ? ["waves", "zigzag", "curve", "slant", "triangle"].includes(currentType)
                    : currentType === s.id;

                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        const newType = s.id;
                        const newDivider = {
                          ...(selectedItem.divider || {}),
                          type: newType,
                        };
                        onUpdate({
                          divider: newDivider,
                          style: {
                            ...(selectedItem.style || {}),
                            divider: newDivider,
                          },
                        });
                      }}
                      className={`p-2 rounded-lg border text-center transition-all ${
                        isCurActive
                          ? "bg-black text-white border-black font-bold shadow-xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <span className="text-xs block mb-0.5">{s.icon}</span>
                      <span className="text-[10px] block font-semibold truncate">{s.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Subopciones para Difuminado */}
              {selectedItem.divider?.type === "blur" && (
                <div className="space-y-2 pt-2 border-t border-gray-200 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-gray-600 font-semibold">Altura del Difuminado:</span>
                    <span className="font-mono font-bold text-gray-900 bg-white px-2 py-0.5 rounded border">
                      {selectedItem.divider?.blurHeight || 56}px
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[36, 56, 80, 110].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => {
                          const newDivider = {
                            ...(selectedItem.divider || {}),
                            blurHeight: h,
                          };
                          onUpdate({
                            divider: newDivider,
                            style: {
                              ...(selectedItem.style || {}),
                              divider: newDivider,
                            },
                          });
                        }}
                        className={`py-1 text-[10px] rounded border ${
                          (selectedItem.divider?.blurHeight || 56) === h
                            ? "bg-black text-white font-bold"
                            : "bg-white hover:bg-gray-100"
                        }`}
                      >
                        {h}px
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Subopciones para Línea Sólida */}
              {selectedItem.divider?.type === "line" && (
                <div className="space-y-2 pt-2 border-t border-gray-200 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-gray-600 font-semibold">Grosor de Línea (Semi gruesa):</span>
                    <span className="font-mono font-bold text-gray-900 bg-white px-2 py-0.5 rounded border">
                      {selectedItem.divider?.lineThickness || 3}px
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[2, 3, 4, 6].map((th) => (
                      <button
                        key={th}
                        type="button"
                        onClick={() => {
                          const newDivider = {
                            ...(selectedItem.divider || {}),
                            lineThickness: th,
                          };
                          onUpdate({
                            divider: newDivider,
                            style: {
                              ...(selectedItem.style || {}),
                              divider: newDivider,
                            },
                          });
                        }}
                        className={`py-1 text-[10px] rounded border ${
                          (selectedItem.divider?.lineThickness || 3) === th
                            ? "bg-black text-white font-bold"
                            : "bg-white hover:bg-gray-100"
                        }`}
                      >
                        {th}px
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-gray-600 font-semibold">Estilo de Anchura:</span>
                    <div className="flex items-center gap-1">
                      {[
                        { id: "full", label: "100%" },
                        { id: "contained", label: "Contenida" },
                        { id: "fade_edges", label: "Fade" },
                      ].map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            const newDivider = {
                              ...(selectedItem.divider || {}),
                              lineWidth: w.id,
                            };
                            onUpdate({
                              divider: newDivider,
                              style: {
                                ...(selectedItem.style || {}),
                                divider: newDivider,
                              },
                            });
                          }}
                          className={`px-2 py-0.5 text-[10px] rounded border ${
                            (selectedItem.divider?.lineWidth || "full") === w.id
                              ? "bg-black text-white font-bold"
                              : "bg-white hover:bg-gray-100"
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Subopciones para Gráfico (Olas, Zigzag, etc.) */}
              {["waves", "zigzag", "curve", "slant", "triangle"].includes(selectedItem.divider?.type) && (
                <div className="space-y-2 pt-2 border-t border-gray-200 text-xs">
                  <span className="text-[11px] text-gray-600 font-semibold block">Forma Gráfica:</span>
                  <div className="grid grid-cols-5 gap-1">
                    {[
                      { id: "waves", label: "Olas" },
                      { id: "zigzag", label: "Zigzag" },
                      { id: "curve", label: "Curva" },
                      { id: "slant", label: "Diagonal" },
                      { id: "triangle", label: "Pico" },
                    ].map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          const newDivider = {
                            ...(selectedItem.divider || {}),
                            type: g.id,
                          };
                          onUpdate({
                            divider: newDivider,
                            style: {
                              ...(selectedItem.style || {}),
                              divider: newDivider,
                            },
                          });
                        }}
                        className={`py-1 px-1 text-[10px] rounded border text-center ${
                          selectedItem.divider?.type === g.id
                            ? "bg-black text-white font-bold"
                            : "bg-white hover:bg-gray-100"
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-gray-600 font-semibold">Altura del Gráfico:</span>
                    <span className="font-mono font-bold text-gray-900 bg-white px-2 py-0.5 rounded border">
                      {selectedItem.divider?.graphicHeight || 48}px
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[28, 48, 72, 96].map((gh) => (
                      <button
                        key={gh}
                        type="button"
                        onClick={() => {
                          const newDivider = {
                            ...(selectedItem.divider || {}),
                            graphicHeight: gh,
                          };
                          onUpdate({
                            divider: newDivider,
                            style: {
                              ...(selectedItem.style || {}),
                              divider: newDivider,
                            },
                          });
                        }}
                        className={`py-1 text-[10px] rounded border ${
                          (selectedItem.divider?.graphicHeight || 48) === gh
                            ? "bg-black text-white font-bold"
                            : "bg-white hover:bg-gray-100"
                        }`}
                      >
                        {gh}px
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Forma de las esquinas de la sección */}
            <div>
              <label className="block text-xs font-bold text-gray-800 mb-1.5">Forma de la Sección</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdate({ style: { ...selectedItem.style, borderRadius: "" } })}
                  className={`py-2 px-3 border rounded-lg text-xs transition-colors ${
                    !selectedItem.style?.borderRadius ? "bg-black text-white font-bold" : "hover:bg-gray-50"
                  }`}
                >
                  Borde Recto
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ style: { ...selectedItem.style, borderRadius: "rounded-3xl mx-4 shadow-sm" } })}
                  className={`py-2 px-3 border rounded-lg text-xs transition-colors ${
                    selectedItem.style?.borderRadius ? "bg-black text-white font-bold" : "hover:bg-gray-50"
                  }`}
                >
                  Tarjeta Curva
                </button>
              </div>
            </div>

            {/* Movimiento y ScrollTrigger (GSAP) */}
            <div className="p-3 bg-gray-50 rounded-xl border space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-gray-600" />
                  <span>Efecto de Scroll (GSAP ScrollTrigger)</span>
                </label>
                <span className="text-[10px] text-gray-500 font-mono uppercase">
                  {selectedItem.animation?.type || "none"}
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                Añade dinamismo suave coordinado con el scroll:
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "none", label: "None", desc: "Estático, sin movimiento" },
                  { id: "subtle", label: "Subtle", desc: "Aparición suave (fade sutil)" },
                  { id: "tactile", label: "Tactile", desc: "Respuesta táctil suave" },
                  { id: "parallax-slow", label: "Parallax", desc: "Scroll flotante" },
                ].map((anim) => {
                  const isSelected = (selectedItem.animation?.type || "none") === anim.id ||
                    (anim.id === "subtle" && selectedItem.animation?.type === "fade-up") ||
                    (anim.id === "tactile" && selectedItem.animation?.type === "subtle-scale");
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() => onUpdate({ animation: { ...(selectedItem.animation || {}), type: anim.id } })}
                      className={`p-2 border rounded-lg text-left transition-all ${
                        isSelected
                          ? "bg-black text-white border-black ring-1 ring-black shadow-xs font-bold"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <p className="text-xs font-semibold">{anim.label}</p>
                      <p className={`text-[10px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{anim.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Forma de las tarjetas / fotos para secciones de Categorías o Productos */}
            {(selectedItem.type === SECTION_TYPES.FEATURED_PRODUCTS || selectedItem.type === "featured_products" || selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS || selectedItem.type === "on_demand_products" || selectedItem.type === SECTION_TYPES.CATEGORIES || selectedItem.type === "categories") && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                    Forma de {selectedItem.type === SECTION_TYPES.CATEGORIES ? "las Categorías" : (selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS || selectedItem.type === "on_demand_products" ? "los Productos Bajo Pedido" : "los Productos Destacados")}
                  </h4>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">
                    {selectedItem.style?.cardShape === "cuadrado_redondeado" ? "cuadrado_sin_bordes" : (selectedItem.style?.cardShape || "cuadrado_sin_bordes")}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500">
                  Elige la forma geométrica para mostrar {selectedItem.type === SECTION_TYPES.CATEGORIES ? "las categorías" : (selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS || selectedItem.type === "on_demand_products" ? "los productos bajo pedido" : "los productos destacados")}:
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {(selectedItem.type === SECTION_TYPES.CATEGORIES ? CATEGORY_SHAPE_OPTIONS : SHAPE_OPTIONS).map((sh) => {
                    const rawShape = selectedItem.style?.cardShape;
                    const currentShape = (rawShape === "cuadrado_redondeado" || rawShape === "cuadrado_esquinas" || rawShape === "cuadrado")
                      ? "cuadrado_sin_bordes"
                      : (rawShape || "cuadrado_sin_bordes");
                    const isSelected = currentShape === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => {
                          const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                            ...cont,
                            elements: (cont.elements || []).map((el) => {
                              if (el.type === ELEMENT_TYPES.PRODUCT_GRID || el.type === ELEMENT_TYPES.CATEGORY_GRID) {
                                return {
                                  ...el,
                                  style: { ...(el.style || {}), cardShape: sh.id },
                                };
                              }
                              return el;
                            }),
                          }));
                          onUpdate({
                            style: { ...selectedItem.style, cardShape: sh.id },
                            containers: updatedContainers,
                          });
                        }}
                        className={`p-2.5 border rounded-xl text-left transition-all flex flex-col justify-between ${
                          isSelected
                            ? "bg-black text-white border-black ring-1 ring-black shadow-xs"
                            : "bg-white text-gray-800 hover:bg-gray-100 border-gray-200"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className="text-base leading-none">{sh.icon}</span>
                          {isSelected && <span className="text-[9px] bg-white/20 px-1 rounded">Activo</span>}
                        </div>
                        <span className="text-xs font-bold leading-tight">{sh.label}</span>
                        <span className={`text-[10px] mt-0.5 ${isSelected ? "text-gray-300" : "text-gray-400"}`}>
                          {sh.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* GESTIÓN DE BLOQUES DE CATEGORÍAS (CUANDO LA SECCIÓN ES CATEGORÍAS) */}
            {/* GESTIÓN DE BLOQUES DE MARCAS Y CATEGORÍAS (CUANDO LA SECCIÓN ES CATEGORÍAS) */}
            {(selectedItem.type === SECTION_TYPES.CATEGORIES || selectedItem.type === "categories") && (() => {
              const catGridEl = (selectedItem.containers || [])
                .flatMap(c => c.elements || [])
                .find(el => el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid");

              if (!catGridEl) return null;

              const storeCats = sharedData?.categories || [];
              const customCats = catGridEl.content?.customCategories || [];

              const customById = new Map();
              const customBySlug = new Map();
              customCats.forEach(c => {
                if (c.id) customById.set(c.id, c);
                if (c.slug) customBySlug.set(c.slug, c);
              });

              // 1. Catálogo original con modificaciones aplicadas
              const mergedStoreCats = storeCats.map(c => {
                const override = (c.id && customById.get(c.id)) || (c.slug && customBySlug.get(c.slug));
                return override ? { ...c, ...override, isOverridden: true } : c;
              });

              // 2. Elementos puramente personalizados
              const storeIds = new Set(storeCats.map(c => c.id));
              const storeSlugs = new Set(storeCats.map(c => c.slug).filter(Boolean));
              const uniqueCustom = customCats.filter(c => (!c.id || !storeIds.has(c.id)) && (!c.slug || !storeSlugs.has(c.slug)));

              let allAvailable = [...mergedStoreCats, ...uniqueCustom];

              // Orden si existe
              const categoryOrder = catGridEl.content?.categoryOrder;
              if (Array.isArray(categoryOrder) && categoryOrder.length > 0) {
                const orderMap = new Map(categoryOrder.map((id, index) => [id, index]));
                allAvailable.sort((a, b) => {
                  const indexA = orderMap.has(a.id) ? orderMap.get(a.id) : 9999;
                  const indexB = orderMap.has(b.id) ? orderMap.get(b.id) : 9999;
                  return indexA - indexB;
                });
              }

              const selectedIds = catGridEl.content?.selectedCategoryIds;

              const updateCatGridElement = (newElementContent) => {
                const updatedContainers = (selectedItem.containers || []).map(cont => ({
                  ...cont,
                  elements: (cont.elements || []).map(el => {
                    if (el.id === catGridEl.id || el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid") {
                      return {
                        ...el,
                        content: {
                          ...(el.content || {}),
                          ...newElementContent,
                        },
                      };
                    }
                    return el;
                  }),
                }));
                onUpdate({ containers: updatedContainers });
              };

              return (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Carrusel de Categorías</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatInlineItem(null);
                        setNewCatName("");
                        setNewCatSlug("");
                        setNewCatImage("");
                        setShowAddCatInline(!showAddCatInline);
                      }}
                      className="px-2 py-1 bg-black text-white hover:bg-neutral-800 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{showAddCatInline ? "Cerrar" : "Añadir Categoría"}</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-gray-500">
                    Selecciona qué categorías o colecciones mostrar en este carrusel, edita sus fotos y nombres, o añade nuevas:
                  </p>

                  {/* FORMULARIO DESPLEGABLE PARA AÑADIR O EDITAR CATEGORÍA */}
                  {showAddCatInline && (
                    <div className="p-3 bg-white rounded-xl border border-emerald-300 space-y-2.5 shadow-xs animate-in fade-in-50 duration-150">
                      <div className="flex items-center justify-between border-b pb-1.5">
                        <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                          {editingCatInlineItem ? <Pencil className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          <span>{editingCatInlineItem ? "Editar Categoría" : "Nueva Categoría"}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddCatInline(false);
                            setEditingCatInlineItem(null);
                          }}
                          className="text-gray-400 hover:text-black text-xs"
                        >
                          ✕
                        </button>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Nombre de la Categoría:</label>
                        <input
                          type="text"
                          value={newCatName}
                          onChange={(e) => {
                            setNewCatName(e.target.value);
                            if (!editingCatInlineItem && (!newCatSlug || newCatSlug === newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"))) {
                              setNewCatSlug(e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"));
                            }
                          }}
                          placeholder="Ej: Aura Studio, Atelier Nord..."
                          className="w-full p-1.5 border rounded-lg text-xs font-semibold text-gray-900"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Ruta / Enlace:</label>
                        <input
                          type="text"
                          value={newCatSlug}
                          onChange={(e) => setNewCatSlug(e.target.value)}
                          placeholder="aura-studio"
                          className="w-full p-1.5 border rounded-lg text-xs font-mono text-gray-900"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Logo / Foto de la Categoría:</label>
                        {newCatImage ? (
                          <div className="flex items-center gap-2 p-1.5 border rounded-lg bg-gray-50">
                            <img src={newCatImage} alt="" className="w-10 h-10 rounded object-cover border shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-[10px] text-emerald-600 font-semibold">✓ Imagen cargada</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setNewCatImage("")}
                              className="text-xs text-red-500 hover:text-red-700 p-1"
                              title="Quitar foto"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => catInlineImageInputRef.current?.click()}
                            className="w-full py-2 px-3 border border-dashed border-gray-300 hover:border-black rounded-lg text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
                          >
                            <Upload className="w-3.5 h-3.5 text-gray-500" />
                            <span>Subir foto desde este dispositivo</span>
                          </button>
                        )}
                        <input
                          type="text"
                          value={newCatImage}
                          onChange={(e) => setNewCatImage(e.target.value)}
                          placeholder="O pega URL (https://...)"
                          className="w-full mt-1.5 p-1.5 border rounded-lg text-[11px] font-mono text-gray-900"
                        />
                      </div>

                      <input
                        ref={catInlineImageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const isGif = file.type === "image/gif" || file.name?.toLowerCase().endsWith(".gif");
                          if (isGif && file.size > 5 * 1024 * 1024) {
                            toast.error("El archivo GIF excede el límite máximo de 5 MB.");
                            return;
                          }
                          try {
                            if (isGif) {
                              const res = await processAndUploadBackgroundImage(file, user);
                              if (res?.url) {
                                setNewCatImage(res.url);
                                toast.success("GIF animado de categoría listo.");
                              }
                              return;
                            }
                            const opt = await optimizeImage(file, { maxWidth: 800, maxHeight: 800, quality: 0.82, folder: "categories", user });
                            setNewCatImage(opt.url || opt.dataUrl);
                            toast.success("Foto de categoría optimizada a WebP.");
                          } catch (err) {
                            console.error(err);
                            toast.error("Error al procesar la imagen");
                          } finally {
                            if (e.target) e.target.value = "";
                          }
                        }}
                      />

                      <label className="flex items-center gap-1.5 text-[10px] text-gray-600 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={saveToStoreGlobal}
                          onChange={(e) => setSaveToStoreGlobal(e.target.checked)}
                          className="rounded text-emerald-600"
                        />
                        <span>Sincronizar con catálogo de Firestore</span>
                      </label>

                      <button
                        type="button"
                        disabled={isSubmittingCat || !newCatName.trim()}
                        onClick={async () => {
                          setIsSubmittingCat(true);
                          try {
                            const slug = (newCatSlug.trim() || newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-")).replace(/^\/+/, "");
                            const img = newCatImage.trim() || "";

                            if (editingCatInlineItem) {
                              // Edición de marca existente
                              const existsInCustom = customCats.some(c => c.id === editingCatInlineItem.id || c.slug === editingCatInlineItem.slug);
                              let updatedCustom;
                              if (existsInCustom) {
                                updatedCustom = customCats.map(c => {
                                  if (c.id === editingCatInlineItem.id || c.slug === editingCatInlineItem.slug) {
                                    return { ...c, id: editingCatInlineItem.id, name: newCatName.trim(), slug, image: img };
                                  }
                                  return c;
                                });
                              } else {
                                updatedCustom = [...customCats, { id: editingCatInlineItem.id, name: newCatName.trim(), slug, image: img }];
                              }

                              updateCatGridElement({ customCategories: updatedCustom });

                              if (saveToStoreGlobal && !editingCatInlineItem.id?.startsWith("cat_custom_")) {
                                try {
                                  await updateAdminCategory(editingCatInlineItem.id, { name: newCatName.trim(), slug, image: img }, user);
                                } catch (e) {
                                  console.warn("Could not sync with store global:", e);
                                }
                              }

                              toast.success(`Categoría "${newCatName}" actualizada.`);
                            } else {
                              // Creación de nueva categoría
                              const catObj = {
                                name: newCatName.trim(),
                                slug,
                                image: img,
                                active: true,
                              };

                              let createdDoc = null;
                              if (saveToStoreGlobal) {
                                try {
                                  createdDoc = await createAdminCategory(catObj, user);
                                } catch (e) {
                                  console.warn("Could not save to store global:", e);
                                }
                              }

                              const finalId = createdDoc?.id || `cat_custom_${Date.now()}`;
                              const newCatItem = { id: finalId, name: catObj.name, slug: catObj.slug, image: catObj.image };
                              const updatedCustom = [...customCats, newCatItem];

                              let updatedSelected = catGridEl.content?.selectedCategoryIds;
                              if (Array.isArray(updatedSelected)) {
                                updatedSelected = [...updatedSelected, finalId];
                              }

                              updateCatGridElement({
                                customCategories: updatedCustom,
                                ...(updatedSelected ? { selectedCategoryIds: updatedSelected } : {}),
                              });

                              toast.success(`Categoría "${newCatName}" añadida al carrusel.`);
                            }

                            setNewCatName("");
                            setNewCatSlug("");
                            setNewCatImage("");
                            setEditingCatInlineItem(null);
                            setShowAddCatInline(false);
                          } catch (err) {
                            console.error(err);
                            toast.error("Error al procesar la categoría");
                          } finally {
                            setIsSubmittingCat(false);
                          }
                        }}
                        className="w-full py-1.5 bg-black text-white rounded-lg text-xs font-bold hover:bg-neutral-800 disabled:opacity-50 transition-colors"
                      >
                        {isSubmittingCat ? "Guardando..." : editingCatInlineItem ? "Guardar Cambios" : "Añadir al Carrusel"}
                      </button>
                    </div>
                  )}

                  {/* LISTADO DE CATEGORÍAS */}
                  {allAvailable.length === 0 ? (
                    <div className="p-3 bg-white rounded-lg border text-center text-[11px] text-gray-500">
                      No hay categorías creadas aún. Usa el botón "+ Añadir Categoría" para crear la primera.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {allAvailable.map((cat, idx) => {
                        const isCustom = uniqueCustom.some(c => c.id === cat.id);
                        const isOverridden = Boolean(cat.isOverridden);
                        const isSelected = Array.isArray(selectedIds)
                          ? selectedIds.includes(cat.id)
                          : true;

                        const catImg = cat.image || cat.imageUrl || cat.logo || "";

                        return (
                          <div
                            key={cat.id || cat.slug || idx}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-2 transition-all ${
                              isSelected
                                ? "bg-white border-gray-300 shadow-2xs"
                                : "bg-gray-100/60 border-gray-200 opacity-60"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {catImg ? (
                                <img
                                  src={catImg}
                                  alt=""
                                  className="w-7 h-7 rounded-md object-cover border shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-md bg-gray-100 flex items-center justify-center border shrink-0 text-gray-400">
                                  <Sparkles className="w-3.5 h-3.5" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-gray-900 truncate">{cat.name}</p>
                                  <span className={`text-[8px] px-1 py-0.2 rounded font-medium ${
                                    isCustom ? "bg-purple-100 text-purple-700" : isOverridden ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
                                  }`}>
                                    {isCustom ? "Custom" : isOverridden ? "Editada" : "Catálogo"}
                                  </span>
                                </div>
                                <span className="text-[9px] text-gray-400 font-mono truncate block">
                                  /{cat.slug || cat.id}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              {/* Reordenar */}
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  const newItems = [...allAvailable];
                                  const temp = newItems[idx];
                                  newItems[idx] = newItems[idx - 1];
                                  newItems[idx - 1] = temp;
                                  const newOrder = newItems.map(c => c.id);
                                  updateCatGridElement({ categoryOrder: newOrder });
                                }}
                                className="p-1 rounded text-gray-400 hover:text-black disabled:opacity-20"
                                title="Mover antes"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === allAvailable.length - 1}
                                onClick={() => {
                                  const newItems = [...allAvailable];
                                  const temp = newItems[idx];
                                  newItems[idx] = newItems[idx + 1];
                                  newItems[idx + 1] = temp;
                                  const newOrder = newItems.map(c => c.id);
                                  updateCatGridElement({ categoryOrder: newOrder });
                                }}
                                className="p-1 rounded text-gray-400 hover:text-black disabled:opacity-20"
                                title="Mover después"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>

                              {/* Editar */}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatInlineItem(cat);
                                  setNewCatName(cat.name || "");
                                  setNewCatSlug(cat.slug || cat.id || "");
                                  setNewCatImage(cat.image || cat.imageUrl || cat.logo || "");
                                  setSaveToStoreGlobal(!isCustom && !cat.id?.startsWith("cat_custom_"));
                                  setShowAddCatInline(true);
                                }}
                                className="p-1 rounded text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                                title="Editar marca"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>

                              {/* Toggle botón */}
                              <button
                                type="button"
                                onClick={() => {
                                  let newIds;
                                  if (!Array.isArray(selectedIds)) {
                                    newIds = isSelected
                                      ? allAvailable.map(c => c.id).filter(id => id !== cat.id)
                                      : allAvailable.map(c => c.id);
                                  } else {
                                    newIds = isSelected
                                      ? selectedIds.filter(id => id !== cat.id)
                                      : [...selectedIds, cat.id];
                                  }
                                  updateCatGridElement({ selectedCategoryIds: newIds });
                                }}
                                className={`p-1 rounded-md text-[10px] font-bold transition-colors ${
                                  isSelected
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "bg-gray-200 text-gray-500 hover:bg-gray-300"
                                }`}
                                title={isSelected ? "Ocultar" : "Mostrar"}
                              >
                                {isSelected ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              </button>

                              {/* Borrar o restaurar si es personalizada/editada */}
                              {(isCustom || isOverridden) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = customCats.filter(c => c.id !== cat.id && c.slug !== cat.slug);
                                    let newSel = selectedIds;
                                    if (isCustom && Array.isArray(newSel)) {
                                      newSel = newSel.filter(id => id !== cat.id);
                                    }
                                    updateCatGridElement({
                                      customCategories: updated,
                                      ...(newSel ? { selectedCategoryIds: newSel } : {}),
                                    });
                                    toast.success(isCustom ? "Marca eliminada." : "Marca restablecida.");
                                  }}
                                  className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title={isCustom ? "Eliminar" : "Restablecer al catálogo"}
                                >
                                  {isCustom ? <Trash2 className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Colores de las Categorías y Botones */}
                  <div className="pt-3 border-t border-gray-200 space-y-2.5">
                    <h5 className="font-bold text-[11px] text-gray-800 uppercase tracking-wide flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-blue-600" />
                      <span>Colores de Tarjetas y Botones</span>
                    </h5>
                    <div className="space-y-2">
                      <ColorPickerInput
                        label="Fondo de la Sección"
                        value={selectedItem.style?.backgroundColor || ""}
                        onChange={(val) => {
                          onUpdate({
                            style: { ...selectedItem.style, backgroundColor: val, backgroundType: "solid", isCustomBgColor: true },
                          });
                        }}
                        palette={palette}
                      />
                      <ColorPickerInput
                        label="Fondo de las Tarjetas"
                        value={catGridEl.style?.cardBgColor || selectedItem.style?.cardBgColor || ""}
                        onChange={(val) => {
                          const updatedContainers = (selectedItem.containers || []).map(cont => ({
                            ...cont,
                            elements: (cont.elements || []).map(el => {
                              if (el.id === catGridEl.id || el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid") {
                                return {
                                  ...el,
                                  style: { ...(el.style || {}), cardBgColor: val },
                                  content: { ...(el.content || {}), cardBgColor: val },
                                };
                              }
                              return el;
                            }),
                          }));
                          onUpdate({
                            style: { ...selectedItem.style, cardBgColor: val },
                            containers: updatedContainers,
                          });
                        }}
                        palette={palette}
                      />
                      <ColorPickerInput
                        label="Texto / Título de Categorías"
                        value={catGridEl.style?.cardTextColor || selectedItem.style?.cardTextColor || ""}
                        onChange={(val) => {
                          const updatedContainers = (selectedItem.containers || []).map(cont => ({
                            ...cont,
                            elements: (cont.elements || []).map(el => {
                              if (el.id === catGridEl.id || el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid") {
                                return {
                                  ...el,
                                  style: { ...(el.style || {}), cardTextColor: val },
                                  content: { ...(el.content || {}), cardTextColor: val },
                                };
                              }
                              return el;
                            }),
                          }));
                          onUpdate({
                            style: { ...selectedItem.style, cardTextColor: val },
                            containers: updatedContainers,
                          });
                        }}
                        palette={palette}
                      />
                      <ColorPickerInput
                        label="Color de Acento / Hover / Botón"
                        value={catGridEl.style?.accentColor || catGridEl.style?.buttonBgColor || selectedItem.style?.accentColor || ""}
                        onChange={(val) => {
                          const updatedContainers = (selectedItem.containers || []).map(cont => ({
                            ...cont,
                            elements: (cont.elements || []).map(el => {
                              if (el.id === catGridEl.id || el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid") {
                                return {
                                  ...el,
                                  style: { ...(el.style || {}), accentColor: val, buttonBgColor: val },
                                  content: { ...(el.content || {}), accentColor: val, buttonBgColor: val },
                                };
                              }
                              return el;
                            }),
                          }));
                          onUpdate({
                            style: { ...selectedItem.style, accentColor: val, buttonBgColor: val },
                            containers: updatedContainers,
                          });
                        }}
                        palette={palette}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* COLORES DE BOTONES PARA SECCIONES DE PRODUCTOS */}
            {(selectedItem.type === SECTION_TYPES.FEATURED_PRODUCTS || selectedItem.type === "featured_products" || selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS || selectedItem.type === "on_demand_products" || (selectedItem.containers || []).some(c => (c.elements || []).some(e => e.type === ELEMENT_TYPES.PRODUCT_GRID || e.type === "product_grid"))) && (() => {
              const prodGridEl = (selectedItem.containers || [])
                .flatMap(c => c.elements || [])
                .find(el => el.type === ELEMENT_TYPES.PRODUCT_GRID || el.type === "product_grid");

              const currentBtnBg = prodGridEl?.style?.buttonBgColor || selectedItem.style?.buttonBgColor || "";
              const currentBtnText = prodGridEl?.style?.buttonTextColor || selectedItem.style?.buttonTextColor || "";

              return (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-gray-600" />
                      <span>Colores del Botón de Productos (+)</span>
                    </h4>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Personaliza el fondo y texto del botón de añadir a la cesta para todas las tarjetas de esta sección:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ColorPickerInput
                      label="Fondo del Botón (+)"
                      value={currentBtnBg}
                      onChange={(val) => {
                        const updatedContainers = (selectedItem.containers || []).map(cont => ({
                          ...cont,
                          elements: (cont.elements || []).map(el => {
                            if (el.type === ELEMENT_TYPES.PRODUCT_GRID || el.type === "product_grid") {
                              return {
                                ...el,
                                style: { ...(el.style || {}), buttonBgColor: val },
                                content: { ...(el.content || {}), buttonBgColor: val },
                              };
                            }
                            return el;
                          }),
                        }));
                        onUpdate({
                          style: { ...selectedItem.style, buttonBgColor: val },
                          containers: updatedContainers,
                        });
                      }}
                      palette={palette}
                    />
                    <ColorPickerInput
                      label="Texto del Botón (+)"
                      value={currentBtnText}
                      onChange={(val) => {
                        const updatedContainers = (selectedItem.containers || []).map(cont => ({
                          ...cont,
                          elements: (cont.elements || []).map(el => {
                            if (el.type === ELEMENT_TYPES.PRODUCT_GRID || el.type === "product_grid") {
                              return {
                                ...el,
                                style: { ...(el.style || {}), buttonTextColor: val },
                                content: { ...(el.content || {}), buttonTextColor: val },
                              };
                            }
                            return el;
                          }),
                        }));
                        onUpdate({
                          style: { ...selectedItem.style, buttonTextColor: val },
                          containers: updatedContainers,
                        });
                      }}
                      palette={palette}
                    />
                  </div>
                </div>
              );
            })()}

            {/* ALINEACIÓN UNIVERSAL DE LA SECCIÓN */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-gray-800">Alineación del Contenido / Bloques</label>
                <span className="text-[10px] text-gray-500 font-mono uppercase">
                  {selectedItem.style?.alignment || "center"}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mb-2">
                Alinea todos los títulos, tarjetas y elementos de esta sección de forma coordinada:
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Izquierda", val: "left", Icon: AlignLeft },
                  { label: "Centro", val: "center", Icon: AlignCenter },
                  { label: "Derecha", val: "right", Icon: AlignRight },
                ].map(({ label, val, Icon }) => {
                  const isActive = (selectedItem.style?.alignment || "center") === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                          ...cont,
                          style: { ...(cont.style || {}), alignment: val },
                          elements: (cont.elements || []).map((el) => ({
                            ...el,
                            style: { ...(el.style || {}), alignment: val },
                          })),
                        }));
                        onUpdate({
                          style: { ...selectedItem.style, alignment: val },
                          containers: updatedContainers,
                        });
                      }}
                      className={`py-2 border rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 ${
                        isActive
                          ? "bg-black text-white font-bold shadow-xs"
                          : "hover:bg-gray-50 text-gray-700 bg-white border-gray-200"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* TAMAÑO DE LOS BLOQUES / TARJETAS EN LA SECCIÓN */}
            {(selectedItem.type === SECTION_TYPES.CATEGORIES || selectedItem.type === SECTION_TYPES.FEATURED_PRODUCTS || selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS || selectedItem.type === "on_demand_products" || selectedItem.type === SECTION_TYPES.GRID || selectedItem.type === SECTION_TYPES.TWO_COLUMNS || selectedItem.type === SECTION_TYPES.THREE_COLUMNS) && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layout className="w-3.5 h-3.5 text-gray-600" />
                    <span>Tamaño de los Bloques</span>
                  </h4>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">
                    {selectedItem.style?.blockSize || (selectedItem.type === SECTION_TYPES.CATEGORIES ? "enorme" : "medium")}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500">
                  {selectedItem.type === SECTION_TYPES.CATEGORIES
                    ? "Escala y columnas de los bloques de categorías (PC / Móvil):"
                    : "Ajusta la escala y tamaño visual de los bloques en esta sección:"}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(selectedItem.type === SECTION_TYPES.CATEGORIES
                    ? CATEGORY_SIZE_OPTIONS
                    : [
                        { id: "small", label: "Pequeño", desc: "Compacto" },
                        { id: "medium", label: "Mediano", desc: "Estándar" },
                        { id: "large", label: "Grande", desc: "Destacado" },
                        { id: "xlarge", label: "Extra Grande", desc: "Hero / Máximo" },
                      ]
                  ).map((size) => {
                    const rawSize = selectedItem.style?.blockSize || (selectedItem.type === SECTION_TYPES.CATEGORIES ? "enorme" : "medium");
                    const normalizedSize =
                      rawSize === "xlarge"
                        ? (selectedItem.type === SECTION_TYPES.CATEGORIES ? "enorme" : "xlarge")
                        : rawSize === "large"
                        ? (selectedItem.type === SECTION_TYPES.CATEGORIES ? "grande" : "large")
                        : rawSize === "medium"
                        ? (selectedItem.type === SECTION_TYPES.CATEGORIES ? "mediano" : "medium")
                        : rawSize === "small"
                        ? (selectedItem.type === SECTION_TYPES.CATEGORIES ? "pequeño" : "small")
                        : rawSize;
                    const isSelected = normalizedSize === size.id;
                    return (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() => {
                          const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                            ...cont,
                            elements: (cont.elements || []).map((el) => {
                              if (el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === ELEMENT_TYPES.PRODUCT_GRID) {
                                const existingVp = el.viewports || {};
                                return {
                                  ...el,
                                  style: { ...(el.style || {}), blockSize: size.id },
                                  content: { ...(el.content || {}), blockSize: size.id },
                                  viewports: {
                                    ...existingVp,
                                    desktop: { ...(existingVp.desktop || {}), blockSize: size.id },
                                    mobile: { ...(existingVp.mobile || {}), blockSize: size.id },
                                  },
                                };
                              }
                              return el;
                            }),
                          }));
                          onUpdate({
                            style: { ...selectedItem.style, blockSize: size.id },
                            containers: updatedContainers,
                          });
                        }}
                        className={`p-2 border rounded-lg text-left transition-all ${
                          isSelected
                            ? "bg-black text-white border-black ring-1 ring-black shadow-xs font-bold"
                            : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                        }`}
                      >
                        <p className="text-xs font-semibold">{size.label}</p>
                        <p className={`text-[10px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{size.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ANCHO DEL CONTENEDOR DE LA SECCIÓN (Solo relevante en Ordenador) */}
            {isDesktop && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-gray-600" />
                    <span>Ancho de la Sección (PC)</span>
                  </label>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {selectedItem.style?.maxWidth || "max-w-7xl"}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {[
                    { label: "Estrecho", val: "max-w-4xl", desc: "896px" },
                    { label: "Mediano", val: "max-w-5xl", desc: "1024px" },
                    { label: "Estándar", val: "max-w-6xl", desc: "1152px" },
                    { label: "Amplio", val: "max-w-7xl", desc: "1280px" },
                    { label: "Ultra", val: "max-w-[1440px]", desc: "1440px" },
                    { label: "Completo", val: "max-w-full px-4 sm:px-6 md:px-8", desc: "100%" },
                  ].map((w) => {
                    const currentW = selectedItem.style?.maxWidth || "max-w-7xl";
                    const isWSelected = currentW === w.val;
                    return (
                      <button
                        key={w.val}
                        type="button"
                        onClick={() => {
                          const updatedContainers = (selectedItem.containers || []).map((cont) => ({
                            ...cont,
                            style: { ...(cont.style || {}), maxWidth: w.val },
                          }));
                          onUpdate({
                            style: { ...selectedItem.style, maxWidth: w.val },
                            containers: updatedContainers,
                          });
                        }}
                        className={`p-2 border rounded-lg text-left transition-all ${
                          isWSelected
                            ? "bg-black text-white border-black font-bold shadow-xs"
                            : "bg-white text-gray-700 hover:bg-gray-50 border-gray-200"
                        }`}
                      >
                        <p className="text-xs font-semibold">{w.label}</p>
                        <p className={`text-[10px] ${isWSelected ? "text-gray-300" : "text-gray-400"}`}>{w.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ALTURA DE LA SECCIÓN Y AJUSTE LIBRE CON TOPE */}
            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <MoveVertical className="w-3.5 h-3.5 text-blue-600" />
                  <span>Altura de la Sección ({isMob ? "Móvil" : "Ordenador"})</span>
                </label>
                <span className="text-[11px] font-semibold text-blue-600 font-mono bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {selectedItem.viewports?.[viewport]?.minHeight || selectedItem.style?.minHeight || "Auto"}
                </span>
              </div>

              <p className="text-[11px] text-gray-500 leading-relaxed">
                💡 <span className="font-semibold text-gray-700">Ajuste libre en lienzo:</span> Toca el fondo de la sección para seleccionarla y arrastra el tirador inferior (↕). La reducción se detiene automáticamente en el primer elemento que encuentre para no cortarlo.
              </p>

              {/* Preajustes rápidos de altura */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {[
                  { label: "Auto", val: null, desc: "Contenido" },
                  { label: "380px", val: "380px", desc: "Ultra compacto" },
                  { label: "480px", val: "480px", desc: "Compacto" },
                  { label: "650px", val: "650px", desc: "Mediano" },
                  { label: "860px", val: "860px", desc: "Amplio" },
                  { label: "100vh", val: "100vh", desc: "Completa" },
                ].map((preset) => {
                  const currentH = selectedItem.viewports?.[viewport]?.minHeight || selectedItem.style?.minHeight || null;
                  const isHSelected = (preset.val === null && !currentH) || currentH === preset.val;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onUpdate({
                          style: {
                            ...selectedItem.style,
                            minHeight: preset.val,
                            frameHeight: preset.val,
                          },
                          viewports: {
                            ...(selectedItem.viewports || {}),
                            [viewport]: {
                              ...((selectedItem.viewports || {})[viewport] || {}),
                              minHeight: preset.val,
                            },
                          },
                        });
                      }}
                      className={`p-1.5 border rounded-lg text-left transition-all ${
                        isHSelected
                          ? "bg-blue-600 text-white border-blue-600 font-bold shadow-xs"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <p className="text-xs font-semibold">{preset.label}</p>
                      <p className={`text-[9px] ${isHSelected ? "text-blue-100" : "text-gray-400"}`}>{preset.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SI ES ELEMENTO: Textos, Botones, Imágenes */}
        {selectedType === "element" && (
          <div className="space-y-4">
            {/* CONTROL DE DISPOSITIVOS PARA EL ELEMENTO */}
            <div className="p-3 bg-gray-50 border rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-gray-600" />
                  <span>Visibilidad en {isMob ? "Móvil" : "Ordenador"}</span>
                </label>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  (isMob ? elementShowMobile : elementShowDesktop)
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-red-100 text-red-700"
                }`}>
                  {isMob
                    ? (elementShowMobile ? "Visible en Móvil" : "Oculto en Móvil")
                    : (elementShowDesktop ? "Visible en PC" : "Oculto en PC")}
                </span>
              </div>

              {isDesktop && (
                <button
                  type="button"
                  onClick={() => handleToggleElementDevice("desktop")}
                  className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between transition-all ${
                    elementShowDesktop
                      ? "border-black bg-white shadow-xs ring-1 ring-black text-black"
                      : "border-gray-200 bg-gray-100/80 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Monitor className="w-4 h-4 text-blue-600" />
                    <div>
                      <p className="text-[11px] font-bold leading-tight">Mostrar en Ordenadores</p>
                      <p className="text-[9px] opacity-75">{elementShowDesktop ? "Visible en PC y pantalla grande" : "Oculto en ordenadores"}</p>
                    </div>
                  </div>
                  <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] font-bold ${
                    elementShowDesktop ? "bg-black text-white border-black" : "border-gray-300 bg-white"
                  }`}>
                    {elementShowDesktop ? "✓" : ""}
                  </span>
                </button>
              )}

              {isMob && (
                <button
                  type="button"
                  onClick={() => handleToggleElementDevice("mobile")}
                  className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between transition-all ${
                    elementShowMobile
                      ? "border-black bg-white shadow-xs ring-1 ring-black text-black"
                      : "border-gray-200 bg-gray-100/80 text-gray-400 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    <div>
                      <p className="text-[11px] font-bold leading-tight">Mostrar en Móviles</p>
                      <p className="text-[9px] opacity-75">{elementShowMobile ? "Visible en smartphones" : "Oculto en móviles"}</p>
                    </div>
                  </div>
                  <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] font-bold ${
                    elementShowMobile ? "bg-black text-white border-black" : "border-gray-300 bg-white"
                  }`}>
                    {elementShowMobile ? "✓" : ""}
                  </span>
                </button>
              )}

              {!elementShowDesktop && !elementShowMobile && (
                <div className="text-[10px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200 flex items-start gap-1.5 leading-tight">
                  <EyeOff className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Has desmarcado ambos dispositivos: el elemento queda <strong>oculto en la web</strong>.
                  </span>
                </div>
              )}
            </div>

            {/* CONTROL DE POSICIÓN Y DIMENSIONES DE ESTILO LIBRE (GOOGLE DOCS / FIGMA) */}
            <div className="p-3 bg-gray-50 border rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Move className="w-3.5 h-3.5 text-blue-600" />
                  <span>Posición y Tamaño Libre</span>
                </label>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                  Estilo Libre
                </span>
              </div>

              <p className="text-[10px] text-gray-500 leading-tight">
                Puedes agarrar desde las 4 esquinas del elemento para redimensionarlo y arrastrar desde el botón <strong>[MOVER]</strong> o la foto para colocarlo libremente (como en Google Docs).
              </p>

              {/* Dispositivo de edición activo sincronizado con el viewport */}
              <div className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-gray-100/80 border border-gray-200">
                <span className="text-gray-600 font-medium">Dispositivo de edición:</span>
                <span className="font-bold flex items-center gap-1.5 text-gray-900">
                  {isMob ? <Smartphone className="w-3.5 h-3.5 text-emerald-600" /> : isTablet ? <Tablet className="w-3.5 h-3.5 text-indigo-600" /> : <Monitor className="w-3.5 h-3.5 text-blue-600" />}
                  {isMob ? "Móvil" : isTablet ? "Tablet" : "Ordenador (PC)"}
                </span>
              </div>

              {/* Controles numéricos de precisión bidireccionales: X, Y, W, H, Capa (Z-Index), Padding */}
              {(() => {
                const curVp = getElementViewport(selectedItem, activeDevicePosition);
                const curDevLabel = activeDevicePosition === "mobile" ? "Móvil" : activeDevicePosition === "tablet" ? "Tablet" : "PC";

                return (
                  <>
                    {/* Alineación rápida de posición */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] font-semibold text-gray-600">
                          Alineación Rápida ({curDevLabel})
                        </label>
                        {Boolean(curVp.x !== 0 || curVp.y !== 0) && (
                          <span className="text-[9px] text-blue-600 font-semibold bg-blue-50 px-1.5 py-0.5 rounded">
                            Posición libre en lienzo
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { x: 0 }));
                          }}
                          className="py-1 px-2 border rounded-lg text-xs bg-white text-gray-700 hover:bg-gray-100 flex items-center justify-center gap-1 transition-all"
                        >
                          <AlignLeft className="w-3 h-3 text-gray-500" />
                          <span>Izquierda</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { x: 0, y: curVp.y || 0 }));
                          }}
                          className="py-1 px-2 border rounded-lg text-xs bg-white text-gray-700 hover:bg-gray-100 flex items-center justify-center gap-1 transition-all"
                        >
                          <AlignCenter className="w-3 h-3 text-gray-500" />
                          <span>Centrado</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { x: 0, y: 0 }));
                          }}
                          className="py-1 px-2 border rounded-lg text-xs bg-white text-gray-700 hover:bg-gray-100 flex items-center justify-center gap-1 transition-all"
                        >
                          <RotateCcw className="w-3 h-3 text-amber-600" />
                          <span>Origen</span>
                        </button>
                      </div>
                    </div>

                    {/* Selector Universal de Dimensiones: Pequeño, Mediano, Grande, Enorme */}
                    <div className="pt-2 border-t border-gray-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-[10px] font-bold text-gray-700">
                          Dimensiones ({curDevLabel})
                        </label>
                        <span className="text-[9px] text-gray-500 font-mono uppercase">
                          {curVp.size || "md"}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { id: "sm", label: "Pequeño", desc: "Compacto" },
                          { id: "md", label: "Mediano", desc: "Estándar" },
                          { id: "lg", label: "Grande", desc: "Destacado" },
                          { id: "xl", label: "Enorme", desc: "Hero" },
                        ].map((preset) => {
                          const currentPreset = curVp.size || "md";
                          const isPresetActive = currentPreset === preset.id;

                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                const catBlockMap = { sm: "pequeño", md: "mediano", lg: "grande", xl: "enorme" };
                                const prodBlockMap = { sm: "small", md: "medium", lg: "large", xl: "xlarge" };
                                onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                                  size: preset.id,
                                  fontSize: "",
                                  width: "auto",
                                  height: "auto",
                                  ...(selectedItem.type === "button" ? {
                                    buttonSize: preset.id,
                                    buttonFontSize: preset.id === "sm" ? "12px" : preset.id === "lg" ? "16px" : preset.id === "xl" ? "18px" : "14px",
                                  } : {}),
                                  ...(selectedItem.type === "image" ? {
                                    width: isMob
                                      ? (preset.id === "sm" ? "180px" : preset.id === "md" ? "280px" : "100%")
                                      : (preset.id === "sm" ? "320px" : preset.id === "md" ? "520px" : preset.id === "lg" ? "780px" : "100%"),
                                    height: "auto",
                                  } : {}),
                                  ...(selectedItem.content?.svg ? {
                                    svgWidth: "auto",
                                    svgHeight: isMob
                                      ? (preset.id === "sm" ? "44px" : preset.id === "md" ? "90px" : preset.id === "lg" ? "170px" : "260px")
                                      : (preset.id === "sm" ? "64px" : preset.id === "md" ? "140px" : preset.id === "lg" ? "280px" : "480px"),
                                  } : {}),
                                  ...(selectedItem.type === "icon" ? {
                                    svgWidth: "",
                                    svgHeight: "",
                                  } : {}),
                                  ...(selectedItem.type === "category_grid" ? {
                                    blockSize: catBlockMap[preset.id] || "enorme",
                                  } : {}),
                                  ...(selectedItem.type === "product_grid" ? {
                                    blockSize: prodBlockMap[preset.id] || "medium",
                                  } : {}),
                                }));
                              }}
                              className={`py-1.5 px-1 border rounded-lg text-center transition-all ${
                                isPresetActive
                                  ? "bg-black text-white font-bold shadow-xs border-black ring-1 ring-black"
                                  : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                              }`}
                            >
                              <p className="text-[11px] font-bold">{preset.label}</p>
                              <p className="text-[8px] opacity-75">{preset.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Capa de Profundidad (Z-Index) */}
                    <div className="pt-2 border-t border-gray-200">
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] font-semibold text-gray-600">
                          Capa de Profundidad
                        </label>
                        <span className="text-[9px] text-gray-500 font-mono">
                          {curVp.zIndex ?? 1}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { val: 1, label: "Fondo", desc: "Z: 1" },
                          { val: 5, label: "Normal", desc: "Z: 5" },
                          { val: 10, label: "Frente", desc: "Z: 10" },
                        ].map((z) => {
                          const isZActive = (curVp.zIndex ?? 1) === z.val;
                          return (
                            <button
                              key={z.val}
                              type="button"
                              onClick={() => onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { zIndex: z.val }))}
                              className={`py-1.5 px-1 border rounded-lg text-center transition-all ${
                                isZActive
                                  ? "bg-black text-white font-bold shadow-xs border-black ring-1 ring-black"
                                  : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                              }`}
                            >
                              <p className="text-[11px] font-bold">{z.label}</p>
                              <p className={`text-[8px] ${isZActive ? "text-gray-300" : "text-gray-400"}`}>{z.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Botón de Restablecer Geometría */}
                    {Boolean(
                      curVp.x !== 0 || curVp.y !== 0 ||
                      (curVp.width && curVp.width !== "auto") ||
                      (curVp.height && curVp.height !== "auto") ||
                      (curVp.zIndex && curVp.zIndex !== 1) ||
                      curVp.padding
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                            x: 0,
                            y: 0,
                            width: "auto",
                            height: "auto",
                            zIndex: 1,
                            padding: "",
                          }));
                          toast.success(
                            activeDevicePosition === "mobile"
                              ? "Geometría móvil restablecida"
                              : activeDevicePosition === "tablet"
                              ? "Geometría de tablet restablecida"
                              : "Geometría de PC restablecida"
                          );
                        }}
                        className="w-full mt-2 py-1.5 px-3 bg-white hover:bg-gray-100 border rounded-lg text-xs font-semibold text-gray-700 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                        <span>
                          {activeDevicePosition === "mobile"
                            ? "Restablecer Geometría Móvil"
                            : activeDevicePosition === "tablet"
                            ? "Restablecer Geometría Tablet"
                            : "Restablecer Geometría PC"}
                        </span>
                      </button>
                    )}
                  </>
                );
              })()}
            </div>

            {/* 1. EDICIÓN DE TEXTO DIRECTO (TÍTULOS, PÁRRAFOS, CITAS) */}
            {(selectedItem.type === ELEMENT_TYPES.HEADING ||
              selectedItem.type === ELEMENT_TYPES.PARAGRAPH ||
              selectedItem.type === ELEMENT_TYPES.TEXT ||
              selectedItem.type === ELEMENT_TYPES.QUOTE) && (
              <div className="space-y-3.5 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                <SvgFieldEditor
                  label={
                    selectedItem.type === ELEMENT_TYPES.HEADING
                      ? "Título del Encabezado"
                      : selectedItem.type === ELEMENT_TYPES.QUOTE
                      ? "Frase de la Cita"
                      : "Texto del Párrafo"
                  }
                  text={selectedItem.content?.text || ""}
                  svg={selectedItem.content?.svg || ""}
                  svgHeight={getElementViewport(selectedItem, activeDeviceTypography).svgHeight || selectedItem.content?.svgHeight || (selectedItem.type === ELEMENT_TYPES.HEADING ? "48px" : "24px")}
                  svgColorMode={selectedItem.content?.svgColorMode || "original"}
                  isMultiline={true}
                  placeholder="Escribe el texto aquí..."
                  onChangeText={(val) => onUpdate({ content: { ...selectedItem.content, text: val } })}
                  onChangeSvg={(val) => onUpdate({ content: { ...selectedItem.content, svg: val } })}
                  onChangeSvgHeight={(val) => {
                    const isolated = buildIsolatedElementUpdate(selectedItem, activeDeviceTypography, {
                      svgHeight: val,
                      svgWidth: "auto",
                    });
                    onUpdate({
                      ...isolated,
                      content: { ...selectedItem.content, svgHeight: val, svgWidth: "auto" },
                    });
                  }}
                  onChangeSvgColorMode={(val) => onUpdate({ content: { ...selectedItem.content, svgColorMode: val } })}
                />

                {selectedItem.type === ELEMENT_TYPES.QUOTE && (
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">Autor de la Cita</label>
                    <input
                      type="text"
                      value={selectedItem.content?.author || ""}
                      onChange={(e) => onUpdate({ content: { ...selectedItem.content, author: e.target.value } })}
                      className="w-full border rounded-lg p-2 text-xs bg-white"
                      placeholder="ej: Steve Jobs"
                    />
                  </div>
                )}

                {/* TAMAÑO DEL TEXTO RESPONSIVE (ORDENADOR Y MÓVIL INDEPENDIENTE) */}
                <div className="p-3 bg-white rounded-xl border border-gray-200/90 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-gray-800">
                      Tamaño del {selectedItem.type === ELEMENT_TYPES.HEADING ? "Encabezado" : "Texto"} ({activeDeviceTypography === "mobile" ? "Móvil" : "Ordenador"})
                    </label>
                    <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTypoDevice("desktop");
                          if (onViewportChange) onViewportChange("desktop");
                        }}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-all cursor-pointer ${
                          activeDeviceTypography === "desktop"
                            ? "bg-white text-gray-900 shadow-xs border border-gray-200 font-bold"
                            : "text-gray-500 hover:text-gray-800"
                        }`}
                        title="Ajustar tamaño para Ordenador (PC)"
                      >
                        🖥️ PC
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTypoDevice("mobile");
                          if (onViewportChange) onViewportChange("mobile");
                        }}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-all cursor-pointer ${
                          activeDeviceTypography === "mobile"
                            ? "bg-white text-gray-900 shadow-xs border border-gray-200 font-bold"
                            : "text-gray-500 hover:text-gray-800"
                        }`}
                        title="Ajustar tamaño independiente para Móvil"
                      >
                        📱 Móvil
                      </button>
                    </div>
                  </div>

                  {/* Botones de tamaño preestablecido */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {(() => {
                      const isMobileTab = activeDeviceTypography === "mobile";
                      let sizeOptions = [];

                      if (selectedItem.type === ELEMENT_TYPES.HEADING) {
                        if (isMobileTab) {
                          sizeOptions = [
                            { id: "sm", label: "Pequeño", desc: "18px / Sutil", val: "text-base sm:text-lg" },
                            { id: "md", label: "Mediano", desc: "24px / Estándar", val: "text-xl sm:text-2xl" },
                            { id: "lg", label: "Grande", desc: "32px / Destacado", val: "text-2xl sm:text-3xl" },
                            { id: "xl", label: "Enorme", desc: "42px / Hero", val: "text-[28px]" },
                          ];
                        } else {
                          sizeOptions = [
                            { id: "sm", label: "Pequeño", desc: "24px / Sutil", val: "text-2xl sm:text-3xl" },
                            { id: "md", label: "Mediano", desc: "42px / Estándar", val: "text-3xl sm:text-4xl lg:text-5xl" },
                            { id: "lg", label: "Grande", desc: "60px / Destacado", val: "text-4xl sm:text-5xl lg:text-6xl" },
                            { id: "xl", label: "Enorme", desc: "84px / Hero", val: "text-5xl sm:text-6xl lg:text-7xl" },
                          ];
                        }
                      } else if (selectedItem.type === ELEMENT_TYPES.QUOTE) {
                        if (isMobileTab) {
                          sizeOptions = [
                            { id: "sm", label: "Pequeño", desc: "14px", val: "text-xs" },
                            { id: "md", label: "Mediano", desc: "17px", val: "text-sm" },
                            { id: "lg", label: "Grande", desc: "21px", val: "text-base" },
                            { id: "xl", label: "Enorme", desc: "26px", val: "text-lg" },
                          ];
                        } else {
                          sizeOptions = [
                            { id: "sm", label: "Pequeño", desc: "16px / Compacta", val: "text-sm sm:text-base" },
                            { id: "md", label: "Mediano", desc: "20px / Estándar", val: "text-base sm:text-lg" },
                            { id: "lg", label: "Grande", desc: "26px / Destacada", val: "text-lg sm:text-xl" },
                            { id: "xl", label: "Enorme", desc: "34px / Editorial", val: "text-xl sm:text-2xl" },
                          ];
                        }
                      } else {
                        if (isMobileTab) {
                          sizeOptions = [
                            { id: "sm", label: "Pequeño", desc: "13px", val: "text-xs" },
                            { id: "md", label: "Mediano", desc: "15px", val: "text-sm" },
                            { id: "lg", label: "Grande", desc: "18px", val: "text-base" },
                            { id: "xl", label: "Enorme", desc: "22px", val: "text-lg" },
                          ];
                        } else {
                          sizeOptions = [
                            { id: "sm", label: "Pequeño", desc: "14px / Compacto", val: "text-sm" },
                            { id: "md", label: "Mediano", desc: "17px / Estándar", val: "text-base sm:text-lg" },
                            { id: "lg", label: "Grande", desc: "22px / Lectura", val: "text-lg sm:text-xl" },
                            { id: "xl", label: "Enorme", desc: "28px / Destacado", val: "text-xl sm:text-2xl" },
                          ];
                        }
                      }

                      const curTypoVp = getElementViewport(selectedItem, activeDeviceTypography);
                      const isCustomActive = Boolean(curTypoVp.fontSize && String(curTypoVp.fontSize).trim());
                      const currentActiveSize = curTypoVp.size || (isMobileTab
                        ? (selectedItem.style?.mobileSize || selectedItem.style?.size || "md")
                        : (selectedItem.style?.size || "md"));

                      return sizeOptions.map((sz) => {
                        const isCurrentActive = !isCustomActive && currentActiveSize === sz.id;

                        return (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() => {
                              const svgPresetMapDesktop = { sm: "64px", md: "140px", lg: "280px", xl: "480px" };
                              const svgPresetMapMobile = { sm: "44px", md: "90px", lg: "170px", xl: "260px" };
                              const nextSvgHeight = isMobileTab ? svgPresetMapMobile[sz.id] : svgPresetMapDesktop[sz.id];
                              const hasSvg = Boolean(selectedItem.content?.svg);

                              const isolated = buildIsolatedElementUpdate(selectedItem, activeDeviceTypography, {
                                size: sz.id,
                                fontSize: "",
                                ...(activeDeviceTypography === "desktop" ? { typography: sz.val } : {}),
                                ...(hasSvg ? { svgHeight: nextSvgHeight, svgWidth: "auto" } : {}),
                              });

                              onUpdate({
                                ...isolated,
                                ...(hasSvg && !isMobileTab
                                  ? { content: { ...selectedItem.content, svgHeight: nextSvgHeight, svgWidth: "auto" } }
                                  : {}),
                              });
                            }}
                            className={`py-2 px-1 border rounded-lg text-center transition-all ${
                              isCurrentActive
                                ? "bg-black text-white font-bold ring-1 ring-black shadow-xs"
                                : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                            }`}
                          >
                            <p className="text-[11px] font-semibold">{sz.label}</p>
                            <p className={`text-[9px] ${isCurrentActive ? "text-gray-300" : "text-gray-400"}`}>{sz.desc}</p>
                          </button>
                        );
                      });
                    })()}
                  </div>

                  {/* Control numérico y slider para tamaño de letra independiente en px */}
                  {(() => {
                    const isMobileTab = activeDeviceTypography === "mobile";
                    const curTypoVp = getElementViewport(selectedItem, activeDeviceTypography);
                    const isCustomSize = Boolean(curTypoVp.fontSize && String(curTypoVp.fontSize).trim());
                    const isHeading = selectedItem.type === ELEMENT_TYPES.HEADING;
                    const minPx = isHeading ? 14 : 10;
                    const maxPx = isHeading ? 120 : 64;
                    const rawPx = curTypoVp.fontSize || curTypoVp.computedFontSize || (isMobileTab ? (isHeading ? "24px" : "15px") : (isHeading ? "42px" : "17px"));
                    const activePxNum = parseInt(String(rawPx).replace(/[^0-9]/g, ""), 10) || (isHeading ? 36 : 16);

                    return (
                      <div className="pt-2 border-t border-gray-100 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-gray-700 flex items-center gap-1">
                            <Sliders className="w-3 h-3 text-gray-500" />
                            Ajuste fino en píxeles ({isMobileTab ? "Móvil" : "PC"})
                          </span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={minPx}
                              max={maxPx}
                              value={activePxNum}
                              onChange={(e) => {
                                const val = Math.max(minPx, Math.min(maxPx, parseInt(e.target.value, 10) || minPx));
                                onUpdate(buildIsolatedElementUpdate(selectedItem, activeDeviceTypography, { fontSize: `${val}px` }));
                              }}
                              className="w-14 px-1.5 py-0.5 text-right font-mono text-[11px] font-bold border border-gray-200 rounded bg-gray-50 focus:bg-white focus:outline-none focus:border-black"
                            />
                            <span className="text-[10px] text-gray-400 font-mono">px</span>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={minPx}
                          max={maxPx}
                          step={1}
                          value={activePxNum}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDeviceTypography, { fontSize: `${val}px` }));
                          }}
                          className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-black"
                        />
                        <div className="flex items-center justify-between text-[9px] text-gray-400">
                          <span>{minPx}px</span>
                          <span className="font-mono text-gray-500">
                            {isCustomSize ? "(Personalizado)" : "(Escala predeterminada)"}
                          </span>
                          <span>{maxPx}px</span>
                        </div>

                        {isMobileTab && isCustomSize && (
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdate(buildIsolatedElementUpdate(selectedItem, "mobile", { fontSize: "" }));
                              }}
                              className="text-[10px] text-emerald-600 hover:text-emerald-700 flex items-center gap-1 font-medium transition-colors"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restablecer móvil a escala automática</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* FUENTE DE TEXTO (TIPOGRAFÍA): básicas (intactas) + fuentes de design.md, negrita y cursiva */}
                <TextStyleControls
                  style={selectedItem.style || {}}
                  type={selectedItem.type}
                  currentText={selectedItem.content?.text || ""}
                  basicFonts={[
                    { label: "Moderna", val: "font-sans", desc: "Sans-serif" },
                    { label: "Elegante", val: "font-serif", desc: "Serif" },
                    { label: "Técnica", val: "font-mono", desc: "Monospace" },
                  ]}
                  onChange={(nextStyle) => onUpdate({ style: nextStyle })}
                />

                {/* COLOR DE TEXTO DIFERENCIADO POR TEMA (CLARO / OSCURO) */}
                {(() => {
                  const curTypoVp = getElementViewport(selectedItem, activeDeviceTypography);
                  const activeColorTab = textColorThemeTab || (isDarkTheme ? "dark" : "light");
                  const currentLightColor = curTypoVp.colorLight || curTypoVp.textColorLight || selectedItem.style?.colorLight || selectedItem.style?.textColorLight || curTypoVp.color || curTypoVp.textColor || selectedItem.style?.color || selectedItem.style?.textColor || (selectedItem.type === ELEMENT_TYPES.HEADING ? "#111827" : "#4b5563");
                  const currentDarkColor = curTypoVp.colorDark || curTypoVp.textColorDark || selectedItem.style?.colorDark || selectedItem.style?.textColorDark || curTypoVp.color || curTypoVp.textColor || selectedItem.style?.color || selectedItem.style?.textColor || "#ffffff";

                  return (
                    <div className="space-y-2.5 p-3.5 bg-white rounded-xl border border-gray-200">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                          Color del Texto por Tema
                        </label>
                        <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-[10px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setTextColorThemeTab("light")}
                            className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                              activeColorTab === "light"
                                ? "bg-amber-100 text-amber-900 font-bold shadow-2xs"
                                : "text-gray-500 hover:text-gray-900"
                            }`}
                          >
                            ☀️ Tema Claro
                          </button>
                          <button
                            type="button"
                            onClick={() => setTextColorThemeTab("dark")}
                            className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                              activeColorTab === "dark"
                                ? "bg-neutral-900 text-white font-bold shadow-2xs"
                                : "text-gray-500 hover:text-gray-900"
                            }`}
                          >
                            🌙 Tema Oscuro
                          </button>
                        </div>
                      </div>

                      {activeColorTab === "light" ? (
                        <ColorPickerInput
                          label="Color en Tema Claro ☀️"
                          value={currentLightColor}
                          onChange={(val) => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDeviceTypography, {
                              colorLight: val,
                              textColorLight: val,
                              color: val,
                              textColor: val,
                            }));
                          }}
                          palette={palette}
                          isDarkTheme={false}
                          isTextColor={true}
                        />
                      ) : (
                        <ColorPickerInput
                          label="Color en Tema Oscuro 🌙"
                          value={currentDarkColor}
                          onChange={(val) => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDeviceTypography, {
                              colorDark: val,
                              textColorDark: val,
                            }));
                          }}
                          palette={palette}
                          isDarkTheme={true}
                          isTextColor={true}
                        />
                      )}
                    </div>
                  );
                })()}

                {/* RESPLANDOR DE TEXTO (TEXT GLOW) CON CONTROLES AVANZADOS Y ACCESIBILIDAD */}
                <TextGlowControls
                  element={selectedItem}
                  activeDevice={activeDeviceTypography}
                  onDeviceChange={(dev) => {
                    setSelectedTypoDevice(dev);
                    if (onViewportChange) onViewportChange(dev);
                  }}
                  onUpdate={onUpdate}
                  backgroundColor={isSectionBgDark ? "#09090b" : "#ffffff"}
                  textColor={selectedItem.style?.textColor || selectedItem.style?.color || (isSectionBgDark ? "#ffffff" : "#111827")}
                />

                {/* EFECTOS DE TEXTO REACTIVOS */}
                <TextEffectControls
                  style={selectedItem.style || {}}
                  onChange={(nextStyle) => onUpdate({ style: nextStyle })}
                />
              </div>
            )}

            {/* 1.1 EDICIÓN DE ETIQUETA / BADGE */}
            {selectedItem.type === ELEMENT_TYPES.BADGE && (
              <div className="space-y-3.5 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">Configurar Etiqueta / Badge</h4>
                <SvgFieldEditor
                  label="Texto o Gráfico de la Etiqueta"
                  text={selectedItem.content?.text || ""}
                  svg={selectedItem.content?.svg || ""}
                  svgHeight={getElementViewport(selectedItem, activeDevicePosition).svgHeight || selectedItem.content?.svgHeight || "14px"}
                  svgColorMode={selectedItem.content?.svgColorMode || "current"}
                  placeholder="ej: Novedad, Oferta, Exclusivo..."
                  onChangeText={(val) => onUpdate({ content: { ...selectedItem.content, text: val } })}
                  onChangeSvg={(val) => onUpdate({ content: { ...selectedItem.content, svg: val } })}
                  onChangeSvgHeight={(val) => {
                    const isolated = buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                      svgHeight: val,
                      svgWidth: "auto",
                    });
                    onUpdate({
                      ...isolated,
                      content: { ...selectedItem.content, svgHeight: val, svgWidth: "auto" },
                    });
                  }}
                  onChangeSvgColorMode={(val) => onUpdate({ content: { ...selectedItem.content, svgColorMode: val } })}
                />

                <TextStyleControls
                  style={selectedItem.style || {}}
                  type="badge"
                  currentText={selectedItem.content?.text || ""}
                  basicFonts={[
                    { label: "Moderna", val: "font-sans", desc: "Sans-serif" },
                    { label: "Elegante", val: "font-serif", desc: "Serif" },
                    { label: "Técnica", val: "font-mono", desc: "Monospace" },
                  ]}
                  onChange={(nextStyle) => onUpdate({ style: nextStyle })}
                />

                {/* TAMAÑO DEL BADGE */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">
                    Tamaño de la Etiqueta
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: "sm", label: "Pequeño", desc: "Compacta" },
                      { id: "md", label: "Mediano", desc: "Estándar" },
                      { id: "lg", label: "Grande", desc: "Destacada" },
                      { id: "xl", label: "Enorme", desc: "Titular" },
                    ].map((sz) => {
                      const curBadgeVp = getElementViewport(selectedItem, activeDevicePosition);
                      const isActive = (curBadgeVp.size || selectedItem.style?.size || "md") === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                              size: sz.id,
                              fontSize: "",
                              width: "auto",
                              height: "auto",
                            }));
                          }}
                          className={`py-2 px-1 border rounded-lg text-center transition-all ${
                            isActive
                              ? "bg-black text-white font-bold ring-1 ring-black shadow-xs"
                              : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                          }`}
                        >
                          <p className="text-[11px] font-semibold">{sz.label}</p>
                          <p className={`text-[9px] ${isActive ? "text-gray-300" : "text-gray-400"}`}>{sz.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SUPERFICIE DE LA ETIQUETA / BADGE */}
                <div className="space-y-1.5 pt-1 border-t">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-gray-800 uppercase tracking-wider">Superficie (Surface)</label>
                    <span className="text-[10px] text-gray-500 font-mono uppercase">{selectedItem.style?.surface || "default"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 mb-2">
                    {[
                      { id: "default", label: "Default", desc: "Sólido estándar" },
                      { id: "translucent", label: "Translucent", desc: "Translúcido ligero" },
                      { id: "liquid_glass", label: "Liquid Glass", desc: "Apple Glass con highlight" },
                    ].map((srf) => {
                      const current = selectedItem.style?.surface || "default";
                      const isActive = current === srf.id || 
                        (srf.id === "liquid_glass" && (current === "glass_regular" || current === "glass_clear")) || 
                        (srf.id === "default" && current === "solid");
                      return (
                        <button
                          key={srf.id}
                          type="button"
                          onClick={() => onUpdate({ style: { ...selectedItem.style, surface: srf.id } })}
                          className={`p-2 border rounded-lg text-left transition-all ${
                            isActive ? "bg-black text-white font-bold ring-1 ring-black" : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                          }`}
                        >
                          <p className="text-[11px] font-bold leading-tight">{srf.label}</p>
                          <p className={`text-[9px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-400"}`}>{srf.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* COLORES DEL BADGE */}
                <div className="space-y-3 pt-1 border-t">
                  <ColorPickerInput
                    label="Color de Fondo de la Etiqueta"
                    value={selectedItem.style?.backgroundColor?.startsWith("#") ? selectedItem.style.backgroundColor : "#0f172a"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, backgroundColor: val } })}
                    palette={palette}
                  />
                  <ColorPickerInput
                    label="Color del Texto de la Etiqueta"
                    value={selectedItem.style?.textColor?.startsWith("#") ? selectedItem.style.textColor : "#ffffff"}
                    onChange={(val) => onUpdate({ style: { ...selectedItem.style, textColor: val, color: val } })}
                    palette={palette}
                  />
                </div>

                  {/* RESPLANDOR DE TEXTO EN BADGE */}
                  <TextGlowControls
                    element={selectedItem}
                    activeDevice={activeDevicePosition}
                    onDeviceChange={(dev) => {
                      if (onViewportChange) onViewportChange(dev);
                    }}
                    onUpdate={onUpdate}
                    backgroundColor={isSectionBgDark ? "#09090b" : "#ffffff"}
                    textColor={selectedItem.style?.textColor || (isSectionBgDark ? "#ffffff" : "#111827")}
                  />
              </div>
            )}

            {/* ALINEACIÓN UNIVERSAL DEL ELEMENTO */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-gray-800">
                  Alineación del Elemento ({isMob ? "Móvil" : isTablet ? "Tablet" : "PC"})
                </label>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200 flex items-center gap-1">
                  {isMob ? <Smartphone className="w-2.5 h-2.5 text-emerald-600" /> : isTablet ? <Tablet className="w-2.5 h-2.5 text-indigo-600" /> : <Monitor className="w-2.5 h-2.5 text-blue-600" />}
                  {isMob ? "Móvil" : isTablet ? "Tablet" : "PC"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Izquierda", val: "left", Icon: AlignLeft },
                  { label: "Centro", val: "center", Icon: AlignCenter },
                  { label: "Derecha", val: "right", Icon: AlignRight },
                ].map(({ label, val, Icon }) => {
                  const defaultAlign = (selectedItem.type === ELEMENT_TYPES.HEADING || selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID) ? "center" : "left";
                  const curVp = getElementViewport(selectedItem, activeDevicePosition);
                  const currentAlign = curVp.alignment || defaultAlign;
                  const isActive = currentAlign === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { alignment: val }));
                      }}
                      className={`py-2 border rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 ${
                        isActive
                          ? "bg-black text-white font-bold"
                          : "hover:bg-gray-50 text-gray-700 bg-white"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. EDICIÓN DE BOTÓN (TAMAÑOS, FORMAS, COLORES Y ENLACE) */}
            {selectedItem.type === ELEMENT_TYPES.BUTTON && (() => {
              const hasButtonSvg = Boolean(selectedItem.content?.svg && selectedItem.content.svg.trim().length > 0);
              const hasButtonText = Boolean(selectedItem.content?.text && selectedItem.content.text.trim().length > 0);
              const rawFormat = selectedItem.content?.buttonFormat || selectedItem.style?.buttonFormat;
              const currentFormat = rawFormat || (selectedItem.style?.isPureSvg || selectedItem.style?.buttonShape === "none" ? "svg_only" : (hasButtonSvg && !hasButtonText ? "svg_only" : hasButtonSvg && hasButtonText ? "svg_text" : "text"));
              const isSvgOnly = currentFormat === "svg_only";
              const isSvgText = currentFormat === "svg_text";
              const isTextOnly = currentFormat === "text";
              const isPureSvg = isSvgOnly && (selectedItem.style?.buttonShape === "none" || selectedItem.style?.isPureSvg === true || selectedItem.style?.surface === "transparent");
              const curVp = getElementViewport(selectedItem, activeDevicePosition);
              const currentSvgHeight = curVp.svgHeight || selectedItem.content?.svgHeight || "28px";
              const currentSvgWidth = curVp.svgWidth || selectedItem.content?.svgWidth || "auto";
              const currentSvgColorMode = selectedItem.content?.svgColorMode || "current";

              return (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">Configurar Botón</h4>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 font-bold uppercase">
                      {isSvgOnly ? (isPureSvg ? "Puro SVG" : "Icono SVG") : isSvgText ? "SVG + Texto" : "Texto"}
                    </span>
                  </div>

                  {/* 1. SELECTOR PRINCIPAL DE FORMATO: TEXTO / SOLO SVG / SVG + TEXTO */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-gray-700">Formato del Botón</label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-gray-200/80 rounded-xl text-center">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdate({
                            content: {
                              ...selectedItem.content,
                              buttonFormat: "text",
                              text: selectedItem.content?.text || "Botón",
                              svg: "",
                            },
                            style: {
                              ...selectedItem.style,
                              buttonFormat: "text",
                              isPureSvg: false,
                              hasArrow: selectedItem.style?.hasArrow !== undefined ? selectedItem.style.hasArrow : true,
                              buttonShape: selectedItem.style?.buttonShape === "none" ? "redondeado" : (selectedItem.style?.buttonShape || "redondeado"),
                            },
                          });
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isTextOnly
                            ? "bg-white text-black shadow-xs font-extrabold"
                            : "text-gray-600 hover:text-black"
                        }`}
                      >
                        Solo Texto
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const defaultSvg = selectedItem.content?.svg && selectedItem.content.svg.trim().length > 0
                            ? selectedItem.content.svg
                            : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
                          onUpdate({
                            content: {
                              ...selectedItem.content,
                              buttonFormat: "svg_only",
                              svg: defaultSvg,
                              text: "",
                              ariaLabel: selectedItem.content?.ariaLabel || selectedItem.content?.text || "Botón",
                              svgHeight: selectedItem.content?.svgHeight || "28px",
                              svgWidth: "auto",
                            },
                            style: {
                              ...selectedItem.style,
                              buttonFormat: "svg_only",
                              buttonShape: "none",
                              isPureSvg: true,
                              surface: "transparent",
                              hasArrow: false,
                            },
                          });
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isSvgOnly
                            ? "bg-black text-white shadow-xs font-extrabold"
                            : "text-gray-600 hover:text-black"
                        }`}
                      >
                        Solo SVG
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const defaultSvg = selectedItem.content?.svg && selectedItem.content.svg.trim().length > 0
                            ? selectedItem.content.svg
                            : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m10 15 5-3-5-3v6Z"/></svg>';
                          onUpdate({
                            content: {
                              ...selectedItem.content,
                              buttonFormat: "svg_text",
                              svg: defaultSvg,
                              text: selectedItem.content?.text || "Botón",
                              svgHeight: selectedItem.content?.svgHeight || "20px",
                            },
                            style: {
                              ...selectedItem.style,
                              buttonFormat: "svg_text",
                              isPureSvg: false,
                              buttonShape: selectedItem.style?.buttonShape === "none" ? "redondeado" : (selectedItem.style?.buttonShape || "redondeado"),
                            },
                          });
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isSvgText
                            ? "bg-white text-black shadow-xs font-extrabold"
                            : "text-gray-600 hover:text-black"
                        }`}
                      >
                        SVG + Texto
                      </button>
                    </div>
                  </div>

                  {/* ─── VISTA A: MODO SOLO SVG ─── */}
                  {isSvgOnly && (
                    <div className="space-y-3.5 pt-1">
                      {/* 1. Presentación: Puro SVG o Icono con forma */}
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">
                          Presentación del Botón SVG
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            {
                              id: "pure_svg",
                              label: "Puro SVG",
                              desc: "El botón es el SVG en sí (sin caja ni fondo)",
                              shape: "none",
                              isPureSvg: true,
                              surface: "transparent",
                            },
                            {
                              id: "icon_round",
                              label: "Icono Redondo",
                              desc: "Círculo centrado con fondo",
                              shape: "redondo",
                              radius: "rounded-full",
                              isPureSvg: false,
                              surface: selectedItem.style?.surface && selectedItem.style.surface !== "transparent" ? selectedItem.style.surface : "default",
                            },
                            {
                              id: "icon_rounded",
                              label: "Icono Suave",
                              desc: "Caja redondeada con fondo",
                              shape: "redondeado",
                              radius: "rounded-xl",
                              isPureSvg: false,
                              surface: selectedItem.style?.surface && selectedItem.style.surface !== "transparent" ? selectedItem.style.surface : "default",
                            },
                            {
                              id: "icon_square",
                              label: "Icono Cuadrado",
                              desc: "Caja recta con fondo",
                              shape: "cuadrado",
                              radius: "rounded-none",
                              isPureSvg: false,
                              surface: selectedItem.style?.surface && selectedItem.style.surface !== "transparent" ? selectedItem.style.surface : "default",
                            },
                          ].map((pres) => {
                            const isActive = pres.isPureSvg
                              ? isPureSvg
                              : (!isPureSvg && selectedItem.style?.buttonShape === pres.shape);
                            return (
                              <button
                                key={pres.id}
                                type="button"
                                onClick={() => {
                                  onUpdate({
                                    style: {
                                      ...selectedItem.style,
                                      buttonShape: pres.shape,
                                      borderRadius: pres.radius || "",
                                      isPureSvg: pres.isPureSvg,
                                      surface: pres.surface,
                                      hasArrow: false,
                                    },
                                  });
                                }}
                                className={`p-2 border rounded-xl text-left transition-all cursor-pointer ${
                                  isActive
                                    ? "bg-black text-white font-bold ring-1 ring-black shadow-xs"
                                    : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                                }`}
                              >
                                <p className="text-[11px] font-bold leading-tight">{pres.label}</p>
                                <p className={`text-[9px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-400"}`}>{pres.desc}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Carga y Selección de Gráfico SVG */}
                      <div className="p-3 bg-white rounded-xl border border-gray-200 space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                            <span>Gráfico SVG del Botón</span>
                          </label>
                          {hasButtonSvg && (
                            <span className="text-[9px] bg-orange-100 text-orange-700 font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                              SVG Activo
                            </span>
                          )}
                        </div>

                        {/* Input archivo SVG */}
                        <input
                          id="svg-button-file-input"
                          type="file"
                          accept=".svg,image/svg+xml"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
                              toast.error("Por favor selecciona un archivo con extensión .svg");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              const svgContent = event.target?.result;
                              if (typeof svgContent === "string") {
                                onUpdate({
                                  content: { ...selectedItem.content, svg: svgContent },
                                });
                                toast.success("Archivo SVG cargado correctamente");
                              }
                            };
                            reader.onerror = () => toast.error("Error al leer el archivo SVG");
                            reader.readAsText(file);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => document.getElementById("svg-button-file-input")?.click()}
                            className="flex-1 py-2 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5 text-orange-400" />
                            <span>Subir archivo .svg</span>
                          </button>

                          {hasButtonSvg && (
                            <button
                              type="button"
                              onClick={() => onUpdate({ content: { ...selectedItem.content, svg: "" } })}
                              title="Borrar SVG"
                              className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Previsualización en vivo */}
                        <div className="p-3 rounded-lg border border-dashed border-gray-300 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:12px_12px] min-h-[70px] flex flex-col items-center justify-center relative overflow-hidden">
                          {hasButtonSvg ? (
                            <div className="flex flex-col items-center gap-1.5 p-1">
                              <InlineSvg
                                svg={selectedItem.content.svg}
                                height={currentSvgHeight}
                                width={currentSvgWidth}
                                colorMode={currentSvgColorMode}
                                color={currentSvgColorMode === "current" ? "#09090b" : undefined}
                                alt={selectedItem.content?.ariaLabel || "Botón SVG"}
                              />
                              <span className="text-[9px] font-mono text-gray-500 font-semibold mt-1">
                                Alto: {currentSvgHeight} · Modo: {currentSvgColorMode}
                              </span>
                            </div>
                          ) : (
                            <div className="text-center p-2 text-gray-400 text-xs">
                              <p className="font-semibold text-[11px] text-gray-600">Ningún SVG cargado</p>
                              <p className="text-[10px]">Sube un archivo .svg, pega código o elige un icono abajo</p>
                            </div>
                          )}
                        </div>

                        {/* Iconos Rápidos / Presets */}
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                            Iconos rápidos
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[
                              { name: "Flecha", label: "Flecha", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>' },
                              { name: "Bolsa", label: "Bolsa", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>' },
                              { name: "Corazón", label: "Corazón", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>' },
                              { name: "Estrella", label: "Estrella", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>' },
                              { name: "Buscar", label: "Buscar", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>' },
                              { name: "Play", label: "Play", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>' },
                              { name: "Más", label: "Más", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>' },
                              { name: "Cerrar", label: "Cerrar", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>' },
                            ].map((preset) => (
                              <button
                                key={preset.name}
                                type="button"
                                onClick={() => {
                                  onUpdate({
                                    content: {
                                      ...selectedItem.content,
                                      svg: preset.svg,
                                      ariaLabel: preset.label,
                                    },
                                  });
                                }}
                                className="p-1.5 border border-gray-200 rounded-lg bg-gray-50 hover:bg-neutral-900 hover:text-white transition-all text-center flex flex-col items-center gap-1 cursor-pointer"
                              >
                                <InlineSvg svg={preset.svg} height="16px" colorMode="current" />
                                <span className="text-[9px] font-semibold">{preset.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Código SVG o URL */}
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1 flex items-center justify-between">
                            <span>Código SVG o URL</span>
                            <span className="text-[9px] text-gray-400 font-mono">&lt;svg&gt; o /logos/..</span>
                          </label>
                          <textarea
                            rows={2}
                            value={selectedItem.content?.svg || ""}
                            onChange={(e) => onUpdate({ content: { ...selectedItem.content, svg: e.target.value } })}
                            placeholder="Pega aquí el código <svg ...>...</svg> o una URL"
                            className="w-full border rounded-lg p-2 text-[11px] font-mono bg-gray-50 focus:bg-white focus:ring-1 focus:ring-black text-gray-800"
                          />
                        </div>
                      </div>

                      {/* 3. Tamaño del SVG */}
                      <div className="space-y-2 bg-white p-3 rounded-xl border border-gray-200">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-gray-800">
                            Tamaño del SVG ({activeDevicePosition === "mobile" ? "Móvil" : "PC"})
                          </label>
                          <span className="text-[10px] text-gray-500 font-mono font-bold">
                            {currentSvgHeight}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          {[
                            { label: "18px", val: "18px", desc: "Pequeño" },
                            { label: "28px", val: "28px", desc: "Estándar" },
                            { label: "40px", val: "40px", desc: "Grande" },
                            { label: "64px", val: "64px", desc: "Enorme" },
                          ].map((sz) => {
                            const isActive = currentSvgHeight === sz.val;
                            return (
                              <button
                                key={sz.val}
                                type="button"
                                onClick={() => {
                                  const isolated = buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                                    svgHeight: sz.val,
                                    svgWidth: "auto",
                                  });
                                  onUpdate({
                                    ...isolated,
                                    content: { ...selectedItem.content, svgHeight: sz.val, svgWidth: "auto" },
                                  });
                                }}
                                className={`py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer ${
                                  isActive
                                    ? "bg-black text-white border-black font-bold shadow-2xs ring-1 ring-black"
                                    : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                                }`}
                              >
                                <p className="text-[10px] font-bold leading-tight">{sz.label}</p>
                                <p className={`text-[8px] font-mono ${isActive ? "text-gray-300" : "text-gray-400"}`}>{sz.desc}</p>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-[10px] text-gray-500 shrink-0">Personalizado:</span>
                          <input
                            type="text"
                            value={currentSvgHeight}
                            onChange={(e) => {
                              const val = e.target.value;
                              const isolated = buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                                svgHeight: val,
                                svgWidth: "auto",
                              });
                              onUpdate({
                                ...isolated,
                                content: { ...selectedItem.content, svgHeight: val, svgWidth: "auto" },
                              });
                            }}
                            className="w-full border rounded-lg p-1 text-xs font-mono bg-gray-50 focus:bg-white"
                            placeholder="ej: 32px, 2.5rem..."
                          />
                        </div>
                      </div>

                      {/* 4. Modo de Color del SVG */}
                      <div className="space-y-1.5 bg-white p-3 rounded-xl border border-gray-200">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-gray-800">Modo de Color del SVG</label>
                          <span className="text-[10px] text-gray-500 font-mono uppercase">{currentSvgColorMode}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { id: "current", label: "Adaptativo", desc: "currentColor" },
                            { id: "original", label: "Original", desc: "Colores propios" },
                            { id: "white", label: "Blanco", desc: "fill #ffffff" },
                            { id: "black", label: "Negro", desc: "fill #09090b" },
                            { id: "orange", label: "Naranja", desc: "fill Corux" },
                          ].map((cm) => {
                            const isActive = currentSvgColorMode === cm.id;
                            return (
                              <button
                                key={cm.id}
                                type="button"
                                onClick={() => onUpdate({ content: { ...selectedItem.content, svgColorMode: cm.id } })}
                                className={`p-1.5 border rounded-lg text-left transition-all cursor-pointer ${
                                  isActive
                                    ? "bg-black text-white font-bold ring-1 ring-black shadow-2xs"
                                    : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                                }`}
                              >
                                <p className="text-[10px] font-bold leading-tight">{cm.label}</p>
                                <p className={`text-[8px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-400"}`}>{cm.desc}</p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 5. Accesibilidad y SEO */}
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-gray-700">
                          Etiqueta Accesible (aria-label / Lectores de Pantalla)
                        </label>
                        <input
                          type="text"
                          value={selectedItem.content?.ariaLabel || ""}
                          onChange={(e) => onUpdate({ content: { ...selectedItem.content, ariaLabel: e.target.value } })}
                          placeholder="ej: Ver catálogo, Ir al carrito..."
                          className="w-full border rounded-lg p-2 text-xs bg-white"
                        />
                        <p className="text-[9px] text-gray-400">
                          Al no tener texto visible, este valor permite que lectores de pantalla y buscadores sepan la función del botón.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ─── VISTA B: MODO SVG + TEXTO ─── */}
                  {isSvgText && (
                    <div className="space-y-3.5 pt-1">
                      <SvgFieldEditor
                        label="Texto y Gráfico del Botón"
                        text={selectedItem.content?.text || ""}
                        svg={selectedItem.content?.svg || ""}
                        svgHeight={currentSvgHeight}
                        svgColorMode={currentSvgColorMode}
                        placeholder="ej: Comprar Ahora, Descubrir..."
                        onChangeText={(val) => onUpdate({ content: { ...selectedItem.content, text: val } })}
                        onChangeSvg={(val) => onUpdate({ content: { ...selectedItem.content, svg: val } })}
                        onChangeSvgHeight={(val) => {
                          const isolated = buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                            svgHeight: val,
                            svgWidth: "auto",
                          });
                          onUpdate({
                            ...isolated,
                            content: { ...selectedItem.content, svgHeight: val, svgWidth: "auto" },
                          });
                        }}
                        onChangeSvgColorMode={(val) => onUpdate({ content: { ...selectedItem.content, svgColorMode: val } })}
                      />
                    </div>
                  )}

                  {/* ─── VISTA C: MODO SOLO TEXTO ─── */}
                  {isTextOnly && (
                    <div className="space-y-3.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 mb-1">Texto del Botón</label>
                        <input
                          type="text"
                          value={selectedItem.content?.text || ""}
                          onChange={(e) => onUpdate({ content: { ...selectedItem.content, text: e.target.value } })}
                          className="w-full border rounded-lg p-2 text-xs bg-white"
                          placeholder="ej: Ver Catálogo, Descubrir..."
                        />
                      </div>
                    </div>
                  )}

                  {/* ─── CONTROLES COMUNES (ENLACE, TIPOGRAFÍA, FORMAS, TAMAÑOS, SUPERFICIE, COLORES) ─── */}

                  {/* ENLACE (URL DE DESTINO) */}
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1 flex items-center gap-1">
                      <span>Enlace (URL de destino)</span>
                      <ExternalLink className="w-3 h-3 text-gray-400" />
                    </label>
                    <input
                      type="text"
                      value={selectedItem.link?.url || "/categories"}
                      onChange={(e) =>
                        onUpdate({ link: { ...selectedItem.link, url: e.target.value } })
                      }
                      className="w-full border rounded-lg p-2 text-xs bg-white font-mono"
                      placeholder="/categories, /about..."
                    />
                  </div>

                  {/* TIPOGRAFÍA (SOLO SI TIENE TEXTO) */}
                  {!isSvgOnly && (
                    <TextStyleControls
                      style={selectedItem.style || {}}
                      type="button"
                      currentText={selectedItem.content?.text || ""}
                      basicFonts={[
                        { label: "Moderna", val: "font-sans", desc: "Sans-serif" },
                        { label: "Elegante", val: "font-serif", desc: "Serif" },
                        { label: "Técnica", val: "font-mono", desc: "Monospace" },
                      ]}
                      onChange={(nextStyle) => onUpdate({ style: nextStyle })}
                    />
                  )}

                  {/* TAMAÑO DEL BOTÓN (BOTONES CON TEXTO O ICONOS CON FORMA) */}
                  {!isPureSvg && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-[11px] font-semibold text-gray-700">
                          Tamaño del Botón ({activeDevicePosition === "mobile" ? "Móvil" : "PC"})
                        </label>
                        <span className="text-[9px] text-gray-500 font-mono uppercase">
                          {activeDevicePosition === "mobile"
                            ? (selectedItem.style?.mobileButtonSize || selectedItem.style?.mobileSize || "md")
                            : (selectedItem.style?.buttonSize || selectedItem.style?.size || "md")}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: "sm", label: "Pequeño", desc: "Compacto" },
                          { id: "md", label: "Mediano", desc: "Estándar" },
                          { id: "lg", label: "Grande", desc: "Destacado" },
                        ].map((s) => {
                          const currentBtnSize = curVp.buttonSize || curVp.size || "md";
                          const isActive = currentBtnSize === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                                  size: s.id,
                                  buttonSize: s.id,
                                  buttonFontSize: s.id === "sm" ? "12px" : s.id === "lg" ? "16px" : "14px",
                                }));
                              }}
                              className={`py-1.5 px-2 border rounded-md text-center transition-colors cursor-pointer ${
                                isActive
                                  ? "bg-black text-white font-bold"
                                  : "bg-white text-gray-700 hover:bg-gray-100"
                              }`}
                            >
                              <p className="text-[11px] font-semibold">{s.label}</p>
                              <p className="text-[9px] opacity-75">{s.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* FORMAS DE BOTÓN (TEXTO O SVG+TEXTO) */}
                  {!isSvgOnly && (
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Forma del Botón</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: "cuadrado", radius: "rounded-none", label: "Cuadrado", desc: "Recto" },
                          { id: "redondeado", radius: "rounded-xl", label: "Redondeado", desc: "Suave" },
                          { id: "redondo", radius: "rounded-full", label: "Redondo", desc: "Pastilla" },
                        ].map((shape) => {
                          const currentRadius = selectedItem.style?.borderRadius || "rounded-xl";
                          const isActive =
                            selectedItem.style?.buttonShape === shape.id ||
                            currentRadius === shape.radius;
                          return (
                            <button
                              key={shape.id}
                              type="button"
                              onClick={() => onUpdate({
                                style: {
                                  ...selectedItem.style,
                                  buttonShape: shape.id,
                                  borderRadius: shape.radius,
                                  isPureSvg: false,
                                }
                              })}
                              className={`py-2 px-1 border text-center transition-colors cursor-pointer ${shape.radius} ${
                                isActive
                                  ? "bg-black text-white font-bold"
                                  : "bg-white text-gray-700 hover:bg-gray-100"
                              }`}
                            >
                              <p className="text-[11px] font-semibold">{shape.label}</p>
                              <p className="text-[9px] opacity-75">{shape.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* FLECHA DE ACCIÓN */}
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Flecha de Acción</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: true, label: "Con flecha circular", desc: "Microinteracción premium" },
                        { id: false, label: "Sin flecha", desc: isSvgOnly ? "Solo el gráfico SVG" : "Solo texto" },
                      ].map((arr) => {
                        const currentHasArrow = isSvgOnly
                          ? selectedItem.style?.hasArrow === true
                          : selectedItem.style?.hasArrow !== false;
                        const isActive = currentHasArrow === arr.id;
                        return (
                          <button
                            key={String(arr.id)}
                            type="button"
                            onClick={() => onUpdate({ style: { ...selectedItem.style, hasArrow: arr.id } })}
                            className={`p-2 border rounded-lg text-left transition-all cursor-pointer ${
                              isActive
                                ? "bg-black text-white font-bold ring-1 ring-black shadow-xs"
                                : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                            }`}
                          >
                            <p className="text-[11px] font-bold leading-tight">{arr.label}</p>
                            <p className={`text-[9px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-400"}`}>{arr.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* SUPERFICIE (SURFACE) */}
                  {isPureSvg ? (
                    <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-start gap-2">
                      <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Modo Puro SVG Activo</p>
                        <p className="text-[10px] text-blue-700 mt-0.5">
                          El botón es directamente el vector sin caja ni fondo. Si prefieres un botón tipo icono con fondo y bordes, elige &quot;Icono Redondo&quot; o &quot;Icono Suave&quot; arriba.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-gray-800 uppercase tracking-wider">Superficie (Surface)</label>
                        <span className="text-[10px] text-gray-500 font-mono uppercase">{selectedItem.style?.surface || "default"}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 mb-2">
                        {[
                          { id: "default", label: "Default", desc: "Sólido estándar" },
                          { id: "translucent", label: "Translucent", desc: "Translúcido ligero" },
                          { id: "liquid_glass", label: "Liquid Glass", desc: "Apple Glass con highlight" },
                        ].map((srf) => {
                          const current = selectedItem.style?.surface || "default";
                          const isActive = current === srf.id || 
                            (srf.id === "liquid_glass" && (current === "glass_regular" || current === "glass_clear")) || 
                            (srf.id === "default" && current === "solid");
                          return (
                            <button
                              key={srf.id}
                              type="button"
                              onClick={() => onUpdate({ style: { ...selectedItem.style, surface: srf.id } })}
                              className={`p-2 border rounded-lg text-left transition-all cursor-pointer ${
                                isActive ? "bg-black text-white font-bold ring-1 ring-black" : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                              }`}
                            >
                              <p className="text-[11px] font-bold leading-tight">{srf.label}</p>
                              <p className={`text-[9px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-400"}`}>{srf.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* MOVIMIENTO (MOTION) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-gray-800 uppercase tracking-wider">Movimiento (Motion)</label>
                      <span className="text-[10px] text-gray-500 font-mono uppercase">{selectedItem.animation?.type || "none"}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 mb-2">
                      {[
                        { id: "none", label: "None", desc: "Estático táctil" },
                        { id: "subtle", label: "Subtle", desc: "Entrada suave" },
                        { id: "tactile", label: "Tactile", desc: "Física táctil" },
                      ].map((mot) => {
                        const current = selectedItem.animation?.type || "none";
                        const isActive = current === mot.id || 
                          (mot.id === "subtle" && current === "fade-up") || 
                          (mot.id === "tactile" && current === "subtle-scale");
                        return (
                          <button
                            key={mot.id}
                            type="button"
                            onClick={() => onUpdate({ animation: { ...(selectedItem.animation || {}), type: mot.id } })}
                            className={`p-2 border rounded-lg text-left transition-all cursor-pointer ${
                              isActive ? "bg-black text-white font-bold ring-1 ring-black" : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                            }`}
                          >
                            <p className="text-[11px] font-bold leading-tight">{mot.label}</p>
                            <p className={`text-[9px] mt-0.5 ${isActive ? "text-gray-300" : "text-gray-400"}`}>{mot.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* PERSONALIZACIÓN DE COLOR (SOLO SI NO ES PURO SVG) */}
                  {!isPureSvg && (
                    <div className="space-y-3 pt-1 border-t">
                      <ColorPickerInput
                        label="Color de Fondo del Botón"
                        value={selectedItem.style?.backgroundColor?.startsWith("#") ? selectedItem.style.backgroundColor : "#0f172a"}
                        onChange={(val) => {
                          onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { backgroundColor: val }));
                        }}
                        palette={palette}
                      />

                      <ColorPickerInput
                        label={isSvgOnly ? "Color del Icono / Detalle" : "Color del Texto del Botón"}
                        value={selectedItem.style?.textColor?.startsWith("#") ? selectedItem.style.textColor : "#ffffff"}
                        onChange={(val) => {
                          onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, { textColor: val, color: val }));
                        }}
                        palette={palette}
                      />

                      {/* RESPLANDOR DE TEXTO EN BOTÓN */}
                      {!isSvgOnly && (
                        <TextGlowControls
                          element={selectedItem}
                          activeDevice={activeDevicePosition}
                          onDeviceChange={(dev) => {
                            if (onViewportChange) onViewportChange(dev);
                          }}
                          onUpdate={onUpdate}
                          backgroundColor={isSectionBgDark ? "#09090b" : "#ffffff"}
                          textColor={selectedItem.style?.textColor || (isSectionBgDark ? "#ffffff" : "#111827")}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* CONFIGURACIÓN DE BUSCADOR (FORMA DE BOTÓN, TAMAÑOS, COLORES Y DESTINO) */}
            {selectedItem.type === ELEMENT_TYPES.SEARCH && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5">
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-md bg-black text-white">
                    <Search className="w-3.5 h-3.5" />
                  </div>
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">Configurar Buscador</h4>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Texto de ayuda (Placeholder)</label>
                  <input
                    type="text"
                    value={selectedItem.content?.placeholder || ""}
                    onChange={(e) =>
                      onUpdate({ content: { ...selectedItem.content, placeholder: e.target.value } })
                    }
                    placeholder="Buscar productos..."
                    className="w-full border rounded-lg p-2 text-xs bg-white"
                  />
                  <InlineTranslator text={selectedItem.content?.placeholder} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Texto del botón de acción</label>
                  <input
                    type="text"
                    value={selectedItem.content?.buttonText || ""}
                    onChange={(e) =>
                      onUpdate({ content: { ...selectedItem.content, buttonText: e.target.value } })
                    }
                    placeholder="Buscar"
                    className="w-full border rounded-lg p-2 text-xs bg-white"
                  />
                  <InlineTranslator text={selectedItem.content?.buttonText} />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1 flex items-center gap-1">
                    <span>Página de resultados (URL)</span>
                    <ExternalLink className="w-3 h-3 text-gray-400" />
                  </label>
                  <input
                    type="text"
                    value={selectedItem.link?.url || selectedItem.content?.url || "/search"}
                    onChange={(e) =>
                      onUpdate({
                        link: { ...selectedItem.link, url: e.target.value },
                        content: { ...selectedItem.content, url: e.target.value },
                      })
                    }
                    className="w-full border rounded-lg p-2 text-xs bg-white font-mono"
                    placeholder="/search, /categories..."
                  />
                </div>

                {/* TAMAÑO DEL BUSCADOR */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Tamaño</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "sm", label: "Pequeño", desc: "Compacto" },
                      { id: "md", label: "Mediano", desc: "Estándar" },
                      { id: "lg", label: "Grande", desc: "Destacado" },
                    ].map((s) => {
                      const curSearchVp = getElementViewport(selectedItem, activeDevicePosition);
                      const isActive = (curSearchVp.size || curSearchVp.buttonSize || selectedItem.style?.size || selectedItem.style?.buttonSize || "md") === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            const isolated = buildIsolatedElementUpdate(
                              selectedItem,
                              activeDevicePosition,
                              { size: s.id, buttonSize: s.id },
                              { style: { ...selectedItem.style, size: s.id, buttonSize: s.id } }
                            );
                            onUpdate(isolated);
                          }}
                          className={`py-1.5 px-2 border rounded-md text-center transition-colors ${
                            isActive
                              ? "bg-black text-white font-bold"
                              : "bg-white text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          <p className="text-[11px] font-semibold">{s.label}</p>
                          <p className="text-[9px] opacity-75">{s.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* FORMA DEL BUSCADOR Y BOTÓN: CUADRADO, REDONDEADO O REDONDO */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Forma del Buscador</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "cuadrado", radius: "rounded-none", label: "Cuadrado", desc: "Recto" },
                      { id: "redondeado", radius: "rounded-xl", label: "Redondeado", desc: "Suave" },
                      { id: "redondo", radius: "rounded-full", label: "Redondo", desc: "Pastilla" },
                    ].map((shape) => {
                      const curSearchVp = getElementViewport(selectedItem, activeDevicePosition);
                      const currentShape = curSearchVp.buttonShape || selectedItem.style?.buttonShape || (selectedItem.style?.borderRadius === "rounded-full" ? "redondo" : selectedItem.style?.borderRadius === "rounded-none" ? "cuadrado" : "redondo");
                      const isActive = currentShape === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => {
                            const isolated = buildIsolatedElementUpdate(
                              selectedItem,
                              activeDevicePosition,
                              { buttonShape: shape.id, borderRadius: shape.radius },
                              {
                                style: {
                                  ...selectedItem.style,
                                  buttonShape: shape.id,
                                  borderRadius: shape.radius,
                                },
                              }
                            );
                            onUpdate(isolated);
                          }}
                          className={`py-2 px-1 border text-center transition-colors ${shape.radius} ${
                            isActive
                              ? "bg-black text-white font-bold"
                              : "bg-white text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          <p className="text-[11px] font-semibold">{shape.label}</p>
                          <p className="text-[9px] opacity-75">{shape.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ANCHO MÁXIMO DEL BUSCADOR */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Dimensiones del Buscador</label>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { id: "max-w-sm", label: "Pequeño", desc: "380px" },
                      { id: "max-w-md", label: "Mediano", desc: "450px" },
                      { id: "max-w-xl", label: "Grande", desc: "580px" },
                      { id: "w-full", label: "Completo", desc: "100%" },
                    ].map((w) => {
                      const curSearchVp = getElementViewport(selectedItem, activeDevicePosition);
                      const currentW = curSearchVp.maxWidth || selectedItem.style?.maxWidth || "max-w-md";
                      const isCurrent = currentW === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            const isolated = buildIsolatedElementUpdate(
                              selectedItem,
                              activeDevicePosition,
                              { maxWidth: w.id },
                              { style: { ...selectedItem.style, maxWidth: w.id } }
                            );
                            onUpdate(isolated);
                          }}
                          className={`py-1.5 px-1 border rounded-md text-center transition-colors ${
                            isCurrent ? "bg-black text-white font-bold" : "bg-white text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          <p className="text-[10px] font-bold">{w.label}</p>
                          <p className="text-[8px] opacity-75">{w.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* TOGGLES: BOTÓN E ICONO */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center justify-between p-2 bg-white rounded-lg border">
                    <span className="text-[11px] font-semibold text-gray-700">Botón de acción</span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !(selectedItem.style?.showButton !== false);
                        const isolated = buildIsolatedElementUpdate(
                          selectedItem,
                          activeDevicePosition,
                          { showButton: nextVal },
                          { style: { ...selectedItem.style, showButton: nextVal } }
                        );
                        onUpdate(isolated);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                        selectedItem.style?.showButton !== false ? "bg-emerald-600 text-white" : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {selectedItem.style?.showButton !== false ? "Sí" : "No"}
                    </button>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-white rounded-lg border">
                    <span className="text-[11px] font-semibold text-gray-700">Icono lupa</span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !(selectedItem.style?.showIcon !== false);
                        const isolated = buildIsolatedElementUpdate(
                          selectedItem,
                          activeDevicePosition,
                          { showIcon: nextVal },
                          { style: { ...selectedItem.style, showIcon: nextVal } }
                        );
                        onUpdate(isolated);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                        selectedItem.style?.showIcon !== false ? "bg-emerald-600 text-white" : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {selectedItem.style?.showIcon !== false ? "Sí" : "No"}
                    </button>
                  </div>
                </div>

                {/* COLORES PERSONALIZADOS */}
                {(() => {
                  const curSearchVp = getElementViewport(selectedItem, activeDevicePosition);
                  const activeSearchBg = curSearchVp.backgroundColor || selectedItem.style?.backgroundColor || (isSectionBgDark ? "#18181b" : "#ffffff");
                  const activeSearchTextColor = curSearchVp.textColor || curSearchVp.color || selectedItem.style?.textColor || selectedItem.style?.color || (isSectionBgDark ? "#f4f4f5" : "#111827");
                  const activeBtnBg = curSearchVp.buttonBgColor || selectedItem.style?.buttonBgColor || (isSectionBgDark ? "#ffffff" : "#000000");
                  const activeBtnTextColor = curSearchVp.buttonTextColor || selectedItem.style?.buttonTextColor || (isSectionBgDark ? "#09090b" : "#ffffff");

                  return (
                    <div className="space-y-3 pt-2 border-t">
                      <ColorPickerInput
                        label="Color de Fondo del Buscador"
                        value={activeSearchBg}
                        onChange={(val) => {
                          const isolated = buildIsolatedElementUpdate(
                            selectedItem,
                            activeDevicePosition,
                            {
                              backgroundColor: val,
                              isCustomBgColor: Boolean(val),
                            },
                            {
                              style: {
                                ...selectedItem.style,
                                backgroundColor: val,
                                isCustomBgColor: Boolean(val),
                              },
                            }
                          );
                          onUpdate(isolated);
                        }}
                        palette={palette}
                      />

                      <ColorPickerInput
                        label="Color del Texto del Buscador"
                        value={activeSearchTextColor}
                        onChange={(val) => {
                          const isolated = buildIsolatedElementUpdate(
                            selectedItem,
                            activeDevicePosition,
                            {
                              textColor: val,
                              color: val,
                              isCustomTextColor: Boolean(val),
                            },
                            {
                              style: {
                                ...selectedItem.style,
                                textColor: val,
                                color: val,
                                isCustomTextColor: Boolean(val),
                              },
                            }
                          );
                          onUpdate(isolated);
                        }}
                        palette={palette}
                      />

                      <ColorPickerInput
                        label="Color de Fondo del Botón"
                        value={activeBtnBg}
                        onChange={(val) => {
                          const isolated = buildIsolatedElementUpdate(
                            selectedItem,
                            activeDevicePosition,
                            {
                              buttonBgColor: val,
                              isCustomBtnBg: Boolean(val),
                            },
                            {
                              style: {
                                ...selectedItem.style,
                                buttonBgColor: val,
                                isCustomBtnBg: Boolean(val),
                              },
                            }
                          );
                          onUpdate(isolated);
                        }}
                        palette={palette}
                      />

                      <ColorPickerInput
                        label="Color del Texto del Botón"
                        value={activeBtnTextColor}
                        onChange={(val) => {
                          const isolated = buildIsolatedElementUpdate(
                            selectedItem,
                            activeDevicePosition,
                            {
                              buttonTextColor: val,
                              isCustomBtnTextColor: Boolean(val),
                            },
                            {
                              style: {
                                ...selectedItem.style,
                                buttonTextColor: val,
                                isCustomBtnTextColor: Boolean(val),
                              },
                            }
                          );
                          onUpdate(isolated);
                        }}
                        palette={palette}
                      />
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 3. EDICIÓN DE FOTOS E IMÁGENES */}
            {selectedItem.type === ELEMENT_TYPES.IMAGE && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">Fotografía</h4>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">
                    Compresión WebP
                  </span>
                </div>
                
                {/* Previsualización de la imagen actual si existe */}
                {selectedItem.content?.src ? (
                  <div className="relative group/img overflow-hidden rounded-xl border border-gray-200 bg-neutral-900 h-44 w-full">
                    <img src={selectedItem.content.src} alt={selectedItem.content.alt || "Foto"} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => elementImageInputRef.current?.click()}
                        className="px-3 py-1.5 bg-white text-black text-xs font-bold rounded-lg shadow-md hover:bg-neutral-100 flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Cambiar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdate({ content: { ...selectedItem.content, src: "" } })}
                        className="px-3 py-1.5 bg-red-600 text-white text-xs font-bold rounded-lg shadow-md hover:bg-red-700 flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Dropzone vacío para subir desde el dispositivo */
                  <div
                    onClick={() => !isOptimizingElementImg && elementImageInputRef.current?.click()}
                    className="border-2 border-dashed border-gray-300 hover:border-black rounded-xl p-5 text-center cursor-pointer bg-white transition-all group hover:bg-gray-50/60"
                  >
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-neutral-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                        {isOptimizingElementImg ? (
                          <Loader2 className="w-5 h-5 text-neutral-800 animate-spin" />
                        ) : (
                          <Upload className="w-5 h-5 text-neutral-700" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-gray-900">
                          {isOptimizingElementImg ? "Comprimiendo y guardando..." : "Subir Imagen desde este Dispositivo"}
                        </p>
                        <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                          Se optimiza automáticamente a WebP de alta fidelidad y se guarda en la base de datos Firestore.
                        </p>
                      </div>
                      <span className="px-3 py-1.5 bg-black text-white text-[11px] font-bold rounded-lg group-hover:bg-neutral-800 transition-colors shadow-2xs">
                        Seleccionar archivo de tu dispositivo
                      </span>
                    </div>
                  </div>
                )}

                <input
                  ref={elementImageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onClick={(e) => {
                    e.target.value = null;
                  }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setIsOptimizingElementImg(true);
                    try {
                      const optimized = await optimizeImage(file, { maxWidth: 800, maxHeight: 1000, quality: 0.72, folder: "sections", user });
                      const finalImgUrl = optimized.url || optimized.dataUrl;
                      onUpdate({
                        content: {
                          ...selectedItem.content,
                          src: finalImgUrl,
                          alt: file.name.replace(/\.[^/.]+$/, ""),
                        },
                        style: {
                          ...selectedItem.style,
                          cropDesktop: null,
                          cropMobile: null,
                        },
                        viewports: {
                          ...(selectedItem.viewports || {}),
                          desktop: { ...(selectedItem.viewports?.desktop || {}), crop: null },
                          mobile: { ...(selectedItem.viewports?.mobile || {}), crop: null },
                        },
                      });
                      toast.success(`Imagen optimizada a WebP (${Math.round(optimized.size / 1024)} KB) y guardada.`);
                    } catch (err) {
                      console.error(err);
                      toast.error("Error al procesar la imagen seleccionada");
                    } finally {
                      setIsOptimizingElementImg(false);
                      if (e.target) e.target.value = "";
                    }
                  }}
                />

                {/* Alternativa: URL directa */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">O pega una URL de imagen</label>
                  <input
                    type="url"
                    value={selectedItem.content?.src || ""}
                    onChange={(e) => onUpdate({ content: { ...selectedItem.content, src: e.target.value } })}
                    className="w-full border rounded-lg p-2 text-xs bg-white font-mono"
                    placeholder="https://..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Texto Alternativo (SEO y Accesibilidad)</label>
                  <input
                    type="text"
                    value={selectedItem.content?.alt || ""}
                    onChange={(e) => onUpdate({ content: { ...selectedItem.content, alt: e.target.value } })}
                    className="w-full border rounded-lg p-2 text-xs bg-white"
                    placeholder="Descripción de la imagen"
                  />
                </div>

                {/* Forma de las esquinas de la foto */}
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Forma de la Foto</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "Recta", val: "rounded-none" },
                      { label: "Redondeada", val: "rounded-xl" },
                      { label: "Muy Curva", val: "rounded-3xl" },
                    ].map((sh) => (
                      <button
                        key={sh.val}
                        type="button"
                        onClick={() => onUpdate({ style: { ...selectedItem.style, borderRadius: sh.val } })}
                        className={`py-1.5 border rounded-lg text-xs ${
                          (selectedItem.style?.borderRadius || "rounded-xl") === sh.val
                            ? "bg-black text-white font-bold"
                            : "bg-white hover:bg-gray-100"
                        }`}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dimensiones de la Foto: Pequeño, Mediano o Grande */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-semibold text-gray-700">
                      Dimensiones de la Foto ({activeDevicePosition === "mobile" ? "Móvil" : "PC"})
                    </label>
                    <span className="text-[10px] text-gray-500 font-mono uppercase">
                      {getElementViewport(selectedItem, activeDevicePosition).size ||
                        selectedItem.style?.size ||
                        (selectedItem.style?.maxHeight === "max-h-[280px]" ? "sm" : selectedItem.style?.maxHeight === "max-h-[580px]" ? "lg" : "md")}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: "sm", label: "Pequeño", desc: "Compacta", maxHeight: "max-h-[280px]", desktopW: "320px", mobileW: "180px" },
                      { id: "md", label: "Mediano", desc: "Estándar", maxHeight: "max-h-[420px]", desktopW: "520px", mobileW: "280px" },
                      { id: "lg", label: "Grande", desc: "Destacada", maxHeight: "max-h-[580px]", desktopW: "780px", mobileW: "100%" },
                      { id: "full", label: "Completa", desc: "Sin límite", maxHeight: "max-h-none", desktopW: "100%", mobileW: "100%" },
                    ].map((sz) => {
                      const curImgVp = getElementViewport(selectedItem, activeDevicePosition);
                      const isCurrent =
                        (curImgVp.size || selectedItem.style?.size) === sz.id ||
                        (curImgVp.maxHeight || selectedItem.style?.maxHeight || "max-h-[420px]") === sz.maxHeight;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            const isMob = activeDevicePosition === "mobile";
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                              size: sz.id,
                              maxHeight: sz.maxHeight,
                              width: isMob ? sz.mobileW : sz.desktopW,
                              height: "auto",
                            }));
                          }}
                          className={`py-1.5 px-1 border rounded-lg text-center transition-all ${
                            isCurrent
                              ? "bg-black text-white font-bold shadow-xs border-black ring-1 ring-black"
                              : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                          }`}
                        >
                          <p className="text-[11px] font-bold">{sz.label}</p>
                          <p className="text-[9px] opacity-75">{sz.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Posición y Encuadre de la Fotografía (Móvil vs PC) */}
                {selectedItem.content?.src && (
                  <BackgroundImagePositioner
                    style={selectedItem.style}
                    viewports={selectedItem.viewports}
                    imageUrl={selectedItem.content.src}
                    viewport={viewport}
                    onViewportChange={onViewportChange}
                    sectionId={selectedItem.id}
                    title="Encuadre y Posición de la Foto (PC / Móvil)"
                    onUpdate={onUpdate}
                  />
                )}
              </div>
            )}

            {/* 3.1 EDICIÓN DE CIFRA / MÉTRICA */}
            {selectedItem.type === ELEMENT_TYPES.STATISTIC && (
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5">
                <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">Configurar Cifra / Métrica</h4>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Cifra o Número</label>
                  <input
                    type="text"
                    value={selectedItem.content?.number || ""}
                    onChange={(e) => onUpdate({ content: { ...selectedItem.content, number: e.target.value } })}
                    className="w-full border rounded-lg p-2 text-xs bg-white font-bold"
                    placeholder="ej: +10.000 o 99.8%"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Etiqueta o Concepto</label>
                  <input
                    type="text"
                    value={selectedItem.content?.label || ""}
                    onChange={(e) => onUpdate({ content: { ...selectedItem.content, label: e.target.value } })}
                    className="w-full border rounded-lg p-2 text-xs bg-white"
                    placeholder="ej: Clientes Satisfechos"
                  />
                  <InlineTranslator text={selectedItem.content?.label} />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Tamaño de la Cifra</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: "sm", label: "Pequeño", desc: "Compacta" },
                      { id: "md", label: "Mediano", desc: "Estándar" },
                      { id: "lg", label: "Grande", desc: "Destacada" },
                      { id: "xl", label: "Enorme", desc: "Hero" },
                    ].map((sz) => {
                      const curStatVp = getElementViewport(selectedItem, activeDevicePosition);
                      const isActive = (curStatVp.size || selectedItem.style?.size || "md") === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                              size: sz.id,
                            }));
                          }}
                          className={`py-2 px-1 border rounded-lg text-center transition-all ${
                            isActive
                              ? "bg-black text-white font-bold ring-1 ring-black shadow-xs"
                              : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                          }`}
                        >
                          <p className="text-[11px] font-semibold">{sz.label}</p>
                          <p className={`text-[9px] ${isActive ? "text-gray-300" : "text-gray-400"}`}>{sz.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <ColorPickerInput
                  label="Color de la Cifra"
                  value={selectedItem.style?.textColor || selectedItem.style?.color || "#111827"}
                  onChange={(val) => onUpdate({ style: { ...selectedItem.style, textColor: val, color: val } })}
                  palette={palette}
                />
              </div>
            )}

            {/* 3.2 EDICIÓN DE ICONO */}
            {selectedItem.type === ELEMENT_TYPES.ICON && (
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-3.5">
                <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">Configurar Icono</h4>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1">Nombre del Icono (Lucide)</label>
                  <input
                    type="text"
                    value={selectedItem.content?.iconName || "Sparkles"}
                    onChange={(e) => onUpdate({ content: { ...selectedItem.content, iconName: e.target.value } })}
                    className="w-full border rounded-lg p-2 text-xs bg-white font-mono"
                    placeholder="ej: Sparkles, ShieldCheck, Truck, Zap..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Tamaño del Icono</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: "sm", label: "Pequeño", desc: "24px" },
                      { id: "md", label: "Mediano", desc: "40px" },
                      { id: "lg", label: "Grande", desc: "64px" },
                      { id: "xl", label: "Enorme", desc: "96px" },
                    ].map((sz) => {
                      const curIconVp = getElementViewport(selectedItem, activeDevicePosition);
                      const isActive = (curIconVp.size || selectedItem.style?.size || "md") === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            onUpdate(buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                              size: sz.id,
                              width: "auto",
                              height: "auto",
                            }));
                          }}
                          className={`py-2 px-1 border rounded-lg text-center transition-all ${
                            isActive
                              ? "bg-black text-white font-bold ring-1 ring-black shadow-xs"
                              : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                          }`}
                        >
                          <p className="text-[11px] font-semibold">{sz.label}</p>
                          <p className={`text-[9px] ${isActive ? "text-gray-300" : "text-gray-400"}`}>{sz.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <ColorPickerInput
                  label="Color del Icono"
                  value={selectedItem.style?.color || selectedItem.style?.textColor || "#111827"}
                  onChange={(val) => onUpdate({ style: { ...selectedItem.style, color: val, textColor: val } })}
                  palette={palette}
                />
              </div>
            )}

            {/* 4. FORMA DE CATEGORÍAS O PRODUCTOS DESTACADOS (ELEMENTO) */}
            {(selectedItem.type === ELEMENT_TYPES.PRODUCT_GRID || selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID) && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider">
                    Forma de {selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "las Categorías" : "los Productos"}
                  </h4>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">
                    {selectedItem.style?.cardShape === "cuadrado_redondeado" ? "cuadrado_sin_bordes" : (selectedItem.style?.cardShape || (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "cuadrado_sin_bordes" : "cuadrado_sin_bordes"))}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500">
                  Selecciona la silueta geométrica para {selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "las fotos de categoría" : "las tarjetas de producto"}:
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {(selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? CATEGORY_SHAPE_OPTIONS : SHAPE_OPTIONS).map((sh) => {
                    const rawShape = selectedItem.style?.cardShape;
                    const currentShape = (rawShape === "cuadrado_redondeado" || rawShape === "cuadrado_esquinas" || rawShape === "cuadrado")
                      ? "cuadrado_sin_bordes"
                      : (rawShape || (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "cuadrado_sin_bordes" : "cuadrado_sin_bordes"));
                    const isSelected = currentShape === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => {
                          const isolated = buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                            cardShape: sh.id,
                          });
                          onUpdate({
                            ...isolated,
                            content: { ...selectedItem.content, cardShape: sh.id },
                            style: { ...(isolated.style || selectedItem.style), cardShape: sh.id },
                          });
                        }}
                        className={`p-2.5 border rounded-xl text-left transition-all flex flex-col justify-between ${
                          isSelected
                            ? "bg-black text-white border-black ring-1 ring-black shadow-xs"
                            : "bg-white text-gray-800 hover:bg-gray-100 border-gray-200"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className="text-base leading-none">{sh.icon}</span>
                          {isSelected && <span className="text-[9px] bg-white/20 px-1 rounded">Activo</span>}
                        </div>
                        <span className="text-xs font-bold leading-tight">{sh.label}</span>
                        <span className={`text-[10px] mt-0.5 ${isSelected ? "text-gray-300" : "text-gray-400"}`}>
                          {sh.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5. TAMAÑO DE LOS BLOQUES / TARJETAS (ELEMENTO) */}
            {(selectedItem.type === ELEMENT_TYPES.PRODUCT_GRID || selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID) && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layout className="w-3.5 h-3.5 text-gray-600" />
                    <span>Tamaño de los Bloques</span>
                  </h4>
                  <span className="text-[10px] font-mono text-gray-500 uppercase">
                    {selectedItem.style?.blockSize || selectedItem.content?.blockSize || (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "enorme" : "medium")}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500">
                  {selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID
                    ? "Escala y columnas de categorías (PC / Móvil):"
                    : "Escala y densidad de las tarjetas de producto:"}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {(selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID
                    ? CATEGORY_SIZE_OPTIONS
                    : [
                        { id: "small", label: "Pequeño", desc: "Compacto" },
                        { id: "medium", label: "Mediano", desc: "Estándar" },
                        { id: "large", label: "Grande", desc: "Destacado" },
                        { id: "xlarge", label: "Extra Grande", desc: "Hero / Máximo" },
                      ]
                  ).map((size) => {
                    const rawSize = selectedItem.style?.blockSize || selectedItem.content?.blockSize || (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "enorme" : "medium");
                    const normalizedSize =
                      rawSize === "xlarge" || rawSize === "xl"
                        ? (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "enorme" : "xlarge")
                        : rawSize === "large" || rawSize === "lg"
                        ? (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "grande" : "large")
                        : rawSize === "medium" || rawSize === "md"
                        ? (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "mediano" : "medium")
                        : rawSize === "small" || rawSize === "sm"
                        ? (selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID ? "pequeño" : "small")
                        : rawSize;
                    const isSelected = normalizedSize === size.id;
                    return (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() => {
                          const isolated = buildIsolatedElementUpdate(selectedItem, activeDevicePosition, {
                            blockSize: size.id,
                            size: size.id,
                          });
                          onUpdate({
                            ...isolated,
                            content: { ...selectedItem.content, blockSize: size.id },
                            style: { ...(isolated.style || selectedItem.style), blockSize: size.id, size: size.id },
                          });
                        }}
                        className={`p-2 border rounded-lg text-left transition-all ${
                          isSelected
                            ? "bg-black text-white border-black ring-1 ring-black shadow-xs font-bold"
                            : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                        }`}
                      >
                        <p className="text-xs font-semibold">{size.label}</p>
                        <p className={`text-[10px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{size.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

                        {/* 5.1 COLORES DEL BOTÓN DE PRODUCTO (ELEMENTO PRODUCT_GRID) */}
            {(selectedItem.type === ELEMENT_TYPES.PRODUCT_GRID || selectedItem.type === "product_grid") && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-gray-600" />
                    <span>Colores del Botón (+)</span>
                  </h4>
                </div>
                <p className="text-[11px] text-gray-500">
                  Fondo y texto del botón de añadir a la cesta para esta cuadrícula:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ColorPickerInput
                    label="Fondo del Botón (+)"
                    value={selectedItem.style?.buttonBgColor || selectedItem.content?.buttonBgColor || ""}
                    onChange={(val) => {
                      onUpdate({
                        content: { ...selectedItem.content, buttonBgColor: val },
                        style: { ...(selectedItem.style || {}), buttonBgColor: val },
                      });
                    }}
                    palette={palette}
                  />
                  <ColorPickerInput
                    label="Texto del Botón (+)"
                    value={selectedItem.style?.buttonTextColor || selectedItem.content?.buttonTextColor || ""}
                    onChange={(val) => {
                      onUpdate({
                        content: { ...selectedItem.content, buttonTextColor: val },
                        style: { ...(selectedItem.style || {}), buttonTextColor: val },
                      });
                    }}
                    palette={palette}
                  />
                </div>
              </div>
            )}

            {/* 6. GESTIÓN DE BLOQUES DE MARCAS Y CATEGORÍAS (ELEMENTO CATEGORY_GRID) */}
            {selectedItem.type === ELEMENT_TYPES.CATEGORY_GRID && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Carrusel de Categorías</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatInlineItem(null);
                      setNewCatName("");
                      setNewCatSlug("");
                      setNewCatImage("");
                      setShowAddCatInline(!showAddCatInline);
                    }}
                    className="px-2 py-1 bg-black text-white hover:bg-neutral-800 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{showAddCatInline ? "Cerrar" : "Añadir Marca"}</span>
                  </button>
                </div>

                <p className="text-[11px] text-gray-500">
                  Selecciona qué marcas o colecciones mostrar en este carrusel, edita sus logos y nombres, o añade nuevas firmas:
                </p>

                {/* FORMULARIO DESPLEGABLE PARA AÑADIR O EDITAR MARCA */}
                {showAddCatInline && (
                  <div className="p-3 bg-white rounded-xl border border-emerald-300 space-y-2.5 shadow-xs animate-in fade-in-50 duration-150">
                    <div className="flex items-center justify-between border-b pb-1.5">
                      <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                        {editingCatInlineItem ? <Pencil className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        <span>{editingCatInlineItem ? "Editar Marca" : "Nueva Marca / Categoría"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddCatInline(false);
                          setEditingCatInlineItem(null);
                        }}
                        className="text-gray-400 hover:text-black text-xs"
                      >
                        ✕
                      </button>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Nombre de la Marca:</label>
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => {
                          setNewCatName(e.target.value);
                          if (!editingCatInlineItem && (!newCatSlug || newCatSlug === newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"))) {
                            setNewCatSlug(e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"));
                          }
                        }}
                        placeholder="Ej: Aura Studio, Atelier Nord..."
                        className="w-full p-1.5 border rounded-lg text-xs font-semibold text-gray-900"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Ruta / Enlace:</label>
                      <input
                        type="text"
                        value={newCatSlug}
                        onChange={(e) => setNewCatSlug(e.target.value)}
                        placeholder="aura-studio"
                        className="w-full p-1.5 border rounded-lg text-xs font-mono text-gray-900"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-gray-600 block mb-0.5">Logo / Foto de la Marca o Categoría:</label>
                      {newCatImage ? (
                        <div className="flex items-center gap-2 p-1.5 border rounded-lg bg-gray-50">
                          <img src={newCatImage} alt="" className="w-10 h-10 rounded object-cover border shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-[10px] text-emerald-600 font-semibold">✓ Imagen cargada</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNewCatImage("")}
                            className="text-xs text-red-500 hover:text-red-700 p-1"
                            title="Quitar foto"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => catInlineImageInputRef.current?.click()}
                          className="w-full py-2 px-3 border border-dashed border-gray-300 hover:border-black rounded-lg text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
                        >
                          <Upload className="w-3.5 h-3.5 text-gray-500" />
                          <span>Subir foto desde este dispositivo</span>
                        </button>
                      )}
                      <input
                        type="text"
                        value={newCatImage}
                        onChange={(e) => setNewCatImage(e.target.value)}
                        placeholder="O pega URL (https://...)"
                        className="w-full mt-1.5 p-1.5 border rounded-lg text-[11px] font-mono text-gray-900"
                      />
                    </div>

                    <label className="flex items-center gap-1.5 text-[10px] text-gray-600 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={saveToStoreGlobal}
                        onChange={(e) => setSaveToStoreGlobal(e.target.checked)}
                        className="rounded text-emerald-600"
                      />
                      <span>Sincronizar con catálogo de Firestore</span>
                    </label>

                    <button
                      type="button"
                      disabled={isSubmittingCat || !newCatName.trim()}
                      onClick={async () => {
                        setIsSubmittingCat(true);
                        try {
                          const slug = (newCatSlug.trim() || newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-")).replace(/^\/+/, "");
                          const img = newCatImage.trim() || "";
                          const currentCustom = selectedItem.content?.customCategories || [];

                          if (editingCatInlineItem) {
                            // Edición de marca existente
                            const existsInCustom = currentCustom.some(c => c.id === editingCatInlineItem.id || c.slug === editingCatInlineItem.slug);
                            let updatedCustom;
                            if (existsInCustom) {
                              updatedCustom = currentCustom.map(c => {
                                if (c.id === editingCatInlineItem.id || c.slug === editingCatInlineItem.slug) {
                                  return { ...c, id: editingCatInlineItem.id, name: newCatName.trim(), slug, image: img };
                                }
                                return c;
                              });
                            } else {
                              updatedCustom = [...currentCustom, { id: editingCatInlineItem.id, name: newCatName.trim(), slug, image: img }];
                            }

                            onUpdate({
                              content: {
                                ...(selectedItem.content || {}),
                                customCategories: updatedCustom,
                              },
                            });

                            if (saveToStoreGlobal && !editingCatInlineItem.id?.startsWith("cat_custom_")) {
                              try {
                                await updateAdminCategory(editingCatInlineItem.id, { name: newCatName.trim(), slug, image: img }, user);
                              } catch (e) {
                                console.warn("Could not sync with store global:", e);
                              }
                            }

                            toast.success(`Marca "${newCatName}" actualizada.`);
                          } else {
                            // Creación de nueva marca
                            const catObj = {
                              name: newCatName.trim(),
                              slug,
                              image: img,
                              active: true,
                            };

                            let createdDoc = null;
                            if (saveToStoreGlobal) {
                              try {
                                createdDoc = await createAdminCategory(catObj, user);
                              } catch (e) {
                                console.warn("Could not save to store global:", e);
                              }
                            }

                            const finalId = createdDoc?.id || `cat_custom_${Date.now()}`;
                            const newCatItem = { id: finalId, name: catObj.name, slug: catObj.slug, image: catObj.image };
                            const updatedCustom = [...currentCustom, newCatItem];

                            let updatedSelected = selectedItem.content?.selectedCategoryIds;
                            if (Array.isArray(updatedSelected)) {
                              updatedSelected = [...updatedSelected, finalId];
                            }

                            onUpdate({
                              content: {
                                ...(selectedItem.content || {}),
                                customCategories: updatedCustom,
                                ...(updatedSelected ? { selectedCategoryIds: updatedSelected } : {}),
                              },
                            });

                            toast.success(`Marca "${newCatName}" añadida al carrusel.`);
                          }

                          setNewCatName("");
                          setNewCatSlug("");
                          setNewCatImage("");
                          setEditingCatInlineItem(null);
                          setShowAddCatInline(false);
                        } catch (err) {
                          console.error(err);
                          toast.error("Error al procesar la marca");
                        } finally {
                          setIsSubmittingCat(false);
                        }
                      }}
                      className="w-full py-1.5 bg-black text-white rounded-lg text-xs font-bold hover:bg-neutral-800 disabled:opacity-50 transition-colors"
                    >
                      {isSubmittingCat ? "Guardando..." : editingCatInlineItem ? "Guardar Cambios" : "Añadir a las Marcas"}
                    </button>
                  </div>
                )}

                {/* LISTADO DE MARCAS Y CATEGORÍAS CON TOGGLE, EDICIÓN Y REORDENADO */}
                {(() => {
                  const storeCats = sharedData?.categories || [];
                  const customCats = selectedItem.content?.customCategories || [];

                  const customById = new Map();
                  const customBySlug = new Map();
                  customCats.forEach(c => {
                    if (c.id) customById.set(c.id, c);
                    if (c.slug) customBySlug.set(c.slug, c);
                  });

                  // 1. Catálogo original con modificaciones aplicadas
                  const mergedStoreCats = storeCats.map(c => {
                    const override = (c.id && customById.get(c.id)) || (c.slug && customBySlug.get(c.slug));
                    return override ? { ...c, ...override, isOverridden: true } : c;
                  });

                  // 2. Elementos puramente personalizados
                  const storeIds = new Set(storeCats.map(c => c.id));
                  const storeSlugs = new Set(storeCats.map(c => c.slug).filter(Boolean));
                  const uniqueCustom = customCats.filter(c => (!c.id || !storeIds.has(c.id)) && (!c.slug || !storeSlugs.has(c.slug)));

                  let allAvailable = [...mergedStoreCats, ...uniqueCustom];

                  // Orden si existe
                  const categoryOrder = selectedItem.content?.categoryOrder;
                  if (Array.isArray(categoryOrder) && categoryOrder.length > 0) {
                    const orderMap = new Map(categoryOrder.map((id, index) => [id, index]));
                    allAvailable.sort((a, b) => {
                      const indexA = orderMap.has(a.id) ? orderMap.get(a.id) : 9999;
                      const indexB = orderMap.has(b.id) ? orderMap.get(b.id) : 9999;
                      return indexA - indexB;
                    });
                  }

                  if (allAvailable.length === 0) {
                    return (
                      <div className="p-3 bg-white rounded-lg border text-center text-[11px] text-gray-500">
                        No hay marcas creadas aún. Usa el botón "+ Añadir Marca" para crear la primera.
                      </div>
                    );
                  }

                  const selectedIds = selectedItem.content?.selectedCategoryIds;

                  return (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {allAvailable.map((cat, idx) => {
                        const isCustom = uniqueCustom.some(c => c.id === cat.id);
                        const isOverridden = Boolean(cat.isOverridden);
                        const isSelected = Array.isArray(selectedIds)
                          ? selectedIds.includes(cat.id)
                          : true;

                        const catImg = cat.image || cat.imageUrl || cat.logo || "";

                        return (
                          <div
                            key={cat.id || cat.slug || idx}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-2 transition-all ${
                              isSelected
                                ? "bg-white border-gray-300 shadow-2xs"
                                : "bg-gray-100/60 border-gray-200 opacity-60"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {catImg ? (
                                <img
                                  src={catImg}
                                  alt=""
                                  className="w-7 h-7 rounded-md object-cover border shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-md bg-gray-100 flex items-center justify-center border shrink-0 text-gray-400">
                                  <Sparkles className="w-3.5 h-3.5" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-gray-900 truncate">{cat.name}</p>
                                  <span className={`text-[8px] px-1 py-0.2 rounded font-medium ${
                                    isCustom ? "bg-purple-100 text-purple-700" : isOverridden ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
                                  }`}>
                                    {isCustom ? "Custom" : isOverridden ? "Editada" : "Catálogo"}
                                  </span>
                                </div>
                                <span className="text-[9px] text-gray-400 font-mono truncate block">
                                  /{cat.slug || cat.id}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              {/* Reordenar */}
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  const newItems = [...allAvailable];
                                  const temp = newItems[idx];
                                  newItems[idx] = newItems[idx - 1];
                                  newItems[idx - 1] = temp;
                                  const newOrder = newItems.map(c => c.id);
                                  onUpdate({
                                    content: {
                                      ...(selectedItem.content || {}),
                                      categoryOrder: newOrder,
                                    },
                                  });
                                }}
                                className="p-1 rounded text-gray-400 hover:text-black disabled:opacity-20"
                                title="Mover antes"
                              >
                                <ChevronUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === allAvailable.length - 1}
                                onClick={() => {
                                  const newItems = [...allAvailable];
                                  const temp = newItems[idx];
                                  newItems[idx] = newItems[idx + 1];
                                  newItems[idx + 1] = temp;
                                  const newOrder = newItems.map(c => c.id);
                                  onUpdate({
                                    content: {
                                      ...(selectedItem.content || {}),
                                      categoryOrder: newOrder,
                                    },
                                  });
                                }}
                                className="p-1 rounded text-gray-400 hover:text-black disabled:opacity-20"
                                title="Mover después"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </button>

                              {/* Editar */}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatInlineItem(cat);
                                  setNewCatName(cat.name || "");
                                  setNewCatSlug(cat.slug || cat.id || "");
                                  setNewCatImage(cat.image || cat.imageUrl || cat.logo || "");
                                  setSaveToStoreGlobal(!isCustom && !cat.id?.startsWith("cat_custom_"));
                                  setShowAddCatInline(true);
                                }}
                                className="p-1 rounded text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                                title="Editar marca"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>

                              {/* Toggle botón */}
                              <button
                                type="button"
                                onClick={() => {
                                  let newIds;
                                  if (!Array.isArray(selectedIds)) {
                                    newIds = isSelected
                                      ? allAvailable.map(c => c.id).filter(id => id !== cat.id)
                                      : allAvailable.map(c => c.id);
                                  } else {
                                    newIds = isSelected
                                      ? selectedIds.filter(id => id !== cat.id)
                                      : [...selectedIds, cat.id];
                                  }
                                  onUpdate({
                                    content: {
                                      ...(selectedItem.content || {}),
                                      selectedCategoryIds: newIds,
                                    },
                                  });
                                }}
                                className={`p-1 rounded-md text-[10px] font-bold transition-colors ${
                                  isSelected
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "bg-gray-200 text-gray-500 hover:bg-gray-300"
                                }`}
                                title={isSelected ? "Ocultar" : "Mostrar"}
                              >
                                {isSelected ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              </button>

                              {/* Borrar o restaurar si es personalizada/editada */}
                              {(isCustom || isOverridden) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = customCats.filter(c => c.id !== cat.id && c.slug !== cat.slug);
                                    let newSel = selectedIds;
                                    if (isCustom && Array.isArray(newSel)) {
                                      newSel = newSel.filter(id => id !== cat.id);
                                    }
                                    onUpdate({
                                      content: {
                                        ...(selectedItem.content || {}),
                                        customCategories: updated,
                                        ...(newSel ? { selectedCategoryIds: newSel } : {}),
                                      },
                                    });
                                    toast.success(isCustom ? "Marca eliminada." : "Marca restablecida.");
                                  }}
                                  className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title={isCustom ? "Eliminar" : "Restablecer al catálogo"}
                                >
                                  {isCustom ? <Trash2 className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Movimiento de Entrada (GSAP ScrollTrigger) */}
            <div className="p-3 bg-gray-50 rounded-xl border space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-gray-600" />
                  <span>Efecto de Entrada al Scroll (GSAP)</span>
                </label>
                <span className="text-[10px] text-gray-500 font-mono uppercase">
                  {selectedItem.animation?.type || "none"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "none", label: "Estático", desc: "Sin efecto" },
                  { id: "fade-up", label: "Aparición", desc: "Fade up suave" },
                  { id: "subtle-scale", label: "Escala", desc: "Zoom sutil" },
                ].map((anim) => {
                  const isSelected = (selectedItem.animation?.type || "none") === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() => onUpdate({ animation: { ...(selectedItem.animation || {}), type: anim.id } })}
                      className={`p-2 border rounded-lg text-left transition-all ${
                        isSelected
                          ? "bg-black text-white border-black ring-1 ring-black shadow-xs font-bold"
                          : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                      }`}
                    >
                      <p className="text-xs font-semibold">{anim.label}</p>
                      <p className={`text-[10px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{anim.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================= SI ES CONTENEDOR (Opciones de carrusel móvil) ================= */}
        {selectedType === "container" && isMob && ["grid-2", "grid-3", "grid-4", "cards"].includes(selectedItem.layout) && (
          <div className="space-y-4">
            <CarouselSettingsEditor
              carouselConfig={selectedItem.style?.carousel || selectedItem.carousel || {}}
              title="Opciones de Carrusel Móvil (Contenedor / Galería)"
              subtitle="Configura flechas táctiles, deslizamiento automático o avance 1 en 1 en versión móvil (en ordenador se muestran como bloques fijos colocados)."
              onChange={(newConfig) => {
                onUpdate({
                  style: {
                    ...(selectedItem.style || {}),
                    carousel: newConfig,
                  },
                  carousel: newConfig,
                });
              }}
            />
          </div>
        )}

        {/* ================= 2. BOTÓN DE PERSONALIZACIÓN AVANZADA (OCULTO EN SECCIONES COMPLEJAS / PROTEGIDAS) ================= */}
        {!isComplexSection && (
          <div className="pt-4 border-t">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-bold flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-gray-600" />
                <span>Personalización Avanzada</span>
              </span>
              <span className="text-gray-500">
                {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            {/* PANEL TÉCNICO AVANZADO */}
            {showAdvanced && (
              <div className="mt-3 p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-4 animate-in fade-in duration-150">
                <div className="flex border-b text-[11px] font-semibold pb-1 gap-4">
                  <button
                    type="button"
                    onClick={() => setAdvancedTab("layout")}
                    className={`pb-1 border-b-2 flex items-center gap-1 ${
                      advancedTab === "layout" ? "border-black text-black" : "border-transparent text-gray-500"
                    }`}
                  >
                    <Layout className="w-3 h-3" />
                    <span>Estructura y Rejillas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdvancedTab("visibility")}
                    className={`pb-1 border-b-2 flex items-center gap-1 ${
                      advancedTab === "visibility" ? "border-black text-black" : "border-transparent text-gray-500"
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Dispositivos</span>
                  </button>
                </div>

                {advancedTab === "layout" && (
                  <div className="space-y-3 text-xs">
                    {selectedType === "container" && (
                      <div>
                        <label className="block text-[11px] font-medium text-gray-600 mb-1">Disposición</label>
                        <select
                          value={selectedItem.layout || "flex-col"}
                          onChange={(e) => onUpdate({ layout: e.target.value })}
                          className="w-full border rounded-lg p-2 bg-white text-xs font-medium text-gray-800"
                        >
                          <option value="flex-col">Columna vertical</option>
                          <option value="flex-row">Fila horizontal</option>
                          <option value="stack">Apilado centrado</option>
                          <option value="grid-2">Rejilla de 2 columnas</option>
                          <option value="grid-3">Rejilla de 3 columnas</option>
                          <option value="grid-4">Rejilla de 4 columnas</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {advancedTab === "visibility" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-gray-500 pb-1 border-b">
                      <span>Configuración de visibilidad</span>
                      <span className="font-semibold text-gray-700">
                        {isMob
                          ? ((selectedType === "section" ? sectionShowMobile : elementShowMobile) ? "Visible en Móvil" : "Oculto en Móvil")
                          : isTablet
                          ? ((selectedType === "section" ? sectionShowTablet : elementShowTablet) ? "Visible en Tablet" : "Oculto en Tablet")
                          : ((selectedType === "section" ? sectionShowDesktop : elementShowDesktop) ? "Visible en PC" : "Oculto en PC")}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (selectedType === "section") handleToggleSectionDevice("desktop");
                        else handleToggleElementDevice("desktop");
                      }}
                      className={`w-full flex items-center justify-between p-2.5 border rounded-lg transition-colors ${
                        (selectedType === "section" ? sectionShowDesktop : elementShowDesktop)
                          ? "bg-slate-50 border-slate-500 font-semibold"
                          : "bg-white border-gray-200 text-gray-400 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Monitor className="w-4 h-4 text-blue-600" />
                        <span>Mostrar en Ordenadores (PC / Portátil)</span>
                      </div>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                        (selectedType === "section" ? sectionShowDesktop : elementShowDesktop)
                          ? "bg-black text-white border-black font-bold"
                          : "border-gray-300 bg-white"
                      }`}>
                        {(selectedType === "section" ? sectionShowDesktop : elementShowDesktop) ? "✓" : ""}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (selectedType === "section") handleToggleSectionDevice("tablet");
                        else handleToggleElementDevice("tablet");
                      }}
                      className={`w-full flex items-center justify-between p-2.5 border rounded-lg transition-colors ${
                        (selectedType === "section" ? sectionShowTablet : elementShowTablet)
                          ? "bg-slate-50 border-slate-500 font-semibold"
                          : "bg-white border-gray-200 text-gray-400 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Tablet className="w-4 h-4 text-indigo-600" />
                        <span>Mostrar en Tablets (iPad)</span>
                      </div>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                        (selectedType === "section" ? sectionShowTablet : elementShowTablet)
                          ? "bg-black text-white border-black font-bold"
                          : "border-gray-300 bg-white"
                      }`}>
                        {(selectedType === "section" ? sectionShowTablet : elementShowTablet) ? "✓" : ""}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (selectedType === "section") handleToggleSectionDevice("mobile");
                        else handleToggleElementDevice("mobile");
                      }}
                      className={`w-full flex items-center justify-between p-2.5 border rounded-lg transition-colors ${
                        (selectedType === "section" ? sectionShowMobile : elementShowMobile)
                          ? "bg-slate-50 border-slate-500 font-semibold"
                          : "bg-white border-gray-200 text-gray-400 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-emerald-600" />
                        <span>Mostrar en Dispositivos Móviles</span>
                      </div>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                        (selectedType === "section" ? sectionShowMobile : elementShowMobile)
                          ? "bg-black text-white border-black font-bold"
                          : "border-gray-300 bg-white"
                      }`}>
                        {(selectedType === "section" ? sectionShowMobile : elementShowMobile) ? "✓" : ""}
                      </span>
                    </button>

                    {((selectedType === "section" && !sectionShowDesktop && !sectionShowTablet && !sectionShowMobile) ||
                      (selectedType !== "section" && !elementShowDesktop && !elementShowTablet && !elementShowMobile)) && (
                      <p className="text-[10px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200 flex items-center gap-1.5">
                        <EyeOff className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                        <span>Al desmarcar todos, se oculta completamente de la web.</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
    </InspectorThemeContext.Provider>
  );
}
