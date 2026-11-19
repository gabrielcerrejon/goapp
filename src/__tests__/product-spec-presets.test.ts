import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  PRODUCT_SPEC_PRESETS,
  detectProductSpecPreset,
} from '@/lib/constants/productSpecPresets';

describe('Presets y Auto-Detección de Especificaciones de Producto', () => {
  it('incluye presets predefinidos para camiseta de algodón, vaquero y zapatillas entre otros', () => {
    const ids = PRODUCT_SPEC_PRESETS.map((p) => p.id);
    expect(ids).toContain('camiseta-algodon');
    expect(ids).toContain('vaquero-denim');
    expect(ids).toContain('zapatillas-calzado');

    for (const preset of PRODUCT_SPEC_PRESETS) {
      expect(preset.label.length).toBeGreaterThan(2);
      expect(preset.general.material.length).toBeGreaterThan(5);
      expect(preset.general.corte.length).toBeGreaterThan(2);
      expect(preset.general.temporada.length).toBeGreaterThan(2);
      expect(preset.general.cuidados.length).toBeGreaterThan(5);
      expect(Array.isArray(preset.custom)).toBe(true);
    }
  });

  it('detecta automáticamente el preset por palabra clave del nombre (singular, plural, mayúsculas y acentos)', () => {
    expect(detectProductSpecPreset('Camiseta Heavy Boxy')?.id).toBe('camiseta-algodon');
    expect(detectProductSpecPreset('Camisetas Vintage')?.id).toBe('camiseta-algodon');
    expect(detectProductSpecPreset('Vaquero Selvedge 01')?.id).toBe('vaquero-denim');
    expect(detectProductSpecPreset('Jeans Baggy Wash')?.id).toBe('vaquero-denim');
    expect(detectProductSpecPreset('Zapatillas Running Pro')?.id).toBe('zapatillas-calzado');
    expect(detectProductSpecPreset('Zapatilla Retro Suede')?.id).toBe('zapatillas-calzado');
    expect(detectProductSpecPreset('Sudadera Hoodie Oversize')?.id).toBe('sudadera-felpa');
  });

  it('usa la categoría como respaldo si el nombre no contiene palabra clave y devuelve null si no coincide', () => {
    expect(detectProductSpecPreset('Corux Model 01', 'Zapatillas')?.id).toBe('zapatillas-calzado');
    expect(detectProductSpecPreset('Edición Especial Zero', 'Camisetas')?.id).toBe('camiseta-algodon');
    expect(detectProductSpecPreset('Artículo Genérico XYZ', 'Colección')).toBeNull();
  });

  it('ProductForm integra los presets como ayuda editable/re-seleccionable sin alterar submissionData.characteristics', () => {
    const formPath = path.resolve('components/admin/ProductForm.jsx');
    const code = fs.readFileSync(formPath, 'utf8');

    expect(code).toContain('PRODUCT_SPEC_PRESETS');
    expect(code).toContain('detectProductSpecPreset');
    expect(code).toContain('applySpecPreset');
    expect(code).toContain('hasManualSpecsEditRef');
    expect(code).toContain('submissionData.characteristics = cleanCharacteristics');
    expect(code).toContain('Plantillas de material por defecto');
  });
});
