"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import LoadingState from '@/components/shared/LoadingState';
import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminHeader from '@/components/admin/AdminHeader';

export default function AdminLayout({ children }) {
  const { user, isAdmin, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      return;
    }
    if (mounted && !isLoading) {
      if (!user) {
        const locale = pathname?.split('/')[1] || 'es-ES';
        router.push(`/${locale}/login`);
      } else if (!isAdmin) {
        const locale = pathname?.split('/')[1] || 'es-ES';
        router.push(`/${locale}/account`);
      }
    }
  }, [user, isAdmin, isLoading, router, pathname, mounted]);

  useEffect(() => {
    // El área de administración y área personal del admin siempre debe verse en modo claro
    const root = document.documentElement;
    root.classList.remove('dark');
    root.style.setProperty('--main-bg', '#ffffff');
    root.style.setProperty('--main-fg', '#09090b');
    root.style.colorScheme = 'light';

    return () => {
      // Al salir del área de administración, restaurar el tema configurado para la tienda
      try {
        const saved = localStorage.getItem('store_theme') || 'system';
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        const isDark = saved === 'dark' || (saved === 'system' && prefersDark);
        if (isDark) {
          root.classList.add('dark');
          root.style.colorScheme = 'dark';
        }
      } catch (_) {}
    };
  }, []);

  const isDevBypass = process.env.NODE_ENV === 'development';
  const cachedAdmin = typeof window !== 'undefined' ? localStorage.getItem('is_admin_cached') === 'true' : false;
  const hasAdminAccess = isAdmin || cachedAdmin || isDevBypass;

  const isEditor = Boolean(pathname?.includes('/admin/homepage'));

  return (
    <div
      className={`relative flex w-full h-screen text-gray-900 overflow-hidden ${
        isEditor ? 'bg-gray-100' : 'bg-[#eef1f6] admin-liquid-shell'
      }`}
      data-lenis-prevent="true"
    >
      {/* Capa atmosférica fluida translúcida sin tintes coloridos */}
      {!isEditor && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none" aria-hidden="true">
          <div className="admin-liquid-aurora absolute -top-[18%] -left-[8%] w-[55vw] h-[55vw] rounded-full bg-[radial-gradient(circle,rgba(148,163,184,0.14)_0%,rgba(203,213,225,0.06)_48%,transparent_72%)] blur-3xl" />
          <div className="admin-liquid-aurora absolute top-[10%] -right-[10%] w-[50vw] h-[50vw] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.65)_0%,rgba(226,232,240,0.18)_48%,transparent_72%)] blur-3xl" style={{ animationDelay: '-7s' }} />
          <div className="admin-liquid-aurora absolute -bottom-[20%] left-[22%] w-[58vw] h-[52vw] rounded-full bg-[radial-gradient(circle,rgba(15,23,42,0.04)_0%,rgba(148,163,184,0.05)_48%,transparent_75%)] blur-3xl" style={{ animationDelay: '-14s' }} />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(248,250,252,0.62)_0%,rgba(241,245,249,0.45)_100%)]" />
        </div>
      )}
      <AdminSidebar activeRoute={pathname} isEditor={isEditor} />
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden min-w-0 h-full" data-lenis-prevent="true">
        {/* AdminHeader solo fuera del editor y en escritorio */}
        {!isEditor && (
          <div className="hidden md:block relative z-20">
            <AdminHeader user={user} />
          </div>
        )}
        <main 
          className={
            isEditor
              ? "flex-1 w-full h-full min-w-0 p-0 overflow-hidden"
              : "flex-1 w-full max-w-full min-w-0 overflow-x-hidden overflow-y-auto bg-transparent p-3 sm:p-5 md:p-7 pt-[68px] md:pt-7"
          }
          data-lenis-prevent="true"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
