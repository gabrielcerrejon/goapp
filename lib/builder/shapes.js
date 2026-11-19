// lib/builder/shapes.js

export const CATEGORY_SHAPE_OPTIONS = [
  { id: "ancho_premium", label: "Ancho Premium", icon: "▭", desc: "Editorial amplio sin bordes" },
  { id: "redondo", label: "Redondo", icon: "●", desc: "Circular 100%" },
  { id: "cuadrado_sin_bordes", label: "Cuadrado sin bordes", icon: "■", desc: "Esquinas rectas sin curva" },
  { id: "rombo", label: "Rombo", icon: "◆", desc: "Forma de diamante / rombo" },
];

export const CATEGORY_SIZE_OPTIONS = [
  { id: "enorme", label: "Enorme", desc: "2 por fila (PC) / 1 en móvil" },
  { id: "grande", label: "Grande", desc: "3 por fila (PC) / 2 en móvil" },
  { id: "mediano", label: "Mediano", desc: "4 por fila (PC) / 3 en móvil" },
  { id: "pequeño", label: "Pequeño", desc: "6 por fila (PC) / 4 en móvil" },
];

export const SHAPE_OPTIONS = [
  { id: "ancho_premium", label: "Ancho Premium", icon: "▭", desc: "Panorámico editorial, sin bordes y a marco completo" },
  { id: "redondo", label: "Redondo", icon: "●", desc: "Circular 100%" },
  { id: "cuadrado_sin_bordes", label: "Cuadrado sin bordes", icon: "■", desc: "Esquinas rectas sin curva" },
  { id: "rombo", label: "Rombo", icon: "◆", desc: "Forma de diamante / rombo" },
];

export function getShapeStyles(shape) {
  switch (shape) {
    case "ancho_premium":
    case "wide_premium":
    case "wide":
    case "ancho":
      return {
        className: "rounded-none aspect-square overflow-hidden",
        style: {},
      };

    case "redondo":
    case "round":
    case "circle":
      return {
        className: "rounded-full aspect-square overflow-hidden",
        style: {},
      };

    case "cuadrado_sin_bordes":
    case "cuadrado_esquinas":
    case "cuadrado":
    case "square":
      return {
        className: "rounded-none aspect-square overflow-hidden",
        style: {},
      };

    case "rombo":
    case "rhombus":
    case "diamond":
      return {
        className: "aspect-square overflow-hidden",
        style: {
          clipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
          WebkitClipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
        },
      };

    case "cuadrado_redondeado":
    case "rounded_square":
    default:
      // Si se pasa para categorías, resolver a cuadrado sin bordes
      return {
        className: "rounded-none aspect-square overflow-hidden",
        style: {},
      };
  }
}
