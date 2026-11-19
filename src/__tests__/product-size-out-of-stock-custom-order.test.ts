import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Comportamiento de Tallas sin Stock: Botón "Solicitar por encargo" vs "Añadir a la Cesta"', () => {
  it('ProductDetail.jsx conmuta a "Solicitar por encargo" cuando la talla seleccionada tiene stock 0', () => {
    const filePath = path.resolve('components/storefront/ProductDetail.jsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // 1. Detección precisa de stock por opción seleccionada (sin enmascarar con totalStock histórico)
    expect(content).toContain('currentOpt.stock !== undefined && currentOpt.stock !== null && currentOpt.stock !== ""');
    expect(content).toContain('maxStock = Math.max(0, Number(currentOpt.stock));');

    // 2. Condición isOutOfStock basada en el stock de la talla y no en el producto global
    expect(content).toContain('const isOutOfStock = !isCustomProduct && (maxStock <= 0 || remainingStock <= 0);');

    // 3. Reemplazo del botón de añadir a la cesta por el botón de solicitar por encargo
    expect(content).toContain('isOutOfStock ? (');
    expect(content).toContain('t("request_custom_order", "Solicitar por encargo")');
    expect(content).toContain('setIsCustomOrderModalOpen(true)');

    // 4. Se precarga la talla seleccionada al abrir el modal de encargo
    expect(content).toContain('setCustomOrderInitialSize(currentOpt?.value || "");');
  });

  it('QuickAddModal.jsx permite seleccionar tallas agotadas y conmuta a "Solicitar por encargo"', () => {
    const filePath = path.resolve('components/storefront/QuickAddModal.jsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // 1. Las opciones de tallas agotadas son seleccionables (no están bloqueadas con disabled)
    expect(content).not.toContain('disabled={isOptOutOfStock}');

    // 2. Conmutación a solicitar por encargo
    expect(content).toContain('isEntityOutOfStock || availableStock <= 0 ? (');
    expect(content).toContain('t("request_custom_order", "Solicitar por encargo")');
    expect(content).toContain('/encargos?product=');
  });

  it('Los diccionarios de idiomas contienen la clave request_custom_order', () => {
    const es = JSON.parse(fs.readFileSync(path.resolve('messages/es-ES.json'), 'utf-8'));
    const en = JSON.parse(fs.readFileSync(path.resolve('messages/en-US.json'), 'utf-8'));
    const fr = JSON.parse(fs.readFileSync(path.resolve('messages/fr-FR.json'), 'utf-8'));

    expect(es.Product.request_custom_order).toBe('Solicitar por encargo');
    expect(en.Product.request_custom_order).toBe('Request Custom Order');
    expect(fr.Product.request_custom_order).toBe('Commander sur mesure');
  });

  it('Simula la lógica de cálculo de stock: talla con stock 0 resulta en isOutOfStock = true', () => {
    // Escenario 1: Producto con varias tallas, talla seleccionada M con stock 0
    const mockProduct = {
      id: 'prod-test',
      name: 'Pantalón Cargo',
      stock: 10,
      options: [
        { name: 'Talla', value: 'S', stock: 3, totalStock: 5 },
        { name: 'Talla', value: 'M', stock: 0, totalStock: 4 },
        { name: 'Talla', value: 'L', stock: 2, totalStock: 2 },
      ],
    };

    function evaluateStock(product: any, selectedOptionIndex: number, cartQty = 0) {
      const activeOptions = product.options || [];
      const currentOpt = activeOptions[selectedOptionIndex] || activeOptions[0];
      
      let maxStock = 99;
      if (currentOpt && currentOpt.stock !== undefined && currentOpt.stock !== null && currentOpt.stock !== "") {
        maxStock = Math.max(0, Number(currentOpt.stock));
      } else if (typeof currentOpt?.totalStock === 'number') {
        maxStock = Math.max(0, Number(currentOpt.totalStock));
      }

      const isCustomProduct = Boolean(product.isCustomOrder || product.orderType === 'custom');
      const remainingStock = isCustomProduct ? 99 : Math.max(0, maxStock - cartQty);
      const isOutOfStock = !isCustomProduct && (maxStock <= 0 || remainingStock <= 0);

      return {
        currentOpt,
        maxStock,
        remainingStock,
        isOutOfStock,
        buttonType: isOutOfStock ? 'SOLICITAR_POR_ENCARGO' : 'ADD_TO_CART',
      };
    }

    // Talla S (stock: 3) -> Botón Añadir a la Cesta
    const resS = evaluateStock(mockProduct, 0);
    expect(resS.maxStock).toBe(3);
    expect(resS.isOutOfStock).toBe(false);
    expect(resS.buttonType).toBe('ADD_TO_CART');

    // Talla M (stock: 0) -> Botón Solicitar por encargo
    const resM = evaluateStock(mockProduct, 1);
    expect(resM.maxStock).toBe(0);
    expect(resM.isOutOfStock).toBe(true);
    expect(resM.buttonType).toBe('SOLICITAR_POR_ENCARGO');

    // Talla L (stock: 2) -> Botón Añadir a la Cesta
    const resL = evaluateStock(mockProduct, 2);
    expect(resL.maxStock).toBe(2);
    expect(resL.isOutOfStock).toBe(false);
    expect(resL.buttonType).toBe('ADD_TO_CART');
  });
});
