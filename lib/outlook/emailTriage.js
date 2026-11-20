/**
 * @file lib/outlook/emailTriage.js
 * Clasificación de bajo coste de correos universitarios con Groq + correlación con
 * tareas del aula (Campus/Classroom) y subfacetas del usuario.
 *
 * Coste mínimo:
 *  - Solo recibe candidatos que superaron la puerta determinista (`gateMessagesForTriage`).
 *  - UNA llamada por lote de hasta 10 correos, con asunto + remitente + 280 caracteres.
 *  - Contexto compacto: máx. 25 tareas pendientes y nombres de subfacetas.
 *  - Sin GROQ_API_KEY → clasificador heurístico local (0 créditos).
 */

import Groq from 'groq-sdk';
import {
  ALERT_CATEGORIES,
  MAX_AI_BATCH,
  normalizeForMatch,
} from '@/lib/outlook/emailRules';

const VALID_CATEGORIES = new Set(Object.values(ALERT_CATEGORIES));
const SNIPPET_CHARS = 280;
const MAX_TASKS_CONTEXT = 25;

const STOPWORDS = new Set(
  'de la el los las y en del para por con una un al que se su tu es lo a o e u re fw fwd rv aviso nuevo nueva has tienes sobre tarea entrega'.split(
    ' '
  )
);

function tokens(value) {
  return normalizeForMatch(value)
    .split(' ')
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

function senderLabel(message = {}) {
  const ea = message.from?.emailAddress || {};
  return String(ea.name || ea.address || '').slice(0, 80);
}

/** Tareas pendientes relevantes (compactas) para el contexto de la IA y la correlación. */
export function compactTasksForContext(tasks = [], nowMs = Date.now()) {
  return (Array.isArray(tasks) ? tasks : [])
    .filter((t) => t && t.status !== 'completed' && t.status !== 'missed')
    .map((t) => ({
      id: String(t.id || ''),
      title: String(t.title || t.originalTitle || '').slice(0, 120),
      course: String(t.courseName || t.courseAbbr || t.facetName || '').slice(0, 80),
      dueIso: t.date || t.dueDate || null,
      facetId: String(t.facetId || ''),
      facetName: String(t.facetName || ''),
      subfacetId: String(t.elementId || t.subfacetId || ''),
      subfacetName: String(t.elementName || t.subfacetName || ''),
      campusTaskKey: t.campusTaskKey || null,
      dueMs: Date.parse(t.date || t.dueDate || '') || null,
    }))
    .filter((t) => t.id && t.title)
    .sort((a, b) => {
      const da = a.dueMs && a.dueMs >= nowMs ? a.dueMs : Number.MAX_SAFE_INTEGER;
      const db = b.dueMs && b.dueMs >= nowMs ? b.dueMs : Number.MAX_SAFE_INTEGER;
      return da - db;
    })
    .slice(0, MAX_TASKS_CONTEXT);
}

/** Correlación determinista email ↔ tarea por solapamiento de términos (0 créditos). */
export function correlateEmailWithTask(message = {}, compactTasks = []) {
  const emailTokens = new Set(tokens(`${message.subject || ''} ${message.bodyPreview || ''}`));
  if (emailTokens.size === 0) return null;
  let best = null;
  for (const task of compactTasks) {
    const taskTokens = new Set([...tokens(task.title), ...tokens(task.course)]);
    let overlap = 0;
    for (const tk of taskTokens) if (emailTokens.has(tk)) overlap += 1;
    const score = overlap / Math.max(3, taskTokens.size);
    if (overlap >= 2 && (!best || score > best.score)) best = { task, score, overlap };
  }
  return best ? best.task : null;
}

/** Resuelve faceta/subfaceta por nombre (devuelto por la IA) contra las facetas reales. */
export function resolveSubfacetByName(facets = [], facetName = '', subfacetName = '') {
  const fNorm = normalizeForMatch(facetName);
  const sNorm = normalizeForMatch(subfacetName);
  if (!sNorm) return null;
  for (const facet of Array.isArray(facets) ? facets : []) {
    const facetMatches = !fNorm || normalizeForMatch(facet.name) === fNorm;
    for (const el of facet.elements || []) {
      if (normalizeForMatch(el.name) === sNorm && facetMatches) {
        return {
          facetId: String(facet.id || ''),
          facetName: String(facet.name || ''),
          subfacetId: String(el.id || ''),
          subfacetName: String(el.name || ''),
        };
      }
    }
  }
  return null;
}

/** Clasificador heurístico local (sin IA). */
export function heuristicClassify(message = {}) {
  const text = normalizeForMatch(`${message.subject || ''} ${message.bodyPreview || ''}`);
  if (/\b(calificacion|calificaciones|calificado|nota|notas|grade|graded|acta)\b/.test(text)) {
    return ALERT_CATEGORIES.GRADE;
  }
  if (/\b(examen|parcial|recuperacion|convocatoria)\b/.test(text)) return ALERT_CATEGORIES.EXAM;
  if (/\b(vence|vencimiento|fecha limite|plazo|deadline|due|ultimo dia|manana|hoy)\b/.test(text)) {
    return ALERT_CATEGORIES.DUE_SOON;
  }
  if (/\b(urgente|importante|cancelad[ao]|aplazad[ao]|cambio de aula|cambio de fecha)\b/.test(text)) {
    return ALERT_CATEGORIES.URGENT;
  }
  return ALERT_CATEGORIES.INFO;
}

export function buildTriagePrompt(batch = [], compactTasks = [], facets = []) {
  const subfacetList = (Array.isArray(facets) ? facets : [])
    .flatMap((f) => (f.elements || []).map((e) => `${f.name} > ${e.name}`))
    .slice(0, 40)
    .join('; ');
  const taskList = compactTasks
    .map((t, i) => `T${i}: ${t.title}${t.course ? ` (${t.course})` : ''}${t.dueIso ? ` vence ${String(t.dueIso).slice(0, 16)}` : ''}`)
    .join('\n');
  const emailList = batch
    .map(
      (m, i) =>
        `E${i}: de="${senderLabel(m)}" asunto="${String(m.subject || '').slice(0, 140)}" texto="${String(
          m.bodyPreview || ''
        )
          .replace(/\s+/g, ' ')
          .slice(0, SNIPPET_CHARS)}"`
    )
    .join('\n');

  const systemPrompt = `Clasificas correos universitarios de un estudiante. Responde SOLO JSON {"items":[...]} con un objeto por correo:
{"e":<índice>,"c":"grade_alert|due_soon_alert|exam_alert|urgent_notice|academic_info|ignore","t":<índice de tarea T o null>,"f":"<faceta o vacío>","s":"<subfaceta o vacío>","d":"<fecha ISO límite o vacío>","r":"<resumen máx 90 caracteres>"}
grade_alert=nota/calificación publicada. due_soon_alert=entrega o tarea con plazo próximo. exam_alert=fecha/cambio de examen. urgent_notice=aviso urgente del profesorado (clase cancelada, cambio de aula). academic_info=académico sin urgencia. ignore=publicidad o irrelevante.
Usa "t" solo si el correo trata claramente de esa tarea. Usa "f"/"s" solo con nombres EXACTOS de la lista de subfacetas.`;

  const userPrompt = `Subfacetas: ${subfacetList || '(ninguna)'}\nTareas:\n${taskList || '(ninguna)'}\nCorreos:\n${emailList}`;
  return { systemPrompt, userPrompt };
}

function parseTriageJson(raw) {
  try {
    const parsed = JSON.parse(String(raw || '{}'));
    return Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
  } catch {
    const match = String(raw || '').match(/\{[\s\S]*\}/);
    if (!match) return [];
    try {
      const parsed = JSON.parse(match[0]);
      return Array.isArray(parsed?.items) ? parsed.items : [];
    } catch {
      return [];
    }
  }
}

async function defaultCompletion({ systemPrompt, userPrompt, apiKey }) {
  const groq = new Groq({ apiKey });
  const completion = await groq.chat.completions.create({
    model: 'openai/gpt-oss-20b',
    reasoning_effort: 'low',
    temperature: 0.1,
    max_tokens: 700,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });
  return completion?.choices?.[0]?.message?.content || '';
}

/**
 * Clasifica candidatos y los correlaciona con tareas y subfacetas.
 * @returns {{ results: Array, aiCalls: number }}
 */
export async function triageEmails(
  candidates = [],
  { tasks = [], facets = [], apiKey, completeFn, nowMs = Date.now() } = {}
) {
  const list = Array.isArray(candidates) ? candidates : [];
  if (list.length === 0) return { results: [], aiCalls: 0 };

  const resolvedKey = String(apiKey ?? process.env.GROQ_API_KEY ?? '').trim();
  const compactTasks = compactTasksForContext(tasks, nowMs);
  const useAI = Boolean(completeFn || resolvedKey);
  const complete = completeFn || defaultCompletion;

  const results = [];
  let aiCalls = 0;

  for (let start = 0; start < list.length; start += MAX_AI_BATCH) {
    const batch = list.slice(start, start + MAX_AI_BATCH);
    let aiItems = [];
    if (useAI) {
      try {
        const prompt = buildTriagePrompt(batch, compactTasks, facets);
        aiCalls += 1;
        const raw = await complete({ ...prompt, apiKey: resolvedKey });
        aiItems = parseTriageJson(raw);
      } catch {
        aiItems = [];
      }
    }

    batch.forEach((message, idx) => {
      const ai = aiItems.find((it) => Number(it?.e) === idx) || null;
      let category = ai && VALID_CATEGORIES.has(ai.c) ? ai.c : heuristicClassify(message);

      let task = null;
      if (ai && ai.t !== null && ai.t !== undefined && ai.t !== '') {
        const tIdx = Number(String(ai.t).replace(/^T/i, ''));
        if (Number.isInteger(tIdx) && compactTasks[tIdx]) task = compactTasks[tIdx];
      }
      if (!task) task = correlateEmailWithTask(message, compactTasks);

      let association = null;
      if (task) {
        if (task.subfacetId) {
          association = {
            facetId: task.facetId,
            facetName: task.facetName,
            subfacetId: task.subfacetId,
            subfacetName: task.subfacetName,
          };
        }
      } else if (ai?.s) {
        association = resolveSubfacetByName(facets, ai.f, ai.s);
      }

      const dueIso =
        (ai?.d && Number.isFinite(Date.parse(ai.d)) ? new Date(ai.d).toISOString() : null) ||
        (task?.dueIso ? String(task.dueIso) : null);

      if (category === ALERT_CATEGORIES.INFO && task && task.dueMs && task.dueMs - nowMs <= 72 * 3600 * 1000 && task.dueMs >= nowMs) {
        category = ALERT_CATEGORIES.DUE_SOON;
      }

      results.push({
        message,
        category,
        summary: String(ai?.r || message.subject || '').slice(0, 140),
        dueIso,
        taskId: task?.id || null,
        taskTitle: task?.title || null,
        campusTaskKey: task?.campusTaskKey || null,
        facetId: association?.facetId || '',
        facetName: association?.facetName || '',
        subfacetId: association?.subfacetId || '',
        subfacetName: association?.subfacetName || '',
        classifiedBy: ai ? 'groq' : 'heuristic',
      });
    });
  }

  return { results, aiCalls };
}
