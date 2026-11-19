import { db, auth, isFirebaseConfigured } from '@/lib/firebase/client';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { normalizePageData } from '@/lib/builder/viewport';

export { isDevMode };

export const DEFAULT_ABOUT_PAGE = {
  id: 'about',
  slug: '/about',
  version: 2,
  status: 'published',
  updatedAt: new Date().toISOString(),
  publishedAt: new Date().toISOString(),
  hero: null,
  sections: [
    // SECCIÓN 1: EL ORIGEN (SPLIT EDITORIAL: TEXTO + FOTO)
    {
      id: 'about-sec-origen',
      type: 'text_image',
      name: '01 • El Origen (Nuestra Historia)',
      order: 0,
      enabled: true,
      eyebrow: 'Nuestra Historia • De la pasión al proyecto',
      title: 'Emprender con alma: de la compra-venta tradicional a Puro Reset',
      subtitle: 'Somos una pareja que decidió emprender con esta página web después de dedicarnos durante mucho tiempo a la compra venta de ropa y calzado.\n\nEstábamos a gusto con esta forma de vida, pero nos sabía a poco y queríamos llegar a más gente de una forma más moderna, barata y personalizada. Y dar la oportunidad a todos aquellos de vestir con prendas de calidad pero sin gastar muchísimo dinero al hacerlo.',
      image: '',
      imageAlt: 'Pareja fundadora y dirección creativa de Puro Reset',
      reverse: false,
      buttonText: 'Descubrir Colección',
      buttonUrl: '/categories',
      style: {
        backgroundColor: '#ffffff',
        paddingY: 'py-6 sm:py-10',
        ambientGlow: true,
      },
      containers: [
        {
          id: 'cont-origen',
          layout: 'flex-col',
          style: { maxWidth: 'max-w-7xl' },
          elements: [
            {
              id: 'el-origen-badge',
              type: 'badge',
              content: { text: 'Nuestra Historia • De la pasión al proyecto' },
              style: {
                backgroundColor: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
                typography: 'px-4 py-1.5 text-[11px] font-semibold tracking-[0.2em] uppercase rounded-full mb-4',
                alignment: 'left',
              },
            },
            {
              id: 'el-origen-heading',
              type: 'heading',
              content: { text: 'Emprender con alma: de la compra-venta tradicional a Puro Reset', level: 'h2' },
              style: {
                typography: 'text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.12]',
                alignment: 'left',
              },
            },
            {
              id: 'el-origen-text',
              type: 'paragraph',
              content: {
                text: 'Somos una pareja que decidió emprender con esta página web después de dedicarnos durante mucho tiempo a la compra venta de ropa y calzado.\n\nEstábamos a gusto con esta forma de vida, pero nos sabía a poco y queríamos llegar a más gente de una forma más moderna, barata y personalizada. Y dar la oportunidad a todos aquellos de vestir con prendas de calidad pero sin gastar muchísimo dinero al hacerlo.',
              },
              style: {
                typography: 'text-base sm:text-lg font-normal leading-relaxed mt-4 mb-8',
                alignment: 'left',
              },
            },
            {
              id: 'el-origen-btn',
              type: 'button',
              content: { text: 'Descubrir Colección' },
              style: {
                buttonShape: 'redondo',
                buttonSize: 'lg',
                hasArrow: true,
                alignment: 'left',
              },
              link: { url: '/categories', openInNewTab: false },
            },
            {
              id: 'el-origen-img',
              type: 'image',
              content: {
                src: '',
                alt: 'Pareja fundadora y dirección creativa de Puro Reset',
              },
              style: {
                borderRadius: 'rounded-3xl',
                maxHeight: 'max-h-[580px]',
              },
            },
          ],
        },
      ],
    },

    // SECCIÓN 2: LA IDENTIDAD // NOXA & LA PANTERA (SPLIT EDITORIAL: FOTO IZQUIERDA + TEXTO DERECHA)
    {
      id: 'about-sec-pantera',
      type: 'image_text',
      name: '02 • Identidad y Carácter (Noxa & La Pantera)',
      order: 1,
      enabled: true,
      eyebrow: 'Identidad de Marca // Noxa & Puro Reset',
      title: 'Así nació Noxa, y con ella la pantera y sus amigos',
      subtitle: 'Así nació Noxa, nuestra marca, y posteriormente Puro Reset y su pantera y amigos de los anuncios.\n\nLa moda no es cuestión de etiquetas inalcanzables, sino de actitud, carácter y autenticidad compartida. Queríamos crear una identidad con garra, desenfadada y fiel a quienes no tienen miedo de ser ellos mismos.',
      image: '',
      imageAlt: 'Silueta editorial con carácter urbano y actitud pantera',
      reverse: true,
      buttonText: 'Ver Ropa y Calzado',
      buttonUrl: '/categories',
      style: {
        backgroundColor: '#fafafa',
        paddingY: 'py-6 sm:py-10',
        ambientGlow: true,
      },
      containers: [
        {
          id: 'cont-pantera',
          layout: 'flex-col',
          style: { maxWidth: 'max-w-7xl' },
          elements: [
            {
              id: 'el-pantera-badge',
              type: 'badge',
              content: { text: 'Identidad de Marca // Noxa & Puro Reset' },
              style: {
                backgroundColor: 'bg-orange-500/10 text-[#FF5E00] border border-orange-500/20',
                typography: 'px-4 py-1.5 text-[11px] font-semibold tracking-[0.2em] uppercase rounded-full mb-4',
                alignment: 'left',
              },
            },
            {
              id: 'el-pantera-heading',
              type: 'heading',
              content: { text: 'Así nació Noxa, y con ella la pantera y sus amigos', level: 'h2' },
              style: {
                typography: 'text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.12]',
                alignment: 'left',
              },
            },
            {
              id: 'el-pantera-text',
              type: 'paragraph',
              content: {
                text: 'Así nació Noxa, nuestra marca, y posteriormente Puro Reset y su pantera y amigos de los anuncios.\n\nLa moda no es cuestión de etiquetas inalcanzables, sino de actitud, carácter y autenticidad compartida. Queríamos crear una identidad con garra, desenfadada y fiel a quienes no tienen miedo de ser ellos mismos.',
              },
              style: {
                typography: 'text-base sm:text-lg font-normal leading-relaxed mt-4 mb-8',
                alignment: 'left',
              },
            },
            {
              id: 'el-pantera-btn',
              type: 'button',
              content: { text: 'Ver Ropa y Calzado' },
              style: {
                buttonShape: 'redondo',
                buttonSize: 'lg',
                hasArrow: true,
                alignment: 'left',
              },
              link: { url: '/categories', openInNewTab: false },
            },
            {
              id: 'el-pantera-img',
              type: 'image',
              content: {
                src: '',
                alt: 'Silueta editorial con carácter urbano y actitud pantera',
              },
              style: {
                borderRadius: 'rounded-3xl',
                maxHeight: 'max-h-[580px]',
              },
            },
          ],
        },
      ],
    },

    // SECCIÓN 3: MANIFIESTO LOCAL VS GRANDES SUPERFICIES (APPLE BENTO GRID)
    {
      id: 'about-sec-manifiesto',
      type: 'bento_grid',
      name: '03 • Manifiesto Local vs. Grandes Superficies',
      order: 2,
      enabled: true,
      eyebrow: 'Valores & Compromiso Real',
      title: 'Pequeño comercio, ambición real frente a los gigantes.',
      subtitle: 'Se pueden encontrar infinidad de sitios en los que comprar ropa y calzado de marcas conocidas a precios más baratos de lo habitual.\n\nPero nuestros precios son por lo general bastante competitivos tratándose de un pequeño comercio. Ya que, aunque no estemos a pie de calle, lo somos. Con todos los gastos y trabajo que esto conlleva.\n\nPor eso seguiremos luchando y fomentando este tipo de compra evitando a las grandes superficies sin renunciar a un servicio cercano y de calidad.',
      scrollReveal: {
        enabled: true,
        stagger: 0.14,
        duration: 1.0,
      },
      style: {
        backgroundColor: '#ffffff',
        paddingY: 'py-6 sm:py-10',
        ambientGlow: true,
      },
      cards: [
        {
          id: 'card-local-commerce',
          colSpan: 8,
          icon: 'zap',
          eyebrow: '01 • COMERCIO INDEPENDIENTE & PRECIOS JUSTOS',
          title: 'Precios competitivos con esfuerzo propio',
          description: 'Ajustamos cada margen al límite y asumimos cada coste para que vestir marcas de calidad no cueste una fortuna. Sin intermediarios inflados ni estructuras corporativas impersonales.',
          style: 'light',
          tags: ['Comercio Independiente', 'Precios Competitivos', 'Trato Humano'],
        },
        {
          id: 'card-resistance',
          colSpan: 4,
          icon: 'shield',
          eyebrow: '02 • RESISTENCIA LOCAL',
          title: 'Frente a las grandes superficies',
          description: 'Luchamos día a día por un modelo digital cercano, cuidando cada paquete con el mismo esmero que si estuvieras en nuestra tienda física.',
          style: 'dark',
          visualPreset: 'pantera',
          button: {
            enabled: true,
            text: 'Ver Catálogo',
            url: '/categories',
          },
        },
      ],
      containers: [],
    },

    // SECCIÓN 4: CARTA Y AGRADECIMIENTO DEL EQUIPO (EDITORIAL LETTER & TEAM CLOSURE)
    {
      id: 'about-sec-carta',
      type: 'about_letter',
      name: '04 • Carta del Equipo y Agradecimiento',
      order: 3,
      enabled: true,
      eyebrow: 'Carta del Equipo • Con Gratitud',
      title: 'Vestir a vuestra pantera interior y resetear vuestros armarios.',
      subtitle: 'Esperamos que nuestro proyecto sea de vuestro agrado y pueda ser nuestro medio de vida gracias a vuestras compras.\n\nY recordar que vestir a vuestra pantera interior así cómo resetear vuestros armarios es más fácil y económico de lo que creíais.\n\nMil gracias por leernos y dedicarnos unos minutos de ese poco tiempo del que disponemos a día de hoy.',
      signature: 'El equipo de Puro Reset.',
      signatureRole: 'Fundadores & Equipo • De Noxa a Puro Reset',
      buttonText: 'Explorar Toda la Colección',
      buttonUrl: '/categories',
      style: {
        backgroundColor: '#09090b',
        textColor: '#ffffff',
        paddingY: 'py-8 sm:py-12',
        ambientGlow: true,
      },
      containers: [],
    },
  ],
};

function migrateVaxurNaming(pageData) {
  if (!pageData) return DEFAULT_ABOUT_PAGE;
  const migrated = { ...pageData };
  if (migrated.hero?.name && migrated.hero.name.includes('Antigravity')) {
    migrated.hero = {
      ...migrated.hero,
      name: migrated.hero.name.replace(/Antigravity/g, 'Puro Reset')
    };
  }

  // Si las secciones están vacías o solo tenían el bloque bento único antiguo, auto-poblar con la suite editorial completa de 4 secciones
  if (
    !Array.isArray(migrated.sections) ||
    migrated.sections.length === 0 ||
    (migrated.sections.length === 1 && (migrated.sections[0].id === 'about-bento-1' || migrated.sections[0].id === 'about-bento-puro-reset'))
  ) {
    migrated.sections = DEFAULT_ABOUT_PAGE.sections;
  } else {
    migrated.sections = migrated.sections.map((s, idx) => {
      let cleanedSec = { ...s };
      if (cleanedSec.name && cleanedSec.name.includes('Antigravity')) {
        cleanedSec.name = cleanedSec.name.replace(/Antigravity/g, 'Puro Reset');
      }
      if (cleanedSec.style?.paddingY) {
        if (
          cleanedSec.style.paddingY === 'py-16 sm:py-24' ||
          cleanedSec.style.paddingY === 'py-20 sm:py-28' ||
          cleanedSec.style.paddingY === 'py-20 md:py-32'
        ) {
          cleanedSec.style = { ...cleanedSec.style, paddingY: 'py-6 sm:py-10' };
        }
      }
      if (cleanedSec.image && !cleanedSec.imageSrc) {
        cleanedSec.imageSrc = cleanedSec.image;
      } else if (cleanedSec.imageSrc && !cleanedSec.image) {
        cleanedSec.image = cleanedSec.imageSrc;
      }

      const secImgs = [
        typeof cleanedSec.image === 'string' ? cleanedSec.image.trim() : '',
        typeof cleanedSec.imageSrc === 'string' ? cleanedSec.imageSrc.trim() : '',
        cleanedSec.containers?.[0]?.elements?.find(e => e.type === 'image' || e.type === 'IMAGE')?.content?.src || '',
      ].filter(Boolean);

      const chosenImg = secImgs.find(img => !img.includes('images.unsplash.com') && !img.includes('unsplash')) || '';
      if (chosenImg) {
        cleanedSec.image = chosenImg;
        cleanedSec.imageSrc = chosenImg;
      }

      if (cleanedSec.containers) {
        cleanedSec.containers = cleanedSec.containers.map(c => ({
          ...c,
          elements: (c.elements || []).map(el => {
            let updatedEl = { ...el };
            if ((el.type === 'image' || el.type === 'IMAGE') && chosenImg) {
              updatedEl.content = { ...(el.content || {}), src: chosenImg };
            }
            if (updatedEl.style) {
              const updatedStyle = { ...updatedEl.style };
              if (updatedStyle.color === '#09090b' || updatedStyle.color === '#52525b') {
                delete updatedStyle.color;
              }
              if (updatedStyle.backgroundColor === '#09090b' && updatedEl.type === 'button') {
                delete updatedStyle.backgroundColor;
                delete updatedStyle.textColor;
              }
              updatedEl.style = updatedStyle;
            }
            return updatedEl;
          })
        }));
      }
      return cleanedSec;
    });
  }
  migrated.hero = null;
  return normalizePageData(migrated);
}

function ensureDevAboutSeed() {
  if (isDevMode()) {
    let existing = devAdapter.getDoc('pages', 'about');
    if (!existing) {
      devAdapter.setDoc('pages', 'about', {
        id: 'about',
        draft: DEFAULT_ABOUT_PAGE,
        published: DEFAULT_ABOUT_PAGE,
        updatedAt: new Date().toISOString()
      });
      return DEFAULT_ABOUT_PAGE;
    }
    // Auto-migrate any old Antigravity/legacy labels in existing dev_db
    let needsUpdate = false;
    let draft = existing.draft;
    let published = existing.published;
    if (draft) {
      const migratedDraft = migrateVaxurNaming(draft);
      if (JSON.stringify(migratedDraft) !== JSON.stringify(draft)) {
        draft = migratedDraft;
        needsUpdate = true;
      }
    }
    if (published) {
      const migratedPub = migrateVaxurNaming(published);
      if (JSON.stringify(migratedPub) !== JSON.stringify(published)) {
        published = migratedPub;
        needsUpdate = true;
      }
    }
    if (needsUpdate) {
      existing = { ...existing, draft, published };
      devAdapter.setDoc('pages', 'about', existing);
    }
    return existing.published || existing.draft || DEFAULT_ABOUT_PAGE;
  }
  return null;
}

const aboutCacheByMode = {};
const aboutInFlightByMode = {};
const ABOUT_CLIENT_TTL_MS = 60 * 60 * 1000; // 1 hora en memoria de cliente

export function getCachedAboutInMemory(mode = 'published') {
  const cached = aboutCacheByMode[mode];
  if (cached && Date.now() - cached.timestamp < ABOUT_CLIENT_TTL_MS) {
    return cached.data;
  }
  return null;
}

export function invalidateClientAboutCache() {
  for (const k of Object.keys(aboutCacheByMode)) {
    delete aboutCacheByMode[k];
  }
  for (const k of Object.keys(aboutInFlightByMode)) {
    delete aboutInFlightByMode[k];
  }
}

export function subscribeAbout(callback, mode = 'published') {
  if (typeof callback !== 'function') {
    return () => {};
  }

  if (isDevMode()) {
    ensureDevAboutSeed();
    const fetchAndCall = () => {
      const docData = devAdapter.getDoc('pages', 'about');
      if (!docData) {
        callback(DEFAULT_ABOUT_PAGE);
        return;
      }
      const page = mode === 'published'
        ? (docData.published || docData.draft || DEFAULT_ABOUT_PAGE)
        : (docData.draft || docData.published || DEFAULT_ABOUT_PAGE);
      callback(migrateVaxurNaming(page));
    };

    fetchAndCall();
    return devAdapter.subscribe('pages', fetchAndCall);
  }

  let active = true;

  // Entrega inmediata si ya está en caché en memoria
  const cached = getCachedAboutInMemory(mode);
  if (cached) {
    callback(cached);
  }

  getAboutPage(mode)
    .then((page) => {
      if (active && page) {
        callback(page);
      }
    })
    .catch(() => {
      if (active) callback(DEFAULT_ABOUT_PAGE);
    });

  return () => {
    active = false;
  };
}

export async function getAboutPage(mode = 'published') {
  if (isDevMode()) {
    ensureDevAboutSeed();
    const docData = devAdapter.getDoc('pages', 'about') || { published: ensureDevAboutSeed() };
    const res = mode === 'published'
      ? (docData.published || docData.draft || DEFAULT_ABOUT_PAGE)
      : (docData.draft || docData.published || DEFAULT_ABOUT_PAGE);
    return migrateVaxurNaming(res);
  }

  // 1. Hit de caché en memoria de cliente (0ms, 0 red, 0 Firestore)
  const cached = getCachedAboutInMemory(mode);
  if (cached) {
    return cached;
  }

  // 2. Deduplicación de peticiones concurrentes en vuelo
  if (aboutInFlightByMode[mode]) {
    return aboutInFlightByMode[mode];
  }

  const fetchPromise = (async () => {
    try {
      const res = await fetch(`/api/about?mode=${mode}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const docData = json.page || json.data;
        if (docData) {
          const page = mode === 'draft'
            ? (docData.draft || docData.published || docData)
            : (docData.published || docData.draft || docData);
          if (page && Array.isArray(page.sections) && page.sections.length > 0) {
            const finalPage = migrateVaxurNaming(page);
            aboutCacheByMode[mode] = {
              data: finalPage,
              timestamp: Date.now(),
            };
            return finalPage;
          }
        }
      }
    } catch (apiErr) {
      console.warn("API fetch in getAboutPage:", apiErr);
    }

    // Fallback seguro sin abrir sockets ni listeners Firestore en el storefront
    const fallback = migrateVaxurNaming(DEFAULT_ABOUT_PAGE);
    aboutCacheByMode[mode] = {
      data: fallback,
      timestamp: Date.now(),
    };
    return fallback;
  })().finally(() => {
    delete aboutInFlightByMode[mode];
  });

  aboutInFlightByMode[mode] = fetchPromise;
  return fetchPromise;
}

export async function getAdminAbout(modeOrUser = 'draft', optionalMode) {
  let mode = 'draft';
  let user = null;

  if (typeof modeOrUser === 'string') {
    mode = modeOrUser;
    user = optionalMode && typeof optionalMode === 'object' ? optionalMode : null;
  } else if (modeOrUser && typeof modeOrUser === 'object') {
    user = modeOrUser;
    mode = typeof optionalMode === 'string' ? optionalMode : 'draft';
  }

  if (isDevMode(user)) {
    ensureDevAboutSeed();
    const docData = devAdapter.getDoc('pages', 'about') || { draft: ensureDevAboutSeed() };
    const res = mode === 'draft'
      ? (docData.draft || docData.published || DEFAULT_ABOUT_PAGE)
      : (docData.published || docData.draft || DEFAULT_ABOUT_PAGE);
    return migrateVaxurNaming(res);
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = {};
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn("API getAdminAbout token warning:", e);
    }
  }

  try {
    const res = await fetch(`/api/admin/pages/about?mode=${mode}`, { headers });
    if (res.ok) {
      const json = await res.json();
      if (json.data) {
        const docData = json.data;
        const page = mode === 'draft'
          ? (docData.draft || docData.published || docData)
          : (docData.published || docData.draft || docData);
        if (page && Array.isArray(page.sections) && page.sections.length > 0) {
          return migrateVaxurNaming(page);
        }
      }
    } else {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `Error ${res.status} al cargar Sobre Nosotros`);
    }
  } catch (e) {
    console.error("API getAdminAbout fetch error:", e);
    throw e;
  }

  if (db && isFirebaseConfigured()) {
    const docRef = doc(db, 'pages', 'about');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      const page = mode === 'draft'
        ? (data.draft || data.published || data)
        : (data.published || data.draft || data);
      return migrateVaxurNaming(page);
    }
  }

  throw new Error("No hay conexión con Firebase Firestore para cargar Sobre Nosotros.");
}

export async function saveAboutDraft(aboutData, user) {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn('[about] Warning obtaining auth token:', e);
    }
  }

  const res = await fetch('/api/admin/pages/about', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'draft', pageData: aboutData })
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || `Error ${res.status} al guardar borrador de Sobre Nosotros`);
  }

  const json = await res.json();
  invalidateClientAboutCache();
  return json.data?.draft || json.data || aboutData;
}

export async function publishAbout(aboutData, user) {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const headers = { 'Content-Type': 'application/json' };
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (e) {
      console.warn('[about] Warning obtaining auth token:', e);
    }
  }

  const res = await fetch('/api/admin/pages/about', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'publish', pageData: aboutData })
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || `Error ${res.status} al publicar Sobre Nosotros`);
  }

  const json = await res.json();
  invalidateClientAboutCache();
  return json.data?.published || json.data || aboutData;
}

