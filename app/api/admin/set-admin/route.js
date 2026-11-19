import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminAuth, adminDB } from '@/lib/firebase/admin';

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const { uid, isAdmin = true } = await request.json();
    if (!uid) {
      return NextResponse.json({ error: 'Missing uid' }, { status: 400 });
    }

    if (adminAuth) {
      await adminAuth.setCustomUserClaims(uid, { admin: !!isAdmin });
    }

    if (adminDB) {
      await adminDB.collection('users').doc(uid).set({
        role: isAdmin ? 'admin' : 'user',
        isAdmin: !!isAdmin,
        updatedAt: new Date()
      }, { merge: true });
    }

    return NextResponse.json({ success: true, isAdmin: !!isAdmin });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
