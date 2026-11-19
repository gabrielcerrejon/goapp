import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import { checkRateLimit } from '@/lib/security/rateLimit';

// Caché en memoria para evitar llamadas redundantes a la API externa
const memoryCache = new Map();


function decodeHtmlEntities(str) {
  if (!str || typeof str !== 'string') return str;
  return str
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&iexcl;/g, '¡')
    .replace(/&iquest;/g, '¿')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec));
}

function normalizeLangCode(code) {
  if (!code) return 'es';
  const c = code.toLowerCase();
  if (c.startsWith('en')) return 'en';
  if (c.startsWith('fr')) return 'fr';
  if (c.startsWith('es')) return 'es';
  return c.split('-')[0];
}

async function fetchMyMemoryTranslation(text, sourceLang = 'es', targetLang = 'en') {
  if (!text || !text.trim()) return text;
  const trimmed = text.trim();

  // Si son solo números, símbolos o URLs, no traducir
  if (/^[\d\s.,:;!?%€$#@\/\-_+*=()\[\]{}]+$/.test(trimmed)) {
    return text;
  }

  const cacheKey = `${sourceLang}|${targetLang}:${trimmed}`;
  if (memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey);
  }

  // Si el texto contiene saltos de línea o supera los 350 caracteres, fragmentar por párrafos
  // para evitar exceder el límite estricto de 500 caracteres de MyMemory
  if (trimmed.includes('\n') || trimmed.length > 350) {
    const delimiter = trimmed.includes('\n\n') ? '\n\n' : '\n';
    const parts = trimmed.split(delimiter);
    if (parts.length > 1) {
      try {
        const translatedParts = await Promise.all(
          parts.map(async (part) => {
            const pTrim = part.trim();
            if (!pTrim) return part;
            return await fetchMyMemoryTranslation(pTrim, sourceLang, targetLang);
          })
        );
        const joined = translatedParts.join(delimiter);
        memoryCache.set(cacheKey, joined);
        return joined;
      } catch (err) {
        console.warn(`[Translate API] Paragraph chunk error:`, err?.message);
      }
    }
  }

  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      trimmed
    )}&langpair=${sourceLang}|${targetLang}&de=antigravity_ecommerce@vaxur.io`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
      next: { revalidate: 86400 }, // Caché de Next.js por 24h
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`MyMemory API error: ${response.status}`);
    }

    const data = await response.json();
    let translated = data?.responseData?.translatedText;

    if (translated && typeof translated === 'string') {
      translated = decodeHtmlEntities(translated);
      // Evitar textos de error de MyMemory
      if (
        translated.includes('MYMEMORY WARNING') ||
        translated.includes('QUERY LENGTH LIMIT EXCEEDED')
      ) {
        return text;
      }

      memoryCache.set(cacheKey, translated);
      return translated;
    }

    return text;
  } catch (error) {
    console.warn(`[Translate API] Fallback for "${trimmed}":`, error.message);
    return text;
  }
}

/**
 * Traductor primario de Inteligencia Artificial (Groq Llama 3.3 70B)
 */
async function translateWithAI(texts, sourceLang = 'es', targetLocales = ['en-US', 'fr-FR']) {
  const apiKey = process.env.CHATBOT_AI_API_KEY || process.env.GROQ_API_KEY;
  if (!apiKey || !Array.isArray(texts) || texts.length === 0) return null;

  try {
    const groq = new Groq({ apiKey });
    const prompt = `You are a professional e-commerce and streetwear fashion translator.
Translate the following array of Spanish texts into:
- en-US (natural, modern English for a personal progress & habit tracking app)
- fr-FR (natural, stylish French for a personal progress & habit tracking app)

CRITICAL INSTRUCTIONS:
1. Preserve all formatting, line breaks (\\n), emojis (✨, 📦, ⚡), and brand names (YOU GOT THIS).
2. Output STRICT JSON only. The root object must have a "translations" key containing a map where each key is the EXACT source text in Spanish, and the value is an object { "en-US": "...", "fr-FR": "..." }.
3. Ensure every single item in the input array is present in the output JSON.

Input items to translate:
${JSON.stringify(texts)}`;

    const completion = await groq.chat.completions.create({
      model: 'openai/gpt-oss-20b',
      reasoning_effort: 'low',
      messages: [
        { role: 'system', content: 'You are an automated translation service that only outputs valid JSON.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.1,
      response_format: { type: 'json_object' }
    });

    const content = completion.choices[0]?.message?.content;
    if (content) {
      const parsed = JSON.parse(content);
      const dict = parsed.translations || parsed;
      if (dict && typeof dict === 'object') {
        return dict;
      }
    }
  } catch (err) {
    console.warn('[Translate API] Groq AI translation warning:', err?.message);
  }

  return null;
}

export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'translate',
      maxRequests: 120,
      windowMs: 60 * 1000
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const body = await request.json().catch(() => ({}));
    const {
      text,
      texts,
      from = 'es',
      targets = ['en-US', 'fr-FR'],
    } = body;

    const sourceLang = normalizeLangCode(from);
    const targetLocales = Array.isArray(targets) ? targets.slice(0, 5) : [targets];

    const inputList = Array.isArray(texts)
      ? texts.slice(0, 50) // Máximo 50 cadenas por petición para prevenir DoS
      : typeof text === 'string'
      ? [text]
      : [];

    if (inputList.length === 0) {
      return NextResponse.json(
        { error: 'No text or texts provided to translate' },
        { status: 400 }
      );
    }

    // Filtrar y deduplicar cadenas
    const uniqueTexts = Array.from(
      new Set(inputList.map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean))
    );

    const translationsResult = {};

    // 1. Intentar traducción inteligente por lotes con IA (Groq Llama 3.3 70B)
    let aiTranslations = null;
    try {
      aiTranslations = await translateWithAI(uniqueTexts, sourceLang, targetLocales);
    } catch (e) {}

    const remainingTexts = [];
    for (const str of uniqueTexts) {
      const match = aiTranslations?.[str] || aiTranslations?.[str.replace(/\s+/g, ' ')];
      const hasAllTargets = targetLocales.every((loc) => match?.[loc] && match[loc].trim());
      if (hasAllTargets) {
        translationsResult[str] = translationsResult[str] || {};
        for (const loc of targetLocales) {
          translationsResult[str][loc] = match[loc];
          memoryCache.set(`${sourceLang}|${normalizeLangCode(loc)}:${str}`, match[loc]);
        }
      } else {
        remainingTexts.push(str);
      }
    }

    // 2. Fallback con MyMemory para cualquier texto restante
    if (remainingTexts.length > 0) {
      const BATCH_SIZE = 5;
      for (let i = 0; i < remainingTexts.length; i += BATCH_SIZE) {
        const batch = remainingTexts.slice(i, i + BATCH_SIZE);

        await Promise.all(
          batch.map(async (str) => {
            translationsResult[str] = translationsResult[str] || {};

            for (const targetLocale of targetLocales) {
              const normTarget = normalizeLangCode(targetLocale);
              if (normTarget === sourceLang) {
                translationsResult[str][targetLocale] = str;
                continue;
              }

              // Si ya se tradujo parcialmente con IA, conservarlo
              if (translationsResult[str][targetLocale]) continue;

              const trans = await fetchMyMemoryTranslation(str, sourceLang, normTarget);
              translationsResult[str][targetLocale] = trans;
            }
          })
        );

        if (i + BATCH_SIZE < remainingTexts.length) {
          await new Promise((r) => setTimeout(r, 60));
        }
      }
    }

    return NextResponse.json({
      success: true,
      translations: translationsResult,
      count: Object.keys(translationsResult).length,
    });
  } catch (error) {
    console.error('[Translate API POST] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const text = searchParams.get('text');
  const target = searchParams.get('target') || 'en-US';
  const from = searchParams.get('from') || 'es';

  if (!text) {
    return NextResponse.json({
      status: 'online',
      service: 'Vaxur i18n Translation Engine',
      cacheEntries: memoryCache.size,
    });
  }

  const translated = await fetchMyMemoryTranslation(
    text,
    normalizeLangCode(from),
    normalizeLangCode(target)
  );

  return NextResponse.json({
    text,
    from,
    target,
    translated,
  });
}
