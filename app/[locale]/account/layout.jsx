"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect } from 'react';
import LoadingState from '@/components/shared/LoadingState';
import AccountTopNav from '@/components/account/AccountTopNav';
import AutoMobilePushInitializer from '@/components/account/AutoMobilePushInitializer';
import { LockInCronoProvider } from '@/contexts/LockInCronoContext';

export default function AccountLayout({ children }) {
  const { user, isAdmin, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        const locale = pathname.split('/')[1] || 'es-ES';
        router.push(`/${locale}/login`);
      }
    }
  }, [user, isLoading, router, pathname]);

  if (isLoading && !user) {
    return (
      <div className="flex w-full min-h-screen bg-gradient-to-br from-neutral-50 via-white to-neutral-100 dark:from-[#050811] dark:via-[#070B14] dark:to-[#0A1020] flex-col">
        <AccountTopNav />
        <main className="w-full flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="w-full max-w-4xl mx-auto bg-white/65 dark:bg-white/[0.03] backdrop-blur-2xl p-6 sm:p-8 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] space-y-4 animate-pulse">
            <div className="h-7 w-48 bg-neutral-200 dark:bg-white/10 rounded-md" />
            <div className="h-14 w-full bg-neutral-100 dark:bg-white/5 rounded-md" />
            <div className="grid grid-cols-2 gap-4">
              <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-md" />
              <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-md" />
            </div>
            <div className="h-10 w-full bg-neutral-100 dark:bg-white/5 rounded-md" />
          </div>
        </main>
      </div>
    );
  }

  if (!isLoading && !user) {
    return null;
  }

  return (
    <LockInCronoProvider>
      <AutoMobilePushInitializer />
      <div className="ygt-interactive-typography flex w-full min-h-screen bg-gradient-to-br from-neutral-50 via-white to-neutral-100 dark:from-[#050811] dark:via-[#070B14] dark:to-[#0A1020] flex-col">
        <AccountTopNav />
        <main className="w-full flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </div>
    </LockInCronoProvider>
  );
}
