import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import { adminDB as db, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import {
  buildGroqPrompt,
  parseGroqString,
  formatCanonicalGroqString,
  matchAssociations,
} from '@/lib/groq/facetParser';

const FALLBACK_CALENDAR_EVENTS = [
  {
    id: 'gcal_evt_1',
    title: 'Estudiar Concurrencia y Sockets',
    description: 'Laboratorio de Sistemas Operativos - Preparar entrega del hilo principal y worker pools',
    start: new Date(Date.now() - 2 * 3600000).toISOString(),
    end: new Date(Date.now() - 1 * 3600000).toISOString(),
    summary: 'Sistemas Operativos',
    location: 'Campus Universidad',
    status: 'pending',
    source: 'google_calendar'
  },
  {
    id: 'gcal_evt_2',
    title: 'Sprint Review & Demo de Producto',
    description: 'Reunión de seguimiento con los socios para revisar métricas de validación y conversión',
    start: new Date(Date.now() + 1 * 3600000).toISOString(),
    end: new Date(Date.now() + 2 * 3600000).toISOString(),
    summary: 'Reunión de Negocio',
    location: 'Google Meet',
    status: 'pending',
    source: 'google_calendar'
  },
  {
    id: 'gcal_evt_3',
    title: 'Sesión HIIT y Movilidad Articular',
    description: '45 minutos de intervalos en cinta y estiramientos para recuperación activa',
    start: new Date(Date.now() + 4 * 3600000).toISOString(),
    end: new Date(Date.now() + 5 * 3600000).toISOString(),
    summary: 'Entrenamiento Gimnasio',
    location: 'Gimnasio Municipal',
    status: 'pending',
    source: 'google_calendar'
  },
  {
    id: 'gcal_evt_4',
    title: 'Repaso Teorema Espectral y Matrices',
    description: 'Preparación para el examen de Álgebra Lineal - problemas resueltos capítulo 5',
    start: new Date(Date.now() + 24 * 3600000).toISOString(),
    end: new Date(Date.now() + 26 * 3600000).toISOString(),
    summary: 'Álgebra Lineal',
    location: 'Biblioteca',
    status: 'pending',
    source: 'google_calendar'
  }
];

/**
 * Consulta eventos reales a la API de Google Calendar usando el token OAuth del usuario
 */
async function fetchGoogleCalendarEvents(accessToken) {
  if (!accessToken) return null;

  try {
    const timeMin = new Date(Date.now() - 7 * 86400000).toISOString(); // últimos 7 días en adelante
    const timeMax = new Date(Date.now() + 14 * 86400000).toISOString(); // próximos 14 días
    const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=30`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json'
      }
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn('[Google Calendar API] Error en respuesta de Google:', res.status, errText);
      if (res.status === 401 || res.status === 403) {
        return { errorStatus: res.status, items: null };
      }
      return null;
    }

    const data = await res.json();
    const items = data.items || [];

    return {
      errorStatus: null,
      items: items.map((item) => ({
        id: item.id || `gcal_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title: item.summary || item.description || 'Evento de Google Calendar',
        description: item.description || '',
        start: item.start?.dateTime || item.start?.date || new Date().toISOString(),
        end: item.end?.dateTime || item.end?.date || new Date().toISOString(),
        location: item.location || '',
        status: 'pending',
        source: 'google_calendar'
      }))
    };
  } catch (err) {
    console.warn('[Google Calendar API] Fallo al consultar eventos reales:', err.message);
    return null;
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('accessToken') || request.headers.get('Authorization')?.replace('Bearer ', '');

    let events = [];
    let isLiveGoogle = false;
    let tokenExpired = false;

    if (token) {
      const gcalRes = await fetchGoogleCalendarEvents(token);
      if (gcalRes?.errorStatus === 401 || gcalRes?.errorStatus === 403) {
        tokenExpired = true;
      } else if (Array.isArray(gcalRes?.items)) {
        events = gcalRes.items;
        isLiveGoogle = true;
      }
    } else if (isDevMode()) {
      events = FALLBACK_CALENDAR_EVENTS;
    }

    return NextResponse.json({
      success: true,
      events,
      tokenExpired,
      requiresGoogleToken: !token && !isDevMode(),
      source: isLiveGoogle ? 'google_calendar_oauth_live' : 'google_calendar_feed',
      count: events.length,
      syncedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('[Calendar Events Error]:', error);
    return NextResponse.json(
      { error: 'Error al recuperar eventos de Google Calendar', details: error.message },
      { status: 500 }
    );
  }
}

/**
 * POST: Importación y sincronización automática de tareas de Google Calendar
 * y análisis semántico con Groq AI para enrutarlas a las Facetas del usuario.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { uid, accessToken, facets: bodyFacets = [] } = body;

    if (!uid) {
      return NextResponse.json({ error: 'UID de usuario requerido' }, { status: 400 });
    }

    // 1. Obtener eventos de Google Calendar del usuario
    let events = [];
    let isLiveGoogle = false;
    let tokenExpired = false;

    if (accessToken) {
      const gcalRes = await fetchGoogleCalendarEvents(accessToken);
      if (gcalRes?.errorStatus === 401 || gcalRes?.errorStatus === 403) {
        tokenExpired = true;
      } else if (Array.isArray(gcalRes?.items)) {
        events = gcalRes.items;
        isLiveGoogle = true;
      }
    } else if (isDevMode()) {
      events = FALLBACK_CALENDAR_EVENTS;
    }

    if (tokenExpired) {
      return NextResponse.json({
        success: false,
        tokenExpired: true,
        error: 'La sesión de Google Calendar ha expirado. Vuelve a conectar con Google.',
      }, { status: 401 });
    }

    // Leer las facetas propias del usuario desde Firestore si no se enviaron en el body
    let facets = Array.isArray(bodyFacets) ? bodyFacets : [];
    if (facets.length === 0 && !isDevMode() && isFirebaseAdminConfigured()) {
      try {
        const fSnap = await db.collection('users').doc(uid).collection('facetas').limit(50).get();
        facets = fSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments');
      } catch (err) {
        console.warn('[Calendar Events POST] No se pudieron leer facetas del usuario:', err.message);
      }
    }

    const groqApiKey = (process.env.GROQ_API_KEY || '').trim();
    const groqClient = groqApiKey ? new Groq({ apiKey: groqApiKey }) : null;

    // 2. Importar eventos no duplicados y clasificarlos con Groq AI
    const importedTasks = [];

    for (const evt of events) {
      const startIso = evt.start || new Date().toISOString();
      const taskData = {
        title: String(evt.title || 'Evento de Google Calendar').trim().slice(0, 200),
        description: String(evt.description || '').trim().slice(0, 2000),
        status: 'pending',
        source: 'google_calendar',
        date: startIso,
        dueDate: String(startIso).slice(0, 10),
        facetId: '',
        facetName: '',
        elementId: '',
        elementName: '',
        groqStatus: groqClient ? 'pending' : 'not_connected',
        groqMessage: groqClient ? '' : 'No se ha conectado el agente de IA.',
        groqOutputRaw: '',
        appliedDelta: 0,
        userId: uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (groqClient && facets.length > 0) {
        try {
          const { systemPrompt, userPrompt } = buildGroqPrompt(taskData, facets);
          const completion = await groqClient.chat.completions.create({
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ],
            model: 'openai/gpt-oss-20b',
            reasoning_effort: 'low',
            temperature: 0.1,
            max_tokens: 350
          });
          const rawOut = (completion.choices[0]?.message?.content || '').trim();
          const parsed = parseGroqString(rawOut);
          const canonicalOut = formatCanonicalGroqString(parsed) || rawOut.toLowerCase();
          const matched = matchAssociations(parsed, facets);
          const primary = matched[0] || null;

          taskData.groqStatus = 'analyzed';
          taskData.groqMessage = 'Asociación conceptual e interpretativa completada.';
          taskData.groqOutputRaw = canonicalOut;
          taskData.associations = matched;
          if (primary) {
            taskData.facetId = String(primary.facetId || '').slice(0, 100);
            taskData.facetName = String(primary.facetName || '').slice(0, 150);
            taskData.elementId = String(primary.elementId || '').slice(0, 100);
            taskData.elementName = String(primary.elementName || '').slice(0, 150);
          }
        } catch (aiErr) {
          console.warn('[Calendar Events POST] Error clasificando con Groq:', aiErr.message);
        }
      }

      importedTasks.push(taskData);
    }

    // 3. Persistir en devAdapter o en Firestore
    if (isDevMode()) {
      const col = `tasks_${uid}`;
      const existing = devAdapter.getCollectionArray(col);
      const existingTitles = new Set(existing.map(t => (t.title || '').trim().toLowerCase()));

      let savedCount = 0;
      for (const t of importedTasks) {
        const titleKey = (t.title || '').trim().toLowerCase();
        if (!existingTitles.has(titleKey)) {
          const docId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          devAdapter.setDoc(col, docId, { id: docId, ...t });
          savedCount++;
        }
      }

      return NextResponse.json({
        success: true,
        source: isLiveGoogle ? 'google_calendar_live' : 'google_calendar_preset',
        importedCount: savedCount,
        totalEvents: events.length
      });
    }

    // En Firestore producción:
    if (isFirebaseAdminConfigured()) {
      const tasksColRef = db.collection('users').doc(uid).collection('tasks');
      const existingSnap = await tasksColRef.limit(50).get();
      const existingTitles = new Set(existingSnap.docs.map(d => (d.data()?.title || '').trim().toLowerCase()));

      let savedCount = 0;
      const batch = db.batch();

      for (const t of importedTasks) {
        const titleKey = (t.title || '').trim().toLowerCase();
        if (!existingTitles.has(titleKey)) {
          const docRef = tasksColRef.doc();
          batch.set(docRef, t);
          savedCount++;
        }
      }

      if (savedCount > 0) {
        await batch.commit();
      }

      return NextResponse.json({
        success: true,
        source: isLiveGoogle ? 'google_calendar_live' : 'google_calendar_preset',
        importedCount: savedCount,
        totalEvents: events.length
      });
    }

    return NextResponse.json({
      success: true,
      importedCount: importedTasks.length,
      tasks: importedTasks
    });

  } catch (error) {
    console.error('[Calendar Sync Error]:', error);
    return NextResponse.json(
      { error: 'Error durante la sincronización de Google Calendar', details: error.message },
      { status: 500 }
    );
  }
}
