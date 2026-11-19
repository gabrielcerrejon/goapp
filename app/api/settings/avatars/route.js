import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { DEFAULT_AVATAR_SETTINGS } from '@/services/avatars';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!adminDB) {
      return NextResponse.json({ settings: DEFAULT_AVATAR_SETTINGS });
    }

    const docRef = adminDB.collection('settings').doc('avatars');
    const snap = await docRef.get();

    const settings = snap.exists
      ? { ...DEFAULT_AVATAR_SETTINGS, ...snap.data() }
      : DEFAULT_AVATAR_SETTINGS;

    return NextResponse.json({ settings });
  } catch (error) {
    console.error('Error in GET /api/settings/avatars:', error);
    return NextResponse.json({ settings: DEFAULT_AVATAR_SETTINGS });
  }
}
