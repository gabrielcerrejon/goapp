"use client";

import Link from 'next/link';
import useStoreConfig from '@/hooks/useStoreConfig';
import useI18n from '@/hooks/useI18n';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import LoadingState from '@/components/shared/LoadingState';

import PuroResetLogo from '@/components/brand/PuroResetLogo';

export default function CheckoutLayout({ children }) {
  const storeConfig = useStoreConfig();
  const { locale } = useI18n();
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') return;
    if (!isLoading && !user) {
      router.push(`/${locale}/login?redirect=checkout`);
    }
  }, [user, isLoading, router, locale]);

  if (!user && process.env.NODE_ENV !== 'development' && (isLoading || !user)) return <LoadingState />;

  return (
    <div className="w-full min-h-screen bg-gray-50 dark:bg-[#0A0E17] flex flex-col transition-colors">
      <header className="w-full bg-white dark:bg-[#0A1128] border-b border-gray-200 dark:border-white/10 py-4 px-4 sm:px-6 lg:px-8 flex justify-between items-center shadow-xs">
        <Link href={`/${locale}`} suppressHydrationWarning className="flex items-center hover:opacity-90 transition-opacity">
          <PuroResetLogo size="md" className="h-7 sm:h-8 w-auto" />
        </Link>
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-sm border border-emerald-200 dark:border-emerald-800">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>SSL 256-BIT // STRIPE VERIFIED</span>
          </div>
          <Link href={`/${locale}/cart`} className="text-xs sm:text-sm font-medium text-gray-500 hover:text-[#FF5E00] dark:text-gray-400 dark:hover:text-[#FF5E00] flex items-center gap-1 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {locale === 'es-ES' ? 'Volver al carrito' : locale === 'fr-FR' ? 'Retour au panier' : 'Back to cart'}
          </Link>
        </div>
      </header>
      <main className="flex-1 w-full">
        {children}
      </main>
    </div>
  );
}

