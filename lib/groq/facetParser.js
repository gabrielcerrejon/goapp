/**
 * Motor de Parseo, Asociación de Facetas y Cálculo de Progreso / Caída para Groq AI
 * 
 * Formato estricto esperado del bot:
 * <faceta>, <subfaceta>; <faceta2>, <subfaceta2>.
 * Ejemplo:
 * universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.
 * (Priorizando siempre devolver 1 única faceta/subfaceta si es posible).
 */

export function normalizeText(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Quitar tildes
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Limpia y formatea el resultado parseado al patrón canónico estricto:
 * faceta, subfaceta; faceta2, subfaceta2.
 */
export function formatCanonicalGroqString(parsedPairs = []) {
  if (!Array.isArray(parsedPairs) || parsedPairs.length === 0) return '';
  const body = parsedPairs
    .map((p) => {
      const f = (p.rawFacetName || '').trim().toLowerCase();
      const sf = (p.rawSubfacetName || '').trim().toLowerCase();
      return sf ? `${f}, ${sf}` : f;
    })
    .filter(Boolean)
    .join('; ');
  return body ? `${body}.` : '';
}

/**
 * Parsea el string en minúsculas devuelto por Groq
 * Patrón esperado:
 * universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.
 */
export function parseGroqString(rawString) {
  if (!rawString || typeof rawString !== 'string') return [];

  // Quedarnos con la primera línea útil si el modelo añadió saltos de línea
  const firstLine = rawString
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0) || '';

  // Limpiar caracteres envolventes, comillas y el punto final
  let cleaned = firstLine.replace(/^["'`]+|["'`]+$/g, '').trim().toLowerCase();
  if (cleaned.endsWith('.')) {
    cleaned = cleaned.slice(0, -1).trim();
  }

  // Separar por punto y coma ';'
  const segments = cleaned.split(';').map((s) => s.trim()).filter(Boolean);

  const results = [];
  for (const seg of segments) {
    // Separar por coma ',' entre faceta y subfaceta
    const commaIndex = seg.indexOf(',');
    if (commaIndex !== -1) {
      const facetRaw = seg.slice(0, commaIndex).trim().toLowerCase();
      const subfacetRaw = seg.slice(commaIndex + 1).trim().toLowerCase();
      if (facetRaw) {
        results.push({
          rawFacetName: facetRaw,
          rawSubfacetName: subfacetRaw,
        });
      }
    } else {
      // Caso en que devuelva solo la faceta sin subfaceta
      results.push({
        rawFacetName: seg.trim().toLowerCase(),
        rawSubfacetName: '',
      });
    }
  }

  return results;
}

/**
 * Capitaliza la primera letra de cada palabra relevante para sugerencias limpias en el buzón.
 */
function toReadableLabel(value, fallback = '') {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/**
 * Parsea la respuesta completa de Groq detectando tanto asociaciones válidas
 * (`<faceta>, <subfaceta>.`) como rechazo explícito (`SIN_FACETA | <sugerida> | <subfaceta> | <motivo>`).
 */
export function parseGroqResponse(rawString) {
  if (!rawString || typeof rawString !== 'string') {
    return {
      noMatch: true,
      pairs: [],
      suggestion: null,
    };
  }

  const firstLine =
    rawString
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0) || '';

  const unwrapped = firstLine.replace(/^["'`]+|["'`]+$/g, '').trim();
  const normalizedLead = normalizeText(unwrapped);

  if (
    normalizedLead.startsWith('sin_faceta') ||
    normalizedLead.startsWith('sin faceta') ||
    normalizedLead.startsWith('no_facet') ||
    normalizedLead.startsWith('ninguna')
  ) {
    const parts = unwrapped
      .replace(/\.$/, '')
      .split('|')
      .map((p) => p.trim());
    const suggestedName = toReadableLabel(parts[1], '');
    const suggestedSubfacet = toReadableLabel(parts[2], '');
    const reason = (parts[3] || '').trim();

    return {
      noMatch: true,
      pairs: [],
      suggestion: suggestedName
        ? {
            name: suggestedName.slice(0, 120),
            subfacetName: suggestedSubfacet.slice(0, 120),
            reason:
              reason.slice(0, 260) ||
              'No se encontró ninguna colección compatible con esta tarea.',
          }
        : null,
    };
  }

  const pairs = parseGroqString(rawString);
  return {
    noMatch: pairs.length === 0,
    pairs,
    suggestion: null,
  };
}

/**
 * Construye una sugerencia estructurada para el buzón cuando ninguna faceta existente encaja.
 */
export function buildSuggestedFacetFallback(task = {}, parsedResponse = null) {
  if (parsedResponse?.suggestion?.name) {
    return {
      name: parsedResponse.suggestion.name,
      subfacetName:
        parsedResponse.suggestion.subfacetName ||
        toReadableLabel(task?.title, 'Actividad Principal').slice(0, 120),
      reason:
        parsedResponse.suggestion.reason ||
        'Ninguna de tus colecciones actuales coincide con esta tarea.',
    };
  }

  const firstPair = parsedResponse?.pairs?.[0];
  if (firstPair?.rawFacetName) {
    const lead = normalizeText(firstPair.rawFacetName);
    if (lead && !['ninguna', 'sin faceta', 'sin_faceta', 'none', 'n/a'].includes(lead)) {
      return {
        name: toReadableLabel(firstPair.rawFacetName, 'Nueva Colección').slice(0, 120),
        subfacetName: toReadableLabel(
          firstPair.rawSubfacetName || task?.title,
          'General'
        ).slice(0, 120),
        reason: 'Ninguna de tus colecciones actuales coincide con la categoría detectada por la IA.',
      };
    }
  }

  const cleanTitle = toReadableLabel(task?.title, 'Nueva Colección');
  const shortWords = cleanTitle.split(/\s+/).slice(0, 3).join(' ');
  return {
    name: (shortWords || 'Nueva Colección').slice(0, 80),
    subfacetName: cleanTitle.slice(0, 120),
    reason: 'No hay colecciones creadas o compatibles para asociar esta tarea automáticamente.',
  };
}

/**
 * Resuelve las asociaciones contra las facetas y subfacetas visibles en la web
 */
export function matchAssociations(parsedPairs, facets = []) {
  if (!Array.isArray(parsedPairs) || parsedPairs.length === 0) return [];
  if (!Array.isArray(facets) || facets.length === 0) return [];

  const matched = [];

  for (const pair of parsedPairs) {
    const normFacet = normalizeText(pair.rawFacetName);
    const normSubfacet = normalizeText(pair.rawSubfacetName);

    // Evitar falsos positivos con cadenas vacías o indicadores de ausencia de faceta
    if (
      !normFacet ||
      normFacet.length < 2 ||
      ['ninguna', 'sin faceta', 'sin_faceta', 'none', 'n/a'].includes(normFacet)
    ) {
      continue;
    }

    // 1. Buscar Faceta coincidente
    let foundFacet = facets.find((f) => normalizeText(f.name) === normFacet);

    // Búsqueda flexible parcial si no hay coincidencia exacta
    if (!foundFacet) {
      foundFacet = facets.find((f) => {
        const fn = normalizeText(f.name);
        return Boolean(fn && fn.length >= 2 && (fn.includes(normFacet) || normFacet.includes(fn)));
      });
    }

    if (!foundFacet) continue;

    // 2. Buscar Subfaceta / Elemento coincidente dentro de la faceta
    let foundElement = null;
    const elements = Array.isArray(foundFacet.elements) ? foundFacet.elements : [];

    if (normSubfacet) {
      foundElement = elements.find((el) => normalizeText(el.name) === normSubfacet);

      // Búsqueda parcial de subfaceta
      if (!foundElement) {
        foundElement = elements.find((el) => {
          const en = normalizeText(el.name);
          return Boolean(
            en && en.length >= 2 && (en.includes(normSubfacet) || normSubfacet.includes(en))
          );
        });
      }
    }

    // Si no encontró elemento por coincidencia exacta/parcial pero la faceta tiene elementos,
    // asociar al primer elemento para garantizar que el progreso/caída impacte en la faceta
    if (!foundElement && elements.length > 0) {
      foundElement = elements[0];
    }

    matched.push({
      facetId: foundFacet.id,
      facetName: foundFacet.name,
      elementId: foundElement ? foundElement.id : null,
      elementName: foundElement ? foundElement.name : pair.rawSubfacetName || null,
      rawFacetName: pair.rawFacetName,
      rawSubfacetName: pair.rawSubfacetName,
      rawMatch: pair.rawSubfacetName
        ? `${pair.rawFacetName}, ${pair.rawSubfacetName}`
        : `${pair.rawFacetName}`,
    });
  }

  return matched;
}

/**
 * Calcula el impacto de Progreso (+1), Caída (-1) o Neutro (0) según el estado de la tarea:
 * - 'completed' (Tick ✓): +1 Progreso
 * - 'half' (Línea naranja ➖): 0 Neutro (no penaliza ni avanza)
 * - 'missed' (X ✗): -1 Caída
 */
export function calculateProgressionDelta(status) {
  if (status === 'completed') return 1;
  if (status === 'missed') return -1;
  return 0; // 'half' o 'pending'
}

/**
 * Genera el prompt estricto para Groq AI
 */
export function buildGroqPrompt(task, facets = []) {
  const facetsContextList = (facets || [])
    .map((f) => {
      const subElements = (f.elements || []).map((e) => `    - ${e.name}`).join('\n');
      return `* Faceta: "${f.name}"\n  Subfacetas disponibles:\n${subElements || '    (Sin subfacetas)'}`;
    })
    .join('\n\n');

  const systemPrompt = `Eres un clasificador conceptual e interpretativo de tareas y metas personales.
Tu única función es asociar la tarea del usuario con las Facetas y Subfacetas visibles en la web, o indicar si no existe ninguna faceta compatible y sugerir una nueva colección.

REGLAS ESTRICTAS DE RESPUESTA:
1. Analiza semánticamente la tarea y comprueba si pertenece de forma real y coherente a alguna de las Facetas visibles.
2. Si existe una Faceta compatible (e idealmente 1 sola), responde ÚNICAMENTE con un string en minúsculas en este formato exacto:
<faceta>, <subfaceta>.
3. Si y solo si la tarea abarca inequívocamente dos facetas existentes esenciales, sepáralas por punto y coma:
<faceta>, <subfaceta>; <faceta2>, <subfaceta2>.
4. El string SIEMPRE debe terminar con un punto final '.'.
5. NO fuerces ni inventes una asociación si la tarea NO guarda relación real con ninguna Faceta existente (o si la lista de Facetas está vacía). En ese caso, responde ÚNICAMENTE en este formato exacto:
SIN_FACETA | <Nombre breve para nueva colección> | <Nombre breve de subfaceta inicial> | <Motivo en 1 frase>.
6. NO escribas código, ni JSON, ni introducciones, ni explicaciones, ni etiquetas markdown. SOLO la línea exacta.

EJEMPLO SI HAY FACETA COMPATIBLE:
universidad, álgebra lineal y geometría.
O bien:
universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.

EJEMPLO SI NO HAY NINGUNA FACETA COMPATIBLE:
SIN_FACETA | Salud y Deporte | Entrenamiento de Carrera | La tarea trata sobre ejercicio físico y no existe ninguna colección de deporte o salud.`;

  const userPrompt = `Tarea a asociar:
- Título: ${task.title}
- Descripción: ${task.description || 'Sin descripción adicional'}
- Estado: ${task.status || 'pending'}

Facetas y Subfacetas visibles en la web:
${facetsContextList || '(El usuario todavía no tiene ninguna faceta/colección creada)'}

Devuelve la respuesta exacta en una sola línea terminada en punto.`;

  return { systemPrompt, userPrompt };
}
