/**
 * ==============================================================================
 * CHATBOT MODULE - CLIENT DOM EXTRACTOR (dom-extractor.js)
 * ==============================================================================
 * Utilidad de navegador en JavaScript puro (Universal ESM / CommonJS / Browser)
 * optimizada para ULTRA-BAJA LATENCIA Y MÁXIMA SEGURIDAD:
 *
 * Directivas de Seguridad & No-Filtrado:
 * 1. NUNCA extrae contraseñas, modales de administrador, claves secretas ni
 *    campos de tarjetas bancarias.
 * 2. Extrae estrictamente la información PÚBLICA VISIBLE en tiempo real para
 *    el usuario: nombres de producto, precios, tallas, opiniones, plazos de envío.
 * 3. Inviolabilidad del DOM: Clona el nodo de contenido para evitar mutaciones.
 * 4. Caché inteligente por URL con deduplicación de texto repetitivo.
 * 5. 100% seguro contra SSR en Next.js.
 * ==============================================================================
 */

let domCache = {
  url: '',
  timestamp: 0,
  data: null,
};

const DOM_CACHE_TTL_MS = 15000; // 15 segundos de vigencia mientras la URL no cambie

/**
 * Selectores que NUNCA deben ser extraídos bajo ninguna circunstancia (Seguridad & Ruido)
 */
const DEFAULT_IGNORE_SELECTORS = [
  // Elementos técnicos de ruido
  'script',
  'style',
  'noscript',
  'template',
  'iframe',
  'svg',
  'canvas',
  'video',
  'audio',

  // Navegación repetitiva (el LLM ya la conoce en su knowledge base)
  'nav',
  'header',
  'footer',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',

  // El propio widget del chatbot / asistente
  '#chatbot-floating-root',
  '#pantera-assistant-root',
  '.chatbot-floating-root',
  '[data-chatbot-ignore]',
  '[data-pantera-ignore]',
  '[aria-hidden="true"]',
  '[hidden]',
  '.sr-only',
  '.visually-hidden',

  // 🛡️ SEGURIDAD ESTRICTA: Prohibido extraer credenciales o modales de administración
  'input[type="password"]',
  'input[autocomplete*="cc-"]',
  'input[name*="password"]',
  'input[name*="secret"]',
  'input[name*="card"]',
  'input[name*="cvv"]',
  'input[name*="cvc"]',
  'input[name*="cardnumber"]',
  '.stripe-element',
  '.ElementsApp',
  '#card-element',
  '[data-stripe]',
  '[data-elements-stable-field-name]',
  '[data-admin]',
  '[data-admin-secret]',
  '[data-private]',
  '[data-sensitive]',
  '#admin-claim-modal',
  '.admin-claim',
  '.admin-key',
  '.admin-auth',
  '[data-testid*="admin"]',
  'form[action*="login"]',
  'form[action*="admin"]',
];

/**
 * Selectores jerárquicos para ubicar el contenido principal visible de la página
 */
const DEFAULT_MAIN_SELECTORS = [
  'main',
  '[role="main"]',
  '#main-content',
  '#main',
  '#content',
  '#__next > div > main',
  '#__next',
  'body',
];

/**
 * Extrae y comprime el contenido visible del DOM para el LLM en tiempo real.
 *
 * @param {Object} options Opciones de configuración
 * @param {number} [options.maxLength=3000] Límite de caracteres
 * @param {boolean} [options.forceRefresh=false] Forzar re-escaneo
 * @param {string[]} [options.customIgnoreSelectors=[]] Selectores adicionales
 * @returns {Object|null} Información visible estructurada
 */
function extractVisibleDOMContent(options = {}) {
  // Verificación de seguridad para SSR
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  const {
    maxLength = 3000,
    forceRefresh = false,
    customIgnoreSelectors = [],
  } = options;

  const currentHref = window.location.href;
  const now = Date.now();

  if (
    !forceRefresh &&
    domCache.data &&
    domCache.url === currentHref &&
    now - domCache.timestamp < DOM_CACHE_TTL_MS
  ) {
    return domCache.data;
  }

  try {
    let mainContainer = null;
    for (const selector of DEFAULT_MAIN_SELECTORS) {
      const el = document.querySelector(selector);
      if (el && el.innerText && el.innerText.trim().length > 0) {
        mainContainer = el;
        break;
      }
    }

    if (!mainContainer) {
      mainContainer = document.body;
    }

    // Clonación profunda
    const clone = mainContainer.cloneNode(true);

    // Eliminar selectores prohibidos y de ruido
    const ignoreList = [...DEFAULT_IGNORE_SELECTORS, ...customIgnoreSelectors];
    const combinedSelector = ignoreList.join(', ');

    const elementsToRemove = clone.querySelectorAll(combinedSelector);
    elementsToRemove.forEach((node) => {
      if (node && node.parentNode) {
        node.parentNode.removeChild(node);
      }
    });

    // Encabezados visibles clave (H1, H2, H3)
    const headings = [];
    const headingNodes = clone.querySelectorAll('h1, h2, h3');
    headingNodes.forEach((h) => {
      const text = (h.textContent || '').trim();
      if (text.length > 0 && text.length < 120) {
        headings.push({
          level: h.tagName.toLowerCase(),
          text,
        });
      }
    });

    // Detectar elementos con precios (€ / EUR)
    const priceNodes = [];
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    let currentNode;
    while ((currentNode = walker.nextNode())) {
      const val = currentNode.nodeValue;
      if (val && (val.includes('€') || val.includes('EUR') || /[\d]+[.,][\d]{2}/.test(val))) {
        const pText = val.trim();
        if (pText.length < 50 && !priceNodes.includes(pText)) {
          priceNodes.push(pText);
        }
      }
    }

    // Normalizar texto visible
    let rawText = clone.innerText || clone.textContent || '';
    const seenLines = new Set();
    const uniqueLines = [];
    const rawLines = rawText.split(/\r?\n/);

    for (const line of rawLines) {
      const trimmed = line.replace(/[ \t]+/g, ' ').trim();
      if (!trimmed) {
        if (uniqueLines[uniqueLines.length - 1] !== '') {
          uniqueLines.push('');
        }
        continue;
      }
      if (trimmed.length > 15 && seenLines.has(trimmed.toLowerCase())) {
        continue;
      }
      seenLines.add(trimmed.toLowerCase());
      uniqueLines.push(trimmed);
    }

    let cleanText = uniqueLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

    if (cleanText.length > maxLength) {
      cleanText = cleanText.substring(0, maxLength) + '...';
    }

    const metaDescriptionEl = document.querySelector('meta[name="description"]');
    const metaDescription = metaDescriptionEl ? metaDescriptionEl.getAttribute('content') || '' : '';

    const result = {
      success: true,
      url: currentHref,
      pathname: window.location.pathname,
      search: window.location.search || '',
      pageTitle: document.title || '',
      metaDescription: metaDescription.trim(),
      headings: headings.slice(0, 6),
      visiblePrices: priceNodes.slice(0, 8),
      cleanText: cleanText,
      charCount: cleanText.length,
      extractedAt: new Date().toISOString(),
      fromCache: false,
    };

    domCache = {
      url: currentHref,
      timestamp: now,
      data: { ...result, fromCache: true },
    };

    return result;
  } catch (error) {
    console.error('[chatbot-module:dom-extractor] Error al extraer contenido:', error);
    return {
      success: false,
      pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
      error: error.message,
      cleanText: '',
      headings: [],
      fromCache: false,
    };
  }
}

/**
 * Formatea el contexto extraído del DOM en un bloque compacto para el prompt
 */
function formatDOMContextForPrompt(domContext) {
  if (!domContext || !domContext.cleanText) {
    return '';
  }

  const parts = [];
  parts.push(`[PÁGINA VISIBLE ACTUAL: ${domContext.pathname}${domContext.pageTitle ? ` | Título: "${domContext.pageTitle}"` : ''}]`);

  if (domContext.headings && domContext.headings.length > 0) {
    parts.push(`[SECCIONES EN PANTALLA]: ${domContext.headings.map((h) => h.text).join(' • ')}`);
  }

  if (domContext.visiblePrices && domContext.visiblePrices.length > 0) {
    parts.push(`[PRECIOS/IMPORTES VISIBLES]: ${domContext.visiblePrices.join(' | ')}`);
  }

  parts.push(`[TEXTO VISIBLE EN PANTALLA]:\n"""\n${domContext.cleanText}\n"""`);

  return parts.join('\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    extractVisibleDOMContent,
    formatDOMContextForPrompt,
    DEFAULT_IGNORE_SELECTORS,
    DEFAULT_MAIN_SELECTORS,
  };
}

if (typeof window !== 'undefined') {
  window.__extractVisibleDOMContent = extractVisibleDOMContent;
}
