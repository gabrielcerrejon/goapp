import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  normalizeSendcloudSku,
  normalizeHsCode,
  normalizeSendcloudProductSpecs,
  generateSendcloudProductsCsv,
  syncProductToSendcloud,
  syncAllProductsToSendcloud,
  verifyProductInSendcloud,
  validateOrderItemsInSendcloud,
  autoCancelOrderDueToSendcloudMismatch,
  generateUniqueProductSku,
  checkSkuUniquenessInDb,
  resolveImmutableAndUniqueSku,
  resolveHsCodeByCategory,
} from '@/lib/shipping/sendcloudProductSync';
import { getSendcloudCredentials } from '@/lib/shipping/sendcloud';

const mockOrderUpdates: Record<string, any> = {};
const mockFirestoreData: Record<string, any> = {};

vi.mock('@/lib/stripe/refundActuator', () => ({
  processOrderRefundAndCancellation: vi.fn().mockResolvedValue({
    refundId: 're_test_sc_sync',
    amountRefunded: 5000,
    status: 'succeeded',
  }),
}));

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: (colName: string) => ({
      doc: (docId: string) => ({
        id: docId,
        set: vi.fn().mockImplementation(async (data: any) => {
          mockFirestoreData[`${colName}/${docId}`] = {
            ...(mockFirestoreData[`${colName}/${docId}`] || {}),
            ...data,
          };
          return true;
        }),
        get: vi.fn().mockImplementation(async () => {
          const key = `${colName}/${docId}`;
          const existing = mockFirestoreData[key];
          return {
            id: docId,
            exists: Boolean(existing),
            data: () => existing || null,
          };
        }),
        update: vi.fn().mockImplementation(async (data: any) => {
          mockOrderUpdates[docId] = { ...(mockOrderUpdates[docId] || {}), ...data };
          const key = `${colName}/${docId}`;
          mockFirestoreData[key] = { ...(mockFirestoreData[key] || {}), ...data };
          return true;
        }),
      }),
      where: (field: string, op: string, val: any) => ({
        limit: () => ({
          get: vi.fn().mockImplementation(async () => {
            const matches = Object.entries(mockFirestoreData)
              .filter(([k, v]) => k.startsWith(`${colName}/`) && v && v[field] === val)
              .map(([k, v]) => ({ id: k.split('/')[1], data: () => v }));
            return {
              empty: matches.length === 0,
              docs: matches,
            };
          }),
        }),
      }),
      get: vi.fn().mockImplementation(async () => {
        const matches = Object.entries(mockFirestoreData)
          .filter(([k]) => k.startsWith(`${colName}/`))
          .map(([k, v]) => ({ id: k.split('/')[1], data: () => v }));
        return {
          empty: matches.length === 0,
          docs: matches,
        };
      }),
    }),
  },
}));

describe('Sendcloud Product Catalog Sync & 14 Customs Specifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockOrderUpdates).forEach((k) => delete mockOrderUpdates[k]);
    Object.keys(mockFirestoreData).forEach((k) => delete mockFirestoreData[k]);
    process.env.SENDCLOUD_PUBLIC_KEY = 'test_pub_initial';
    process.env.SENDCLOUD_SECRET_KEY = 'test_sec_initial';
  });

  describe('1. Normalización de las 14 especificaciones requeridas por Sendcloud', () => {
    it('normaliza SKU obligatorio limitándolo a 75 caracteres en mayúsculas', () => {
      const longSku = 'a'.repeat(90);
      const normalized = normalizeSendcloudSku(longSku);
      expect(normalized.length).toBe(75);
      expect(normalized).toBe('A'.repeat(75));

      expect(normalizeSendcloudSku('polo-rojo 2026/01')).toBe('POLO-ROJO-2026-01');
    });

    it('normaliza código arancelario HS Code según categoría textil, calzado o accesorio', () => {
      expect(normalizeHsCode('6205.20.00')).toBe('62052000');
      expect(normalizeHsCode('', 'Ropa de Hombre')).toBe('620520');
      expect(normalizeHsCode('', 'Zapatillas deportivas')).toBe('640399');
      expect(normalizeHsCode('', 'Bolsos y mochilas')).toBe('420292');
      expect(resolveHsCodeByCategory('Sudaderas y Hoodies').code).toBe('611020');
      expect(resolveHsCodeByCategory('Chaquetas y Abrigos').code).toBe('620140');
      expect(resolveHsCodeByCategory('Pantalones Vaqueros').code).toBe('620342');
      expect(resolveHsCodeByCategory('Vestidos').code).toBe('620442');
    });

    it('normaliza los 14 campos completos en normalizeSendcloudProductSpecs', () => {
      const inputProduct = {
        id: 'prod-hoodie-001',
        name: 'Sudadera Oversize Algodón Orgánico Lavado Vintage 350 GSM Edición Limitada',
        sku: 'HOODIE-VINTAGE-001',
        eanCode: '8412345678901',
        itemLocation: 'Pasillo 4, Estante A-12',
        weightKg: '0.450',
        hsCode: '620140',
        originCountry: 'es',
        valueEur: '59.90',
        material: '100% Algodón Peinado',
        intendedUse: 'For retail commercial sale',
        midCode: 'ESMAD9876COR',
        manufacturerIdentifier: {
          type: 'UPC',
          value: '012345678905',
        },
        eudrSubject: true,
        cpscSubject: false,
      };

      const specs = normalizeSendcloudProductSpecs(inputProduct);

      expect(specs.sku).toBe('HOODIE-VINTAGE-001');
      expect(specs.eanCode).toBe('8412345678901');
      // Nombre Sendcloud limitado a 50 caracteres
      expect(specs.name.length).toBeLessThanOrEqual(50);
      expect(specs.name).toBe('Sudadera Oversize Algodón Orgánico Lavado Vintage ');
      expect(specs.itemLocation).toBe('Pasillo 4, Estante A-12');
      expect(specs.weightKg).toBe(0.450);
      expect(specs.weightGrams).toBe(450);
      expect(specs.hsCode).toBe('620140');
      expect(specs.originCountry).toBe('ES');
      expect(specs.valueEur).toBe(59.90);
      expect(specs.material).toBe('100% Algodón Peinado');
      expect(specs.intendedUse).toBe('For retail commercial sale');
      expect(specs.midCode).toBe('ESMAD9876COR');
      expect(specs.manufacturerIdentifier).toEqual({ type: 'UPC', value: '012345678905' });
      expect(specs.eudrSubject).toBe(true);
      expect(specs.cpscSubject).toBe(false);
      expect(specs.sendcloudSynced).toBe(true);
      expect(specs.sendcloudStatus).toBe('synced');
    });

    it('proporciona valores por defecto seguros y coherentes cuando faltan campos opcionales', () => {
      const basicProduct = {
        id: 'prod-basic-1',
        name: 'Camiseta Básica',
        price: 2900,
      };

      const specs = normalizeSendcloudProductSpecs(basicProduct);
      expect(specs.sku).toBe('PROD-BASIC-1');
      expect(specs.name).toBe('Camiseta Básica');
      expect(specs.weightKg).toBe(0.35);
      expect(specs.weightGrams).toBe(350);
      expect(specs.hsCode).toBe('620520');
      expect(specs.originCountry).toBe('ES');
      expect(specs.valueEur).toBe(29.00); // 2900 céntimos -> 29.00 EUR
      expect(specs.eudrSubject).toBe(false);
      expect(specs.cpscSubject).toBe(false);
    });
  });

  describe('2. Generación Oficial de CSV para Importación en Sendcloud', () => {
    it('genera el CSV con los 13 encabezados exactos de Sendcloud y prefijo BOM UTF-8', () => {
      const products = [
        {
          id: 'p1',
          sku: 'SKU-001',
          name: 'Camisa Lino',
          itemLocation: 'Estante 1',
          eanCode: '1122334455',
          hsCode: '620520',
          originCountry: 'ES',
          weightKg: 0.3,
          valueEur: 45.0,
          material: '100% Lino',
          intendedUse: 'Commercial resale',
          midCode: 'MID123',
          eudrSubject: true,
          cpscSubject: false,
        },
      ];

      const csv = generateSendcloudProductsCsv(products);

      // Comprobar BOM UTF-8
      expect(csv.startsWith('\uFEFF')).toBe(true);

      const lines = csv.replace('\uFEFF', '').split('\r\n');
      expect(lines.length).toBe(2);

      // Cabecera exacta de Sendcloud
      expect(lines[0]).toBe(
        '"SKU","Item Location","EAN Code","Name","HS Code","Country Code","Weight","Value","Material","Intended Use","MID","EUDR","CPSC"'
      );

      // Fila con valores escapados y booleanos formateados
      expect(lines[1]).toBe(
        '"SKU-001","Estante 1","1122334455","Camisa Lino","620520","ES","0.300","45.00","100% Lino","Commercial resale","MID123","yes","no"'
      );
    });

    it('escapa comillas dobles y caracteres especiales correctamente en el CSV', () => {
      const products = [
        {
          id: 'p2',
          sku: 'SKU-SPECIAL',
          name: 'Camiseta con texto "Reset" y acentos',
          material: '100% "Algodón" orgánico',
        },
      ];

      const csv = generateSendcloudProductsCsv(products);
      expect(csv).toContain('""Reset""');
      expect(csv).toContain('""Algodón""');
    });
  });

  describe('3. Zero-Touch Credential Rotation', () => {
    it('lee dinámicamente las claves de Sendcloud en cada llamada sin retención estática', () => {
      // Clave 1
      process.env.SENDCLOUD_PUBLIC_KEY = 'key_alpha_public';
      process.env.SENDCLOUD_SECRET_KEY = 'key_alpha_secret';
      const creds1 = getSendcloudCredentials();
      expect(creds1.publicKey).toBe('key_alpha_public');
      expect(creds1.authHeader).toBe('Basic ' + Buffer.from('key_alpha_public:key_alpha_secret').toString('base64'));

      // Rotación inmediata de credenciales (Clave 2)
      process.env.SENDCLOUD_PUBLIC_KEY = 'key_beta_rotated_public';
      process.env.SENDCLOUD_SECRET_KEY = 'key_beta_rotated_secret';
      const creds2 = getSendcloudCredentials();
      expect(creds2.publicKey).toBe('key_beta_rotated_public');
      expect(creds2.authHeader).toBe('Basic ' + Buffer.from('key_beta_rotated_public:key_beta_rotated_secret').toString('base64'));
      expect(creds1.authHeader).not.toBe(creds2.authHeader);
    });
  });

  describe('4. Sincronización en Base de Datos e Indexación', () => {
    it('syncProductToSendcloud indexa las 14 especificaciones en sendcloud_products', async () => {
      const prod = {
        id: 'prod-db-1',
        name: 'Chaqueta Técnica',
        sku: 'CHAQ-TEC-001',
        price: 9900,
        hsCode: '620240',
        weightKg: 0.85,
        eudrSubject: true,
      };

      const result = await syncProductToSendcloud(prod);
      expect(result.sendcloudSynced).toBe(true);
      expect(result.sku).toBe('CHAQ-TEC-001');

      // Verificar que se guardó en mockFirestoreData sendcloud_products/prod-db-1
      const saved = mockFirestoreData['sendcloud_products/prod-db-1'];
      expect(saved).toBeDefined();
      expect(saved.sku).toBe('CHAQ-TEC-001');
      expect(saved.hsCode).toBe('620240');
      expect(saved.weightKg).toBe(0.85);
      expect(saved.weightGrams).toBe(850);
      expect(saved.eudrSubject).toBe(true);
      expect(saved.sendcloudStatus).toBe('synced');
    });

    it('verifyProductInSendcloud localiza el producto por ID o SKU en el catálogo', async () => {
      mockFirestoreData['sendcloud_products/prod-test-verify'] = {
        id: 'prod-test-verify',
        sendcloudSku: 'SKU-VERIFY-001',
        sendcloudSynced: true,
      };

      const byId = await verifyProductInSendcloud('prod-test-verify');
      expect(byId.exists).toBe(true);

      const byItem = await verifyProductInSendcloud({ sku: 'SKU-VERIFY-001' });
      expect(byItem.exists).toBe(true);

      const missing = await verifyProductInSendcloud('prod-inexistente');
      expect(missing.exists).toBe(false);
    });
  });

  describe('5. Validación de Pedido y Auto-Cancelación por Producto Ausente en Sendcloud', () => {
    it('validateOrderItemsInSendcloud valida cuando todos los artículos existen', async () => {
      mockFirestoreData['sendcloud_products/item-1'] = {
        id: 'item-1',
        sendcloudSynced: true,
        sendcloudSku: 'SKU-1',
      };
      mockFirestoreData['sendcloud_products/item-2'] = {
        id: 'item-2',
        sendcloudSynced: true,
        sendcloudSku: 'SKU-2',
      };

      const res = await validateOrderItemsInSendcloud([
        { id: 'item-1', name: 'Item 1' },
        { id: 'item-2', name: 'Item 2' },
      ]);

      expect(res.valid).toBe(true);
      expect(res.missingItem).toBeNull();
    });

    it('validateOrderItemsInSendcloud rechaza si falta algún artículo', async () => {
      mockFirestoreData['sendcloud_products/item-1'] = {
        id: 'item-1',
        sendcloudSynced: true,
      };

      const res = await validateOrderItemsInSendcloud([
        { id: 'item-1', name: 'Item 1' },
        { id: 'item-fantasma', name: 'Prenda no sincronizada' },
      ]);

      expect(res.valid).toBe(false);
      expect(res.missingItem.id).toBe('item-fantasma');
      expect(res.reason).toContain('Prenda no sincronizada');
    });

    it('autoCancelOrderDueToSendcloudMismatch cancela el pedido, ordena reembolso y actualiza el estado', async () => {
      mockFirestoreData['orders/ord-fail-sc'] = {
        id: 'ord-fail-sc',
        status: 'pending',
        shippingStatus: 'pendiente',
        stripePaymentIntentId: 'pi_test_mismatch',
        items: [{ id: 'p_unregistered', name: 'Pantalón Roto' }],
      };

      const result = await autoCancelOrderDueToSendcloudMismatch({
        orderId: 'ord-fail-sc',
        missingItem: { id: 'p_unregistered', name: 'Pantalón Roto' },
        reason: 'No encontrado en catálogo de Sendcloud',
      });

      expect(result.cancelled).toBe(true);
      expect(result.orderId).toBe('ord-fail-sc');
      expect(result.refundResult).toBeDefined();

      const updatedOrder = mockFirestoreData['orders/ord-fail-sc'];
      expect(updatedOrder.status).toBe('cancelled');
      expect(updatedOrder.shippingStatus).toBe('cancelado');
      expect(updatedOrder.cancellationReason).toBe('producto_no_registrado_en_sendcloud');
    });
  });

  describe('6. Unicidad e Inmutabilidad del SKU y Push Automático a Sendcloud API', () => {
    it('generateUniqueProductSku genera un SKU único que nunca colisiona con los existentes', () => {
      const existing = new Set(['CAMI-0001', 'CAMI-0002']);
      const generated = generateUniqueProductSku('Camiseta Puro Reset', existing);
      expect(generated).toMatch(/^CAMI-[A-Z0-9]{4,5}$/);
      expect(existing.has(generated)).toBe(false);
    });

    it('resolveImmutableAndUniqueSku rechaza SKUs repetidos entre distintos productos (409 SKU_DUPLICATED)', async () => {
      mockFirestoreData['products/prod-existente'] = {
        id: 'prod-existente',
        name: 'Sudadera Original',
        sku: 'SUDA-UNICA-01',
        sendcloudSku: 'SUDA-UNICA-01',
      };

      const check = await checkSkuUniquenessInDb('suda-unica-01', 'prod-nuevo');
      expect(check.unique).toBe(false);
      expect(check.conflictingProductId).toBe('prod-existente');

      await expect(
        resolveImmutableAndUniqueSku({
          requestedSku: 'SUDA-UNICA-01',
          existingProduct: null,
          productId: 'prod-nuevo',
          productName: 'Otra Sudadera',
        })
      ).rejects.toThrow(/no puede estar repetido entre productos/i);
    });

    it('resolveImmutableAndUniqueSku impide cambiar el SKU una vez creado el producto (400 SKU_IMMUTABLE)', async () => {
      const existingProd = {
        id: 'prod-locked-1',
        name: 'Pantalón Cargo',
        sku: 'PANT-LOCKED-99',
        sendcloudSku: 'PANT-LOCKED-99',
      };

      // Si se envía el mismo SKU o vacío al editar, conserva el SKU original
      const preserved = await resolveImmutableAndUniqueSku({
        requestedSku: 'PANT-LOCKED-99',
        existingProduct: existingProd,
        productId: 'prod-locked-1',
      });
      expect(preserved).toBe('PANT-LOCKED-99');

      // Si se intenta modificar el SKU de un producto ya creado, lanza error 400
      await expect(
        resolveImmutableAndUniqueSku({
          requestedSku: 'PANT-MODIFICADO-00',
          existingProduct: existingProd,
          productId: 'prod-locked-1',
        })
      ).rejects.toThrow(/inmutable y no puede modificarse una vez creado/i);
    });

    it('syncProductToSendcloud normaliza las especificaciones y las persiste en Firestore sin depender de la API de catálogo de Sendcloud', async () => {
      const res = await syncProductToSendcloud({
        id: 'prod-auto-api',
        name: 'Chaqueta Denim',
        sku: 'DENIM-AUTO-01',
        price: 7900,
        material: '100% Algodón',
      });

      expect(res.sendcloudSynced).toBe(true);
      expect(res.sendcloudApiSynced).toBe(true);
      expect(res.sendcloudSku).toBe('DENIM-AUTO-01');
      expect(res.valueEur).toBe(79.00);
      expect(res.material).toBe('100% Algodón');

      // Se guardó en la colección sendcloud_products
      const saved = mockFirestoreData['sendcloud_products/prod-auto-api'];
      expect(saved).toBeDefined();
      expect(saved.sendcloudSku).toBe('DENIM-AUTO-01');
    });
  });
});
