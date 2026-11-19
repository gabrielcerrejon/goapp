"use client";

import { useState, useEffect, createContext, useContext } from "react";
import { isDarkColor, getAutoTextColor, isVeryLightColor, isColorRiskyForThemeSwitch, THEME_SWITCH_WARNING_MESSAGE, LIGHT_THEME_RESTRICTION_MESSAGE } from "@/lib/utils/colorContrast";
import {
  Sparkles,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Pencil,
  Copy,
  Trash2,
  Plus,
  ArrowRight,
  ExternalLink,
  Check,
  Image as ImageIcon,
  HelpCircle,
  Undo2,
  Redo2,
  RotateCcw,
  Languages,
  X,
  Smartphone,
  Monitor,
  Heart,
  Zap,
  ShoppingBag,
  Layers,
  MessageSquare,
  ShieldCheck,
  LayoutGrid,
  Save,
  UploadCloud,
  Palette,
  Sun,
  Moon,
  Lock,
  Flame,
  Upload,
  Loader2,
} from "lucide-react";
import { ELEMENT_TYPES, SECTION_TYPES, createSectionPreset } from "@/lib/builder/schema";
import { CATEGORY_SHAPE_OPTIONS, CATEGORY_SIZE_OPTIONS, SHAPE_OPTIONS } from "@/lib/builder/shapes";
import { translateTextOnline } from "@/services/translations";
import { createAdminCategory, updateAdminCategory } from "@/services/categories";
import { useAuth } from "@/contexts/AuthContext";
import { optimizeImage, processAndUploadProductImage } from "@/lib/utils/imageOptimizer";
import { BRANDS, getLiveBrandsCache } from "@/data/brands";
import { getBrandsRealtime } from "@/services/brands";
import BrandLogo from "@/components/brand/BrandLogos";
import NoxaLogo from "@/components/brand/NoxaLogo";
import { saveCachedBrandBackgrounds, getBrandHeroImage } from "@/services/brandBackgrounds";
import { designTokens } from "@/config/designSystem";
import toast from "react-hot-toast";
import useStoreConfig from "@/hooks/useStoreConfig";
import { isParentProjectFootprintActive } from "@/config/store.config";
import PageRenderer from "@/components/builder/PageRenderer";
import RealisticLaptop from "./mockups/RealisticLaptop";
import RealisticPhone from "./mockups/RealisticPhone";
import CatalogCanvasPreview from "./CatalogCanvasPreview";
import AboutCanvasPreview from "./AboutCanvasPreview";
import BrandsCanvasPreview from "./BrandsCanvasPreview";
import EditorStaticHeader from "./EditorStaticHeader";
import BlackFridayProductPicker from "./BlackFridayProductPicker";
import EditorStaticFooter from "./EditorStaticFooter";
import SvgFieldEditor from "@/components/admin/SvgFieldEditor";
import {
  THEME_LIGHT_TONES,
  THEME_DARK_TONES,
  DEFAULT_LIGHT_TONE,
  DEFAULT_DARK_TONE,
} from "@/config/themePresets";

// Muestras de fotos eliminadas por petición del usuario
const SAMPLE_PHOTOS = [];

const PRESET_CAROUSEL_COLORS = [
  { label: "Gris Estándar", hex: "#9ca3af" },
  { label: "Gris Oscuro", hex: "#4b5563" },
  { label: "Blanco", hex: "#ffffff" },
  { label: "Negro", hex: "#111111" },
  { label: "Naranja Noxa", hex: "#FF5E00" },
  { label: "Azul Deportivo", hex: "#0088FF" },
  { label: "Rojo Carmesí", hex: "#E11D48" },
  { label: "Verde Esmeralda", hex: "#10B981" },
  { label: "Violeta Tech", hex: "#8B5CF6" },
];

const PRESET_GLOW_COLORS = [
  { label: "Naranja Fuego", hex: "#FF5E00" },
  { label: "Naranja Neón", hex: "#FF5500" },
  { label: "Azul Eléctrico", hex: "#0088FF" },
  { label: "Rojo Escarlata", hex: "#EF4444" },
  { label: "Rojo Carmesí", hex: "#E11D48" },
  { label: "Verde Neón", hex: "#10B981" },
  { label: "Violeta Tech", hex: "#8B5CF6" },
  { label: "Ámbar Dorado", hex: "#FFC000" },
  { label: "Blanco Puro", hex: "#FFFFFF" },
];

const PRESET_OPTIONS_EASY = [
  {
    type: SECTION_TYPES.HERO,
    title: "Gran Titular y Bienvenida",
    desc: "El primer mensaje que ven tus visitas al entrar con frase y botón llamativo.",
    icon: Sparkles,
    badge: "Principal",
  },
  {
    type: SECTION_TYPES.FEATURED_PRODUCTS,
    title: "Nuestros Productos Estrella",
    desc: "Muestra automáticamente los productos más destacados de tu catálogo.",
    icon: ShoppingBag,
    badge: "Ventas",
  },
  {
    type: SECTION_TYPES.ON_DEMAND_PRODUCTS,
    title: "Productos bajo pedido",
    desc: "Muestra automáticamente tus prendas y artículos confeccionados bajo encargo.",
    icon: ShoppingBag,
    badge: "Bajo Pedido",
  },
  {
    type: SECTION_TYPES.BLACK_FRIDAY,
    title: "Edición Black Friday (Minimalista)",
    desc: "Sección editorial interactiva de Black Friday con cuenta atrás y selección destacada.",
    icon: Zap,
    badge: "Black Friday",
  },
  {
    type: SECTION_TYPES.INTERACTIVE_COMPLEX,
    title: "Experiencia Interactiva de Diseño",
    desc: "Bloque moderno con animación fluida, física de partículas y dirección artística.",
    icon: Zap,
    badge: "Premium",
  },
  {
    type: SECTION_TYPES.BENTO_GRID,
    title: "Filosofía y Ventajas (Bento Grid)",
    desc: "Tres tarjetas limpias para explicar envíos, materiales y compromiso.",
    icon: Layers,
    badge: "Confianza",
  },
  {
    type: SECTION_TYPES.BRANDS,
    title: "Escaparate de Marcas (7 Titanes)",
    desc: "Mural editorial de las 7 firmas globales de culto con filtros y búsqueda.",
    icon: Flame,
    badge: "Marcas",
  },
  {
    type: SECTION_TYPES.BRAND_MARQUEE,
    title: "Carrusel de Marcas (Marquee)",
    desc: "Cinta rotatoria infinita a 60 FPS con los logotipos de las marcas oficiales.",
    icon: Zap,
    badge: "Dinámico",
  },
  {
    type: SECTION_TYPES.CATEGORIES,
    title: "Carrusel de Categorías",
    desc: "Muestrario o carrusel táctil de las categorías y colecciones de la tienda.",
    icon: ShoppingBag,
    badge: "Categorías",
  },
  {
    type: SECTION_TYPES.TEXT_IMAGE,
    title: "Texto con Fotografía",
    desc: "Cuenta la historia de tu marca o un producto especial con una imagen grande.",
    icon: ImageIcon,
    badge: "Historia",
  },
  {
    type: SECTION_TYPES.TESTIMONIALS,
    title: "Opiniones de Clientes",
    desc: "Reseñas reales y testimonios de compradores que generan confianza.",
    icon: MessageSquare,
    badge: "Social Proof",
  },
  {
    type: SECTION_TYPES.BANNER,
    title: "Aviso de Envíos u Ofertas",
    desc: "Cartel destacado con avisos de gastos de envío gratis o descuentos.",
    icon: ShieldCheck,
    badge: "Conversión",
  },
];

/**
 * Helper to inspect and extract plain editable fields from any section
 */
function getSectionData(section) {
  if (!section) return {};

  const isComplex =
    section.type === SECTION_TYPES.INTERACTIVE_COMPLEX ||
    section.type === "interactive-complex" ||
    section.isComplex;

  const isBento =
    section.type === SECTION_TYPES.BENTO_GRID ||
    section.type === "bento_grid";

  const defaultBentoCards = [
    {
      id: "card-1",
      icon: "sparkles",
      title: "Materiales Nobles y Trazabilidad",
      description: "Nuestros productos se forjan con materias primas de certificación ecológica y procesos de bajo impacto.",
    },
    {
      id: "card-2",
      icon: "zap",
      title: "Diseño Atemporal",
      description: "Patrones contemporáneos ideados para trascender tendencias efímeras.",
    },
    {
      id: "card-3",
      icon: "shield",
      title: "Compromiso de Garantía Total",
      description: "Cada pieza pasa por una rigurosa inspección individual antes del envío.",
    }
  ];

  const defaultOrbitCards = [
    {
      telemetry: "01 / SENSORIAL",
      title: "Tacto y Gravedad",
      description: "Acabados calibrados para ofrecer resistencia háptica y suavidad sin fricción en cada contacto.",
    },
    {
      telemetry: "02 / PUREZA",
      title: "Fibras Orgánicas",
      description: "Tejidos certificados de alto gramaje con trazabilidad total desde el origen hasta la prenda final.",
    },
    {
      telemetry: "03 / GARANTÍA",
      title: "Manufactura Cero Defecto",
      description: "Inspección minuciosa por artesanos dedicados. Respaldado por política de reposición vitalicia.",
    },
  ];

  const isBlackFriday =
    section.type === SECTION_TYPES.BLACK_FRIDAY ||
    section.type === "black_friday" ||
    section.variant === "black-friday" ||
    section.id === "sec_black_friday_canonical" ||
    section.metadata?.complexType === "black_friday";

  if (isBlackFriday) {
    return {
      isComplex: true,
      isBlackFriday: true,
      variant: "black-friday",
      title: section.name || "Edición Black Friday (Minimalista)",
      subtitle: "Bloque React minimalista de Black Friday (ineditable interno)",
      productIds: Array.isArray(section.metadata?.productIds) ? section.metadata.productIds : [],
      hasImage: false,
    };
  }

  const isJaguarPaw =
    section.type === SECTION_TYPES.JAGUAR_PAW ||
    section.type === "jaguar_paw" ||
    section.variant === "jaguar-paw" ||
    section.id === "sec_jaguar_paw_canonical";

  if (isJaguarPaw) {
    return {
      isComplex: true,
      isJaguarPaw: true,
      variant: "jaguar-paw",
      title: section.metadata?.text || section.content?.text || section.content?.title || "PURO RESET // DEPREDADOR",
      flashColor: section.metadata?.flashColor || "#FF5E00",
      hasImage: false,
    };
  }

  if (isComplex) {
    return {
      isComplex: true,
      variant: section.variant || "experience-orbit",
      title: section.content?.title || section.title || "",
      subtitle: section.content?.description || section.subtitle || "",
      eyebrow: section.content?.eyebrow || section.eyebrow || "",
      buttonText: section.content?.ctaText || section.ctaText || "",
      buttonUrl: section.content?.ctaLink || section.ctaLink || "",
      cards: section.content?.cards && section.content.cards.length > 0 ? section.content.cards : defaultOrbitCards,
      hasImage: false,
    };
  }

  if (isBento) {
    return {
      isBento: true,
      title: section.title || "",
      subtitle: section.subtitle || "",
      cards: section.cards && section.cards.length > 0 ? section.cards : defaultBentoCards,
      hasImage: false,
    };
  }

  if (section.type === SECTION_TYPES.BRAND_MARQUEE || section.type === "brand_marquee" || section.id === "sec_brand_marquee_canonical") {
    const content = section.content || {};
    return {
      isBrandMarquee: true,
      eyebrow: content.badge ?? "COLECCIONES OFICIALES // 7 TITANES",
      title: content.title ?? "Streetwear & Deporte Global",
      subtitle: content.pill ?? "Deslizable • Toca o arrastra para explorar",
      buttonText: content.linkText ?? "Ver todas las marcas",
      buttonUrl: content.linkUrl ?? "/marcas",
      brandColors: content.brandColors || {},
      hasImage: false,
    };
  }

  if (section.type === SECTION_TYPES.BRANDS || section.type === "brands" || section.id === "sec_brands_canonical") {
    return {
      isBrands: true,
      title: section.style?.title || section.title || "MARCAS DE CULTO",
      subtitle: section.style?.subtitle || section.subtitle || "Las marcas deportivas y de streetwear más influyentes del mundo. Iconos del rendimiento, la herencia clásica y la moda urbana contemporánea.",
      badge: section.style?.badge || section.badge || "MARCAS GLOBALES // PURO RESET",
      brandBackgrounds: section.style?.brandBackgrounds || section.brandBackgrounds || {},
      hasImage: false,
    };
  }

  // Container-based regular sections
  let headingEl = null;
  let paragraphEl = null;
  let buttonEl = null;
  let imageEl = null;
  let categoryGridEl = null;
  let productGridEl = null;
  let badgeEl = null;

  for (const cont of section.containers || []) {
    for (const el of cont.elements || []) {
      if (!headingEl && (el.type === ELEMENT_TYPES.HEADING || el.type === "heading")) {
        headingEl = el;
      }
      if (!paragraphEl && (el.type === ELEMENT_TYPES.PARAGRAPH || el.type === ELEMENT_TYPES.TEXT || el.type === "paragraph" || el.type === "text")) {
        paragraphEl = el;
      }
      if (!buttonEl && (el.type === ELEMENT_TYPES.BUTTON || el.type === "button")) {
        buttonEl = el;
      }
      if (!imageEl && (el.type === ELEMENT_TYPES.IMAGE || el.type === "image")) {
        imageEl = el;
      }
      if (!categoryGridEl && (el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid")) {
        categoryGridEl = el;
      }
      if (!productGridEl && (el.type === ELEMENT_TYPES.PRODUCT_GRID || el.type === "product_grid")) {
        productGridEl = el;
      }
      if (!badgeEl && (el.type === ELEMENT_TYPES.BADGE || el.type === "badge")) {
        badgeEl = el;
      }
    }
  }

  const isCategories = section.type === SECTION_TYPES.CATEGORIES || section.type === "categories" || Boolean(categoryGridEl);
  const isProducts = section.type === SECTION_TYPES.FEATURED_PRODUCTS || section.type === "featured_products" || section.type === SECTION_TYPES.ON_DEMAND_PRODUCTS || section.type === "on_demand_products" || Boolean(productGridEl);

  return {
    isRegular: true,
    isCategories,
    isProducts,
    categoryGridEl,
    productGridEl,
    cardShape: productGridEl?.style?.cardShape || productGridEl?.content?.cardShape || categoryGridEl?.style?.cardShape || categoryGridEl?.content?.cardShape || section.style?.cardShape || "cuadrado_sin_bordes",
    blockSize: productGridEl?.style?.blockSize || productGridEl?.content?.blockSize || categoryGridEl?.style?.blockSize || categoryGridEl?.content?.blockSize || section.style?.blockSize || (isCategories ? "enorme" : "medium"),
    selectedCategoryIds: categoryGridEl?.content?.selectedCategoryIds ?? null,
    customCategories: categoryGridEl?.content?.customCategories || [],
    categoryOrder: categoryGridEl?.content?.categoryOrder || [],
    eyebrow: (section.eyebrow !== undefined ? section.eyebrow : (section.badge !== undefined ? section.badge : (badgeEl?.content?.text || ""))),
    signature: section.signature || "",
    title: (section.title !== undefined ? section.title : (section.style?.title || headingEl?.content?.text || section.name || "")),
    subtitle: (section.subtitle !== undefined ? section.subtitle : (section.style?.subtitle || paragraphEl?.content?.text || "")),
    buttonText: (section.buttonText !== undefined ? section.buttonText : (section.ctaText || buttonEl?.content?.text || "")),
    buttonUrl: (section.buttonUrl !== undefined ? section.buttonUrl : (section.ctaLink || buttonEl?.link?.url || "")),
    backgroundColor: section.style?.backgroundColor || (section.style?.backgroundType === "solid" ? section.style?.backgroundColor : "") || "",
    cardBgColor: categoryGridEl?.style?.cardBgColor || categoryGridEl?.content?.cardBgColor || section.style?.cardBgColor || "",
    cardTextColor: categoryGridEl?.style?.cardTextColor || categoryGridEl?.content?.cardTextColor || section.style?.cardTextColor || "",
    accentColor: categoryGridEl?.style?.accentColor || categoryGridEl?.content?.accentColor || section.style?.accentColor || "",
    buttonBgColor: buttonEl?.style?.buttonBgColor || buttonEl?.style?.backgroundColor || categoryGridEl?.style?.buttonBgColor || productGridEl?.style?.buttonBgColor || section.style?.buttonBgColor || "",
    buttonTextColor: buttonEl?.style?.buttonTextColor || buttonEl?.style?.textColor || buttonEl?.style?.color || categoryGridEl?.style?.buttonTextColor || productGridEl?.style?.buttonTextColor || section.style?.buttonTextColor || "",
    imageSrc: (() => {
      const candidateSectionImages = [
        typeof section.image === "string" ? section.image.trim() : "",
        typeof section.imageSrc === "string" ? section.imageSrc.trim() : "",
        typeof imageEl?.content?.src === "string" ? imageEl.content.src.trim() : "",
      ].filter(Boolean);
      return candidateSectionImages.find((img) => !img.includes("images.unsplash.com") && !img.includes("unsplash")) || "";
    })(),
    hasImage: Boolean(
      imageEl ||
      section.image !== undefined ||
      section.imageSrc !== undefined ||
      section.type === "text_image" ||
      section.type === "image_text" ||
      section.type === "editorial-split" ||
      section.id === "about-sec-origen" ||
      section.id === "about-sec-pantera"
    ),
    headingElId: headingEl?.id,
    paragraphElId: paragraphEl?.id,
    buttonElId: buttonEl?.id,
    imageElId: imageEl?.id,
    categoryGridElId: categoryGridEl?.id,
    badgeElId: badgeEl?.id,
  };
}

const SimpleEditorThemeContext = createContext({ isDarkTheme: false });

function SimpleColorPicker({ label, value, onChange, palette, defaultColor = "#000000", isTextColor, isDarkTheme: directDarkTheme }) {
  const { isDarkTheme: ctxDarkTheme } = useContext(SimpleEditorThemeContext);
  const isDarkTheme = directDarkTheme !== undefined ? directDarkTheme : ctxDarkTheme;
  const isText = isTextColor !== undefined ? isTextColor : Boolean(label && /texto|banner/i.test(label));

  const effectiveValue = value || "";
  const toValidHex7 = (val, defaultHex = "#000000") => {
    if (!val || typeof val !== 'string') return defaultHex;
    let clean = val.trim();
    if (!clean.startsWith("#")) clean = `#${clean}`;
    if (/^#[0-9A-Fa-f]{6}$/.test(clean)) return clean.toLowerCase();
    if (/^#[0-9A-Fa-f]{3}$/.test(clean)) {
      return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`.toLowerCase();
    }
    return defaultHex;
  };

  const handleApplyColor = (nextVal) => {
    if (!nextVal) {
      onChange("");
      return;
    }
    const cleanVal = typeof nextVal === "string" ? nextVal.trim() : nextVal;

    // Permitir aplicar cualquier color elegido (incluidos colores claros)
    onChange(cleanVal);

    // Aviso claro: este color podría no verse bien en el cambio de tema claro/oscuro
    if (isText && isColorRiskyForThemeSwitch(cleanVal)) {
      toast(THEME_SWITCH_WARNING_MESSAGE, {
        icon: "⚠️",
        id: "text-color-theme-warning",
      });
    }
  };

  const handleTextChange = (raw) => {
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

  const hasThemeWarning = isText && Boolean(effectiveValue) && isColorRiskyForThemeSwitch(effectiveValue);

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-semibold text-gray-700 block">{label}</label>
          {effectiveValue && (
            <span className="text-[10px] font-mono text-gray-500 uppercase">{effectiveValue}</span>
          )}
        </div>
      )}
      {Array.isArray(palette) && palette.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-1">
          {palette.map((c) => (
            <button
              key={c.hex}
              type="button"
              title={c.label}
              onClick={() => handleApplyColor(c.hex)}
              className={`w-6 h-6 rounded-md border transition-transform hover:scale-110 shrink-0 ${
                effectiveValue?.toLowerCase() === c.hex.toLowerCase()
                  ? "ring-2 ring-black ring-offset-1 scale-105"
                  : "border-gray-300"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={toValidHex7(effectiveValue, defaultColor)}
          onChange={(e) => handleApplyColor(e.target.value)}
          className="w-8 h-8 rounded-lg border border-gray-300 cursor-pointer p-0.5 shrink-0 bg-white"
        />
        <input
          type="text"
          value={effectiveValue}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={defaultColor}
          className="flex-1 h-8 px-2 text-xs font-mono uppercase border border-gray-300 rounded-lg bg-white text-gray-800"
        />
      </div>
      {hasThemeWarning && (
        <div className="flex items-start gap-1.5 p-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] leading-snug mt-1">
          <span className="shrink-0 text-amber-600 dark:text-amber-400 font-bold">⚠️</span>
          <span>{THEME_SWITCH_WARNING_MESSAGE}</span>
        </div>
      )}
    </div>
  );
}

export default function SimpleEditorView({
  currentPage,
  onUpdatePage,
  aboutData,
  onUpdateAbout,
  catalogConfig,
  onUpdateCatalog,
  brandsConfig = {},
  onUpdateBrands = () => {},
  activePageMode,
  setActivePageMode,
  onSaveDraft,
  onPublish,
  isSaving,
  onSwitchToPro,
  sharedData,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  previewTheme = "light",
  onTogglePreviewTheme = () => {},
  themeLightTone = DEFAULT_LIGHT_TONE,
  themeDarkTone = DEFAULT_DARK_TONE,
  onSelectThemeTone = () => {},
}) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const { user } = useAuth();
  const [expandedSectionId, setExpandedSectionId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewViewport, setPreviewViewport] = useState("desktop");
  const [previewPageTab, setPreviewPageTab] = useState(null);
  const currentPreviewTab = previewPageTab || activePageMode || "home";
  const [translatingId, setTranslatingId] = useState(null);
  const [testMarqueeGlowSlug, setTestMarqueeGlowSlug] = useState(null);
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

  // Estados de configuración de Tonalidad en Modo Fácil
  const [isThemeCardExpanded, setIsThemeCardExpanded] = useState(false);
  const [activeEasyToneTab, setActiveEasyToneTab] = useState("light");

  // Estados para creación y edición rápida de marcas y categorías desde el editor
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [editingCatItem, setEditingCatItem] = useState(null);
  const [targetCategorySectionId, setTargetCategorySectionId] = useState(null);
  const [newCatName, setNewCatName] = useState("");
  const [newCatSlug, setNewCatSlug] = useState("");
  const [newCatImage, setNewCatImage] = useState("");
  const [saveToStoreGlobal, setSaveToStoreGlobal] = useState(true);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  const sections = currentPage?.sections || [];

  const handleCreateCategorySubmit = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      toast.error("Por favor ingresa un nombre para la marca o categoría");
      return;
    }
    setIsCreatingCategory(true);
    try {
      const generatedSlug = (newCatSlug.trim() || newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-")).replace(/^\/+/, "");
      const chosenImage = newCatImage.trim() || "";

      const targetSec = sections.find((s) => s.id === targetCategorySectionId);
      if (!targetSec) {
        toast.error("No se encontró la sección seleccionada");
        return;
      }
      const secData = getSectionData(targetSec);
      const currentCustom = secData.customCategories || [];

      if (editingCatItem) {
        // --- MODO EDICIÓN ---
        const existsInCustom = currentCustom.some(c => c.id === editingCatItem.id || (c.slug && c.slug === editingCatItem.slug));
        let updatedCustom;
        if (existsInCustom) {
          updatedCustom = currentCustom.map(c => {
            if (c.id === editingCatItem.id || (c.slug && c.slug === editingCatItem.slug)) {
              return {
                ...c,
                id: editingCatItem.id,
                name: newCatName.trim(),
                slug: generatedSlug,
                image: chosenImage,
              };
            }
            return c;
          });
        } else {
          // Marca del catálogo estándar que se edita por primera vez en el editor
          updatedCustom = [
            ...currentCustom,
            {
              id: editingCatItem.id,
              name: newCatName.trim(),
              slug: generatedSlug,
              image: chosenImage,
            }
          ];
        }

        handleUpdateSectionField(targetCategorySectionId, "customCategories", updatedCustom);

        // Si se pide sincronizar con el catálogo global y no es temporal
        if (saveToStoreGlobal && !editingCatItem.id?.startsWith("cat_custom_")) {
          try {
            await updateAdminCategory(editingCatItem.id, {
              name: newCatName.trim(),
              slug: generatedSlug,
              image: chosenImage,
            }, user);
          } catch (err) {
            console.warn("Could not sync category edit with global store:", err);
          }
        }

        toast.success(`Marca "${newCatName}" actualizada correctamente.`);
      } else {
        // --- MODO CREACIÓN ---
        const catData = {
          name: newCatName.trim(),
          slug: generatedSlug,
          image: chosenImage,
          active: true,
        };

        let createdDoc = null;
        if (saveToStoreGlobal) {
          try {
            createdDoc = await createAdminCategory(catData, user);
          } catch (err) {
            console.warn("Could not save category to store global, saving as custom block:", err);
          }
        }

        const finalId = createdDoc?.id || `cat_custom_${Date.now()}`;
        const newCategoryObject = {
          id: finalId,
          name: catData.name,
          slug: catData.slug,
          image: catData.image,
        };

        const updatedCustom = [...currentCustom, newCategoryObject];
        handleUpdateSectionField(targetCategorySectionId, "customCategories", updatedCustom);

        if (Array.isArray(secData.selectedCategoryIds)) {
          handleUpdateSectionField(targetCategorySectionId, "selectedCategoryIds", [...secData.selectedCategoryIds, finalId]);
        }

        toast.success(`Marca "${newCatName}" añadida al carrusel.`);
      }

      setShowAddCategoryModal(false);
      setEditingCatItem(null);
      setNewCatName("");
      setNewCatSlug("");
      setNewCatImage("");
    } catch (err) {
      console.error(err);
      toast.error("Error al procesar la marca o categoría");
    } finally {
      setIsCreatingCategory(false);
    }
  };

  // Mutación sencilla de un campo de una sección
  const handleUpdateSectionField = (sectionId, field, value) => {
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const updatedSections = targetSections.map((sec) => {
      if (sec.id !== sectionId) return sec;

      const isBlackFriday =
        sec.type === SECTION_TYPES.BLACK_FRIDAY ||
        sec.type === "black_friday" ||
        sec.variant === "black-friday" ||
        sec.id === "sec_black_friday_canonical" ||
        sec.metadata?.complexType === "black_friday";

      if (isBlackFriday) {
        if (field === "productIds") {
          return {
            ...sec,
            metadata: {
              ...(sec.metadata || {}),
              productIds: Array.isArray(value) ? value : [],
            },
          };
        }
        return sec;
      }

      const isJaguarPaw =
        sec.type === SECTION_TYPES.JAGUAR_PAW ||
        sec.type === "jaguar_paw" ||
        sec.variant === "jaguar-paw" ||
        sec.id === "sec_jaguar_paw_canonical";

      if (isJaguarPaw) {
        if (field === "title" || field === "text") {
          return {
            ...sec,
            content: { ...(sec.content || {}), text: value, title: value },
            metadata: { ...(sec.metadata || {}), text: value },
          };
        }
        if (field === "flashColor") {
          return {
            ...sec,
            metadata: { ...(sec.metadata || {}), flashColor: value },
            style: { ...(sec.style || {}), flashColor: value },
          };
        }
      }

      const isComplex =
        sec.type === SECTION_TYPES.INTERACTIVE_COMPLEX ||
        sec.type === "interactive-complex" ||
        sec.isComplex;

      const isBento =
        sec.type === SECTION_TYPES.BENTO_GRID ||
        sec.type === "bento_grid";

      if (isComplex) {
        return {
          ...sec,
          content: {
            ...(sec.content || {}),
            [field]: value,
          },
        };
      }

      if (isBento) {
        if (field === "title" || field === "subtitle") {
          return { ...sec, [field]: value };
        }
        return sec;
      }

      const isBrandMarquee =
        sec.type === SECTION_TYPES.BRAND_MARQUEE ||
        sec.type === "brand_marquee" ||
        sec.id === "sec_brand_marquee_canonical";

      if (isBrandMarquee) {
        if (field === "brandColors") {
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("brand_colors_updated", { detail: value })
            );
          }
          return {
            ...sec,
            content: {
              ...(sec.content || {}),
              brandColors: value,
            },
          };
        }
        const contentField = field === "eyebrow" ? "badge" : field === "buttonText" ? "linkText" : field === "buttonUrl" ? "linkUrl" : field;
        return {
          ...sec,
          content: {
            ...(sec.content || {}),
            [contentField]: value,
          },
        };
      }

      const isBrands =
        sec.type === SECTION_TYPES.BRANDS ||
        sec.type === "brands" ||
        sec.id === "sec_brands_canonical";

      if (isBrands) {
        if (field === "title" || field === "subtitle" || field === "badge") {
          return {
            ...sec,
            [field]: value,
            style: {
              ...(sec.style || {}),
              [field]: value,
            },
          };
        }
        if (field === "brandBackgrounds") {
          saveCachedBrandBackgrounds(value);
          return {
            ...sec,
            style: {
              ...(sec.style || {}),
              brandBackgrounds: value,
            },
          };
        }
        return sec;
      }

      // Regular section: update specific element in container
      let newContainers = (sec.containers || []).map((cont) => {
        const newElements = (cont.elements || []).map((el) => {
          if (field === "title" && (el.type === ELEMENT_TYPES.HEADING || el.type === "heading")) {
            return { ...el, content: { ...(el.content || {}), text: value } };
          }
          if (field === "subtitle" && (el.type === ELEMENT_TYPES.PARAGRAPH || el.type === ELEMENT_TYPES.TEXT || el.type === "paragraph" || el.type === "text")) {
            return { ...el, content: { ...(el.content || {}), text: value } };
          }
          if ((field === "eyebrow" || field === "badge") && (el.type === ELEMENT_TYPES.BADGE || el.type === "badge")) {
            return { ...el, content: { ...(el.content || {}), text: value } };
          }
          if (field === "buttonText" && (el.type === ELEMENT_TYPES.BUTTON || el.type === "button")) {
            return { ...el, content: { ...(el.content || {}), text: value } };
          }
          if (field === "buttonUrl" && (el.type === ELEMENT_TYPES.BUTTON || el.type === "button")) {
            return { ...el, link: { ...(el.link || {}), url: value } };
          }
          if (field === "buttonBgColor" && (el.type === ELEMENT_TYPES.BUTTON || el.type === "button")) {
            return {
              ...el,
              style: { ...(el.style || {}), backgroundColor: value, buttonBgColor: value },
              content: { ...(el.content || {}), buttonBgColor: value },
            };
          }
          if (field === "buttonTextColor" && (el.type === ELEMENT_TYPES.BUTTON || el.type === "button")) {
            return {
              ...el,
              style: { ...(el.style || {}), textColor: value, color: value, buttonTextColor: value },
              content: { ...(el.content || {}), buttonTextColor: value },
            };
          }
          if ((field === "imageSrc" || field === "image") && (el.type === ELEMENT_TYPES.IMAGE || el.type === "image" || el.type === "IMAGE")) {
            return { ...el, content: { ...(el.content || {}), src: value } };
          }
          if (el.type === ELEMENT_TYPES.CATEGORY_GRID || el.type === "category_grid") {
            if (field === "cardBgColor" || field === "cardTextColor" || field === "accentColor" || field === "buttonBgColor" || field === "buttonTextColor") {
              return {
                ...el,
                style: { ...(el.style || {}), [field]: value },
                content: { ...(el.content || {}), [field]: value },
              };
            }
            if (field === "cardShape") {
              return {
                ...el,
                style: { ...(el.style || {}), cardShape: value },
                content: { ...(el.content || {}), cardShape: value },
              };
            }
            if (field === "blockSize") {
              const existingVp = el.viewports || {};
              return {
                ...el,
                style: { ...(el.style || {}), blockSize: value },
                content: { ...(el.content || {}), blockSize: value },
                viewports: {
                  ...existingVp,
                  desktop: { ...(existingVp.desktop || {}), blockSize: value },
                  mobile: { ...(existingVp.mobile || {}), blockSize: value },
                },
              };
            }
            if (field === "selectedCategoryIds") {
              return {
                ...el,
                content: { ...(el.content || {}), selectedCategoryIds: value },
              };
            }
            if (field === "customCategories") {
              return {
                ...el,
                content: { ...(el.content || {}), customCategories: value },
              };
            }
            if (field === "categoryOrder") {
              return {
                ...el,
                content: { ...(el.content || {}), categoryOrder: value },
              };
            }
          }
          if (el.type === ELEMENT_TYPES.PRODUCT_GRID || el.type === "product_grid") {
            if (field === "buttonBgColor" || field === "buttonTextColor") {
              return {
                ...el,
                style: { ...(el.style || {}), [field]: value },
                content: { ...(el.content || {}), [field]: value },
              };
            }
            if (field === "cardShape") {
              return {
                ...el,
                style: { ...(el.style || {}), cardShape: value },
                content: { ...(el.content || {}), cardShape: value },
              };
            }
            if (field === "blockSize") {
              const existingVp = el.viewports || {};
              return {
                ...el,
                style: { ...(el.style || {}), blockSize: value },
                content: { ...(el.content || {}), blockSize: value },
                viewports: {
                  ...existingVp,
                  desktop: { ...(existingVp.desktop || {}), blockSize: value },
                  mobile: { ...(existingVp.mobile || {}), blockSize: value },
                },
              };
            }
          }
          return el;
        });
        return { ...cont, elements: newElements };
      });

      const isGridSection =
        sec.type === SECTION_TYPES.CATEGORIES ||
        sec.type === "categories" ||
        sec.type === SECTION_TYPES.FEATURED_PRODUCTS ||
        sec.type === "featured_products" ||
        sec.type === SECTION_TYPES.ON_DEMAND_PRODUCTS ||
        sec.type === "on_demand_products";
      let updatedSecStyle = { ...(sec.style || {}) };
      if (field === "backgroundColor") {
        updatedSecStyle.backgroundColor = value;
        updatedSecStyle.backgroundType = "solid";
        updatedSecStyle.isCustomBgColor = true;
        updatedSecStyle.gradientFrom = value;
        updatedSecStyle.gradientTo = value;
      } else if (field === "cardBgColor" || field === "cardTextColor" || field === "accentColor" || field === "buttonBgColor" || field === "buttonTextColor" || (isGridSection && (field === "cardShape" || field === "blockSize"))) {
        updatedSecStyle[field] = value;
        if (field === "cardShape" && value === "ancho_premium") {
          updatedSecStyle.maxWidth = "max-w-full px-4 sm:px-6 md:px-8";
          newContainers = newContainers.map(c => ({
            ...c,
            style: { ...(c.style || {}), maxWidth: "max-w-full px-4 sm:px-6 md:px-8" }
          }));
        }
      }

      const updatedSec = {
        ...sec,
        style: updatedSecStyle,
        containers: newContainers,
        name: field === "title" ? value : sec.name,
      };

      if (field === "backgroundColor") updatedSec.backgroundColor = value;
      if (field === "buttonBgColor") updatedSec.buttonBgColor = value;
      if (field === "buttonTextColor") updatedSec.buttonTextColor = value;
      if (field === "title") updatedSec.title = value;
      if (field === "subtitle") updatedSec.subtitle = value;
      if (field === "eyebrow") { updatedSec.eyebrow = value; updatedSec.badge = value; }
      if (field === "badge") { updatedSec.badge = value; updatedSec.eyebrow = value; }
      if (field === "signature") updatedSec.signature = value;
      if (field === "buttonText") updatedSec.buttonText = value;
      if (field === "buttonUrl") updatedSec.buttonUrl = value;
      if (field === "imageSrc" || field === "image") {
        updatedSec.image = value;
        updatedSec.imageSrc = value;
        if (newContainers.length > 0) {
          const hasImageEl = newContainers.some(c => (c.elements || []).some(el => el.type === ELEMENT_TYPES.IMAGE || el.type === "image" || el.type === "IMAGE"));
          if (!hasImageEl && newContainers[0]) {
            newContainers[0] = {
              ...newContainers[0],
              elements: [
                ...(newContainers[0].elements || []),
                { id: `el-img-${Date.now()}`, type: "image", content: { src: value, alt: "Foto Editorial" } }
              ]
            };
            updatedSec.containers = newContainers;
          }
        }
      }

      return updatedSec;
    });

    if (activePageMode === "about") {
      onUpdateAbout({ ...aboutData, sections: updatedSections });
    } else {
      onUpdatePage({ ...currentPage, sections: updatedSections });
    }
  };

  // Mutación de tarjeta individual (Bento Grid o Hardware Cards)
  const handleUpdateCardField = (sectionId, cardIndex, fieldKey, fieldValue) => {
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const updatedSections = targetSections.map((sec) => {
      if (sec.id !== sectionId) return sec;

      const isBlackFriday =
        sec.type === SECTION_TYPES.BLACK_FRIDAY ||
        sec.type === "black_friday" ||
        sec.variant === "black-friday" ||
        sec.id === "sec_black_friday_canonical" ||
        sec.metadata?.complexType === "black_friday";

      if (isBlackFriday) {
        if (field === "productIds") {
          return {
            ...sec,
            metadata: {
              ...(sec.metadata || {}),
              productIds: Array.isArray(value) ? value : [],
            },
          };
        }
        return sec;
      }

      const isJaguarPaw =
        sec.type === SECTION_TYPES.JAGUAR_PAW ||
        sec.type === "jaguar_paw" ||
        sec.variant === "jaguar-paw" ||
        sec.id === "sec_jaguar_paw_canonical";

      if (isJaguarPaw) {
        if (field === "title" || field === "text") {
          return {
            ...sec,
            content: { ...(sec.content || {}), text: value, title: value },
            metadata: { ...(sec.metadata || {}), text: value },
          };
        }
        if (field === "flashColor") {
          return {
            ...sec,
            metadata: { ...(sec.metadata || {}), flashColor: value },
            style: { ...(sec.style || {}), flashColor: value },
          };
        }
      }

      const isComplex =
        sec.type === SECTION_TYPES.INTERACTIVE_COMPLEX ||
        sec.type === "interactive-complex" ||
        sec.isComplex;

      const isBento =
        sec.type === SECTION_TYPES.BENTO_GRID ||
        sec.type === "bento_grid";

      if (isBento) {
        const defaultBentoCards = [
          { id: "card-1", icon: "sparkles", title: "Materiales Nobles y Trazabilidad", description: "Nuestros productos se forjan con materias primas de certificación ecológica y procesos de bajo impacto." },
          { id: "card-2", icon: "zap", title: "Diseño Atemporal", description: "Patrones contemporáneos ideados para trascender tendencias efímeras." },
          { id: "card-3", icon: "shield", title: "Compromiso de Garantía Total", description: "Cada pieza pasa por una rigurosa inspección individual antes del envío." }
        ];
        const currentCards = (sec.cards && sec.cards.length > 0) ? [...sec.cards] : [...defaultBentoCards];
        if (currentCards[cardIndex]) {
          if (fieldKey === "buttonText") {
            currentCards[cardIndex] = {
              ...currentCards[cardIndex],
              button: { ...(currentCards[cardIndex].button || {}), enabled: true, text: fieldValue }
            };
          } else if (fieldKey === "buttonUrl") {
            currentCards[cardIndex] = {
              ...currentCards[cardIndex],
              button: { ...(currentCards[cardIndex].button || {}), url: fieldValue }
            };
          } else {
            currentCards[cardIndex] = { ...currentCards[cardIndex], [fieldKey]: fieldValue };
          }
        }
        return { ...sec, cards: currentCards };
      }

      if (isComplex) {
        const defaultOrbitCards = [
          { telemetry: "01 / SENSORIAL", title: "Tacto y Gravedad", description: "Acabados calibrados para ofrecer resistencia háptica y suavidad sin fricción en cada contacto." },
          { telemetry: "02 / PUREZA", title: "Fibras Orgánicas", description: "Tejidos certificados de alto gramaje con trazabilidad total desde el origen hasta la prenda final." },
          { telemetry: "03 / GARANTÍA", title: "Manufactura Cero Defecto", description: "Inspección minuciosa por artesanos dedicados. Respaldado por política de reposición vitalicia." }
        ];
        const currentCards = (sec.content?.cards && sec.content.cards.length > 0) ? [...sec.content.cards] : [...defaultOrbitCards];
        if (currentCards[cardIndex]) {
          currentCards[cardIndex] = { ...currentCards[cardIndex], [fieldKey]: fieldValue };
        }
        return {
          ...sec,
          content: {
            ...(sec.content || {}),
            cards: currentCards,
          }
        };
      }

      return sec;
    });

    if (activePageMode === "about") {
      onUpdateAbout({ ...aboutData, sections: updatedSections });
    } else {
      onUpdatePage({ ...currentPage, sections: updatedSections });
    }
  };

  // Toggle visibilidad súper claro
  const handleToggleVisibility = (sectionId) => {
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const updatedSections = targetSections.map((sec) => {
      if (sec.id === sectionId) {
        const isHidden =
          sec.visible === false ||
          sec.enabled === false ||
          sec.visibility?.active === false ||
          (sec.visibility?.desktop === false && sec.visibility?.mobile === false);

        const nextShow = isHidden;

        return {
          ...sec,
          enabled: nextShow,
          visible: nextShow,
          visibility: {
            ...(sec.visibility || {}),
            desktop: nextShow,
            mobile: nextShow,
            active: nextShow,
          },
          responsive: {
            ...(sec.responsive || {}),
            hideOnDesktop: !nextShow,
            hideOnMobile: !nextShow,
          },
        };
      }
      return sec;
    });

    if (activePageMode === "about") {
      onUpdateAbout({ ...aboutData, sections: updatedSections });
    } else {
      onUpdatePage({ ...currentPage, sections: updatedSections });
    }
  };

  // Mover sección arriba o abajo
  const handleMoveSection = (index, direction) => {
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= targetSections.length) return;
    const items = [...targetSections];
    const [moved] = items.splice(index, 1);
    items.splice(targetIdx, 0, moved);
    const reordered = items.map((s, idx) => ({ ...s, order: idx }));
    if (activePageMode === "about") {
      onUpdateAbout({ ...aboutData, sections: reordered });
    } else {
      onUpdatePage({ ...currentPage, sections: reordered });
    }
  };

  // Duplicar sección
  const handleDuplicateSection = (sectionId) => {
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const target = targetSections.find((s) => s.id === sectionId);
    if (!target) return;
    const cloned = JSON.parse(JSON.stringify(target));
    cloned.id = activePageMode === "about" ? `about_sec_${Date.now()}` : `sec_${Date.now()}`;
    cloned.name = `${target.name || target.type} (Copia)`;
    cloned.order = targetSections.length;
    if (activePageMode === "about") {
      onUpdateAbout({ ...aboutData, sections: [...targetSections, cloned] });
    } else {
      onUpdatePage({ ...currentPage, sections: [...sections, cloned] });
    }
  };

  // Eliminar sección
  const handleDeleteSection = (sectionId) => {
    if (!confirm(activePageMode === "about" ? "¿Seguro que deseas eliminar esta sección de Sobre Nosotros?" : "¿Seguro que deseas eliminar esta sección de tu web?")) return;
    const targetSections = activePageMode === "about" ? (aboutData?.sections || []) : sections;
    const filtered = targetSections.filter((s) => s.id !== sectionId);
    const reordered = filtered.map((s, idx) => ({ ...s, order: idx }));
    if (activePageMode === "about") {
      onUpdateAbout({ ...aboutData, sections: reordered });
    } else {
      onUpdatePage({ ...currentPage, sections: reordered });
    }
  };

  // Añadir sección rápida
  const handleAddPreset = (type) => {
    const newSec = createSectionPreset(type);
    if (activePageMode === "about") {
      const cur = aboutData?.sections || [];
      newSec.order = cur.length;
      newSec.id = `about_${type}_${Date.now()}`;
      onUpdateAbout({ ...aboutData, sections: [...cur, newSec] });
      setShowAddModal(false);
      setExpandedSectionId(newSec.id);
      toast.success("Sección añadida a Sobre Nosotros");
      return;
    }
    newSec.order = sections.length;
    onUpdatePage({ ...currentPage, sections: [...sections, newSec] });
    setShowAddModal(false);
    setExpandedSectionId(newSec.id);
  };

  // ================= HELPERS PARA SOBRE NOSOTROS =================
  const handleUpdateAboutHero = (field, value) => {
    onUpdateAbout({
      ...aboutData,
      hero: { ...(aboutData?.hero || {}), [field]: value }
    });
  };

  const handleUpdateAboutSectionField = (sectionId, field, value) => {
    const updated = (aboutData?.sections || []).map((sec) =>
      sec.id === sectionId ? { ...sec, [field]: value } : sec
    );
    onUpdateAbout({ ...aboutData, sections: updated });
  };

  const handleUpdateAboutCard = (sectionId, cardIndex, fieldKey, fieldValue) => {
    const updated = (aboutData?.sections || []).map((sec) => {
      if (sec.id !== sectionId) return sec;
      const currentCards = sec.cards ? [...sec.cards] : [];
      if (currentCards[cardIndex]) {
        if (fieldKey === "buttonText") {
          currentCards[cardIndex] = {
            ...currentCards[cardIndex],
            button: { ...(currentCards[cardIndex].button || {}), enabled: true, text: fieldValue }
          };
        } else if (fieldKey === "buttonUrl") {
          currentCards[cardIndex] = {
            ...currentCards[cardIndex],
            button: { ...(currentCards[cardIndex].button || {}), url: fieldValue }
          };
        } else {
          currentCards[cardIndex] = { ...currentCards[cardIndex], [fieldKey]: fieldValue };
        }
      }
      return { ...sec, cards: currentCards };
    });
    onUpdateAbout({ ...aboutData, sections: updated });
  };

  const handleToggleAboutVisibility = (sectionId) => {
    const updated = (aboutData?.sections || []).map((sec) => {
      if (sec.id === sectionId) {
        const nextEnabled = sec.enabled === false;
        return { ...sec, enabled: nextEnabled };
      }
      return sec;
    });
    onUpdateAbout({ ...aboutData, sections: updated });
  };

  const handleAddAboutBento = () => {
    const newBento = createSectionPreset(SECTION_TYPES.BENTO_GRID);
    newBento.id = `about-bento-${Date.now()}`;
    newBento.name = `Bento Grid ${(aboutData?.sections?.length || 0) + 1}`;
    newBento.title = "Nuestra Filosofía y Compromiso";
    newBento.subtitle = "Escribe aquí la historia o los valores de este bloque.";
    onUpdateAbout({
      ...aboutData,
      sections: [...(aboutData?.sections || []), newBento],
    });
    setExpandedSectionId(newBento.id);
    toast.success("Nuevo bloque Bento añadido a Sobre Nosotros");
  };

  const handleDuplicateAboutBento = (sectionId) => {
    const target = (aboutData?.sections || []).find((s) => s.id === sectionId);
    if (!target) return;
    const cloned = JSON.parse(JSON.stringify(target));
    cloned.id = `about-bento-${Date.now()}`;
    cloned.name = `${target.name || "Bento Grid"} (Copia)`;
    onUpdateAbout({
      ...aboutData,
      sections: [...(aboutData?.sections || []), cloned],
    });
    setExpandedSectionId(cloned.id);
    toast.success("Bloque Bento duplicado");
  };

  const handleDeleteAboutBento = (sectionId) => {
    if (!confirm("¿Seguro que deseas eliminar este bloque Bento de Sobre Nosotros?")) return;
    const filtered = (aboutData?.sections || []).filter((s) => s.id !== sectionId);
    onUpdateAbout({ ...aboutData, sections: filtered });
    toast.success("Bloque Bento eliminado");
  };

  const handleMoveAboutBento = (sectionId, direction) => {
    const list = [...(aboutData?.sections || [])];
    const idx = list.findIndex((s) => s.id === sectionId);
    if (idx === -1) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const temp = list[idx];
    list[idx] = list[targetIdx];
    list[targetIdx] = temp;
    onUpdateAbout({ ...aboutData, sections: list });
  };

  // ================= HELPERS PARA CATÁLOGO =================
  const handleUpdateCatalogHeader = (field, value) => {
    onUpdateCatalog({
      ...catalogConfig,
      [field]: value,
      header: { ...(catalogConfig?.header || {}), [field]: value }
    });
  };

  const handleUpdateCatalogBanner = (field, value) => {
    const patch = { [field]: value };
    if (field === "bgColor" || field === "backgroundColor") {
      patch.bgColor = value;
      patch.backgroundColor = value;
    }
    if (field === "textColor" || field === "color") {
      patch.textColor = value;
      patch.color = value;
    }
    onUpdateCatalog({
      ...catalogConfig,
      banner: { ...(catalogConfig?.banner || {}), ...patch }
    });
  };

  const handleUpdateCatalogLayout = (field, value) => {
    onUpdateCatalog({
      ...catalogConfig,
      layout: { ...(catalogConfig?.layout || {}), [field]: value }
    });
  };

  const handleUpdateCatalogFilters = (field, value) => {
    onUpdateCatalog({
      ...catalogConfig,
      filters: { ...(catalogConfig?.filters || {}), [field]: value }
    });
  };

  const handleUpdateCatalogCards = (field, value) => {
    onUpdateCatalog({
      ...catalogConfig,
      cards: { ...(catalogConfig?.cards || {}), [field]: value }
    });
  };

  // ================= HELPERS PARA MARCAS =================
  const handleUpdateBrandsField = (field, value) => {
    onUpdateBrands({
      ...(brandsConfig || {}),
      [field]: value,
    });
  };

  const handleUpdateBrandBg = (brandId, url) => {
    const nextBgs = {
      ...(brandsConfig?.brandBackgrounds || {}),
      [brandId]: url,
    };
    if (!url) {
      delete nextBgs[brandId];
    }
    onUpdateBrands({
      ...(brandsConfig || {}),
      brandBackgrounds: nextBgs,
    });
    saveCachedBrandBackgrounds(nextBgs);
  };

  const handleUpdateBrandMarqueeColor = (sectionId, brandSlug, field, value) => {
    const sec = sections.find((s) => s.id === sectionId);
    const content = sec?.content || {};
    const brandColors = content.brandColors || {};
    const currentBrand = brandColors[brandSlug] || {};
    const updatedBrandColors = {
      ...brandColors,
      [brandSlug]: {
        ...currentBrand,
        [field]: value,
      },
    };

    handleUpdateSectionField(sectionId, "brandColors", updatedBrandColors);

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("brand_colors_updated", { detail: updatedBrandColors })
      );
    }
  };

  const handleUpdateBrandsConfigMarqueeColor = (brandSlug, field, value) => {
    const current = brandsConfig?.brandColors || {};
    const updated = {
      ...current,
      [brandSlug]: {
        ...(current[brandSlug] || {}),
        [field]: value,
      },
    };
    onUpdateBrands({
      ...(brandsConfig || {}),
      brandColors: updated,
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("brand_colors_updated", { detail: updated })
      );
    }
  };

  // Auto-traducir sección
  const handleTranslateSection = async (section) => {
    const data = getSectionData(section);
    const textsToTranslate = [data.title, data.subtitle, data.eyebrow, data.buttonText].filter(Boolean);
    if (textsToTranslate.length === 0) return;

    setTranslatingId(section.id);
    try {
      for (const t of textsToTranslate) {
        await translateTextOnline(t, "es", ["en-US", "fr-FR"]);
      }
      alert("¡Textos de esta sección traducidos con éxito al inglés y francés!");
    } catch (e) {
      console.error(e);
      alert("Hubo un error al traducir la sección.");
    } finally {
      setTranslatingId(null);
    }
  };

  return (
    <div className="flex-1 w-full h-full bg-slate-50 pb-28 overflow-y-auto relative">
      
      {/* Banner de Bienvenida del Modo Fácil */}
      <div className="max-w-4xl mx-auto px-4 pt-6">
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-3xl p-6 sm:p-7 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold uppercase tracking-wider backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Modo Fácil Asistido</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Edita tu tienda sin liarte con la tecnología
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100 font-normal max-w-xl">
              Aquí puedes cambiar directamente los títulos, frases y fotos de cada parte de tu web. Cero menús raros y cero riesgos de romper el diseño.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Selector rápido de Tema Claro / Oscuro en Modo Fácil */}
            <div className="flex items-center bg-emerald-950/40 p-1 rounded-xl border border-white/15 text-xs">
              <button
                type="button"
                onClick={() => onTogglePreviewTheme ? onTogglePreviewTheme("light") : null}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  previewTheme === "light"
                    ? "bg-white text-emerald-950 shadow-sm font-black"
                    : "text-emerald-100 hover:text-white"
                }`}
                title="Previsualizar tema claro"
              >
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Claro</span>
              </button>
              <button
                type="button"
                onClick={() => onTogglePreviewTheme ? onTogglePreviewTheme("dark") : null}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  previewTheme === "dark"
                    ? "bg-neutral-900 text-white shadow-sm ring-1 ring-white/20 font-black"
                    : "text-emerald-100 hover:text-white"
                }`}
                title="Previsualizar tema oscuro"
              >
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
                <span>Oscuro</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setPreviewPageTab(activePageMode);
                setShowPreviewModal(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-white text-emerald-900 text-xs font-bold hover:bg-emerald-50 transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-emerald-700" />
              <span>Ver mi tienda</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToPro}
              className="px-4 py-2.5 rounded-xl bg-emerald-800/80 hover:bg-emerald-800 text-white text-xs font-semibold transition-all border border-white/20 flex items-center gap-1.5"
              title="Cambiar a Modo Pro / Avanzado"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Pasar a Modo Pro</span>
            </button>
          </div>
        </div>

        {/* Pestañas de página: Portada / Catálogo / Sobre Nosotros */}
        <div className="flex items-center gap-2 mt-6 p-1.5 bg-gray-200/80 rounded-2xl w-fit">
          <button
            type="button"
            onClick={() => {
              setActivePageMode("home");
              setPreviewPageTab("home");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              activePageMode === "home"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-black"
            }`}
          >
            <span>🏠 Portada de la Tienda</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePageMode("catalog");
              setPreviewPageTab("catalog");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              activePageMode === "catalog"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-black"
            }`}
          >
            <span>🛍️ Catálogo y Colecciones</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePageMode("brands");
              setPreviewPageTab("brands");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              activePageMode === "brands"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-black"
            }`}
          >
            <span>⚡ Marcas</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePageMode("about");
              setPreviewPageTab("about");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              activePageMode === "about"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-black"
            }`}
          >
            <span>ℹ️ Sobre Nosotros</span>
          </button>
        </div>

      </div>

      {/* CUERPO PRINCIPAL */}
      <div className="max-w-4xl mx-auto px-4 mt-6">

        {/* TARJETA DE SELECCIÓN DE TONOS DEL TEMA (MODO FÁCIL) */}
        <div className="mb-6 bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden transition-all">
          <div
            onClick={() => setIsThemeCardExpanded(!isThemeCardExpanded)}
            className="p-4 sm:p-5 flex items-center justify-between cursor-pointer hover:bg-gray-50/60 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500/20 via-orange-500/10 to-indigo-500/20 text-neutral-800 flex items-center justify-center border border-gray-200/80 shadow-2xs">
                <Palette className="w-5 h-5 text-neutral-800" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-gray-900">
                    Tonalidad Principal de la Tienda
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Claro y Oscuro
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-500">
                  <span className="flex items-center gap-1 font-medium">
                    <Sun className="w-3 h-3 text-amber-500" />
                    <span>Claro: {THEME_LIGHT_TONES.find((t) => t.hex.toLowerCase() === themeLightTone.toLowerCase())?.name || "Blanco Puro"}</span>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1 font-medium">
                    <Moon className="w-3 h-3 text-indigo-400" />
                    <span>Oscuro: {THEME_DARK_TONES.find((t) => t.hex.toLowerCase() === themeDarkTone.toLowerCase())?.name || "Obsidiana Nocturna"}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-gray-500 hidden sm:inline">
                {isThemeCardExpanded ? "Ocultar tonos" : "Elegir tonos"}
              </span>
              <button
                type="button"
                className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
              >
                {isThemeCardExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isThemeCardExpanded && (
            <div className="p-4 sm:p-5 pt-0 border-t border-gray-100 space-y-4 animate-in fade-in duration-150">
              <p className="text-xs text-gray-500 leading-relaxed pt-3">
                Selecciona la tonalidad base con la que tus clientes verán la tienda. Puedes alternar libremente entre paletas curadas de máxima elegancia sin colores arbitrarios.
              </p>

              {/* Selector de pestaña de tono a configurar */}
              <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200 max-w-sm">
                <button
                  type="button"
                  onClick={() => {
                    setActiveEasyToneTab("light");
                    onTogglePreviewTheme("light");
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    activeEasyToneTab === "light"
                      ? "bg-white text-amber-900 shadow-2xs font-black"
                      : "text-gray-500 hover:text-black"
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Tono Claro</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveEasyToneTab("dark");
                    onTogglePreviewTheme("dark");
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    activeEasyToneTab === "dark"
                      ? "bg-neutral-900 text-white shadow-2xs font-black"
                      : "text-gray-500 hover:text-black"
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Tono Oscuro</span>
                </button>
              </div>

              {/* Grid de tonos curados */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {(activeEasyToneTab === "light" ? THEME_LIGHT_TONES : THEME_DARK_TONES).map((tone) => {
                  const isSelected =
                    activeEasyToneTab === "light"
                      ? themeLightTone.toLowerCase() === tone.hex.toLowerCase()
                      : themeDarkTone.toLowerCase() === tone.hex.toLowerCase();

                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => {
                        onSelectThemeTone(activeEasyToneTab, tone.hex);
                        onTogglePreviewTheme(activeEasyToneTab);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-2.5 cursor-pointer ${
                        isSelected
                          ? "border-black bg-neutral-50 ring-2 ring-black/80 shadow-xs"
                          : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/70"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            style={{
                              backgroundColor: tone.hex,
                              borderColor: tone.borderHex || "#d4d4d8",
                            }}
                            className="w-5 h-5 rounded-md border shadow-inner shrink-0 flex items-center justify-center"
                          >
                            {isSelected && (
                              <Check
                                style={{ color: tone.textColor || (activeEasyToneTab === "light" ? "#09090b" : "#ffffff") }}
                                className="w-3 h-3 stroke-[3]"
                              />
                            )}
                          </div>
                          <span className="font-bold text-xs text-gray-900">
                            {tone.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                          {tone.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 leading-snug">
                        {tone.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 p-2.5 bg-neutral-50 rounded-xl border border-neutral-200/80 text-[11px] text-gray-500">
                <Lock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <span>
                  Selección protegida: Exclusivamente paletas calibradas por dirección de arte para garantizar legibilidad y armonía visual.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* ================= VISTA PORTADA ================= */}
        {activePageMode === "home" && (
          <div className="space-y-4">
            
            <div className="flex items-center justify-between pb-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  Bloques que componen tu Portada ({sections.length})
                </h2>
                <p className="text-xs text-gray-500">
                  Pulsa en &quot;Editar textos y fotos&quot; en cualquier bloque para cambiar lo que dice.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-all flex items-center gap-2 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir Bloque Nuevo</span>
              </button>
            </div>

            {/* Listado de tarjetas de sección */}
            <div className="space-y-3.5">
              {sections.map((section, idx) => {
                const data = getSectionData(section);
                const isExpanded = expandedSectionId === section.id;

                const isHidden =
                  section.visible === false ||
                  section.visibility?.active === false ||
                  (section.visibility?.desktop === false && section.visibility?.mobile === false);

                return (
                  <div
                    key={section.id}
                    className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
                      isExpanded
                        ? "border-emerald-500 ring-2 ring-emerald-500/20"
                        : "border-gray-200 hover:border-gray-300"
                    } ${isHidden ? "opacity-60 bg-gray-50/80" : ""}`}
                  >
                    {/* Cabecera de la Tarjeta */}
                    <div className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      
                      <div className="flex items-center gap-3 overflow-hidden">
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>

                        <div className="overflow-hidden">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-gray-900 truncate">
                              {data.title || section.name || section.type}
                            </h3>
                            {data.isJaguarPaw && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-500/15 text-amber-600 border border-amber-500/30 shrink-0">
                                ⚡ HUELLA JAGUAR
                              </span>
                            )}
                            {data.isBlackFriday && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-neutral-900 text-white border border-neutral-700 shrink-0">
                                ⚡ BLACK FRIDAY
                              </span>
                            )}
                            {!data.isJaguarPaw && !data.isBlackFriday && data.isComplex && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-purple-100 text-purple-800 border border-purple-200 shrink-0">
                                ✨ INTERACTIVO
                              </span>
                            )}
                            {data.isBento && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
                                📑 BENTO GRID
                              </span>
                            )}
                            {(data.isBrandMarquee || section.type === "brand_marquee" || section.type === SECTION_TYPES.BRAND_MARQUEE) && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                                ⚡ CARRUSEL DE MARCAS
                              </span>
                            )}
                            {(data.isBrands || section.type === "brands" || section.type === SECTION_TYPES.BRANDS || section.id === "sec_brands_canonical") && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#FF5E00]/15 text-[#FF5E00] border border-[#FF5E00]/30 shrink-0">
                                🔥 ESCAPARATE DE MARCAS (7 TITANES)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 truncate mt-0.5 max-w-md">
                            {data.subtitle || "Haz clic en editar para personalizar este bloque."}
                          </p>
                        </div>
                      </div>

                      {/* Botones de acción rápida */}
                      <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0">
                        
                        {/* Interruptor de Visibilidad */}
                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(section.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                            !isHidden
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                          }`}
                          title="Mostrar u ocultar en tu tienda"
                        >
                          {!isHidden ? (
                            <>
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Visible</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                              <span>Oculto</span>
                            </>
                          )}
                        </button>

                        {/* Subir y Bajar orden */}
                        <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-gray-50">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSection(idx, -1)}
                            className="p-1.5 hover:bg-gray-200 disabled:opacity-30 text-gray-600 transition-colors"
                            title="Subir sección"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <div className="w-px h-4 bg-gray-200" />
                          <button
                            type="button"
                            disabled={idx === sections.length - 1}
                            onClick={() => handleMoveSection(idx, 1)}
                            className="p-1.5 hover:bg-gray-200 disabled:opacity-30 text-gray-600 transition-colors"
                            title="Bajar sección"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Botón Desplegar / Editar */}
                        <button
                          type="button"
                          onClick={() => setExpandedSectionId(isExpanded ? null : section.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                            isExpanded
                              ? "bg-black text-white"
                              : "bg-gray-100 hover:bg-gray-200 text-gray-800"
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{isExpanded ? "Cerrar" : "Editar"}</span>
                        </button>

                        {/* Opciones extra: Duplicar / Eliminar */}
                        <button
                          type="button"
                          onClick={() => handleDuplicateSection(section.id)}
                          className="p-1.5 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg transition-colors"
                          title="Duplicar este bloque"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSection(section.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Eliminar este bloque"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                    </div>

                    {/* FORMULARIO EDITABLE EXPANDIDO (SUPER AMIGABLE) */}
                    {isExpanded && data.isBlackFriday && (
                      <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                        <BlackFridayProductPicker
                          allProducts={sharedData?.allProducts || []}
                          isLoadingProducts={Boolean(sharedData?.isLoadingProducts)}
                          selectedProductIds={data.productIds || []}
                          onChange={(nextIds) => handleUpdateSectionField(section.id, "productIds", nextIds)}
                        />
                        <div className="p-4 rounded-xl bg-slate-900 text-white border border-slate-700 text-xs space-y-1.5">
                          <div className="font-bold flex items-center gap-1.5 text-emerald-400">
                            <Sparkles className="w-4 h-4" />
                            <span>Bloque Complejo Ineditable Internamente</span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            La sección Edición Black Friday es un módulo React minimalista protegido. Puedes mostrarla, ocultarla, reordenarla, duplicarla o controlar su visibilidad en PC, Tablet y Móvil desde el editor.
                          </p>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setExpandedSectionId(null)}
                            className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors shadow-xs"
                          >
                            Cerrar Bloque
                          </button>
                        </div>
                      </div>
                    )}
                    {isExpanded && !data.isBlackFriday && (
                      <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-5 animate-in slide-in-from-top-2 duration-150">
                        
                        <div className="flex items-center justify-between pb-2 border-b border-gray-200">
                          <span className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                            <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Contenido de este bloque</span>
                          </span>
                          
                          <button
                            type="button"
                            disabled={translatingId === section.id}
                            onClick={() => handleTranslateSection(section)}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 transition-colors"
                          >
                            <Languages className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{translatingId === section.id ? "Traduciendo..." : "Traducir con IA a inglés y francés"}</span>
                          </button>
                        </div>

                        {/* Campo: Eyebrow / Badge */}
                        {(data.eyebrow !== undefined || data.badge !== undefined) && (
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-gray-700 block">
                              Etiqueta superior pequeña (Eyebrow / Badge):
                            </label>
                            <input
                              type="text"
                              value={data.eyebrow !== undefined ? data.eyebrow : (data.badge ?? "")}
                              onChange={(e) => handleUpdateSectionField(section.id, data.badge !== undefined ? "badge" : "eyebrow", e.target.value)}
                              placeholder="Ej: 7 TITANES GLOBALES // PURO RESET · BY NOXA"
                              className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                            />
                          </div>
                        )}

                        {/* Campo: Título Principal */}
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-gray-700 block">
                            Título o frase principal:
                          </label>
                          <textarea
                            rows={2}
                            value={data.title}
                            onChange={(e) => handleUpdateSectionField(section.id, "title", e.target.value)}
                            placeholder="Escribe el titular que verán tus clientes"
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                          />
                        </div>

                        {/* Campo: Subtítulo / Descripción */}
                        {!data.isJaguarPaw && (
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-gray-700 block">
                              Subtítulo o texto explicativo:
                            </label>
                            <textarea
                              rows={3}
                              value={data.subtitle}
                              onChange={(e) => handleUpdateSectionField(section.id, "subtitle", e.target.value)}
                              placeholder="Escribe una pequeña descripción o historia para tus clientes"
                              className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                            />
                          </div>
                        )}

                        {/* Campo exclusivo Jaguar Paw: Color del Destello */}
                        {data.isJaguarPaw && (
                          <div className="p-3.5 bg-white rounded-xl border border-gray-200 space-y-2">
                            <label className="text-xs font-bold text-gray-800 flex items-center justify-between">
                              <span>Color del Destello Reactivo:</span>
                              <span className="font-mono text-[11px] text-gray-600 uppercase font-semibold">
                                {data.flashColor || "#FF5E00"}
                              </span>
                            </label>
                            <div className="flex items-center gap-3">
                              <input
                                type="color"
                                value={data.flashColor || "#FF5E00"}
                                onChange={(e) => handleUpdateSectionField(section.id, "flashColor", e.target.value)}
                                className="w-10 h-10 rounded-lg border border-gray-300 p-0.5 cursor-pointer bg-white"
                              />
                              <input
                                type="text"
                                value={data.flashColor || "#FF5E00"}
                                onChange={(e) => handleUpdateSectionField(section.id, "flashColor", e.target.value)}
                                placeholder="#FF5E00"
                                className="flex-1 p-2 bg-gray-50 border rounded-lg text-xs font-mono uppercase text-gray-900"
                              />
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              {["#FF5E00", "#FF003C", "#00F0FF", "#00FF66", "#FFE600", "#9D00FF", "#FFFFFF"].map((col) => (
                                <button
                                  key={col}
                                  type="button"
                                  onClick={() => handleUpdateSectionField(section.id, "flashColor", col)}
                                  className="w-5 h-5 rounded-full border border-gray-300 hover:scale-110 transition-transform cursor-pointer"
                                  style={{ backgroundColor: col }}
                                  title={col}
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Campo: Botón (si la sección lo tiene) */}
                        {(data.buttonText !== "" || data.buttonUrl !== "" || data.isComplex) && !data.isJaguarPaw && (
                          <div className="p-3.5 bg-white rounded-xl border border-gray-200 space-y-3">
                            <label className="text-xs font-bold text-gray-800 block">
                              Botón de llamada a la acción:
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] text-gray-500 block mb-1">Texto del Botón:</label>
                                <input
                                  type="text"
                                  value={data.buttonText}
                                  onChange={(e) => handleUpdateSectionField(section.id, data.isComplex ? "ctaText" : "buttonText", e.target.value)}
                                  placeholder="Ej: Ver Colección"
                                  className="w-full p-2 bg-gray-50 border rounded-lg text-xs font-semibold text-gray-900"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] text-gray-500 block mb-1">¿A dónde lleva?:</label>
                                <input
                                  type="text"
                                  value={data.buttonUrl}
                                  onChange={(e) => handleUpdateSectionField(section.id, data.isComplex ? "ctaLink" : "buttonUrl", e.target.value)}
                                  placeholder="Ej: /categories o /about"
                                  className="w-full p-2 bg-gray-50 border rounded-lg text-xs font-mono text-gray-900"
                                />
                              </div>
                            </div>

                            {/* Colores del botón de acción */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-gray-100">
                              <SimpleColorPicker
                                label="Fondo del botón:"
                                value={data.buttonBgColor || ""}
                                onChange={(hex) => handleUpdateSectionField(section.id, "buttonBgColor", hex)}
                                palette={designTokens.palette}
                                defaultColor="#000000"
                              />
                              <SimpleColorPicker
                                label="Texto del botón:"
                                value={data.buttonTextColor || ""}
                                onChange={(hex) => handleUpdateSectionField(section.id, "buttonTextColor", hex)}
                                palette={designTokens.palette}
                                defaultColor="#ffffff"
                              />
                            </div>
                          </div>
                        )}

                        {/* Color de Fondo de este Bloque / Cartel */}
                        {!data.isCategories && !data.isBrands && (
                          <div className="p-3.5 bg-white rounded-xl border border-gray-200 space-y-2">
                            <label className="text-xs font-bold text-gray-800 block">
                              Color de Fondo de este Bloque:
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <SimpleColorPicker
                                label="Fondo del bloque:"
                                value={data.backgroundColor || ""}
                                onChange={(hex) => handleUpdateSectionField(section.id, "backgroundColor", hex)}
                                palette={designTokens.palette}
                                defaultColor={section.type === SECTION_TYPES.BANNER || section.type === "banner" ? "#0f172a" : "#ffffff"}
                              />
                            </div>
                          </div>
                        )}

                        {/* Campo: Fotografía / Imagen (si la sección incluye foto) */}
                        {data.hasImage && (
                          <div className="p-4 bg-white rounded-xl border border-gray-200 space-y-3">
                            <label className="text-xs font-bold text-gray-800 block">
                              Fotografía de este bloque:
                            </label>
                            
                            <div className="flex flex-col sm:flex-row items-center gap-4">
                              {data.imageSrc && (
                                <img
                                  src={data.imageSrc}
                                  alt="Preview"
                                  className="w-28 h-20 object-cover rounded-xl border shadow-xs shrink-0"
                                />
                              )}
                              <div className="flex-1 w-full space-y-1">
                                <label className="text-[11px] text-gray-500 block">Enlace de la imagen (URL):</label>
                                <input
                                  type="text"
                                  value={data.imageSrc}
                                  onChange={(e) => handleUpdateSectionField(section.id, "imageSrc", e.target.value)}
                                  placeholder="https://..."
                                  className="w-full p-2 bg-gray-50 border rounded-lg text-xs font-mono text-gray-900"
                                />
                              </div>
                            </div>

                            {/* Botón de subida desde el dispositivo */}
                            <div className="pt-2 border-t border-gray-100 flex items-center gap-2">
                              <label className="flex-1 cursor-pointer py-2 px-3 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors">
                                <Upload className="w-3.5 h-3.5" />
                                <span>Subir imagen desde este dispositivo</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const opt = await optimizeImage(file, { maxWidth: 800, maxHeight: 1000, quality: 0.72, folder: "sections", user });
                                      handleUpdateSectionField(section.id, "imageSrc", opt.url || opt.dataUrl);
                                      toast.success("Imagen optimizada a WebP y guardada");
                                    } catch (err) {
                                      toast.error("Error al procesar la imagen");
                                    }
                                  }}
                                />
                              </label>
                              {data.imageSrc && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSectionField(section.id, "imageSrc", "")}
                                  className="py-2 px-3 border border-gray-200 hover:bg-red-50 text-red-500 rounded-xl text-xs font-semibold transition-colors"
                                >
                                  Quitar
                                </button>
                              )}
                            </div>

                          </div>
                        )}

                        {/* ================= GESTIÓN DEL CARRUSEL DE MARCAS (BRAND MARQUEE) ================= */}
                        {data.isBrandMarquee && (
                          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-gray-200 shadow-2xs space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                                  <Zap className="w-4 h-4" />
                                </div>
                                <div>
                                  <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                                    Firmas del Carrusel: Brillo Neón, Reposo y Logotipos
                                  </h4>
                                  <p className="text-[11px] text-gray-500">
                                    Personaliza el color en reposo (por defecto grises menos NOXA) y el tono del brillo al tocar o hover de cada firma.
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3.5">
                              {editorBrands.map((brand) => {
                                const brandOv = data.brandColors?.[brand.slug] || data.brandColors?.[brand.id] || {};
                                const restColor = brandOv.carouselColor || brand.carouselColor || (brand.slug === "noxa" ? "#FF5E00" : "#9ca3af");
                                const glowColor = brandOv.glowColor || brand.glowColor || "#FF5E00";
                                const customLogo = brandOv.logoCarrusel !== undefined ? brandOv.logoCarrusel : (brand.logoCarrusel || "");
                                const isTestingHover = testMarqueeGlowSlug === brand.slug;

                                return (
                                  <div
                                    key={brand.slug}
                                    className="p-3.5 bg-gray-50/70 rounded-xl border border-gray-200 shadow-2xs space-y-3"
                                  >
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2.5">
                                        <div
                                          className="w-10 h-8 rounded-lg bg-neutral-900 flex items-center justify-center p-1 relative overflow-hidden transition-all duration-300"
                                          style={{
                                            boxShadow: isTestingHover ? `0 0 12px ${glowColor}` : "none",
                                          }}
                                        >
                                          <BrandLogo
                                            slug={brand.slug}
                                            name={brand.name}
                                            logoCarrusel={customLogo}
                                            className="max-h-full max-w-full object-contain"
                                            colorMode="currentColor"
                                            color={isTestingHover ? glowColor : restColor}
                                            style={{ color: isTestingHover ? glowColor : restColor }}
                                          />
                                        </div>
                                        <div>
                                          <h4 className="text-xs font-bold text-gray-900">{brand.name}</h4>
                                          <span className="text-[10px] text-gray-500 font-mono">/{brand.slug}</span>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onMouseEnter={() => setTestMarqueeGlowSlug(brand.slug)}
                                        onMouseLeave={() => setTestMarqueeGlowSlug(null)}
                                        onClick={() => setTestMarqueeGlowSlug(testMarqueeGlowSlug === brand.slug ? null : brand.slug)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 ${
                                          isTestingHover
                                            ? "bg-amber-100 text-amber-900 border-amber-300 shadow-xs"
                                            : "bg-white text-gray-700 hover:bg-gray-100 border-gray-200"
                                        }`}
                                      >
                                        <Sparkles className="w-3 h-3 text-[#FF5E00]" />
                                        <span>{isTestingHover ? "Brillando..." : "Probar Brillo"}</span>
                                      </button>
                                    </div>

                                    {/* Selector de Color en Reposo */}
                                    <div className="space-y-1.5 pt-2 border-t border-gray-200">
                                      <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-bold text-gray-700 uppercase tracking-wider">
                                          Color en el Carrusel (Reposo):
                                        </label>
                                        <span className="text-[10px] font-mono text-gray-500">{restColor}</span>
                                      </div>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {PRESET_CAROUSEL_COLORS.map((c) => (
                                          <button
                                            key={c.hex}
                                            type="button"
                                            onClick={() => handleUpdateBrandMarqueeColor(section.id, brand.slug, "carouselColor", c.hex)}
                                            title={c.label}
                                            className={`w-5 h-5 rounded-full border-2 transition-transform ${
                                              restColor.toLowerCase() === c.hex.toLowerCase()
                                                ? "scale-115 border-black shadow-xs"
                                                : "border-gray-300 hover:scale-105"
                                            }`}
                                            style={{ backgroundColor: c.hex }}
                                          />
                                        ))}
                                        <input
                                          type="color"
                                          value={restColor.startsWith("#") ? restColor : "#9ca3af"}
                                          onChange={(e) => handleUpdateBrandMarqueeColor(section.id, brand.slug, "carouselColor", e.target.value)}
                                          className="w-6 h-6 rounded-md border border-gray-300 p-0.5 cursor-pointer"
                                          title="Color personalizado"
                                        />
                                      </div>
                                    </div>

                                    {/* Selector de Tono de Brillo Neón */}
                                    <div className="space-y-1.5 pt-2 border-t border-gray-200">
                                      <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1 text-[#FF5E00]">
                                          <Sparkles className="w-3 h-3" />
                                          <span>Tono de Brillo al Tocar / Hover:</span>
                                        </label>
                                        <span className="text-[10px] font-mono font-bold text-gray-700">{glowColor}</span>
                                      </div>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {PRESET_GLOW_COLORS.map((c) => (
                                          <button
                                            key={c.hex}
                                            type="button"
                                            onClick={() => handleUpdateBrandMarqueeColor(section.id, brand.slug, "glowColor", c.hex)}
                                            title={c.label}
                                            className={`w-5 h-5 rounded-full border-2 transition-all ${
                                              glowColor.toLowerCase() === c.hex.toLowerCase()
                                                ? "scale-115 border-black ring-2 ring-[#FF5E00]/40"
                                                : "border-gray-300 hover:scale-105"
                                            }`}
                                            style={{ 
                                              backgroundColor: c.hex,
                                              boxShadow: `0 0 6px ${c.hex}50`
                                            }}
                                          />
                                        ))}
                                        <input
                                          type="color"
                                          value={glowColor.startsWith("#") ? glowColor : "#FF5E00"}
                                          onChange={(e) => handleUpdateBrandMarqueeColor(section.id, brand.slug, "glowColor", e.target.value)}
                                          className="w-6 h-6 rounded-md border border-gray-300 p-0.5 cursor-pointer"
                                          title="Color personalizado de brillo"
                                        />
                                      </div>
                                    </div>

                                    {/* Logocarrusel */}
                                    <div className="space-y-1.5 pt-2 border-t border-gray-200">
                                      <label className="text-[10px] font-bold text-gray-700 block uppercase tracking-wider">
                                        Logocarrusel (Opcional - Imagen del Logo):
                                      </label>
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="url"
                                          placeholder="https://... o sube archivo"
                                          value={customLogo}
                                          onChange={(e) => handleUpdateBrandMarqueeColor(section.id, brand.slug, "logoCarrusel", e.target.value)}
                                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 font-mono text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#FF5E00] bg-white"
                                        />
                                        <label 
                                          className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 cursor-pointer text-neutral-800 transition-colors shrink-0" 
                                          title="Subir logotipo de la firma"
                                        >
                                          <Upload className="w-3.5 h-3.5" />
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={async (e) => {
                                              const file = e.target.files?.[0];
                                              if (!file) return;
                                              try {
                                                const opt = await optimizeImage(file, { maxWidth: 600, maxHeight: 300, quality: 0.9, folder: "brands", user });
                                                handleUpdateBrandMarqueeColor(section.id, brand.slug, "logoCarrusel", opt.url || opt.dataUrl);
                                                toast.success(`Logocarrusel de ${brand.name} actualizado`);
                                              } catch (err) {
                                                toast.error("Error al procesar el logotipo");
                                              }
                                            }}
                                          />
                                        </label>
                                        {customLogo && (
                                          <button
                                            type="button"
                                            onClick={() => handleUpdateBrandMarqueeColor(section.id, brand.slug, "logoCarrusel", "")}
                                            className="text-[10px] text-red-500 hover:text-red-700 px-2 py-1 rounded bg-red-50 border border-red-200 font-semibold shrink-0"
                                          >
                                            Quitar
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* ================= FONDOS VÁLIDOS DE MARCAS EN LA HOMEPAGE ================= */}
                        {data.isBrands && (
                          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-gray-200 shadow-2xs space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-[#FF5E00]/10 text-[#FF5E00] flex items-center justify-center">
                                  <Flame className="w-4 h-4" />
                                </div>
                                <div>
                                  <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                                    Fotografías de Fondo de las 7 Marcas Oficiales
                                  </h4>
                                  <p className="text-[11px] text-gray-500">
                                    Las imágenes se gestionan de forma centralizada y unificada en el panel de Marcas (/admin/brands).
                                  </p>
                                </div>
                              </div>
                              <a
                                href="/admin/brands"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-xs font-semibold text-white transition-colors shrink-0 shadow-xs"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-[#FF5E00]" />
                                <span>Gestionar fotos en /admin/brands</span>
                              </a>
                            </div>

                            <div className="p-4 bg-gray-50/80 rounded-xl border border-gray-200 space-y-3">
                              <p className="text-xs text-gray-700 leading-relaxed">
                                Para evitar discrepancias entre la portada y la sección de marcas, la edición o subida de fotografías se realiza <strong>únicamente desde el panel oficial de Marcas</strong>. Cualquier cambio aplicado allí se sincronizará automáticamente con esta sección.
                              </p>
                              {/* Sincronización centralizada con /admin/brands: handleUpdateSectionField(section.id, "brandBackgrounds", brandsConfig?.brandBackgrounds || {}) */}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {editorBrands.map((brand) => (
                                  <div key={brand.id || brand.slug} className="flex items-center gap-1.5 px-2.5 py-1 bg-white rounded-lg border border-gray-200 text-xs">
                                    <BrandLogo slug={brand.slug} className="w-4 h-3 object-contain text-neutral-900" />
                                    <span className="font-semibold text-gray-800">{brand.name}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* GESTIÓN DE FORMA & TAMAÑO DE PRODUCTOS DESTACADOS / POR ENCARGO */}
                        {data.isProducts && (
                          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-gray-200 shadow-2xs space-y-5">
                            <div>
                              <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                                <Layout className="w-4 h-4 text-indigo-600" />
                                <span>Estilo y Cuadrícula de Productos</span>
                              </label>
                              <p className="text-[11px] text-gray-500 mt-0.5">
                                Personaliza la estética de las tarjetas de producto y el número de columnas por fila:
                              </p>
                            </div>

                            {/* FORMA GEOMÉTRICA & TAMAÑO */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                              {/* 1. Silueta / Forma */}
                              <div className="space-y-2">
                                <label className="text-[11px] font-bold text-gray-700 block">
                                  Estilo de Tarjeta:
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  {SHAPE_OPTIONS.map((sh) => {
                                    const rawShape = data.cardShape;
                                    const currentShape =
                                      rawShape === "cuadrado_redondeado" ||
                                      rawShape === "cuadrado_esquinas" ||
                                      rawShape === "cuadrado"
                                        ? "cuadrado_sin_bordes"
                                        : rawShape || "cuadrado_sin_bordes";
                                    const isSelected = currentShape === sh.id;
                                    return (
                                      <button
                                        key={sh.id}
                                        type="button"
                                        onClick={() => handleUpdateSectionField(section.id, "cardShape", sh.id)}
                                        className={`p-2 rounded-xl border text-left transition-all flex items-center gap-2 ${
                                          isSelected
                                            ? "bg-black text-white border-black ring-1 ring-black shadow-2xs font-semibold"
                                            : "bg-gray-50/80 text-gray-700 hover:bg-gray-100 border-gray-200"
                                        }`}
                                      >
                                        <span className="text-base leading-none">{sh.icon}</span>
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold truncate leading-tight">{sh.label}</p>
                                          <p className={`text-[9px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{sh.desc}</p>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* 2. Columnas / Tamaño de los Bloques */}
                              <div className="space-y-2">
                                <label className="text-[11px] font-bold text-gray-700 block">
                                  Tamaño y tarjetas por fila:
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  {[
                                    { id: "xlarge", label: "2 por fila", desc: "Hero / Extra Grande" },
                                    { id: "large", label: "3 por fila", desc: "Grande / Destacado" },
                                    { id: "medium", label: "4 por fila", desc: "Estándar" },
                                    { id: "small", label: "5 por fila", desc: "Compacto" },
                                  ].map((size) => {
                                    const rawSize = data.blockSize || "medium";
                                    const normalizedSize =
                                      rawSize === "xl" ? "xlarge" : rawSize === "lg" ? "large" : rawSize === "md" ? "medium" : rawSize === "sm" ? "small" : rawSize;
                                    const isSelected = normalizedSize === size.id;
                                    return (
                                      <button
                                        key={size.id}
                                        type="button"
                                        onClick={() => handleUpdateSectionField(section.id, "blockSize", size.id)}
                                        className={`p-2 rounded-xl border text-left transition-all ${
                                          isSelected
                                            ? "bg-black text-white border-black ring-1 ring-black shadow-2xs font-bold"
                                            : "bg-gray-50/80 text-gray-700 hover:bg-gray-100 border-gray-200"
                                        }`}
                                      >
                                        <p className="text-xs font-semibold">{size.label}</p>
                                        <p className={`text-[10px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{size.desc}</p>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* Colores del Botón Añadir / Acción de Producto */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-gray-100">
                              <SimpleColorPicker
                                label="Fondo del botón (+):"
                                value={data.buttonBgColor || ""}
                                onChange={(hex) => handleUpdateSectionField(section.id, "buttonBgColor", hex)}
                                palette={designTokens.palette}
                                defaultColor="#0A1128"
                              />
                              <SimpleColorPicker
                                label="Texto del botón (+):"
                                value={data.buttonTextColor || ""}
                                onChange={(hex) => handleUpdateSectionField(section.id, "buttonTextColor", hex)}
                                palette={designTokens.palette}
                                defaultColor="#ffffff"
                              />
                            </div>
                          </div>
                        )}

                        {/* GESTIÓN DE BLOQUES DE MARCAS Y CATEGORÍAS (CUANDO LA SECCIÓN CONTIENE CATEGORY_GRID) */}
                        {data.isCategories && (
                          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-gray-200 shadow-2xs space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
                              <div>
                                <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                                  <ShoppingBag className="w-4 h-4 text-emerald-600" />
                                  <span>Carrusel de Categorías</span>
                                </label>
                                <p className="text-[11px] text-gray-500 mt-0.5">
                                  Personaliza las categorías que se muestran en el carrusel: reordénalas, edita nombres, imágenes, enlaces y visibilidad.
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setTargetCategorySectionId(section.id);
                                  setEditingCatItem(null);
                                  setNewCatName("");
                                  setNewCatSlug("");
                                  setNewCatImage("");
                                  setSaveToStoreGlobal(true);
                                  setShowAddCategoryModal(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black text-white hover:bg-neutral-800 text-xs font-bold transition-colors shrink-0 shadow-xs"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Añadir Categoría</span>
                              </button>
                            </div>

                            {/* FORMA GEOMÉTRICA & TAMAÑO */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                              {/* 1. Silueta / Forma */}
                              <div className="space-y-2">
                                <label className="text-[11px] font-bold text-gray-700 block">
                                  Silueta geométrica de los bloques:
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  {CATEGORY_SHAPE_OPTIONS.map((sh) => {
                                    const rawShape = data.cardShape;
                                    const currentShape =
                                      rawShape === "cuadrado_redondeado" ||
                                      rawShape === "cuadrado_esquinas" ||
                                      rawShape === "cuadrado"
                                        ? "cuadrado_sin_bordes"
                                        : rawShape || "cuadrado_sin_bordes";
                                    const isSelected = currentShape === sh.id;
                                    return (
                                      <button
                                        key={sh.id}
                                        type="button"
                                        onClick={() => handleUpdateSectionField(section.id, "cardShape", sh.id)}
                                        className={`p-2 rounded-xl border text-left transition-all flex items-center gap-2 ${
                                          isSelected
                                            ? "bg-black text-white border-black ring-1 ring-black shadow-2xs font-semibold"
                                            : "bg-gray-50/80 text-gray-700 hover:bg-gray-100 border-gray-200"
                                        }`}
                                      >
                                        <span className="text-base leading-none">{sh.icon}</span>
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold truncate leading-tight">{sh.label}</p>
                                          <p className={`text-[9px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{sh.desc}</p>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* 2. Tamaño de los Bloques */}
                              <div className="space-y-2">
                                <label className="text-[11px] font-bold text-gray-700 block">
                                  Tamaño de las fotos y logos:
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  {CATEGORY_SIZE_OPTIONS.map((size) => {
                                    const rawSize = data.blockSize || "enorme";
                                    const normalizedSize =
                                      rawSize === "xlarge"
                                        ? "enorme"
                                        : rawSize === "large"
                                        ? "grande"
                                        : rawSize === "medium"
                                        ? "mediano"
                                        : rawSize === "small"
                                        ? "pequeño"
                                        : rawSize;
                                    const isSelected = normalizedSize === size.id;
                                    return (
                                      <button
                                        key={size.id}
                                        type="button"
                                        onClick={() => handleUpdateSectionField(section.id, "blockSize", size.id)}
                                        className={`p-2 rounded-xl border text-left transition-all ${
                                          isSelected
                                            ? "bg-black text-white border-black ring-1 ring-black shadow-2xs font-bold"
                                            : "bg-gray-50/80 text-gray-700 hover:bg-gray-100 border-gray-200"
                                        }`}
                                      >
                                        <p className="text-xs font-semibold">{size.label}</p>
                                        <p className={`text-[10px] ${isSelected ? "text-gray-300" : "text-gray-400"}`}>{size.desc}</p>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* COLORES Y ESTILO DE LA SECCIÓN DE CATEGORÍAS */}
                            <div className="pt-3 border-t border-gray-100 space-y-3">
                              <div>
                                <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                                  <Palette className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Colores de la Sección y Botones</span>
                                </label>
                                <p className="text-[11px] text-gray-500 mt-0.5">
                                  Personaliza el fondo de la sección, las tarjetas de categorías, el texto y los acentos visuales:
                                </p>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <SimpleColorPicker
                                  label="Fondo de la Sección:"
                                  value={data.backgroundColor || ""}
                                  onChange={(hex) => handleUpdateSectionField(section.id, "backgroundColor", hex)}
                                  palette={designTokens.palette}
                                />
                                <SimpleColorPicker
                                  label="Fondo de las Tarjetas:"
                                  value={data.cardBgColor || ""}
                                  onChange={(hex) => handleUpdateSectionField(section.id, "cardBgColor", hex)}
                                  palette={designTokens.palette}
                                />
                                <SimpleColorPicker
                                  label="Texto de Categorías:"
                                  value={data.cardTextColor || ""}
                                  onChange={(hex) => handleUpdateSectionField(section.id, "cardTextColor", hex)}
                                  palette={designTokens.palette}
                                />
                                <SimpleColorPicker
                                  label="Color de Acento / Botón:"
                                  value={data.accentColor || data.buttonBgColor || ""}
                                  onChange={(hex) => {
                                    handleUpdateSectionField(section.id, "accentColor", hex);
                                    handleUpdateSectionField(section.id, "buttonBgColor", hex);
                                  }}
                                  palette={designTokens.palette}
                                />
                              </div>
                            </div>

                            {/* LISTA DE TARJETAS DE MARCAS/CATEGORÍAS CON EDICIÓN, REORDENADO Y TOGGLE */}
                            <div className="space-y-2.5 pt-2 border-t border-gray-100">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-gray-700">
                                  Marcas y colecciones en este bloque:
                                </span>
                                <span className="text-[10px] text-gray-500 font-medium">
                                  Haz clic en el lápiz para editar o en las flechas para reordenar
                                </span>
                              </div>

                              {(() => {
                                const storeCats = sharedData?.categories || [];
                                const customCats = data.customCategories || [];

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
                                const categoryOrder = data.categoryOrder;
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
                                    <div className="p-4 bg-gray-50 rounded-xl text-center text-gray-500 text-xs">
                                      No hay marcas creadas aún. Haz clic en <strong>Añadir Marca o Categoría</strong> para crear el primer bloque.
                                    </div>
                                  );
                                }

                                return (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {allAvailable.map((cat, idx) => {
                                      const isCustom = uniqueCustom.some(c => c.id === cat.id);
                                      const isOverridden = Boolean(cat.isOverridden);
                                      const isSelected = Array.isArray(data.selectedCategoryIds)
                                        ? data.selectedCategoryIds.includes(cat.id)
                                        : true;

                                      const catImg = cat.image || cat.imageUrl || cat.logo || "";

                                      return (
                                        <div
                                          key={cat.id || cat.slug || idx}
                                          className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 ${
                                            isSelected
                                              ? "bg-white border-gray-300 shadow-2xs"
                                              : "bg-gray-50/60 border-gray-200 opacity-60"
                                          }`}
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            {catImg ? (
                                              <img
                                                src={catImg}
                                                alt={cat.name}
                                                className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
                                              />
                                            ) : (
                                              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center border border-gray-200 shrink-0 text-emerald-600">
                                                <Sparkles className="w-4 h-4" />
                                              </div>
                                            )}
                                            <div className="min-w-0">
                                              <p className="text-xs font-bold text-gray-900 truncate">
                                                {cat.name}
                                              </p>
                                              <div className="flex items-center gap-1.5 mt-0.5">
                                                <span className="text-[10px] text-gray-400 font-mono truncate">
                                                  /{cat.slug || cat.id}
                                                </span>
                                                <span className={`text-[9px] px-1.5 py-0.2 rounded font-medium ${
                                                  isCustom
                                                    ? "bg-purple-100 text-purple-700"
                                                    : isOverridden
                                                    ? "bg-amber-100 text-amber-700"
                                                    : "bg-blue-100 text-blue-700"
                                                }`}>
                                                  {isCustom ? "Personalizada" : isOverridden ? "Editada" : "Catálogo"}
                                                </span>
                                              </div>
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-1 shrink-0">
                                            {/* Reordenar: Mover izquierda / arriba */}
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() => {
                                                const newItems = [...allAvailable];
                                                const temp = newItems[idx];
                                                newItems[idx] = newItems[idx - 1];
                                                newItems[idx - 1] = temp;
                                                const newOrder = newItems.map(c => c.id);
                                                handleUpdateSectionField(section.id, "categoryOrder", newOrder);
                                              }}
                                              className="p-1 rounded text-gray-400 hover:text-black hover:bg-gray-100 disabled:opacity-20 transition-colors"
                                              title="Mover antes"
                                            >
                                              <ChevronUp className="w-3.5 h-3.5" />
                                            </button>

                                            {/* Reordenar: Mover derecha / abajo */}
                                            <button
                                              type="button"
                                              disabled={idx === allAvailable.length - 1}
                                              onClick={() => {
                                                const newItems = [...allAvailable];
                                                const temp = newItems[idx];
                                                newItems[idx] = newItems[idx + 1];
                                                newItems[idx + 1] = temp;
                                                const newOrder = newItems.map(c => c.id);
                                                handleUpdateSectionField(section.id, "categoryOrder", newOrder);
                                              }}
                                              className="p-1 rounded text-gray-400 hover:text-black hover:bg-gray-100 disabled:opacity-20 transition-colors"
                                              title="Mover después"
                                            >
                                              <ChevronDown className="w-3.5 h-3.5" />
                                            </button>

                                            {/* Botón Editar Lápiz */}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setTargetCategorySectionId(section.id);
                                                setEditingCatItem(cat);
                                                setNewCatName(cat.name || "");
                                                setNewCatSlug(cat.slug || cat.id || "");
                                                setNewCatImage(cat.image || cat.imageUrl || cat.logo || "");
                                                setSaveToStoreGlobal(!isCustom && !cat.id?.startsWith("cat_custom_"));
                                                setShowAddCategoryModal(true);
                                              }}
                                              className="p-1.5 rounded-lg text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                                              title="Editar marca o categoría"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>

                                            {/* Toggle Ojo */}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                let newSelected;
                                                if (!Array.isArray(data.selectedCategoryIds)) {
                                                  newSelected = isSelected
                                                    ? allAvailable.map(c => c.id).filter(id => id !== cat.id)
                                                    : allAvailable.map(c => c.id);
                                                } else {
                                                  newSelected = isSelected
                                                    ? data.selectedCategoryIds.filter(id => id !== cat.id)
                                                    : [...data.selectedCategoryIds, cat.id];
                                                }
                                                handleUpdateSectionField(section.id, "selectedCategoryIds", newSelected);
                                              }}
                                              className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                                                isSelected
                                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                  : "bg-gray-200 text-gray-500 hover:bg-gray-300"
                                              }`}
                                              title={isSelected ? "Ocultar en este bloque" : "Mostrar en este bloque"}
                                            >
                                              {isSelected ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                            </button>

                                            {/* Si es personalizada o editada, permitir borrarla o resetearla */}
                                            {(isCustom || isOverridden) && (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const updated = customCats.filter(c => c.id !== cat.id && c.slug !== cat.slug);
                                                  handleUpdateSectionField(section.id, "customCategories", updated);
                                                  if (isCustom && Array.isArray(data.selectedCategoryIds)) {
                                                    handleUpdateSectionField(section.id, "selectedCategoryIds", data.selectedCategoryIds.filter(id => id !== cat.id));
                                                  }
                                                  toast.success(isCustom ? "Marca eliminada del carrusel." : "Marca restaurada a los valores predeterminados del catálogo.");
                                                }}
                                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                                title={isCustom ? "Eliminar marca" : "Restablecer valores del catálogo"}
                                              >
                                                {isCustom ? <Trash2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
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
                          </div>
                        )}

                        {/* Tarjetas Interactivas de Bento Grid o Hardware Showcase */}
                        {(data.isBento || (data.isComplex && !data.isJaguarPaw && data.cards?.length > 0)) && (
                          <div className="p-4 bg-white rounded-2xl border border-gray-200 space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                              <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                                <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                                <span>Tarjetas del Bento Grid ({data.cards.length})</span>
                              </label>
                              <span className="text-[10px] text-gray-400 font-medium">Contenido editable</span>
                            </div>

                            <div className="grid grid-cols-1 gap-3">
                              {data.cards.map((card, cIdx) => (
                                <div
                                  key={cIdx}
                                  className="p-3.5 rounded-xl bg-gray-50/80 border border-gray-200 hover:border-gray-300 transition-colors space-y-2.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-gray-700 flex items-center gap-1.5">
                                      <span className="w-5 h-5 rounded-md bg-white border flex items-center justify-center text-[10px] font-mono font-bold text-blue-600">
                                        {cIdx + 1}
                                      </span>
                                      <span>{card.telemetry || `Tarjeta ${cIdx + 1}`}</span>
                                    </span>
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[10px] font-semibold text-gray-500 block">Título de la tarjeta:</label>
                                    <input
                                      type="text"
                                      value={card.title || ""}
                                      onChange={(e) => handleUpdateCardField(section.id, cIdx, "title", e.target.value)}
                                      placeholder="Título"
                                      className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-900"
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[10px] font-semibold text-gray-500 block">Descripción:</label>
                                    <textarea
                                      rows={2}
                                      value={card.description || ""}
                                      onChange={(e) => handleUpdateCardField(section.id, cIdx, "description", e.target.value)}
                                      placeholder="Descripción"
                                      className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-700"
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Nota especial si es componente protegido */}
                        {data.isComplex && (
                          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              <strong>Diseño Protegido:</strong> El fondo con partículas interactivas, los reflejos al mover el ratón y los efectos visuales están garantizados para verse perfectos en cualquier móvil u ordenador.
                            </span>
                          </div>
                        )}

                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setExpandedSectionId(null)}
                            className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors shadow-xs"
                          >
                            Guardar y Cerrar Bloque
                          </button>
                        </div>

                      </div>
                    )}

                  </div>
                );
              })}
            </div>

            {/* Botón Grande al fondo para añadir sección */}
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="w-full py-4 border-2 border-dashed border-gray-300 hover:border-black rounded-2xl bg-white hover:bg-gray-50 transition-all text-gray-700 flex items-center justify-center gap-2 font-bold text-sm shadow-xs group"
              >
                <Plus className="w-5 h-5 text-gray-400 group-hover:text-black" />
                <span>Añadir una Sección Nueva a mi Portada</span>
              </button>
            </div>

          </div>
        )}

        {/* ================= VISTA CATÁLOGO FÁCIL ================= */}
        {activePageMode === "catalog" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                  <span>Catálogo y Colecciones (Página y Categorías)</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    /categories y /categories/[slug]
                  </span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Los cambios que apliques aquí se reflejan tanto en la cuadrícula general como en la vista de cada colección individual.
                </p>
              </div>
            </div>

            {/* MÓDULO 1: CABECERA Y TÍTULOS */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'cat-header' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        {catalogConfig?.title || catalogConfig?.header?.title || "Catálogo de Productos"}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
                        🏷️ CABECERA
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {catalogConfig?.subtitle || catalogConfig?.header?.subtitle || "Título principal y descripción de la tienda"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'cat-header' ? null : 'cat-header')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'cat-header'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'cat-header' ? "Cerrar" : "Editar textos"}</span>
                </button>
              </div>

              {expandedSectionId === 'cat-header' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">Título de la página de productos:</label>
                    <input
                      type="text"
                      value={catalogConfig?.title || catalogConfig?.header?.title || "Catálogo de Productos"}
                      onChange={(e) => handleUpdateCatalogHeader("title", e.target.value)}
                      placeholder="Catálogo de Productos"
                      className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">Frase o subtítulo explicativo:</label>
                    <textarea
                      rows={2}
                      value={catalogConfig?.subtitle || catalogConfig?.header?.subtitle || ""}
                      onChange={(e) => handleUpdateCatalogHeader("subtitle", e.target.value)}
                      placeholder="Explora nuestra selección completa de artículos."
                      className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="pt-3 border-t border-gray-100 space-y-3">
                    <div>
                      <label className="text-xs font-bold text-gray-800 block">
                        Color de Fondo del Catálogo:
                      </label>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Define un color de fondo para el tema claro y otro para el tema oscuro.
                      </p>
                    </div>

                    <div className="space-y-3 p-3 bg-gray-50/70 rounded-xl border border-gray-200">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs">☀️</span>
                          <span className="text-[11px] font-semibold text-gray-700">Tema Claro</span>
                        </div>
                        <SimpleColorPicker
                          label="Fondo modo claro"
                          value={catalogConfig?.backgroundColorLight || catalogConfig?.style?.backgroundColorLight || catalogConfig?.backgroundColor || ""}
                          onChange={(hex) => onUpdateCatalog({
                            ...catalogConfig,
                            backgroundColorLight: hex,
                            backgroundColor: hex,
                            style: { ...(catalogConfig?.style || {}), backgroundColorLight: hex, backgroundColor: hex }
                          })}
                          palette={designTokens.palette}
                        />
                      </div>

                      <div className="space-y-1 pt-2 border-t border-gray-200/70">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs">🌙</span>
                          <span className="text-[11px] font-semibold text-gray-700">Tema Oscuro</span>
                        </div>
                        <SimpleColorPicker
                          label="Fondo modo oscuro"
                          value={catalogConfig?.backgroundColorDark || catalogConfig?.style?.backgroundColorDark || ""}
                          onChange={(hex) => onUpdateCatalog({
                            ...catalogConfig,
                            backgroundColorDark: hex,
                            style: { ...(catalogConfig?.style || {}), backgroundColorDark: hex }
                          })}
                          palette={designTokens.palette}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 1B: CARRUSEL DE CATEGORÍAS (COMPLEJO INEDITABLE) */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'cat-marquee' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    ⚡
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Carrusel de Categorías (1:1 Continuo)
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold shrink-0 ${
                        catalogConfig?.categoryMarquee?.enabled !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {catalogConfig?.categoryMarquee?.enabled !== false ? '⚡ ACTIVO' : 'OCULTO'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-purple-100 text-purple-800 shrink-0">
                        BLOQUE COMPLEJO
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      Carrusel continuo 1:1 autodeslizable con 2 categorías exactas por pantalla
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleUpdateCatalogField("categoryMarquee", {
                      ...(catalogConfig?.categoryMarquee || {}),
                      enabled: catalogConfig?.categoryMarquee?.enabled === false,
                    })}
                    className={`p-2 rounded-xl text-xs font-bold transition-all ${
                      catalogConfig?.categoryMarquee?.enabled !== false ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    }`}
                    title={catalogConfig?.categoryMarquee?.enabled !== false ? "Desactivar carrusel" : "Activar carrusel"}
                  >
                    {catalogConfig?.categoryMarquee?.enabled !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedSectionId(expandedSectionId === 'cat-marquee' ? null : 'cat-marquee')}
                    className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <span>{expandedSectionId === 'cat-marquee' ? "Cerrar" : "Dispositivos"}</span>
                  </button>
                </div>
              </div>

              {expandedSectionId === 'cat-marquee' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200/80 rounded-xl text-emerald-950 text-xs">
                    <p className="font-bold flex items-center gap-1.5">
                      <span>⚡ Elemento Complejo Ineditable</span>
                      <span className="text-[10px] font-normal text-emerald-800">· Código Desacoplado</span>
                    </p>
                    <p className="text-[11px] text-emerald-800/90 mt-0.5 leading-relaxed">
                      Este módulo interactivo está programado con inercia continua a 60 FPS. Sus estilos internos no son alterables manualmente para garantizar su rendimiento y su proporción 1:1.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-700 block">
                      Visibilidad Independiente por Dispositivo:
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { key: "desktop", label: "Escritorio (PC)", icon: Monitor, visible: catalogConfig?.categoryMarquee?.visibility?.desktop !== false },
                        { key: "tablet", label: "Tablet", icon: Tablet, visible: catalogConfig?.categoryMarquee?.visibility?.tablet !== false },
                        { key: "mobile", label: "Móvil", icon: Smartphone, visible: catalogConfig?.categoryMarquee?.visibility?.mobile !== false },
                      ].map((dev) => {
                        const DevIcon = dev.icon;
                        return (
                          <button
                            key={dev.key}
                            type="button"
                            onClick={() => {
                              const cur = catalogConfig?.categoryMarquee?.visibility || { desktop: true, tablet: true, mobile: true };
                              handleUpdateCatalogField("categoryMarquee", {
                                ...(catalogConfig?.categoryMarquee || {}),
                                visibility: { ...cur, [dev.key]: !dev.visible },
                              });
                            }}
                            className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                              dev.visible
                                ? "bg-white border-emerald-500 text-emerald-950 shadow-2xs ring-1 ring-emerald-500"
                                : "bg-gray-100 border-gray-200 text-gray-400"
                            }`}
                          >
                            <DevIcon className={`w-4 h-4 ${dev.visible ? "text-emerald-600" : "text-gray-400"}`} />
                            <span className="text-[11px] font-bold">{dev.label}</span>
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-semibold ${
                              dev.visible ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-500"
                            }`}>
                              {dev.visible ? "Activo" : "Oculto"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      Listo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 2: BANNER PROMOCIONAL */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'cat-banner' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Banner Promocional Superior
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold shrink-0 ${
                        catalogConfig?.banner?.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {catalogConfig?.banner?.enabled ? 'ACTIVO' : 'INACTIVO'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {catalogConfig?.banner?.text || "Anuncio promocional destacado sobre los productos"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="w-4 h-4 rounded-full border border-gray-300 shadow-2xs shrink-0"
                    style={{ backgroundColor: catalogConfig?.banner?.bgColor || catalogConfig?.banner?.backgroundColor || "#0f172a" }}
                    title="Color actual del banner"
                  />
                  <button
                    type="button"
                    onClick={() => handleUpdateCatalogBanner("enabled", !catalogConfig?.banner?.enabled)}
                    className={`p-2 rounded-xl text-xs font-bold transition-all ${
                      catalogConfig?.banner?.enabled ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    }`}
                    title={catalogConfig?.banner?.enabled ? "Ocultar banner" : "Mostrar banner"}
                  >
                    {catalogConfig?.banner?.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedSectionId(expandedSectionId === 'cat-banner' ? null : 'cat-banner')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      expandedSectionId === 'cat-banner'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{expandedSectionId === 'cat-banner' ? "Cerrar" : "Editar"}</span>
                  </button>
                </div>
              </div>

              {expandedSectionId === 'cat-banner' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">Texto del anuncio promocional:</label>
                    <input
                      type="text"
                      value={catalogConfig?.banner?.text || ""}
                      onChange={(e) => handleUpdateCatalogBanner("text", e.target.value)}
                      placeholder="Ej: 🔥 15% de descuento en pedidos superiores a 60 € con el código BIENVENIDA15"
                      className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <SimpleColorPicker
                      label="Color de Fondo del Banner:"
                      value={catalogConfig?.banner?.bgColor || catalogConfig?.banner?.backgroundColor || "#0f172a"}
                      onChange={(hex) => handleUpdateCatalogBanner("bgColor", hex)}
                      palette={designTokens.palette}
                      defaultColor="#0f172a"
                    />
                    <SimpleColorPicker
                      label="Color del Texto del Banner:"
                      value={catalogConfig?.banner?.textColor || catalogConfig?.banner?.color || "#ffffff"}
                      onChange={(hex) => handleUpdateCatalogBanner("textColor", hex)}
                      palette={designTokens.palette}
                      defaultColor="#ffffff"
                    />
                  </div>

                  {/* Vista previa en vivo del banner */}
                  <div className="p-3 rounded-xl border border-dashed border-gray-200 bg-white space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Vista previa inmediata del anuncio:</span>
                    <div
                      style={{
                        backgroundColor: catalogConfig?.banner?.bgColor || catalogConfig?.banner?.backgroundColor || "#0f172a",
                        color: catalogConfig?.banner?.textColor || catalogConfig?.banner?.color || "#ffffff"
                      }}
                      className="w-full py-2 px-3 text-center text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{catalogConfig?.banner?.text || ""}</span>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 3: DISTRIBUCIÓN Y COLUMNAS */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'cat-layout' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Distribución en Cuadrícula (Columnas)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                        📐 DISEÑO
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {previewViewport === "mobile"
                        ? `${catalogConfig?.layout?.columnsMobile || 2} columnas en móvil`
                        : `${catalogConfig?.layout?.columnsDesktop || 4} columnas en PC`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'cat-layout' ? null : 'cat-layout')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'cat-layout'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'cat-layout' ? "Cerrar" : "Editar"}</span>
                </button>
              </div>

              {expandedSectionId === 'cat-layout' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  {/* Selector rápido de dispositivo para configurar columnas */}
                  <div>
                    <label className="text-[11px] font-semibold text-gray-500 block mb-1">Dispositivo a configurar:</label>
                    <div className="flex items-center gap-1.5 bg-gray-200/80 p-1 rounded-xl w-fit">
                      <button
                        type="button"
                        onClick={() => setPreviewViewport("desktop")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                          previewViewport === "desktop" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Ordenador</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewViewport("mobile")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                          previewViewport === "mobile" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Móvil</span>
                      </button>
                    </div>
                  </div>

                  {previewViewport === "desktop" && (
                    <div className="space-y-1.5 animate-in fade-in-50 duration-150">
                      <label className="text-xs font-semibold text-gray-700 block">Columnas en Ordenador:</label>
                      <div className="flex gap-2">
                        {[2, 3, 4, 5].map((cols) => (
                          <button
                            key={cols}
                            type="button"
                            onClick={() => handleUpdateCatalogLayout("columnsDesktop", cols)}
                            className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                              (catalogConfig?.layout?.columnsDesktop || 4) === cols
                                ? 'bg-black text-white border-black shadow-xs'
                                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                            }`}
                          >
                            {cols} Columnas
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {previewViewport === "mobile" && (
                    <div className="space-y-1.5 animate-in fade-in-50 duration-150">
                      <label className="text-xs font-semibold text-gray-700 block">Columnas en Móvil:</label>
                      <div className="flex gap-2">
                        {[1, 2].map((cols) => (
                          <button
                            key={cols}
                            type="button"
                            onClick={() => handleUpdateCatalogLayout("columnsMobile", cols)}
                            className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                              (catalogConfig?.layout?.columnsMobile || 2) === cols
                                ? 'bg-black text-white border-black shadow-xs'
                                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                            }`}
                          >
                            {cols} {cols === 1 ? 'Columna (Grande)' : 'Columnas (Compacto)'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1.5">Espaciado entre Prendas:</label>
                    <div className="flex gap-2">
                      {[
                        { id: 'compact', label: 'Compacto' },
                        { id: 'normal', label: 'Estándar' },
                        { id: 'relaxed', label: 'Relajado' }
                      ].map((gap) => (
                        <button
                          key={gap.id}
                          type="button"
                          onClick={() => handleUpdateCatalogLayout("gap", gap.id)}
                          className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                            (catalogConfig?.layout?.gap || 'normal') === gap.id
                              ? 'bg-black text-white border-black shadow-xs'
                              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                          }`}
                        >
                          {gap.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 4: FILTROS Y OPCIONES */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'cat-filters' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    4
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Filtros y Buscador de Productos
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                        🔍 NAVEGACIÓN
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      Buscador de texto, filtros por categoría, tallas y ordenación
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'cat-filters' ? null : 'cat-filters')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'cat-filters'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'cat-filters' ? "Cerrar" : "Editar"}</span>
                </button>
              </div>

              {expandedSectionId === 'cat-filters' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-3 animate-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between p-3 bg-white rounded-xl border">
                    <div>
                      <span className="text-xs font-semibold text-gray-900 block">Mostrar buscador de productos</span>
                      <span className="text-[11px] text-gray-500">Permite buscar prendas por nombre y descripción</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={catalogConfig?.filters?.showSearch !== false}
                      onChange={(e) => handleUpdateCatalogFilters("showSearch", e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 bg-white rounded-xl border">
                    <div>
                      <span className="text-xs font-semibold text-gray-900 block">Mostrar botones de categorías</span>
                      <span className="text-[11px] text-gray-500">Píldoras de filtrado rápido (Mujer, Hombre, etc.)</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={catalogConfig?.filters?.showCategories !== false}
                      onChange={(e) => handleUpdateCatalogFilters("showCategories", e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                    />
                  </div>

                  {/* Posición de filtros */}
                  <div className="space-y-1.5 pt-1">
                    <label className="text-xs font-semibold text-gray-700 block">Posición de los Filtros en Ordenador:</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateCatalogLayout("filtersPosition", "sidebar")}
                        className={`p-3 text-left rounded-xl border transition-all ${
                          (catalogConfig?.layout?.filtersPosition || "sidebar") === "sidebar"
                            ? "bg-black text-white border-black shadow-xs"
                            : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <p className="text-xs font-bold">Barra Lateral (Sidebar)</p>
                        <p className="text-[10px] opacity-80 mt-0.5">A la izquierda de los productos</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateCatalogLayout("filtersPosition", "top")}
                        className={`p-3 text-left rounded-xl border transition-all ${
                          catalogConfig?.layout?.filtersPosition === "top"
                            ? "bg-black text-white border-black shadow-xs"
                            : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <p className="text-xs font-bold">Barra Superior (Top)</p>
                        <p className="text-[10px] opacity-80 mt-0.5">Encima de la cuadrícula</p>
                      </button>
                    </div>
                  </div>

                  {/* Colores de los botones de categorías y filtros */}
                  <div className="pt-2 border-t border-gray-200 space-y-2">
                    <label className="text-xs font-semibold text-gray-700 block">Colores de los Botones de Categorías:</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <SimpleColorPicker
                        label="Fondo del botón seleccionado:"
                        value={catalogConfig?.filters?.buttonActiveBgColor || ""}
                        onChange={(hex) => handleUpdateCatalogFilters("buttonActiveBgColor", hex)}
                        palette={designTokens.palette}
                      />
                      <SimpleColorPicker
                        label="Texto del botón seleccionado:"
                        value={catalogConfig?.filters?.buttonActiveTextColor || ""}
                        onChange={(hex) => handleUpdateCatalogFilters("buttonActiveTextColor", hex)}
                        palette={designTokens.palette}
                      />
                      <SimpleColorPicker
                        label="Fondo de botones inactivos:"
                        value={catalogConfig?.filters?.buttonBgColor || ""}
                        onChange={(hex) => handleUpdateCatalogFilters("buttonBgColor", hex)}
                        palette={designTokens.palette}
                      />
                      <SimpleColorPicker
                        label="Texto de botones inactivos:"
                        value={catalogConfig?.filters?.buttonTextColor || ""}
                        onChange={(hex) => handleUpdateCatalogFilters("buttonTextColor", hex)}
                        palette={designTokens.palette}
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 5: TARJETAS DE PRODUCTO */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'cat-cards' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    5
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Silueta y Estilo de Tarjetas de Producto
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 shrink-0">
                        ✨ ESTILO
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      Forma, bisel, botón de compra rápida, insignias y valoraciones
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="w-4 h-4 rounded-full border border-gray-300 shadow-2xs shrink-0"
                    style={{ backgroundColor: catalogConfig?.cards?.buttonBgColor || "#0A1128" }}
                    title="Color actual del botón (+)"
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedSectionId(expandedSectionId === 'cat-cards' ? null : 'cat-cards')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                      expandedSectionId === 'cat-cards'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{expandedSectionId === 'cat-cards' ? "Cerrar" : "Editar"}</span>
                  </button>
                </div>
              </div>

              {expandedSectionId === 'cat-cards' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  {/* Forma de la tarjeta */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1.5">Silueta / Forma de las Tarjetas:</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "cuadrado_redondeado", label: "Redondeado", desc: "Esquinas suaves" },
                        { id: "cuadrado_esquinas", label: "Recto / Esquinas", desc: "Corte recto puro" },
                        { id: "redondo", label: "Píldora / Curvo", desc: "Bordes muy redondeados" }
                      ].map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => handleUpdateCatalogCards("shape", sh.id)}
                          className={`p-3 text-left rounded-xl border transition-all ${
                            (catalogConfig?.cards?.shape || "cuadrado_redondeado") === sh.id
                              ? "bg-black text-white border-black shadow-xs"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          <p className="text-xs font-bold">{sh.label}</p>
                          <p className="text-[10px] opacity-75 mt-0.5">{sh.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Estilo visual */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1.5">Acabado Visual de Tarjeta:</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { id: "double_bezel", label: "Bisel de Lujo", desc: "Efecto premium" },
                        { id: "default", label: "Predeterminado", desc: "Sutil sombra" },
                        { id: "flat", label: "Plano (Flat)", desc: "Minimalista" },
                        { id: "bordered", label: "Borde Fino", desc: "Contorno nítido" }
                      ].map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => handleUpdateCatalogCards("style", st.id)}
                          className={`p-2.5 text-left rounded-xl border transition-all ${
                            (catalogConfig?.cards?.style || "double_bezel") === st.id
                              ? "bg-black text-white border-black shadow-xs"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          <p className="text-xs font-bold">{st.label}</p>
                          <p className="text-[10px] opacity-75 mt-0.5">{st.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interruptores de elementos de la tarjeta */}
                  <div className="space-y-2 pt-2 border-t border-gray-200">
                    <label className="text-xs font-semibold text-gray-700 block">Elementos Visibles en cada Tarjeta:</label>
                    
                    <div className="flex items-center justify-between p-3 bg-white rounded-xl border">
                      <div>
                        <span className="text-xs font-semibold text-gray-900 block">Botón de compra rápida (+)</span>
                        <span className="text-[11px] text-gray-500">Permite añadir tallas al carrito sin salir de la lista</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={catalogConfig?.cards?.showQuickAdd !== false}
                        onChange={(e) => handleUpdateCatalogCards("showQuickAdd", e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 bg-white rounded-xl border">
                      <div>
                        <span className="text-xs font-semibold text-gray-900 block">Estrellas de valoración</span>
                        <span className="text-[11px] text-gray-500">Muestra la puntuación media de los clientes</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={catalogConfig?.cards?.showRating !== false}
                        onChange={(e) => handleUpdateCatalogCards("showRating", e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 bg-white rounded-xl border">
                      <div>
                        <span className="text-xs font-semibold text-gray-900 block">Insignia destacada (Badge)</span>
                        <span className="text-[11px] text-gray-500">Etiquetas como NUEVO, OFERTA, TOP VENTAS</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={catalogConfig?.cards?.showBadge !== false}
                        onChange={(e) => handleUpdateCatalogCards("showBadge", e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 bg-white rounded-xl border">
                      <div>
                        <span className="text-xs font-semibold text-gray-900 block">Píldora de categoría</span>
                        <span className="text-[11px] text-gray-500">Muestra el nombre de la categoría sobre la foto</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={catalogConfig?.cards?.showCategoryPill !== false}
                        onChange={(e) => handleUpdateCatalogCards("showCategoryPill", e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Colores personalizados del botón rápido */}
                  <div className="pt-2 border-t border-gray-200 space-y-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-gray-700 block">Texto del Botón de Compra Rápida (+):</label>
                      <input
                        type="text"
                        value={catalogConfig?.cards?.buttonText || ""}
                        onChange={(e) => handleUpdateCatalogCards("buttonText", e.target.value)}
                        placeholder="Ej: Añadir, Comprar, Lo quiero (por defecto: Añadir)"
                        className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-2">Color Personalizado del Botón Rápido (+):</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <SimpleColorPicker
                          label="Fondo del botón:"
                          value={catalogConfig?.cards?.buttonBgColor || ""}
                          onChange={(hex) => handleUpdateCatalogCards("buttonBgColor", hex)}
                          palette={designTokens.palette}
                          defaultColor="#0A1128"
                        />
                        <SimpleColorPicker
                          label="Icono / Texto del botón:"
                          value={catalogConfig?.cards?.buttonTextColor || ""}
                          onChange={(hex) => handleUpdateCatalogCards("buttonTextColor", hex)}
                          palette={designTokens.palette}
                          defaultColor="#ffffff"
                        />
                      </div>
                    </div>

                    {/* Vista previa en vivo del botón rápido */}
                    <div className="p-3 rounded-xl border border-dashed border-gray-200 bg-white space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Vista previa inmediata del botón (+):</span>
                      <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <div>
                          <span className="text-xs font-bold text-gray-900 block">Hoodie Core Oversize</span>
                          <span className="text-[11px] text-gray-500 font-mono">65,00 €</span>
                        </div>
                        <button
                          type="button"
                          style={{
                            backgroundColor: catalogConfig?.cards?.buttonBgColor || "#0A1128",
                            color: catalogConfig?.cards?.buttonTextColor || (isDarkColor(catalogConfig?.cards?.buttonBgColor || "#0A1128") ? "#ffffff" : "#0A1128")
                          }}
                          className={`px-3 py-1.5 ${
                            (catalogConfig?.cards?.shape === "cuadrado_esquinas" || catalogConfig?.cards?.shape === "square")
                              ? "rounded-none"
                              : (catalogConfig?.cards?.shape === "redondo" || catalogConfig?.cards?.shape === "round")
                              ? "rounded-full"
                              : "rounded-lg"
                          } text-xs font-bold shadow-xs transition-colors pointer-events-none flex items-center gap-1.5`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{catalogConfig?.cards?.buttonText || "Añadir"}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= VISTA MARCAS FÁCIL ================= */}
        {activePageMode === "brands" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                  <span>Página de Marcas (Apartado Independiente)</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FF5E00]/15 text-[#FF5E00] border border-[#FF5E00]/30">
                    /marcas
                  </span>
                </h2>
                <p className="text-xs text-gray-500">
                  Personaliza los textos, carrusel continuo a 60 FPS, filtros y los fondos de las 7 marcas oficiales.
                </p>
              </div>

              <a
                href="/marcas"
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs self-start sm:self-auto"
              >
                <ExternalLink className="w-3.5 h-3.5 text-gray-500" />
                <span>Ver página en vivo</span>
              </a>
            </div>

            {/* MÓDULO 1: CABECERA Y TÍTULOS */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'brands-header' ? 'border-[#FF5E00] ring-2 ring-[#FF5E00]/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-orange-50 text-[#FF5E00] border border-orange-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        {brandsConfig?.title || "MARCAS DEPORTIVAS Y STREETWEAR"}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-orange-100 text-[#FF5E00] border border-orange-200 shrink-0">
                        🏷️ CABECERA Y MANIFIESTO
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {brandsConfig?.subtitle || "Título principal, subtítulo explicativo y distintivo superior"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'brands-header' ? null : 'brands-header')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'brands-header'
                      ? 'bg-[#FF5E00] text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'brands-header' ? "Cerrar" : "Editar textos"}</span>
                </button>
              </div>

              {expandedSectionId === 'brands-header' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">Distintivo superior (Badge):</label>
                    <input
                      type="text"
                      value={brandsConfig?.badge ?? (showFootprint ? "7 TITANES GLOBALES // PURO RESET · BY NOXA" : "7 TITANES GLOBALES // PURO RESET")}
                      onChange={(e) => handleUpdateBrandsField("badge", e.target.value)}
                      placeholder={showFootprint ? "7 TITANES GLOBALES // PURO RESET · BY NOXA" : "7 TITANES GLOBALES // PURO RESET"}
                      className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-[#FF5E00]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">Título principal de Marcas:</label>
                    <input
                      type="text"
                      value={brandsConfig?.title ?? "MARCAS DEPORTIVAS Y STREETWEAR"}
                      onChange={(e) => handleUpdateBrandsField("title", e.target.value)}
                      placeholder="MARCAS DEPORTIVAS Y STREETWEAR"
                      className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-[#FF5E00]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-700 block">Subtítulo o Manifiesto explicativo:</label>
                    <textarea
                      rows={3}
                      value={brandsConfig?.subtitle ?? "Las 7 marcas más reconocibles y codiciadas a nivel mundial, ideales para entrenar y para el día a día. Selecciona una firma para explorar sus prendas curadas y piezas de archivo en PURO RESET."}
                      onChange={(e) => handleUpdateBrandsField("subtitle", e.target.value)}
                      placeholder="Describe la selección de marcas y su relevancia para la tienda..."
                      className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-800 leading-relaxed focus:ring-2 focus:ring-[#FF5E00]"
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 2: CARRUSEL INFINITO (MARQUEE) */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'brands-marquee' ? 'border-[#FF5E00] ring-2 ring-[#FF5E00]/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Carrusel Infinito de Firmas
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold shrink-0 ${
                        brandsConfig?.showMarquee !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {brandsConfig?.showMarquee !== false ? '⚡ ACTIVO' : 'OCULTO'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      Rotación continua ultra fluida a 60 FPS con los logotipos de las marcas
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'brands-marquee' ? null : 'brands-marquee')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'brands-marquee'
                      ? 'bg-[#FF5E00] text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'brands-marquee' ? "Cerrar" : "Configurar"}</span>
                </button>
              </div>

              {expandedSectionId === 'brands-marquee' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between p-3.5 bg-white rounded-xl border border-gray-200 shadow-2xs">
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Mostrar carrusel continuo</span>
                      <span className="text-[11px] text-gray-500">Muestra la cinta móvil de firmas en la parte superior del apartado de Marcas</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={brandsConfig?.showMarquee !== false}
                        onChange={(e) => handleUpdateBrandsField("showMarquee", e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#FF5E00]"></div>
                    </label>
                  </div>

                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                    <p className="font-semibold mb-1">Firmas en rotación y Colores Personalizados:</p>
                    <p className="text-[11px] text-amber-800">
                      Personaliza para cada una de las 7 firmas el color en reposo (por defecto gris menos NOXA), el tono del resplandor neón y su logotipo:
                    </p>
                  </div>

                  {/* Lista de las marcas en el carrusel */}
                  <div className="space-y-3.5 pt-2">
                    {editorBrands.map((brand) => {
                      const brandOv = brandsConfig?.brandColors?.[brand.slug] || brandsConfig?.brandColors?.[brand.id] || {};
                      const restColor = brandOv.carouselColor || brand.carouselColor || (brand.slug === "noxa" ? "#FF5E00" : "#9ca3af");
                      const glowColor = brandOv.glowColor || brand.glowColor || "#FF5E00";
                      const customLogo = brandOv.logoCarrusel !== undefined ? brandOv.logoCarrusel : (brand.logoCarrusel || "");
                      const isTestingHover = testMarqueeGlowSlug === brand.slug;

                      return (
                        <div
                          key={brand.slug}
                          className="p-3.5 bg-white rounded-xl border border-gray-200 shadow-2xs space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <div
                                className="w-10 h-8 rounded-lg bg-neutral-900 flex items-center justify-center p-1 relative overflow-hidden transition-all duration-300"
                                style={{
                                  boxShadow: isTestingHover ? `0 0 12px ${glowColor}` : "none",
                                }}
                              >
                                <BrandLogo
                                    slug={brand.slug}
                                    name={brand.name}
                                    logoCarrusel={customLogo}
                                    className="max-h-full max-w-full object-contain"
                                    colorMode="currentColor"
                                    color={isTestingHover ? glowColor : restColor}
                                    style={{ color: isTestingHover ? glowColor : restColor }}
                                  />
                              </div>
                              <div>
                                <h4 className="text-xs font-bold text-gray-900">{brand.name}</h4>
                                <span className="text-[10px] text-gray-500 font-mono">/{brand.slug}</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onMouseEnter={() => setTestMarqueeGlowSlug(brand.slug)}
                              onMouseLeave={() => setTestMarqueeGlowSlug(null)}
                              onClick={() => setTestMarqueeGlowSlug(testMarqueeGlowSlug === brand.slug ? null : brand.slug)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 ${
                                isTestingHover
                                  ? "bg-amber-100 text-amber-900 border-amber-300 shadow-xs"
                                  : "bg-gray-50 text-gray-700 hover:bg-gray-100 border-gray-200"
                              }`}
                            >
                              <Sparkles className="w-3 h-3 text-[#FF5E00]" />
                              <span>{isTestingHover ? "Brillando..." : "Probar Brillo"}</span>
                            </button>
                          </div>

                          {/* Color en Reposo */}
                          <div className="space-y-1.5 pt-2 border-t border-gray-100">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-bold text-gray-700 uppercase tracking-wider">
                                Color en Reposo:
                              </label>
                              <span className="text-[10px] font-mono text-gray-500">{restColor}</span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {PRESET_CAROUSEL_COLORS.map((c) => (
                                <button
                                  key={c.hex}
                                  type="button"
                                  onClick={() => handleUpdateBrandsConfigMarqueeColor(brand.slug, "carouselColor", c.hex)}
                                  title={c.label}
                                  className={`w-5 h-5 rounded-full border-2 transition-transform ${
                                    restColor.toLowerCase() === c.hex.toLowerCase()
                                      ? "scale-115 border-black shadow-xs"
                                      : "border-gray-300 hover:scale-105"
                                  }`}
                                  style={{ backgroundColor: c.hex }}
                                />
                              ))}
                              <input
                                type="color"
                                value={restColor.startsWith("#") ? restColor : "#9ca3af"}
                                onChange={(e) => handleUpdateBrandsConfigMarqueeColor(brand.slug, "carouselColor", e.target.value)}
                                className="w-6 h-6 rounded-md border border-gray-300 p-0.5 cursor-pointer"
                                title="Color personalizado"
                              />
                            </div>
                          </div>

                          {/* Tono de Brillo Neón */}
                          <div className="space-y-1.5 pt-2 border-t border-gray-100">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1 text-[#FF5E00]">
                                <Sparkles className="w-3 h-3" />
                                <span>Tono de Brillo al Tocar / Hover:</span>
                              </label>
                              <span className="text-[10px] font-mono font-bold text-gray-700">{glowColor}</span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {PRESET_GLOW_COLORS.map((c) => (
                                <button
                                  key={c.hex}
                                  type="button"
                                  onClick={() => handleUpdateBrandsConfigMarqueeColor(brand.slug, "glowColor", c.hex)}
                                  title={c.label}
                                  className={`w-5 h-5 rounded-full border-2 transition-all ${
                                    glowColor.toLowerCase() === c.hex.toLowerCase()
                                      ? "scale-115 border-black ring-2 ring-[#FF5E00]/40"
                                      : "border-gray-300 hover:scale-105"
                                  }`}
                                  style={{ 
                                    backgroundColor: c.hex,
                                    boxShadow: `0 0 6px ${c.hex}50`
                                  }}
                                />
                              ))}
                              <input
                                type="color"
                                value={glowColor.startsWith("#") ? glowColor : "#FF5E00"}
                                onChange={(e) => handleUpdateBrandsConfigMarqueeColor(brand.slug, "glowColor", e.target.value)}
                                className="w-6 h-6 rounded-md border border-gray-300 p-0.5 cursor-pointer"
                                title="Color personalizado de brillo"
                              />
                            </div>
                          </div>

                          {/* Logocarrusel */}
                          <div className="space-y-1.5 pt-2 border-t border-gray-100">
                            <label className="text-[10px] font-bold text-gray-700 block uppercase tracking-wider">
                              Logocarrusel (Opcional - Imagen del Logo):
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="url"
                                placeholder="https://... o sube archivo"
                                value={customLogo}
                                onChange={(e) => handleUpdateBrandsConfigMarqueeColor(brand.slug, "logoCarrusel", e.target.value)}
                                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 font-mono text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#FF5E00] bg-gray-50 focus:bg-white"
                              />
                              <label 
                                className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 cursor-pointer text-neutral-800 transition-colors shrink-0" 
                                title="Subir logotipo de la firma"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const opt = await optimizeImage(file, { maxWidth: 600, maxHeight: 300, quality: 0.9, folder: "brands", user });
                                      handleUpdateBrandsConfigMarqueeColor(brand.slug, "logoCarrusel", opt.url || opt.dataUrl);
                                      toast.success(`Logocarrusel de ${brand.name} actualizado`);
                                    } catch (err) {
                                      toast.error("Error al procesar el logotipo");
                                    }
                                  }}
                                />
                              </label>
                              {customLogo && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateBrandsConfigMarqueeColor(brand.slug, "logoCarrusel", "")}
                                  className="text-[10px] text-red-500 hover:text-red-700 px-2 py-1 rounded bg-red-50 border border-red-200 font-semibold shrink-0"
                                >
                                  Quitar
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 3: BUSCADOR Y FILTROS RÁPIDOS */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'brands-filters' ? 'border-[#FF5E00] ring-2 ring-[#FF5E00]/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Buscador y Filtros de Exploración
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-purple-100 text-purple-800 border border-purple-200 shrink-0">
                        🔍 HERRAMIENTAS
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      Permite al cliente buscar por nombre o filtrar por etiquetas (Streetwear, Heritage, Tennis, etc.)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'brands-filters' ? null : 'brands-filters')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'brands-filters'
                      ? 'bg-[#FF5E00] text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'brands-filters' ? "Cerrar" : "Configurar"}</span>
                </button>
              </div>

              {expandedSectionId === 'brands-filters' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center justify-between p-3.5 bg-white rounded-xl border border-gray-200 shadow-2xs">
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Buscador en tiempo real</span>
                      <span className="text-[11px] text-gray-500">Barra de texto para encontrar firmas instantáneamente</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={brandsConfig?.showSearch !== false}
                        onChange={(e) => handleUpdateBrandsField("showSearch", e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#FF5E00]"></div>
                    </label>
                  </div>

                  <div className="flex items-center justify-between p-3.5 bg-white rounded-xl border border-gray-200 shadow-2xs">
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Píldoras de filtros rápidos</span>
                      <span className="text-[11px] text-gray-500">Botones de filtrado rápido por categoría y disciplina</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={brandsConfig?.showFilters !== false}
                        onChange={(e) => handleUpdateBrandsField("showFilters", e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#FF5E00]"></div>
                    </label>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedSectionId(null)}
                      className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
                    >
                      Guardar y Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MÓDULO 4: FONDOS HERO DE LAS 7 MARCAS */}
            <div className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
              expandedSectionId === 'brands-backgrounds' ? 'border-[#FF5E00] ring-2 ring-[#FF5E00]/20' : 'border-gray-200 hover:border-gray-300'
            }`}>
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                    4
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 truncate">
                        Fondos e Imágenes de los 7 Titanes
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                        🖼️ 7 MARCAS
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      Personaliza o sube fotos exclusivas para las tarjetas de Nike, Adidas, Lacoste, Puma, Converse, Under Armour y Noxa
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSectionId(expandedSectionId === 'brands-backgrounds' ? null : 'brands-backgrounds')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                    expandedSectionId === 'brands-backgrounds'
                      ? 'bg-[#FF5E00] text-white shadow-2xs'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{expandedSectionId === 'brands-backgrounds' ? "Cerrar" : "Personalizar Fondos"}</span>
                </button>
              </div>

              {expandedSectionId === 'brands-backgrounds' && (
                <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-3 animate-in slide-in-from-top-2 duration-150">
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Las fotos de fondo, logotipos, destellos, información y orden de las marcas se gestionan exclusivamente desde la sección oficial de Marcas del panel de administración.
                  </p>
                  <a
                    href="/admin/brands"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-colors"
                  >
                    <span>Ir a /admin/brands</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= VISTA SOBRE NOSOTROS FÁCIL ================= */}
        {activePageMode === "about" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2">
              <div>
                <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  Bloques de la Página Sobre Nosotros ({(aboutData?.sections || []).length})
                </h2>
                <p className="text-xs text-gray-500">
                  Edita la historia de tu marca y cada tarjeta de los bloques Bento Grid.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddAboutBento}
                className="px-4 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-all flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir Bloque Bento</span>
              </button>
            </div>

            {/* LISTADO DE SECCIONES DE SOBRE NOSOTROS */}
            {(aboutData?.sections || []).map((sec, bIdx) => {
              const isExpanded = expandedSectionId === sec.id;
              const isHidden = sec.enabled === false;
              const isBento = sec.type === SECTION_TYPES.BENTO_GRID || sec.type === "bento_grid";
              const cards = sec.cards || [];
              const data = isBento ? null : getSectionData(sec);

              return (
                <div
                  key={sec.id}
                  className={`bg-white rounded-2xl border transition-all shadow-xs overflow-hidden ${
                    isExpanded ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-gray-200 hover:border-gray-300'
                  } ${isHidden ? 'opacity-60 bg-gray-50/80' : ''}`}
                >
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                        {bIdx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-gray-900 truncate">
                            {isBento ? (sec.title || sec.name || `Bento Grid ${bIdx + 1}`) : (data?.title || sec.name || sec.type)}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-blue-100 text-blue-800 border border-blue-200 shrink-0">
                            {isBento ? `📑 BENTO GRID (${cards.length} TARJETAS)` : `🧱 SECCIÓN: ${sec.type?.toUpperCase()}`}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 truncate mt-0.5">
                          {isBento ? (sec.subtitle || "Filosofía, diseño y ventajas explicadas en tarjetas") : (data?.subtitle || "Bloque de contenido personalizable")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0">
                      {/* Subir / Bajar */}
                      <button
                        type="button"
                        disabled={bIdx === 0}
                        onClick={() => handleMoveSection(bIdx, -1)}
                        className="p-1.5 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg disabled:opacity-30 cursor-pointer"
                        title="Subir bloque"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={bIdx === (aboutData?.sections || []).length - 1}
                        onClick={() => handleMoveSection(bIdx, 1)}
                        className="p-1.5 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg disabled:opacity-30 cursor-pointer"
                        title="Bajar bloque"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>

                      {/* Visibilidad */}
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(sec.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          !isHidden
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                            : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                        }`}
                      >
                        {!isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{!isHidden ? "Visible" : "Oculto"}</span>
                      </button>

                      {/* Editar */}
                      <button
                        type="button"
                        onClick={() => setExpandedSectionId(isExpanded ? null : sec.id)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          isExpanded ? "bg-emerald-600 text-white shadow-2xs" : "bg-gray-100 hover:bg-gray-200 text-gray-800"
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isExpanded ? "Cerrar" : "Editar"}</span>
                      </button>

                      {/* Duplicar / Eliminar */}
                      <button
                        type="button"
                        onClick={() => handleDuplicateSection(sec.id)}
                        className="p-1.5 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg cursor-pointer"
                        title="Duplicar bloque"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSection(sec.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Eliminar bloque"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && isBento && (
                    <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-5 animate-in slide-in-from-top-2 duration-150">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-700 block">Etiqueta superior (Eyebrow Badge):</label>
                        <input
                          type="text"
                          value={sec.eyebrow ?? "Nuestra Historia • De Noxa a Puro Reset"}
                          onChange={(e) => handleUpdateAboutSectionField(sec.id, "eyebrow", e.target.value)}
                          placeholder="Nuestra Historia • De Noxa a Puro Reset"
                          className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      <SvgFieldEditor
                        label="Título de este bloque Bento"
                        text={sec.title || ""}
                        svg={sec.svg || ""}
                        svgHeight={sec.svgHeight || "48px"}
                        svgColorMode={sec.svgColorMode || "original"}
                        placeholder="Resetear armarios sin vaciar bolsillos."
                        onChangeText={(val) => handleUpdateAboutSectionField(sec.id, "title", val)}
                        onChangeSvg={(val) => handleUpdateAboutSectionField(sec.id, "svg", val)}
                        onChangeSvgHeight={(val) => handleUpdateAboutSectionField(sec.id, "svgHeight", val)}
                        onChangeSvgColorMode={(val) => handleUpdateAboutSectionField(sec.id, "svgColorMode", val)}
                      />

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-700 block">Subtítulo o texto explicativo:</label>
                        <textarea
                          rows={2}
                          value={sec.subtitle || ""}
                          onChange={(e) => handleUpdateAboutSectionField(sec.id, "subtitle", e.target.value)}
                          placeholder="Nacimos como el proyecto de una pareja joven con una convicción clara..."
                          className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      {/* TARJETAS DEL BENTO GRID */}
                      <div className="p-4 bg-white rounded-2xl border border-gray-200 space-y-4">
                        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                          <label className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                            <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                            <span>Tarjetas del Bento Grid ({cards.length})</span>
                          </label>
                          <span className="text-[10px] text-gray-400 font-medium">Contenido editable</span>
                        </div>

                        <div className="grid grid-cols-1 gap-3">
                          {cards.map((card, cIdx) => (
                            <div
                              key={cIdx}
                              className="p-3.5 rounded-xl bg-gray-50/80 border border-gray-200 hover:border-gray-300 transition-colors space-y-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-gray-700 flex items-center gap-1.5">
                                  <span className="w-5 h-5 rounded-md bg-white border flex items-center justify-center text-[10px] font-mono font-bold text-emerald-700">
                                    {cIdx + 1}
                                  </span>
                                  <span>{card.title || `Tarjeta ${cIdx + 1}`}</span>
                                </span>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[10px] font-semibold text-gray-500 block">Etiqueta superior (Eyebrow):</label>
                                <input
                                  type="text"
                                  value={card.eyebrow || ""}
                                  onChange={(e) => handleUpdateAboutCard(sec.id, cIdx, "eyebrow", e.target.value)}
                                  placeholder="Ej: 01 • MANIFIESTO LOCAL"
                                  className="w-full p-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-800"
                                />
                              </div>

                              <SvgFieldEditor
                                label="Título de la tarjeta"
                                text={card.title || ""}
                                svg={card.svg || ""}
                                svgHeight={card.svgHeight || "32px"}
                                svgColorMode={card.svgColorMode || "original"}
                                placeholder="Título"
                                onChangeText={(val) => handleUpdateAboutCard(sec.id, cIdx, "title", val)}
                                onChangeSvg={(val) => handleUpdateAboutCard(sec.id, cIdx, "svg", val)}
                                onChangeSvgHeight={(val) => handleUpdateAboutCard(sec.id, cIdx, "svgHeight", val)}
                                onChangeSvgColorMode={(val) => handleUpdateAboutCard(sec.id, cIdx, "svgColorMode", val)}
                              />

                              <div className="space-y-1">
                                <label className="text-[10px] font-semibold text-gray-500 block">Descripción:</label>
                                <textarea
                                  rows={2}
                                  value={card.description || ""}
                                  onChange={(e) => handleUpdateAboutCard(sec.id, cIdx, "description", e.target.value)}
                                  placeholder="Descripción"
                                  className="w-full p-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-700"
                                />
                              </div>

                              {(card.signature !== undefined || card.colSpan === 12 || card.id === "card-philosophy") && (
                                <div className="space-y-1 pt-1 border-t border-gray-100">
                                  <label className="text-[10px] font-semibold text-gray-500 block">Firma del Equipo:</label>
                                  <input
                                    type="text"
                                    value={card.signature ?? "El equipo de YOU GOT THIS."}
                                    onChange={(e) => handleUpdateAboutCard(sec.id, cIdx, "signature", e.target.value)}
                                    placeholder="El equipo de YOU GOT THIS."
                                    className="w-full p-1.5 bg-white border border-gray-200 rounded-lg text-xs font-serif italic text-gray-900"
                                  />
                                </div>
                              )}

                              {/* Imagen de la tarjeta Bento (subida desde dispositivo con WebP) */}
                              <div className="pt-2 border-t border-gray-100 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <label className="text-[10px] font-semibold text-gray-500">Imagen de la tarjeta (opcional):</label>
                                  {card.image && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateAboutCard(sec.id, cIdx, "image", "")}
                                      className="text-[10px] text-red-500 hover:underline"
                                    >
                                      Quitar foto
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  {card.image && (
                                    <img src={card.image} alt="" className="w-10 h-10 object-cover rounded-lg border shrink-0" />
                                  )}
                                  <label className="cursor-pointer py-1.5 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors">
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>{card.image ? "Cambiar foto" : "Subir foto desde dispositivo"}</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        try {
                                          const opt = await optimizeImage(file, { maxWidth: 800, maxHeight: 800, quality: 0.82, folder: "sections", user });
                                          handleUpdateAboutCard(sec.id, cIdx, "image", opt.url || opt.dataUrl);
                                          toast.success("Foto de tarjeta optimizada a WebP");
                                        } catch (err) {
                                          toast.error("Error al procesar la foto");
                                        }
                                      }}
                                    />
                                  </label>
                                </div>
                              </div>

                              {/* Botón táctil de la tarjeta */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                <div>
                                  <label className="text-[10px] font-semibold text-gray-500 block">Texto del botón (opcional):</label>
                                  <input
                                    type="text"
                                    value={card.button?.text || ""}
                                    onChange={(e) => handleUpdateAboutCard(sec.id, cIdx, "buttonText", e.target.value)}
                                    placeholder="Ej: Explorar"
                                    className="w-full p-1.5 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-900"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-semibold text-gray-500 block">Enlace del botón:</label>
                                  <input
                                    type="text"
                                    value={card.button?.url || ""}
                                    onChange={(e) => handleUpdateAboutCard(sec.id, cIdx, "buttonUrl", e.target.value)}
                                    placeholder="Ej: /categories"
                                    className="w-full p-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setExpandedSectionId(null)}
                          className="px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors cursor-pointer"
                        >
                          Guardar y Cerrar Bloque
                        </button>
                      </div>
                    </div>
                  )}

                  {isExpanded && !isBento && data && (
                    <div className="p-5 sm:p-6 bg-gray-50/70 border-t border-gray-100 space-y-5 animate-in slide-in-from-top-2 duration-150">
                      {/* Eyebrow Badge */}
                      {(data.eyebrow !== undefined || sec.eyebrow !== undefined || sec.badge !== undefined) && (
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-gray-700 block">Etiqueta superior (Eyebrow Badge):</label>
                          <input
                            type="text"
                            value={sec.eyebrow ?? sec.badge ?? data.eyebrow ?? ""}
                            onChange={(e) => handleUpdateSectionField(sec.id, "eyebrow", e.target.value)}
                            placeholder="Ej: NUESTRA HISTORIA"
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      )}

                      {/* Título Principal */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-700 block">Título o frase principal:</label>
                        <textarea
                          rows={2}
                          value={sec.title ?? data.title}
                          onChange={(e) => handleUpdateSectionField(sec.id, "title", e.target.value)}
                          placeholder="Escribe el titular que verán tus clientes"
                          className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 font-semibold focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      {/* Subtítulo */}
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-700 block">Subtítulo o descripción:</label>
                        <textarea
                          rows={4}
                          value={sec.subtitle ?? data.subtitle}
                          onChange={(e) => handleUpdateSectionField(sec.id, "subtitle", e.target.value)}
                          placeholder="Escribe una pequeña descripción o historia para tus clientes"
                          className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      {/* Firma del Equipo (Carta / Sobre Nosotros) */}
                      {(sec.signature !== undefined || data.signature !== undefined || sec.type === "about_letter") && (
                        <div className="space-y-1 pt-1 border-t border-gray-200">
                          <label className="text-xs font-semibold text-gray-700 block">Firma del Equipo:</label>
                          <input
                            type="text"
                            value={sec.signature ?? data.signature ?? "El equipo de YOU GOT THIS."}
                            onChange={(e) => handleUpdateSectionField(sec.id, "signature", e.target.value)}
                            placeholder="El equipo de YOU GOT THIS."
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs font-serif italic text-gray-900 focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      )}

                      {/* Botón */}
                      {(data.buttonText !== "" || data.buttonUrl !== "") && (
                        <div className="p-3.5 bg-white rounded-xl border border-gray-200 space-y-3">
                          <label className="text-xs font-bold text-gray-800 block">Botón de llamada a la acción:</label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] text-gray-500 block mb-1">Texto del Botón:</label>
                              <input
                                type="text"
                                value={data.buttonText}
                                onChange={(e) => handleUpdateSectionField(sec.id, "buttonText", e.target.value)}
                                placeholder="Ej: Ver Colección"
                                className="w-full p-2 bg-gray-50 border rounded-lg text-xs font-semibold text-gray-900"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-gray-500 block mb-1">¿A dónde lleva?:</label>
                              <input
                                type="text"
                                value={data.buttonUrl}
                                onChange={(e) => handleUpdateSectionField(sec.id, "buttonUrl", e.target.value)}
                                placeholder="Ej: /categories"
                                className="w-full p-2 bg-gray-50 border rounded-lg text-xs font-mono text-gray-900"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Fotografía / Imagen (subida desde dispositivo WebP) */}
                      {data.hasImage && (
                        <div className="p-4 bg-white rounded-xl border border-gray-200 space-y-3">
                          <label className="text-xs font-bold text-gray-800 block">Fotografía de este bloque:</label>
                          <div className="flex flex-col sm:flex-row items-center gap-4">
                            {data.imageSrc && (
                              <img
                                src={data.imageSrc}
                                alt="Preview"
                                className="w-28 h-20 object-cover rounded-xl border shadow-xs shrink-0"
                              />
                            )}
                            <div className="flex-1 w-full space-y-1">
                              <label className="text-[11px] text-gray-500 block">Enlace de la imagen (URL):</label>
                              <input
                                type="text"
                                value={data.imageSrc}
                                onChange={(e) => handleUpdateSectionField(sec.id, "imageSrc", e.target.value)}
                                placeholder="https://..."
                                className="w-full p-2 bg-gray-50 border rounded-lg text-xs font-mono text-gray-900"
                              />
                            </div>
                          </div>

                          <div className="pt-2 border-t border-gray-100 flex items-center gap-2">
                            <label className="flex-1 cursor-pointer py-2 px-3 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Subir imagen desde este dispositivo</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onClick={(e) => {
                                  e.target.value = null;
                                }}
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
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
                                      handleUpdateSectionField(sec.id, "imageSrc", finalUrl);
                                      toast.success("Foto guardada correctamente", { id: toastId });
                                    } else {
                                      toast.error("No se pudo procesar la imagen", { id: toastId });
                                    }
                                  } catch (err) {
                                    console.error(err);
                                    toast.error("Error al procesar la imagen", { id: toastId });
                                  }
                                }}
                              />
                            </label>
                            {data.imageSrc && (
                              <button
                                type="button"
                                onClick={() => handleUpdateSectionField(sec.id, "imageSrc", "")}
                                className="py-2 px-3 border border-gray-200 hover:bg-red-50 text-red-500 rounded-xl text-xs font-semibold transition-colors"
                              >
                                Quitar
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedSectionId(null);
                            if (typeof onPublish === "function") {
                              onPublish();
                            } else if (typeof onSaveDraft === "function") {
                              onSaveDraft();
                            }
                          }}
                          className="px-5 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Guardar y Cerrar Bloque</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* BOTÓN AL FONDO PARA AÑADIR SECCIÓN / BENTO GRID */}
            <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="w-full py-4 border-2 border-dashed border-gray-300 hover:border-black rounded-2xl bg-white hover:bg-gray-50 transition-all text-gray-700 flex items-center justify-center gap-2 font-bold text-sm shadow-xs group cursor-pointer"
              >
                <Plus className="w-5 h-5 text-gray-400 group-hover:text-black" />
                <span>Añadir Sección Nueva a Sobre Nosotros</span>
              </button>
              <button
                type="button"
                onClick={handleAddAboutBento}
                className="w-full py-4 border-2 border-dashed border-emerald-300 hover:border-emerald-600 rounded-2xl bg-emerald-50/50 hover:bg-emerald-50 transition-all text-emerald-800 flex items-center justify-center gap-2 font-bold text-sm shadow-xs group cursor-pointer"
              >
                <Sparkles className="w-5 h-5 text-emerald-500 group-hover:text-emerald-700" />
                <span>+ Bloque Bento Grid</span>
              </button>
            </div>
          </div>
        )}

      </div>

      {/* ================= MODAL: AÑADIR NUEVA SECCIÓN (SUPER SENCILLO) ================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
            
            <div className="p-5 sm:p-6 border-b flex items-center justify-between bg-gray-50">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Elige qué tipo de bloque quieres añadir
                </h3>
                <p className="text-xs text-gray-500">
                  Selecciona una plantilla lista y podrás cambiar sus textos al instante.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-full hover:bg-gray-200 text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-2.5 flex-1">
              {PRESET_OPTIONS_EASY.map((opt) => {
                const IconComponent = opt.icon;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => handleAddPreset(opt.type)}
                    className="w-full p-3.5 rounded-2xl border border-gray-200 hover:border-emerald-600 hover:bg-emerald-50/30 transition-all text-left flex items-center justify-between gap-4 group"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-gray-100 group-hover:bg-emerald-600 group-hover:text-white text-gray-700 flex items-center justify-center transition-colors shrink-0">
                        <IconComponent className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-900 group-hover:text-emerald-900">
                            {opt.title}
                          </span>
                          <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-gray-100 text-gray-600 group-hover:bg-emerald-100 group-hover:text-emerald-800">
                            {opt.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 group-hover:text-gray-700 mt-0.5">
                          {opt.desc}
                        </p>
                      </div>
                    </div>

                    <span className="text-xs font-bold text-gray-400 group-hover:text-emerald-700 shrink-0">
                      + Añadir
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-end">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-200 transition-colors"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL: VISTA PREVIA COMPLETA ================= */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-slate-100 rounded-3xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-white/20">
            
            <div className="p-4 bg-white border-b flex flex-wrap items-center justify-between gap-3 px-6">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-gray-900">Vista Previa:</span>
                
                {/* Selector de página activa en la vista previa */}
                <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border">
                  <button
                    type="button"
                    onClick={() => setPreviewPageTab("home")}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      currentPreviewTab === "home" ? "bg-white text-black shadow-xs" : "text-gray-500 hover:text-black"
                    }`}
                  >
                    <span>🏠 Inicio (/)</span>
                  </button>
                </div>

                {/* Selector de Dispositivo (Ordenador / Móvil) */}
                <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("desktop")}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      previewViewport === "desktop" ? "bg-white text-black shadow-xs" : "text-gray-500 hover:text-black"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Ordenador</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("mobile")}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      previewViewport === "mobile" ? "bg-white text-black shadow-xs" : "text-gray-500 hover:text-black"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Móvil</span>
                  </button>
                </div>

                {/* Selector de Tema en Previsualizador (Claro / Oscuro) */}
                <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border">
                  <button
                    type="button"
                    onClick={() => onTogglePreviewTheme ? onTogglePreviewTheme("light") : null}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      previewTheme === "light" ? "bg-white text-amber-900 shadow-xs font-black" : "text-gray-500 hover:text-black"
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    <span>Claro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePreviewTheme ? onTogglePreviewTheme("dark") : null}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      previewTheme === "dark" ? "bg-neutral-900 text-white shadow-xs font-black" : "text-gray-500 hover:text-black"
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Oscuro</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowPreviewModal(false);
                  setPreviewPageTab(null);
                }}
                className="p-1.5 rounded-full hover:bg-gray-200 text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              data-lenis-prevent="true"
              className="flex-1 overflow-y-auto overscroll-y-contain p-4 flex flex-col items-center justify-start bg-slate-200/90"
            >
              {previewViewport === "desktop" ? (
                <RealisticLaptop
                  previewTheme={previewTheme}
                  previewLightTone={themeLightTone}
                  previewDarkTone={themeDarkTone}
                >
                  <div className="flex flex-col w-full min-h-full">
                    <EditorStaticHeader
                      viewport="desktop"
                    />
                    {currentPreviewTab === "catalog" ? (
                      <CatalogCanvasPreview
                        catalogConfig={catalogConfig}
                        sharedData={sharedData}
                        viewport={previewViewport}
                        onUpdateCatalog={onUpdateCatalog}
                        selectedSection={expandedSectionId ? expandedSectionId.replace('cat-', '') : 'cards'}
                        onSelectSection={(sec) => setExpandedSectionId(`cat-${sec}`)}
                      />
                    ) : currentPreviewTab === "brands" ? (
                      <BrandsCanvasPreview
                        brandsConfig={brandsConfig}
                        viewport={previewViewport}
                        onUpdateBrands={onUpdateBrands}
                      />
                    ) : currentPreviewTab === "about" ? (
                      <AboutCanvasPreview
                        aboutData={aboutData}
                        viewport={previewViewport}
                        sharedData={sharedData}
                        selectedId={expandedSectionId}
                        selectedSectionId={expandedSectionId}
                        onSelectSection={(id) => setExpandedSectionId(id)}
                        onSelect={(type, id) => {
                          if (type === "section" && id) setExpandedSectionId(id);
                        }}
                        onUpdateAbout={onUpdateAbout}
                        onUpdateSection={(sectionId, updatedFields) => {
                          const newSections = (aboutData?.sections || []).map((sec) =>
                            sec.id === sectionId ? { ...sec, ...updatedFields } : sec
                          );
                          onUpdateAbout?.({
                            ...aboutData,
                            sections: newSections,
                          });
                        }}
                      />
                    ) : (
                      <PageRenderer
                        pageData={currentPage}
                        sharedData={sharedData}
                        mode="live"
                        viewport="desktop"
                      />
                    )}
                    <EditorStaticFooter
                      viewport="desktop"
                    />
                  </div>
                </RealisticLaptop>
              ) : (
                <RealisticPhone
                  previewTheme={previewTheme}
                  previewLightTone={themeLightTone}
                  previewDarkTone={themeDarkTone}
                >
                  <div className="flex flex-col w-full min-h-full">
                    <EditorStaticHeader
                      viewport="mobile"
                    />
                    {currentPreviewTab === "catalog" ? (
                      <CatalogCanvasPreview
                        catalogConfig={catalogConfig}
                        sharedData={sharedData}
                        viewport={previewViewport}
                        onUpdateCatalog={onUpdateCatalog}
                        selectedSection={expandedSectionId ? expandedSectionId.replace('cat-', '') : 'cards'}
                        onSelectSection={(sec) => setExpandedSectionId(`cat-${sec}`)}
                      />
                    ) : currentPreviewTab === "brands" ? (
                      <BrandsCanvasPreview
                        brandsConfig={brandsConfig}
                        viewport={previewViewport}
                        onUpdateBrands={onUpdateBrands}
                      />
                    ) : currentPreviewTab === "about" ? (
                      <AboutCanvasPreview
                        aboutData={aboutData}
                        viewport={previewViewport}
                        sharedData={sharedData}
                        selectedId={expandedSectionId}
                        selectedSectionId={expandedSectionId}
                        onSelectSection={(id) => setExpandedSectionId(id)}
                        onSelect={(type, id) => {
                          if (type === "section" && id) setExpandedSectionId(id);
                        }}
                        onUpdateAbout={onUpdateAbout}
                        onUpdateSection={(sectionId, updatedFields) => {
                          const newSections = (aboutData?.sections || []).map((sec) =>
                            sec.id === sectionId ? { ...sec, ...updatedFields } : sec
                          );
                          onUpdateAbout?.({
                            ...aboutData,
                            sections: newSections,
                          });
                        }}
                      />
                    ) : (
                      <PageRenderer
                        pageData={currentPage}
                        sharedData={sharedData}
                        mode="live"
                        viewport="mobile"
                      />
                    )}
                    <EditorStaticFooter
                      viewport="mobile"
                    />
                  </div>
                </RealisticPhone>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL: AÑADIR O EDITAR MARCA / CATEGORÍA ================= */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  {editingCatItem ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-gray-900">
                    {editingCatItem ? "Editar Marca o Categoría" : "Añadir Nueva Marca o Categoría"}
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    {editingCatItem
                      ? "Modifica el nombre, fotografía/logo o enlace en el carrusel"
                      : "Crea una nueva marca con foto o logo y enlace directo"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddCategoryModal(false);
                  setEditingCatItem(null);
                }}
                className="p-1.5 text-gray-400 hover:text-black rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCategorySubmit} className="space-y-4">
              {/* Nombre */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700 block">
                  Nombre de la marca o categoría:
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => {
                    setNewCatName(e.target.value);
                    if (!editingCatItem && (!newCatSlug || newCatSlug === newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"))) {
                      setNewCatSlug(e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"));
                    }
                  }}
                  placeholder="Ej: Aura Studio, Atelier Nord, Cerámica..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-xl text-xs font-semibold text-gray-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              {/* Slug / Enlace */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700 block">
                  Enlace o ruta de destino:
                </label>
                <div className="flex items-center bg-gray-50 border border-gray-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                  <span className="px-3 text-xs text-gray-400 font-mono bg-gray-100 py-2.5 border-r border-gray-200">
                    /categories/
                  </span>
                  <input
                    type="text"
                    required
                    value={newCatSlug}
                    onChange={(e) => setNewCatSlug(e.target.value)}
                    placeholder="aura-studio"
                    className="w-full p-2.5 bg-transparent text-xs font-mono text-gray-900 focus:outline-none"
                  />
                </div>
                <p className="text-[10px] text-gray-400">
                  Al pulsar la tarjeta en la tienda, el usuario será redirigido a este enlace.
                </p>
              </div>

              {/* Imagen / Logotipo */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-700 block">
                  Logotipo o Fotografía de la marca:
                </label>
                <div className="flex items-center gap-3">
                  {newCatImage ? (
                    <img
                      src={newCatImage}
                      alt="Preview"
                      className="w-14 h-14 rounded-xl object-cover border border-gray-200 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-gray-100 border border-dashed border-gray-300 flex items-center justify-center text-gray-400 shrink-0">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}
                  <input
                    type="text"
                    value={newCatImage}
                    onChange={(e) => setNewCatImage(e.target.value)}
                    placeholder="https://... o elige abajo en 1 clic"
                    className="flex-1 p-2.5 bg-gray-50 border border-gray-300 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>

                {/* Subir foto de categoría desde dispositivo */}
                <div className="pt-2 border-t border-gray-100 flex items-center gap-2">
                  <label className="flex-1 cursor-pointer py-2 px-3 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Subir foto desde este dispositivo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const opt = await optimizeImage(file, { maxWidth: 800, maxHeight: 800, quality: 0.82, folder: "categories", user });
                          setNewCatImage(opt.url || opt.dataUrl);
                          toast.success("Foto de categoría optimizada a WebP");
                        } catch (err) {
                          toast.error("Error al procesar la imagen");
                        }
                      }}
                    />
                  </label>
                  {newCatImage && (
                    <button
                      type="button"
                      onClick={() => setNewCatImage("")}
                      className="py-2 px-3 border border-gray-200 hover:bg-gray-100 text-gray-600 rounded-xl text-xs font-semibold transition-colors"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              {/* Checkbox guardar también en el catálogo general */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveToStoreGlobal}
                  onChange={(e) => setSaveToStoreGlobal(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <div className="text-xs">
                  <p className="font-bold text-emerald-950">
                    Sincronizar con el catálogo general de la tienda
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    Guarda los cambios directamente en Firestore para mantener coherente todo el catálogo de productos.
                  </p>
                </div>
              </label>

              {/* Botones de acción */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCategoryModal(false);
                    setEditingCatItem(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreatingCategory || !newCatName.trim()}
                  className="px-5 py-2 rounded-xl bg-black text-white hover:bg-neutral-800 text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                >
                  {isCreatingCategory ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{editingCatItem ? "Guardar Cambios" : "Guardar y Añadir al Carrusel"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Action Dock for Save & Publish (Modo Fácil) */}
      <div className="fixed bottom-5 right-6 z-40 bg-white/95 backdrop-blur-md border border-gray-200/90 shadow-2xl rounded-2xl p-2 px-3 flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <div className="flex items-center gap-1.5 pr-2 border-r border-gray-200 text-xs font-semibold text-gray-500">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          <span className="hidden sm:inline">Modo Fácil</span>
        </div>
        <button
          type="button"
          disabled={isSaving}
          onClick={onSaveDraft}
          title="Guardar Borrador"
          className="p-2 sm:px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 active:scale-95 cursor-pointer shadow-2xs"
        >
          <Save className="w-3.5 h-3.5 text-gray-600" />
          <span className="hidden sm:inline">Guardar Borrador</span>
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onPublish}
          title="Publicar Cambios"
          className="p-2 sm:px-4 py-2 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all disabled:opacity-50 active:scale-95 cursor-pointer shadow-md"
        >
          <UploadCloud className="w-3.5 h-3.5 text-white" />
          <span className="hidden sm:inline">{isSaving ? "Publicando..." : "Publicar Cambios"}</span>
        </button>
      </div>

    </div>
  );
}
