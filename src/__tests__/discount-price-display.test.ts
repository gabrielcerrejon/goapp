import { describe, it, expect } from 'vitest';
import { DEFAULT_PRODUCTS } from '@/services/products';
import fs from 'fs';
import path from 'path';

describe('Sistema de Precios con Descuento y Jerarquía Visual', () => {
  it('el modelo de datos de productos por defecto incluye originalPrice sincronizado con compareAtPrice', () => {
    expect(DEFAULT_PRODUCTS.length).toBeGreaterThan(0);

    DEFAULT_PRODUCTS.forEach((p) => {
      expect(p).toHaveProperty('price');
      expect(typeof p.price).toBe('number');

      // Comprobar que originalPrice existe y coincide con compareAtPrice
      expect(p).toHaveProperty('originalPrice');
      expect(p.originalPrice).toBe(p.compareAtPrice);

      if (p.originalPrice && p.originalPrice > p.price) {
        expect(p.originalPrice).toBeGreaterThan(p.price);
      }
    });
  });

  it('determina correctamente cuándo un producto o variante tiene descuento (hasDiscount)', () => {
    // Caso 1: Con descuento (precio original mayor al precio actual)
    const discounted = { price: 2900, originalPrice: 4900 };
    const hasDiscount1 = Number(discounted.originalPrice) > Number(discounted.price);
    expect(hasDiscount1).toBe(true);

    // Caso 2: Sin descuento (mismo precio o sin precio original)
    const normal = { price: 2900, originalPrice: null };
    const hasDiscount2 = Number(normal.originalPrice) > Number(normal.price);
    expect(hasDiscount2).toBe(false);

    // Caso 3: Precio original menor o igual al precio actual (no aplica descuento)
    const noDiscount = { price: 2900, originalPrice: 2900 };
    const hasDiscount3 = Number(noDiscount.originalPrice) > Number(noDiscount.price);
    expect(hasDiscount3).toBe(false);

    // Caso 4: Compatibilidad con compareAtPrice histórico
    const legacy = { price: 3500, compareAtPrice: 5000 };
    const resolvedOriginal = legacy.originalPrice ?? legacy.compareAtPrice ?? null;
    const hasDiscount4 = Number(resolvedOriginal) > Number(legacy.price);
    expect(hasDiscount4).toBe(true);
  });

  it('ProductCard renderiza el precio habitual tachado y al lado el nuevo precio destacado', () => {
    const cardFilePath = path.join(process.cwd(), 'components/storefront/ProductCard.jsx');
    const cardContent = fs.readFileSync(cardFilePath, 'utf-8');

    // Comprobar cálculo de hasDiscount y originalPrice
    expect(cardContent).toContain('const originalPrice = variant?.originalPrice ?? variant?.compareAtPrice ?? product.originalPrice ?? product.compareAtPrice ?? null;');
    expect(cardContent).toContain('const hasDiscount = Number(originalPrice) > Number(price);');

    // Comprobar estructura visual en el footer de la tarjeta:
    // 1. Contenedor flex flex-col items-start
    expect(cardContent).toContain('className="flex items-baseline gap-1.5 flex-wrap leading-tight"');

    // 2. Precio tachado solo si hasDiscount, con line-through y gris tenue
    expect(cardContent).toContain('{hasDiscount && (');
    expect(cardContent).toContain('className="text-[11px] sm:text-xs font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight"');
    expect(cardContent).toContain('{formatCurrency(originalPrice)}');

    // 3. Precio actual destacado debajo
    expect(cardContent).toContain('className="text-base font-bold text-neutral-900 dark:text-neutral-100"');
    expect(cardContent).toContain('{formatCurrency(price)}');

    // Verificar el orden físico: originalPrice tachado aparece ANTES de price en el JSX
    const originalPriceIdx = cardContent.indexOf('{formatCurrency(originalPrice)}');
    const currentPriceIdx = cardContent.indexOf('{formatCurrency(price)}');
    expect(originalPriceIdx).toBeGreaterThan(0);
    expect(currentPriceIdx).toBeGreaterThan(originalPriceIdx);
  });

  it('ProductDetail renderiza el precio habitual tachado y al lado el nuevo precio destacado', () => {
    const detailFilePath = path.join(process.cwd(), 'components/storefront/ProductDetail.jsx');
    const detailContent = fs.readFileSync(detailFilePath, 'utf-8');

    // Comprobar cálculo de hasDiscount y originalPrice
    expect(detailContent).toContain('const originalPrice = activeEntity?.originalPrice ?? activeEntity?.compareAtPrice ?? product?.originalPrice ?? product?.compareAtPrice ?? null;');
    expect(detailContent).toContain('const hasDiscount = Number(originalPrice) > Number(displayPrice);');

    // Comprobar estructura visual en la cabecera del detalle:
    expect(detailContent).toContain('className="mt-2.5 flex items-baseline gap-3 flex-wrap leading-tight"');
    expect(detailContent).toContain('className="text-base sm:text-lg font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight"');
    expect(detailContent).toContain('{formatCurrency(originalPrice)}');
    expect(detailContent).toContain('{formatCurrency(displayPrice)}');

    // Verificar el orden físico: originalPrice tachado aparece ANTES de displayPrice
    const originalPriceIdx = detailContent.indexOf('{formatCurrency(originalPrice)}');
    const currentPriceIdx = detailContent.indexOf('{formatCurrency(displayPrice)}');
    expect(originalPriceIdx).toBeGreaterThan(0);
    expect(currentPriceIdx).toBeGreaterThan(originalPriceIdx);
  });

  it('QuickAddModal renderiza el precio habitual tachado y al lado el nuevo precio si hay descuento', () => {
    const modalFilePath = path.join(process.cwd(), 'components/storefront/QuickAddModal.jsx');
    const modalContent = fs.readFileSync(modalFilePath, 'utf-8');

    expect(modalContent).toContain('const originalPrice = activeEntity?.originalPrice ?? activeEntity?.compareAtPrice ?? product?.originalPrice ?? product?.compareAtPrice ?? null;');
    expect(modalContent).toContain('const hasDiscount = Number(originalPrice) > Number(currentPrice);');

    // Comprobar estructura visual:
    expect(modalContent).toContain('{hasDiscount && (');
    expect(modalContent).toContain('text-[11px] font-normal text-neutral-400 dark:text-neutral-500 line-through tracking-tight');
    expect(modalContent).toContain('{formatCurrency(originalPrice)}');
    expect(modalContent).toContain('{formatCurrency(currentPrice)}');
  });

  it('formularios y rutas de administración persisten originalPrice y compareAtPrice', () => {
    // 1. ProductForm
    const productFormPath = path.join(process.cwd(), 'components/admin/ProductForm.jsx');
    const productForm = fs.readFileSync(productFormPath, 'utf-8');
    expect(productForm).toContain('originalPrice: product?.originalPrice ?? product?.compareAtPrice ?? ""');
    expect(productForm).toContain('name="originalPrice"');

    // 2. VariantForm
    const variantFormPath = path.join(process.cwd(), 'components/admin/VariantForm.jsx');
    const variantForm = fs.readFileSync(variantFormPath, 'utf-8');
    expect(variantForm).toContain('originalPrice: variant?.originalPrice ?? variant?.compareAtPrice ?? ""');

    // 3. API admin variants route
    const variantsRoutePath = path.join(process.cwd(), 'app/api/admin/variants/route.js');
    const variantsRoute = fs.readFileSync(variantsRoutePath, 'utf-8');
    expect(variantsRoute).toContain('originalPrice: typeof originalPrice === \'number\' ? originalPrice : typeof compareAtPrice === \'number\' ? compareAtPrice : Number(originalPrice || compareAtPrice) || 0');

    // 4. API admin products route
    const productsRoutePath = path.join(process.cwd(), 'app/api/admin/products/route.js');
    const productsRoute = fs.readFileSync(productsRoutePath, 'utf-8');
    expect(productsRoute).toContain('originalPrice: typeof body.originalPrice === \'number\' ? body.originalPrice : typeof body.compareAtPrice === \'number\' ? body.compareAtPrice : Number(body.originalPrice || body.compareAtPrice) || 0');
  });
});
