import { db, auth, isFirebaseConfigured } from '@/lib/firebase/client';
import { doc, onSnapshot, getDoc, setDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

export const DEFAULT_CATALOG_CONFIG = {
  title: "Catálogo de Productos",
  subtitle: "Explora nuestra selección completa con envíos rápidos y garantía de calidad",
  backgroundColorLight: "",
  backgroundColorDark: "",
  categoryMarquee: {
    enabled: true,
    visibility: {
      desktop: true,
      tablet: true,
      mobile: true,
    },
  },
  banner: {
    enabled: false,
    text: "",
    bgColor: "#0f172a",
    textColor: "#ffffff",
  },
  layout: {
    columnsDesktop: 4, // 2 | 3 | 4 | 5
    columnsMobile: 2,  // 1 | 2
    gap: "normal",     // 'compact' | 'normal' | 'relaxed'
    filtersPosition: "sidebar", // 'sidebar' (lateral) | 'top' (barra superior)
    stickyFilters: true,
  },
  cards: {
    shape: "cuadrado_redondeado", // 'cuadrado_redondeado' | 'cuadrado_esquinas' | 'redondo'
    style: "double_bezel",        // 'double_bezel' | 'default' | 'flat' | 'bordered'
    showQuickAdd: true,
    showRating: true,
    showBadge: true,
    showCategoryPill: true,
    hoverEffect: "lift",          // 'lift' | 'zoom' | 'none'
    buttonBgColor: "",            // Color personalizado de fondo del botón rápido
    buttonTextColor: "",          // Color personalizado de texto del botón rápido
    buttonText: "",               // Texto personalizado del botón rápido (ej: "Añadir")
  },
  pagination: {
    itemsPerPage: 16,
  },
  updatedAt: new Date().toISOString(),
};


export function normalizeCatalogConfig(data, mode = 'published') {
  if (!data) return DEFAULT_CATALOG_CONFIG;
  const target = mode === 'published'
    ? (data.published || data.draft || data)
    : (data.draft || data.published || data);

  const cleanData = { ...(typeof data === 'object' ? data : {}) };
  delete cleanData.draft;
  delete cleanData.published;
  delete cleanData.pageData;
  delete cleanData.action;

  const cleanTarget = { ...(typeof target === 'object' ? target : {}) };
  delete cleanTarget.draft;
  delete cleanTarget.published;
  delete cleanTarget.pageData;
  delete cleanTarget.action;

  const rootData = (cleanData.banner || cleanData.cards || cleanData.layout || cleanData.title || cleanData.categoryMarquee) ? cleanData : {};
  const activeData = (cleanTarget.banner || cleanTarget.cards || cleanTarget.layout || cleanTarget.title || cleanTarget.categoryMarquee) ? cleanTarget : cleanData;

  const effectiveBgColor = activeData.banner?.bgColor || activeData.banner?.backgroundColor || rootData.banner?.bgColor || rootData.banner?.backgroundColor || DEFAULT_CATALOG_CONFIG.banner.bgColor;
  const effectiveTextColor = activeData.banner?.textColor || activeData.banner?.color || rootData.banner?.textColor || rootData.banner?.color || DEFAULT_CATALOG_CONFIG.banner.textColor;

  return {
    ...DEFAULT_CATALOG_CONFIG,
    ...rootData,
    ...activeData,
    title: activeData.title || rootData.title || DEFAULT_CATALOG_CONFIG.title,
    subtitle: activeData.subtitle || rootData.subtitle || DEFAULT_CATALOG_CONFIG.subtitle,
    header: {
      title: activeData.header?.title || activeData.title || rootData.header?.title || rootData.title || DEFAULT_CATALOG_CONFIG.title,
      subtitle: activeData.header?.subtitle || activeData.subtitle || rootData.header?.subtitle || rootData.subtitle || DEFAULT_CATALOG_CONFIG.subtitle,
    },
    categoryMarquee: {
      enabled: activeData.categoryMarquee?.enabled !== undefined
        ? Boolean(activeData.categoryMarquee.enabled)
        : rootData.categoryMarquee?.enabled !== undefined
        ? Boolean(rootData.categoryMarquee.enabled)
        : DEFAULT_CATALOG_CONFIG.categoryMarquee.enabled,
      visibility: {
        desktop: activeData.categoryMarquee?.visibility?.desktop !== undefined
          ? Boolean(activeData.categoryMarquee.visibility.desktop)
          : rootData.categoryMarquee?.visibility?.desktop !== undefined
          ? Boolean(rootData.categoryMarquee.visibility.desktop)
          : true,
        tablet: activeData.categoryMarquee?.visibility?.tablet !== undefined
          ? Boolean(activeData.categoryMarquee.visibility.tablet)
          : rootData.categoryMarquee?.visibility?.tablet !== undefined
          ? Boolean(rootData.categoryMarquee.visibility.tablet)
          : true,
        mobile: activeData.categoryMarquee?.visibility?.mobile !== undefined
          ? Boolean(activeData.categoryMarquee.visibility.mobile)
          : rootData.categoryMarquee?.visibility?.mobile !== undefined
          ? Boolean(rootData.categoryMarquee.visibility.mobile)
          : true,
      },
    },
    banner: {
      ...DEFAULT_CATALOG_CONFIG.banner,
      ...(rootData.banner || {}),
      ...(activeData.banner || {}),
      enabled: Boolean(activeData.banner?.enabled ?? rootData.banner?.enabled ?? false),
      text: typeof (activeData.banner?.text ?? rootData.banner?.text) === 'string'
        ? (activeData.banner?.text ?? rootData.banner?.text)
        : '',
      bgColor: effectiveBgColor,
      backgroundColor: effectiveBgColor,
      textColor: effectiveTextColor,
      color: effectiveTextColor,
    },
    layout: {
      ...DEFAULT_CATALOG_CONFIG.layout,
      ...(rootData.layout || {}),
      ...(activeData.layout || {}),
    },
    cards: {
      ...DEFAULT_CATALOG_CONFIG.cards,
      ...(rootData.cards || {}),
      ...(activeData.cards || {}),
    },
    backgroundColorLight: activeData.backgroundColorLight || rootData.backgroundColorLight || activeData.backgroundColor || rootData.backgroundColor || "",
    backgroundColorDark: activeData.backgroundColorDark || rootData.backgroundColorDark || "",
  };
}

/**
 * Resuelve el color de fondo del catálogo según el tema activo (claro u oscuro)
 */
export function getCatalogBackgroundColor(catalogConfig, isDark) {
  if (!catalogConfig) return undefined;
  if (isDark) {
    return catalogConfig.backgroundColorDark || catalogConfig.style?.backgroundColorDark || undefined;
  }
  return (
    catalogConfig.backgroundColorLight ||
    catalogConfig.style?.backgroundColorLight ||
    catalogConfig.backgroundColor ||
    catalogConfig.style?.backgroundColor ||
    undefined
  );
}

function ensureDevSeed() {
  if (isDevMode()) {
    const existing = devAdapter.getDoc('settings', 'catalog_config');
    if (!existing) {
      devAdapter.setDoc('settings', 'catalog_config', {
        id: 'catalog_config',
        ...DEFAULT_CATALOG_CONFIG,
        draft: DEFAULT_CATALOG_CONFIG,
        published: DEFAULT_CATALOG_CONFIG,
        updatedAt: new Date().toISOString(),
      });
      return DEFAULT_CATALOG_CONFIG;
    }
    return normalizeCatalogConfig(existing, 'published');
  }
  return null;
}

const catalogConfigCacheByMode = {};
const catalogConfigInFlightByMode = {};
const CATALOG_CLIENT_TTL_MS = 60_000;

/**
 * Realtime subscription to the catalog settings document
 */
export function subscribeCatalogSettings(callback, mode = 'published') {
  if (isDevMode()) {
    ensureDevSeed();
    const fetchAndCall = () => {
      const docData = devAdapter.getDoc('settings', 'catalog_config') || devAdapter.getDoc('pages', 'catalog');
      callback(normalizeCatalogConfig(docData, mode));
    };

    fetchAndCall();
    return devAdapter.subscribe('settings', fetchAndCall);
  }

  let active = true;

  if (catalogConfigCacheByMode[mode]?.data) {
    callback(catalogConfigCacheByMode[mode].data);
  }

  getCatalogSettings(mode)
    .then((cfg) => {
      if (active && cfg && typeof callback === 'function') {
        callback(cfg);
      }
    })
    .catch(() => {
      if (active && typeof callback === 'function') {
        callback(DEFAULT_CATALOG_CONFIG);
      }
    });

  const handleCustomUpdate = (e) => {
    if (!active) return;
    if (e.detail) {
      const normalized = normalizeCatalogConfig(e.detail, mode);
      catalogConfigCacheByMode[mode] = { data: normalized, ts: Date.now() };
      callback(normalized);
    } else {
      getCatalogSettings(mode, true).then((cfg) => {
        if (active && cfg) callback(cfg);
      }).catch(() => {});
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('catalog_settings_updated', handleCustomUpdate);
  }

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('catalog_settings_updated', handleCustomUpdate);
    }
  };
}

/**
 * Fetches catalog configuration
 */
export async function getCatalogSettings(mode = 'published', forceRefresh = false) {
  if (isDevMode()) {
    const docData = devAdapter.getDoc('pages', 'catalog') || devAdapter.getDoc('settings', 'catalog_config') || { published: ensureDevSeed() };
    return normalizeCatalogConfig(docData, mode);
  }

  const now = Date.now();
  const cachedEntry = catalogConfigCacheByMode[mode];
  if (
    !forceRefresh &&
    mode === 'published' &&
    cachedEntry?.data &&
    now - cachedEntry.ts < CATALOG_CLIENT_TTL_MS
  ) {
    return cachedEntry.data;
  }

  if (!forceRefresh && catalogConfigInFlightByMode[mode]) {
    return catalogConfigInFlightByMode[mode];
  }

  catalogConfigInFlightByMode[mode] = (async () => {
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/catalog?mode=${encodeURIComponent(mode)}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.config && !data.fallback) {
            const normalized = normalizeCatalogConfig(data.config, mode);
            catalogConfigCacheByMode[mode] = { data: normalized, ts: Date.now() };
            return normalized;
          }
        }
      } catch (err) {
        console.warn('[catalogSettings] /api/catalog error:', err);
      }
    }

    if (mode === 'draft' && db && isFirebaseConfigured()) {
      try {
        const snap = await getDoc(doc(db, 'pages', 'catalog'));
        if (snap.exists()) {
          const normalized = normalizeCatalogConfig(snap.data(), mode);
          catalogConfigCacheByMode[mode] = { data: normalized, ts: Date.now() };
          return normalized;
        }
      } catch (e) {
        console.error('Error fetching catalog settings:', e);
      }
    }

    if (mode === 'draft') {
      throw new Error('No se pudo conectar con Firestore para cargar la configuración del catálogo');
    }

    return DEFAULT_CATALOG_CONFIG;
  })().finally(() => {
    delete catalogConfigInFlightByMode[mode];
  });

  return catalogConfigInFlightByMode[mode];
}

/**
 * Saves draft configuration
 */
export async function saveCatalogDraft(config, user) {
  const cleanConfig = { ...(typeof config === 'object' ? config : {}) };
  delete cleanConfig.draft;
  delete cleanConfig.published;
  delete cleanConfig.pageData;
  delete cleanConfig.action;

  const updated = {
    ...cleanConfig,
    updatedAt: new Date().toISOString(),
  };

  if (isDevMode(user)) {
    const current = devAdapter.getDoc('settings', 'catalog_config') || {};
    devAdapter.setDoc('settings', 'catalog_config', {
      ...current,
      id: 'catalog_config',
      ...updated,
      draft: updated,
      updatedAt: new Date().toISOString(),
    });
    devAdapter.setDoc('pages', 'catalog', {
      id: 'catalog',
      ...updated,
      draft: updated,
      updatedAt: new Date().toISOString(),
    });
    return updated;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn("API /api/admin/pages/catalog save draft auth warning:", e.message);
    }
  }

  const res = await fetch('/api/admin/pages/catalog', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'draft', ...updated })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Error ${res.status} al guardar borrador del catálogo`);
  }

  delete catalogConfigCacheByMode.draft;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('catalog_settings_updated', { detail: updated }));
  }

  return updated;
}

/**
 * Publishes catalog configuration to the live store
 */
export async function publishCatalogConfig(config, user) {
  const cleanConfig = { ...(typeof config === 'object' ? config : {}) };
  delete cleanConfig.draft;
  delete cleanConfig.published;
  delete cleanConfig.pageData;
  delete cleanConfig.action;

  const updated = {
    ...cleanConfig,
    updatedAt: new Date().toISOString(),
  };

  if (isDevMode(user)) {
    const current = devAdapter.getDoc('settings', 'catalog_config') || {};
    devAdapter.setDoc('settings', 'catalog_config', {
      ...current,
      id: 'catalog_config',
      ...updated,
      draft: updated,
      published: updated,
      updatedAt: new Date().toISOString(),
    });
    devAdapter.setDoc('pages', 'catalog', {
      id: 'catalog',
      ...updated,
      draft: updated,
      published: updated,
      updatedAt: new Date().toISOString(),
    });
    return updated;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn("API /api/admin/pages/catalog publish auth warning:", e.message);
    }
  }

  const res = await fetch('/api/admin/pages/catalog', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'publish', ...updated })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Error ${res.status} al publicar el catálogo`);
  }

  delete catalogConfigCacheByMode.draft;
  delete catalogConfigCacheByMode.published;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('catalog_settings_updated', { detail: updated }));
  }

  return updated;
}

/**
 * Determina si el carrusel de categorías está visible para un viewport específico.
 */
export function isCategoryMarqueeVisible(config, viewport = "desktop") {
  const marquee = config?.categoryMarquee;
  if (!marquee || marquee.enabled === false) return false;
  const vis = marquee.visibility || {};
  if (viewport === "mobile") return vis.mobile !== false;
  if (viewport === "tablet") return vis.tablet !== false;
  return vis.desktop !== false;
}

/**
 * Genera las clases responsivas de Tailwind para la visibilidad del carrusel de categorías.
 */
export function getCategoryMarqueeVisibilityClasses(config) {
  const marquee = config?.categoryMarquee || DEFAULT_CATALOG_CONFIG.categoryMarquee;
  if (!marquee || marquee.enabled === false) return "hidden";
  const d = marquee.visibility?.desktop !== false;
  const t = marquee.visibility?.tablet !== false;
  const m = marquee.visibility?.mobile !== false;
  if (!d && !t && !m) return "hidden";
  if (d && t && m) return "block";
  if (!m && t && d) return "hidden sm:block";
  if (m && !t && d) return "block sm:hidden md:block";
  if (m && t && !d) return "block md:hidden";
  if (!m && !t && d) return "hidden md:block";
  if (m && !t && !d) return "block sm:hidden";
  if (!m && t && !d) return "hidden sm:block md:hidden";
  return "block";
}
