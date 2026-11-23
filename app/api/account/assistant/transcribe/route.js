import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

const AUDIO_EXT_BY_MIME = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'video/webm': 'webm',
  'video/mp4': 'mp4',
};

function sanitizeLocaleToWhisperLang(locale = 'es-ES') {
  const code = String(locale || 'es').trim().toLowerCase().slice(0, 2);
  return /^[a-z]{2}$/.test(code) ? code : 'es';
}

function resolveAudioFilename(file) {
  const rawName = String(file?.name || '').trim();
  const baseMime = String(file?.type || '').split(';')[0].trim().toLowerCase();
  const extFromMime = AUDIO_EXT_BY_MIME[baseMime];
  if (extFromMime) return `voice-note.${extFromMime}`;
  const extMatch = rawName.match(/\.(webm|m4a|mp4|ogg|mp3|wav|flac|mpeg)$/i);
  if (extMatch) return `voice-note.${extMatch[1].toLowerCase()}`;
  return 'voice-note.webm';
}

async function authenticateUid(request) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');

  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }

  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return 'dev-user1-static-id-12345';
  }

  throw new AuthError('Autenticación requerida para transcribir audio.', 401);
}

export async function POST(request) {
  try {
    await authenticateUid(request);

    const apiKey = String(process.env.GROQ_API_KEY || '').trim();
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, aiStatus: 'not_connected', error: 'El servicio de transcripción de voz no está conectado.' },
        { status: 503, headers: PRIVATE_HEADERS }
      );
    }

    const formData = await request.formData();
    const audio = formData.get('audio');
    const locale = formData.get('locale') || 'es-ES';

    if (!audio || typeof audio === 'string') {
      return NextResponse.json(
        { ok: false, error: 'No se recibió ningún archivo de audio.' },
        { status: 400, headers: PRIVATE_HEADERS }
      );
    }

    const size = Number(audio.size) || 0;
    if (size <= 0) {
      return NextResponse.json(
        { ok: false, error: 'El audio grabado está vacío. Habla cerca del micrófono e inténtalo de nuevo.' },
        { status: 400, headers: PRIVATE_HEADERS }
      );
    }
    if (size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'El audio es demasiado largo (máx. 10 MB).' },
        { status: 413, headers: PRIVATE_HEADERS }
      );
    }

    const mime = String(audio.type || '').split(';')[0].trim().toLowerCase();
    const filename = resolveAudioFilename(audio);
    if (mime && !mime.startsWith('audio/') && !mime.startsWith('video/webm') && !mime.startsWith('video/mp4')) {
      return NextResponse.json(
        { ok: false, error: 'Formato de audio no compatible.' },
        { status: 415, headers: PRIVATE_HEADERS }
      );
    }

    const buffer = await audio.arrayBuffer();
    const uploadFile = new File([buffer], filename, {
      type: mime || 'audio/webm',
    });

    const groq = new Groq({ apiKey });
    const transcription = await groq.audio.transcriptions.create({
      file: uploadFile,
      model: 'whisper-large-v3-turbo',
      language: sanitizeLocaleToWhisperLang(locale),
      response_format: 'json',
      temperature: 0,
    });

    const text = String(transcription?.text || '').replace(/\s+/g, ' ').trim();
    return NextResponse.json(
      { ok: true, text },
      { headers: PRIVATE_HEADERS }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.status, headers: PRIVATE_HEADERS }
      );
    }
    const msg = String(err?.message || '');
    console.error('[Assistant Transcribe API Error]:', msg);
    return NextResponse.json(
      { ok: false, error: 'No se pudo transcribir el audio. Inténtalo de nuevo.' },
      { status: 500, headers: PRIVATE_HEADERS }
    );
  }
}
