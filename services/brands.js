import { db, auth } from '@/lib/firebase/client';
import { 
  collection, 
  query, 
  where, 
  limit, 
  onSnapshot, 
  getDoc, 
  getDocs, 
  doc, 
  addDoc, 
  setDoc, 
  deleteDoc, 
  writeBatch 
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { getBrandHeroImage, saveCachedBrandBackgrounds } from '@/services/brandBackgrounds';
import { 
  BRAND_CATEGORY_LIST, 
  isBrandInCategory, 
  setLiveBrandsCache, 
  getLiveBrandsCache,
  getBrandBySlug as getStaticBrandBySlug 
} from '@/data/brands';

export { isDevMode, BRAND_CATEGORY_LIST, isBrandInCategory };

/**
 * Marcas Oficiales de PURO RESET enriquecidas con:
 * - orderType: 'generic' | 'custom' (bajo pedido)
 * - logoCarrusel: imagen de logotipo para el carrusel
 * - carouselColor: color de la marca en reposo en el carrusel
 * - glowColor: color de resplandor neón al tocar/pasar el ratón
 * - heroImage: fotografía de fondo editorial
 * - category: una de las 5 listas de marcas
 */
export const DEFAULT_BRANDS = [
  {
    id: 'nike',
    slug: 'nike',
    name: 'Nike',
    origin: 'Beaverton, Oregón (EE. UU.)',
    founded: '1964',
    category: 'Líderes Mundiales',
    tagline: 'Tecnología atlética y dominación absoluta de la cultura urbana',
    description: 'Nike lidera el mercado global no solo por su tecnología en el rendimiento deportivo, sino por dominar por completo la cultura del streetwear con sus camisetas, sudaderas y líneas urbanas de culto.',
    orderType: 'generic', // 'generic' (puede tener prendas normales y bajo pedido)
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#FF5500',
    colors: {
      primary: '#111111',
      accent: '#FF4600',
      textOnCard: '#FFFFFF',
      bgDark: '#0D1117',
      badgeBg: 'rgba(255, 70, 0, 0.12)',
      badgeBorder: 'rgba(255, 70, 0, 0.35)',
      badgeText: '#FF5E00',
      gradient: 'from-[#111111] via-[#1a1c23] to-[#FF4600]/20'
    },
    tags: ['Streetwear', 'Air Tech', 'Sudaderas', 'Zapatillas'],
    active: true,
    order: 0,
  },
  {
    id: 'adidas',
    slug: 'adidas',
    name: 'Adidas',
    origin: 'Herzogenaurach (Alemania)',
    founded: '1949',
    category: 'Líderes Mundiales',
    tagline: 'Cultura de estadio, moda de culto y legado de las tres bandas',
    description: 'Pioneros absolutos de la cultura de las tres bandas. Desde el rendimiento deportivo hasta el dominio de la moda urbana con camisetas de archivo, sudaderas icónicas y líneas de streetwear.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#0088FF',
    colors: {
      primary: '#000000',
      accent: '#0072CE',
      textOnCard: '#FFFFFF',
      bgDark: '#0A0F1D',
      badgeBg: 'rgba(0, 114, 206, 0.12)',
      badgeBorder: 'rgba(0, 114, 206, 0.35)',
      badgeText: '#38BDF8',
      gradient: 'from-[#000000] via-[#0b1329] to-[#0072CE]/20'
    },
    tags: ['Originals', 'Trefoil', 'Tracksuits', 'Terrace'],
    active: true,
    order: 1,
  },
  {
    id: 'puma',
    slug: 'puma',
    name: 'Puma',
    origin: 'Herzogenaurach (Alemania)',
    founded: '1948',
    category: 'Retro & Casuals',
    tagline: 'Forever Faster: de las pistas de tartán al hip-hop de los 80',
    description: 'Puma fusiona el calzado icónico con ropa cómoda de algodón y colecciones de inspiración retro que son básicos esenciales para el uso diario y la cultura urbana.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#E11D48',
    colors: {
      primary: '#BA0C2F',
      accent: '#BA0C2F',
      textOnCard: '#FFFFFF',
      bgDark: '#18080B',
      badgeBg: 'rgba(186, 12, 47, 0.12)',
      badgeBorder: 'rgba(186, 12, 47, 0.35)',
      badgeText: '#F43F5E',
      gradient: 'from-[#18080B] via-[#2A0E14] to-[#BA0C2F]/25'
    },
    tags: ['Retro Sport', 'Algodón', 'Suede', 'B-Boy'],
    active: true,
    order: 2,
  },
  {
    id: 'converse',
    slug: 'converse',
    name: 'Converse',
    origin: 'Malden, Massachusetts (EE. UU.)',
    founded: '1908',
    category: 'Retro & Casuals',
    tagline: 'Más de un siglo definiendo la autenticidad urbana y el calzado de culto',
    description: 'Desde las canchas de baloncesto hasta la escena de rock, skate y streetwear, Converse representa la autenticidad atemporal del lienzo clásico y la expresión individual sin filtros.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#EF4444',
    colors: {
      primary: '#000000',
      accent: '#D81E05',
      textOnCard: '#FFFFFF',
      bgDark: '#111215',
      badgeBg: 'rgba(216, 30, 5, 0.12)',
      badgeBorder: 'rgba(216, 30, 5, 0.35)',
      badgeText: '#F87171',
      gradient: 'from-[#111215] via-[#1A1C22] to-[#D81E05]/20'
    },
    tags: ['All Star', 'Chuck Taylor', 'Canvas', 'Skate & Rock'],
    active: true,
    order: 3,
  },
  {
    id: 'lacoste',
    slug: 'lacoste',
    name: 'Lacoste',
    origin: 'Troyes / París (Francia)',
    founded: '1933',
    category: 'Sport Chic',
    tagline: 'Equilibrio entre ingeniería textil y elegancia atemporal de gama media-alta',
    description: 'A través de su línea Sport representa el equilibrio perfecto entre la ingeniería textil para el tenis o el golf y la elegancia clásica de gama media-alta para vestir bien en cualquier ocasión informal.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#10B981',
    colors: {
      primary: '#004C3F',
      accent: '#D91623',
      textOnCard: '#FFFFFF',
      bgDark: '#071915',
      badgeBg: 'rgba(0, 76, 63, 0.2)',
      badgeBorder: 'rgba(0, 76, 63, 0.45)',
      badgeText: '#2DD4BF',
      gradient: 'from-[#071915] via-[#0E2822] to-[#004C3F]/25'
    },
    tags: ['El Cocodrilo', 'Polos Piqué', 'Tennis Heritage', 'Sport Chic'],
    active: true,
    order: 4,
  },
  {
    id: 'under-armour',
    slug: 'under-armour',
    name: 'Under Armour',
    origin: 'Baltimore, Maryland (EE. UU.)',
    founded: '1996',
    category: 'Rendimiento & Gym',
    tagline: 'Ingeniería textil avanzada para maximizar cada sesión deportiva',
    description: 'Firma especializada enfocada en el gimnasio y la ropa de compresión de alta gama, desarrollada para ofrecer rendimiento técnico y ajuste atlético de precisión.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#8B5CF6',
    colors: {
      primary: '#141414',
      accent: '#D80027',
      textOnCard: '#FFFFFF',
      bgDark: '#170E10',
      badgeBg: 'rgba(216, 0, 39, 0.12)',
      badgeBorder: 'rgba(216, 0, 39, 0.35)',
      badgeText: '#F87171',
      gradient: 'from-[#170E10] via-[#241519] to-[#D80027]/20'
    },
    tags: ['HeatGear', 'Compresión', 'Gym Tech', 'Alto Rendimiento'],
    active: true,
    order: 5,
  },
  {
    id: 'noxa',
    slug: 'noxa',
    name: 'NOXA',
    origin: 'Madrid (España)',
    founded: '2024',
    category: 'Atelier & Autor',
    tagline: 'Curaduría exclusiva, piezas seleccionadas y deadstock contemporáneo',
    description: 'Sello matriz y atelier detrás de PURO RESET. Diseño de autor, tiradas limitadas y curaduría sin compromisos de los estándares más exigentes del streetwear contemporáneo.',
    orderType: 'custom', // 'custom': marca bajo pedido (todas sus prendas se confeccionan por encargo)
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#FF5E00',
    glowColor: '#FF5E00',
    colors: {
      primary: '#FF5E00',
      accent: '#FFC000',
      textOnCard: '#FFFFFF',
      bgDark: '#0A1128',
      badgeBg: 'rgba(255, 94, 0, 0.15)',
      badgeBorder: 'rgba(255, 94, 0, 0.4)',
      badgeText: '#FF5E00',
      gradient: 'from-[#0A1128] via-[#131E3D] to-[#FF5E00]/25'
    },
    tags: ['Atelier', 'Deadstock', 'Edición Limitada', 'Drop Core'],
    active: true,
    order: 6,
  },
  {
    id: 'calvin-klein-jeans',
    slug: 'calvin-klein-jeans',
    name: 'Calvin Klein Jeans',
    origin: 'Nueva York (EE. UU.)',
    founded: '1978',
    category: 'Sport Chic',
    tagline: 'Minimalismo sensual, estética noventera y el icono absoluto del denim neoyorquino',
    description: 'Pioneros en elevar el vaquero a la categoría de alta costura y objeto de deseo global desde su nacimiento en 1978. Calvin Klein Jeans revolucionó la cultura urbana con sus campañas provocadoras, líneas depuradas y un minimalismo monocromático inconfundible que fusiona la sensualidad neoyorquina con básicos de armario imprescindibles.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#F8FAFC',
    colors: {
      primary: '#000000',
      accent: '#FFFFFF',
      textOnCard: '#FFFFFF',
      bgDark: '#0D0F12',
      badgeBg: 'rgba(255, 255, 255, 0.10)',
      badgeBorder: 'rgba(255, 255, 255, 0.30)',
      badgeText: '#E2E8F0',
      gradient: 'from-[#000000] via-[#12141A] to-[#FFFFFF]/15'
    },
    tags: ['Denim', 'Minimalismo', 'New York 90s', 'Monograma CK', 'Streetwear'],
    active: true,
    order: 7,
  },
  {
    id: 'guess-jeans',
    slug: 'guess-jeans',
    name: 'Guess Jeans',
    origin: 'Los Ángeles, California (EE. UU.)',
    founded: '1981',
    category: 'Sport Chic',
    tagline: 'Glamour californiano, siluetas retro de culto y el triángulo de mezclilla lavado',
    description: 'Nacida del sueño americano de los hermanos Marciano en 1981, Guess Jeans transformó para siempre el denim europeo con el lavado a la piedra y cortes ceñidos de inspiración retro. Símbolo del glamour seductor de los años 80 y 90, su icónico triángulo invertido representa la fusión perfecta entre la rebeldía del streetwear californiano y la sensualidad atemporal de las pasarelas.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#E11D48',
    colors: {
      primary: '#C41230',
      accent: '#E11D48',
      textOnCard: '#FFFFFF',
      bgDark: '#18080C',
      badgeBg: 'rgba(196, 18, 48, 0.15)',
      badgeBorder: 'rgba(196, 18, 48, 0.40)',
      badgeText: '#FB7185',
      gradient: 'from-[#18080C] via-[#260B12] to-[#C41230]/25'
    },
    tags: ['Vintage Denim', 'Triángulo Guess', 'Glamour Retro', 'Los Ángeles 80s', 'Lavado a la Piedra'],
    active: true,
    order: 8,
  },
  {
    id: 'tommy-hilfiger',
    slug: 'tommy-hilfiger',
    name: 'Tommy Hilfiger',
    origin: 'Nueva York (EE. UU.)',
    founded: '1985',
    category: 'Sport Chic',
    tagline: 'Classic American Cool: la máxima expresión del estilo preppy con actitud contemporánea',
    description: 'El buque insignia del estilo "Classic American Cool". Fundada en 1985 por Tommy Hilfiger, la firma reinterpretó la estética náutica y universitaria estadounidense combinando cortes elegantes, polos de piqué de calidad insuperable y su inconfundible paleta tricolor azul marino, blanco y rojo carmesí.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '',
    carouselColor: '#9ca3af',
    glowColor: '#3B82F6',
    colors: {
      primary: '#00174F',
      accent: '#D61233',
      textOnCard: '#FFFFFF',
      bgDark: '#060B19',
      badgeBg: 'rgba(214, 18, 51, 0.15)',
      badgeBorder: 'rgba(0, 23, 79, 0.50)',
      badgeText: '#60A5FA',
      gradient: 'from-[#060B19] via-[#0E1733] to-[#D61233]/20'
    },
    tags: ['Classic American Cool', 'Preppy Style', 'Bandera Tricolor', 'Polos Clásicos', 'Varsity'],
    active: true,
    order: 9,
  },
  {
    id: 'tommy-jeans',
    slug: 'tommy-jeans',
    name: 'Tommy Jeans',
    origin: 'Nueva York (EE. UU.)',
    founded: '1996',
    category: 'Retro & Casuals',
    tagline: 'Cultura hip-hop de los 90, chaquetas oversized y el logo bandera que conquistó las calles',
    description: 'El corazón urbano y desenfadado del universo Hilfiger. Nacida en 1996 en plena eclosión del hip-hop y el streetwear de los noventa, Tommy Jeans rescata chaquetas vaqueras con parches gigantes en la espalda, sudaderas de corte boxy y el célebre emblema rectangular que vistieron las mayores leyendas de la música y la cultura callejera.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '/brand/tommy-jeans-transparent.png',
    carouselColor: '#9ca3af',
    glowColor: '#EF4444',
    colors: {
      primary: '#051438',
      accent: '#E01A3A',
      textOnCard: '#FFFFFF',
      bgDark: '#080D1D',
      badgeBg: 'rgba(224, 26, 58, 0.15)',
      badgeBorder: 'rgba(224, 26, 58, 0.35)',
      badgeText: '#F87171',
      gradient: 'from-[#080D1D] via-[#101B3A] to-[#E01A3A]/25'
    },
    tags: ['90s Streetwear', 'Oversized Denim', 'Bandera Tommy', 'Hip-Hop Heritage', 'Sudaderas Boxy'],
    active: true,
    order: 10,
  },
  {
    id: 'us-polo-assn',
    slug: 'us-polo-assn',
    name: 'U.S. Polo Assn.',
    origin: 'Lake Worth, Florida (EE. UU.)',
    founded: '1890',
    category: 'Sport Chic',
    tagline: 'Autenticidad deportiva ecuestre desde 1890 y elegancia casual tradicional',
    description: 'Marca oficial de la United States Polo Association (USPA), fundada en 1890. Representa la auténtica herencia del deporte de reyes: prendas cómodas, resistentes y de corte tradicional con su célebre bordado de los dos jugadores a caballo. Un clásico imprescindible del estilo sport casual que combina tradición ecuestre con elegancia cotidiana.',
    orderType: 'generic',
    heroImage: '',
    logoCarrusel: '/brand/us-polo-assn-transparent.png',
    carouselColor: '#9ca3af',
    glowColor: '#38BDF8',
    colors: {
      primary: '#0B1B3D',
      accent: '#BA1426',
      textOnCard: '#FFFFFF',
      bgDark: '#070F22',
      badgeBg: 'rgba(186, 20, 38, 0.12)',
      badgeBorder: 'rgba(186, 20, 38, 0.35)',
      badgeText: '#38BDF8',
      gradient: 'from-[#070F22] via-[#0D1E42] to-[#BA1426]/20'
    },
    tags: ['Polo Heritage', 'Dos Caballos', 'Sport Casual', 'Desde 1890', 'Piqué de Algodón'],
    active: true,
    order: 11,
  }
];

export function sanitizeBrand(brand) {
  if (!brand) return null;
  const slug = brand.slug || brand.id;
  const effectiveHero = brand.heroImage || '';

  return {
    ...brand,
    founded: brand.founded !== undefined ? String(brand.founded) : '',
    origin: brand.origin || '',
    tagline: brand.tagline || '',
    description: brand.description || '',
    category: brand.category || 'Líderes Mundiales',
    orderType: brand.orderType === 'custom' ? 'custom' : 'generic',
    isCustomOnly: brand.orderType === 'custom',
    carouselColor: brand.carouselColor || (slug === 'noxa' ? '#FF5E00' : '#9ca3af'),
    glowColor: brand.glowColor || brand.colors?.accent || '#FF5E00',
    logoCarrusel: brand.logoCarrusel || brand.logo || '',
    heroImage: effectiveHero,
    active: brand.active !== false,
  };
}

let sharedBrandsFetchedAt = 0;
let sharedBrandsInFlight = null;
const brandsSubscribers = new Set();
const BRANDS_CLIENT_TTL_MS = 3_600_000; // 1 hora en memoria de cliente

function notifyBrandsSubscribers(fullList) {
  const activeList = (fullList || [])
    .filter((b) => b && b.active !== false && !b.deleted && !b.isDeleted)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  brandsSubscribers.forEach((sub) => {
    try {
      sub(activeList, fullList || []);
    } catch {}
  });
}

async function fetchSharedBrands(forceRefresh = false) {
  const now = Date.now();
  const cached = getLiveBrandsCache();
  if (
    !forceRefresh &&
    Array.isArray(cached) &&
    cached.length > 0 &&
    sharedBrandsFetchedAt > 0 &&
    now - sharedBrandsFetchedAt < BRANDS_CLIENT_TTL_MS
  ) {
    return cached;
  }

  if (!forceRefresh && sharedBrandsInFlight) {
    return sharedBrandsInFlight;
  }

  sharedBrandsInFlight = (async () => {
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch('/api/brands', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.brands)) {
            const fromApi = data.brands
              .map(sanitizeBrand)
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            setLiveBrandsCache(fromApi);
            sharedBrandsFetchedAt = Date.now();
            notifyBrandsSubscribers(fromApi);
            return fromApi;
          }
        }
      } catch (err) {
        console.warn('[brands] /api/brands sync notice:', err?.message);
      }
    }

    if (db) {
      try {
        const colRef = query(collection(db, 'brands'), limit(50));
        const snapshot = await getDocs(colRef);
        const fromDb = snapshot.docs
          .map((docSnap) => sanitizeBrand({ id: docSnap.id, ...docSnap.data() }))
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        setLiveBrandsCache(fromDb);
        sharedBrandsFetchedAt = Date.now();
        notifyBrandsSubscribers(fromDb);
        return fromDb;
      } catch (err) {
        console.warn('[brands] Firestore fallback notice:', err?.message);
      }
    }

    return Array.isArray(cached) ? cached : [];
  })().finally(() => {
    sharedBrandsInFlight = null;
  });

  return sharedBrandsInFlight;
}

export function getBrandsRealtime(callback, onError) {
  // 1. Emitir inmediatamente el contenido activo desde la caché si existe
  const cached = getLiveBrandsCache();
  if (Array.isArray(cached) && cached.length > 0) {
    const activeCached = cached
      .filter((b) => b && b.active !== false && !b.deleted && !b.isDeleted)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (typeof callback === 'function' && activeCached.length > 0) {
      callback(activeCached);
    }
  }

  // Escuchar sincronización entre pestañas (Storage Event)
  const handleStorageChange = (e) => {
    if (e.key === 'puro_reset_live_brands' || e.key === 'puro_reset_brands_last_update') {
      try {
        const stored = localStorage.getItem('puro_reset_live_brands');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setLiveBrandsCache(parsed);
            sharedBrandsFetchedAt = Date.now();
            const activeOnly = parsed
              .filter((b) => b && b.active !== false && !b.deleted && !b.isDeleted)
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            if (typeof callback === 'function') callback(activeOnly);
          }
        }
      } catch (err) {}
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageChange);
  }

  if (isDevMode()) {
    const fetchAndCall = () => {
      const allDev = (devAdapter.getCollectionArray('brands') || []).map(sanitizeBrand);
      const fullList = [...allDev].sort((a, b) => (a.order || 0) - (b.order || 0));
      setLiveBrandsCache(fullList);
      const brands = fullList.filter((b) => b.active !== false && !b.deleted && !b.isDeleted);
      callback(brands);
    };
    fetchAndCall();
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageChange);
      }
      devAdapter.subscribe('brands', fetchAndCall)();
    };
  }

  if (!db && typeof window === 'undefined') {
    setLiveBrandsCache([]);
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const sub = (activeList) => {
    if (typeof callback === 'function') callback(activeList);
  };
  brandsSubscribers.add(sub);

  fetchSharedBrands(false)
    .then((fullList) => {
      const activeList = (fullList || [])
        .filter((b) => b && b.active !== false && !b.deleted && !b.isDeleted)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      if (brandsSubscribers.has(sub) && typeof callback === 'function') {
        callback(activeList);
      }
    })
    .catch((err) => {
      if (typeof onError === 'function') onError(err);
    });

  return () => {
    brandsSubscribers.delete(sub);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageChange);
    }
  };
}

export async function getBrandBySlug(slug) {
  if (!slug) return null;
  const staticMatch = getStaticBrandBySlug(slug);
  const s = staticMatch?.slug || String(slug).toLowerCase().trim();

  if (isDevMode()) {
    const list = devAdapter.getCollectionArray('brands');
    const found = list.find((b) => b.slug === s || b.id === s);
    if (found) return sanitizeBrand(found);
    if (staticMatch) return sanitizeBrand(staticMatch);
    return null;
  }

  const cached = getLiveBrandsCache();
  if (Array.isArray(cached) && cached.length > 0) {
    const foundCached = cached.find((b) => b.slug === s || b.id === s);
    if (foundCached) return sanitizeBrand(foundCached);
  }

  if (!db) {
    if (staticMatch) return sanitizeBrand(staticMatch);
    return null;
  }

  try {
    const q = query(collection(db, 'brands'), where('slug', '==', s), limit(1));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return sanitizeBrand({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
    }
  } catch (err) {
    console.warn('[brands] getBrandBySlug error:', err);
  }

  if (staticMatch) return sanitizeBrand(staticMatch);
  return null;
}

export async function getBrandById(id) {
  if (!id) return null;
  if (isDevMode()) {
    const found = devAdapter.getDoc('brands', id);
    if (found) return sanitizeBrand(found);
    const def = DEFAULT_BRANDS.find((b) => b.id === id);
    return def ? sanitizeBrand(def) : null;
  }

  const cached = getLiveBrandsCache();
  if (Array.isArray(cached) && cached.length > 0) {
    const foundCached = cached.find((b) => b.id === id || b.slug === id);
    if (foundCached) return sanitizeBrand(foundCached);
  }

  if (!db) {
    const def = DEFAULT_BRANDS.find((b) => b.id === id);
    return def ? sanitizeBrand(def) : null;
  }

  try {
    const docRef = doc(db, 'brands', id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return sanitizeBrand({ id: snap.id, ...snap.data() });
    }
  } catch (err) {
    console.warn('[brands] getBrandById error:', err);
  }

  const def = DEFAULT_BRANDS.find((b) => b.id === id);
  return def ? sanitizeBrand(def) : null;
}

export function getAllBrands(callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      let brands = devAdapter.getCollectionArray('brands').map(sanitizeBrand);
      brands.sort((a, b) => (a.order || 0) - (b.order || 0));
      callback(brands);
    };
    fetchAndCall();
    return devAdapter.subscribe('brands', fetchAndCall);
  }

  if (!db && typeof window === 'undefined') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const sub = (_activeList, fullList) => {
    if (typeof callback === 'function') callback(fullList || []);
  };
  brandsSubscribers.add(sub);

  fetchSharedBrands(false)
    .then((fullList) => {
      if (brandsSubscribers.has(sub) && typeof callback === 'function') {
        callback(fullList || []);
      }
    })
    .catch((err) => {
      if (typeof callback === 'function') callback([]);
      if (typeof onError === 'function') onError(err);
    });

  return () => {
    brandsSubscribers.delete(sub);
  };
}

function removeBrandFromCache(id) {
  if (typeof window !== 'undefined') {
    const current = getLiveBrandsCache() || [];
    const updated = current.filter(b => b.id !== id && b.slug !== id);
    setLiveBrandsCache(updated);
    try {
      localStorage.setItem('puro_reset_brands_last_update', String(Date.now()));
    } catch (e) {}
    notifyBrandsSubscribers(updated);
    window.dispatchEvent(new CustomEvent('brands_updated', {
      detail: { id, deleted: true }
    }));
  }
}

function syncBrandCaches(id, brandData) {
  if (typeof window !== 'undefined') {
    const slug = brandData.slug || id;

    // Actualizar live cache inmediatamente para que todas las vistas y carruseles lo vean sin recargar
    const current = getLiveBrandsCache() || [];
    const existingIndex = current.findIndex(b => b.id === id || (slug && b.slug === slug));
    let updatedList;
    if (existingIndex >= 0) {
      updatedList = [...current];
      updatedList[existingIndex] = sanitizeBrand({ ...updatedList[existingIndex], ...brandData, id, slug });
    } else {
      updatedList = [...current, sanitizeBrand({ id, slug, ...brandData })];
    }
    updatedList.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    setLiveBrandsCache(updatedList);
    try {
      localStorage.setItem('puro_reset_brands_last_update', String(Date.now()));
    } catch (e) {}

    notifyBrandsSubscribers(updatedList);

    window.dispatchEvent(new CustomEvent('brand_colors_updated', {
      detail: {
        [id]: {
          glowColor: brandData.glowColor,
          carouselColor: brandData.carouselColor,
          logoCarrusel: brandData.logoCarrusel,
        },
        ...(slug ? {
          [slug]: {
            glowColor: brandData.glowColor,
            carouselColor: brandData.carouselColor,
            logoCarrusel: brandData.logoCarrusel,
          }
        } : {})
      }
    }));
    window.dispatchEvent(new CustomEvent('brands_updated', {
      detail: { id, slug, ...brandData }
    }));
  }
}

// Admin OPS
export async function createAdminBrand(data, user) {
  const brandData = {
    ...data,
    founded: data.founded !== undefined ? String(data.founded) : '',
    origin: data.origin || '',
    tagline: data.tagline || '',
    description: data.description || '',
    category: data.category || 'Líderes Mundiales',
    orderType: data.orderType === 'custom' ? 'custom' : 'generic',
    isCustomOnly: data.orderType === 'custom',
    carouselColor: data.carouselColor || (data.slug === 'noxa' ? '#FF5E00' : '#9ca3af'),
    glowColor: data.glowColor || data.colors?.accent || '#FF5E00',
    logoCarrusel: data.logoCarrusel || '',
    heroImage: data.heroImage || '',
    active: data.active !== false,
  };

  if (isDevMode(user)) {
    const created = devAdapter.addDoc('brands', brandData);
    syncBrandCaches(created.id, created);
    return sanitizeBrand(created);
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/brands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(brandData)
      });
      if (res.ok) {
        const json = await res.json();
        const brand = json.brand || json;
        syncBrandCaches(brand.id, brand);
        return sanitizeBrand(brand);
      }
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'Failed to create brand on server');
    } catch (apiErr) {
      console.warn('API /api/admin/brands create error, trying direct Firestore:', apiErr.message);
      if (!db) throw apiErr;
    }
  }

  if (db) {
    const colRef = collection(db, 'brands');
    const docRef = await addDoc(colRef, {
      ...brandData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    syncBrandCaches(docRef.id, brandData);
    return sanitizeBrand({ id: docRef.id, ...brandData });
  }

  if (devAdapter && typeof devAdapter.addDoc === 'function') {
    const created = devAdapter.addDoc('brands', brandData);
    syncBrandCaches(created.id, created);
    return sanitizeBrand(created);
  }

  throw new Error('No database available to create brand');
}

export async function updateAdminBrand(id, data, user) {
  const brandData = {
    ...data,
    active: data.active !== undefined ? Boolean(data.active) : true,
    founded: data.founded !== undefined ? String(data.founded) : '',
    origin: data.origin || '',
    tagline: data.tagline || '',
    description: data.description || '',
    category: data.category || 'Líderes Mundiales',
    orderType: data.orderType === 'custom' ? 'custom' : 'generic',
    isCustomOnly: data.orderType === 'custom',
    carouselColor: data.carouselColor || ((data.slug === 'noxa' || id === 'noxa') ? '#FF5E00' : '#9ca3af'),
    glowColor: data.glowColor || data.colors?.accent || '#FF5E00',
    logoCarrusel: data.logoCarrusel || '',
    heroImage: data.heroImage || '',
  };

  if (isDevMode(user)) {
    const updated = sanitizeBrand(devAdapter.setDoc('brands', id, brandData));
    syncBrandCaches(id, brandData);
    return updated;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/brands', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id, ...brandData })
      });
      if (res.ok) {
        const json = await res.json();
        syncBrandCaches(id, brandData);
        return sanitizeBrand(json.brand || json);
      }
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'Failed to update brand on server');
    } catch (apiErr) {
      console.warn('API /api/admin/brands update error, trying direct Firestore:', apiErr.message);
      if (!db) throw apiErr;
    }
  }

  if (db && id) {
    await setDoc(doc(db, 'brands', id), { ...brandData, updatedAt: new Date().toISOString() }, { merge: true });
    syncBrandCaches(id, brandData);
    return sanitizeBrand({ id, ...brandData });
  }

  if (devAdapter && typeof devAdapter.setDoc === 'function') {
    const updated = sanitizeBrand(devAdapter.setDoc('brands', id, brandData));
    syncBrandCaches(id, brandData);
    return updated;
  }

  throw new Error('Failed to update brand');
}

export async function deleteAdminBrand(id, user) {
  if (isDevMode(user)) {
    const res = devAdapter.deleteDoc('brands', id);
    removeBrandFromCache(id);
    return res;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/brands', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        removeBrandFromCache(id);
        return true;
      }
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'Failed to delete brand on server');
    } catch (apiErr) {
      console.warn('API /api/admin/brands delete error, trying direct Firestore:', apiErr.message);
      if (!db) throw apiErr;
    }
  }

  if (db && id) {
    await deleteDoc(doc(db, 'brands', id));
    removeBrandFromCache(id);
    return true;
  }

  if (devAdapter && typeof devAdapter.deleteDoc === 'function') {
    const res = devAdapter.deleteDoc('brands', id);
    removeBrandFromCache(id);
    return res;
  }

  throw new Error('Failed to delete brand');
}

export async function getAdminBrands(user) {
  if (isDevMode(user)) {
    const list = devAdapter.getCollectionArray('brands').map(sanitizeBrand);
    list.sort((a, b) => (a.order || 0) - (b.order || 0));
    return list;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/brands', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const apiBrands = (data.brands || []).map(sanitizeBrand);
        apiBrands.sort((a, b) => (a.order || 0) - (b.order || 0));
        return apiBrands;
      }
    } catch (e) {
      console.warn('API getAdminBrands error, falling back to direct Firestore/client:', e.message);
    }
  }

  if (db) {
    try {
      const snap = await getDocs(query(collection(db, 'brands'), limit(100)));
      if (!snap.empty) {
        const directBrands = snap.docs.map(d => sanitizeBrand({ id: d.id, ...d.data() }));
        directBrands.sort((a, b) => (a.order || 0) - (b.order || 0));
        return directBrands;
      }
      return [];
    } catch (err) {
      console.warn('Direct Firestore getDocs warning for brands:', err.message);
    }
  }

  return [];
}

export async function reorderAdminBrands(orderedList, user) {
  if (!Array.isArray(orderedList) || orderedList.length === 0) return true;

  const items = orderedList.map((brand, idx) => ({
    id: typeof brand === 'string' ? brand : brand.id,
    order: idx,
  }));

  if (typeof window !== 'undefined') {
    const orderMap = new Map(items.map((it) => [it.id, it.order]));
    const current = getLiveBrandsCache() || [];
    const reordered = current
      .map((b) => ({
        ...b,
        order: orderMap.has(b.id) ? orderMap.get(b.id) : (orderMap.has(b.slug) ? orderMap.get(b.slug) : (b.order ?? 999)),
      }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    setLiveBrandsCache(reordered);
    notifyBrandsSubscribers(reordered);
    window.dispatchEvent(new CustomEvent('brands_updated', {
      detail: { reordered: true, brands: reordered }
    }));
  }

  if (isDevMode(user)) {
    items.forEach((item) => {
      const current = devAdapter.getDoc('brands', item.id) || {};
      devAdapter.setDoc('brands', item.id, { ...current, order: item.order });
    });
    return true;
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/brands', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items }),
      });
      if (res.ok) return true;
    } catch (apiErr) {
      console.warn('API /api/admin/brands PATCH error, trying direct Firestore:', apiErr.message);
    }
  }

  if (db) {
    try {
      const batch = writeBatch(db);
      items.forEach((item) => {
        if (item.id) {
          batch.set(doc(db, 'brands', item.id), { order: item.order, updatedAt: new Date().toISOString() }, { merge: true });
        }
      });
      await batch.commit();
      return true;
    } catch (batchErr) {
      console.error('Direct Firestore batch reorder error for brands:', batchErr);
      throw batchErr;
    }
  }

  if (devAdapter && typeof devAdapter.setDoc === 'function') {
    items.forEach((item) => {
      const current = devAdapter.getDoc('brands', item.id) || {};
      devAdapter.setDoc('brands', item.id, { ...current, order: item.order });
    });
    return true;
  }

  throw new Error('No database available to reorder brands');
}
