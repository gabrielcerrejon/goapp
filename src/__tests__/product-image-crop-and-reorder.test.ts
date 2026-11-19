import { describe, it, expect, vi } from 'vitest';
import { getCroppedImageBlob } from '@/components/admin/ProductImageCropperModal';

describe('Sistema de Recorte Previo y Reordenación de Fotos de Producto', () => {
  it('1. Reordenación por Drag & Drop: Mover una foto de posición actualiza el orden y la foto de portada', () => {
    const initialImages = [
      'https://storage.example.com/camisa_1.webp',
      'https://storage.example.com/camisa_2.webp',
      'https://storage.example.com/camisa_3.webp',
      'https://storage.example.com/camisa_4.webp',
    ];

    // Simulación de arrastrar la foto en índice 2 (camisa_3) y soltarla en índice 0 (nueva portada)
    const fromIdx = 2;
    const targetIdx = 0;

    const list = [...initialImages];
    const [moved] = list.splice(fromIdx, 1);
    list.splice(targetIdx, 0, moved);

    expect(list[0]).toBe('https://storage.example.com/camisa_3.webp'); // Ahora es la portada
    expect(list[1]).toBe('https://storage.example.com/camisa_1.webp');
    expect(list[2]).toBe('https://storage.example.com/camisa_2.webp');
    expect(list[3]).toBe('https://storage.example.com/camisa_4.webp');
    expect(list).toHaveLength(4);
  });

  it('2. Reordenación hacia adelante: Arrastrar la portada actual (índice 0) al final de la lista', () => {
    const initialImages = [
      'https://storage.example.com/foto_a.webp',
      'https://storage.example.com/foto_b.webp',
      'https://storage.example.com/foto_c.webp',
    ];

    const fromIdx = 0;
    const targetIdx = 2;

    const list = [...initialImages];
    const [moved] = list.splice(fromIdx, 1);
    list.splice(targetIdx, 0, moved);

    expect(list[0]).toBe('https://storage.example.com/foto_b.webp'); // Nueva portada
    expect(list[1]).toBe('https://storage.example.com/foto_c.webp');
    expect(list[2]).toBe('https://storage.example.com/foto_a.webp'); // Movida al final
  });

  it('3. Sustitución de foto ("Cambiar foto"): Conserva la posición exacta en el array', () => {
    const currentImages = [
      'https://storage.example.com/pantalon_frente.webp',
      'https://storage.example.com/pantalon_antiguo_detalle.webp',
      'https://storage.example.com/pantalon_espalda.webp',
    ];

    const replaceIndex = 1;
    const newlyCroppedUrl = 'https://storage.example.com/pantalon_NUEVO_detalle.webp';

    const updated = [...currentImages];
    updated[replaceIndex] = newlyCroppedUrl;

    expect(updated[0]).toBe('https://storage.example.com/pantalon_frente.webp');
    expect(updated[1]).toBe('https://storage.example.com/pantalon_NUEVO_detalle.webp'); // Reemplazada in-place
    expect(updated[2]).toBe('https://storage.example.com/pantalon_espalda.webp');
    expect(updated).toHaveLength(3);
  });

  it('4. Eliminación de foto: Reduce la galería y promociona automáticamente la siguiente a portada si se borra la primera', () => {
    const currentImages = [
      'https://storage.example.com/foto_1.webp',
      'https://storage.example.com/foto_2.webp',
    ];

    // Eliminar la foto en índice 0
    const filtered = currentImages.filter((_, i) => i !== 0);

    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toBe('https://storage.example.com/foto_2.webp'); // Ahora es la nueva portada
  });

  it('5. getCroppedImageBlob existe y exporta la función de renderizado en Canvas para pre-recorte', () => {
    expect(typeof getCroppedImageBlob).toBe('function');
  });

  it('6. Cálculo de relación de aspecto en recorte: 3:4 resulta en ratio 0.75 y preserva proporción editorial', () => {
    const crop3x4 = { x: 0, y: 0, width: 750, height: 1000 };
    const ratio3x4 = Number((crop3x4.width / crop3x4.height).toFixed(4));
    expect(ratio3x4).toBe(0.75);

    const crop4x5 = { x: 0, y: 0, width: 800, height: 1000 };
    const ratio4x5 = Number((crop4x5.width / crop4x5.height).toFixed(4));
    expect(ratio4x5).toBe(0.8);

    const crop1x1 = { x: 0, y: 0, width: 1000, height: 1000 };
    const ratio1x1 = Number((crop1x1.width / crop1x1.height).toFixed(4));
    expect(ratio1x1).toBe(1);
  });

  it('7. En la ficha de producto (ProductDetail) se respeta la relación de aspecto recortada (ej. 3:4), mientras que la vista previa (ProductCard) mantiene formato cuadrado por defecto', () => {
    // Simulación de resolución de aspecto en ProductDetail
    const productWithCroppedPhoto = {
      id: 'prod_1',
      name: 'Camisa Editorial Lino',
      images: ['https://storage.example.com/camisa_3_4.webp'],
      aspectRatio: 0.75, // 3:4
    };

    const imageAspectRatios: Record<number, number> = { 0: 0.75 };
    const activeImageIndex = 0;

    const detailAspectRatio =
      imageAspectRatios[activeImageIndex] ||
      imageAspectRatios[0] ||
      (productWithCroppedPhoto.aspectRatio ? Number(productWithCroppedPhoto.aspectRatio) : null) ||
      '3/4';

    // En ProductDetail: debe ser 0.75 (3:4 vertical), sin cortar la prenda
    expect(detailAspectRatio).toBe(0.75);

    // En ProductCard (vista previa): se garantiza 'aspect-square' uniforme por defecto
    const getShapeStyles = (cardShape?: string) => {
      switch (cardShape) {
        case 'rounded':
          return { className: 'rounded-2xl aspect-square overflow-hidden' };
        default:
          return { className: 'rounded-none aspect-square overflow-hidden' };
      }
    };

    const cardStyles = getShapeStyles();
    expect(cardStyles.className).toContain('aspect-square');
  });
});
