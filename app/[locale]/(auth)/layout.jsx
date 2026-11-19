"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Link from 'next/link';

import useStoreConfig from '@/hooks/useStoreConfig';
import { isParentProjectFootprintActive } from '@/config/store.config';

import PuroResetLogo from '@/components/brand/PuroResetLogo';
import NoxaLogo from '@/components/brand/NoxaLogo';

export default function AuthLayout({ children }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);

  useEffect(() => {
    if (!isLoading && user) {
      router.push('/account'); // redirect to account if logged in
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center text-xs text-neutral-400">Cargando...</div>;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-neutral-50/80 dark:bg-[#070A12] py-6 sm:py-10 px-4 transition-colors">
      <div className="max-w-md w-full bg-white dark:bg-[#10141F] p-6 sm:p-8 rounded-2xl shadow-sm dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] border border-neutral-200/80 dark:border-white/12 space-y-4 transition-colors">
        <div className="text-center pb-2 space-y-1">
          <Link href="/" className="inline-flex items-center justify-center gap-3 hover:opacity-90 transition-opacity">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/3d-cyan-sphere.png"
              alt=""
              className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0"
            />
            <span className="font-heading font-black text-xl uppercase tracking-[-0.03em] text-neutral-950 dark:text-white">
              YOU GOT THIS
            </span>
          </Link>
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400">
            Acceso Privado &middot; Tu Vida en Tus Manos
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
