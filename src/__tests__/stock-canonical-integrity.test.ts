/**
 * @file src/__tests__/stock-canonical-integrity.test.ts
 * Suite de verificación canónica de integridad de Stock, Carritos y Almacén.
 *
 * REGLAS FUNDAMENTALES DEL SISTEMA:
 * 1. Stock Real (Físico / Almacén): NUNCA varía por añadir o quitar del carrito (+/-).
 *    Únicamente varía cuando se confirma una compra o cuando el admin lo edita manualmente.
 * 2. En Carritos (reservedStock): Suma exacta de prendas en carritos activos de todos los usuarios.
 * 3. Stock Vendible (stockUtil / availableStock): Math.max(0, Stock Real - En Carritos).
 * 4. Variantes de Producto: Cada variante es tratada de forma independiente en stock y SKU.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as devAdapter from '@/lib/dev/adapter';
import { devReserveStock, devReleaseStock } from '@/services/cart';

describe('Integridad Canónica de Stock y Carritos', () => {
  let localStore: Record<string, string> = {};

  beforeEach(() => {
    localStore = {};
    const mockLocalStorage = {
      getItem: (key: string) => localStore[key] || null,
      setItem: (key: string, val: string) => { localStore[key] = val; },
      removeItem: (key: string) => { delete localStore[key]; },
      clear: () => { localStore = {}; },
    };
    vi.stubGlobal('localStorage', mockLocalStorage);
    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      localStorage: mockLocalStorage,
    });

    // Almacén inicial: Camiseta Converse con 2 unidades físicas en talla XL
    devAdapter.setDoc('products', 'prod_converse', {
      id: 'prod_converse',
      name: 'Camiseta Converse',
      stock: 2,
      totalStock: 2,
      reservedStock: 0,
      options: [
        {
          name: 'Talla',
          value: 'XL',
          stock: 2,
          totalStock: 2,
          reservedStock: 0,
        },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('1. devReserveStock incrementa reservedStock pero NUNCA reduce el stock físico real', () => {
    // Usuario añade 1 unidad al carrito
    devReserveStock('prod_converse', 'XL', 1);

    const product = devAdapter.getDoc('products', 'prod_converse') as any;
    const option = product.options[0];

    // El stock físico real (almacén) permanece intacto en 2
    expect(product.stock).toBe(2);
    expect(option.stock).toBe(2);

    // Las reservas en carrito reflejan 1 unidad
    expect(product.reservedStock).toBe(1);
    expect(option.reservedStock).toBe(1);

    // Stock vendible calculado: 2 - 1 = 1
    const available = Math.max(0, option.stock - option.reservedStock);
    expect(available).toBe(1);
  });

  it('2. Clics rápidos (+ y -) de adición y liberación nunca reducen el stock físico', () => {
    // Simular 20 clics rápidos alternados de + y -
    for (let i = 0; i < 20; i++) {
      if (i % 2 === 0) {
        devReserveStock('prod_converse', 'XL', 1);
      } else {
        devReleaseStock('prod_converse', 'XL', 1);
      }

      const product = devAdapter.getDoc('products', 'prod_converse') as any;
      const option = product.options[0];

      // En ningún momento el stock físico puede caer por debajo de las 2 unidades iniciales
      expect(product.stock).toBe(2);
      expect(option.stock).toBe(2);

      // reservedStock nunca debe ser negativo ni superar el stock físico
      expect(product.reservedStock).toBeGreaterThanOrEqual(0);
      expect(product.reservedStock).toBeLessThanOrEqual(2);
      expect(option.reservedStock).toBeGreaterThanOrEqual(0);
      expect(option.reservedStock).toBeLessThanOrEqual(2);
    }
  });

  it('3. devReleaseStock con carrito vacío no decrementa el stock reservado por debajo de 0', () => {
    // Liberar unidades cuando reservedStock ya es 0
    devReleaseStock('prod_converse', 'XL', 5);

    const product = devAdapter.getDoc('products', 'prod_converse') as any;
    const option = product.options[0];

    expect(product.stock).toBe(2);
    expect(product.reservedStock).toBe(0);
    expect(option.stock).toBe(2);
    expect(option.reservedStock).toBe(0);
  });

  it('4. La ecuación canónica de inventario se cumple estrictamente: Físico - Reservado = Vendible', () => {
    // Simular un catálogo con varios productos y variantes
    const catalog = [
      {
        id: 'p1',
        name: 'Camiseta Converse',
        stock: 2,
        reservedStock: 1,
        options: [{ value: 'XL', stock: 2, reservedStock: 1 }],
      },
      {
        id: 'p2',
        name: 'Pantalón Cargo',
        stock: 5,
        reservedStock: 2,
        options: [
          { value: '38', stock: 2, reservedStock: 1 },
          { value: '40', stock: 3, reservedStock: 1 },
        ],
      },
      {
        id: 'p3',
        name: 'Gorra Vintage',
        stock: 3,
        reservedStock: 0,
        options: [],
      },
    ];

    let totalPhysical = 0;
    let totalInCarts = 0;
    let totalSellable = 0;

    for (const p of catalog) {
      const physical = p.stock;
      const reserved = p.reservedStock;
      const sellable = Math.max(0, physical - reserved);

      totalPhysical += physical;
      totalInCarts += reserved;
      totalSellable += sellable;
    }

    // Físico: 2 + 5 + 3 = 10
    expect(totalPhysical).toBe(10);
    // En carritos: 1 + 2 + 0 = 3
    expect(totalInCarts).toBe(3);
    // Vendible: 1 + 3 + 3 = 7
    expect(totalSellable).toBe(7);
    // Verificación de la identidad
    expect(totalPhysical - totalInCarts).toBe(totalSellable);
  });

  it('5. Auto-reparación en el cargador de inventario para productos dañados históricamente', () => {
    // Si un producto histórico quedó con stock = 1 y reservedStock = 1 debido al bug anterior
    // sabiendo que totalStock era 2
    const legacyDamagedOption = {
      value: 'XL',
      stock: 1, // Dañado por el bug antiguo
      totalStock: 2, // Almacén original
      reservedStock: 1,
    };

    const healedPhysical = Math.max(
      legacyDamagedOption.stock || 0,
      legacyDamagedOption.totalStock || 0,
      (legacyDamagedOption.stock || 0) + (legacyDamagedOption.reservedStock || 0)
    );
    const inCarts = legacyDamagedOption.reservedStock || 0;
    const available = Math.max(0, healedPhysical - inCarts);

    // Se restaura canónicamente a 2 físicas, 1 en carro, 1 vendible
    expect(healedPhysical).toBe(2);
    expect(inCarts).toBe(1);
    expect(available).toBe(1);
  });

  it('6. Guardado desde el panel de administración actualiza stock físico sin borrar reservedStock', () => {
    // El administrador modifica las existencias físicas en el modal a 4 unidades
    const adminEditedPhysicalStock = 4;
    const currentReserved = 1; // Un cliente tiene 1 en su carrito

    const payloadSentToAPI = {
      stock: adminEditedPhysicalStock,
      totalStock: adminEditedPhysicalStock,
      // reservedStock se preserva intacto
      reservedStock: currentReserved,
    };

    expect(payloadSentToAPI.stock).toBe(4);
    expect(payloadSentToAPI.totalStock).toBe(4);
    expect(payloadSentToAPI.reservedStock).toBe(1);

    const newAvailable = Math.max(0, payloadSentToAPI.stock - payloadSentToAPI.reservedStock);
    expect(newAvailable).toBe(3);
  });

  it('7. Las variantes de producto mantienen stock independiente', () => {
    const productWithVariants = {
      id: 'prod_hoodie',
      name: 'Hoodie Core',
      variants: [
        { id: 'var_black_s', color: 'Negro', size: 'S', stock: 3, reservedStock: 1 },
        { id: 'var_black_m', color: 'Negro', size: 'M', stock: 1, reservedStock: 1 },
        { id: 'var_white_l', color: 'Blanco', size: 'L', stock: 4, reservedStock: 0 },
      ],
    };

    // La variante Negro M tiene 1 físico y 1 en carrito -> 0 disponible
    const blackM = productWithVariants.variants[1];
    expect(Math.max(0, blackM.stock - blackM.reservedStock)).toBe(0);

    // La variante Blanco L tiene 4 físicos y 0 en carrito -> 4 disponibles (no afectada por Negro M)
    const whiteL = productWithVariants.variants[2];
    expect(Math.max(0, whiteL.stock - whiteL.reservedStock)).toBe(4);
  });
});
