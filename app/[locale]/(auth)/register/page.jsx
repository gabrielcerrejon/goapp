"use client";

import { useState, Suspense } from 'react';
import { auth } from '@/lib/firebase/client';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { createUserProfile } from '@/services/users';
import { DEFAULT_AVATAR_ID, DEFAULT_AVATAR_URL } from '@/lib/constants/avatars';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import useI18n from '@/hooks/useI18n';
import { resolvePostLoginDestination } from '@/lib/utils/postLoginRedirect';

function RegisterForm() {
  const searchParams = useSearchParams();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState(() => (searchParams?.get ? searchParams.get('email') : '') || '');
  const [password, setPassword] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const { t, locale } = useI18n('Auth');

  const router = useRouter();

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!acceptedPrivacy) {
      return setError(t('privacy_required', 'Debes leer y aceptar la Política de Privacidad para registrarte.'));
    }
    if (!auth) return setError('Firebase Auth not configured.');
    setError(null);
    setIsLoading(true);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      // Create user profile document in Firestore con avatar gris por defecto
      await createUserProfile(userCredential.user.uid, {
        email,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        displayName: fullName,
        avatarId: DEFAULT_AVATAR_ID,
        avatarUrl: DEFAULT_AVATAR_URL,
      }, userCredential.user);

      const dest = resolvePostLoginDestination(searchParams, locale, '/account');
      router.push(dest);
    } catch (err) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="text-center space-y-0.5">
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          {t('create_account_title', 'Crear una Cuenta')}
        </h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {t('create_account_subtitle', 'Únete para gestionar tus pedidos y direcciones')}
        </p>
      </div>
      
      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 px-3 py-2 rounded-xl text-xs text-center">
          {error}
        </div>
      )}

      <form className="mt-4 space-y-3" onSubmit={handleRegister}>
        <div className="space-y-2.5">
          <div className="flex gap-2.5">
            <div className="flex-1">
              <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 dark:text-neutral-300 mb-1">
                {t('first_name_label', 'Nombre')}
              </label>
              <input
                type="text"
                required
                className="appearance-none relative block w-full px-3.5 py-2.5 text-xs sm:text-sm border border-neutral-300 dark:border-white/15 rounded-xl bg-white dark:bg-[#090D16] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-cyan-400 focus:border-neutral-950 dark:focus:border-cyan-400 transition-colors"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 dark:text-neutral-300 mb-1">
                {t('last_name_label', 'Apellidos')}
              </label>
              <input
                type="text"
                required
                className="appearance-none relative block w-full px-3.5 py-2.5 text-xs sm:text-sm border border-neutral-300 dark:border-white/15 rounded-xl bg-white dark:bg-[#090D16] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-cyan-400 focus:border-neutral-950 dark:focus:border-cyan-400 transition-colors"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 dark:text-neutral-300 mb-1">
              {t('email_label', 'Correo electrónico')}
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
              {t('password_label', 'Contraseña')}
            </label>
            <input
              type="password"
              required
              minLength={6}
              className="appearance-none relative block w-full px-3.5 py-2.5 text-xs sm:text-sm border border-neutral-300 dark:border-white/15 rounded-xl bg-white dark:bg-[#090D16] text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-950 dark:focus:ring-cyan-400 focus:border-neutral-950 dark:focus:border-cyan-400 transition-colors"
              placeholder={t('password_placeholder', 'Mínimo 6 caracteres')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-start gap-2 pt-0.5">
          <input
            id="register-privacy-consent"
            name="register-privacy-consent"
            type="checkbox"
            required
            checked={acceptedPrivacy}
            onChange={(e) => setAcceptedPrivacy(e.target.checked)}
            className="h-3.5 w-3.5 mt-0.5 rounded border-neutral-300 dark:border-neutral-600 dark:bg-neutral-900 accent-cyan-500 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
          />
          <label htmlFor="register-privacy-consent" className="text-[11px] text-neutral-500 dark:text-neutral-300 leading-snug cursor-pointer select-none">
            {t('privacy_checkbox_text', 'He leído y acepto la')}{' '}
            <Link href={`/${locale}/privacy`} target="_blank" className="font-semibold text-neutral-900 dark:text-white underline hover:text-neutral-700 dark:hover:text-cyan-300">
              {t('privacy_policy_link', 'Política de Privacidad')}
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
            {isLoading ? t('sending', 'Creando cuenta...') : t('create_account_btn', 'Crear Cuenta')}
          </button>
        </div>
      </form>
      
      <div className="mt-3.5 text-center text-xs">
        <Link 
          href={(() => {
            const redirectParam = searchParams?.get ? searchParams.get('redirect') : null;
            return redirectParam 
              ? `/${locale}/login?redirect=${encodeURIComponent(redirectParam)}` 
              : `/${locale}/login`;
          })()} 
          className="font-mono text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-cyan-400 transition-colors uppercase"
        >
          {t('already_have_account', '¿Ya tienes cuenta?')}{' '}{t('sign_in', 'Inicia sesión')}
        </Link>
      </div>
    </>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="py-8 text-center text-xs text-neutral-400">...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
