import { db, auth } from '@/lib/firebase/client';
import { collection, query, where, orderBy, limit, onSnapshot, getDoc, getDocs, doc, documentId } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { resolveUniqueProductSlug } from '@/lib/utils/slugify';

export { isDevMode };

export const DEFAULT_PRODUCTS = [
  {
    id: 'prod-1',
    name: 'Abrigo de Lana Premium',
    slug: 'abrigo-lana-premium',
    categoryId: '',
    category: '',
    price: 12900,
    compareAtPrice: 15900,
    originalPrice: 15900,
    rating: 0,
    reviewCount: 0,
    badge: 'Bestseller',
    brand: 'Atelier Nord',
    description: 'Confeccionado en mezcla de lana merino y cachemira con corte minimalista y forro térmico transpirable.',
    images: [
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
    ],
    featured: true,
    active: true,
    stock: 35,
    sku: 'ABR-001',
    characteristics: {},
    features: [],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    options: [
      { name: 'Talla', value: 'XS', stock: 5 },
      { name: 'Talla', value: 'S', stock: 8 },
      { name: 'Talla', value: 'M', stock: 12 },
      { name: 'Talla', value: 'L', stock: 6 },
      { name: 'Talla', value: 'XL', stock: 4 }
    ],
  },
  {
    id: 'prod-2',
    name: 'Jersey de Cachemira Cuello Alto',
    slug: 'jersey-cachemira-cuello-alto',
    categoryId: '',
    category: '',
    price: 8900,
    compareAtPrice: 0,
    originalPrice: 0,
    rating: 0,
    reviewCount: 0,
    badge: 'Exclusivo',
    brand: 'Atelier Nord',
    description: 'Tejido fino de cachemira 100% pura procedente de fuentes éticas, suave al tacto y máxima calidez.',
    images: [
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
    ],
    featured: true,
    active: true,
    stock: 24,
    sku: 'JER-002',
    characteristics: {},
    features: [],
    sizes: ['S', 'M', 'L'],
    options: [
      { name: 'Talla', value: 'S', stock: 6 },
      { name: 'Talla', value: 'M', stock: 12 },
      { name: 'Talla', value: 'L', stock: 6 }
    ],
  },
  {
    id: 'prod-3',
    name: 'Vestido Midi Satinado',
    slug: 'vestido-midi-satinado',
    categoryId: '',
    category: '',
    price: 7500,
    compareAtPrice: 9500,
    originalPrice: 9500,
    rating: 0,
    reviewCount: 0,
    badge: 'Oferta',
    brand: 'Aura Studio',
    description: 'Caída impecable en satén de seda sostenible con espalda descubierta y tirantes cruzados regulables.',
    images: [
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
      '/puro-reset-pantera-camiseta.jpg',
    ],

    featured: false,
    active: true,
    stock: 18,
    sku: 'VES-003',
    characteristics: {},
    features: [],
    sizes: ['XS', 'S', 'M', 'L'],
    options: [
      { name: 'Talla', value: 'XS', stock: 4 },
      { name: 'Talla', value: 'S', stock: 6 },
      { name: 'Talla', value: 'M', stock: 5 },
      { name: 'Talla', value: 'L', stock: 3 }
    ],
  },
  {
    id: 'prod-4',
    name: 'Pantalón Chino Clásico Elástico',
    slug: 'pantalon-chino-clasico',
    categoryId: '',
    category: '',
    price: 5900,
    compareAtPrice: 0,
    originalPrice: 0,
    rating: 0,
    reviewCount: 0,
    badge: 'Nuevo',
    brand: 'Terra Goods',
    description: 'Algodón elástico peinado de alta densidad con acabado antipilling y costuras reforzadas de doble puntada.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: true,
    active: true,
    stock: 30,
    sku: 'PAN-004',
    characteristics: {},
    features: [],
    sizes: ['38', '40', '42', '44'],
    options: [
      { name: 'Talla', value: '38', stock: 6 },
      { name: 'Talla', value: '40', stock: 10 },
      { name: 'Talla', value: '42', stock: 8 },
      { name: 'Talla', value: '44', stock: 6 }
    ],
  },
  {
    id: 'prod-5',
    name: 'Sobrecamisa de Pana Heavyweight',
    slug: 'sobrecamisa-pana-heavyweight',
    categoryId: '',
    category: '',
    price: 6900,
    compareAtPrice: 8500,
    originalPrice: 8500,
    rating: 0,
    reviewCount: 0,
    badge: 'Popular',
    brand: 'Terra Goods',
    description: 'Tejido de pana gruesa de 8 canales con tacto suave, estructura resistente y botones con efecto carey.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: true,
    active: true,
    stock: 20,
    sku: 'SOB-005',
    characteristics: {},
    features: [],
    sizes: ['S', 'M', 'L', 'XL'],
    options: [
      { name: 'Talla', value: 'S', stock: 4 },
      { name: 'Talla', value: 'M', stock: 8 },
      { name: 'Talla', value: 'L', stock: 6 },
      { name: 'Talla', value: 'XL', stock: 2 }
    ],
  },
  {
    id: 'prod-6',
    name: 'Camiseta Básica Algodón Orgánico 240g',
    slug: 'camiseta-basica-algodon-organico',
    categoryId: '',
    category: '',
    price: 2900,
    compareAtPrice: 0,
    originalPrice: 0,
    rating: 0,
    reviewCount: 0,
    badge: 'Esencial',
    brand: 'Atelier Nord',
    description: 'Camiseta de gramaje pesado confeccionada en algodón orgánico peinado con certificación GOTS.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: false,
    active: true,
    stock: 40,
    sku: 'CAM-006',
    characteristics: {},
    features: [],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    options: [
      { name: 'Talla', value: 'XS', stock: 5 },
      { name: 'Talla', value: 'S', stock: 10 },
      { name: 'Talla', value: 'M', stock: 12 },
      { name: 'Talla', value: 'L', stock: 10 },
      { name: 'Talla', value: 'XL', stock: 3 }
    ],
  },
  {
    id: 'prod-7',
    name: 'Zapatillas de Cuero Minimalistas',
    slug: 'zapatillas-cuero-minimalistas',
    categoryId: '',
    category: '',
    price: 9500,
    compareAtPrice: 12000,
    originalPrice: 12000,
    rating: 0,
    reviewCount: 0,
    badge: 'Bestseller',
    brand: 'Vanguard Studio',
    description: 'Cuero napa vacuno de primera selección curtido en Italia con suela de caucho natural cosida a mano a 360 grados.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: true,
    active: true,
    stock: 24,
    sku: 'ZAP-007',
    characteristics: {},
    features: [],
    sizes: ['39', '40', '41', '42', '43'],
    options: [
      { name: 'Talla', value: '39', stock: 3 },
      { name: 'Talla', value: '40', stock: 5 },
      { name: 'Talla', value: '41', stock: 6 },
      { name: 'Talla', value: '42', stock: 6 },
      { name: 'Talla', value: '43', stock: 4 }
    ],
  },
  {
    id: 'prod-8',
    name: 'Botines Chelsea de Ante Encerado',
    slug: 'botines-chelsea-ante',
    categoryId: '',
    category: '',
    price: 13900,
    compareAtPrice: 0,
    originalPrice: 0,
    rating: 0,
    reviewCount: 0,
    badge: 'Exclusivo',
    brand: 'Vanguard Studio',
    description: 'Botines de diseño inglés en ante repelente al agua, paneles elásticos de ajuste preciso y suela de crepé natural.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: false,
    active: true,
    stock: 15,
    sku: 'BOT-008',
    characteristics: {},
    features: [],
    sizes: ['40', '41', '42', '43'],
    options: [
      { name: 'Talla', value: '40', stock: 3 },
      { name: 'Talla', value: '41', stock: 4 },
      { name: 'Talla', value: '42', stock: 5 },
      { name: 'Talla', value: '43', stock: 3 }
    ],
  },
  {
    id: 'prod-9',
    name: 'Gafas de Sol de Acetato Carey Polarizadas',
    slug: 'gafas-sol-acetato-carey',
    categoryId: '',
    category: '',
    price: 4900,
    compareAtPrice: 6500,
    originalPrice: 6500,
    rating: 0,
    reviewCount: 0,
    badge: 'Oferta',
    brand: 'Aura Studio',
    description: 'Montura geométrica en acetato orgánico italiano con lentes polarizadas de protección total UV400 categoría 3.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: true,
    active: true,
    stock: 35,
    sku: 'GAF-009',
    characteristics: {},
    features: [],
    sizes: ['Única'],
    options: [
      { name: 'Talla', value: 'Única', stock: 35 }
    ],
  },
  {
    id: 'prod-10',
    name: 'Bolso Tote de Cuero Vegano Estructurado',
    slug: 'bolso-tote-cuero-vegano',
    categoryId: '',
    category: '',
    price: 11500,
    compareAtPrice: 0,
    originalPrice: 0,
    rating: 0,
    reviewCount: 0,
    badge: 'Bestseller',
    brand: 'Aura Studio',
    description: 'Diseño arquitectónico elaborado con piel vegetal biodegradable derivada de subproductos de manzana con compartimento para portátil.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: true,
    active: true,
    stock: 20,
    sku: 'BOL-010',
    characteristics: {},
    features: [],
    sizes: ['Única'],
    options: [
      { name: 'Talla', value: 'Única', stock: 20 }
    ],
  },
  {
    id: 'prod-11',
    name: 'Gorro de Lana Merino Acanalado',
    slug: 'gorro-lana-merino-acanalado',
    categoryId: '',
    category: '',
    price: 3500,
    compareAtPrice: 0,
    originalPrice: 0,
    rating: 0,
    reviewCount: 0,
    badge: 'Nuevo',
    brand: 'Atelier Nord',
    description: 'Punto acanalado grueso de lana merino extrafina sin teñir con dobladillo ancho regulable y tacto sedoso sin picor.',
    images: ['/puro-reset-pantera-camiseta.jpg'],
    featured: false,
    active: true,
    stock: 28,
    sku: 'GOR-011',
    characteristics: {},
    features: [],
    sizes: ['Única'],
    options: [
      { name: 'Talla', value: 'Única', stock: 28 }
    ],
  },
];

let sharedPublicProductsCache = null;
let sharedPublicProductsTimestamp = 0;
let sharedPublicProductsInFlight = null;
const PUBLIC_PRODUCTS_TTL_MS = 60 * 60 * 1000;
const publicProductSubscribers = new Set();

function notifyPublicProductsSubscribers(list) {
  publicProductSubscribers.forEach((sub) => {
    try {
      if (sub.categoryId && sub.categoryId !== 'all') {
        const filtered = list.filter(
          (p) => p.categoryId === sub.categoryId || p.category === sub.categoryId
        );
        sub.callback(filtered);
      } else {
        sub.callback(list);
      }
    } catch {}
  });
}

async function fetchSharedPublicProducts(forceRefresh = false) {
  const now = Date.now();
  if (
    !forceRefresh &&
    Array.isArray(sharedPublicProductsCache) &&
    now - sharedPublicProductsTimestamp < PUBLIC_PRODUCTS_TTL_MS
  ) {
    return sharedPublicProductsCache;
  }

  if (!forceRefresh && sharedPublicProductsInFlight) {
    return sharedPublicProductsInFlight;
  }

  sharedPublicProductsInFlight = (async () => {
    try {
      if (typeof window !== 'undefined') {
        const url = forceRefresh ? `/api/products?t=${Date.now()}` : '/api/products';
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.products)) {
            sharedPublicProductsCache = data.products;
            sharedPublicProductsTimestamp = Date.now();
            notifyPublicProductsSubscribers(sharedPublicProductsCache);
            return sharedPublicProductsCache;
          }
        }
      }
    } catch (err) {
      console.warn('[products] fetchSharedPublicProducts notice:', err?.message);
    } finally {
      sharedPublicProductsInFlight = null;
    }
    return sharedPublicProductsCache || DEFAULT_PRODUCTS.filter((p) => p.active !== false);
  })();

  return sharedPublicProductsInFlight;
}

if (typeof window !== 'undefined') {
  window.addEventListener('products_updated', () => {
    sharedPublicProductsTimestamp = 0;
    fetchSharedPublicProducts(true).catch(() => {});
  });
}

export async function getPublicProducts(forceRefresh = false) {
  return fetchSharedPublicProducts(forceRefresh);
}

export function getProductsRealtime(categoryId, callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      let items = devAdapter.getCollectionArray('products').filter(p => p.active !== false);
      if (categoryId) {
        const cats = devAdapter.getCollectionArray('categories');
        const targetCat = cats.find(c => c.id === categoryId || c.slug === categoryId || c.name?.toLowerCase() === categoryId?.toLowerCase());
        const validKeys = new Set([categoryId]);
        if (targetCat) {
          if (targetCat.id) validKeys.add(targetCat.id);
          if (targetCat.slug) validKeys.add(targetCat.slug);
          if (targetCat.name) validKeys.add(targetCat.name);
        }
        items = items.filter(p => (
          validKeys.has(p.categoryId) ||
          validKeys.has(p.category) ||
          (targetCat && p.category && targetCat.name && p.category.toLowerCase() === targetCat.name.toLowerCase()) ||
          (targetCat && p.category && targetCat.slug && p.category.toLowerCase() === targetCat.slug.toLowerCase())
        ));
      }
      callback(items || []);
    };
    fetchAndCall();
    return devAdapter.subscribe('products', fetchAndCall);
  }

  const subEntry = { categoryId, callback };
  publicProductSubscribers.add(subEntry);

  if (Array.isArray(sharedPublicProductsCache)) {
    const initial =
      categoryId && categoryId !== 'all'
        ? sharedPublicProductsCache.filter(
            (p) => p.categoryId === categoryId || p.category === categoryId
          )
        : sharedPublicProductsCache;
    callback(initial);
  }

  fetchSharedPublicProducts(false)
    .then((list) => {
      if (!publicProductSubscribers.has(subEntry)) return;
      const filtered =
        categoryId && categoryId !== 'all'
          ? list.filter((p) => p.categoryId === categoryId || p.category === categoryId)
          : list;
      callback(filtered);
    })
    .catch((err) => {
      if (typeof onError === 'function') onError(err);
    });

  return () => {
    publicProductSubscribers.delete(subEntry);
  };
}

export function getAllProducts(callback, onError) {
  return getProductsRealtime(null, callback, onError);
}

export function subscribeProducts(callback, onError) {
  return getProductsRealtime(null, callback, onError);
}

export function isProductUnderDemand(p) {
  if (!p) return false;
  return Boolean(
    p.bajoPedido === true ||
    p.bajoPedido === 'true' ||
    p.isCustomOrder === true ||
    p.isCustomOrder === 'true' ||
    p.orderType === 'custom' ||
    p.orderType === 'bajo_pedido' ||
    p.orderType === 'custom_order' ||
    (typeof p.brand === 'string' && p.brand.trim().toUpperCase() === 'NOXA')
  );
}

export function getFeaturedProductsRealtime(callback, onError) {
  return getProductsRealtime(null, (allProds) => {
    const list = Array.isArray(allProds) ? allProds : [];
    let feats = list.filter(p => (p.featured === true || p.featured === 'true' || p.featured === 1 || p.isFeatured === true) && !isProductUnderDemand(p) && p.active !== false);
    if (feats.length === 0) {
      feats = list.filter(p => !isProductUnderDemand(p) && p.active !== false).slice(0, 8);
    }
    callback(feats);
  }, onError);
}

export function getOnDemandProductsRealtime(callback, onError) {
  return getProductsRealtime(null, (allProds) => {
    const list = Array.isArray(allProds) ? allProds : [];
    const onDemand = list.filter(p => isProductUnderDemand(p) && p.active !== false);
    callback(onDemand);
  }, onError);
}

export async function getProductBySlug(rawSlug) {
  const slug = String(rawSlug || '').trim();
  const lowerSlug = slug.toLowerCase();
  const upperSlug = slug.toUpperCase();

  if (isDevMode()) {
    const items = devAdapter.getCollectionArray('products').filter(p => p.active !== false && p.active !== 'false');
    return items.find(p => 
      p.slug === slug || 
      p.slug?.toLowerCase() === lowerSlug || 
      p.sku === upperSlug || 
      p.sku?.toLowerCase() === lowerSlug ||
      p.sendcloudSku === upperSlug ||
      (Array.isArray(p.legacySlugs) && p.legacySlugs.includes(lowerSlug))
    ) || null;
  }

  // Buscar primero en el catálogo cacheado si tiene opciones de tallas completas
  try {
    const list = await fetchSharedPublicProducts(false);
    if (Array.isArray(list) && list.length > 0) {
      const found = list.find(
        (p) =>
          p.active !== false &&
          p.active !== 'false' &&
          (p.slug === slug ||
            p.slug?.toLowerCase() === lowerSlug ||
            p.sku === upperSlug ||
            p.sku?.toLowerCase() === lowerSlug ||
            p.sendcloudSku === upperSlug ||
            (Array.isArray(p.legacySlugs) && p.legacySlugs.includes(lowerSlug)) ||
            p.id === slug)
      );
      if (found && Array.isArray(found.options) && found.options.length > 0) return found;
    }
  } catch {}

  // Si no estaba en el listado en memoria o carecía de options, consultar el endpoint individual
  try {
    const res = await fetch(`/api/products/${encodeURIComponent(slug)}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.product && data.product.active !== false && data.product.active !== 'false') {
        return data.product;
      }
    }
  } catch {}

  if (!db) return null;
  const filterActiveDoc = (docSnap) => {
    const d = { id: docSnap.id, ...docSnap.data() };
    return d.active !== false && d.active !== 'false' ? d : null;
  };

  // Consultas directas de fallback a Firestore
  const q = query(collection(db, 'products'), where('slug', '==', slug), limit(1));
  const snapshot = await getDocs(q);
  if (!snapshot.empty) return filterActiveDoc(snapshot.docs[0]);

  if (lowerSlug !== slug) {
    const qLower = query(collection(db, 'products'), where('slug', '==', lowerSlug), limit(1));
    const snapLower = await getDocs(qLower);
    if (!snapLower.empty) return filterActiveDoc(snapLower.docs[0]);
  }

  const qSku = query(collection(db, 'products'), where('sku', '==', upperSlug), limit(1));
  const snapSku = await getDocs(qSku);
  if (!snapSku.empty) return filterActiveDoc(snapSku.docs[0]);

  const qScSku = query(collection(db, 'products'), where('sendcloudSku', '==', upperSlug), limit(1));
  const snapScSku = await getDocs(qScSku);
  if (!snapScSku.empty) return filterActiveDoc(snapScSku.docs[0]);

  return null;
}

export async function getProductById(id, user) {
  if (isDevMode(user)) {
    return devAdapter.getDoc('products', id);
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/admin/products/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const json = await res.json();
        if (json.product) return json.product;
      }
    } catch (e) {
      console.warn('API getProductById warning:', e.message);
    }
  }
  if (!db) return null;
  try {
    const docRef = doc(db, 'products', id);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) return null;
    return { id: docSnap.id, ...docSnap.data() };
  } catch (err) {
    console.warn('Direct Firestore getDoc warning:', err.message);
    return null;
  }
}

export async function getProductsByCategory(categoryId) {
  if (isDevMode()) {
    const cats = devAdapter.getCollectionArray('categories');
    const targetCat = cats.find(c => c.id === categoryId || c.slug === categoryId || c.name?.toLowerCase() === categoryId?.toLowerCase());
    const validKeys = new Set([categoryId]);
    if (targetCat) {
      if (targetCat.id) validKeys.add(targetCat.id);
      if (targetCat.slug) validKeys.add(targetCat.slug);
      if (targetCat.name) validKeys.add(targetCat.name);
    }
    return devAdapter.getCollectionArray('products').filter(p => {
      if (p.active === false) return false;
      if (validKeys.has(p.categoryId) || validKeys.has(p.category)) return true;
      if (targetCat && p.category && targetCat.name && p.category.toLowerCase() === targetCat.name.toLowerCase()) return true;
      if (targetCat && p.category && targetCat.slug && p.category.toLowerCase() === targetCat.slug.toLowerCase()) return true;
      return false;
    });
  }
  try {
    const list = await fetchSharedPublicProducts(false);
    if (Array.isArray(list) && list.length > 0) {
      return list.filter(
        (p) =>
          p.active !== false &&
          (p.categoryId === categoryId || p.category === categoryId)
      );
    }
  } catch {}
  if (!db) return [];
  const q = query(collection(db, 'products'), where('categoryId', '==', categoryId), where('active', '==', true), limit(50));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function getFeaturedProducts() {
  if (isDevMode()) {
    let feats = devAdapter.getCollectionArray('products').filter(p => (p.featured === true || p.featured === 'true' || p.featured === 1 || p.isFeatured === true) && !isProductUnderDemand(p) && p.active !== false);
    if (feats.length === 0) {
      feats = devAdapter.getCollectionArray('products').filter(p => !isProductUnderDemand(p) && p.active !== false).slice(0, 8);
    }
    return feats;
  }
  try {
    const list = await fetchSharedPublicProducts(false);
    if (Array.isArray(list) && list.length > 0) {
      const activeList = list.filter((p) => p.active !== false && !isProductUnderDemand(p));
      const tagged = activeList.filter(
        (p) => p.featured === true || p.featured === 'true' || p.featured === 1 || p.isFeatured === true
      );
      return tagged.length > 0 ? tagged : activeList.slice(0, 8);
    }
  } catch {}
  if (!db) return [];
  try {
    const q = query(collection(db, 'products'), where('featured', '==', true), where('active', '==', true), limit(20));
    const snapshot = await getDocs(q);
    let feats = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(p => !isProductUnderDemand(p));
    if (feats.length === 0) {
      const allQ = query(collection(db, 'products'), limit(30));
      const allSnap = await getDocs(allQ);
      const allList = allSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.active !== false && !isProductUnderDemand(p));
      const tagged = allList.filter(p => p.featured === true || p.featured === 'true' || p.featured === 1 || p.isFeatured === true);
      feats = tagged.length > 0 ? tagged : allList.slice(0, 8);
    }
    return feats;
  } catch (err) {
    return [];
  }
}

export async function getOnDemandProducts() {
  if (isDevMode()) {
    return devAdapter.getCollectionArray('products').filter(p => isProductUnderDemand(p) && p.active !== false);
  }
  try {
    const list = await fetchSharedPublicProducts(false);
    if (Array.isArray(list) && list.length > 0) {
      return list.filter((p) => isProductUnderDemand(p) && p.active !== false);
    }
  } catch {}
  if (!db) return [];
  try {
    const allQ = query(collection(db, 'products'), limit(50));
    const allSnap = await getDocs(allQ);
    return allSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => isProductUnderDemand(p) && p.active !== false);
  } catch (e) {
    console.warn('getOnDemandProducts notice:', e);
    return [];
  }
}

export async function getProductsByIds(ids) {
  if (isDevMode()) {
    return devAdapter.getCollectionArray('products').filter(p => ids.includes(p.id));
  }
  if (!db) return [];
  if (!ids || ids.length === 0) return [];
  const safeIds = ids.slice(0, 30);
  const q = query(collection(db, 'products'), where(documentId(), 'in', safeIds), limit(30));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function createAdminProduct(data, user) {
  cachedAdminProducts = null;
  if (isDevMode(user)) {
    const existingList = devAdapter.getCollectionArray('products') || [];
    const candidateSku = String(data.sku || data.sendcloudSku || '').trim().toUpperCase();
    if (candidateSku) {
      const collision = existingList.find(
        (p) => String(p.sku || p.sendcloudSku || '').trim().toUpperCase() === candidateSku
      );
      if (collision) {
        throw new Error(`El SKU "${candidateSku}" ya está en uso por otro producto ("${collision.name}"). El SKU no puede estar repetido entre productos.`);
      }
    }
    const finalSku = candidateSku || `PROD-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    // El enlace del producto es obligatoriamente su SKU (tanto para pedidos por encargo como normales)
    const skuSlug = slugify(finalSku);
    const uniqueSlug = resolveUniqueProductSlug({
      candidateSlug: skuSlug,
      sku: finalSku,
      productName: finalSku,
      existingProducts: existingList,
    });
    return devAdapter.addDoc('products', {

      ...data,
      slug: uniqueSlug,
      sku: finalSku,
      sendcloudSku: finalSku,
      sendcloudSynced: true,
      createdAt: Date.now(),
    });
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to create product');
  }
  const json = await res.json();
  sharedPublicProductsTimestamp = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('products_updated'));
  }
  return json.product || json;
}

export async function updateAdminProduct(id, data, user) {
  cachedAdminProducts = null;
  if (isDevMode(user)) {
    const existing = devAdapter.getDoc('products', id) || {};
    const existingSku = String(existing.sku || existing.sendcloudSku || '').trim().toUpperCase();
    const requestedSku = String(data.sku || data.sendcloudSku || '').trim().toUpperCase();
    if (existingSku && requestedSku && requestedSku !== existingSku) {
      throw new Error(`El SKU del producto ("${existingSku}") es inmutable y no puede modificarse una vez creado.`);
    }
    const finalSku = existingSku || requestedSku;
    const existingList = devAdapter.getCollectionArray('products') || [];
    // El enlace del producto es obligatoriamente su SKU
    const skuSlug = slugify(finalSku);
    const uniqueSlug = resolveUniqueProductSlug({
      candidateSlug: skuSlug,
      sku: finalSku,
      productName: finalSku,
      existingProducts: existingList,
      currentProductId: id,
    });
    return devAdapter.setDoc('products', id, {
      ...existing,
      ...data,
      slug: uniqueSlug,
      sku: finalSku,
      sendcloudSku: finalSku,
      sendcloudSynced: true,
      updatedAt: Date.now(),
    });
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/products', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ id, ...data })
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to update product');
  }
  const json = await res.json();
  sharedPublicProductsTimestamp = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('products_updated'));
  }
  return json.product || json;
}

let cachedAdminProducts = null;
let cachedAdminProductsAuthenticated = false;
let lastProductsFetchTime = 0;

export async function getAdminProducts(user, forceRefresh = false) {
  const now = Date.now();
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  const hasAuth = Boolean(authUser && typeof authUser.getIdToken === 'function');

  if (
    !forceRefresh &&
    cachedAdminProducts &&
    (now - lastProductsFetchTime < 30000) &&
    (!hasAuth || cachedAdminProductsAuthenticated)
  ) {
    return cachedAdminProducts;
  }

  if (isDevMode(user)) {
    cachedAdminProducts = devAdapter.getCollectionArray('products').sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));
    cachedAdminProductsAuthenticated = true;
    lastProductsFetchTime = now;
    return cachedAdminProducts;
  }
  if (hasAuth) {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/products', { headers: { Authorization: 'Bearer ' + token } });
      if (res.ok) {
        const data = await res.json();
        cachedAdminProducts = data.products || [];
        cachedAdminProductsAuthenticated = true;
        lastProductsFetchTime = now;
        return cachedAdminProducts;
      }
    } catch (e) {
      console.warn('API getAdminProducts error, falling back to public endpoint:', e.message);
    }
  }
  // Fallback to public endpoint
  try {
    const res = await fetch('/api/products');
    if (res.ok) {
      const data = await res.json();
      cachedAdminProducts = data.products || [];
      cachedAdminProductsAuthenticated = false;
      lastProductsFetchTime = now;
      return cachedAdminProducts;
    }
  } catch (err) {}
  return cachedAdminProducts || [];
}

export async function deleteAdminProduct(id, user) {
  cachedAdminProducts = null;
  if (isDevMode(user)) {
    return devAdapter.deleteDoc('products', id);
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser) throw new Error('Usuario no autenticado');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/admin/products', { 
    method: 'DELETE', 
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ id })
  });
  if (!res.ok) throw new Error('Failed to delete product');
  sharedPublicProductsTimestamp = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('products_updated'));
  }
}

export async function reseedDemoProducts(user) {
  if (isDevMode(user)) {
    const store = devAdapter.getStore();
    store.products = {};
    DEFAULT_PRODUCTS.forEach(p => {
      store.products[p.id] = { ...p };
    });
    store.__seeded_products = true;
    devAdapter.saveStore(store);
    devAdapter.emit('products');
    return devAdapter.getCollectionArray('products');
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: 'reseed' })
    });
    if (res.ok) return DEFAULT_PRODUCTS;
  }
  return DEFAULT_PRODUCTS;
}

export async function clearAllProducts(user, adminWords = []) {
  if (isDevMode(user)) {
    return devAdapter.clearAllProducts();
  }
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    const res = await fetch('/api/admin/products', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ clearAll: true, adminWords })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to clear catalog');
    return data;
  }
  throw new Error('No authenticated user');
}

export async function syncAllProductsToStripe(user) {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: 'sync-all' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to sync catalog with Stripe');
    return data;
  }
  throw new Error('No authenticated user');
}

export async function syncSingleProductToStripe(productId, user) {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: 'sync-one', id: productId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to sync product with Stripe');
    return data;
  }
  throw new Error('No authenticated user');
}



export async function syncAllProductsToSendcloud(user) {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: 'sync-sendcloud-all' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to sync catalog with Sendcloud');
    return data;
  }
  throw new Error('No authenticated user');
}

export async function syncSingleProductToSendcloud(productId, user) {
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    const token = await authUser.getIdToken();
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: 'sync-sendcloud-one', id: productId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to sync product with Sendcloud');
    return data;
  }
  throw new Error('No authenticated user');
}
