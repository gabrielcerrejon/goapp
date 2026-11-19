/**
 * src/fonts/registry.js
 * Registro Central de Tipografías Autoalojadas (Fontsource + Fontshare Local)
 *
 * Directivas obligatorias:
 * 1. Todos los imports dinámicos son EXPLÍCITOS (evita plantillas con variables que rompen en bundlers).
 * 2. Carga perezosa (lazy load): ninguna fuente se descarga en el arranque de la app.
 * 3. loadFont(id) cachea la promesa para nunca cargar dos veces y espera a document.fonts.load().
 * 4. Categorías: serif, sans-serif, display, handwriting, monospace, premium.
 * 5. Licencias: OFL (Open Font License) e ITF-FFL (Indian Type Foundry Free Font License).
 * 6. Sin descarga: ninguna fuente puede exportarse como archivo de fuente desde el editor.
 */

// Fallbacks genéricos canónicos por categoría
export const FALLBACK_STACKS = {
  serif: "'Times New Roman', Times, Georgia, serif",
  "sans-serif": "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  display: "'Impact', 'Arial Black', -apple-system, sans-serif",
  handwriting: "'Brush Script MT', 'Apple Chancery', cursive",
  monospace: "'Courier New', Courier, Menlo, Consolas, monospace",
  premium: "'Inter', system-ui, -apple-system, sans-serif",
};

// TODO: Pixel, pendiente de confirmar: Pixelify Sans / Press Start 2P / Silkscreen / Jersey / DotGothic16

export const FONT_REGISTRY = [
  // ==========================================
  // GRUPO 1: FUENTES GOOGLE FONTS (FONTSOURCE)
  // ==========================================
  {
    id: "climate-crisis",
    name: "Climate Crisis",
    category: "display",
    tags: ["experimental", "brutalist", "clima", "variable", "impacto"],
    weights: [400],
    variable: true,
    axes: ["YEAR"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource-variable/climate-crisis/full.css"),
  },
  {
    id: "cinzel",
    name: "Cinzel",
    category: "serif",
    tags: ["romano", "clasico", "grabado", "elegante", "editorial"],
    weights: [400, 700],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource-variable/cinzel"),
  },
  {
    id: "chonburi",
    name: "Chonburi",
    category: "display",
    tags: ["retro", "bold", "contraste", "titular"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/chonburi"),
  },
  {
    id: "cherish",
    name: "Cherish",
    category: "handwriting",
    tags: ["caligrafia", "cursiva", "boda", "delicado", "elegante"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource/cherish"),
  },
  {
    id: "changa-one",
    name: "Changa One",
    category: "display",
    tags: ["poster", "pesado", "impacto", "urbano"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/changa-one"),
  },
  {
    id: "chakra-petch",
    name: "Chakra Petch",
    category: "sans-serif",
    tags: ["cyberpunk", "geometrico", "cuadrado", "tech", "futuro"],
    weights: [300, 400, 600, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/chakra-petch"),
  },
  {
    id: "castoro-titling",
    name: "Castoro Titling",
    category: "serif",
    tags: ["titular", "editorial", "academico", "distinguido"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/castoro-titling"),
  },
  {
    id: "castoro",
    name: "Castoro",
    category: "serif",
    tags: ["literario", "libro", "clasico", "legible"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/castoro"),
  },
  {
    id: "cardo",
    name: "Cardo",
    category: "serif",
    tags: ["humanista", "erudito", "renacentista", "bibliofilo"],
    weights: [400, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/cardo"),
  },
  {
    id: "carattere",
    name: "Carattere",
    category: "handwriting",
    tags: ["script", "italiano", "elegante", "fluido"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource/carattere"),
  },
  {
    id: "bungee-shade",
    name: "Bungee Shade",
    category: "display",
    tags: ["sombra", "urbano", "letrero", "3d", "carteleria"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/bungee-shade"),
  },
  {
    id: "bruno-ace-sc",
    name: "Bruno Ace SC",
    category: "sans-serif",
    tags: ["retro-futurismo", "mayusculas", "racing", "tech"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/bruno-ace-sc"),
  },
  {
    id: "bowlby-one",
    name: "Bowlby One",
    category: "display",
    tags: ["pesado", "poster", "brutalist", "titular"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/bowlby-one"),
  },
  {
    id: "borel",
    name: "Borel",
    category: "handwriting",
    tags: ["manuscrito", "calido", "amigable", "frances"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource/borel"),
  },
  {
    id: "boogaloo",
    name: "Boogaloo",
    category: "display",
    tags: ["vintage", "años 60", "musica", "disco", "divertido"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/boogaloo"),
  },
  {
    id: "bodoni-moda-sc",
    name: "Bodoni Moda SC",
    category: "serif",
    tags: ["moda", "lujo", "mayusculas", "editorial", "didone"],
    weights: [400, 700],
    variable: true,
    axes: ["opsz", "wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource-variable/bodoni-moda-sc"),
  },
  {
    id: "bhutuka-expanded-one",
    name: "Bhutuka Expanded One",
    category: "display",
    tags: ["expandido", "ultra-ancho", "brutalist", "cartel"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/bhutuka-expanded-one"),
  },
  {
    id: "beth-ellen",
    name: "Beth Ellen",
    category: "handwriting",
    tags: ["nota personal", "pluma", "organico", "autentico"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource/beth-ellen"),
  },
  {
    id: "belanosima",
    name: "Belanosima",
    category: "sans-serif",
    tags: ["geometrico", "limpio", "contemporaneo", "suave"],
    weights: [400, 600, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/belanosima"),
  },
  {
    id: "be-vietnam-pro",
    name: "Be Vietnam Pro",
    category: "sans-serif",
    tags: ["moderno", "ui", "corporativo", "limpio", "pantalla"],
    weights: [400, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/be-vietnam-pro/latin-400.css").then(() => import("@fontsource/be-vietnam-pro/latin-700.css")),
  },
  {
    id: "baumans",
    name: "Baumans",
    category: "display",
    tags: ["bauhaus", "retro-futurista", "geometrico", "modernista"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/baumans"),
  },
  {
    id: "barrio",
    name: "Barrio",
    category: "display",
    tags: ["rustico", "artesanal", "organico", "grabado", "folk"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/barrio"),
  },
  {
    id: "ballet",
    name: "Ballet",
    category: "handwriting",
    tags: ["danza", "caligrafia", "elegancia", "fluido"],
    weights: [400],
    variable: true,
    axes: ["opsz"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource-variable/ballet"),
  },
  {
    id: "autour-one",
    name: "Autour One",
    category: "display",
    tags: ["redondeado", "suave", "amigable", "etiqueta"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/autour-one"),
  },
  {
    id: "atomic-age",
    name: "Atomic Age",
    category: "display",
    tags: ["era atomica", "años 50", "espacial", "retro", "scifi"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/atomic-age"),
  },
  {
    id: "asset",
    name: "Asset",
    category: "display",
    tags: ["billetes", "banca", "grabado", "clasico", "romano"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/asset"),
  },
  {
    id: "arizonia",
    name: "Arizonia",
    category: "handwriting",
    tags: ["pincel", "fluido", "signatura", "paisaje"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource/arizonia"),
  },
  {
    id: "archivo-black",
    name: "Archivo Black",
    category: "sans-serif",
    tags: ["brutalist", "grotesco", "titulares", "pesado", "impacto"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/archivo-black"),
  },
  {
    id: "aoboshi-one",
    name: "Aoboshi One",
    category: "serif",
    tags: ["japones", "stenciled", "editorial", "cultura"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/aoboshi-one/latin.css"),
  },
  {
    id: "anton-sc",
    name: "Anton SC",
    category: "sans-serif",
    tags: ["condensado", "mayusculas", "poster", "fuerte", "titular"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/anton-sc"),
  },
  {
    id: "codystar",
    name: "Codystar",
    category: "display",
    tags: ["luces", "puntos", "marquesina", "teatro", "neon"],
    weights: [300, 400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/codystar"),
  },
  {
    id: "alfa-slab-one",
    name: "Alfa Slab One",
    category: "display",
    tags: ["slab-serif", "western", "pesado", "poster", "bold"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/alfa-slab-one"),
  },
  {
    id: "rufina",
    name: "Rufina",
    category: "serif",
    tags: ["alta costura", "elegante", "contrastado", "editorial"],
    weights: [400, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/rufina"),
  },
  {
    id: "abril-fatface",
    name: "Abril Fatface",
    category: "serif",
    tags: ["didone", "titular", "editorial", "vintage", "dramatico"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/abril-fatface"),
  },
  {
    id: "quicksand",
    name: "Quicksand",
    category: "sans-serif",
    tags: ["amigable", "redondeado", "limpio", "moderno", "ui"],
    weights: [300, 400, 500, 600, 700],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/quicksand"),
  },
  {
    id: "poppins",
    name: "Poppins",
    category: "sans-serif",
    tags: ["geometrico", "popular", "ui", "legible", "moderno"],
    weights: [400, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/poppins/400.css").then(() => import("@fontsource/poppins/700.css")),
  },
  {
    id: "space-mono",
    name: "Space Mono",
    category: "monospace",
    tags: ["espacial", "tech", "editorial", "cyber", "programacion"],
    weights: [400, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.monospace,
    load: () => import("@fontsource/space-mono"),
  },
  {
    id: "bricolage-grotesque",
    name: "Bricolage Grotesque",
    category: "sans-serif",
    tags: ["expresivo", "quirky", "variable", "editorial", "frances"],
    weights: [200, 400, 700, 800],
    variable: true,
    axes: ["opsz", "wdth", "wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/bricolage-grotesque/wdth.css"),
  },
  {
    id: "shrikhand",
    name: "Shrikhand",
    category: "display",
    tags: ["psicodelico", "retro", "grueso", "calido", "gujarati"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/shrikhand"),
  },
  {
    id: "sniglet",
    name: "Sniglet",
    category: "display",
    tags: ["infantil", "redondeado", "suave", "amigable"],
    weights: [400, 800],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/sniglet"),
  },
  {
    id: "prata",
    name: "Prata",
    category: "serif",
    tags: ["didone", "sofisticado", "gota", "elegante", "moda"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/prata"),
  },
  {
    id: "work-sans",
    name: "Work Sans",
    category: "sans-serif",
    tags: ["grotesco", "profesional", "editorial", "versatil"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/work-sans"),
  },
  {
    id: "quintessential",
    name: "Quintessential",
    category: "handwriting",
    tags: ["caligrafia clasica", "pluma italica", "manuscrito", "poesia"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.handwriting,
    load: () => import("@fontsource/quintessential"),
  },
  {
    id: "rethink-sans",
    name: "Rethink Sans",
    category: "sans-serif",
    tags: ["pensado para pantallas", "ui moderna", "neutro", "legible"],
    weights: [400, 600, 800],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/rethink-sans"),
  },
  {
    id: "inclusive-sans",
    name: "Inclusive Sans",
    category: "sans-serif",
    tags: ["hiperlegible", "accesibilidad", "limpio", "inclusivo"],
    weights: [400],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/inclusive-sans"),
  },

  // ==============================================================
  // GRUPO 2: SUSTITUTOS LIBRES DE FUENTES COMERCIALES DE PAGO
  // ==============================================================
  {
    id: "playfair-display",
    name: "Playfair Display",
    alias: "Didot",
    category: "serif",
    tags: ["didot", "alta costura", "clasico", "lujo", "editorial"],
    weights: [400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource-variable/playfair-display"),
  },
  {
    id: "bodoni-moda",
    name: "Bodoni Moda",
    alias: "Didot",
    category: "serif",
    tags: ["didot", "bodoni", "vogue", "editorial", "alta costura"],
    weights: [400, 700, 900],
    variable: true,
    axes: ["opsz", "wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource-variable/bodoni-moda"),
  },
  {
    id: "jost",
    name: "Jost",
    alias: "Futura",
    category: "sans-serif",
    tags: ["futura", "geometrico", "bauhaus", "modernismo", "aleman"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/jost"),
  },
  {
    id: "outfit",
    name: "Outfit",
    alias: "Futura",
    category: "sans-serif",
    tags: ["futura", "geometrico", "pantallas", "minimal", "marca"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/outfit"),
  },
  {
    id: "figtree",
    name: "Figtree",
    alias: "Avenir",
    category: "sans-serif",
    tags: ["avenir", "humanista", "redondeado", "equilibrado", "ui"],
    weights: [300, 400, 600, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/figtree"),
  },
  {
    id: "nunito-sans",
    name: "Nunito Sans",
    alias: "Avenir",
    category: "sans-serif",
    tags: ["avenir", "amigable", "suave", "legible", "pantalla"],
    weights: [200, 400, 700, 900],
    variable: true,
    axes: ["opsz", "wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/nunito-sans"),
  },

  // ==============================================================
  // GRUPO 3: FUENTES PREMIUM EXPRESIVAS (FONTSOURCE + LOCAL)
  // ==============================================================
  {
    id: "compressa-vf",
    name: "Compressa VF",
    alias: "Compressa",
    category: "premium",
    tags: ["condensada", "variable", "suizo", "futurista", "editorial", "coruxweb"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght", "wdth", "ital"],
    source: "local",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@/src/assets/fonts/compressa/font.css"),
  },
  {
    id: "fraunces",
    name: "Fraunces",
    category: "premium",
    tags: ["wonk", "soft", "retro-chic", "variable", "editorial", "lujo"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["opsz", "wght", "SOFT", "WONK"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource-variable/fraunces/full.css"),
  },
  {
    id: "syne",
    name: "Syne",
    category: "premium",
    tags: ["artistico", "brutalist chic", "galeria", "paris", "exposicion"],
    weights: [400, 700, 800],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/syne"),
  },
  {
    id: "unbounded",
    name: "Unbounded",
    category: "premium",
    tags: ["futurista", "pantallas", "display", "impacto", "tecnologia"],
    weights: [200, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/unbounded"),
  },
  {
    id: "anybody",
    name: "Anybody",
    category: "premium",
    tags: ["eurostile contemporaneo", "ancho variable", "racing", "tech"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wdth", "wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/anybody/wdth.css"),
  },
  {
    id: "gloock",
    name: "Gloock",
    category: "premium",
    tags: ["didone pesado", "editorial", "lujo", "dramatico", "moda"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/gloock"),
  },
  {
    id: "instrument-serif",
    name: "Instrument Serif",
    category: "premium",
    tags: ["elegancia neoyorquina", "minimalista", "literario", "vogue"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@fontsource/instrument-serif"),
  },
  {
    id: "big-shoulders-display",
    name: "Big Shoulders Display",
    category: "premium",
    tags: ["chicago", "condensado", "protesta", "urbano", "bold"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/big-shoulders-display"),
  },
  {
    id: "dela-gothic-one",
    name: "Dela Gothic One",
    category: "premium",
    tags: ["gotico plano", "poster japones", "ultra-bold", "pesado"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@fontsource/dela-gothic-one"),
  },
  {
    id: "rubik-mono-one",
    name: "Rubik Mono One",
    category: "monospace",
    tags: ["bloques", "pixel pesado", "monospaced bold", "arcade"],
    weights: [400],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.monospace,
    load: () => import("@fontsource/rubik-mono-one"),
  },
  {
    id: "martian-mono",
    name: "Martian Mono",
    category: "monospace",
    tags: ["codigo brutalista", "scifi", "telemetria", "marte", "variable"],
    weights: [100, 400, 700, 800],
    variable: true,
    axes: ["wdth", "wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.monospace,
    load: () => import("@fontsource-variable/martian-mono"),
  },
  {
    id: "familjen-grotesk",
    name: "Familjen Grotesk",
    category: "premium",
    tags: ["nordic grotesque", "editorial", "agencia", "distintivo"],
    weights: [400, 600, 700],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/familjen-grotesk"),
  },
  {
    id: "schibsted-grotesk",
    name: "Schibsted Grotesk",
    category: "premium",
    tags: ["periodismo nordico", "claridad visual", "moderno", "ui"],
    weights: [400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/schibsted-grotesk"),
  },
  {
    id: "barlow-condensed",
    name: "Barlow Condensed",
    category: "premium",
    tags: ["señaletica california", "condensado", "limpio", "publico"],
    weights: [300, 400, 600, 700],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource/barlow-condensed"),
  },
  {
    id: "antonio",
    name: "Antonio",
    category: "premium",
    tags: ["condensado arquitectonico", "industrial", "cartel", "mayusculas"],
    weights: [100, 400, 700],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/antonio"),
  },
  {
    id: "dm-mono",
    name: "DM Mono",
    category: "monospace",
    tags: ["tecnico sofisticado", "codigo", "minimal", "preciso"],
    weights: [300, 400, 500],
    variable: false,
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.monospace,
    load: () => import("@fontsource/dm-mono"),
  },
  {
    id: "azeret-mono",
    name: "Azeret Mono",
    category: "monospace",
    tags: ["ocr digital", "tecnologia", "futuro", "brutalist"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS.monospace,
    load: () => import("@fontsource-variable/azeret-mono"),
  },
  {
    id: "league-spartan",
    name: "League Spartan",
    category: "premium",
    tags: ["geometrico historico", "bold", "institucional", "fuerte"],
    weights: [100, 400, 700, 900],
    variable: true,
    axes: ["wght"],
    source: "fontsource",
    license: "OFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@fontsource-variable/league-spartan"),
  },

  // ==============================================================
  // GRUPO 4: FUENTES FONTSHARE LOCALES (WOFF2 EN SRC/ASSETS/FONTS)
  // ==============================================================
  {
    id: "clash-display",
    name: "Clash Display",
    category: "premium",
    tags: ["duro", "elegante", "alta costura", "moderno", "fontshare"],
    weights: [400, 600, 700],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@/src/assets/fonts/clash-display/font.css"),
  },
  {
    id: "cabinet-grotesk",
    name: "Cabinet Grotesk",
    category: "premium",
    tags: ["grotesco", "quirky", "agencia", "diseño", "fontshare"],
    weights: [400, 700, 800],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@/src/assets/fonts/cabinet-grotesk/font.css"),
  },
  {
    id: "satoshi",
    name: "Satoshi",
    category: "premium",
    tags: ["modernista", "geometrico", "ultra limpio", "ui", "fontshare"],
    weights: [400, 500, 700],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@/src/assets/fonts/satoshi/font.css"),
  },
  {
    id: "general-sans",
    name: "General Sans",
    category: "premium",
    tags: ["suizo", "racional", "neutral", "perfeccion", "fontshare"],
    weights: [400, 500, 600],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS["sans-serif"],
    load: () => import("@/src/assets/fonts/general-sans/font.css"),
  },
  {
    id: "boska",
    name: "Boska",
    category: "premium",
    tags: ["serif sensual", "curvas", "editorial", "lujo", "fontshare"],
    weights: [400, 700],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@/src/assets/fonts/boska/font.css"),
  },
  {
    id: "gambetta",
    name: "Gambetta",
    category: "premium",
    tags: ["serif literario", "renacentista moderno", "novela", "fontshare"],
    weights: [400, 600, 700],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@/src/assets/fonts/gambetta/font.css"),
  },
  {
    id: "zodiak",
    name: "Zodiak",
    category: "premium",
    tags: ["antiguo robusto", "serif de caracter", "pesado", "fontshare"],
    weights: [400, 700],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@/src/assets/fonts/zodiak/font.css"),
  },
  {
    id: "sentient",
    name: "Sentient",
    category: "premium",
    tags: ["neoclasico", "proporciones elegantes", "didone suave", "fontshare"],
    weights: [400, 700],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS.serif,
    load: () => import("@/src/assets/fonts/sentient/font.css"),
  },
  {
    id: "tanker",
    name: "Tanker",
    category: "premium",
    tags: ["industrial brutalista", "todo mayusculas", "bloque", "fontshare"],
    weights: [400],
    variable: false,
    source: "local",
    license: "ITF-FFL",
    fallback: FALLBACK_STACKS.display,
    load: () => import("@/src/assets/fonts/tanker/font.css"),
  },
];

// Mapa en memoria para cachear las promesas de carga (garantiza cargar cada fuente como máximo una vez)
const fontLoadingPromises = new Map();
const loadedFontIds = new Set();

/**
 * Carga perezosa de una fuente por su ID.
 * Nunca descarga dos veces y espera a document.fonts.load() antes de resolver.
 */
export function loadFont(fontId) {
  if (typeof window === "undefined" || !fontId) {
    return Promise.resolve(null);
  }

  // Si ya se ha cargado previamente con éxito, resolver de inmediato
  if (loadedFontIds.has(fontId)) {
    return Promise.resolve(getFont(fontId));
  }

  // Si ya hay una carga en curso para este ID, reusar la misma promesa
  if (fontLoadingPromises.has(fontId)) {
    return fontLoadingPromises.get(fontId);
  }

  const font = FONT_REGISTRY.find((f) => f.id === fontId || f.name.toLowerCase() === String(fontId).toLowerCase());
  if (!font || typeof font.load !== "function") {
    return Promise.resolve(null);
  }

  const promise = (async () => {
    try {
      await font.load();
      if (typeof document !== "undefined" && document.fonts && typeof document.fonts.load === "function") {
        try {
          const checkFamily = font.variable && font.source === "fontsource" ? `${font.name} Variable` : font.name;
          await document.fonts.load(`16px "${checkFamily}"`);
        } catch {
          // Ignorar error de document.fonts.load (algunos navegadores no implementan sintaxis completa)
        }
      }
      loadedFontIds.add(font.id);
      return font;
    } catch (err) {
      console.warn(`[fonts] Error en la carga perezosa de la fuente "${font.name}":`, err);
      return null;
    }
  })();

  fontLoadingPromises.set(fontId, promise);
  return promise;
}

/**
 * Devuelve la pila CSS canónica para font-family.
 * Para paquetes de Fontsource variables, incluye tanto "Nombre Variable" como "Nombre" y el fallback.
 */
export function getFontCssFamily(font) {
  if (!font) return "'Inter', sans-serif";
  if (font.variable && font.source === "fontsource") {
    return `"${font.name} Variable", "${font.name}", ${font.fallback}`;
  }
  return `"${font.name}", ${font.fallback}`;
}

/**
 * Comprueba si una fuente ya ha sido cargada en memoria.
 */
export function isFontLoaded(fontId) {
  return loadedFontIds.has(fontId);
}

/**
 * Obtiene la definición de una fuente por ID o nombre.
 */
export function getFont(idOrName) {
  if (!idOrName) return null;
  const lower = String(idOrName).toLowerCase();
  return (
    FONT_REGISTRY.find(
      (f) => f.id === lower || f.name.toLowerCase() === lower
    ) || null
  );
}

/**
 * Retorna la lista completa del registro.
 */
export function getAllFonts() {
  return FONT_REGISTRY;
}

/**
 * Normaliza texto para búsqueda insensible a acentos, mayúsculas y diacríticos.
 */
export function normalizeSearchText(text) {
  if (!text) return "";
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Buscador con debounce y filtros avanzados.
 */
export function searchFonts(query = "", { category = "all", variableOnly = false, favorites = [] } = {}) {
  const normQuery = normalizeSearchText(query);

  return FONT_REGISTRY.filter((font) => {
    // 1. Filtro por categoría
    if (category && category !== "all") {
      if (category === "favorites") {
        if (!favorites.includes(font.id)) return false;
      } else if (category === "premium") {
        if (font.category !== "premium") return false;
      } else if (font.category !== category) {
        return false;
      }
    }

    // 2. Filtro solo variables
    if (variableOnly && !font.variable) {
      return false;
    }

    // 3. Filtro por texto
    if (!normQuery) return true;

    const normName = normalizeSearchText(font.name);
    const normAlias = normalizeSearchText(font.alias);
    const normCategory = normalizeSearchText(font.category);
    const tagsMatch = (font.tags || []).some((t) => normalizeSearchText(t).includes(normQuery));

    return (
      normName.includes(normQuery) ||
      normAlias.includes(normQuery) ||
      normCategory.includes(normQuery) ||
      tagsMatch
    );
  });
}

/**
 * Precarga automáticamente todas las fuentes utilizadas en un documento / página.
 */
export function preloadUsedFonts(pageData) {
  if (!pageData || typeof window === "undefined") return Promise.resolve();
  const fontIdsToLoad = new Set();

  const scanObject = (obj) => {
    if (!obj || typeof obj !== "object") return;
    if (typeof obj.fontFamily === "string") {
      const match = getFont(obj.fontFamily);
      if (match) fontIdsToLoad.add(match.id);
    }
    for (const key of Object.keys(obj)) {
      scanObject(obj[key]);
    }
  };

  scanObject(pageData);
  return Promise.all([...fontIdsToLoad].map((id) => loadFont(id)));
}
