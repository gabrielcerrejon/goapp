import { unstable_cache } from "next/cache";
import { adminDB } from "@/lib/firebase/admin";
import { DEFAULT_PRODUCTS } from "@/services/products";
import { CACHE_TAGS } from "@/lib/cache/serverCache";

const getCachedSitemapProducts = unstable_cache(
  async () => {
    if (!adminDB) return [];
    const snap = await adminDB
      .collection("products")
      .select("slug", "images", "active")
      .limit(150)
      .get();
    if (snap.empty) return [];
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => p.active !== false);
  },
  ["sitemap-products-v1"],
  { tags: [CACHE_TAGS.PRODUCTS], revalidate: 3600 }
);

export default async function sitemap() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://yougotthis.app";
  const lastMod = new Date().toISOString().split("T")[0];

  // 1. Rutas estáticas principales
  const staticRoutes = [
    { url: `${siteUrl}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/es-ES`, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/en-US`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/fr-FR`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/catalog`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/about`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/reviews`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteUrl}/terms`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/cookies`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/aviso-legal`, changeFrequency: "monthly", priority: 0.3 },
  ].map((route) => ({
    ...route,
    lastModified: lastMod,
  }));

  // 2. Obtener productos activos de Firestore (cacheados en Data Cache)
  let products = [];
  if (adminDB) {
    try {
      products = await getCachedSitemapProducts();
    } catch (e) {}
  }

  if (products.length === 0) {
    products = DEFAULT_PRODUCTS.filter((p) => p.active !== false);
  }

  // 3. Generar entradas de productos con imágenes indexables para Google Images
  const productRoutes = [];
  for (const prod of products) {
    const slug = prod.slug || prod.id;
    const images = Array.isArray(prod.images) ? prod.images : [];
    
    // Entrada por cada idioma principal
    for (const locale of ["es-ES", "en-US", "fr-FR"]) {
      productRoutes.push({
        url: `${siteUrl}/${locale}/products/${slug}`,
        lastModified: lastMod,
        changeFrequency: "weekly",
        priority: 0.85,
        images: images.map((img) =>
          img.startsWith("http") ? img : `${siteUrl}${img.startsWith("/") ? "" : "/"}${img}`
        ),
      });
    }
  }

  return [...staticRoutes, ...productRoutes];
}
