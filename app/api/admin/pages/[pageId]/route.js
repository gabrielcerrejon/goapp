import { NextResponse } from "next/server";
import { revalidateTag, revalidatePath } from "next/cache";
import { adminDB, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyAdmin, AuthError } from "@/lib/utils/auth";
import { DEFAULT_PAGE_CONFIGS } from "@/services/pages";
import { DEFAULT_CATALOG_CONFIG } from "@/services/catalogSettings";
import { DEFAULT_BRANDS_CONFIG } from "@/services/brandsPage";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache/serverCache";

export const dynamic = 'force-dynamic';

function deduplicateSectionImages(section) {
  if (!section || typeof section !== "object") return section;
  const sec = { ...section };

  const candidateImages = [
    typeof sec.image === "string" ? sec.image.trim() : "",
    typeof sec.imageSrc === "string" ? sec.imageSrc.trim() : "",
    sec.containers?.[0]?.elements?.find((e) => e.type === "image" || e.type === "IMAGE")?.content?.src || "",
  ].filter(Boolean);

  const chosenImg = candidateImages.find((img) => !img.includes("images.unsplash.com") && !img.includes("unsplash")) || "";

  if (chosenImg) {
    sec.image = chosenImg;
    if (chosenImg.startsWith("data:image/")) {
      delete sec.imageSrc;
      if (Array.isArray(sec.containers)) {
        sec.containers = sec.containers.map((cont) => ({
          ...cont,
          elements: (cont.elements || []).map((el) => {
            if (el.type === "image" || el.type === "IMAGE") {
              const elContent = { ...(el.content || {}) };
              delete elContent.src;
              return { ...el, content: elContent };
            }
            return el;
          }),
        }));
      }
    } else {
      sec.imageSrc = chosenImg;
    }
  }

  return sec;
}

function deduplicatePageData(pageData) {
  if (!pageData || typeof pageData !== "object") return pageData;
  const clean = { ...pageData };
  if (Array.isArray(clean.sections)) {
    clean.sections = clean.sections.map(deduplicateSectionImages);
  }
  return clean;
}

/**
 * GET /api/admin/pages/[pageId]
 */
export async function GET(request, { params }) {
  try {
    const rawPageId = params?.pageId;
    if (!rawPageId) {
      return NextResponse.json({ success: false, error: "Identificador no válido." }, { status: 400 });
    }
    const pageId = rawPageId.toLowerCase().trim();

    try {
      await verifyAdmin(request);
    } catch (authErr) {
      const status = (authErr instanceof AuthError && authErr.status) ? authErr.status : 401;
      return NextResponse.json(
        { success: false, error: authErr.message || "No autorizado" },
        { status }
      );
    }

    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json(
        { success: false, error: "Firebase Admin no está configurado en el servidor." },
        { status: 503 }
      );
    }

    const docRef = adminDB.collection("pages").doc(pageId);
    const pageDoc = await docRef.get();
    if (pageDoc.exists) {
      return NextResponse.json({
        success: true,
        pageId,
        data: { id: pageDoc.id, ...pageDoc.data() },
      });
    }

    // Si no existe, inicialización controlada bajo autorización y persistida en Firestore
    const now = new Date().toISOString();
    const fallbackData = pageId === 'catalog' 
      ? DEFAULT_CATALOG_CONFIG 
      : pageId === 'brands' 
      ? DEFAULT_BRANDS_CONFIG 
      : (DEFAULT_PAGE_CONFIGS[pageId] || {
          id: pageId,
          pageId,
          title: `Página ${pageId}`,
          sections: [],
        });

    const initialRecord = {
      id: pageId,
      ...fallbackData,
      draft: fallbackData,
      published: fallbackData,
      createdAt: now,
      updatedAt: now,
    };

    await docRef.set(initialRecord);

    return NextResponse.json({
      success: true,
      pageId,
      data: initialRecord,
      initialized: true,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status || 401 });
    }
    console.error("[API GET pages/[pageId]] Error:", error);
    return NextResponse.json({ success: false, error: error.message || "Error interno del servidor" }, { status: 500 });
  }
}

/**
 * POST / PUT /api/admin/pages/[pageId]
 * Guarda y publica páginas CMS en Firestore vía Firebase Admin SDK
 */
export async function POST(request, { params }) {
  try {
    try {
      await verifyAdmin(request);
    } catch (authErr) {
      const status = (authErr instanceof AuthError && authErr.status) ? authErr.status : 401;
      return NextResponse.json(
        { success: false, error: authErr.message || "No autorizado" },
        { status }
      );
    }

    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json(
        { success: false, error: "Firebase Admin no está configurado en el servidor." },
        { status: 503 }
      );
    }

    const rawPageId = params?.pageId;
    if (!rawPageId) {
      return NextResponse.json({ success: false, error: "pageId requerido" }, { status: 400 });
    }

    const pageId = rawPageId.toLowerCase().trim();
    const body = await request.json().catch(() => ({}));
    const now = new Date().toISOString();

    const docRef = adminDB.collection("pages").doc(pageId);
    const existing = await docRef.get();
    const prev = existing.exists ? existing.data() : {};

    const sanitizeRecord = (data) => JSON.parse(JSON.stringify(data, (k, v) => (v === undefined ? null : v)));

    let pageRecord;

    if (pageId === "about") {
      const isPublish = body.action === "publish" || Boolean(body.published === true || body.publish);
      const rawAbout = body.pageData || body;
      const aboutData = { ...rawAbout };
      delete aboutData.draft;
      delete aboutData.published;
      delete aboutData.pageData;
      delete aboutData.action;

      const cleanSections = Array.isArray(aboutData.sections)
        ? aboutData.sections.map(deduplicateSectionImages)
        : (Array.isArray(prev.draft?.sections) ? prev.draft.sections.map(deduplicateSectionImages) : (prev.sections || []));

      const cleanDraft = {
        id: "about",
        slug: "/about",
        ...aboutData,
        sections: cleanSections,
        status: isPublish ? "published" : "draft",
        updatedAt: now,
      };

      const cleanPrevPublished = prev.published
        ? deduplicatePageData(prev.published)
        : null;

      const cleanPublished = isPublish
        ? {
            id: "about",
            slug: "/about",
            ...aboutData,
            sections: cleanSections,
            status: "published",
            updatedAt: now,
            publishedAt: now,
          }
        : (cleanPrevPublished || cleanDraft);

      pageRecord = {
        id: "about",
        slug: "/about",
        draft: cleanDraft,
        published: cleanPublished,
        updatedAt: now,
        publishedAt: isPublish ? now : (prev.publishedAt || now),
      };
    } else if (pageId === "brands") {
      const isPublish = body.action === "publish" || Boolean(body.published === true || body.publish);
      const rawBrands = body.pageData || body;
      const brandsData = { ...rawBrands };
      delete brandsData.draft;
      delete brandsData.published;
      delete brandsData.pageData;
      delete brandsData.action;

      pageRecord = {
        id: "brands",
        slug: "/marcas",
        ...brandsData,
        draft: {
          ...brandsData,
          updatedAt: now,
        },
        published: isPublish
          ? {
              ...brandsData,
              updatedAt: now,
              publishedAt: now,
            }
          : (prev.published || {
              ...brandsData,
              updatedAt: now,
              publishedAt: now,
            }),
        updatedAt: now,
        publishedAt: isPublish ? now : (prev.publishedAt || now),
      };
    } else if (pageId === "catalog") {
      const isPublish = body.action === "publish" || Boolean(body.published === true || body.publish);
      const rawCatalog = body.pageData || body;
      const catalogData = { ...rawCatalog };
      delete catalogData.draft;
      delete catalogData.published;
      delete catalogData.pageData;
      delete catalogData.action;

      pageRecord = {
        id: "catalog",
        ...catalogData,
        draft: {
          ...catalogData,
          updatedAt: now,
        },
        published: isPublish
          ? {
              ...catalogData,
              updatedAt: now,
              publishedAt: now,
            }
          : (prev.published || catalogData),
        updatedAt: now,
      };
    } else {
      // Formato estándar (home, etc.)
      const pageData = body.pageData || body;
      pageRecord = {
        id: pageId,
        ...pageData,
        draft: pageData.draft || pageData,
        published: pageData.published || pageData,
        updatedAt: now,
      };
    }

    const finalRecord = sanitizeRecord(pageRecord);
    await docRef.set(finalRecord);

    if (pageId === "catalog") {
      try {
        const rawCatalog = body.pageData || body;
        const catalogData = { ...rawCatalog };
        delete catalogData.draft;
        delete catalogData.published;
        delete catalogData.pageData;
        delete catalogData.action;

        await adminDB.collection("settings").doc("catalog_config").set(sanitizeRecord({
          id: "catalog_config",
          ...catalogData,
          draft: finalRecord.draft,
          published: finalRecord.published,
          updatedAt: now,
        }));
      } catch (catErr) {
        console.warn("Error syncing settings/catalog_config:", catErr);
      }
    }

    try {
      revalidateTag(CACHE_TAGS.PAGES);
      revalidateTag(CACHE_TAGS.CATALOG);
      revalidateTag(CACHE_TAGS.HOMEPAGE);
      revalidateTag('homepage');
      revalidateTag('about');
      revalidatePath('/', 'layout');
      revalidatePath('/about');
      if (pageId) {
        revalidatePath(`/${pageId}`);
      }
    } catch {}
    invalidateCacheTags([CACHE_TAGS.PAGES, CACHE_TAGS.CATALOG, CACHE_TAGS.HOMEPAGE, 'about'], ['/', '/about', `/${pageId}`]);

    return NextResponse.json({
      success: true,
      message: `Página '${pageId}' guardada y sincronizada correctamente en Firestore.`,
      pageId,
      data: finalRecord,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status || 401 });
    }
    console.error(`[API POST pages/${params?.pageId}] Error:`, error);
    return NextResponse.json({ success: false, error: error.message || "Error al persistir página en Firestore" }, { status: 500 });
  }
}

export async function PUT(request, context) {
  return POST(request, context);
}
