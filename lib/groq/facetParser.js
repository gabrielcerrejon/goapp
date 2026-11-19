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
 * Resuelve las asociaciones contra las facetas y subfacetas visibles en la web
 */
export function matchAssociations(parsedPairs, facets = []) {
  if (!Array.isArray(parsedPairs) || parsedPairs.length === 0) return [];

  const matched = [];

  for (const pair of parsedPairs) {
    const normFacet = normalizeText(pair.rawFacetName);
    const normSubfacet = normalizeText(pair.rawSubfacetName);

    // 1. Buscar Faceta coincidente
    let foundFacet = facets.find(f => normalizeText(f.name) === normFacet);

    // Búsqueda flexible parcial si no hay coincidencia exacta
    if (!foundFacet) {
      foundFacet = facets.find(f => {
        const fn = normalizeText(f.name);
        return fn.includes(normFacet) || normFacet.includes(fn);
      });
    }

    if (!foundFacet) continue;

    // 2. Buscar Subfaceta / Elemento coincidente dentro de la faceta
    let foundElement = null;
    const elements = Array.isArray(foundFacet.elements) ? foundFacet.elements : [];

    if (normSubfacet) {
      foundElement = elements.find(el => normalizeText(el.name) === normSubfacet);

      // Búsqueda parcial de subfaceta
      if (!foundElement) {
        foundElement = elements.find(el => {
          const en = normalizeText(el.name);
          return en.includes(normSubfacet) || normSubfacet.includes(en);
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
      elementName: foundElement ? foundElement.name : (pair.rawSubfacetName || null),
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
  const facetsContextList = (facets || []).map((f) => {
    const subElements = (f.elements || []).map(e => `    - ${e.name}`).join('\n');
    return `* Faceta: "${f.name}"\n  Subfacetas disponibles:\n${subElements || '    (Sin subfacetas)'}`;
  }).join('\n\n');

  const systemPrompt = `Eres un clasificador conceptual e interpretativo de tareas y metas personales.
Tu única función es asociar la tarea del usuario con las Facetas y Subfacetas visibles en la web.

REGLAS ESTRICTAS DE RESPUESTA:
1. Analiza semánticamente la tarea y elige la Faceta y Subfaceta asociada primariamente.
2. DE FORMA ESENCIAL, INTENTA QUE SEA SOLO 1 (elige la más acorde).
3. Responde ÚNICAMENTE con un string en minúsculas en este formato exacto:
<faceta>, <subfaceta>.
4. Si y solo si la tarea abarca inequívocamente dos facetas esenciales, sepáralas por punto y coma:
<faceta>, <subfaceta>; <faceta2>, <subfaceta2>.
5. El string SIEMPRE debe terminar con un punto final '.'.
6. NO escribas código, ni JSON, ni introducciones, ni explicaciones, ni etiquetas markdown. SOLO el string exacto.

EJEMPLO:
universidad, álgebra lineal y geometría.
O bien:
universidad, álgebra lineal y geometría; universidad, algoritmos y estructuras de datos.`;

  const userPrompt = `Tarea a asociar:
- Título: ${task.title}
- Descripción: ${task.description || 'Sin descripción adicional'}
- Estado: ${task.status || 'pending'}

Facetas y Subfacetas visibles en la web:
${facetsContextList}

Devuelve el string en minúscula con la asociación más acorde finalizado en punto.`;

  return { systemPrompt, userPrompt };
}
