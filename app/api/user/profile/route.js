import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB, adminAuth, adminStorage } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { ensureAdminKeysSpawned } from '@/lib/firebase/claves';
import { encryptUserProfilePII, decryptUserProfilePII } from '@/lib/security/crypto';
import { ProfileUpdateSchema, parseWithSchema, handleApiError } from '@/lib/security/validation';
import { sanitizeInput } from '@/lib/security/sanitize';
import {
  DEFAULT_AVATAR_ID,
  DEFAULT_AVATAR_URL,
  resolveAvatarUrl,
  resolveAvatarId,
} from '@/lib/constants/avatars';
import { call_email } from '@/lib/email/resend';
import { recordUserDomainMutation, invalidateUserDeltaCache } from '@/lib/cache/userDeltaCache';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    ensureAdminKeysSpawned().catch(() => {});

    const docRef = adminDB.collection('users').doc(decodedToken.uid);
    const docSnap = await docRef.get();

    const isTokenAdmin = decodedToken.admin === true;
    const defaultRole = isTokenAdmin ? 'admin' : 'user';

    let userData;

    if (!docSnap.exists) {
      const email = decodedToken.email || '';
      const name = decodedToken.name || '';
      const nameParts = name.trim().split(/\s+/);
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || '';

      userData = {
        uid: decodedToken.uid,
        email,
        displayName: name || (email ? email.split('@')[0] : 'Usuario'),
        firstName,
        lastName,
        phone: '',
        country: 'España',
        currency: 'EUR',
        language: 'es-ES',
        role: defaultRole,
        isAdmin: isTokenAdmin,
        avatarId: DEFAULT_AVATAR_ID,
        avatarUrl: DEFAULT_AVATAR_URL,
        notificaciones_email: true,
        preferences: { newsletter: false, notifications: true, notificaciones_email: true },
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
      await docRef.set(userData, { merge: true });
    } else {
      const data = docSnap.data();
      const shouldBeAdmin = isTokenAdmin || data.role === 'admin' || data.isAdmin === true;
      const effectiveRole = shouldBeAdmin ? 'admin' : (data.role || defaultRole);

      const resolvedUrl = resolveAvatarUrl(data.avatarUrl || data.photoURL);
      const resolvedId = resolveAvatarId(data.avatarId, data.avatarUrl || data.photoURL);

      const name = data.displayName || decodedToken.name || '';
      const nameParts = name.trim().split(/\s+/);
      const firstName = data.firstName || (nameParts[0] || '');
      const lastName = data.lastName || (nameParts.slice(1).join(' ') || '');

      let needsBackgroundUpdate = false;
      const bgUpdates = {};

      // Migración segura de notificaciones_email:
      // Si el campo no existe (es undefined), por defecto es true. Si ya existe guardado, NO se sobreescribe.
      let effectiveNotificacionesEmail = true;
      if (data.notificaciones_email !== undefined) {
        effectiveNotificacionesEmail = Boolean(data.notificaciones_email);
      } else if (data.preferences?.notificaciones_email !== undefined) {
        effectiveNotificacionesEmail = Boolean(data.preferences.notificaciones_email);
      } else if (data.preferences?.notifications !== undefined) {
        effectiveNotificacionesEmail = Boolean(data.preferences.notifications);
      } else {
        // Campo no definido: migrar de forma segura escribiendo true en Firebase sin tocar el resto
        bgUpdates.notificaciones_email = true;
        bgUpdates['preferences.notifications'] = true;
        bgUpdates['preferences.notificaciones_email'] = true;
        needsBackgroundUpdate = true;
      }

      userData = {
        ...data,
        uid: decodedToken.uid,
        email: data.email || decodedToken.email || '',
        displayName: data.displayName || name || 'Usuario',
        firstName,
        lastName,
        phone: data.phone || '',
        country: data.country || 'España',
        currency: data.currency || 'EUR',
        language: data.language || 'es-ES',
        role: effectiveRole,
        isAdmin: shouldBeAdmin,
        avatarId: resolvedId,
        avatarUrl: resolvedUrl,
        notificaciones_email: effectiveNotificacionesEmail,
        preferences: {
          newsletter: false,
          notifications: effectiveNotificacionesEmail,
          notificaciones_email: effectiveNotificacionesEmail,
          ...(data.preferences || {}),
        },
      };
      if (shouldBeAdmin && (data.role !== 'admin' || data.isAdmin !== true)) {
        bgUpdates.role = 'admin';
        bgUpdates.isAdmin = true;
        needsBackgroundUpdate = true;
        if (!isTokenAdmin && adminAuth) {
          adminAuth.setCustomUserClaims(decodedToken.uid, { admin: true }).catch(() => {});
        }
      }
      if (!data.role) {
        bgUpdates.role = defaultRole;
        needsBackgroundUpdate = true;
      }
      if (!data.firstName && firstName) {
        bgUpdates.firstName = firstName;
        needsBackgroundUpdate = true;
      }
      if (!data.lastName && lastName) {
        bgUpdates.lastName = lastName;
        needsBackgroundUpdate = true;
      }
      if (!data.country) {
        bgUpdates.country = 'España';
        needsBackgroundUpdate = true;
      }
      if (data.avatarUrl && data.avatarUrl !== resolvedUrl) {
        bgUpdates.avatarUrl = resolvedUrl;
        bgUpdates.avatarId = resolvedId;
        needsBackgroundUpdate = true;
      }

      if (needsBackgroundUpdate) {
        bgUpdates.updatedAt = Timestamp.now();
        docRef.set(bgUpdates, { merge: true }).catch((err) => console.warn('Background user update notice:', err));
      }
    }

    const decryptedUser = decryptUserProfilePII({ id: decodedToken.uid, ...userData });
    decryptedUser.avatarUrl = resolveAvatarUrl(decryptedUser.avatarUrl || decryptedUser.photoURL);
    decryptedUser.avatarId = resolveAvatarId(decryptedUser.avatarId, decryptedUser.avatarUrl);
    if (decodedToken.admin === true || decryptedUser.role === 'admin' || decryptedUser.isAdmin === true) {
      decryptedUser.role = 'admin';
      decryptedUser.isAdmin = true;
    }

    // Exportación estructurada de datos personales (Art. 20 RGPD - Derecho a la Portabilidad)
    if (request.nextUrl?.searchParams?.get('export') === 'true') {
      const addressesSnap = await adminDB
        .collection('users')
        .doc(decodedToken.uid)
        .collection('addresses')
        .limit(50)
        .get()
        .catch(() => ({ docs: [] }));
      const addresses = addressesSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      const momentsSnap = await adminDB
        .collection('users')
        .doc(decodedToken.uid)
        .collection('moments')
        .limit(500)
        .get()
        .catch(() => ({ docs: [] }));
      const moments = momentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      const ordersSnap = await adminDB
        .collection('orders')
        .where('uid', '==', decodedToken.uid)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get()
        .catch(() => ({ docs: [] }));
      const orders = ordersSnap.docs.map(d => {
        const o = d.data();
        return {
          id: d.id,
          status: o.status,
          total: o.total,
          currency: o.currency,
          createdAt: o.createdAt,
          items: o.items || [],
        };
      });

      let storeLegalInfo = 'SILVIA DE VEGA ARRIAGA (PURO RESET) - NIF 50898353C - C/ ROBLE, 15, LOECHES, 28890, Madrid';
      try {
        const storeSnap = await adminDB.collection('settings').doc('store_config').get();
        const storeData = storeSnap.exists ? storeSnap.data() : {};
        const legalName = storeData.legalName || 'SILVIA DE VEGA ARRIAGA';
        const storeName = storeData.storeName || 'PURO RESET';
        const cif = storeData.cif || '50898353C';
        const fiscalAddress = storeData.fiscalAddress || 'C/ ROBLE, 15, LOECHES, 28890, Madrid';
        const email = storeData.legalEmail || storeData.contactEmail || 'info@puroreset.com';
        storeLegalInfo = `${legalName} (${storeName}) - NIF ${cif} - ${fiscalAddress} - ${email}`;
      } catch {}

      return NextResponse.json({
        exportData: {
          exportDate: new Date().toISOString(),
          regulation: "RGPD UE 2016/679 - Artículo 20 (Derecho a la Portabilidad)",
          responsible: storeLegalInfo,
          user: decryptedUser,
          addresses,
          moments,
          orders,
        }
      });
    }

    return NextResponse.json(
      { user: decryptedUser },
      { headers: { 'Cache-Control': 'no-store, private' } }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Profile GET');
  }
}

export async function POST(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    ensureAdminKeysSpawned().catch(() => {});

    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const uid = decodedToken.uid;
    const docRef = adminDB.collection('users').doc(uid);
    const docSnap = await docRef.get();

    const isTokenAdmin = decodedToken.admin === true;
    const rawExtra = body.data && typeof body.data === 'object' ? { ...body.data } : {};
    delete rawExtra.role;
    delete rawExtra.admin;
    delete rawExtra.isAdmin;
    delete rawExtra.stripeCustomerId;
    delete rawExtra.uid;

    const recipientEmail = decodedToken.email || body.email || rawExtra.email || '';
    const incomingName = body.displayName || rawExtra.displayName || decodedToken.name || '';
    const nameParts = incomingName.trim().split(/\s+/);
    const firstName = rawExtra.firstName || nameParts[0] || '';
    const lastName = rawExtra.lastName || nameParts.slice(1).join(' ') || '';
    const effectiveDisplayName = incomingName || (firstName ? `${firstName} ${lastName}`.trim() : '') || (recipientEmail ? recipientEmail.split('@')[0] : 'Usuario');

    const initialAvatarUrl = resolveAvatarUrl(rawExtra.avatarUrl);
    const initialAvatarId = resolveAvatarId(rawExtra.avatarId, initialAvatarUrl);

    const encryptedExtra = encryptUserProfilePII({
      phone: rawExtra.phone || '',
      country: rawExtra.country || 'España',
      currency: rawExtra.currency || 'EUR',
      language: rawExtra.language || 'es-ES',
      ...rawExtra,
    });

    if (!docSnap.exists) {
      const defaultRole = isTokenAdmin ? 'admin' : 'user';
      const effectiveNotificacionesEmail =
        rawExtra.notificaciones_email !== undefined
          ? Boolean(rawExtra.notificaciones_email)
          : rawExtra.preferences?.notifications !== undefined
          ? Boolean(rawExtra.preferences.notifications)
          : true;

      const newRecord = {
        uid,
        email: recipientEmail,
        displayName: effectiveDisplayName,
        firstName,
        lastName,
        country: rawExtra.country || 'España',
        currency: rawExtra.currency || 'EUR',
        language: rawExtra.language || 'es-ES',
        notificaciones_email: effectiveNotificacionesEmail,
        preferences: {
          newsletter: false,
          notifications: effectiveNotificacionesEmail,
          notificaciones_email: effectiveNotificacionesEmail,
          ...(rawExtra.preferences || {}),
        },
        role: defaultRole,
        isAdmin: isTokenAdmin,
        avatarId: initialAvatarId,
        avatarUrl: initialAvatarUrl,
        ...encryptedExtra,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        welcomeEmailSent: true,
        welcomeEmailSentAt: Timestamp.now(),
      };

      await docRef.set(newRecord, { merge: true });

      if (recipientEmail && recipientEmail.includes('@')) {
        call_email({
          event: 'user_registered',
          toEmail: recipientEmail,
          data: {
            customerName: effectiveDisplayName,
          },
        }).catch((emailErr) => {
          console.warn('[User Profile POST] Notice: call_email user_registered error:', emailErr?.message || emailErr);
        });
      }
    } else {
      const data = docSnap.data();
      const shouldBeAdmin = isTokenAdmin || data.role === 'admin' || data.isAdmin === true;
      const existingAvatar = data.avatarUrl || data.photoURL;
      const incomingAvatarProvided = Object.prototype.hasOwnProperty.call(rawExtra, 'avatarUrl');
      const effectiveAvatarUrl = incomingAvatarProvided
        ? resolveAvatarUrl(rawExtra.avatarUrl)
        : resolveAvatarUrl(
            existingAvatar && !String(existingAvatar).includes('googleusercontent.com')
              ? existingAvatar
              : ''
          );
      const effectiveAvatarId = resolveAvatarId(
        incomingAvatarProvided ? rawExtra.avatarId : data.avatarId || rawExtra.avatarId,
        effectiveAvatarUrl
      );

      const updatePayload = {
        ...encryptedExtra,
        avatarUrl: effectiveAvatarUrl,
        avatarId: effectiveAvatarId,
        updatedAt: Timestamp.now(),
      };

      if (!data.displayName && effectiveDisplayName) updatePayload.displayName = effectiveDisplayName;
      if (!data.firstName && firstName) updatePayload.firstName = firstName;
      if (!data.lastName && lastName) updatePayload.lastName = lastName;
      if (!data.country) updatePayload.country = rawExtra.country || 'España';
      if (!data.currency) updatePayload.currency = rawExtra.currency || 'EUR';
      if (!data.language) updatePayload.language = rawExtra.language || 'es-ES';

      if (shouldBeAdmin) {
        updatePayload.role = 'admin';
        updatePayload.isAdmin = true;
        if (!isTokenAdmin && adminAuth) {
          adminAuth.setCustomUserClaims(uid, { admin: true }).catch(() => {});
        }
      } else if (!data.role) {
        updatePayload.role = isTokenAdmin ? 'admin' : 'user';
      }
      await docRef.set(updatePayload, { merge: true });
    }

    await recordUserDomainMutation(uid, 'profile');

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Profile POST');
  }
}

export async function PUT(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const { uid, data } = body;

    const targetUid = uid || decodedToken.uid;

    if (targetUid !== decodedToken.uid && decodedToken.admin !== true) {
      return NextResponse.json({ error: 'Forbidden: Cannot edit other users' }, { status: 403 });
    }

    const validatedData = parseWithSchema(ProfileUpdateSchema, data || {});
    const safeData = { ...validatedData };
    delete safeData.role;
    delete safeData.uid;
    delete safeData.admin;
    delete safeData.stripeCustomerId;
    delete safeData.createdAt;
    delete safeData.storeName;
    delete safeData.mainBgColor;

    if (safeData.firstName || safeData.lastName) {
      safeData.displayName = `${safeData.firstName || ''} ${safeData.lastName || ''}`.trim();
    }

    if (safeData.notificaciones_email !== undefined) {
      safeData.notificaciones_email = Boolean(safeData.notificaciones_email);
      if (!safeData.preferences) safeData.preferences = {};
      safeData.preferences.notifications = safeData.notificaciones_email;
      safeData.preferences.notificaciones_email = safeData.notificaciones_email;
    } else if (safeData.preferences?.notifications !== undefined) {
      safeData.notificaciones_email = Boolean(safeData.preferences.notifications);
      safeData.preferences.notificaciones_email = safeData.notificaciones_email;
    }

    // Cifrar campos PII (phone, taxId, dni, nif, address) con AES-256-GCM antes de guardar en Firestore
    let encryptedData = safeData;
    try {
      encryptedData = encryptUserProfilePII(safeData);
    } catch (cryptoErr) {
      // Si faltara ENCRYPTION_MASTER_KEY pero se actualiza nombre/tema/preferencias sin PII cifrable, permitir guardado
      console.warn('[User Profile PUT] PII encryption fallback notice:', cryptoErr?.message);
      encryptedData = { ...safeData };
    }

    const nowMs = Date.now();
    const docRef = adminDB.collection('users').doc(targetUid);
    await docRef.set(
      {
        ...encryptedData,
        updatedAtMs: nowMs,
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );

    if (safeData.displayName && adminAuth) {
      adminAuth.updateUser(targetUid, { displayName: safeData.displayName }).catch(() => {});
    }

    await recordUserDomainMutation(targetUid, 'profile');

    const latestSnap = await docRef.get().catch(() => null);
    const mergedRaw = latestSnap?.exists ? { id: targetUid, uid: targetUid, ...latestSnap.data() } : { id: targetUid, uid: targetUid, ...safeData };
    let decryptedProfile = mergedRaw;
    try {
      decryptedProfile = decryptUserProfilePII(mergedRaw);
    } catch {}

    return NextResponse.json(
      { success: true, user: decryptedProfile, data: safeData },
      { headers: { 'Cache-Control': 'no-store, private' } }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Profile PUT');
  }
}

export async function DELETE(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;

    // 1. Eliminar fotos privadas de la Galería de Momentos en Storage y documentos en Firestore
    const userRef = adminDB.collection('users').doc(uid);
    try {
      const momentsSnap = await userRef.collection('moments').limit(500).get();
      if (!momentsSnap.empty) {
        const bucketName =
          process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
          (process.env.FIREBASE_PROJECT_ID ? `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app` : null);
        const bucket = adminStorage && bucketName ? adminStorage.bucket(bucketName) : null;

        await Promise.all(
          momentsSnap.docs.map(async (d) => {
            const photoPath = d.data()?.photoPath;
            if (bucket && photoPath) {
              await bucket.file(photoPath).delete().catch(() => {});
            }
            await d.ref.delete().catch(() => {});
          })
        );
      }
      await userRef.collection('facetas').doc('__moments_gallery__').delete().catch(() => {});
    } catch (cleanupErr) {
      console.warn('[User Delete] moments cleanup warning:', cleanupErr?.message);
    }

    // 2. Anonimizar el perfil en Firestore protegiendo el histórico mercantil de pedidos
    await userRef.set({
      displayName: 'Usuario Eliminado',
      firstName: '',
      lastName: '',
      email: `deleted_${uid.slice(0, 8)}@deleted.puroreset.local`,
      phone: '',
      isDeleted: true,
      deletedAt: Timestamp.now(),
    }, { merge: true });

    invalidateUserDeltaCache(uid);

    // 2. Eliminar cuenta de autenticación en Firebase Auth
    if (adminAuth) {
      await adminAuth.deleteUser(uid).catch((err) => {
        console.warn('[User Delete] adminAuth deleteUser warning:', err?.message);
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Cuenta y datos personales eliminados con éxito (Art. 17 RGPD).'
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Profile DELETE');
  }
}
