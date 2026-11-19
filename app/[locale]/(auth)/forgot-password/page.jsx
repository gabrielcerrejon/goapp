"use client";

import { useState, Suspense } from 'react';
import { auth } from '@/lib/firebase/client';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import useI18n from '@/hooks/useI18n';

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(() => (searchParams?.get ? searchParams.get('email') : '') || '');
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { t, locale } = useI18n('Auth');

  const handleReset = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setIsLoading(true);
    
    try {
      await sendPasswordResetEmail(auth, email);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div>
        <h2 className="text-center text-2xl font-extrabold text-gray-900 dark:text-neutral-100">
          {t('reset_password_title', 'Restablecer contraseña')}
        </h2>
        <p className="mt-1 text-center text-xs text-gray-600 dark:text-neutral-400">
          {t('reset_password_desc', "Introduce tu correo electrónico y te enviaremos un enlace para restablecer tu contraseña.")}
        </p>
      </div>
      
      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 px-3 py-2 rounded-xl text-xs text-center">
          {error}
        </div>
      )}

      {success ? (
        <div className="bg-green-50 dark:bg-emerald-950/40 border border-green-200 dark:border-emerald-900/50 text-green-700 dark:text-emerald-300 px-4 py-4 rounded-xl text-xs text-center">
          <p className="mb-3">
            {t('reset_password_success', 'Revisa tu bandeja de entrada para restablecer tu contraseña. Si no aparece en unos minutos, comprueba la carpeta de spam.')}
          </p>
          <Link href={`/${locale}/login`} className="text-black dark:text-white font-semibold hover:underline">
            {t('back_to_login', 'Volver a iniciar sesión')}
          </Link>
        </div>
      ) : (
        <form className="mt-4 space-y-4" onSubmit={handleReset}>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-neutral-300 mb-1">
                {t('email_label', 'Correo electrónico')}
              </label>
              <input
                type="email"
                required
                className="appearance-none relative block w-full px-3 py-2 text-xs sm:text-sm border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white focus:border-neutral-900 dark:focus:border-white transition-colors"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="group relative w-full flex justify-center py-2.5 px-4 text-xs sm:text-sm font-bold rounded-xl text-white bg-neutral-900 hover:bg-black dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-black dark:focus:ring-white disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xs cursor-pointer active:scale-99"
            >
              {isLoading ? t('sending', 'Enviando...') : t('send_reset_link', 'Enviar enlace de recuperación')}
            </button>
          </div>
        </form>
      )}
      
      <div className="mt-4 text-center text-xs">
        <Link href={`/${locale}/login`} className="font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors">
          {t('back_to_login', 'Volver a iniciar sesión')}
        </Link>
      </div>
    </>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="py-8 text-center text-xs text-neutral-400">...</div>}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
