// services/pages.js
import { db } from "@/lib/firebase/client";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";

/**
 * Supported page identifiers for multi-page editing
 */
export const SUPPORTED_PAGES = [
  { id: "home", label: "Inicio (Home)", path: "/" },
  { id: "collections", label: "Colección / Catálogo (Collections)", path: "/categories/all" },
  { id: "about", label: "Sobre Nosotros (About)", path: "/about" },
];

/**
 * Default fallback structures for supported pages if not yet defined in Firestore
 */
export const DEFAULT_PAGE_CONFIGS = {
  home: {
    pageId: "home",
    title: "Página de Inicio",
    sections: [
      {
        id: "hero-home-1",
        type: "hero",
        title: "Experiencias Digitales de Alto Rendimiento",
        subtitle: "Impulsa tu negocio con arquitectura facetada, diseño moderno y tecnología de vanguardia.",
        badge: "✨ Nueva Colección 2026",
        buttonText: "Explorar Catálogo",
        buttonLink: "/categories/all",
        secondaryButtonText: "Saber Más",
        secondaryButtonLink: "/about",
        backgroundImage: "",
        align: "center",
        paddingY: "py-20 sm:py-28 lg:py-32",
        textColor: "text-white",
        bgOverlay: "bg-black/60",
      },
      {
        id: "features-home-1",
        type: "features",
        title: "Pilares de Nuestra Propuesta",
        subtitle: "Diseñado para superar expectativas en cada punto de contacto.",
        paddingY: "py-16 sm:py-24",
        items: [
          {
            icon: "ShieldCheck",
            title: "Seguridad Robusta",
            description: "Arquitectura cifrada de extremo a extremo y autenticación multi-rol integrada.",
          },
          {
            icon: "Zap",
            title: "Velocidad Extrema",
            description: "Tiempos de respuesta sub-milisegundo y optimización facetada en el navegador.",
          },
          {
            icon: "Sparkles",
            title: "Diseño Facetado",
            description: "Inspirado en la orfebrería de alta gama y sistemas estéticos contemporáneos.",
          },
        ],
      },
      {
        id: "cta-home-1",
        type: "cta",
        title: "¿Listo para dar el siguiente paso?",
        subtitle: "Únete a las marcas líderes que ya están transformando su presencia digital.",
        buttonText: "Comenzar Ahora",
        buttonLink: "/categories/all",
        paddingY: "py-16 sm:py-20",
        backgroundColor: "bg-emerald-950/80 border border-emerald-500/20",
      },
    ],
  },
  about: {
    pageId: "about",
    title: "Sobre Nosotros",
    sections: [
      {
        id: "about-hero-1",
        type: "hero",
        title: "Nuestra Historia, Nuestra Pasión",
        subtitle: "Conectamos diseño de vanguardia con ingeniería rigurosa para crear productos memorables.",
        badge: "🏛️ Desde 2024",
        buttonText: "Conoce al Equipo",
        buttonLink: "#team",
        secondaryButtonText: "Ver Colecciones",
        secondaryButtonLink: "/categories/all",
        backgroundImage: "",
        align: "left",
        paddingY: "py-20 sm:py-28",
        textColor: "text-white",
        bgOverlay: "bg-neutral-950/75",
      },
      {
        id: "about-stats-1",
        type: "stats",
        title: "Impacto en Cifras",
        subtitle: "Resultados que respaldan nuestro compromiso con la excelencia.",
        paddingY: "py-14 sm:py-20",
        items: [
          { value: "+10k", label: "Clientes Activos" },
          { value: "99.98%", label: "Uptime Garantizado" },
          { value: "24/7", label: "Soporte Especializado" },
          { value: "+45", label: "Premios de Diseño" },
        ],
      },
      {
        id: "about-values-1",
        type: "features",
        title: "Nuestros Valores Fundamentales",
        subtitle: "Los principios innegociables que guían cada línea de código y cada diseño.",
        paddingY: "py-16 sm:py-24",
        items: [
          {
            icon: "Eye",
            title: "Claridad y Transparencia",
            description: "Relaciones honestas, procesos claros y código abierto a la innovación continua.",
          },
          {
            icon: "Award",
            title: "Obsesión por la Calidad",
            description: "No aceptamos compromisos cuando se trata de rendimiento y refinamiento visual.",
          },
          {
            icon: "Users",
            title: "Foco en las Personas",
            description: "Creamos herramientas humanas que amplifican el talento y la productividad.",
          },
        ],
      },
    ],
  },
  collections: {
    pageId: "collections",
    title: "Catálogo y Colecciones",
    sections: [
      {
        id: "collections-banner-1",
        type: "banner",
        title: "Explora Nuestra Colección Exclusiva",
        subtitle: "Selección curada de hardware inteligente, dispositivos NFC y accesorios facetados.",
        badge: "🏷️ Descuentos de Temporada",
        buttonText: "Ver Novedades",
        buttonLink: "#catalogo",
        backgroundImage: "",
        align: "center",
        paddingY: "py-12 sm:py-16 lg:py-20",
        textColor: "text-white",
        bgOverlay: "bg-black/65",
      },
    ],
  },
};

/**
 * Retrieve page block configuration safely by pageId
 * Supports backward compatibility with legacy 'homepage' collection if pageId is 'home'
 *
 * @param {string} pageId - 'home' | 'about' | 'collections'
 * @returns {Promise<Object>} Page configuration object with sections array
 */
export async function getPageConfig(pageId = "home") {
  const normalizedId = pageId.toLowerCase().trim();

  // If in client-side environment and fetch is available, try the generic API route first
  if (typeof window !== "undefined") {
    try {
      const response = await fetch(`/api/admin/pages/${normalizedId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });

      if (response.ok) {
        const result = await response.json();
        if (result?.data?.sections && Array.isArray(result.data.sections)) {
          return result.data;
        }
      }
    } catch (err) {
      console.warn(`[getPageConfig API] Network fallback for "${normalizedId}":`, err.message);
    }
  }

  // Fallback to direct client Firestore query if available
  try {
    if (db) {
      // 1. Query pages/{normalizedId}
      const pageRef = doc(db, "pages", normalizedId);
      const pageSnap = await getDoc(pageRef);

      if (pageSnap.exists()) {
        const data = pageSnap.data();
        return {
          pageId: normalizedId,
          sections: data.sections || [],
          updatedAt: data.updatedAt,
          ...data,
        };
      }

      // 2. Backward compatibility: if pageId === 'home', check legacy 'homepage' collection
      if (normalizedId === "home") {
        const legacyRef = doc(db, "homepage", "default");
        const legacySnap = await getDoc(legacyRef);

        if (legacySnap.exists()) {
          const legacyData = legacySnap.data();
          return {
            pageId: "home",
            sections: legacyData.sections || [],
            updatedAt: legacyData.updatedAt,
            ...legacyData,
          };
        }
      }
    }
  } catch (firestoreError) {
    console.warn(`[getPageConfig Firestore] Error querying "${normalizedId}":`, firestoreError.message);
  }

  // 3. Fallback to default preset structure if no document found or offline
  return DEFAULT_PAGE_CONFIGS[normalizedId] || {
    pageId: normalizedId,
    title: `Página ${normalizedId}`,
    sections: [],
  };
}

/**
 * Save page block configuration for a specific pageId
 * Preserves backward compatibility by mirroring 'home' to legacy 'homepage' collection
 *
 * @param {string} pageId - Target page identifier ('home', 'about', 'collections')
 * @param {Object} data - Payload containing sections and optional metadata
 * @returns {Promise<{success: boolean, pageId: string}>}
 */
export async function savePageConfig(pageId, data) {
  const normalizedId = (pageId || "home").toLowerCase().trim();

  // Validate payload
  if (!data || !Array.isArray(data.sections)) {
    throw new Error("El formato de datos es inválido: 'sections' debe ser un array.");
  }

  const payload = {
    pageId: normalizedId,
    title: data.title || DEFAULT_PAGE_CONFIGS[normalizedId]?.title || `Página ${normalizedId}`,
    sections: data.sections,
    updatedAt: new Date().toISOString(),
  };

  // 1. Attempt saving via Admin/API Route (handles server validation & admin permissions)
  if (typeof window !== "undefined") {
    try {
      const response = await fetch(`/api/admin/pages/${normalizedId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const resData = await response.json();
        return { success: true, pageId: normalizedId, ...resData };
      }
    } catch (apiError) {
      console.warn(`[savePageConfig API] Fallback to direct client Firestore:`, apiError.message);
    }
  }

  // 2. Direct client-side Firestore fallback
  if (db) {
    const pageRef = doc(db, "pages", normalizedId);
    await setDoc(pageRef, {
      ...payload,
      timestamp: serverTimestamp(),
    }, { merge: true });

    // Backward compatibility: mirror 'home' to legacy 'homepage' collection
    if (normalizedId === "home") {
      try {
        const legacyRef = doc(db, "homepage", "default");
        await setDoc(legacyRef, {
          ...payload,
          timestamp: serverTimestamp(),
        }, { merge: true });
      } catch (legacyErr) {
        console.warn("[savePageConfig] Legacy homepage mirror warning:", legacyErr.message);
      }
    }

    return { success: true, pageId: normalizedId };
  }

  throw new Error("No fue posible guardar la configuración: Firestore o API no están disponibles.");
}
