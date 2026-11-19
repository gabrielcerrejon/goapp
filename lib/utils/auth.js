import { adminAuth, adminDB } from '@/lib/firebase/admin';

export class AuthError extends Error {
  constructor(message, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

export async function verifyAuthToken(request, options = { checkRevoked: false }) {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AuthError('No autorizado: cabecera de autenticación ausente o inválida', 401);
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) {
    throw new AuthError('No autorizado: token vacío', 401);
  }

  if (!adminAuth) {
    throw new AuthError('Servicio de autenticación no disponible en el servidor', 503);
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token, options.checkRevoked);
    return decodedToken;
  } catch (error) {
    if (error.code === 'auth/id-token-revoked') {
      throw new AuthError('Sesión revocada. Por favor inicie sesión nuevamente.', 401);
    }
    if (error.code === 'auth/id-token-expired') {
      throw new AuthError('Sesión expirada. Por favor renueve sus credenciales.', 401);
    }
    throw new AuthError('Token de sesión no válido o manipulado', 401);
  }
}

export async function verifyAdmin(request) {
  const decodedToken = await verifyAuthToken(request);
  if (decodedToken.admin === true) {
    if (adminDB) {
      adminDB.collection('users').doc(decodedToken.uid).get().then((snap) => {
        if (snap.exists && (snap.data()?.role !== 'admin' || snap.data()?.isAdmin !== true)) {
          snap.ref.set({ role: 'admin', isAdmin: true }, { merge: true }).catch(() => {});
        }
      }).catch(() => {});
    }
    return decodedToken;
  }

  try {
    if (!adminDB) {
      throw new AuthError('Servicio de base de datos no disponible', 503);
    }
    const userDoc = await adminDB.collection('users').doc(decodedToken.uid).get();
    const userData = userDoc.exists ? userDoc.data() : null;
    if (userData && (userData.role === 'admin' || userData.isAdmin === true)) {
      try {
        if (adminAuth) {
          await adminAuth.setCustomUserClaims(decodedToken.uid, { admin: true });
        }
      } catch (e) {
        // Fallback no crítico
      }
      return decodedToken;
    }
  } catch (err) {
    if (err instanceof AuthError) throw err;
    console.error('Error al verificar privilegios de administrador en base de datos');
  }

  throw new AuthError('Acceso denegado: se requieren permisos de administrador', 403);
}

