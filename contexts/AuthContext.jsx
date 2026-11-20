"use client";

import { auth } from "@/lib/firebase/client";
import { onAuthStateChanged, signOut, getRedirectResult, GoogleAuthProvider } from "firebase/auth";
import { createContext, useContext, useEffect, useState } from "react";
import { authLogger } from "@/lib/utils/authLogger";
import { isDevMode } from "@/lib/dev/isDevMode";
import { DEV_USERS } from "@/lib/dev/adapter";

const AuthContext = createContext();

export default function AuthContextProvider({ children }) {
  const [user, setUser] = useState(undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isRoleLoading, setIsRoleLoading] = useState(true);

  useEffect(() => {
    if (!auth) {
      if (typeof window !== 'undefined') {
        const syncDevSession = () => {
          try {
            const raw = localStorage.getItem('dev_user');
            if (raw) {
              const devU = JSON.parse(raw);
              setUser({
                ...devU,
                getIdTokenResult: async () => ({ claims: { admin: devU.role === 'admin' } }),
              });
              setIsAdmin(devU.role === 'admin');
              setIsRoleLoading(false);
              return;
            }
          } catch (e) {}

          setUser(null);
          setIsAdmin(false);
          setIsRoleLoading(false);
        };

        syncDevSession();
        window.addEventListener('dev-auth-changed', syncDevSession);
        window.addEventListener('storage', syncDevSession);
        return () => {
          window.removeEventListener('dev-auth-changed', syncDevSession);
          window.removeEventListener('storage', syncDevSession);
        };
      }
      setUser(null);
      setIsAdmin(false);
      setIsRoleLoading(false);
      return;
    }

    const flowId = authLogger.start('AuthContextInit');

    // Desbloqueo de seguridad (10s): si onAuthStateChanged se bloquea en navegadores móviles
    // o IndexedDB queda inaccesible (ej. modo incógnito en Safari iOS), evitar dejar la UI congelada.
    const safetyTimer = setTimeout(() => {
      setUser((prev) => {
        if (prev === undefined) {
          authLogger.warn('AuthContext timeout de seguridad alcanzado (10s): desbloqueando UI como usuario no autenticado');
          setIsRoleLoading(false);
          return null;
        }
        return prev;
      });
    }, 10000);

    // Comprobar si volvemos de un flujo de redirección móvil de Firebase
    if (typeof window !== 'undefined') {
      getRedirectResult(auth)
        .then(async (redirectResult) => {
          if (redirectResult?.user) {
            authLogger.step(flowId, 'redirect_result_detected', { uid: redirectResult.user.uid });
            try {
              const credential = GoogleAuthProvider.credentialFromResult(redirectResult);
              const accessToken = credential?.accessToken || null;
              if (accessToken) {
                const meta = JSON.stringify({ hasWriteScope: true, grantedAt: Date.now() });
                localStorage.setItem(`ygt_google_calendar_token_${redirectResult.user.uid}`, accessToken);
                localStorage.setItem(`ygt_google_calendar_token_meta_${redirectResult.user.uid}`, meta);
                localStorage.removeItem('ygt_google_calendar_token');
                localStorage.removeItem('ygt_google_calendar_token_meta');
                const idToken =
                  typeof redirectResult.user.getIdToken === 'function'
                    ? await redirectResult.user.getIdToken().catch(() => null)
                    : null;
                fetch('/api/calendar/events', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
                  },
                  body: JSON.stringify({
                    uid: redirectResult.user.uid,
                    action: 'two_way_sync',
                    accessToken,
                    providerEmail: redirectResult.user.email || '',
                  }),
                }).catch(() => {});
              }
            } catch (credErr) {}
          }
        })
        .catch((redirectErr) => {
          authLogger.warn('getRedirectResult notice:', redirectErr?.message || redirectErr);
        });
    }

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      clearTimeout(safetyTimer);
      authLogger.step(flowId, 'onAuthStateChanged_fired', { uid: firebaseUser?.uid || null });

      if (firebaseUser) {
        setIsRoleLoading(true);
        setUser(firebaseUser);

        try {
          const idTokenResult = await firebaseUser.getIdTokenResult();
          const hasAdminClaim = idTokenResult.claims.admin === true || idTokenResult.claims.role === 'admin';

          if (hasAdminClaim) {
            setIsAdmin(true);
            if (typeof window !== 'undefined') {
              localStorage.setItem(`is_admin_${firebaseUser.uid}`, 'true');
            }
          } else {
            const sessionRoleKey = `pr_role_checked_${firebaseUser.uid}`;
            const cachedSessionRole =
              typeof window !== 'undefined' ? sessionStorage.getItem(sessionRoleKey) : null;

            if (cachedSessionRole === 'admin' || cachedSessionRole === 'user') {
              const isRoleAdmin = cachedSessionRole === 'admin';
              setIsAdmin(isRoleAdmin);
              if (typeof window !== 'undefined') {
                if (isRoleAdmin) {
                  localStorage.setItem(`is_admin_${firebaseUser.uid}`, 'true');
                } else {
                  localStorage.removeItem(`is_admin_${firebaseUser.uid}`);
                }
              }
            } else {
              // Comprobación secundaria en Firestore solo 1 vez por sesión de navegador
              const checkFirestoreRole = async () => {
                const { doc, getDoc } = await import('firebase/firestore');
                const { db } = await import('@/lib/firebase/client');
                if (!db) return false;
                const userRef = doc(db, 'users', firebaseUser.uid);
                const docSnap = await getDoc(userRef).catch(() => null);
                return docSnap && docSnap.exists() && (docSnap.data().role === 'admin' || docSnap.data().isAdmin === true);
              };

              const isRoleAdmin = await Promise.race([
                checkFirestoreRole(),
                new Promise((resolve) => setTimeout(() => resolve(false), 4000))
              ]);

              if (typeof window !== 'undefined') {
                sessionStorage.setItem(sessionRoleKey, isRoleAdmin ? 'admin' : 'user');
              }

              if (isRoleAdmin) {
                setIsAdmin(true);
                if (typeof window !== 'undefined') {
                  localStorage.setItem(`is_admin_${firebaseUser.uid}`, 'true');
                }
              } else {
                if (typeof window !== 'undefined') {
                  localStorage.removeItem(`is_admin_${firebaseUser.uid}`);
                }
                setIsAdmin(false);
              }
            }
          }

          authLogger.end(flowId, true, { uid: firebaseUser.uid, hasAdminClaim });

          // Sincronizar perfil una sola vez por sesión para evitar invocaciones redundantes en cada recarga
          const syncKey = `pr_profile_synced_${firebaseUser.uid}`;
          const alreadySynced =
            typeof window !== 'undefined' && sessionStorage.getItem(syncKey) === '1';

          if (!alreadySynced) {
            if (typeof window !== 'undefined') {
              sessionStorage.setItem(syncKey, '1');
            }
            fetch('/api/user/profile', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTokenResult.token}`
              },
              body: JSON.stringify({
                email: firebaseUser.email,
                displayName: firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Usuario')
              })
            }).catch(() => {});
          }
        } catch (e) {
          authLogger.error('Error checking admin status:', e);
          console.error("Error checking admin status:", e);
          setIsAdmin(false);
        } finally {
          setIsRoleLoading(false);
        }
      } else {
        // Authenticated session ended: clear state completely
        setUser(null);
        setIsAdmin(false);
        setIsRoleLoading(false);
        if (typeof window !== 'undefined') {
          localStorage.removeItem('is_admin_cached');
        }
        authLogger.end(flowId, true, { uid: null });
      }
    });

    return () => {
      clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  // Secure logout function
  const logout = async () => {
    try {
      if (typeof window !== 'undefined') {
        if (user?.uid && 'serviceWorker' in navigator && auth?.currentUser) {
          try {
            const reg = await navigator.serviceWorker.getRegistration('/');
            const sub = await reg?.pushManager?.getSubscription();
            if (sub?.endpoint && typeof auth.currentUser.getIdToken === 'function') {
              const idToken = await auth.currentUser.getIdToken().catch(() => null);
              if (idToken) {
                await fetch('/api/notifications/push', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${idToken}`,
                  },
                  body: JSON.stringify({
                    action: 'unsubscribe',
                    endpoint: sub.endpoint,
                  }),
                }).catch(() => {});
              }
            }
          } catch {}
        }
        localStorage.removeItem('dev_user');
        localStorage.removeItem('is_admin_cached');
        localStorage.removeItem('ygt_google_calendar_token');
        localStorage.removeItem('ygt_google_calendar_token_meta');
        if (user?.uid) {
          localStorage.removeItem(`is_admin_${user.uid}`);
          localStorage.removeItem(`ygt_google_calendar_token_${user.uid}`);
          localStorage.removeItem(`ygt_google_calendar_token_meta_${user.uid}`);
          sessionStorage.removeItem(`pr_role_checked_${user.uid}`);
          sessionStorage.removeItem(`user_profile_cache_${user.uid}`);
          sessionStorage.removeItem(`ygt_push_synced_${user.uid}`);
        }
      }
      if (auth) {
        await signOut(auth);
      }
    } catch (e) {
      console.warn("Logout notice:", e);
    } finally {
      setUser(null);
      setIsAdmin(false);
      if (typeof window !== 'undefined') {
        const pathSegments = window.location.pathname.split('/').filter(Boolean);
        const currentLocale = ['es-ES', 'en-US', 'fr-FR'].includes(pathSegments[0]) ? pathSegments[0] : 'es-ES';
        window.location.href = `/${currentLocale}`;
      }
    }
  };

  const claimAdminRole = async (codes) => {
    if (!user) throw new Error('Debes iniciar sesión primero');
    const token = await user.getIdToken();
    const res = await fetch('/api/auth/claim-admin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ codes, uid: user.uid, email: user.email })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error al reclamar rol de administrador');
    }
    // Forzar actualización de token para obtener las nuevas claims inmediatamente
    await user.getIdToken(true);
    setIsAdmin(true);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        setIsAdmin,
        claimAdminRole,
        isLoading: user === undefined || isRoleLoading,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
