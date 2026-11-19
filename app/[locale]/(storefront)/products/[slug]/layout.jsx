import { unstable_cache } from "next/cache";
import { adminDB } from "@/lib/firebase/admin";
import { DEFAULT_PRODUCTS } from "@/services/products";
import { CACHE_TAGS } from "@/lib/cache/serverCache";

export const revalidate = 86400;

const PRODUCT_DETAIL_FIELDS = [
  "name",
  "title",
  "slug",
  "description",
  "price",
  "originalPrice",
  "discount",
  "stock",
  "category",
  "categoryId",
  "brand",
  "brandId",
  "image",
  "images",
  "sizes",
  "colors",
  "variants",
  "options",
  "featured",
  "isFeatured",
  "active",
  "badge",
  "sku",
  "weight",
  "rating",
  "reviewCount",
  "reviewsCount",
  "tags",
  "metadata",
  "createdAt",
  "updatedAt",
];

async function fetchProductBySlugServer(slug) {
  if (adminDB && slug) {
    try {
      const colRef = adminDB.collection("products");
      const projectedCol =
        typeof colRef.select === "function"
          ? colRef.select(...PRODUCT_DETAIL_FIELDS)
          : colRef;
      const snap = await projectedCol
        .where("slug", "==", slug)
        .limit(1)
        .get();
      if (!snap.empty) {
        return { id: snap.docs[0].id, ...snap.docs[0].data() };
      }
      const byIdSnap = await colRef.doc(String(slug)).get();
      if (byIdSnap.exists) {
        return { id: byIdSnap.id, ...byIdSnap.data() };
      }
    } catch {}
  }
  return DEFAULT_PRODUCTS.find((p) => p.slug === slug || p.id === slug) || null;
}

const getCachedProductBySlug = unstable_cache(
  async (slug) => fetchProductBySlugServer(slug),
  ["product-layout-by-slug-v2"],
  { tags: [CACHE_TAGS.PRODUCTS], revalidate: 86400 }
);

async function resolveProductForSlug(slug) {
  try {
    return await getCachedProductBySlug(slug);
  } catch {
    return fetchProductBySlugServer(slug);
  }
}

export async function generateMetadata({ params }) {
  const { slug, locale = "es-ES" } = params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://puroreset.com";

  const product = await resolveProductForSlug(slug);

  if (!product) {
    return {
      title: "Producto | PURO RESET",
      description: "Prenda y pieza de moda urbana en PURO RESET.",
    };
  }

  const title = `${product.name} | PURO RESET`;
  const description =
    product.description ||
    `Descubre ${product.name} en PURO RESET. Moda urbana, piezas de archivo y streetwear premium.`;

  const ogImages = (
    Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : ["/puro-reset-pantera-camiseta.jpg"]
  ).map((img, idx) => {
    const fullUrl = img.startsWith("http")
      ? img
      : `${siteUrl}${img.startsWith("/") ? "" : "/"}${img}`;
    return {
      url: fullUrl,
      alt: `${product.name} - Foto ${idx + 1}`,
    };
  });

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${siteUrl}/${locale}/products/${slug}`,
      siteName: "PURO RESET",
      images: ogImages,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((i) => i.url),
    },
  };
}

export default async function ProductLayout({ children, params }) {
  const { slug } = params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://puroreset.com";

  const product = await resolveProductForSlug(slug);

  const jsonLd = product
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        image: (product.images || []).map((img) =>
          img.startsWith("http") ? img : `${siteUrl}${img.startsWith("/") ? "" : "/"}${img}`
        ),
        description: product.description || product.name,
        sku: product.sku || product.id,
        brand: {
          "@type": "Brand",
          name: product.brand || "PURO RESET",
        },
        offers: {
          "@type": "Offer",
          url: `${siteUrl}/products/${slug}`,
          priceCurrency: "EUR",
          price: product.price ? (product.price / 100).toFixed(2) : "0.00",
          availability:
            product.stock > 0
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
        },
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {children}
    </>
  );
}
