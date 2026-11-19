import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import { 
  buildGroqPrompt, 
  parseGroqString, 
  matchAssociations, 
  calculateProgressionDelta 
} from '@/lib/groq/facetParser';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { task, facets = [] } = body || {};

    if (!task || !task.title) {
      return NextResponse.json(
        { error: 'Parámetros insuficientes: se requiere `task` con al menos un `title`.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GROQ_API_KEY;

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
        progressDelta: calculateProgressionDelta(task.status)
      });
    }

    // Cuando la clave de Groq esté configurada:
    const groq = new Groq({ apiKey });

    // Construir el prompt estricto con las facetas visibles en la web
    const { systemPrompt, userPrompt } = buildGroqPrompt(task, facets);

    const chatCompletion = await groq.chat.completions.create({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      model: 'llama-3.3-70b-versatile',
      temperature: 0.1,
      max_tokens: 150
    });

    const rawOutput = (chatCompletion.choices[0]?.message?.content || '').trim();

    // Parsear el string con el formato estricto: <faceta>, <subfaceta>; <faceta2>, <subfaceta2>.
    const parsedPairs = parseGroqString(rawOutput);
    const matched = matchAssociations(parsedPairs, facets);
    const progressDelta = calculateProgressionDelta(task.status);

    return NextResponse.json({
      success: true,
      connected: true,
      aiStatus: 'analyzed',
      message: 'Asociación conceptual e interpretativa completada.',
      rawOutput,
      associations: matched,
      progressDelta
    });

  } catch (error) {
    console.error('[Groq API Route Error]:', error);
    return NextResponse.json(
      { 
        success: false,
        connected: false,
        aiStatus: 'error',
        message: 'No se ha conectado el agente de IA.',
        error: error.message 
      },
      { status: 500 }
    );
  }
}
