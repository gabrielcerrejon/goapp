import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { DEFAULT_AVATAR_SETTINGS } from '@/services/avatars';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: 'Firebase Admin no está configurado en el servidor.' }, { status: 503 });
    }
    await verifyAdmin(request);
    const docRef = adminDB.collection('settings').doc('avatars');
    const snap = await docRef.get();

    const settings = snap.exists
      ? { ...DEFAULT_AVATAR_SETTINGS, ...snap.data() }
      : DEFAULT_AVATAR_SETTINGS;

    return NextResponse.json({ settings });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in GET /api/admin/settings/avatars:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: 'Firebase Admin no está configurado en el servidor.' }, { status: 503 });
    }
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));
    const rawSettings = body.settings || body;

    if (!rawSettings || typeof rawSettings !== 'object') {
      return NextResponse.json({ error: 'Configuración no válida' }, { status: 400 });
    }

    const allowCustomUpload = Boolean(rawSettings.allowCustomUpload);
    const customAvatars = Array.isArray(rawSettings.customAvatars)
      ? rawSettings.customAvatars.slice(0, 30).map((a) => ({
          id: String(a.id),
          name: String(a.name || 'Avatar').trim().slice(0, 40),
          url: String(a.url || ''),
          createdAt: Number(a.createdAt) || Date.now(),
        }))
      : [];
    const deletedPresetIds = Array.isArray(rawSettings.deletedPresetIds)
      ? rawSettings.deletedPresetIds.map(String)
      : [];
    const presetNames =
      typeof rawSettings.presetNames === 'object' && rawSettings.presetNames !== null
        ? Object.fromEntries(
            Object.entries(rawSettings.presetNames).map(([k, v]) => [
              String(k),
              String(v).trim().slice(0, 40),
            ])
          )
        : {};

    const docRef = adminDB.collection('settings').doc('avatars');
    const updateData = {
      allowCustomUpload,
      customAvatars,
      deletedPresetIds,
      presetNames,
      updatedAt: Timestamp.now(),
    };

    await docRef.set(updateData, { merge: true });

    return NextResponse.json({ success: true, settings: updateData });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in PUT /api/admin/settings/avatars:', error.message);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
