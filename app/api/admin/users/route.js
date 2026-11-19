import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/utils/auth';
import { adminDB, adminAuth } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { encryptUserProfilePII, decryptUserProfilePII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';
import {
  DEFAULT_AVATAR_ID,
  DEFAULT_AVATAR_URL,
  resolveAvatarUrl,
  resolveAvatarId,
} from '@/lib/constants/avatars';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);

    const [snapshot, listUsersResult] = await Promise.all([
      adminDB.collection('users').limit(50).get(),
      adminAuth
        ? adminAuth.listUsers(1000).catch((err) => {
            console.warn('[Admin Users GET] listUsers notice:', err?.message);
            return { users: [] };
          })
        : Promise.resolve({ users: [] }),
    ]);

    const authUsersMap = new Map();
    (listUsersResult?.users || []).forEach((u) => {
      authUsersMap.set(u.uid, u);
    });

    const users = await Promise.all(
      snapshot.docs.map(async (doc) => {
        const rawData = doc.data();
        const data = decryptUserProfilePII(rawData);
        const authUser = authUsersMap.get(doc.id);

        // Determinar estado real de administrador combinando Firebase Auth Custom Claims y Firestore
        const isAuthAdmin = authUser?.customClaims?.admin === true;
        const isDbAdmin = rawData.role === 'admin' || rawData.isAdmin === true;
        const isAdmin = isAuthAdmin || isDbAdmin;
        const effectiveRole = isAdmin ? 'admin' : 'user';

        // Resolver avatar garantizando el avatar gris por defecto si no tiene foto de tienda
        const avatar = resolveAvatarUrl(rawData.avatarUrl || rawData.photoURL);
        const avatarId = resolveAvatarId(rawData.avatarId, rawData.avatarUrl || rawData.photoURL);

        // Auto-reparar en Firestore si el rol o el avatar por defecto estaban desincronizados
        const updates = {};
        if (isAdmin && (rawData.role !== 'admin' || rawData.isAdmin !== true)) {
          updates.role = 'admin';
          updates.isAdmin = true;
        }
        if (rawData.avatarUrl !== avatar || !rawData.avatarId) {
          updates.avatarUrl = avatar;
          updates.avatarId = avatarId;
        }
        if (Object.keys(updates).length > 0) {
          doc.ref.set(updates, { merge: true }).catch(() => {});
        }
        if (isDbAdmin && !isAuthAdmin && adminAuth) {
          adminAuth.setCustomUserClaims(doc.id, { admin: true }).catch(() => {});
        }

        let createdAt = rawData.createdAt;
        if (!createdAt && authUser?.metadata?.creationTime) {
          const parsed = Date.parse(authUser.metadata.creationTime);
          if (!isNaN(parsed)) createdAt = parsed;
        }

        return {
          id: doc.id,
          uid: doc.id,
          ...data,
          role: effectiveRole,
          isAdmin,
          avatarId,
          avatarUrl: avatar,
          photoURL: avatar,
          createdAt,
          email: data.email || authUser?.email || '',
          displayName:
            data.displayName ||
            authUser?.displayName ||
            (data.firstName || data.lastName
              ? `${data.firstName || ''} ${data.lastName || ''}`.trim()
              : null),
        };
      })
    );

    users.sort((a, b) => {
      const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : a.createdAt || 0;
      const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : b.createdAt || 0;
      return timeB - timeA;
    });
    return NextResponse.json({
      users,
      authenticatedCount: authUsersMap.size || users.length,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/admin/users');
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));
    const { uid, data } = body;
    if (!uid || typeof uid !== 'string') {
      return NextResponse.json({ error: 'UID de usuario no válido' }, { status: 400 });
    }

    if (!data || typeof data !== 'object') {
      return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 });
    }

    const safeData = { ...data };
    delete safeData.createdAt;

    if (safeData.role === 'admin' && adminAuth) {
      await adminAuth.setCustomUserClaims(uid, { admin: true }).catch(() => {});
    } else if (safeData.role && safeData.role !== 'admin' && adminAuth) {
      await adminAuth.setCustomUserClaims(uid, { admin: false }).catch(() => {});
    }

    const encryptedData = encryptUserProfilePII(safeData);
    const docRef = adminDB.collection('users').doc(uid);
    await docRef.set({ ...encryptedData, updatedAt: Timestamp.now() }, { merge: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error, 'PUT /api/admin/users');
  }
}
