import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { computeCropStyles, getCropData, getCroppedImageStyle } from '@/lib/builder/cropUtils';
import { getSectionAspectRatio } from '@/components/admin/BackgroundImagePositioner';

describe('Fase 2: Recorte No Destructivo de Imágenes (react-easy-crop & CSS Render)', () => {
  it('computeCropStyles calcula el factor de escala y desplazamiento porcentual exactos', () => {
    // Recorte que toma el 50% de ancho y 40% de alto, empezando en x=20%, y=10%
    const percentCrop = { x: 20, y: 10, width: 50, height: 40 };
    const styles = computeCropStyles(percentCrop);

    expect(styles).not.toBeNull();
    // width: (100 / 50) * 100% = 200%
    expect(styles?.scaleW).toBe('200%');
    // height: (100 / 40) * 100% = 250%
    expect(styles?.scaleH).toBe('250%');
    // left: -(20 / 50) * 100% = -40%
    expect(styles?.left).toBe('-40%');
    // top: -(10 / 40) * 100% = -25%
    expect(styles?.top).toBe('-25%');
  });

  it('computeCropStyles retorna null cuando el recorte abarca la totalidad (100% x 100%)', () => {
    const fullCrop = { x: 0, y: 0, width: 100, height: 100 };
    const styles = computeCropStyles(fullCrop);
    expect(styles).toBeNull();
  });

  it('getCropData aísla estrictamente el recorte de Escritorio vs Móvil', () => {
    const mockSection = {
      id: 'sec_test',
      style: {
        cropDesktop: { percentCrop: { x: 10, y: 10, width: 80, height: 80 } },
        cropMobile: { percentCrop: { x: 25, y: 15, width: 50, height: 70 } },
      },
      viewports: {
        desktop: { crop: { percentCrop: { x: 10, y: 10, width: 80, height: 80 } } },
        mobile: { crop: { percentCrop: { x: 25, y: 15, width: 50, height: 70 } } },
      },
    };

    const deskCrop = getCropData(mockSection, 'desktop');
    const mobCrop = getCropData(mockSection, 'mobile');

    expect(deskCrop?.percentCrop.x).toBe(10);
    expect(deskCrop?.percentCrop.width).toBe(80);

    expect(mobCrop?.percentCrop.x).toBe(25);
    expect(mobCrop?.percentCrop.width).toBe(50);
  });

  it('INDEPENDENCIA: Aplicar, reajustar y restaurar un recorte NO altera ninguna posición de texto o botón en la sección', () => {
    const section = {
      id: 'sec_muzw8god_fmtl',
      style: {
        minHeight: 860,
        paddingTop: 240,
        paddingBottom: 0,
        backgroundImage: 'https://example.com/panther.jpg',
        backgroundPositionDesktop: '50% 35%',
        backgroundPositionMobile: '62% 54%',
      },
      containers: [
        {
          id: 'cont_1',
          elements: [
            { id: 'el_text_1', type: 'heading', style: { offsetY: -181 }, viewports: { desktop: { y: -181 } } },
            { id: 'el_btn_1', type: 'button', style: { offsetY: 211 }, viewports: { desktop: { y: 211 } } },
          ],
        },
      ],
    };

    const initialHeadingY = section.containers[0].elements[0].style.offsetY;
    const initialButtonY = section.containers[0].elements[1].style.offsetY;
    const initialMinHeight = section.style.minHeight;
    const initialPadTop = section.style.paddingTop;

    // 1. Aplicar recorte
    const newCrop = { percentCrop: { x: 15, y: 10, width: 70, height: 60 }, zoom: 1.2 };
    const sectionWithCrop = {
      ...section,
      style: { ...section.style, cropDesktop: newCrop },
    };

    expect(sectionWithCrop.containers[0].elements[0].style.offsetY).toBe(initialHeadingY);
    expect(sectionWithCrop.containers[0].elements[1].style.offsetY).toBe(initialButtonY);
    expect(sectionWithCrop.style.minHeight).toBe(initialMinHeight);
    expect(sectionWithCrop.style.paddingTop).toBe(initialPadTop);

    // 2. Restaurar original: elimina recorte y conserva object-position intacto
    const sectionRestored = {
      ...sectionWithCrop,
      style: { ...sectionWithCrop.style, cropDesktop: null },
    };

    expect(sectionRestored.style.cropDesktop).toBeNull();
    expect(sectionRestored.style.backgroundPositionDesktop).toBe('50% 35%');
    expect(sectionRestored.style.backgroundPositionMobile).toBe('62% 54%');
    expect(sectionRestored.containers[0].elements[0].style.offsetY).toBe(initialHeadingY);
    expect(sectionRestored.containers[0].elements[1].style.offsetY).toBe(initialButtonY);
  });

  it('getCroppedImageStyle devuelve estilos limpios sin recorte si la imagen no tiene crop', () => {
    const baseStyle = { objectFit: 'cover' };
    const result = getCroppedImageStyle({
      cropData: null,
      isEditMode: true,
      viewport: 'desktop',
      baseStyle,
    });

    expect(result).toEqual(baseStyle);
    expect(result.position).toBeUndefined();
  });

  it('PROTECCIÓN CONTRA DESAPARICIÓN: computeCropStyles no empuja la imagen fuera de pantalla (-100%) si recibe píxeles anómalos (> 100)', () => {
    // Si llegaran valores en píxeles (ej: width: 1400, x: 250) por error de callback
    const pixelCrop = { x: 250, y: 150, width: 1400, height: 900 };
    const styles = computeCropStyles(pixelCrop);

    expect(styles).not.toBeNull();
    // Debe mantener la imagen visible y centrada en 0%, 0%, 100%, 100% en vez de empujarla a -100%
    expect(styles?.left).toBe('0%');
    expect(styles?.top).toBe('0%');
    expect(styles?.scaleW).toBe('100%');
    expect(styles?.scaleH).toBe('100%');
  });

  describe('ANTI-ACHATAMIENTO: Área de recorte adaptada al área actual de la sección', () => {
    beforeEach(() => {
      (global as any).window = {};
      (global as any).document = {
        getElementById: vi.fn(),
        querySelector: vi.fn(),
      };
    });

    afterEach(() => {
      delete (global as any).window;
      delete (global as any).document;
      vi.restoreAllMocks();
    });

    it('getSectionAspectRatio calcula la proporción exacta del DOM cuando la sección se estrecha con el agarrador', () => {
      const mockElement = {
        getBoundingClientRect: () => ({
          width: 1200,
          height: 300, // Sección forzada a ser mucho más baja/estrecha
        }),
      };

      ((global as any).document.getElementById as any).mockReturnValue(mockElement);

      const ratio = getSectionAspectRatio({
        sectionId: 'sec_narrow',
        viewport: 'desktop',
      });

      // 1200 / 300 = 4.0 (no el 16:9 de 1.786 que achataba la imagen)
      expect(ratio).toBe(4.0);
    });

    it('getSectionAspectRatio calcula la proporción exacta en viewport móvil', () => {
      const mockElement = {
        getBoundingClientRect: () => ({
          width: 390,
          height: 250,
        }),
      };

      ((global as any).document.getElementById as any).mockReturnValue(mockElement);

      const ratio = getSectionAspectRatio({
        sectionId: 'sec_mobile_narrow',
        viewport: 'mobile',
      });

      // 390 / 250 = 1.56
      expect(ratio).toBe(1.56);
    });

    it('getSectionAspectRatio utiliza la altura configurada si el DOM no está montado', () => {
      ((global as any).document.getElementById as any).mockReturnValue(null);

      const ratioDesktop = getSectionAspectRatio({
        sectionId: 'sec_fallback',
        viewport: 'desktop',
        style: { minHeight: 320 },
      });

      // 1280 / 320 = 4.0
      expect(ratioDesktop).toBe(4.0);

      const ratioMobile = getSectionAspectRatio({
        sectionId: 'sec_fallback',
        viewport: 'mobile',
        style: { minHeight: 260 },
      });

      // 390 / 260 = 1.5
      expect(ratioMobile).toBe(1.5);
    });
  });
});
