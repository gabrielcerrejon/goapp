import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import {
  buildGroqPrompt,
  parseGroqResponse,
  formatCanonicalGroqString,
  matchAssociations,
  buildSuggestedFacetFallback,
  calculateProgressionDelta,
} from '@/lib/groq/facetParser';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import { syncUserCollectionDelta } from '@/lib/cache/userDeltaCache';

/**
 * GET /api/groq/analyze-task
 * Comprueba si el agente de VAXUR AI está conectado en el entorno.
 * Si no está conectado, devuelve exactamente: "No se ha conectado el agente de IA."
 */
export async function GET() {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return NextResponse.json({
      success: true,
      connected: false,
      aiStatus: 'not_connected',
      message: 'No se ha conectado el agente de IA.',
    });
  }

  return NextResponse.json({
    success: true,
    connected: true,
    aiStatus: 'connected',
    message: 'Agente VAXUR AI conectado.',
  });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { task, facets: bodyFacets = [], uid, forceFreshFacets = false } = body || {};

    if (!task || !task.title) {
      return NextResponse.json(
        { error: 'Parámetros insuficientes: se requiere `task` con al menos un `title`.' },
        { status: 400 }
      );
    }

    const apiKey = (process.env.GROQ_API_KEY || '').trim();

    // REQUISITO ESTRICTO: Si no hay clave de Groq conectada, NO inventar asociaciones falsas
    // Debe reportar explícitamente: "No se ha conectado el agente de IA."
    if (!apiKey) {
      return NextResponse.json({
        success: true,
        connected: false,
        aiStatus: 'not_connected',
        message: 'No se ha conectado el agente de IA.',
        rawOutput: null,
        associations: [],
        needsFacetInbox: false,
        suggestion: null,
        progressDelta: calculateProgressionDelta(task.status),
      });
    }

    // Si no se enviaron las facetas visibles en el body (o se pidió rebuscar fresco),
    // recuperarlas desde caché incremental (`userDeltaCache`) sin escaneos completos.
    let facets = Array.isArray(bodyFacets) ? bodyFacets : [];
    if (
      (facets.length === 0 || forceFreshFacets) &&
      uid &&
      !isDevMode() &&
      isFirebaseAdminConfigured()
    ) {
      try {
        const cachedFacets = await syncUserCollectionDelta(uid, 'facets', {
          collectionName: 'facetas',
          idKey: 'id',
          limitCount: 50,
          deltaField: 'updatedAtMs',
          clientWritable: true,
          forceManifestCheck: Boolean(forceFreshFacets),
        });
        const cleanRemote = cachedFacets.filter(
          (f) => f.id !== '__moments_gallery__' && f.kind !== 'moments'
        );
        if (cleanRemote.length > 0 || facets.length === 0) {
          facets = cleanRemote;
        }
      } catch (err) {
        console.warn('[VAXUR AI] No se pudieron leer facetas para uid:', err.message);
      }
    }

    const groq = new Groq({ apiKey });

    // Construir el prompt estricto con las facetas visibles del usuario
    const { systemPrompt, userPrompt } = buildGroqPrompt(task, facets);

    const chatCompletion = await groq.chat.completions.create({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      model: 'openai/gpt-oss-20b',
      reasoning_effort: 'low',
      temperature: 0.1,
      max_tokens: 350,
    });

    const modelOutput = (chatCompletion.choices[0]?.message?.content || '').trim();
    const parsedResponse = parseGroqResponse(modelOutput);
    const parsedPairs = parsedResponse.pairs || [];
    const matched = parsedResponse.noMatch ? [] : matchAssociations(parsedPairs, facets);
    const needsFacetInbox = matched.length === 0;
    const suggestion = needsFacetInbox
      ? buildSuggestedFacetFallback(task, parsedResponse)
      : null;

    const canonicalOutput = needsFacetInbox
      ? ''
      : formatCanonicalGroqString(parsedPairs) || modelOutput.toLowerCase();
    const progressDelta = calculateProgressionDelta(task.status);

    return NextResponse.json({
      success: true,
      connected: true,
      aiStatus: needsFacetInbox ? 'needs_facet' : 'analyzed',
      message: needsFacetInbox
        ? 'No se encontró una colección compatible; sugerida nueva colección en el buzón.'
        : 'Asociación conceptual e interpretativa completada.',
      rawOutput: canonicalOutput,
      parsedPairs,
      associations: matched,
      needsFacetInbox,
      suggestion,
      progressDelta,
    });
  } catch (error) {
    console.error('[VAXUR AI Route Error]:', error);
    return NextResponse.json(
      {
        success: false,
        connected: false,
        aiStatus: 'error',
        message: 'No se ha conectado el agente de IA.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
