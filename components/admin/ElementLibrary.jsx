"use client";

import { ELEMENT_TYPES } from "@/lib/builder/schema";
import {
  Type,
  AlignLeft,
  Square,
  Columns,
  Search,
  ImageIcon,
  Video,
  Tag,
  TrendingUp,
  Quote,
  ListCollapse,
  Sparkles,
  Shield,
  Minus,
  MoveVertical,
  ShoppingBag,
  LayoutGrid,
  Star,
  Zap,
  X,
} from "lucide-react";

const ELEMENT_CATALOG = [
  { type: ELEMENT_TYPES.HEADING, label: "Encabezado", Icon: Type, desc: "Títulos principales y de sección" },
  { type: ELEMENT_TYPES.PARAGRAPH, label: "Párrafo", Icon: AlignLeft, desc: "Texto descriptivo estándar" },
  { type: ELEMENT_TYPES.BUTTON, label: "Botón", Icon: Square, desc: "Llamada a la acción con enlace" },
  { type: "button_svg", label: "Botón SVG / Icono", Icon: Sparkles, desc: "Botón como gráfico vectorial o icono clicable" },
  { type: ELEMENT_TYPES.BUTTON_GROUP, label: "Grupo de Botones", Icon: Columns, desc: "Fila de múltiples botones" },
  { type: ELEMENT_TYPES.SEARCH, label: "Buscador", Icon: Search, desc: "Barra de búsqueda con estilo de botón" },
  { type: ELEMENT_TYPES.IMAGE, label: "Imagen", Icon: ImageIcon, desc: "Fotografía o banner ilustrativo" },
  { type: ELEMENT_TYPES.VIDEO, label: "Vídeo", Icon: Video, desc: "Vídeo en bucle o con controles" },
  { type: ELEMENT_TYPES.BADGE, label: "Etiqueta / Badge", Icon: Tag, desc: "Pastilla para ofertas o novedades" },
  { type: ELEMENT_TYPES.STATISTIC, label: "Cifra / Métrica", Icon: TrendingUp, desc: "Número destacado con etiqueta" },
  { type: ELEMENT_TYPES.QUOTE, label: "Cita / Testimonio", Icon: Quote, desc: "Frase destacada con autor" },
  { type: "complex_real_reviews", label: "Reseñas Reales", Icon: Star, desc: "Opiniones reales con enlace al producto" },
  { type: "complex_black_friday", label: "Black Friday", Icon: Zap, desc: "Sección editorial minimalista de Black Friday" },
  { type: ELEMENT_TYPES.ACCORDION, label: "Acordeón", Icon: ListCollapse, desc: "Preguntas y respuestas colapsables" },
  { type: ELEMENT_TYPES.ICON, label: "Icono", Icon: Sparkles, desc: "Icono vectorial informativo" },
  { type: ELEMENT_TYPES.LOGO, label: "Logo", Icon: Shield, desc: "Logo o marca corporativa" },
  { type: ELEMENT_TYPES.DIVIDER, label: "Separador", Icon: Minus, desc: "Línea horizontal divisoria" },
  { type: ELEMENT_TYPES.SPACER, label: "Espaciador", Icon: MoveVertical, desc: "Hueco en blanco configurable" },
  { type: ELEMENT_TYPES.PRODUCT_GRID, label: "Rejilla de Productos", Icon: ShoppingBag, desc: "Catálogo dinámico de productos" },
  { type: ELEMENT_TYPES.CATEGORY_GRID, label: "Rejilla de Categorías", Icon: LayoutGrid, desc: "Catálogo de categorías activas" },
];

export default function ElementLibrary({ onAddElement, targetSectionName, onClose }) {
  return (
    <div className="flex flex-col h-full bg-white text-xs">
      <div className="flex items-center justify-between p-3 border-b bg-gray-50">
        <div>
          <h3 className="font-semibold text-gray-900 text-xs">Añadir Elemento</h3>
          <p className="text-[10px] text-gray-500">
            {targetSectionName ? `Destino: ${targetSectionName}` : "Selecciona dónde insertarlo"}
          </p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-black p-1">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-3 grid grid-cols-2 gap-2 overflow-y-auto flex-1 max-h-[calc(100vh-280px)]">
        {ELEMENT_CATALOG.map(({ type, label, Icon, desc }) => (
          <button
            key={type}
            type="button"
            onClick={() => onAddElement(type)}
            className="p-2.5 text-left rounded-xl border border-gray-200 hover:border-black hover:bg-gray-50 transition-all flex flex-col gap-1.5 group"
          >
            <div className="flex items-center gap-1.5 font-bold text-gray-800 group-hover:text-black">
              <span className="p-1 rounded-md bg-gray-100 group-hover:bg-black group-hover:text-white transition-colors">
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs truncate">{label}</span>
            </div>
            <p className="text-[10px] text-gray-500 line-clamp-1">{desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
