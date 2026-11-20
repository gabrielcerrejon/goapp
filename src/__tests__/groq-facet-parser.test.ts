import { describe, it, expect } from 'vitest';
import {
  buildGroqPrompt,
  parseGroqString,
  parseGroqResponse,
  buildSuggestedFacetFallback,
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

  it('evita falsos positivos con cadenas vacías o indicadores de ausencia y parsea SIN_FACETA para el buzón', () => {
    const userFacets = [{ id: 'f_uni', name: 'Universidad', elements: [] }];

    expect(matchAssociations([{ rawFacetName: '', rawSubfacetName: '' }], userFacets)).toEqual([]);
    expect(
      matchAssociations([{ rawFacetName: 'sin_faceta', rawSubfacetName: '' }], userFacets)
    ).toEqual([]);

    const noMatchRaw =
      'SIN_FACETA | Salud y Deporte | Entrenamiento de Carrera | La tarea trata sobre ejercicio físico.';
    const parsed = parseGroqResponse(noMatchRaw);

    expect(parsed.noMatch).toBe(true);
    expect(parsed.pairs).toEqual([]);
    expect(parsed.suggestion).toMatchObject({
      name: 'Salud y Deporte',
      subfacetName: 'Entrenamiento de Carrera',
      reason: 'La tarea trata sobre ejercicio físico',
    });

    const fallback = buildSuggestedFacetFallback({ title: 'Salir a correr 5km' }, parsed);
    expect(fallback.name).toBe('Salud y Deporte');
    expect(fallback.subfacetName).toBe('Entrenamiento de Carrera');
  });

  it('genera sugerencia limpia cuando Groq propone una faceta que aún no existe en las colecciones del usuario', () => {
    const userFacets = [{ id: 'f_uni', name: 'Universidad', elements: [] }];
    const parsed = parseGroqResponse('finanzas personales, ahorro mensual.');
    const matched = matchAssociations(parsed.pairs, userFacets);

    expect(matched).toEqual([]);
    const suggestion = buildSuggestedFacetFallback({ title: 'Presupuesto de noviembre' }, parsed);
    expect(suggestion.name).toBe('Finanzas personales');
    expect(suggestion.subfacetName).toBe('Ahorro mensual');
  });

  it('no asocia solo a la faceta "Universidad" si la subfaceta ("Aerodinámica") no existe: queda para notificaciones', () => {
    const userFacets = [
      {
        id: 'f_uni',
        name: 'Universidad',
        elements: [{ id: 'el_alg', name: 'Álgebra Lineal y Geometría', level: 2 }],
      },
    ];
    const parsed = parseGroqResponse('universidad, aerodinámica.');
    const matched = matchAssociations(parsed.pairs, userFacets);

    expect(matched).toEqual([]);
    const suggestion = buildSuggestedFacetFallback({ title: 'Práctica de túnel de viento' }, parsed);
    expect(suggestion.name).toBe('Universidad');
    expect(suggestion.subfacetName).toBe('Aerodinámica');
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
    expect(systemPrompt).toContain('SIN_FACETA |');
    expect(userPrompt).toContain('Universidad');
    expect(userPrompt).toContain('Álgebra Lineal y Geometría');
  });
});
