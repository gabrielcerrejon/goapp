import { db, auth, isFirebaseConfigured } from '@/lib/firebase/client';
import { doc, getDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { createDefaultHomePage, SECTION_TYPES, createSectionPreset } from '@/lib/builder/schema';
import { normalizePageData } from '@/lib/builder/viewport';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

export function ensureBrandMarqueeSection(page) {
  if (!page || !Array.isArray(page.sections)) return page;

  const sanitizedPage = sanitizeHomepageHero(purgeObsoleteHeroText(page));

  // Preserve all sections including showcase 'brands' (with brandBackgrounds) and ensure 'brand_marquee'
  const sections = [...sanitizedPage.sections].map(s => {
    if (s.type === 'brand_marquee' && s.content?.badge?.includes('7 TITANES')) {
      return {
        ...s,
        content: {
          ...s.content,
          badge: "COLECCIONES OFICIALES // MARCAS SELECCIONADAS",
        }
      };
    }
    return s;
  });

  const hasMarquee = sections.some(
    s => s.type === 'brand_marquee' || s.id === 'sec_brand_marquee_canonical'
  );

  if (!hasMarquee) {
    const canonicalMarquee = {
      id: "sec_brand_marquee_canonical",
      name: "Carrusel de Marcas",
      type: "brand_marquee",
      order: 1,
      content: {
        badge: "COLECCIONES OFICIALES // MARCAS SELECCIONADAS",
        pill: "Deslizable • Toca o arrastra para explorar",
        title: "Streetwear & Deporte Global",
        linkText: "Ver todas las marcas",
        linkUrl: "/marcas",
      },
      visibility: { desktop: true, mobile: true, active: true },
      responsive: { hideOnDesktop: false, hideOnMobile: false },
      style: { paddingY: "py-0", backgroundColor: "transparent" },
      animation: { type: "none" },
      containers: [],
    };
    const heroIdx = sections.findIndex(s => s.type === 'hero' || s.type === 'hero_image' || s.type === 'hero_video');
    const insertIdx = heroIdx >= 0 ? heroIdx + 1 : 0;
    sections.splice(insertIdx, 0, canonicalMarquee);
  }

  // Ensure sequential order on all sections matching their array position
  const orderedSections = sections.map((s, idx) => ({
    ...s,
    order: idx,
  }));

  return normalizePageData({
    ...sanitizedPage,
    sections: orderedSections,
  });
}

export function ensureJaguarPawSection(page) {
  if (!page || !Array.isArray(page.sections)) return page;

  const sections = [...page.sections];
  const existingIdx = sections.findIndex(
    s => s.type === 'jaguar_paw' ||
         (s.type === 'interactive-complex' && (s.variant === 'jaguar-paw' || s.variant === 'jaguar_paw')) ||
         s.id === 'sec_jaguar_paw_canonical' ||
         s.variant === 'jaguar-paw' ||
         s.complexType === 'jaguar_paw'
  );

  const canonicalJaguarPaw = {
    id: "sec_jaguar_paw_canonical",
    name: "Huella Jaguar Interactiva",
    type: "jaguar_paw",
    variant: "jaguar-paw",
    isComplex: true,
    antigravityLocked: true,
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
      text: "PURO RESET // DEPREDADOR",
      title: "PURO RESET // DEPREDADOR",
    },
    metadata: {
      text: "PURO RESET // DEPREDADOR",
      flashColor: "#FF5E00",
    },
    containers: [],
  };

  if (existingIdx === -1) {
    const marqueeIdx = sections.findIndex(
      s => s.type === 'brand_marquee' || s.id === 'sec_brand_marquee_canonical'
    );
    const heroIdx = sections.findIndex(
      s => s.type === 'hero' || s.type === 'hero_image' || s.type === 'hero_video'
    );
    const insertIdx = marqueeIdx >= 0 ? marqueeIdx + 1 : (heroIdx >= 0 ? heroIdx + 1 : 1);
    sections.splice(insertIdx, 0, canonicalJaguarPaw);
  } else {
    const existing = sections[existingIdx];
    sections[existingIdx] = {
      ...canonicalJaguarPaw,
      ...existing,
      type: existing.type || "jaguar_paw",
      variant: "jaguar-paw",
      isComplex: true,
      antigravityLocked: true,
      visibility: {
        desktop: true,
        tablet: true,
        mobile: true,
        active: true,
        ...(existing.visibility || {}),
      },
      content: {
        ...canonicalJaguarPaw.content,
        ...(existing.content || {}),
      },
      metadata: {
        ...canonicalJaguarPaw.metadata,
        ...(existing.metadata || {}),
      },
      style: {
        ...(existing.style || {}),
        paddingY: "py-0",
        backgroundColor: existing.style?.backgroundColor || "#060A14",
        paddingBottom: 0,
        paddingTop: 0,
      },
    };
    if (sections[existingIdx].style) {
      delete sections[existingIdx].style.minHeight;
      delete sections[existingIdx].style.frameHeight;
    }
  }

  // Asegurar que la sección contenga el Sello de Autenticidad y Marcas Originales justo debajo de "Ver Catálogo"
  const pawSec = sections[existingIdx];
  if (pawSec && Array.isArray(pawSec.containers) && pawSec.containers.length > 0) {
    const hasGuarantee = pawSec.containers.some((c) =>
      (c.elements || []).some(
        (el) => el.complexType === "brand_guarantee" || el.id === "el_brand_guarantee_canonical"
      )
    );
    if (!hasGuarantee) {
      let inserted = false;
      pawSec.containers = pawSec.containers.map((c) => {
        if (inserted || !Array.isArray(c.elements)) return c;
        const btnIdx = c.elements.findIndex(
          (el) =>
            el.id === "el_mwd9dv4i_agf0" ||
            (el.type === "button" && (el.content?.text || "").toLowerCase().includes("catálogo"))
        );
        if (btnIdx !== -1) {
          inserted = true;
          const targetBtn = c.elements[btnIdx];
          const btnDeskX = targetBtn.viewports?.desktop?.x ?? targetBtn.style?.offsetX ?? -136;
          const btnDeskY = targetBtn.viewports?.desktop?.y ?? targetBtn.style?.offsetY ?? -134;
          const guaranteeNode = {
            id: "el_brand_guarantee_canonical",
            type: "complex",
            complexType: "brand_guarantee",
            category: "complex",
            name: "Sello de Garantía y Confianza",
            content: {
              title: "Marcas Originales y Autenticidad Garantizada",
            },
            style: {
              alignment: "left",
              offsetX: btnDeskX,
              offsetY: btnDeskY,
              width: "369px",
            },
            visibility: {
              active: true,
              desktop: true,
              tablet: true,
              mobile: true,
            },
            responsive: {
              hideOnDesktop: false,
              hideOnTablet: false,
              hideOnMobile: false,
            },
            viewports: {
              desktop: {
                x: btnDeskX,
                y: btnDeskY,
                width: "369px",
                height: "auto",
                alignment: "left",
                hidden: false,
              },
              tablet: {
                x: 0,
                y: 20,
                width: "340px",
                height: "auto",
                alignment: "center",
                hidden: false,
              },
              mobile: {
                x: 0,
                y: 25,
                width: "310px",
                height: "auto",
                alignment: "center",
                hidden: false,
              },
            },
            metadata: {
              complexType: "brand_guarantee",
            },
          };
          const newElements = [...c.elements];
          newElements.splice(btnIdx + 1, 0, guaranteeNode);
          return { ...c, elements: newElements };
        }
        return c;
      });
    }
  }

  const marqueeIdx = sections.findIndex(
    s => s.type === 'brand_marquee' || s.id === 'sec_brand_marquee_canonical'
  );
  if (marqueeIdx !== -1 && sections[marqueeIdx]?.style) {
    delete sections[marqueeIdx].style.minHeight;
    delete sections[marqueeIdx].style.frameHeight;
    sections[marqueeIdx].style.paddingBottom = 0;
    sections[marqueeIdx].style.paddingTop = 0;
  }

  const orderedSections = sections.map((s, idx) => ({
    ...s,
    order: idx,
  }));

  return normalizePageData({
    ...page,
    sections: orderedSections,
  });
}

export function ensureBlackFridaySection(page) {
  if (!page || !Array.isArray(page.sections)) return page;
  if (page._blackFridayDismissed) return page;

  const sections = [...page.sections];
  const hasBlackFriday = sections.some(
    (s) =>
      s.id === "sec_black_friday_canonical" ||
      s.type === "black_friday" ||
      s.variant === "black-friday" ||
      s.metadata?.complexType === "black_friday"
  );

  if (hasBlackFriday) {
    return page;
  }

  const bfSection = {
    id: "sec_black_friday_canonical",
    name: "Edición Black Friday (Minimalista)",
    type: "black_friday",
    isComplex: true,
    antigravityLocked: true,
    variant: "black-friday",
    visibility: { desktop: true, tablet: true, mobile: true, active: true },
    viewports: {
      desktop: { hidden: false },
      tablet: { hidden: false },
      mobile: { hidden: false },
    },
    style: { paddingY: "py-0", backgroundColor: "transparent" },
    metadata: { complexType: "black_friday", accentColor: "#FF5E00", productIds: [] },
    containers: [],
  };

  const jaguarIdx = sections.findIndex(
    (s) =>
      s.type === "jaguar_paw" ||
      s.id === "sec_jaguar_paw_canonical" ||
      s.variant === "jaguar-paw"
  );
  const marqueeIdx = sections.findIndex(
    (s) => s.type === "brand_marquee" || s.id === "sec_brand_marquee_canonical"
  );
  const heroIdx = sections.findIndex(
    (s) => s.type === "hero" || s.id === "sec_muzw8god_fmtl"
  );

  const insertIdx =
    jaguarIdx >= 0
      ? jaguarIdx + 1
      : marqueeIdx >= 0
      ? marqueeIdx + 1
      : heroIdx >= 0
      ? heroIdx + 1
      : 0;

  sections.splice(insertIdx, 0, bfSection);

  const orderedSections = sections.map((sec, idx) => ({
    ...sec,
    order: idx,
  }));

  return normalizePageData({
    ...page,
    sections: orderedSections,
  });
}

export function ensureOnDemandProductsSection(page) {
  if (!page || !Array.isArray(page.sections)) return page;

  const sections = [...page.sections];
  const hasOnDemand = sections.some(
    s => s.type === 'on_demand_products' || s.id === 'sec_on_demand_canonical'
  );

  if (!hasOnDemand) {
    const canonicalOnDemand = createSectionPreset(SECTION_TYPES.ON_DEMAND_PRODUCTS, "Productos bajo pedido", {
      id: "sec_on_demand_canonical",
    });
    const featIdx = sections.findIndex(s => s.type === 'featured_products' || s.type === SECTION_TYPES.FEATURED_PRODUCTS || s.id === 'sec_muzw8goe_tbz5');
    const insertIdx = featIdx >= 0 ? featIdx + 1 : (sections.length > 2 ? 2 : sections.length);
    sections.splice(insertIdx, 0, canonicalOnDemand);
  }

  const orderedSections = sections.map((s, idx) => ({
    ...s,
    order: idx,
  }));

  return normalizePageData({
    ...page,
    sections: orderedSections,
  });
}

export const stripBrandsFromHomepage = ensureBrandMarqueeSection;

export function sanitizeHomepageHero(page) {
  if (!page || !Array.isArray(page.sections)) return page;
  let changed = false;
  const sections = page.sections.map((sec) => {
    if (sec?.id !== 'sec_muzw8god_fmtl' && sec?.type !== 'hero') return sec;
    if (!sec || !Array.isArray(sec.containers)) return sec;
    const containers = sec.containers.map((cont) => {
      if (!cont || !Array.isArray(cont.elements)) return cont;
      const initialLength = cont.elements.length;
      const elements = cont.elements.filter((el) => {
        if (!el) return false;
        if (el.id === 'el_muzw8goe_5f96' || el.id === 'el_mvk2u8cj_crhv') return false;
        if (el.type === 'heading' && el.content?.text === 'LOGO') return false;
        return true;
      });
      if (elements.length !== initialLength) {
        changed = true;
      }
      return { ...cont, elements };
    });
    return { ...sec, containers };
  });
  return changed ? { ...page, sections } : page;
}

function purgeObsoleteHeroText(page) {
  if (!page || !Array.isArray(page.sections)) return page;
  let changed = false;
  const sections = page.sections.map((sec) => {
    if (!sec || !Array.isArray(sec.containers)) return sec;
    const containers = sec.containers.map((cont) => {
      if (!cont || !Array.isArray(cont.elements)) return cont;
      const elements = cont.elements.map((el) => {
        if (el?.type === 'heading' && el.content?.text?.includes('Elegancia y Diseño')) {
          changed = true;
          return {
            ...el,
            content: {
              ...el.content,
              text: 'Resetear armarios\nsin vaciar bolsillos.',
            },
          };
        }
        if (el?.type === 'badge' && el.content?.text?.includes('Colección 2026')) {
          changed = true;
          return {
            ...el,
            content: {
              ...el.content,
              text: 'Puro Reset • Ropa & Calzado',
            },
          };
        }
        if (el?.type === 'paragraph' && el.content?.text?.includes('materiales nobles y procesos sostenibles')) {
          changed = true;
          return {
            ...el,
            content: {
              ...el.content,
              text: 'Moda urbana y calzado de primeras marcas a precios competitivos. Pequeño comercio con servicio cercano.',
            },
          };
        }
        return el;
      });
      return { ...cont, elements };
    });
    return { ...sec, containers };
  });

  return changed ? { ...page, sections } : page;
}

function ensureDevSeed() {
  if (isDevMode()) {
    const existing = devAdapter.getDoc('pages', 'home');
    const isLegacy = existing && (existing.published?.sections || existing.draft?.sections || []).some(s => 
      s.id === 'sec_muzw8god_fmtl' || 
      s.id === 'sec_brand_marquee_canonical' || 
      s.id === 'sec_jaguar_paw_canonical' || 
      s.id === 'sec_black_friday_canonical' ||
      s.type === 'brand_marquee' ||
      s.type === 'jaguar_paw' ||
      s.type === 'black_friday' ||
      s.type === 'featured_products' ||
      s.type === 'on_demand_products'
    );
    if (!existing || (!existing.published && !existing.draft) || isLegacy) {
      const defaultPage = createDefaultHomePage();
      devAdapter.setDoc('pages', 'home', {
        id: 'home',
        draft: defaultPage,
        published: defaultPage,
        updatedAt: new Date().toISOString(),
      });
      return defaultPage;
    }

    const rawPage = existing.published || existing.draft;
    return rawPage;
  }
  return null;
}

const homepageCacheByMode = {};
const homepageInFlightByMode = {};
const HOMEPAGE_CLIENT_TTL_MS = 10_000; // 10 segundos en memoria cliente para reflejar publicaciones de inmediato

/**
 * Backward-compatible local subscription for homepage updates.
 * Public homepage data is fetched from /api/homepage; it never opens a Firestore listener.
 */
export function subscribeHomepage(arg1, arg2 = 'published') {
  const callback = typeof arg1 === 'function' ? arg1 : arg2;
  const mode = typeof arg1 === 'string' ? arg1 : typeof arg2 === 'string' ? arg2 : 'published';

  if (typeof callback !== 'function') {
    return () => {};
  }

  let active = true;

  if (homepageCacheByMode[mode]?.data) {
    callback(homepageCacheByMode[mode].data);
  }

  // Consulta inicial por API; no se crea una suscripción a Firestore.
  getHomepage(mode)
    .then((page) => {
      if (active && page) {
        callback(page);
      }
    })
    .catch((err) => {
      console.error('Error loading homepage in subscribeHomepage:', err);
    });

  const handleHomepageUpdated = (e) => {
    if (!active) return;
    if (e.detail?.page) {
      const updated = e.detail.page;
      homepageCacheByMode[mode] = { data: updated, ts: Date.now() };
      callback(updated);
    } else {
      getHomepage(mode, true)
        .then((page) => {
          if (active && page) callback(page);
        })
        .catch(() => {});
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('homepage-updated', handleHomepageUpdated);
  }

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('homepage-updated', handleHomepageUpdated);
    }
  };
}

/**
 * Carga de la portada para visitantes de la tienda (public storefront)
 */
export async function fetchPublicHomepage(mode = 'published', { signal } = {}) {
  const response = await fetch(
    `/api/homepage?mode=${encodeURIComponent(mode)}`,
    { cache: 'no-store', signal }
  );
  if (!response.ok) {
    throw new Error(`No se pudo cargar la portada (${response.status}).`);
  }

  const json = await response.json();
  const page = json?.page;
  if (!page || !Array.isArray(page.sections) || page.sections.length === 0) {
    return null;
  }
  return page;
}

export async function getHomepage(mode = 'published', forceRefresh = false) {

  const now = Date.now();
  const cachedEntry = homepageCacheByMode[mode];
  if (
    !forceRefresh &&
    mode === 'published' &&
    cachedEntry?.data &&
    now - cachedEntry.ts < HOMEPAGE_CLIENT_TTL_MS
  ) {
    return cachedEntry.data;
  }

  if (!forceRefresh && homepageInFlightByMode[mode]) {
    return homepageInFlightByMode[mode];
  }

  homepageInFlightByMode[mode] = (async () => {
    const normalized = await fetchPublicHomepage(mode);
    if (normalized) {
      homepageCacheByMode[mode] = { data: normalized, ts: Date.now() };
    }
    return normalized;
  })().finally(() => {
    delete homepageInFlightByMode[mode];
  });

  return homepageInFlightByMode[mode];
}

/**
 * Carga de portada para el Editor de Administración desde Firestore (`pages/home`).
 */
export async function getAdminHomepage(user, mode = 'draft') {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = {};
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {}
  }

  const res = await fetch(`/api/admin/homepage?mode=${encodeURIComponent(mode)}`, {
    headers,
    cache: 'no-store',
  });

  if (res.ok) {
    const data = await res.json();
    if (data?.page) {
      return data.page;
    }
  }

  // Fallback de lectura directa a Firestore si el endpoint admin devolviera 5xx
  if (res.status >= 500 && db && !isDevMode()) {
    try {
      const snap = await getDoc(doc(db, 'pages', 'home'));
      if (snap.exists()) {
        const d = snap.data() || {};
        const target = mode === 'draft' ? d.draft || d.published : d.published || d.draft;
        if (target && Array.isArray(target.sections) && target.sections.length > 0) {
          return normalizePageData(target);
        }
      }
    } catch {}
  }

  const errJson = await res.json().catch(() => ({}));
  throw new Error(errJson.error || `No se pudo cargar la portada (${res.status}).`);
}

async function persistHomepageMutation(action, pageData, user) {
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const isPublish = action === 'publish';
  const safeNormalized = normalizePageData(pageData);
  const payloadPage = {
    ...safeNormalized,
    status: isPublish ? 'published' : 'draft',
    updatedAt: now,
    updatedAtMs: nowMs,
    ...(isPublish ? { publishedAt: now } : {}),
  };

  if (isPublish) {
    delete homepageCacheByMode.published;
    delete homepageCacheByMode.draft;
  } else {
    delete homepageCacheByMode.draft;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/admin/homepage', {
    method: 'PUT',
    headers,
    cache: 'no-store',
    body: JSON.stringify({ action, pageData: payloadPage }),
  }).catch(() => null);

  if (res && res.ok) {
    const json = await res.json().catch(() => ({}));
    return json.page || payloadPage;
  }

  const errStatus = res?.status || 500;
  const errJson = res ? await res.json().catch(() => ({})) : {};

  // Fallback directo en Firestore cliente para admins si el API devolviera 5xx transitorio
  if (errStatus >= 500 && db && !isDevMode()) {
    try {
      const { setDoc, serverTimestamp } = await import('firebase/firestore');
      await setDoc(
        doc(db, 'pages', 'home'),
        {
          id: 'home',
          draft: payloadPage,
          ...(isPublish ? { published: payloadPage } : {}),
          updatedAt: now,
          updatedAtMs: nowMs,
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return payloadPage;
    } catch (clientErr) {
      throw new Error(errJson.error || clientErr?.message || 'No se pudo guardar en Firestore.');
    }
  }

  throw new Error(errJson.error || `Error al guardar en el servidor (${errStatus}).`);
}

/**
 * Guarda el borrador de la portada de forma persistente en Firestore.
 */
export async function saveHomepageDraft(pageData, user) {
  return persistHomepageMutation('draft', pageData, user);
}

/**
 * Publica la portada de forma persistente en Firestore y notifica a la tienda en vivo.
 */
export async function publishHomepage(pageData, user) {
  const published = await persistHomepageMutation('publish', pageData, user);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('homepage-updated', { detail: { page: published } }));
  }
  return published;
}

// Backward-compatible adapters
export function getActiveSectionsRealtime(callback, onError) {
  return subscribeHomepage((page) => {
    callback(page?.sections || []);
  }, 'published');
}

export async function getAdminHomepageSections(user) {
  const page = await getAdminHomepage(user, 'draft');
  return page?.sections || [];
}

export async function updateAdminHomepageSections(sections, user) {
  const current = await getAdminHomepage(user, 'draft');
  const updatedPage = {
    ...current,
    sections,
    updatedAt: new Date().toISOString(),
  };
  await publishHomepage(updatedPage, user);
}
