"use client";

import { SECTION_TYPES } from "@/lib/builder/schema";

const PRESET_GROUPS = [
  {
    title: "⚡ Diseño Editorial High-End",
    items: [
      {
        type: SECTION_TYPES.JAGUAR_PAW,
        label: "Huella Jaguar Interactiva (Fogonazo Reactivo)",
        desc: "Huella y garra de jaguar bioluminiscente a escala masiva de fondo con fogonazo reactivo direccional al ratón",
      },
      {
        type: SECTION_TYPES.BLACK_FRIDAY,
        label: "Edición Black Friday (Minimalista)",
        desc: "Sección editorial interactiva de Black Friday con cuenta atrás en vivo, estado de bóveda y drop destacado",
      },
      {
        type: SECTION_TYPES.INTERACTIVE_COMPLEX,
        label: "Experiencia Interactiva (Interactive Complex)",
        desc: "Componente especializado con física de partículas, microinteracciones táctiles y dirección artística protegida",
      },
      {
        type: SECTION_TYPES.BENTO_GRID,
        label: "Bento Grid Editorial (Scroll-Reveal)",
        desc: "Tarjetas double-bezel con cascada suave al scroll y botones táctiles interactivos",
      },
    ],
  },
  {
    title: "Cabeceras y Banners",
    items: [
      { type: SECTION_TYPES.HERO, label: "Hero Banner", desc: "Gran titular, subtítulo y botones de acción sobre fondo oscuro" },
      { type: SECTION_TYPES.HERO_IMAGE, label: "Hero con Imagen", desc: "Disposición moderna de texto al lado de fotografía destacada" },
      { type: SECTION_TYPES.HERO_VIDEO, label: "Hero con Vídeo", desc: "Reproductor de vídeo inmersivo con titular impactante" },
      { type: SECTION_TYPES.BANNER, label: "Cartel Promocional", desc: "Avisos de envíos gratis, ofertas o descuentos especiales" },
      { type: SECTION_TYPES.CTA, label: "Llamada a la Acción (CTA)", desc: "Sección compacta de conversión para suscripción o registro" },
    ],
  },
  {
    title: "Comercio y Catálogo",
    items: [
      { type: SECTION_TYPES.BRAND_MARQUEE, label: "Carrusel de Marcas (Interactivo)", desc: "Carrusel continuo deslizable hacia la izquierda con pausa e iluminación personalizada al posar el ratón" },
      { type: SECTION_TYPES.BRANDS, label: "Escaparate de Marcas (7 Titanes)", desc: "Mural editorial con las 7 firmas globales de culto con filtros rápidos y búsqueda" },
      { type: SECTION_TYPES.FEATURED_PRODUCTS, label: "Productos Destacados", desc: "Rejilla automática de novedades sincronizada con la tienda" },
      { type: SECTION_TYPES.ON_DEMAND_PRODUCTS, label: "Productos bajo pedido", desc: "Rejilla automática de prendas y confecciones bajo encargo sincronizada con la tienda" },
      { type: SECTION_TYPES.CATEGORIES, label: "Carrusel de Categorías", desc: "Carrusel táctil deslizable con las categorías y colecciones de la tienda" },
    ],
  },
  {
    title: "Contenido y Layouts",
    items: [
      { type: SECTION_TYPES.TEXT_IMAGE, label: "Texto + Imagen", desc: "Texto argumental a la izquierda e imagen explicativa a la derecha" },
      { type: SECTION_TYPES.IMAGE_TEXT, label: "Imagen + Texto", desc: "Fotografía a la izquierda con descripción de ventajas a la derecha" },
      { type: SECTION_TYPES.TWO_COLUMNS, label: "Dos Columnas", desc: "Estructura simétrica para comparar o detallar dos conceptos" },
      { type: SECTION_TYPES.THREE_COLUMNS, label: "Tres Columnas", desc: "Perfecto para iconos de confianza (envíos, seguridad, garantía)" },
      { type: SECTION_TYPES.GRID, label: "Galería en Rejilla", desc: "Presentación limpia de fotografías en cuadrícula" },
    ],
  },
  {
    title: "Confianza y Social Proof",
    items: [
      { type: SECTION_TYPES.TESTIMONIALS, label: "Reseñas y Testimonios", desc: "Carrusel con reseñas reales publicadas y redirección directa al producto" },
      { type: SECTION_TYPES.FAQ, label: "Preguntas Frecuentes", desc: "Acordeones desplegables con dudas habituales de compradores" },
      { type: SECTION_TYPES.STATISTICS, label: "Cifras y Estadísticas", desc: "Métricas y números clave que transmiten seguridad" },
      { type: SECTION_TYPES.NEWSLETTER, label: "Suscripción VIP", desc: "Caja de captura de emails para boletines de noticias" },
    ],
  },
  {
    title: "Estructura Básica",
    items: [
      { type: SECTION_TYPES.DIVIDER, label: "Separador de Línea", desc: "Línea sutil para separar bloques temáticos" },
      { type: SECTION_TYPES.SPACER, label: "Espaciador en Blanco", desc: "Espacio de aire vertical para dar respiración al diseño" },
      { type: SECTION_TYPES.BLANK, label: "Sección en Blanco", desc: "Lienzo vacío listo para construir libremente" },
    ],
  },
];

import { X, Plus } from "lucide-react";

export default function SectionLibrary({ onAddSection, onClose }) {
  return (
    <div className="flex flex-col h-full bg-white text-xs">
      <div className="flex items-center justify-between p-3 border-b bg-gray-50">
        <div>
          <h3 className="font-semibold text-gray-900 text-xs">Biblioteca de Secciones</h3>
          <p className="text-[10px] text-gray-500">20 plantillas canónicas listas para usar</p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-black p-1">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-3 space-y-4 overflow-y-auto flex-1 max-h-[calc(100vh-280px)]">
        {PRESET_GROUPS.map((group, gIdx) => (
          <div key={gIdx} className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-gray-400 pl-1">
              {group.title}
            </h4>
            <div className="space-y-1.5">
              {group.items.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => onAddSection(item.type)}
                  className="w-full text-left p-2.5 rounded-lg border border-gray-200 hover:border-black hover:bg-gray-50 transition-all group flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-900 group-hover:text-black text-xs">
                      {item.label}
                    </span>
                    <span className="text-[10px] text-gray-400 group-hover:text-black">
                      + Añadir
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 line-clamp-1">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
