/**
 * Canonical Content Schema for Homepage Visual Builder
 * Hierarchy: Page -> Sections -> Containers -> Elements
 */
import { normalizeElement, normalizeSection, normalizePageData } from './viewport.js';

export const ELEMENT_TYPES = {
  HEADING: 'heading',
  PARAGRAPH: 'paragraph',
  TEXT: 'text', // alias for backward compatibility
  RICH_TEXT: 'rich_text',
  BUTTON: 'button',
  BUTTON_SVG: 'button_svg',
  BUTTON_GROUP: 'button_group',
  SEARCH: 'search',
  IMAGE: 'image',
  VIDEO: 'video',
  ICON: 'icon',
  LOGO: 'logo',
  DIVIDER: 'divider',
  SPACER: 'spacer',
  BADGE: 'badge',
  QUOTE: 'quote',
  STATISTIC: 'statistic',
  ACCORDION: 'accordion',
  PRODUCT_GRID: 'product_grid',
  CATEGORY_GRID: 'category_grid',
  COMPLEX: 'complex',
};

export const SECTION_TYPES = {
  HERO: 'hero',
  HERO_IMAGE: 'hero_image',
  HERO_VIDEO: 'hero_video',
  BANNER: 'banner',
  TEXT_IMAGE: 'text_image',
  IMAGE_TEXT: 'image_text',
  TWO_COLUMNS: 'two_columns',
  THREE_COLUMNS: 'three_columns',
  GRID: 'grid',
  GALLERY: 'gallery',
  FEATURED_PRODUCTS: 'featured_products',
  ON_DEMAND_PRODUCTS: 'on_demand_products',
  CATEGORIES: 'categories',
  CTA: 'cta',
  TESTIMONIALS: 'testimonials',
  FAQ: 'faq',
  STATISTICS: 'statistics',
  NEWSLETTER: 'newsletter',
  DIVIDER: 'divider',
  SPACER: 'spacer',
  BLANK: 'blank',
  BENTO_GRID: 'bento_grid',
  INTERACTIVE_COMPLEX: 'interactive-complex',
  JAGUAR_PAW: 'jaguar_paw',
  BLACK_FRIDAY: 'black_friday',
  BRAND_MARQUEE: 'brand_marquee',
  BRANDS: 'brands',
  ABOUT_LETTER: 'about_letter',
  YGT_HERO: 'ygt_hero',
  FACETS_PREVIEW: 'facets_preview',
  YGT_PILLARS: 'ygt_pillars',
  YGT_CTA: 'ygt_cta',
};

export const ANIMATION_TYPES = {
  NONE: 'none',
  SUBTLE: 'subtle',
  TACTILE: 'tactile',
  FADE_UP: 'fade-up',
  SUBTLE_SCALE: 'subtle-scale',
  PARALLAX_SLOW: 'parallax-slow',
};

export const SURFACE_TYPES = {
  DEFAULT: 'default',
  TRANSLUCENT: 'translucent',
  LIQUID_GLASS: 'liquid_glass',
  SOLID: 'solid',
  GLASS_REGULAR: 'glass_regular',
  GLASS_CLEAR: 'glass_clear',
  GLASS_DARK: 'glass_dark',
};

export function generateId(prefix = 'el') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
}

/**
 * Creates an atomic element based on preset type
 */
export function createElementPreset(type, overrides = {}) {
  const id = overrides.id || generateId('el');

  const baseElement = {
    id,
    type,
    content: {},
    style: {},
    responsive: { hideOnMobile: false, hideOnDesktop: false },
    visibility: { active: true },
    animation: { type: 'none' },
    link: null,
    ...overrides,
  };

  let rawElement;

  switch (type) {
    case ELEMENT_TYPES.HEADING:
      rawElement = {
        ...baseElement,
        content: { text: 'Título de la Sección', level: 'h2', ...overrides.content },
        style: { typography: 'font-extrabold tracking-tight', color: '#111827', textColor: '#111827', alignment: 'center', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.PARAGRAPH:
    case ELEMENT_TYPES.TEXT:
      rawElement = {
        ...baseElement,
        type: ELEMENT_TYPES.PARAGRAPH,
        content: { text: 'Escribe aquí un texto o descripción detallada para tus clientes.', ...overrides.content },
        style: { typography: 'font-normal', color: '#4b5563', textColor: '#4b5563', alignment: 'center', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.RICH_TEXT:
      rawElement = {
        ...baseElement,
        content: { html: '<p>Este es un bloque con <strong>formato enriquecido</strong> y múltiples párrafos.</p>', ...overrides.content },
        style: { typography: 'leading-relaxed', color: '#374151', textColor: '#374151', alignment: 'left', ...overrides.style },
      };
      break;

    case 'button_svg':
    case ELEMENT_TYPES.BUTTON_SVG:
      rawElement = {
        ...baseElement,
        type: ELEMENT_TYPES.BUTTON,
        content: {
          text: '',
          ariaLabel: 'Botón de acción',
          buttonFormat: 'svg_only',
          svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
          svgHeight: '28px',
          svgWidth: 'auto',
          svgColorMode: 'current',
          ...overrides.content,
        },
        style: {
          buttonFormat: 'svg_only',
          buttonShape: 'none',
          isPureSvg: true,
          surface: 'transparent',
          hasArrow: false,
          ...overrides.style,
        },
        link: { url: '/categories', openInNewTab: false, ...overrides.link },
      };
      break;
    case ELEMENT_TYPES.BUTTON:
      rawElement = {
        ...baseElement,
        content: { text: 'Ver Catálogo', ...overrides.content },
        style: { backgroundColor: '#171717', textColor: '#ffffff', typography: 'font-semibold shadow-sm transition-colors', ...overrides.style },
        link: { url: '/categories', openInNewTab: false, ...overrides.link },
      };
      break;

    case ELEMENT_TYPES.BUTTON_GROUP:
      rawElement = {
        ...baseElement,
        content: {
          buttons: [
            { id: generateId('btn'), text: 'Comprar Ahora', url: '/categories', style: 'bg-black text-white hover:bg-gray-800', backgroundColor: '#000000', textColor: '#ffffff' },
            { id: generateId('btn'), text: 'Saber Más', url: '/about', style: 'bg-white text-gray-900 border border-gray-300 hover:bg-gray-50', backgroundColor: '#ffffff', textColor: '#111827' }
          ],
          ...overrides.content
        },
        style: { alignment: 'center', gap: 'gap-3', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.SEARCH:
      rawElement = {
        ...baseElement,
        type: ELEMENT_TYPES.SEARCH,
        content: {
          placeholder: 'Buscar productos...',
          buttonText: 'Buscar',
          ...overrides.content,
        },
        style: {
          buttonShape: 'redondo', // 'redondo', 'redondeado', 'cuadrado'
          size: 'md', // 'sm', 'md', 'lg'
          alignment: 'center',
          maxWidth: 'max-w-md',
          backgroundColor: '#ffffff',
          textColor: '#111827',
          buttonBgColor: '#000000',
          buttonTextColor: '#ffffff',
          showButton: true,
          showIcon: true,
          ...overrides.style,
        },
        link: { url: '/search', openInNewTab: false, ...overrides.link },
      };
      break;

    case ELEMENT_TYPES.IMAGE:
      rawElement = {
        ...baseElement,
        content: {
          src: '',
          alt: 'Imagen de tienda',
          ...overrides.content
        },
        style: { borderRadius: 'rounded-xl', maxHeight: 'max-h-[450px]', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.VIDEO:
      rawElement = {
        ...baseElement,
        content: {
          src: 'https://www.w3schools.com/html/mov_bbb.mp4',
          autoplay: true,
          loop: true,
          muted: true,
          ...overrides.content
        },
        style: { borderRadius: 'rounded-xl', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.ICON:
      rawElement = {
        ...baseElement,
        content: { iconName: 'Sparkles', ...overrides.content },
        style: { size: 'w-8 h-8', color: '#111827', textColor: '#111827', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.LOGO:
      rawElement = {
        ...baseElement,
        content: { src: '', text: 'MARCA', ...overrides.content },
        style: { typography: 'font-bold tracking-widest uppercase', color: '#111827', textColor: '#111827', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.DIVIDER:
      rawElement = {
        ...baseElement,
        style: { borderStyle: 'border-t border-gray-200 my-8', width: 'w-full', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.SPACER:
      rawElement = {
        ...baseElement,
        style: { height: 'h-12', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.BADGE:
      rawElement = {
        ...baseElement,
        content: { text: 'Novedad', ...overrides.content },
        style: { backgroundColor: '#171717', textColor: '#ffffff', typography: 'font-semibold rounded-full', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.QUOTE:
      rawElement = {
        ...baseElement,
        content: { text: '“La moda pasa de moda, el estilo jamás.”', author: 'Coco Chanel', ...overrides.content },
        style: { typography: 'italic font-serif', color: '#1f2937', textColor: '#1f2937', alignment: 'center', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.STATISTIC:
      rawElement = {
        ...baseElement,
        content: { number: '+10.000', label: 'Clientes Satisfechos', ...overrides.content },
        style: { numberTypography: 'text-4xl font-extrabold', labelTypography: 'text-sm font-medium', color: '#111827', textColor: '#111827', alignment: 'center', ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.ACCORDION:
      rawElement = {
        ...baseElement,
        content: {
          items: [
            { question: '¿Cuánto tardan los envíos?', answer: 'Los envíos estándar tardan entre 24 y 48 horas laborables en península.' },
            { question: '¿Cuál es la política de devoluciones?', answer: 'Dispones de 14 días naturales garantizados desde la recepción conforme a la política oficial de devoluciones de la tienda.' }
          ],
          ...overrides.content
        },
        style: { ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.PRODUCT_GRID:
      rawElement = {
        ...baseElement,
        content: { query: 'featured', limit: 8, ...overrides.content },
        style: { ...overrides.style },
      };
      break;

    case ELEMENT_TYPES.CATEGORY_GRID:
      rawElement = {
        ...baseElement,
        content: { ...overrides.content },
        style: { ...overrides.style },
      };
      break;

    case 'complex_real_reviews':
      rawElement = {
        ...baseElement,
        type: ELEMENT_TYPES.COMPLEX,
        complexType: 'real_reviews',
        category: 'complex',
        name: overrides.name || 'Reseñas Reales de Clientes',
        content: {
          title: overrides.name || 'Reseñas Reales de Clientes',
          ...overrides.content,
        },
        style: { ...overrides.style },
        metadata: { maxItems: 12, ...overrides.metadata },
      };
      break;

    case 'complex_black_friday':
      rawElement = {
        ...baseElement,
        type: ELEMENT_TYPES.COMPLEX,
        complexType: 'black_friday',
        category: 'complex',
        name: overrides.name || 'Edición Black Friday',
        content: {
          title: overrides.name || 'Edición Black Friday',
          ...overrides.content,
        },
        style: { ...overrides.style },
        metadata: { accentColor: '#FF5E00', productIds: [], ...overrides.metadata },
      };
      break;

    case 'complex':
    case ELEMENT_TYPES.COMPLEX:
      rawElement = {
        ...baseElement,
        type: 'complex',
        complexType: overrides.complexType || 'experience_orbit',
        category: 'complex',
        name: overrides.name || 'Elemento Complejo',
        content: { title: overrides.name || 'Elemento Complejo', ...overrides.content },
        style: { ...overrides.style },
        metadata: { ...overrides.metadata },
      };
      break;

    default:
      rawElement = baseElement;
      break;
  }

  return normalizeElement(rawElement);
}

/**
 * Creates a section based on one of the 20 preset types
 */
export function createSectionPreset(type, customName, overrides = {}) {
  const options = (typeof customName === 'object' && customName !== null) ? customName : (overrides || {});
  const sectionName = typeof customName === 'string' ? customName : (options.name || null);

  const sectionId = options.id || generateId('sec');
  const containerId = generateId('cont');

  const baseSection = {
    id: sectionId,
    name: sectionName || type,
    type,
    order: 0,
    visibility: { desktop: true, mobile: true },
    style: { backgroundColor: '#ffffff', paddingY: 'py-12 sm:py-16' },
    animation: { type: 'none' },
    containers: [],
  };

  const rawSection = (() => {
    switch (type) {
      case SECTION_TYPES.HERO:
      return {
        ...baseSection,
        name: customName || 'Banner Principal',
        style: {
          backgroundColor: '#090d16',
          paddingY: 'py-24 sm:py-36',
          ambientGlow: true,
          backgroundType: 'pattern',
          surface: 'default',
          patternType: 'dots',
          patternColor: '#6f64a6'
        },
        containers: [
          {
            id: containerId,
            layout: 'stack',
            style: { maxWidth: 'max-w-4xl', alignItems: 'center', justifyContent: 'center' },
            responsive: { mobileLayout: 'flex-col' },
            elements: [
              createElementPreset(ELEMENT_TYPES.BADGE, {
                content: { text: 'Puro Reset • Ropa & Calzado' },
                style: {
                  backgroundColor: 'bg-white/10 text-emerald-300 border border-emerald-500/30',
                  typography: 'px-4 py-1.5 text-[11px] font-medium tracking-[0.2em] uppercase rounded-full mb-6',
                  alignment: 'left'
                }
              }),
              createElementPreset(ELEMENT_TYPES.HEADING, {
                content: { text: 'Resetear armarios\nsin vaciar bolsillos.', level: 'h2' },
                style: {
                  typography: 'text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight leading-[1.08]',
                  color: 'text-white',
                  alignment: 'left'
                }
              }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, {
                content: { text: 'Moda urbana y calzado de primeras marcas a precios competitivos. Pequeño comercio con servicio cercano.' },
                style: {
                  typography: 'text-lg sm:text-xl font-light text-neutral-300 max-w-2xl mx-auto leading-relaxed mt-5 mb-8',
                  color: 'text-neutral-300',
                  alignment: 'left'
                }
              }),
              createElementPreset(ELEMENT_TYPES.BUTTON, {
                content: { text: 'Explorar Colección' },
                style: {
                  buttonShape: 'redondo',
                  buttonSize: 'lg',
                  backgroundColor: 'bg-white text-neutral-900 hover:bg-neutral-100 shadow-md',
                  typography: 'px-6 py-3 font-semibold text-sm rounded-md shadow-sm transition-colors',
                  hasArrow: true,
                  alignment: 'left'
                },
                link: { url: '/categories', openInNewTab: false }
              }),
            ]
          }
        ]
      };

    case SECTION_TYPES.HERO_IMAGE:
      return {
        ...baseSection,
        name: customName || 'Hero con Imagen',
        style: { backgroundColor: '#f9fafb', paddingY: 'py-16 sm:py-24' },
        containers: [
          {
            id: containerId,
            layout: 'grid-2',
            style: { maxWidth: 'max-w-7xl', alignItems: 'center' },
            responsive: { mobileLayout: 'flex-col' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'La Nueva Forma de Vestir' }, style: { typography: 'text-4xl sm:text-5xl font-extrabold tracking-tight', color: 'text-gray-900', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Prendas confeccionadas a mano cuidando cada detalle para ofrecer la máxima comodidad.' }, style: { typography: 'text-lg text-gray-600 my-4', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.BUTTON, { content: { text: 'Ver Catálogo Completo' }, link: { url: '/categories' } }),
              createElementPreset(ELEMENT_TYPES.IMAGE, { content: { src: '', alt: 'Colección de moda' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.HERO_VIDEO:
      return {
        ...baseSection,
        name: customName || 'Hero Video',
        style: { backgroundColor: '#000000', paddingY: 'py-20 sm:py-28' },
        containers: [
          {
            id: containerId,
            layout: 'stack',
            style: { maxWidth: 'max-w-5xl' },
            responsive: { mobileLayout: 'flex-col' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Siente la Experiencia' }, style: { typography: 'text-4xl sm:text-6xl font-extrabold tracking-tight', color: 'text-white', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.VIDEO, { content: { src: 'https://www.w3schools.com/html/mov_bbb.mp4' } }),
              createElementPreset(ELEMENT_TYPES.BUTTON, { content: { text: 'Comprar Ahora' }, style: { backgroundColor: 'bg-white text-black hover:bg-gray-100 mt-6', typography: 'px-8 py-3 text-base font-semibold rounded-md' }, link: { url: '/categories' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.BANNER:
      return {
        ...baseSection,
        name: customName || 'Cartel Promocional',
        style: {
          backgroundColor: '#0f172a',
          paddingY: 'py-20 sm:py-28',
          paddingBottom: 74,
          backgroundType: 'interactive_gradient',
          surface: 'default',
          gradientFrom: '#0f172a',
          gradientTo: '#cce0ff'
        },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-4xl', alignItems: 'center' },
            responsive: { mobileLayout: 'flex-col' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, {
                content: { text: 'Envío Gratis en Pedidos > 50€', level: 'h2' },
                style: {
                  typography: 'text-3xl sm:text-4xl lg:text-5xl',
                  color: '#20283c',
                  textColor: '#20283c',
                  size: 'md',
                  customFontSize: '',
                  alignment: 'center'
                }
              }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, {
                content: { text: 'Entrega prioritaria en 24-48 horas con embalaje ecológico y política de devolución gratuita durante 30 días.' },
                style: {
                  typography: 'text-base sm:text-lg text-neutral-500 max-w-xl mx-auto mt-3 mb-8',
                  color: 'text-gray-600',
                  alignment: 'center'
                }
              }),
              createElementPreset(ELEMENT_TYPES.BUTTON, {
                content: { text: 'Ver Ofertas y Ventajas' },
                style: {
                  backgroundColor: 'bg-neutral-900 text-white hover:bg-black shadow-md',
                  typography: 'px-6 py-3 font-semibold text-sm rounded-md shadow-sm transition-colors',
                  buttonShape: 'redondo',
                  buttonSize: 'lg',
                  hasArrow: true,
                  alignment: 'center'
                },
                link: { url: '/categories', openInNewTab: false }
              })
            ]
          }
        ]
      };

    case SECTION_TYPES.TEXT_IMAGE:
      return {
        ...baseSection,
        name: customName || 'Texto + Imagen',
        containers: [
          {
            id: containerId,
            layout: 'grid-2',
            style: { maxWidth: 'max-w-7xl', alignItems: 'center' },
            responsive: { mobileLayout: 'flex-col' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Calidad Artesanal Garantizada' }, style: { typography: 'text-3xl font-bold', color: 'text-gray-900', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Trabajamos con talleres locales y tejidos orgánicos certificados para que cada prenda dure años en tu armario.' }, style: { typography: 'text-base text-gray-600 my-4', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.BUTTON, { content: { text: 'Conoce Nuestra Historia' }, link: { url: '/about' } }),
              createElementPreset(ELEMENT_TYPES.IMAGE, { content: { src: '', alt: 'Taller artesanal' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.IMAGE_TEXT:
      return {
        ...baseSection,
        name: customName || 'Imagen + Texto',
        containers: [
          {
            id: containerId,
            layout: 'grid-2',
            style: { maxWidth: 'max-w-7xl', alignItems: 'center' },
            responsive: { mobileLayout: 'flex-col' },
            elements: [
              createElementPreset(ELEMENT_TYPES.IMAGE, { content: { src: '', alt: 'Moda sostenible' } }),
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Diseñado para Tu Día a Día' }, style: { typography: 'text-3xl font-bold', color: 'text-gray-900', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Prendas versátiles que combinan estilo y funcionalidad sin renunciar a la máxima comodidad.' }, style: { typography: 'text-base text-gray-600 my-4', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.BUTTON, { content: { text: 'Descubrir Novedades' }, link: { url: '/categories' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.TWO_COLUMNS:
      return {
        ...baseSection,
        name: customName || 'Dos Columnas',
        containers: [
          {
            id: containerId,
            layout: 'grid-2',
            style: { maxWidth: 'max-w-7xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Columna Izquierda' }, style: { typography: 'text-2xl font-bold', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Contenido explicativo de la primera columna con detalles y descripciones.' }, style: { alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Columna Derecha' }, style: { typography: 'text-2xl font-bold', alignment: 'left' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Contenido explicativo de la segunda columna con más datos relevantes.' }, style: { alignment: 'left' } }),
            ]
          }
        ]
      };

    case SECTION_TYPES.THREE_COLUMNS:
      return {
        ...baseSection,
        name: customName || 'Tres Columnas',
        containers: [
          {
            id: containerId,
            layout: 'grid-3',
            style: { maxWidth: 'max-w-7xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: '1. Envíos Rápidos' }, style: { typography: 'text-xl font-bold', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Entrega en 24-48 horas en península.' }, style: { alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: '2. Pago Seguro' }, style: { typography: 'text-xl font-bold', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Transacciones 100% cifradas vía Stripe.' }, style: { alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: '3. Garantía Total' }, style: { typography: 'text-xl font-bold', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: '30 días de devolución sin preguntas.' }, style: { alignment: 'center' } }),
            ]
          }
        ]
      };

    case SECTION_TYPES.FEATURED_PRODUCTS:
      return {
        ...baseSection,
        name: customName || 'Productos Destacados',
        style: { alignment: 'center', blockSize: 'medium', maxWidth: 'max-w-7xl', paddingY: 'py-20 sm:py-28' },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-7xl', alignment: 'center' },
            elements: [
              createElementPreset(ELEMENT_TYPES.BADGE, { content: { text: 'SELECCIÓN DE TEMPORADA' }, style: { alignment: 'center', backgroundColor: 'bg-neutral-100 text-neutral-700 border border-neutral-200', typography: 'px-3.5 py-1 text-[10px] font-semibold tracking-[0.2em] uppercase rounded-full mb-3' } }),
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Nuestros Productos Destacados', level: 'h2' }, style: { typography: 'text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900', color: 'text-gray-900', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Una selección curada con los estándares más exigentes de manufactura y diseño contemporáneo.' }, style: { typography: 'text-base sm:text-lg text-neutral-500 max-w-2xl mx-auto mt-3 mb-8', color: 'text-gray-600', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PRODUCT_GRID, { content: { query: 'featured', limit: 8 }, style: { alignment: 'center', blockSize: 'medium', cardStyle: 'double_bezel' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.ON_DEMAND_PRODUCTS:
      return {
        ...baseSection,
        name: customName || 'Productos bajo pedido',
        style: { alignment: 'center', blockSize: 'medium', maxWidth: 'max-w-7xl', paddingY: 'py-20 sm:py-28' },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-7xl', alignment: 'center' },
            elements: [
              createElementPreset(ELEMENT_TYPES.BADGE, { content: { text: 'CONFECCIÓN BAJO ENCARGO' }, style: { alignment: 'center', backgroundColor: 'bg-amber-100 text-amber-800 border border-amber-200', typography: 'px-3.5 py-1 text-[10px] font-semibold tracking-[0.2em] uppercase rounded-full mb-3' } }),
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Productos bajo pedido', level: 'h2' }, style: { typography: 'text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900', color: 'text-gray-900', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Una selección exclusiva de prendas confeccionadas a mano bajo encargo sin producción en masa.' }, style: { typography: 'text-base sm:text-lg text-neutral-500 max-w-2xl mx-auto mt-3 mb-8', color: 'text-gray-600', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PRODUCT_GRID, { content: { query: 'on_demand', limit: 8 }, style: { alignment: 'center', blockSize: 'medium', cardStyle: 'double_bezel' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.CATEGORIES:
      return {
        ...baseSection,
        name: customName || 'Categorías Destacadas',
        style: { alignment: 'center', blockSize: 'enorme', maxWidth: 'max-w-7xl', paddingY: 'py-20 sm:py-28' },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-7xl', alignment: 'center' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Explorar por Categoría', level: 'h2' }, style: { typography: 'text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900', color: 'text-gray-900', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Encuentra las piezas esenciales navegando por nuestras líneas de diseño especializadas.' }, style: { typography: 'text-base sm:text-lg text-neutral-500 max-w-2xl mx-auto mt-3 mb-8', color: 'text-gray-600', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.CATEGORY_GRID, { content: {}, style: { alignment: 'center', blockSize: 'enorme', cardShape: 'cuadrado_sin_bordes' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.CTA:
      return {
        ...baseSection,
        name: customName || 'Llamada a la Acción (CTA)',
        style: { backgroundColor: '#111827', paddingY: 'py-16' },
        containers: [
          {
            id: containerId,
            layout: 'stack',
            style: { maxWidth: 'max-w-3xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: '¿Listo para renovar tu armario?' }, style: { typography: 'text-3xl sm:text-4xl font-bold', color: 'text-white', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Suscríbete ahora y recibe un 15% de descuento en tu primer pedido.' }, style: { typography: 'text-lg text-gray-300 my-4', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.BUTTON, { content: { text: 'Unirme y Ahorrar 15%' }, style: { backgroundColor: 'bg-white text-black hover:bg-gray-100', typography: 'px-8 py-3 text-base font-semibold rounded-md' }, link: { url: '/register' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.TESTIMONIALS:
      return {
        ...baseSection,
        name: customName || 'Reseñas y Testimonios Reales',
        style: { paddingY: 'py-16 sm:py-20' },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-6xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, {
                content: { text: 'Lo Que Opinan Nuestros Clientes', level: 'h2' },
                style: {
                  alignment: 'left',
                  color: '#111827',
                  textColor: '#111827',
                  colorLight: '#111827',
                  colorDark: '#f4f4f5',
                }
              }),
              createElementPreset(ELEMENT_TYPES.COMPLEX, {
                complexType: 'real_reviews',
                name: 'Reseñas Reales de Clientes',
                metadata: { maxItems: 12 }
              })
            ]
          }
        ]
      };

    case SECTION_TYPES.FAQ:
      return {
        ...baseSection,
        name: customName || 'Preguntas Frecuentes (FAQ)',
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-3xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Preguntas Frecuentes' } }),
              createElementPreset(ELEMENT_TYPES.ACCORDION)
            ]
          }
        ]
      };

    case SECTION_TYPES.STATISTICS:
      return {
        ...baseSection,
        name: customName || 'Estadísticas / Cifras',
        style: { backgroundColor: '#f3f4f6', paddingY: 'py-12' },
        containers: [
          {
            id: containerId,
            layout: 'grid-3',
            style: { maxWidth: 'max-w-6xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.STATISTIC, { content: { number: '10.000+', label: 'Prendas Vendidas' } }),
              createElementPreset(ELEMENT_TYPES.STATISTIC, { content: { number: '99.4%', label: 'Reseñas Positivas' } }),
              createElementPreset(ELEMENT_TYPES.STATISTIC, { content: { number: '24h', label: 'Tiempo Medio de Envío' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.NEWSLETTER:
      return {
        ...baseSection,
        name: customName || 'Boletín de Noticias (Newsletter)',
        style: { backgroundColor: '#111827', paddingY: 'py-16' },
        containers: [
          {
            id: containerId,
            layout: 'stack',
            style: { maxWidth: 'max-w-2xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Únete a Nuestra Comunidad' }, style: { typography: 'text-3xl font-bold', color: 'text-white', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Recibe noticias exclusivas, lanzamientos y descuentos VIP en tu bandeja de entrada.' }, style: { color: 'text-gray-300 mt-2 mb-6', alignment: 'center' } }),
              createElementPreset(ELEMENT_TYPES.BUTTON, { content: { text: 'Suscribirse Ahora' }, style: { backgroundColor: 'bg-white text-black hover:bg-gray-100', typography: 'px-6 py-2.5 font-semibold text-sm rounded-md' }, link: { url: '/register' } })
            ]
          }
        ]
      };

    case SECTION_TYPES.DIVIDER:
      return {
        ...baseSection,
        name: customName || 'Separador',
        style: { paddingY: 'py-4' },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-7xl' },
            elements: [createElementPreset(ELEMENT_TYPES.DIVIDER)]
          }
        ]
      };

    case SECTION_TYPES.SPACER:
      return {
        ...baseSection,
        name: customName || 'Espacio en Blanco',
        style: { paddingY: 'py-0' },
        containers: [
          {
            id: containerId,
            layout: 'flex-col',
            style: { maxWidth: 'max-w-7xl' },
            elements: [createElementPreset(ELEMENT_TYPES.SPACER, { style: { height: 'h-24' } })]
          }
        ]
      };

    case SECTION_TYPES.GRID:
    case SECTION_TYPES.GALLERY:
      return {
        ...baseSection,
        name: customName || 'Galería de Imágenes',
        containers: [
          {
            id: containerId,
            layout: 'grid-2',
            style: { maxWidth: 'max-w-7xl' },
            elements: [
              createElementPreset(ELEMENT_TYPES.IMAGE, { content: { src: '', alt: 'Foto 1' } }),
              createElementPreset(ELEMENT_TYPES.IMAGE, { content: { src: '', alt: 'Foto 2' } }),
            ]
          }
        ]
      };

    case SECTION_TYPES.BENTO_GRID:
      return {
        ...baseSection,
        type: SECTION_TYPES.BENTO_GRID,
        name: customName || 'Filosofía y Calidad',
        style: {
          backgroundColor: '#ffffff',
          paddingY: 'py-12 sm:py-16',
          paddingBottom: 31,
        },
        subtitle: 'La calidad no es un detalle, es la base de todo lo que creamos. Cada material, acabado y proceso sigue estándares de excelencia y sostenibilidad.',
        scrollReveal: {
          enabled: true,
          stagger: 0.15,
          duration: 1.2,
        },
        cards: [
          {
            id: generateId('card'),
            colSpan: 8,
            icon: 'zap',
            title: 'Materiales Nobles y Trazabilidad',
            description: 'Seleccionamos exclusivamente fibras orgánicas y materias primas certificadas. Tejidos de alto gramaje con acabados resistentes al paso del tiempo.',
            style: 'light',
          },
          {
            id: generateId('card'),
            colSpan: 4,
            icon: 'sparkles',
            title: 'Diseño Atemporal',
            description: 'Patrones concebidos para trascender temporadas y modas pasajeras con una caída impecable.',
            style: 'light',
            button: {
              enabled: true,
              text: 'Explorar catálogo',
              url: '/categories',
            }
          },
          {
            id: generateId('card'),
            colSpan: 12,
            icon: 'shield',
            title: 'Compromiso de Garantía Total',
            description: 'Cada pieza pasa por una rigurosa inspección individual antes del envío. Respaldamos cada compra con 30 días de prueba sin condiciones y devoluciones gratuitas.',
            style: 'dark',
          }
        ],
        containers: []
      };

    case SECTION_TYPES.JAGUAR_PAW:
    case 'jaguar_paw':
      return {
        ...baseSection,
        id: generateId('sec_jaguar'),
        type: SECTION_TYPES.JAGUAR_PAW,
        variant: 'jaguar-paw',
        name: sectionName || options.name || 'Huella Jaguar Interactiva',
        isComplex: true,
        antigravityLocked: true,
        visible: true,
        order: options.order ?? 2,
        visibility: {
          desktop: true,
          tablet: true,
          mobile: true,
          active: true,
        },
        responsive: {
          hideOnDesktop: false,
          hideOnTablet: false,
          hideOnMobile: false,
        },
        viewports: {
          desktop: { hidden: false },
          tablet: { hidden: false },
          mobile: { hidden: false },
        },
        style: {
          paddingY: "py-0",
          backgroundColor: "#060A14",
        },
        animation: {
          type: "none",
        },
        content: {
          text: options.content?.text || 'PURO RESET // DEPREDADOR',
          title: options.content?.title || 'PURO RESET // DEPREDADOR',
        },
        metadata: {
          text: options.metadata?.text || options.content?.text || 'PURO RESET // DEPREDADOR',
          flashColor: options.metadata?.flashColor || '#FF5E00',
        },
        containers: [],
      };

    case SECTION_TYPES.INTERACTIVE_COMPLEX:
      return {
        ...baseSection,
        type: SECTION_TYPES.INTERACTIVE_COMPLEX,
        variant: options.variant || 'experience-orbit',
        name: sectionName || options.name || 'Experiencia Interactiva Especializada',
        isComplex: true,
        antigravityLocked: true,
        visible: true,
        content: {
          eyebrow: options.content?.eyebrow || 'ARQUITECTURA & MATERIA',
          title: options.content?.title || 'Ingeniería Táctil y Presencia Espacial',
          description: options.content?.description || 'Exploración dimensional de materiales nobles y manufactura consciente en tiempo real.',
          ctaText: options.content?.ctaText || 'Descubrir Colección',
          ctaLink: options.content?.ctaLink || '/categories',
          ...(options.content || {}),
        },
        containers: [],
      };

    case SECTION_TYPES.BRAND_MARQUEE:
    case 'brand_marquee':
      return {
        ...baseSection,
        id: generateId('sec_marquee'),
        name: customName || 'Carrusel de Marcas',
        type: SECTION_TYPES.BRAND_MARQUEE,
        content: {
          badge: "COLECCIONES OFICIALES // MARCAS SELECCIONADAS",
          pill: "Deslizable • Toca o arrastra para explorar",
          title: "Streetwear & Deporte Global",
          linkText: "Ver todas las marcas",
          linkUrl: "/marcas",
          brandColors: {},
        },
        visibility: {
          desktop: true,
          mobile: true,
          active: true,
        },
        responsive: {
          hideOnDesktop: false,
          hideOnMobile: false,
        },
        style: {
          paddingY: 'py-0',
          backgroundColor: 'transparent',
        },
        containers: [],
      };

    case SECTION_TYPES.BRANDS:
    case 'brands':
      return {
        ...baseSection,
        id: generateId('sec_brands'),
        name: customName || 'Escaparate de Marcas',
        type: SECTION_TYPES.BRANDS,
        visibility: {
          desktop: true,
          mobile: true,
          active: true,
        },
        responsive: {
          hideOnDesktop: false,
          hideOnMobile: false,
        },
        style: {
          title: 'MARCAS DE CULTO',
          subtitle: 'Las marcas deportivas y de streetwear más influyentes del mundo. Iconos del rendimiento, la herencia clásica y la moda urbana contemporánea.',
          badge: 'COLECCIONES GLOBALES // PURO RESET',
          paddingY: 'py-16 sm:py-24',
          backgroundColor: '#060A14',
          brandBackgrounds: {},
        },
        animation: { type: 'none' },
        containers: [],
      };

    case SECTION_TYPES.BLACK_FRIDAY:
    case 'black_friday':
      return {
        ...baseSection,
        type: SECTION_TYPES.BLACK_FRIDAY,
        name: overrides.name || 'Edición Black Friday (Minimalista)',
        isComplex: true,
        antigravityLocked: true,
        variant: 'black-friday',
        visibility: overrides.visibility || {
          desktop: true,
          tablet: true,
          mobile: true,
          active: true,
        },
        viewports: overrides.viewports || {
          desktop: { hidden: false },
          tablet: { hidden: false },
          mobile: { hidden: false },
        },
        style: {
          paddingY: 'py-0',
          backgroundColor: 'transparent',
          ...overrides.style,
        },
        metadata: {
          complexType: 'black_friday',
          accentColor: '#FF5E00',
          productIds: [],
          ...overrides.metadata,
        },
        containers: [],
      };

      case SECTION_TYPES.BLANK:
      default:
        return {
          ...baseSection,
          name: customName || 'Sección en Blanco',
          containers: [
            {
              id: containerId,
              layout: 'flex-col',
              style: { maxWidth: 'max-w-7xl' },
              elements: [
                createElementPreset(ELEMENT_TYPES.HEADING, { content: { text: 'Sección Vacía' } }),
                createElementPreset(ELEMENT_TYPES.PARAGRAPH, { content: { text: 'Añade elementos desde el panel lateral izquierdo.' } })
              ]
            }
          ]
        };
    }
  })();

  return normalizeSection(rawSection);
}

/**
 * Deep clones an element generating a new ID
 */
export function cloneElement(element) {
  return normalizeElement(JSON.parse(JSON.stringify({
    ...element,
    id: generateId('el'),
  })));
}

/**
 * Deep clones a section, all its containers, and all its elements with new IDs
 */
export function cloneSection(section) {
  const cloned = JSON.parse(JSON.stringify(section));
  cloned.id = generateId('sec');
  cloned.name = `${section.name || 'Sección'} (Copia)`;
  cloned.containers = (cloned.containers || []).map((cont) => {
    return {
      ...cont,
      id: generateId('cont'),
      elements: (cont.elements || []).map((el) => normalizeElement({
        ...el,
        id: generateId('el'),
      })),
    };
  });
  return normalizeSection(cloned);
}

export const DEFAULT_CANONICAL_SECTIONS = [
  // 1. Hero Principal: El videojuego de tu vida
  {
    id: "sec_ygt_hero",
    name: "Hero: El Videojuego de tu Vida",
    type: "ygt_hero",
    order: 0,
    visibility: { desktop: true, tablet: true, mobile: true, active: true },
    responsive: { hideOnDesktop: false, hideOnTablet: false, hideOnMobile: false },
    style: {
      paddingY: "pt-16 sm:pt-24 lg:pt-32 pb-16 sm:pb-24",
      backgroundColor: "transparent",
      maxWidth: "max-w-[1440px]",
    },
    content: {
      tag: "Sistema de Vida · Auditoría de Hábitos",
      title: "El videojuego de tu vida.",
      subtitle: "Tú eliges en qué niveles subes. Solo para ti. Sin algoritmos de validación externa, sin métricas vacías ni comparación social.",
      manifesto: "Tú sabes la verdad, tú ves el progreso.",
      manifestoBadge: "YOU GOT THIS",
      ctaPrimaryText: "Iniciar Sesión con Google",
      ctaPrimaryUrl: "/login?redirect=/account",
      ctaSecondaryText: "Cómo funciona el sistema",
      ctaSecondaryUrl: "#como-funciona",
      note1: "Tus datos pertenecen a tu UID privado de Firebase",
      note2: "Sincronización instantánea de Google Calendar",
    },
    containers: [
      {
        id: "cont_ygt_hero_main",
        layout: "flex-col",
        style: { maxWidth: "max-w-4xl" },
        elements: [
          {
            id: "el_ygt_hero_tag",
            type: "badge",
            content: { text: "Sistema de Vida · Auditoría de Hábitos" },
            style: { typography: "font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.3em] text-neutral-500 dark:text-neutral-400 mb-3", alignment: "left" },
            visibility: { desktop: true, tablet: true, mobile: true, active: true },
          },
          {
            id: "el_ygt_hero_title",
            type: "heading",
            content: { text: "El videojuego de tu vida.", level: "h1" },
            style: { typography: "text-5xl sm:text-7xl lg:text-8xl font-black font-heading tracking-[-0.04em] uppercase text-neutral-950 dark:text-white leading-[0.94] mb-6", alignment: "left" },
            visibility: { desktop: true, tablet: true, mobile: true, active: true },
          },
          {
            id: "el_ygt_hero_desc",
            type: "paragraph",
            content: { text: "Tú eliges en qué niveles subes. Solo para ti. Sin algoritmos de validación externa, sin métricas vacías ni comparación social." },
            style: { typography: "text-lg sm:text-2xl font-light text-neutral-600 dark:text-neutral-300 leading-relaxed tracking-tight mb-4", alignment: "left" },
            visibility: { desktop: true, tablet: true, mobile: true, active: true },
          },
          {
            id: "el_ygt_hero_manifesto",
            type: "heading",
            content: { text: "Tú sabes la verdad, tú ves el progreso. // YOU GOT THIS", level: "h3" },
            style: { typography: "font-heading font-black text-xl sm:text-2xl uppercase tracking-tight text-neutral-950 dark:text-white mb-8", alignment: "left" },
            visibility: { desktop: true, tablet: true, mobile: true, active: true },
          },
          {
            id: "el_ygt_hero_cta_primary",
            type: "button",
            content: { text: "Iniciar Sesión con Google" },
            link: { url: "/login?redirect=/account" },
            style: { typography: "font-heading font-bold text-xs sm:text-sm tracking-wider uppercase", buttonShape: "rounded-full", buttonFormat: "filled" },
            visibility: { desktop: true, tablet: true, mobile: true, active: true },
          },
          {
            id: "el_ygt_hero_cta_secondary",
            type: "button",
            content: { text: "Cómo funciona el sistema" },
            link: { url: "#como-funciona" },
            style: { typography: "font-heading font-semibold text-xs sm:text-sm tracking-wider uppercase", buttonShape: "rounded-full", buttonFormat: "outline" },
            visibility: { desktop: true, tablet: true, mobile: true, active: true },
          },
        ],
      },
    ],
  },

  // 2. Demostración: Tablero de Niveles
  {
    id: "sec_ygt_dashboard",
    name: "Demostración: Tablero de Niveles",
    type: "facets_preview",
    order: 1,
    visibility: { desktop: true, tablet: true, mobile: true, active: true },
    responsive: { hideOnDesktop: false, hideOnTablet: false, hideOnMobile: false },
    style: { paddingY: "py-10 sm:py-16", maxWidth: "max-w-[1440px]" },
    content: {
      badge: "Tablero Personal de Niveles",
      title: "Tus Dimensiones & Niveles Reales",
      commitment: "88%",
      facets: [
        { name: "Universidad", level: "LVL 4", progress: 80, color: "blue", desc: "Álgebra Lineal, Algoritmos & Concurrencia." },
        { name: "Negocios", level: "LVL 3", progress: 65, color: "amber", desc: "Validación de clientes, prospección B2B & propuesta de valor." },
        { name: "Gimnasio", level: "LVL 2", progress: 45, color: "emerald", desc: "Rutina de empuje, sentadillas pesadas & movilidad articular." },
      ],
    },
    containers: [],
  },

  // 3. Pilares: Arquitectura del Hábito
  {
    id: "sec_ygt_pillars",
    name: "Pilares: Arquitectura del Hábito",
    type: "ygt_pillars",
    order: 2,
    visibility: { desktop: true, tablet: true, mobile: true, active: true },
    responsive: { hideOnDesktop: false, hideOnTablet: false, hideOnMobile: false },
    style: { paddingY: "py-20 sm:py-28", maxWidth: "max-w-[1440px]" },
    content: {
      eyebrow: "Arquitectura del Hábito",
      title: "Tres pilares fundamentales",
      pillars: [
        {
          num: "01",
          title: "Colecciones Intrínsecas",
          desc: "Crea tus dimensiones y proyectos (Universidad, Negocios, Salud...) y añade sub-apartados con nivel, fotos y notas. Todo queda vinculado a tu UID privado de Firebase. Nadie más puede ver tus áreas ni tus niveles.",
          tag: "Aislamiento por usuario",
        },
        {
          num: "02",
          title: "Sincronización Google Calendar",
          desc: "Al iniciar sesión con Google se importan automáticamente tus tareas y bloques agendados. Convierte lo que te propusiste hacer en un registro vivo, accionable y evaluable día a día.",
          tag: "OAuth 2.0 automático",
        },
        {
          num: "03",
          title: "Groq AI & Compromiso Real",
          desc: "Evalúa tus tareas con 3 estados claros: ✓ Completado, ➖ Medio (Línea Naranja), o ✗ Omitido. Groq AI analiza semánticamente la tarea y actualiza el nivel de la dimensión correspondiente.",
          tag: "Auditoría sin simulación",
        },
      ],
    },
    containers: [],
  },

  // 4. Banner CTA Final
  {
    id: "sec_ygt_cta",
    name: "Banner CTA: ¿Listo para subir de nivel?",
    type: "ygt_cta",
    order: 3,
    visibility: { desktop: true, tablet: true, mobile: true, active: true },
    responsive: { hideOnDesktop: false, hideOnTablet: false, hideOnMobile: false },
    style: { paddingY: "py-16 sm:py-24", maxWidth: "max-w-[1440px]" },
    content: {
      eyebrow: "Comienza Hoy Mismo",
      title: "¿Listo para subir de nivel tu propia vida?",
      subtitle: "Inicia sesión con tu cuenta de Google. Tu área personal es completamente gratuita, sin suscripciones y privada para ti.",
      buttonText: "Iniciar Sesión con Google",
      buttonUrl: "/login?redirect=/account",
    },
    containers: [],
  },
];

export function createDefaultHomePage() {
  return normalizePageData({
    id: 'home',
    slug: '/',
    version: 1,
    status: 'published',
    updatedAt: new Date().toISOString(),
    publishedAt: new Date().toISOString(),
    sections: JSON.parse(JSON.stringify(DEFAULT_CANONICAL_SECTIONS)),
  });
}
