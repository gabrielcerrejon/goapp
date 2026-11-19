import { describe, it, expect } from 'vitest';
import {
  buildGroqPrompt,
  parseGroqString,
  formatCanonicalGroqString,
  matchAssociations,
  calculateProgressionDelta,
} from '../../lib/groq/facetParser';

describe('Groq Facet Parser & Progression Engine', () => {
  it('parsea exactamente el ejemplo con dos facetas separadas por punto y coma y finalizadas en punto', () => {
    const sample = 'universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.';
    const parsed = parseGroqString(sample);

    expect(parsed).toEqual([
      {
        rawFacetName: 'universidad',
        rawSubfacetName: 'álgebra lineal y geometría',
      },
      {
        rawFacetName: 'universidad',
        rawSubfacetName: 'algoritmos y estructuras de datos',
      },
    ]);

    expect(formatCanonicalGroqString(parsed)).toBe(sample);
  });

  it('parsea una única faceta y subfaceta priorizada terminada en punto', () => {
    const sample = 'universidad, álgebra lineal y geometría.';
    const parsed = parseGroqString(sample);

    expect(parsed).toEqual([
      {
        rawFacetName: 'universidad',
        rawSubfacetName: 'álgebra lineal y geometría',
      },
    ]);
    expect(formatCanonicalGroqString(parsed)).toBe(sample);
  });

  it('asocia las facetas y subfacetas parseadas con las facetas visibles del usuario', () => {
    const userFacets = [
      {
        id: 'f_uni',
        name: 'Universidad',
        elements: [
          { id: 'el_alg', name: 'Álgebra Lineal y Geometría', level: 2 },
          { id: 'el_aed', name: 'Algoritmos y Estructuras de Datos', level: 3 },
        ],
      },
      {
        id: 'f_gym',
        name: 'Gimnasio',
        elements: [{ id: 'el_fuerza', name: 'Fuerza Tren Superior', level: 1 }],
      },
    ];

    const parsed = parseGroqString(
      'universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.'
    );
    const matched = matchAssociations(parsed, userFacets);

    expect(matched).toHaveLength(2);
    expect(matched[0]).toMatchObject({
      facetId: 'f_uni',
      facetName: 'Universidad',
      elementId: 'el_alg',
      elementName: 'Álgebra Lineal y Geometría',
    });
    expect(matched[1]).toMatchObject({
      facetId: 'f_uni',
      facetName: 'Universidad',
      elementId: 'el_aed',
      elementName: 'Algoritmos y Estructuras de Datos',
    });
  });

  it('calcula correctamente el delta de progreso (+1), neutro (0) y caída (-1)', () => {
    expect(calculateProgressionDelta('completed')).toBe(1);
    expect(calculateProgressionDelta('half')).toBe(0);
    expect(calculateProgressionDelta('pending')).toBe(0);
    expect(calculateProgressionDelta('missed')).toBe(-1);
  });

  it('construye el prompt incluyendo las facetas visibles y las reglas estrictas', () => {
    const { systemPrompt, userPrompt } = buildGroqPrompt(
      { title: 'Repasar diagonalización de matrices', description: 'Tema 4', status: 'completed' },
      [{ id: 'f1', name: 'Universidad', elements: [{ id: 'e1', name: 'Álgebra Lineal y Geometría' }] }]
    );

    expect(systemPrompt).toContain('universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.');
    expect(userPrompt).toContain('Universidad');
    expect(userPrompt).toContain('Álgebra Lineal y Geometría');
  });
});
