"use client";

import { useState, useEffect } from 'react';
import { auth } from '@/lib/firebase/client';
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { createUserProfile } from '@/services/users';
import { DEFAULT_AVATAR_ID, DEFAULT_AVATAR_URL } from '@/lib/constants/avatars';
import { authLogger } from '@/lib/utils/authLogger';
import { detectInAppBrowser, getInAppBrowserNotice } from '@/lib/utils/inAppBrowser';
import { resolvePostLoginDestination } from '@/lib/utils/postLoginRedirect';
import { isDevMode } from '@/lib/dev/isDevMode';
import { DEV_USERS } from '@/lib/dev/adapter';

const AUTH_TIMEOUT_MS = 15000; // 15 segundos para evitar bloqueos indefinidos en móviles

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [inAppNotice, setInAppNotice] = useState(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();

  // Detección de navegadores integrados (Instagram, TikTok, Facebook, etc.)
  useEffect(() => {
    const { isInApp, appName } = detectInAppBrowser();
    if (isInApp) {
      setInAppNotice(getInAppBrowserNotice(locale, appName));
    }
  }, [locale]);

  const getDestination = () => {
    return resolvePostLoginDestination(searchParams, locale, '/account');
  };

  const resolveLoginError = async (err, enteredEmail, currentLocale = 'es-ES') => {
    const code = err?.code || '';
    const cleanEmail = (enteredEmail || '').trim().toLowerCase();

    // 1. Timeout excedido (15 segundos)
    if (code === 'auth/timeout' || err?.message === 'AUTH_TIMEOUT') {
      if (currentLocale === 'fr-FR') {
        return {
          type: 'timeout',
          title: "Délai d'attente dépassé",
          message: "La connexion a pris plus de temps que prévu. Veuillez vérifier votre connexion ou réessayer.",
          actionText: "Réessayer",
          isRetryAction: true,
        };
      }
      if (currentLocale === 'en-US') {
        return {
          type: 'timeout',
          title: "Sign in timed out",
          message: "Sign in took longer than expected. Please check your connection or try again.",
          actionText: "Try again",
          isRetryAction: true,
        };
      }
      return {
        type: 'timeout',
        title: "Tiempo de espera agotado",
        message: "El inicio de sesión ha tardado más de lo esperado. Por favor, comprueba tu conexión o vuelve a intentarlo.",
        actionText: "Reintentar",
        isRetryAction: true,
      };
    }

    // 2. Ventana emergente bloqueada por el navegador móvil
    if (code === 'auth/popup-blocked') {
      if (currentLocale === 'fr-FR') {
        return {
          type: 'popup-blocked',
          title: "Fenêtre contextuelle bloquée",
          message: "Votre navigateur a bloqué la fenêtre de connexion Google. Veuillez autoriser les fenêtres contextuelles et réessayer.",
          actionText: "Réessayer avec Google",
          isRetryAction: true,
          isGoogleAction: true,
        };
      }
      if (currentLocale === 'en-US') {
        return {
          type: 'popup-blocked',
          title: "Popup blocked",
          message: "Your browser blocked the Google sign-in window. Please allow popups for this site and try again.",
          actionText: "Try again with Google",
          isRetryAction: true,
          isGoogleAction: true,
        };
      }
      return {
        type: 'popup-blocked',
        title: "Ventana emergente bloqueada",
        message: "Tu navegador ha bloqueado la ventana emergente de Google. Por favor, permite las ventanas emergentes o pulsa Reintentar.",
        actionText: "Reintentar con Google",
        isRetryAction: true,
        isGoogleAction: true,
      };
    }

    // 3. Ventana cerrada por el usuario o cancelada
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      if (currentLocale === 'fr-FR') {
        return {
          type: 'popup-closed',
          title: "Connexion Google annulée",
          message: "La fenêtre de connexion a été fermée avant la fin du processus.",
          actionText: "Réessayer avec Google",
          isRetryAction: true,
          isGoogleAction: true,
        };
      }
      if (currentLocale === 'en-US') {
        return {
          type: 'popup-closed',
          title: "Google sign-in cancelled",
          message: "The Google window was closed before finishing the sign-in.",
          actionText: "Try again with Google",
          isRetryAction: true,
          isGoogleAction: true,
        };
      }
      return {
        type: 'popup-closed',
        title: "Acceso con Google cancelado",
        message: "Se ha cerrado la ventana de Google antes de finalizar la conexión.",
        actionText: "Reintentar con Google",
        isRetryAction: true,
        isGoogleAction: true,
      };
    }

    // 4. Fallo de red / desconexión
    if (code === 'auth/network-request-failed') {
      if (currentLocale === 'fr-FR') {
        return {
          type: 'network-error',
          title: "Erreur de connexion",
          message: "Impossible de contacter le serveur d'authentification. Vérifiez votre connexion Internet.",
          actionText: "Réessayer",
          isRetryAction: true,
        };
      }
      if (currentLocale === 'en-US') {
        return {
          type: 'network-error',
          title: "Network error",
          message: "Could not reach the authentication servers. Please check your internet connection.",
          actionText: "Try again",
          isRetryAction: true,
        };
      }
      return {
        type: 'network-error',
        title: "Fallo de conexión",
        message: "No se pudo contactar con los servidores de autenticación. Comprueba tu conexión a internet.",
        actionText: "Reintentar",
        isRetryAction: true,
      };
    }

    // 5. Credenciales incorrectas o usuario no encontrado
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password'
    ) {
      if (cleanEmail && cleanEmail.includes('@')) {
        try {
          const res = await fetch('/api/auth/check-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: cleanEmail }),
          });

          if (res.ok) {
            const data = await res.json();

            // No tiene cuenta registrada
            if (data.exists === false) {
              return {
                type: 'no-account',
                title: currentLocale === 'es-ES' ? 'No encontramos tu cuenta' : currentLocale === 'fr-FR' ? 'Compte introuvable' : 'Account not found',
                message: currentLocale === 'es-ES' ? `No existe ninguna cuenta asociada a "${cleanEmail}".` : currentLocale === 'fr-FR' ? `Aucun compte n'est associé à "${cleanEmail}".` : `No account found for "${cleanEmail}".`,
                actionText: currentLocale === 'es-ES' ? 'Crear una cuenta nueva' : currentLocale === 'fr-FR' ? 'Créer un nouveau compte' : 'Create an account',
                actionHref: `/register?email=${encodeURIComponent(cleanEmail)}`,
              };
            }

            // Registrado exclusivamente con Google
            if (data.hasGoogle && !data.hasPassword) {
              return {
                type: 'google-only',
                title: currentLocale === 'es-ES' ? 'Cuenta vinculada a Google' : currentLocale === 'fr-FR' ? 'Compte lié à Google' : 'Google-linked account',
                message: currentLocale === 'es-ES' ? 'Esta cuenta se creó usando Google y no tiene contraseña por correo.' : currentLocale === 'fr-FR' ? 'Ce compte a été créé avec Google et ne possède pas de mot de passe par email.' : 'This account was created with Google and has no email password.',
                actionText: currentLocale === 'es-ES' ? 'Continuar con Google' : currentLocale === 'fr-FR' ? 'Continuer avec Google' : 'Continue with Google',
                isGoogleAction: true,
              };
            }

            // Cuenta existe con contraseña -> Contraseña incorrecta
            if (data.hasPassword) {
              return {
                type: 'wrong-password',
                title: currentLocale === 'es-ES' ? 'Contraseña incorrecta' : currentLocale === 'fr-FR' ? 'Mot de passe incorrect' : 'Incorrect password',
                message: currentLocale === 'es-ES' ? 'La contraseña que has introducido no coincide con tu cuenta.' : currentLocale === 'fr-FR' ? 'Le mot de passe saisi ne correspond pas à votre compte.' : 'The password entered does not match your account.',
                actionText: currentLocale === 'es-ES' ? '¿Has olvidado tu contraseña? Restablécela aquí' : currentLocale === 'fr-FR' ? 'Mot de passe oublié ? Réinitialisez-le' : 'Forgot your password? Reset it here',
                actionHref: `/forgot-password?email=${encodeURIComponent(cleanEmail)}`,
              };
            }
          }
        } catch (checkErr) {
          authLogger.warn('[Login] Error comprobando tipo de cuenta:', checkErr);
        }
      }

      return {
        type: 'invalid-credential',
        title: currentLocale === 'es-ES' ? 'Credenciales incorrectas' : currentLocale === 'fr-FR' ? 'Identifiants incorrects' : 'Invalid credentials',
        message: currentLocale === 'es-ES' ? 'El correo electrónico o la contraseña son incorrectos.' : currentLocale === 'fr-FR' ? 'L\'adresse email ou le mot de passe est incorrect.' : 'The email address or password is incorrect.',
        actionText: currentLocale === 'es-ES' ? '¿No tienes cuenta todavía? Regístrate aquí' : currentLocale === 'fr-FR' ? 'Pas encore de compte ? Inscrivez-vous' : "Don't have an account? Sign up here",
        actionHref: `/register?email=${encodeURIComponent(cleanEmail)}`,
      };
    }

    if (code === 'auth/too-many-requests') {
      return {
        type: 'too-many-requests',
        title: currentLocale === 'es-ES' ? 'Acceso pausado por seguridad' : currentLocale === 'fr-FR' ? 'Accès suspendu par sécurité' : 'Access paused for security',
        message: currentLocale === 'es-ES' ? 'Has realizado demasiados intentos fallidos. Por seguridad, la cuenta se ha bloqueado unos minutos.' : currentLocale === 'fr-FR' ? 'Trop de tentatives infructueuses. Par sécurité, votre compte est temporairement bloqué.' : 'Too many unsuccessful attempts. For security, access has been temporarily locked.',
        actionText: currentLocale === 'es-ES' ? 'Restablecer contraseña ahora' : currentLocale === 'fr-FR' ? 'Réinitialiser le mot de passe' : 'Reset password now',
        actionHref: `/forgot-password?email=${encodeURIComponent(cleanEmail)}`,
      };
    }

    if (code === 'auth/invalid-email') {
      return {
        type: 'invalid-email',
        title: currentLocale === 'es-ES' ? 'Correo no válido' : currentLocale === 'fr-FR' ? 'Email invalide' : 'Invalid email',
        message: currentLocale === 'es-ES' ? 'El formato del correo electrónico introducido no parece correcto.' : currentLocale === 'fr-FR' ? 'Le format de l\'adresse email semble incorrect.' : 'The email address format appears invalid.',
      };
    }

    if (code === 'auth/user-disabled') {
      return {
        type: 'user-disabled',
        title: currentLocale === 'es-ES' ? 'Cuenta inhabilitada' : currentLocale === 'fr-FR' ? 'Compte désactivé' : 'Account disabled',
        message: currentLocale === 'es-ES' ? 'Esta cuenta ha sido desactivada por un administrador.' : currentLocale === 'fr-FR' ? 'Ce compte a été désactivé par un administrateur.' : 'This account has been disabled by an administrator.',
      };
    }

    if (code === 'auth/account-exists-with-different-credential') {
      return {
        type: 'different-credential',
        title: currentLocale === 'es-ES' ? 'Método de acceso diferente' : currentLocale === 'fr-FR' ? 'Autre méthode de connexion' : 'Different sign-in method',
        message: currentLocale === 'es-ES' ? 'Ya existe una cuenta con este correo asociada a otro proveedor.' : currentLocale === 'fr-FR' ? 'Un compte avec cette adresse email existe déjà via un autre fournisseur.' : 'An account with this email already exists using another provider.',
      };
    }

    if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') {
      return {
        type: 'firebase-config',
        title: currentLocale === 'es-ES'
          ? 'Firebase Auth no habilitado en el proyecto'
          : currentLocale === 'fr-FR'
          ? 'Firebase Auth non activé sur le projet'
          : 'Firebase Auth not enabled on project',
        message: currentLocale === 'es-ES'
          ? 'Activa Authentication (Email/Contraseña y Google) en Firebase Console para este proyecto antes de iniciar sesión.'
          : currentLocale === 'fr-FR'
          ? 'Activez Authentication (Email/Mot de passe et Google) dans Firebase Console pour ce projet.'
          : 'Enable Authentication (Email/Password and Google) in Firebase Console for this project before signing in.',
      };
    }

    if (code === 'auth/unauthorized-domain') {
      return {
        type: 'unauthorized-domain',
        title: currentLocale === 'es-ES'
          ? 'Dominio no autorizado en Firebase'
          : currentLocale === 'fr-FR'
          ? 'Domaine non autorisé dans Firebase'
          : 'Unauthorized domain in Firebase',
        message: currentLocale === 'es-ES'
          ? 'Añade este dominio (por ejemplo localhost) en Firebase Console → Authentication → Settings → Authorized domains.'
          : currentLocale === 'fr-FR'
          ? 'Ajoutez ce domaine dans Firebase Console → Authentication → Settings → Authorized domains.'
          : 'Add this domain (e.g. localhost) under Firebase Console → Authentication → Settings → Authorized domains.',
      };
    }

    // Fallback genérico sin exponer detalles técnicos ni stack traces
    return {
      type: 'generic',
      title: currentLocale === 'es-ES' ? 'No se pudo iniciar sesión' : currentLocale === 'fr-FR' ? 'Connexion impossible' : 'Sign in failed',
      message: currentLocale === 'es-ES' ? 'Ha ocurrido un problema al verificar tus credenciales. Por favor, inténtalo de nuevo.' : currentLocale === 'fr-FR' ? 'Un problème est survenu lors de la vérification de vos identifiants. Veuillez réessayer.' : 'A problem occurred while verifying your credentials. Please try again.',
      actionText: currentLocale === 'es-ES' ? 'Reintentar' : currentLocale === 'fr-FR' ? 'Réessayer' : 'Try again',
      isRetryAction: true,
    };
  };

  const handleLogin = async (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!acceptedPrivacy) {
      return setError({
        type: 'validation',
        title: locale === 'es-ES' ? 'Política de Privacidad requerida' : locale === 'fr-FR' ? 'Politique de confidentialité requise' : 'Privacy Policy required',
        message: locale === 'es-ES' ? 'Debes leer y aceptar la Política de Privacidad para iniciar sesión.' : locale === 'fr-FR' ? 'Vous devez lire et accepter la politique de confidentialité pour vous connecter.' : 'You must agree to the Privacy Policy to sign in.'
      });
    }
    if (!auth) {
      if (isDevMode()) {
        setIsLoading(true);
        if (typeof window !== 'undefined') {
          localStorage.setItem('dev_user', JSON.stringify(DEV_USERS.user1));
          window.dispatchEvent(new Event('dev-auth-changed'));
        }
        router.push(getDestination());
        return;
      }
      return setError({
        type: 'config',
        title: locale === 'es-ES' ? 'Error de configuración' : locale === 'fr-FR' ? 'Erreur de configuration' : 'Configuration error',
        message: locale === 'es-ES' ? 'Firebase Auth no está configurado.' : locale === 'fr-FR' ? 'Firebase Auth n\'est pas configuré.' : 'Firebase Auth is not configured.'
      });
    }

    setError(null);
    setIsLoading(true);

    const flowId = authLogger.start('EmailPasswordLogin', { email });
    let timeoutTimer = null;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutTimer = setTimeout(() => {
        authLogger.warn(`[EmailPasswordLogin] Timeout de ${AUTH_TIMEOUT_MS}ms alcanzado`);
        const err = new Error('AUTH_TIMEOUT');
        err.code = 'auth/timeout';
        reject(err);
      }, AUTH_TIMEOUT_MS);
    });

    try {
      authLogger.step(flowId, 'sending_credentials');
      const result = await Promise.race([
        signInWithEmailAndPassword(auth, email, password),
        timeoutPromise
      ]);
      clearTimeout(timeoutTimer);
      authLogger.step(flowId, 'credentials_verified', { uid: result?.user?.uid });

      // Creación/verificación asíncrona de perfil sin bloquear navegación en caso de cold start
      Promise.race([
        createUserProfile(result.user.uid, {
          email: result.user.email,
          displayName: result.user.displayName || (result.user.email ? result.user.email.split('@')[0] : 'Usuario')
        }, result.user),
        new Promise((resolve) => setTimeout(resolve, 2500))
      ]).catch((profileErr) => {
        authLogger.warn('Async user profile creation notice:', profileErr?.message || profileErr);
      });

      // Si el usuario es administrador, dirigir directamente a /admin
      try {
        const tokenResult = await result.user.getIdTokenResult();
        const hasAdminClaim = tokenResult?.claims?.admin === true || tokenResult?.claims?.role === 'admin';
        if (hasAdminClaim) {
          if (typeof window !== 'undefined') {
            localStorage.setItem(`is_admin_${result.user.uid}`, 'true');
          }
          authLogger.end(flowId, true, { admin: true, redirect: `/${locale}/admin` });
          router.push(`/${locale}/admin`);
          return;
        }
      } catch (claimErr) {
        authLogger.warn('Claim verification notice:', claimErr?.message || claimErr);
      }

      const dest = getDestination();
      authLogger.end(flowId, true, { admin: false, redirect: dest });
      router.push(dest);
    } catch (err) {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      authLogger.end(flowId, false, { errorCode: err?.code, message: err?.message });
      // En caso de fallo o timeout, asegurar estado limpio no autenticado
      try {
        if (auth?.currentUser) await signOut(auth);
      } catch (signOutErr) {}
      const customError = await resolveLoginError(err, email, locale);
      customError.retryType = 'email';
      customError.onRetry = () => handleLogin();
      setError(customError);
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!acceptedPrivacy) {
      return setError({
        type: 'validation',
        title: locale === 'es-ES' ? 'Política de Privacidad requerida' : locale === 'fr-FR' ? 'Politique de confidentialité requise' : 'Privacy Policy required',
        message: locale === 'es-ES' ? 'Debes marcar la casilla para leer y aceptar la Política de Privacidad antes de continuar con Google.' : locale === 'fr-FR' ? 'Vous devez cocher la case pour lire et accepter la politique de confidentialité avant de continuer avec Google.' : 'You must check the box to read and accept the Privacy Policy before continuing with Google.'
      });
    }
    if (!auth || isDevMode()) {
      // Modo local / Dev: Login transparente con usuario Carlos Martínez e importación automática de Google Calendar
      setIsLoading(true);
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem('dev_user', JSON.stringify(DEV_USERS.user1));
          localStorage.setItem(`is_admin_${DEV_USERS.user1.uid}`, 'true');
          window.dispatchEvent(new Event('dev-auth-changed'));
        }
        await fetch('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: DEV_USERS.user1.uid, accessToken: null })
        }).catch(() => {});
        router.push(getDestination());
        return;
      } catch (devErr) {
        setIsLoading(false);
        router.push(getDestination());
        return;
      }
    }

    setError(null);
    setIsLoading(true);

    const flowId = authLogger.start('GoogleSignIn', { locale });
    const provider = new GoogleAuthProvider();

    // Requisito crítico: Permisos de lectura y escritura para sincronizar y crear entregas en Google Calendar
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
    provider.addScope('https://www.googleapis.com/auth/calendar.readonly');

    // Requisito: forzar el selector de cuentas e incluir permisos concedidos
    provider.setCustomParameters({
      prompt: 'select_account',
      include_granted_scopes: 'true',
    });

    let timeoutTimer = null;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutTimer = setTimeout(() => {
        authLogger.warn(`[GoogleSignIn] Timeout de ${AUTH_TIMEOUT_MS}ms alcanzado en dispositivo móvil o web`);
        const err = new Error('AUTH_TIMEOUT');
        err.code = 'auth/timeout';
        reject(err);
      }, AUTH_TIMEOUT_MS);
    });

    try {
      authLogger.step(flowId, 'popup_opened');
      const result = await Promise.race([
        signInWithPopup(auth, provider),
        timeoutPromise
      ]);
      clearTimeout(timeoutTimer);
      authLogger.step(flowId, 'popup_resolved', { uid: result?.user?.uid });

      if (result?.user) {
        // Extraer credencial y access token de Google para sincronizar Google Calendar
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const accessToken = credential?.accessToken || null;

        if (accessToken && typeof window !== 'undefined') {
          try {
            const meta = JSON.stringify({ hasWriteScope: true, grantedAt: Date.now() });
            localStorage.setItem(`ygt_google_calendar_token_${result.user.uid}`, accessToken);
            localStorage.setItem(`ygt_google_calendar_token_meta_${result.user.uid}`, meta);
            localStorage.removeItem('ygt_google_calendar_token');
            localStorage.removeItem('ygt_google_calendar_token_meta');
          } catch (storageErr) {}
        }

        // Sincronización e importación automática de tareas de Google Calendar (persistiendo token cifrado por usuario)
        Promise.resolve()
          .then(async () => {
            const idToken =
              typeof result.user.getIdToken === 'function'
                ? await result.user.getIdToken().catch(() => null)
                : null;
            if (!idToken && !accessToken) return;
            await fetch('/api/calendar/events', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
              },
              body: JSON.stringify({
                uid: result.user.uid,
                action: 'two_way_sync',
                accessToken,
                providerEmail: result.user.email || '',
              }),
            });
          })
          .catch((calendarErr) => {
            console.warn('[GoogleSignIn] Aviso en auto-importación de Google Calendar:', calendarErr);
          });

        // Ejecución defensiva no bloqueante de creación de perfil para esquivar cold starts en Vercel
        Promise.race([
          createUserProfile(result.user.uid, {
            email: result.user.email,
            displayName: result.user.displayName || '',
            firstName: result.user.displayName?.split(' ')[0] || '',
            lastName: result.user.displayName?.split(' ').slice(1).join(' ') || '',
            avatarId: DEFAULT_AVATAR_ID,
            avatarUrl: DEFAULT_AVATAR_URL,
          }, result.user),
          new Promise((resolve) => setTimeout(resolve, 2500))
        ]).catch((profileErr) => {
          authLogger.warn('Async user profile creation notice:', profileErr?.message || profileErr);
        });

        // Comprobación de rol de administrador
        try {
          const tokenResult = await result.user.getIdTokenResult();
          const hasAdminClaim = tokenResult?.claims?.admin === true || tokenResult?.claims?.role === 'admin';
          if (hasAdminClaim) {
            if (typeof window !== 'undefined') {
              localStorage.setItem(`is_admin_${result.user.uid}`, 'true');
            }
            authLogger.end(flowId, true, { admin: true, redirect: `/${locale}/admin` });
            router.push(`/${locale}/admin`);
            return;
          }
        } catch (claimErr) {
          authLogger.warn('Claim verification notice:', claimErr?.message || claimErr);
        }

        const dest = getDestination();
        authLogger.end(flowId, true, { admin: false, redirect: dest });
        router.push(dest);
      }
    } catch (err) {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      authLogger.end(flowId, false, { errorCode: err?.code, message: err?.message });
      // En caso de fallo o timeout, asegurar que la sesión no queda colgada
      try {
        if (auth?.currentUser) await signOut(auth);
      } catch (signOutErr) {}
      const customError = await resolveLoginError(err, email, locale);
      customError.retryType = 'google';
      customError.onRetry = () => handleGoogleLogin();
      setError(customError);
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="text-center space-y-0.5">
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          {locale === 'es-ES' ? 'Iniciar Sesión' : locale === 'fr-FR' ? 'Connexion' : 'Sign in'}
        </h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {locale === 'es-ES' ? 'Accede a tu área personal y tablero de facetas' : locale === 'fr-FR' ? 'Accédez à votre espace personnel et tableau de facettes' : 'Access your personal area and facets dashboard'}
        </p>
      </div>

      {/* Alerta para navegadores integrados de aplicaciones móviles (Instagram, TikTok, Facebook) */}
      {inAppNotice && (
        <div className="bg-cyan-50/80 dark:bg-cyan-950/35 border border-cyan-200/90 dark:border-cyan-500/30 p-3 rounded-xl text-xs space-y-1 text-neutral-900 dark:text-cyan-100 shadow-2xs">
          <p className="font-bold flex items-center gap-1.5 text-cyan-800 dark:text-cyan-300">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 shrink-0 animate-pulse" />
            {inAppNotice.title}
          </p>
          <p className="text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-300">
            {inAppNotice.message}
          </p>
        </div>
      )}

      {error && (
        <div className="bg-red-50/90 dark:bg-red-950/40 border border-red-200/90 dark:border-red-900/60 text-red-700 dark:text-red-300 p-3 rounded-xl text-xs space-y-1.5 shadow-2xs">
          {error.title && (
            <p className="font-bold flex items-center gap-1.5 text-red-800 dark:text-red-200">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 animate-pulse" />
              {error.title}
            </p>
          )}
          <p className="leading-relaxed text-neutral-700 dark:text-neutral-300">
            {error.message || (typeof error === 'string' ? error : '')}
          </p>
          {error.actionText && (
            <div className="pt-1.5 border-t border-red-200/60 dark:border-red-900/40 mt-1">
              {error.isGoogleAction ? (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="inline-flex items-center gap-1.5 font-bold text-neutral-900 dark:text-white bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors shadow-2xs cursor-pointer active:scale-98"
                >
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>{error.actionText}</span>
                </button>
              ) : error.isRetryAction ? (
                <button
                  type="button"
                  onClick={error.onRetry || (error.retryType === 'email' ? handleLogin : handleGoogleLogin)}
                  className="inline-flex items-center gap-1.5 font-bold text-neutral-900 dark:text-white bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors shadow-2xs cursor-pointer active:scale-98"
                >
                  <svg className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <span>{error.actionText}</span>
                </button>
              ) : (
                <Link
                  href={error.actionHref || '/register'}
                  className="font-bold underline text-red-800 dark:text-red-200 hover:text-red-950 dark:hover:white transition-colors"
                >
                  {error.actionText} →
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      <form className="mt-4 space-y-3" onSubmit={handleLogin}>
        <div className="space-y-2.5">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {locale === 'es-ES' ? 'Correo electrónico' : locale === 'fr-FR' ? 'Adresse email' : 'Email address'}
            </label>
            <input
              type="email"
              required
              className="appearance-none relative block w-full px-3.5 py-2.5 text-xs sm:text-sm border border-neutral-300 dark:border-white/15 rounded-xl bg-white dark:bg-[#090D16] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-cyan-400 focus:border-neutral-950 dark:focus:border-cyan-400 transition-colors"
              placeholder="tu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 dark:text-neutral-300 mb-1">
              {locale === 'es-ES' ? 'Contraseña' : locale === 'fr-FR' ? 'Mot de passe' : 'Password'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                className="appearance-none relative block w-full px-3.5 py-2.5 pr-10 text-xs sm:text-sm border border-neutral-300 dark:border-white/15 rounded-xl bg-white dark:bg-[#090D16] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-cyan-400 focus:border-neutral-950 dark:focus:border-cyan-400 transition-colors"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 focus:outline-none transition-colors"
                aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
              >
                {showPassword ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end">
          <Link href="/forgot-password" className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-cyan-400 transition-colors">
            {locale === 'es-ES' ? '¿Has olvidado tu contraseña?' : locale === 'fr-FR' ? 'Mot de passe oublié ?' : 'Forgot your password?'}
          </Link>
        </div>

        <div className="flex items-start gap-2 pt-0.5">
          <input
            id="privacy-consent-login"
            name="privacy-consent-login"
            type="checkbox"
            required
            checked={acceptedPrivacy}
            onChange={(e) => setAcceptedPrivacy(e.target.checked)}
            className="h-3.5 w-3.5 mt-0.5 rounded border-neutral-300 dark:border-neutral-600 dark:bg-neutral-900 accent-cyan-500 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
          />
          <label htmlFor="privacy-consent-login" className="text-[11px] text-neutral-500 dark:text-neutral-300 leading-snug cursor-pointer select-none">
            {locale === 'es-ES' ? 'He leído y acepto la ' : locale === 'fr-FR' ? 'J\'ai lu et j\'accepte la ' : 'I agree to the '}
            <Link href="/privacy" target="_blank" className="font-semibold text-neutral-900 dark:text-white underline hover:text-neutral-700 dark:hover:text-cyan-300">
              {locale === 'es-ES' ? 'Política de Privacidad' : locale === 'fr-FR' ? 'Politique de Confidentialité' : 'Privacy Policy'}
            </Link>
            .
          </label>
        </div>

        <div>
          <button
            type="submit"
            disabled={isLoading || !acceptedPrivacy}
            className="group relative w-full flex justify-center py-3 px-4 text-xs sm:text-sm font-heading font-bold uppercase tracking-wider rounded-full text-white bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-cyan-500 disabled:opacity-45 disabled:cursor-not-allowed transition-all shadow-sm cursor-pointer active:scale-99"
          >
            {isLoading 
              ? (locale === 'es-ES' ? 'Iniciando sesión...' : locale === 'fr-FR' ? 'Connexion en cours...' : 'Signing in...') 
              : (locale === 'es-ES' ? 'Iniciar Sesión' : locale === 'fr-FR' ? 'Connexion' : 'Sign in')}
          </button>
        </div>
      </form>

      <div className="mt-3.5">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-neutral-200 dark:border-white/10"></div>
          </div>
          <div className="relative flex justify-center text-[10px]">
            <span className="px-2.5 bg-white dark:bg-[#10141F] text-neutral-500 dark:text-neutral-400 font-bold uppercase tracking-wider">
              {locale === 'es-ES' ? 'o continúa con' : locale === 'fr-FR' ? 'ou continuer avec' : 'or continue with'}
            </span>
          </div>
        </div>

        <div className="mt-2.5">
          <button
            onClick={handleGoogleLogin}
            disabled={isLoading}
            type="button"
            className="w-full flex items-center justify-center gap-2.5 py-2 px-4 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xs bg-white dark:bg-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-700/60 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Google</span>
          </button>
        </div>
      </div>

      <div className="mt-3.5 text-center text-xs">
        <Link 
          href={(() => {
            const redirectParam = searchParams?.get ? searchParams.get('redirect') : null;
            return redirectParam 
              ? `/${locale}/register?redirect=${encodeURIComponent(redirectParam)}` 
              : `/${locale}/register`;
          })()} 
          className="font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
        >
          {locale === 'es-ES' ? '¿No tienes cuenta? Crea una aquí' : locale === 'fr-FR' ? 'Pas de compte ? Inscrivez-vous' : "Don't have an account? Sign up"}
        </Link>
      </div>
    </>
  );
}
