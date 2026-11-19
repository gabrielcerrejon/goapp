import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Comportamiento Canónico de Etiquetas (Badges) en Tarjetas de Producto', () => {
  const cardPath = path.join(process.cwd(), 'components/storefront/ProductCard.jsx');
  const cardSource = fs.readFileSync(cardPath, 'utf8');

  it('1. ProductCard no debe asignar "Oferta" automáticamente por el simple hecho de tener descuento (hasDiscount)', () => {
    // Verificar que no exista el fallback forzado de hasDiscount ? "Oferta" : null
    expect(cardSource).not.toContain('hasDiscount ? "Oferta" : null');
    expect(cardSource).not.toContain("hasDiscount ? 'Oferta' : null");
  });

  it('2. ProductCard solo activa el badge si product.badge está explícitamente definido y no vacío', () => {
    expect(cardSource).toContain('product.badge && stripEmojis(product.badge)');
  });

  it('3. Limpieza de emojis: función stripEmojis elimina emojis de las etiquetas', () => {
    const stripEmojis = (str: string) =>
      String(str || '')
        .replace(/\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uFE0F|\u200D/gu, '')
        .trim();

    expect(stripEmojis('🏷️ Oferta')).toBe('Oferta');
    expect(stripEmojis('✨ Novedad')).toBe('Novedad');
    expect(stripEmojis('💎 Edición Limitada')).toBe('Edición Limitada');
    expect(stripEmojis('👑 Exclusivo')).toBe('Exclusivo');
    expect(stripEmojis('🔥 Bestseller')).toBe('Bestseller');
    expect(stripEmojis('Oferta')).toBe('Oferta');
  });

  it('4. ProductTable no incluye emojis en las opciones de BADGE_OPTIONS ni en getBadgeStyle', () => {
    const tablePath = path.join(process.cwd(), 'components/admin/ProductTable.jsx');
    const tableSource = fs.readFileSync(tablePath, 'utf8');

    // No debe haber emojis en las etiquetas de los options
    expect(tableSource).not.toContain("icon: '🏷️'");
    expect(tableSource).not.toContain("icon: '✨'");
    expect(tableSource).not.toContain("icon: '💎'");
    expect(tableSource).not.toContain("icon: '👑'");
    expect(tableSource).not.toContain("icon: '🔥'");
  });
});
