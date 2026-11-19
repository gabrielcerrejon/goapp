import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import {
  buildGroqPrompt,
  parseGroqString,
  formatCanonicalGroqString,
  matchAssociations,
  calculateProgressionDelta,
} from '@/lib/groq/facetParser';
import { adminDB as db, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';

/**
 * GET /api/groq/analyze-task
 * Comprueba si el agente de IA (Groq) está conectado en el entorno.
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
    message: 'Agente Groq AI conectado.',
  });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { task, facets: bodyFacets = [], uid } = body || {};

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
        progressDelta: calculateProgressionDelta(task.status),
      });
    }

    // Si no se enviaron las facetas visibles en el body pero tenemos el uid del usuario,
    // recuperarlas directamente de la colección privada del usuario en Firestore (`users/{uid}/facetas`)
    let facets = Array.isArray(bodyFacets) ? bodyFacets : [];
    if (facets.length === 0 && uid && !isDevMode() && isFirebaseAdminConfigured()) {
      try {
        const snap = await db.collection('users').doc(uid).collection('facetas').limit(50).get();
        facets = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments');
      } catch (err) {
        console.warn('[Groq API] No se pudieron leer facetas de Firestore para uid:', err.message);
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

    // Parsear el string con el formato estricto: <faceta>, <subfaceta>; <faceta2>, <subfaceta2>.
    const parsedPairs = parseGroqString(modelOutput);
    const canonicalOutput = formatCanonicalGroqString(parsedPairs) || modelOutput.toLowerCase();
    const matched = matchAssociations(parsedPairs, facets);
    const progressDelta = calculateProgressionDelta(task.status);

    return NextResponse.json({
      success: true,
      connected: true,
      aiStatus: 'analyzed',
      message: 'Asociación conceptual e interpretativa completada.',
      rawOutput: canonicalOutput,
      parsedPairs,
      associations: matched,
      progressDelta,
    });
  } catch (error) {
    console.error('[Groq API Route Error]:', error);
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
