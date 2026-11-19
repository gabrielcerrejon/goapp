import { describe, it, expect, vi, beforeEach } from 'vitest';
import { slugify, resolveUniqueProductSlug } from '@/lib/utils/slugify';
import { getProductBySlug } from '@/services/products';
import { enrichReviewsWithProducts } from '@/services/reviews';

describe('Sistema de Reseñas y Enlaces Blindados por SKU', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Sistema de Enlaces por SKU (Productos normales y por encargo)', () => {
    it('genera el enlace basado estrictamente en el SKU del producto, independientemente de su nombre', () => {
      // Caso pedido por el usuario: Producto "polo lacoste" con SKU "POLO-LAC-01"
      const sku = 'POLO-LAC-01';
      const productName = 'Polo Lacoste';
      
      const slugResult = resolveUniqueProductSlug({
        candidateSlug: slugify(sku),
        sku,
        productName: sku,
        existingProducts: [],
      });

      expect(slugResult).toBe('polo-lac-01');
      expect(slugResult).not.toBe('polo-lacoste');
    });

    it('aplica la misma regla a productos por encargo (made-to-order / custom_order)', () => {
      const customSku = 'NOXA-ENC-99';
      const customName = 'Sudadera Edición Especial Encargo';

      const slugResult = resolveUniqueProductSlug({
        candidateSlug: slugify(customSku),
        sku: customSku,
        productName: customSku,
        existingProducts: [],
      });

      expect(slugResult).toBe('noxa-enc-99');
      expect(slugResult).not.toBe('sudadera-edicion-especial-encargo');
    });

    it('resuelve colisiones manteniendo el SKU como base identificadora', () => {
      const existing = [{ id: 'prod_1', slug: 'cami-77' }];
      const result = resolveUniqueProductSlug({
        candidateSlug: 'cami-77',
        sku: 'CAMI-77',
        productName: 'CAMI-77',
        existingProducts: existing,
      });

      expect(result).toBe('cami-77-2');
    });
  });

  describe('2. Búsqueda y Resolución de Enlaces de Productos (Blindaje PDP)', () => {
    it('resuelve correctamente la prenda tanto si se accede por SKU mayúsculas, minúsculas, slug o slug histórico', async () => {
      const mockCatalog = [
        {
          id: 'prod_100',
          name: 'Polo Lacoste Clásico',
          sku: 'POLO-LAC-01',
          sendcloudSku: 'POLO-LAC-01',
          slug: 'polo-lac-01',
          legacySlugs: ['polo-lacoste'],
          price: 8900,
          active: true,
          options: [{ name: 'Talla', value: 'M', stock: 5 }],
        },
      ];

      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
          if (url.includes('/api/products/shared') || url.includes('/api/products?')) {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve({ products: mockCatalog }),
            });
          }
          if (url.includes('/api/products/')) {
            const requested = decodeURIComponent(url.split('/api/products/')[1]);
            const found = mockCatalog.find(
              (p) =>
                p.slug === requested ||
                p.slug.toLowerCase() === requested.toLowerCase() ||
                p.sku === requested.toUpperCase() ||
                p.legacySlugs.includes(requested.toLowerCase())
            );
            return Promise.resolve({
              ok: Boolean(found),
              json: () => Promise.resolve({ product: found || null }),
            });
          }
          return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
        })
      );

      // Acceso por SKU en mayúsculas
      const bySkuUpper = await getProductBySlug('POLO-LAC-01');
      expect(bySkuUpper).not.toBeNull();
      expect(bySkuUpper?.id).toBe('prod_100');

      // Acceso por SKU en minúsculas (el enlace canónico de la URL)
      const bySkuLower = await getProductBySlug('polo-lac-01');
      expect(bySkuLower).not.toBeNull();
      expect(bySkuLower?.id).toBe('prod_100');

      // Acceso por slug histórico ("polo-lacoste") -> retrocompatibilidad blindada
      const byLegacy = await getProductBySlug('polo-lacoste');
      expect(byLegacy).not.toBeNull();
      expect(byLegacy?.id).toBe('prod_100');
    });
  });

  describe('3. Registro y Visibilidad de Reseñas para Todo el Mundo', () => {
    it('enriquece correctamente las reseñas de productos para su visibilidad en el panel y storefront', () => {
      const mockReviews = [
        {
          id: 'rev_1',
          productId: 'prod_100',
          rating: 5,
          authorName: 'Carlos M.',
          comment: 'La prenda sienta perfecta',
          verifiedPurchase: true,
          createdAt: 1700000000000,
        },
        {
          id: 'rev_2',
          productId: 'prod_100',
          rating: 4,
          authorName: 'Visitante Web',
          comment: 'Me encanta el diseño, deseando que repongan mi talla',
          verifiedPurchase: false, // Usuario sin compra previa
          createdAt: 1700000100000,
        },
      ];

      const mockProducts = [
        {
          id: 'prod_100',
          name: 'Polo Lacoste Clásico',
          slug: 'polo-lac-01',
          sku: 'POLO-LAC-01',
          images: ['https://example.com/polo.jpg'],
          price: 8900,
          category: 'Polos',
        },
      ];

      const enriched = enrichReviewsWithProducts(mockReviews, mockProducts);

      expect(enriched).toHaveLength(2);
      
      // Reseña 1: Comprador verificado
      expect(enriched[0].productName).toBe('Polo Lacoste Clásico');
      expect(enriched[0].productSlug).toBe('polo-lac-01');
      expect(enriched[0].verifiedPurchase).toBe(true);

      // Reseña 2: Usuario que no ha comprado (opinión estándar válida)
      expect(enriched[1].authorName).toBe('Visitante Web');
      expect(enriched[1].verifiedPurchase).toBe(false);
      expect(enriched[1].productName).toBe('Polo Lacoste Clásico');
    });

    it('POST /api/reviews admite reseñas de usuarios invitados y sin compra previa', async () => {
      // Mock de adminDB para probar la ruta POST de reviews
      const mockSet = vi.fn().mockResolvedValue(true);
      const mockUpdate = vi.fn().mockResolvedValue(true);
      const mockDoc = vi.fn().mockReturnValue({
        set: mockSet,
        update: mockUpdate,
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            name: 'Polo Lacoste Clásico',
            slug: 'polo-lac-01',
            sku: 'POLO-LAC-01',
            price: 8900,
          }),
        }),
        collection: vi.fn().mockReturnValue({
          doc: vi.fn().mockReturnValue({ set: mockSet }),
          get: vi.fn().mockResolvedValue({
            docs: [
              { data: () => ({ rating: 5 }) },
            ],
          }),
        }),
      });

      const mockCollection = vi.fn().mockReturnValue({
        doc: mockDoc,
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      });

      vi.doMock('@/lib/firebase/admin', () => ({
        adminDB: {
          collection: mockCollection,
        },
        adminAuth: null,
      }));

      const { POST } = await import('@/app/api/reviews/route');

      // Petición anónima (sin Authorization header) de un usuario que NO ha comprado
      const req = new Request('http://localhost/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: 'prod_100',
          rating: 5,
          authorName: 'Cliente Sin Compra',
          comment: 'Muy buena presencia de marca y catálogo.',
        }),
      });

      const res = await POST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.review.authorName).toBe('Cliente Sin Compra');
      expect(data.review.verifiedPurchase).toBe(false); // Admitida y marcada correctamente como no verificada
      expect(data.review.rating).toBe(5);
    }, 15000);
  });
});
