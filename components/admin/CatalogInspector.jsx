"use client";

import { SHAPE_OPTIONS } from "@/lib/builder/shapes";
import { designTokens } from "@/config/designSystem";
import { DEFAULT_CATALOG_CONFIG } from "@/services/catalogSettings";
import { 
  LayoutGrid, 
  Sparkles, 
  SlidersHorizontal, 
  Layers, 
  Type, 
  Eye, 
  Columns, 
  Check,
  RotateCcw,
  Monitor,
  Tablet,
  Smartphone,
  Flame,
  MousePointerClick,
  Palette,
  Zap,
  ShieldCheck
} from "lucide-react";
import toast from "react-hot-toast";
import { isDarkColor, isVeryLightColor, isColorRiskyForThemeSwitch, THEME_SWITCH_WARNING_MESSAGE, LIGHT_THEME_RESTRICTION_MESSAGE } from "@/lib/utils/colorContrast";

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

// Componente selector de color interactivo reutilizable (idéntico al Inspector de portada)
function ColorPickerInput({ label, value, onChange, palette, defaultColor = "#000000", isTextColor }) {
  const isText = isTextColor !== undefined ? isTextColor : Boolean(label && /texto|banner/i.test(label));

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
          value={toValidHex7(value, defaultColor)}
          onChange={(e) => handleApplyColor(e.target.value)}
          className="w-7 h-7 rounded border p-0.5 cursor-pointer bg-white shrink-0"
        />
        <input
          type="text"
          value={value || ""}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={defaultColor}
          className="flex-1 border rounded-md px-2 py-1 text-xs font-mono bg-white uppercase text-gray-800"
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

export default function CatalogInspector({
  catalogConfig,
  onChange = () => {},
  selectedSection = "cards",
  onSelectSection = () => {},
}) {
  const palette = designTokens.palette;

  const layout = catalogConfig?.layout || {};
  const cards = catalogConfig?.cards || {};
  const banner = catalogConfig?.banner || {};

  const updateConfig = (patch) => {
    const nextCfg = {
      ...catalogConfig,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (patch.title !== undefined) {
      nextCfg.header = { ...(nextCfg.header || {}), title: patch.title };
    }
    if (patch.subtitle !== undefined) {
      nextCfg.header = { ...(nextCfg.header || {}), subtitle: patch.subtitle };
    }
    onChange(nextCfg);
  };

  const updateCards = (cardPatch) => {
    updateConfig({
      cards: {
        ...cards,
        ...cardPatch,
      },
    });
  };

  const updateLayout = (layoutPatch) => {
    updateConfig({
      layout: {
        ...layout,
        ...layoutPatch,
      },
    });
  };

  const updateBanner = (bannerPatch) => {
    const patch = { ...bannerPatch };
    if (patch.bgColor !== undefined) patch.backgroundColor = patch.bgColor;
    if (patch.backgroundColor !== undefined) patch.bgColor = patch.backgroundColor;
    if (patch.textColor !== undefined) patch.color = patch.textColor;
    if (patch.color !== undefined) patch.textColor = patch.color;
    updateConfig({
      banner: {
        ...banner,
        ...patch,
      },
    });
  };

  const handleResetSection = () => {
    if (selectedSection === "cards") {
      updateCards(DEFAULT_CATALOG_CONFIG.cards);
      toast.success("Tarjetas restauradas a valores predeterminados");
    } else if (selectedSection === "layout") {
      updateLayout(DEFAULT_CATALOG_CONFIG.layout);
      toast.success("Cuadrícula restaurada a valores predeterminados");
    } else if (selectedSection === "banner") {
      updateBanner(DEFAULT_CATALOG_CONFIG.banner);
      toast.success("Banner restaurado a valores predeterminados");
    } else if (selectedSection === "header") {
      updateConfig({ title: DEFAULT_CATALOG_CONFIG.title, subtitle: DEFAULT_CATALOG_CONFIG.subtitle });
      toast.success("Cabecera restaurada a valores predeterminados");
    }
  };

  const tabs = [
    { id: "category_marquee", label: "Carrusel", icon: Zap },
    { id: "cards", label: "Tarjetas", icon: Sparkles },
    { id: "layout", label: "Columnas", icon: Columns },
    { id: "filters", label: "Filtros", icon: SlidersHorizontal },
    { id: "header", label: "Cabecera", icon: Type },
    { id: "banner", label: "Banner", icon: Flame },
  ];

  const getSectionTitle = () => {
    switch (selectedSection) {
      case "category_marquee": return "Carrusel de Categorías (1:1)";
      case "cards": return "Silueta y Estilo de Tarjetas";
      case "layout": return "Columnas y Cuadrícula";
      case "filters": return "Posición de Filtros y Categorías";
      case "header": return "Cabecera y Títulos del Catálogo";
      case "banner": return "Banner Promocional Superior";
      default: return "Ajustes del Catálogo";
    }
  };

  return (
    <div className="flex flex-col h-full bg-white text-xs text-gray-800 select-none">
      
      {/* 1. Header con estilo idéntico al Inspector de Portada */}
      <div className="p-3 border-b bg-gray-50 flex items-center justify-between shrink-0">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
            SECCIÓN DEL CATÁLOGO
          </span>
          <h3 className="font-bold text-gray-900 text-sm mt-1 truncate max-w-[190px]">
            {getSectionTitle()}
          </h3>
        </div>

        <button
          type="button"
          onClick={handleResetSection}
          title="Restablecer sección a valores predeterminados"
          className="p-1.5 hover:bg-gray-200 text-gray-600 rounded-lg text-xs transition-colors flex items-center gap-1 border border-gray-200 bg-white shadow-2xs"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline text-[10px] font-medium">Restablecer</span>
        </button>
      </div>

      {/* 2. Pestañas de Navegación Rápida entre Secciones del Catálogo */}
      <div className="flex border-b text-[11px] font-semibold bg-gray-50/80 shrink-0 overflow-x-auto scrollbar-none">
        {tabs.map((tab) => {
          const isActive = selectedSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              className={`flex-1 py-2 px-2 text-center border-b-2 transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                isActive
                  ? "border-black text-black bg-white font-bold"
                  : "border-transparent text-gray-500 hover:text-black hover:bg-gray-100/50"
              }`}
            >
              <tab.icon className={`w-3 h-3 ${isActive ? "text-blue-600" : "text-gray-400"}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Contenedor de Ajustes */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">

        {/* ================= SECCIÓN: CARRUSEL DE CATEGORÍAS (COMPLEJO) ================= */}
        {selectedSection === "category_marquee" && (
          <div className="space-y-5 animate-in fade-in-50 duration-150">
            {/* Badge distintivo de elemento complejo */}
            <div className="p-3.5 bg-neutral-950 text-white rounded-xl space-y-2 border border-emerald-500/30 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  <span>BLOQUE COMPLEJO INEDITABLE</span>
                </span>
                <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  catalogConfig?.categoryMarquee?.enabled !== false ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-neutral-800 text-neutral-400"
                }`}>
                  {catalogConfig?.categoryMarquee?.enabled !== false ? "⚡ ACTIVO" : "DESACTIVADO"}
                </span>
              </div>
              <h4 className="font-bold text-white text-sm">
                Carrusel Continuo de Categorías (1:1)
              </h4>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                Componente programado con auto-deslizamiento continuo de izquierda a derecha a 60 FPS, proporción 1:1 exacta (2 categorías en pantalla) y enlaces directos a cada categoría.
              </p>
            </div>

            {/* Conmutador 1: Activar / Desactivar Globalmente */}
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <label className="text-xs font-bold text-gray-900 block">
                    Visibilidad en la Tienda
                  </label>
                  <p className="text-[11px] text-gray-500">
                    Muestra u oculta este carrusel en la cabecera de la sección de categorías.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catalogConfig?.categoryMarquee?.enabled !== false}
                    onChange={(e) => {
                      updateConfig({
                        categoryMarquee: {
                          ...(catalogConfig?.categoryMarquee || {}),
                          enabled: e.target.checked,
                        },
                      });
                      toast.success(e.target.checked ? "Carrusel activado" : "Carrusel desactivado");
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>

            {/* Conmutador 2: Visibilidad Independiente por Dispositivo (Escritorio, Tablet, Móvil) */}
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
              <div className="space-y-0.5">
                <label className="text-xs font-bold text-gray-900 block">
                  Visibilidad por Tipo de Dispositivo
                </label>
                <p className="text-[11px] text-gray-500">
                  Activa o desactiva la previsualización y el renderizado en cada formato de pantalla:
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                {[
                  {
                    key: "desktop",
                    label: "Escritorio",
                    icon: Monitor,
                    visible: catalogConfig?.categoryMarquee?.visibility?.desktop !== false,
                  },
                  {
                    key: "tablet",
                    label: "Tablet",
                    icon: Tablet,
                    visible: catalogConfig?.categoryMarquee?.visibility?.tablet !== false,
                  },
                  {
                    key: "mobile",
                    label: "Móvil",
                    icon: Smartphone,
                    visible: catalogConfig?.categoryMarquee?.visibility?.mobile !== false,
                  },
                ].map((device) => {
                  const DeviceIcon = device.icon;
                  return (
                    <button
                      key={device.key}
                      type="button"
                      onClick={() => {
                        const currentVis = catalogConfig?.categoryMarquee?.visibility || {
                          desktop: true,
                          tablet: true,
                          mobile: true,
                        };
                        const nextVis = {
                          ...currentVis,
                          [device.key]: !device.visible,
                        };
                        updateConfig({
                          categoryMarquee: {
                            ...(catalogConfig?.categoryMarquee || {}),
                            visibility: nextVis,
                          },
                        });
                        toast.success(
                          !device.visible
                            ? `Carrusel activado en ${device.label}`
                            : `Carrusel oculto en ${device.label}`
                        );
                      }}
                      className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition-all text-center cursor-pointer ${
                        device.visible
                          ? "bg-white border-emerald-500 text-emerald-950 ring-1 ring-emerald-500 shadow-2xs"
                          : "bg-gray-100/80 border-gray-200 text-gray-400 hover:bg-gray-100"
                      }`}
                    >
                      <DeviceIcon className={`w-4 h-4 ${device.visible ? "text-emerald-600" : "text-gray-400"}`} />
                      <span className="text-[11px] font-bold">{device.label}</span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-semibold ${
                          device.visible
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-gray-200 text-gray-500"
                        }`}
                      >
                        {device.visible ? "Visible" : "Oculto"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Botón rápido para restaurar en todos */}
              {(catalogConfig?.categoryMarquee?.visibility?.desktop === false ||
                catalogConfig?.categoryMarquee?.visibility?.tablet === false ||
                catalogConfig?.categoryMarquee?.visibility?.mobile === false) && (
                <button
                  type="button"
                  onClick={() => {
                    updateConfig({
                      categoryMarquee: {
                        ...(catalogConfig?.categoryMarquee || {}),
                        visibility: { desktop: true, tablet: true, mobile: true },
                      },
                    });
                    toast.success("Visible en todos los dispositivos");
                  }}
                  className="w-full py-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors border border-emerald-200 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Habilitar en todos los dispositivos</span>
                </button>
              )}
            </div>

            {/* Aviso de protección de arquitectura */}
            <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-2 text-blue-950 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[11px] uppercase tracking-wider text-blue-800">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>Bloque Ineditable • Código Desacoplado</span>
              </div>
              <p className="text-[11px] text-blue-800/90 leading-relaxed">
                Siguiendo el mandato de arquitectura para Elementos Complejos, este módulo opera desacoplado del builder y no expone propiedades internas para proteger su física continua a 60 FPS, su proporción 1:1 estricta y su sincronización dinámica con las categorías.
              </p>
            </div>
          </div>
        )}

        {/* ================= SECCIÓN: TARJETAS ================= */}
        {selectedSection === "cards" && (
          <div className="space-y-5 animate-in fade-in-50 duration-150">
            
            {/* Silueta geométrica */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Silueta de las Tarjetas
                </label>
                <span className="text-[10px] font-mono text-gray-400 uppercase">
                  {cards.shape || "cuadrado_redondeado"}
                </span>
              </div>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Selecciona la forma y curvatura de las fotografías de cada producto:
              </p>

              <div className="grid grid-cols-2 gap-2">
                {SHAPE_OPTIONS.map((sh) => {
                  const isSelected = (cards.shape || "cuadrado_redondeado") === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => updateCards({ shape: sh.id })}
                      className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                        isSelected
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-xs ring-1 ring-neutral-900"
                          : "bg-white text-neutral-800 hover:bg-neutral-50 border-neutral-200"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-base">{sh.icon}</span>
                        {isSelected && <span className="text-[9px] bg-white/20 px-1 rounded font-bold">Activo</span>}
                      </div>
                      <span className="text-xs font-bold">{sh.label}</span>
                      <span className={`text-[10px] mt-0.5 leading-tight ${isSelected ? "text-neutral-300" : "text-neutral-400"}`}>
                        {sh.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Estilo Estructural */}
            <div className="space-y-2.5 pt-4 border-t border-gray-200">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                Estilo de Relieve y Borde
              </label>
              
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "double_bezel", label: "Double-Bezel", desc: "Relieve táctil pro" },
                  { id: "default", label: "Estándar", desc: "Borde sutil" },
                  { id: "flat", label: "Minimalista", desc: "Fondo plano" },
                ].map((st) => {
                  const isSelected = (cards.style || "double_bezel") === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updateCards({ style: st.id })}
                      className={`p-2 rounded-xl border text-center transition-all ${
                        isSelected
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-xs"
                          : "bg-white text-neutral-700 hover:bg-neutral-50 border-neutral-200"
                      }`}
                    >
                      <p className="text-xs font-bold">{st.label}</p>
                      <p className={`text-[9px] mt-0.5 ${isSelected ? "text-neutral-300" : "text-neutral-400"}`}>
                        {st.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Microfísica al pasar el ratón (Hover effect) */}
            <div className="space-y-2.5 pt-4 border-t border-gray-200">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                <MousePointerClick className="w-3.5 h-3.5 text-blue-500" />
                Microinteracción Hover
              </label>
              
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "lift", label: "Elevación (-2px)" },
                  { id: "zoom", label: "Zoom Foto" },
                  { id: "none", label: "Sin animación" },
                ].map((eff) => {
                  const isSelected = (cards.hoverEffect || "lift") === eff.id;
                  return (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => updateCards({ hoverEffect: eff.id })}
                      className={`py-2 px-1 text-xs font-bold rounded-lg border transition-all ${
                        isSelected
                          ? "bg-neutral-900 text-white border-neutral-900 shadow-xs"
                          : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                      }`}
                    >
                      {eff.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Elementos visibles en tarjeta */}
            <div className="space-y-2.5 pt-4 border-t border-gray-200">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                <Eye className="w-3.5 h-3.5 text-emerald-500" />
                Elementos Visibles en Tarjeta
              </label>
              
              <div className="space-y-2">
                {[
                  { key: "showQuickAdd", label: "Botón rápido '+ Añadir' al carrito", desc: "Permite añadir a la cesta sin abrir la ficha" },
                  { key: "showRating", label: "Estrellas y Valoración media", desc: "Muestra la puntuación de reseñas (ej: ★ 4.9)" },
                  { key: "showBadge", label: "Etiquetas de Oferta / Bestseller", desc: "Destaca descuentos y estados sobre la foto" },
                  { key: "showCategoryPill", label: "Pastilla de Categoría", desc: "Informa la categoría del producto" },
                ].map((item) => {
                  const isChecked = cards[item.key] !== false;
                  return (
                    <label 
                      key={item.key} 
                      className="flex items-start justify-between p-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 cursor-pointer transition-colors"
                    >
                      <div className="pr-2">
                        <p className="text-xs font-bold text-neutral-900">{item.label}</p>
                        <p className="text-[10px] text-neutral-500 mt-0.5">{item.desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => updateCards({ [item.key]: e.target.checked })}
                        className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Color del Botón de Compra Rápida (+ Añadir) */}
            <div className="space-y-3 pt-4 border-t border-gray-200">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                <Palette className="w-3.5 h-3.5 text-blue-500" />
                Color del Botón de Compra Rápida (+ Añadir)
              </label>
              <p className="text-[11px] text-gray-500">
                Personaliza el color de fondo y de texto del botón que aparece en cada producto del catálogo:
              </p>
              
              <div className="space-y-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-gray-800 block">Texto del Botón:</label>
                  <input
                    type="text"
                    value={cards.buttonText || ""}
                    onChange={(e) => updateCards({ buttonText: e.target.value })}
                    placeholder="Ej: Añadir, Comprar (por defecto: Añadir)"
                    className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg bg-white"
                  />
                </div>

                <ColorPickerInput
                  label="Color de Fondo del Botón"
                  value={cards.buttonBgColor || ""}
                  onChange={(val) => updateCards({ buttonBgColor: val })}
                  palette={palette}
                  defaultColor="#0A1128"
                />

                <ColorPickerInput
                  label="Color de Texto del Botón"
                  value={cards.buttonTextColor || ""}
                  onChange={(val) => updateCards({ buttonTextColor: val })}
                  palette={palette}
                  defaultColor="#ffffff"
                />

                {/* Vista previa en vivo del botón dentro del inspector de tarjetas */}
                <div className="pt-2 border-t border-gray-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1.5">Vista previa inmediata del botón:</span>
                  <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-gray-200">
                    <span className="text-xs font-bold text-gray-800">89,00 €</span>
                    <div
                      style={{
                        backgroundColor: cards.buttonBgColor || "#0A1128",
                        color: cards.buttonTextColor || (cards.buttonBgColor ? (isDarkColor(cards.buttonBgColor) ? "#ffffff" : "#0A1128") : "#ffffff"),
                      }}
                      className={`text-xs font-semibold px-3 py-1.5 ${
                        (cards.shape === "cuadrado_esquinas" || cards.shape === "square")
                          ? "rounded-none"
                          : (cards.shape === "redondo" || cards.shape === "round")
                          ? "rounded-full"
                          : "rounded-lg"
                      } flex items-center gap-1.5 shadow-2xs transition-colors`}
                    >
                      <span className="text-sm leading-none font-normal">+</span>
                      <span>{cards.buttonText || "Añadir"}</span>
                    </div>
                  </div>
                </div>

                {(cards.buttonBgColor || cards.buttonTextColor || cards.buttonText) && (
                  <button
                    type="button"
                    onClick={() => updateCards({ buttonBgColor: "", buttonTextColor: "", buttonText: "" })}
                    className="text-[11px] text-gray-500 hover:text-black underline mt-1 block"
                  >
                    Restablecer valores predeterminados del botón
                  </button>
                )}
              </div>
            </div>

          </div>
        )}

        {/* ================= SECCIÓN: COLUMNAS ================= */}
        {selectedSection === "layout" && (
          <div className="space-y-5 animate-in fade-in-50 duration-150">
            
            {/* Columnas Escritorio */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-neutral-800 font-bold flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-indigo-600" />
                  Columnas en Ordenador / PC:
                </span>
                <span className="text-xs font-mono font-bold text-neutral-900">{layout.columnsDesktop || 4} columnas</span>
              </div>
              <p className="text-[11px] text-neutral-500">
                Cuántos productos mostrar en paralelo en pantallas grandes:
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {[2, 3, 4, 5].map((cols) => (
                  <button
                    key={cols}
                    type="button"
                    onClick={() => updateLayout({ columnsDesktop: cols })}
                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${
                      (layout.columnsDesktop || 4) === cols
                        ? "bg-neutral-900 text-white border-neutral-900 shadow-xs"
                        : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    {cols} col
                  </button>
                ))}
              </div>
            </div>

            {/* Columnas Móvil */}
            <div className="space-y-2 pt-4 border-t border-gray-200">
              <div className="flex items-center justify-between">
                <span className="text-xs text-neutral-800 font-bold flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                  Columnas en Teléfono Móvil:
                </span>
                <span className="text-xs font-mono font-bold text-neutral-900">{layout.columnsMobile || 2} col</span>
              </div>
              <p className="text-[11px] text-neutral-500">
                Disposición visual en smartphones:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { val: 1, label: "1 Columna (Grande y amplio)" },
                  { val: 2, label: "2 Columnas (Estándar y ágil)" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => updateLayout({ columnsMobile: opt.val })}
                    className={`py-2.5 px-3 text-xs font-bold rounded-xl border text-left transition-all ${
                      (layout.columnsMobile || 2) === opt.val
                        ? "bg-neutral-900 text-white border-neutral-900 shadow-xs ring-1 ring-neutral-900"
                        : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Espaciado (Gap) */}
            <div className="space-y-2 pt-4 border-t border-gray-200">
              <span className="text-xs text-neutral-800 font-bold block">
                Separación entre Tarjetas (Gap):
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "compact", label: "Compacto (10px)" },
                  { id: "normal", label: "Normal (16px)" },
                  { id: "relaxed", label: "Amplio (24px)" },
                ].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => updateLayout({ gap: g.id })}
                    className={`py-2 text-xs font-medium rounded-lg border transition-all ${
                      (layout.gap || "normal") === g.id
                        ? "bg-neutral-900 text-white border-neutral-900 shadow-xs font-bold"
                        : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ================= SECCIÓN: FILTROS ================= */}
        {selectedSection === "filters" && (
          <div className="space-y-5 animate-in fade-in-50 duration-150">
            
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                Ubicación de Filtros y Categorías
              </label>
              <p className="text-[11px] text-gray-500">
                Elige cómo navegan los usuarios entre las categorías de tu tienda:
              </p>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "sidebar", label: "Barra Lateral", desc: "Menú lateral izquierdo permanente" },
                  { id: "top", label: "Barra Superior", desc: "Pastillas horizontales en cabecera" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => updateLayout({ filtersPosition: f.id })}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      (layout.filtersPosition || "sidebar") === f.id
                        ? "bg-neutral-900 text-white border-neutral-900 shadow-xs ring-1 ring-neutral-900"
                        : "bg-white text-neutral-700 hover:bg-neutral-50 border-neutral-200"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold">{f.label}</span>
                      {(layout.filtersPosition || "sidebar") === f.id && (
                        <Check className="w-3.5 h-3.5 text-white" />
                      )}
                    </div>
                    <span className={`text-[10px] leading-tight block ${
                      (layout.filtersPosition || "sidebar") === f.id ? "text-neutral-300" : "text-neutral-400"
                    }`}>
                      {f.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Barra lateral fijada con scroll */}
            <div className="pt-4 border-t border-gray-200">
              <label className="flex items-start justify-between p-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 cursor-pointer transition-colors">
                <div className="pr-2">
                  <p className="text-xs font-bold text-neutral-900">Filtros Fijos durante el Scroll (Sticky)</p>
                  <p className="text-[10px] text-neutral-500 mt-0.5">
                    Mantiene los filtros a la vista mientras el cliente explora la lista de productos
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={layout.stickyFilters !== false}
                  onChange={(e) => updateLayout({ stickyFilters: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
                />
              </label>
            </div>

            {/* Colores de Botones de Categorías */}
            <div className="pt-4 border-t border-gray-200 space-y-3">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wide">
                <Palette className="w-3.5 h-3.5 text-blue-600" />
                Colores de los Botones de Categorías
              </label>
              <div className="space-y-2">
                <ColorPickerInput
                  label="Fondo del botón seleccionado"
                  value={catalogConfig?.filters?.buttonActiveBgColor || ""}
                  onChange={(val) => updateConfig({ filters: { ...(catalogConfig?.filters || {}), buttonActiveBgColor: val } })}
                  palette={palette}
                />
                <ColorPickerInput
                  label="Texto del botón seleccionado"
                  value={catalogConfig?.filters?.buttonActiveTextColor || ""}
                  onChange={(val) => updateConfig({ filters: { ...(catalogConfig?.filters || {}), buttonActiveTextColor: val } })}
                  palette={palette}
                />
                <ColorPickerInput
                  label="Fondo de botones inactivos"
                  value={catalogConfig?.filters?.buttonBgColor || ""}
                  onChange={(val) => updateConfig({ filters: { ...(catalogConfig?.filters || {}), buttonBgColor: val } })}
                  palette={palette}
                />
                <ColorPickerInput
                  label="Texto de botones inactivos"
                  value={catalogConfig?.filters?.buttonTextColor || ""}
                  onChange={(val) => updateConfig({ filters: { ...(catalogConfig?.filters || {}), buttonTextColor: val } })}
                  palette={palette}
                />
              </div>
            </div>

          </div>
        )}

        {/* ================= SECCIÓN: CABECERA ================= */}
        {selectedSection === "header" && (
          <div className="space-y-4 animate-in fade-in-50 duration-150">
            
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-violet-600" />
                Título Principal del Catálogo:
              </label>
              <textarea
                rows={2}
                value={catalogConfig?.title || ""}
                onChange={(e) => updateConfig({ title: e.target.value })}
                placeholder="Catálogo de Productos"
                className="w-full text-xs font-bold px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white"
              />
            </div>

            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-semibold text-gray-700 block">
                Subtítulo Descriptivo:
              </label>
              <textarea
                rows={2}
                value={catalogConfig?.subtitle || ""}
                onChange={(e) => updateConfig({ subtitle: e.target.value })}
                placeholder="Explora nuestra colección..."
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white"
              />
            </div>

            <div className="pt-3 border-t border-gray-200 space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-900 block uppercase tracking-wide">
                  Color de Fondo del Catálogo
                </label>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Personaliza un fondo específico para el tema claro y otro para el tema oscuro.
                </p>
              </div>

              <div className="space-y-3 p-3 bg-gray-50/80 rounded-xl border border-gray-200">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs">☀️</span>
                    <span className="text-[11px] font-bold text-gray-800">Fondo Modo Claro</span>
                  </div>
                  <ColorPickerInput
                    label="Color tema claro"
                    value={catalogConfig?.backgroundColorLight || catalogConfig?.style?.backgroundColorLight || catalogConfig?.backgroundColor || ""}
                    onChange={(val) => updateConfig({ 
                      backgroundColorLight: val, 
                      backgroundColor: val,
                      style: { ...(catalogConfig?.style || {}), backgroundColorLight: val, backgroundColor: val } 
                    })}
                    palette={palette}
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-gray-200/80">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs">🌙</span>
                    <span className="text-[11px] font-bold text-gray-800">Fondo Modo Oscuro</span>
                  </div>
                  <ColorPickerInput
                    label="Color tema oscuro"
                    value={catalogConfig?.backgroundColorDark || catalogConfig?.style?.backgroundColorDark || ""}
                    onChange={(val) => updateConfig({ 
                      backgroundColorDark: val, 
                      style: { ...(catalogConfig?.style || {}), backgroundColorDark: val } 
                    })}
                    palette={palette}
                  />
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ================= SECCIÓN: BANNER ================= */}
        {selectedSection === "banner" && (
          <div className="space-y-5 animate-in fade-in-50 duration-150">
            
            <label className="flex items-center justify-between p-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 cursor-pointer transition-colors">
              <div>
                <p className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  Banner Superior de Anuncios
                </p>
                <p className="text-[10px] text-neutral-500 mt-0.5">
                  Muestra un mensaje de oferta o aviso en la parte superior del catálogo
                </p>
              </div>
              <input
                type="checkbox"
                checked={banner.enabled !== false}
                onChange={(e) => updateBanner({ enabled: e.target.checked })}
                className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
              />
            </label>

            {banner.enabled !== false && (
              <div className="space-y-4 p-3.5 bg-neutral-50/80 rounded-xl border border-neutral-200">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-gray-800 block">Texto del Anuncio:</label>
                  <input
                    type="text"
                    value={banner.text || ""}
                    onChange={(e) => updateBanner({ text: e.target.value })}
                    placeholder="✨ Envío gratis en pedidos superiores a 50€"
                    className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-lg bg-white"
                  />
                </div>

                <div className="pt-2 border-t border-neutral-200">
                  <ColorPickerInput
                    label="Color de Fondo del Banner"
                    value={banner.bgColor || banner.backgroundColor || "#0f172a"}
                    onChange={(hex) => updateBanner({ bgColor: hex, backgroundColor: hex })}
                    palette={palette}
                    defaultColor="#0f172a"
                  />
                </div>

                <div className="pt-2 border-t border-neutral-200">
                  <ColorPickerInput
                    label="Color del Texto del Banner"
                    value={banner.textColor || banner.color || "#ffffff"}
                    onChange={(hex) => updateBanner({ textColor: hex, color: hex })}
                    palette={palette}
                    defaultColor="#ffffff"
                  />
                </div>

                {/* Vista previa en vivo del anuncio en el inspector */}
                <div className="pt-2 border-t border-neutral-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">Vista previa inmediata del anuncio:</span>
                  <div
                    style={{
                      backgroundColor: banner.bgColor || banner.backgroundColor || "#0f172a",
                      color: banner.textColor || banner.color || "#ffffff"
                    }}
                    className="w-full py-2 px-3 text-center text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="truncate">{banner.text || "✨ Envío gratis en pedidos superiores a 50€"}</span>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

      </div>
    </div>
  );
}
