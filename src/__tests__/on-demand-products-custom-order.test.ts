import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { addToCart } from '@/services/cart';

describe('Blindaje de Prendas Bajo Pedido: Sistema de Encargos Exclusivo', () => {
  it('ProductDetail.jsx conmuta a botón de solicitar por encargo cuando la prenda es bajo pedido', () => {
    const filePath = path.resolve('components/storefront/ProductDetail.jsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // 1. Detecta prendas bajo pedido de forma exhaustiva
    expect(content).toContain('product?.bajoPedido === true');
    expect(content).toContain('product?.orderType === \'custom\'');

    // 2. Conmuta el botón principal a Solicitar por encargo
    expect(content).toContain('{isCustomProduct ? (');
    expect(content).toContain('data-testid="request-custom-order-btn"');
    expect(content).toContain('setIsCustomOrderModalOpen(true)');

    // 3. Pasa initialType="custom_tailored" al CustomOrderModal
    expect(content).toContain('initialType={isCustomProduct ? "custom_tailored" : "size_request"}');

    // 4. Bloquea handleAddToCart si es prenda personalizada
    expect(content).toContain('if (isAdding || isCustomProduct || isOutOfStock || remainingStock <= 0) return;');
  });

  it('QuickAddModal.jsx conmuta a botón de solicitar por encargo cuando la prenda es bajo pedido', () => {
    const filePath = path.resolve('components/storefront/QuickAddModal.jsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('{isCustomProduct ? (');
    expect(content).toContain('data-testid="quick-add-custom-order-btn"');
    expect(content).toContain('type=custom_tailored');
  });

  it('services/cart.js rechaza llamadas a addToCart con prendas bajo pedido', async () => {
    await expect(
      addToCart('test-user', 'var-1', 'prod-custom', 1, {
        name: 'Prenda Bajo Pedido',
        bajoPedido: true,
      })
    ).rejects.toThrow('Las prendas bajo pedido deben tramitarse mediante solicitud de encargo.');

    await expect(
      addToCart('test-user', 'var-1', 'prod-custom', 1, {
        name: 'Prenda Bespoke',
        orderType: 'custom',
      })
    ).rejects.toThrow('Las prendas bajo pedido deben tramitarse mediante solicitud de encargo.');
  });

  it('ProductCard.jsx abre CustomOrderModal directamente al pulsar el botón rápido de solicitar por encargo sin pasar por el login ni por QuickAddModal', () => {
    const filePath = path.resolve('components/storefront/ProductCard.jsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // 1. Detecta prendas bajo pedido en la tarjeta
    expect(content).toContain('const isCustomProduct = Boolean(');

    // 2. Abre el CustomOrderModal directamente sin exigir inicio de sesión previo para añadir a la cesta
    expect(content).toContain('if (isCustomProduct) {');
    expect(content).toContain('setIsCustomOrderModalOpen(true);');

    // 3. Renderiza CustomOrderModal con initialType="custom_tailored"
    expect(content).toContain('<CustomOrderModal');
    expect(content).toContain('initialType="custom_tailored"');
  });
});
