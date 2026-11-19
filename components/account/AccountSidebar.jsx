"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import useI18n from "@/hooks/useI18n";
import useUser from "@/hooks/useUser";
import PuroResetLogo from "@/components/brand/PuroResetLogo";
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from "@/lib/constants/avatars";

export default function AccountSidebar({ activeRoute }) {
  const { user, logout } = useAuth();
  const { userData } = useUser(user?.uid);
  const { t, locale } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const avatarUrl = resolveAvatarUrl(userData?.avatarUrl);

  useEffect(() => {
    setMobileOpen(false);
  }, [activeRoute]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const links = [
    { name: t("Account.facets_progress", "Niveles & Progreso"), path: `/${locale}/account/facets`, rawPath: "/account/facets", icon: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" },
    { name: t("Account.my_profile", "Mi Perfil"), path: `/${locale}/account/profile`, rawPath: "/account/profile", icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" },
    { name: t("Account.orders", "Mis Pedidos"), path: `/${locale}/account/orders`, rawPath: "/account/orders", icon: "M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" },
    { name: t("Account.custom_orders", "Mis Encargos"), path: `/${locale}/account/custom-orders`, rawPath: "/account/custom-orders", icon: "M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879a3 3 0 11-4.242-4.242L9.879 9.879m0 0L7 7m2.879 2.879L12 12m0 0l-2.879-2.879" },
    { name: t("Account.addresses", "Mis Direcciones"), path: `/${locale}/account/addresses`, rawPath: "/account/addresses", icon: "M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.242-4.243a8 8 0 1111.314 0z" },
    { name: t("Account.payment_methods", "Métodos de Pago"), path: `/${locale}/account/payment-methods`, rawPath: "/account/payment-methods", icon: "M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" },
    { name: t("Account.wishlist", "Lista de Deseos"), path: `/${locale}/account/wishlist`, rawPath: "/account/wishlist", icon: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" },
  ];

  const isLinkActive = (item) => {
    return activeRoute === item.path || activeRoute === item.rawPath || (item.rawPath !== '/account' && activeRoute?.endsWith(item.rawPath));
  };

  const NavLinks = () => (
    <>
      <div className="mb-4 pb-3 border-b border-black/10 dark:border-white/15 flex items-center gap-3">
        <img
          src={avatarUrl}
          alt="Avatar del usuario"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = DEFAULT_AVATAR_URL;
          }}
          className="w-10 h-10 rounded-none object-cover border border-black/20 dark:border-white/25 shrink-0 bg-gray-100 dark:bg-neutral-800"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-sans text-gray-500 dark:text-neutral-400 uppercase tracking-[0.12em] font-bold mb-0.5 truncate">{userData?.firstName || t("Account.my_account", "Mi Cuenta")}</p>
          <p className="font-heading font-bold text-gray-900 dark:text-white truncate text-xs lg:text-sm">{user?.email}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto">
        {links.map((link) => {
          const active = isLinkActive(link);
          return (
            <Link
              key={link.path}
              href={link.path}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 py-2.5 lg:py-3 pl-3 border-l-2 text-xs lg:text-[14px] font-heading uppercase tracking-[0.09em] transition-all duration-200 ${
                active
                  ? "border-neutral-950 dark:border-white bg-black/[0.035] dark:bg-white/[0.05] text-neutral-950 dark:text-white font-black"
                  : "border-transparent text-neutral-500 dark:text-neutral-400 hover:border-black/25 dark:hover:border-white/25 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] hover:text-neutral-950 dark:hover:text-white font-bold"
              }`}
            >
              <svg className={`w-4 h-4 lg:w-5 lg:h-5 flex-shrink-0 transition-colors ${active ? "text-neutral-950 dark:text-white" : "text-current group-hover:text-neutral-950 dark:group-hover:text-white"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d={link.icon} />
              </svg>
              <span className={active ? "border-b border-neutral-950 dark:border-white pb-0.5" : "group-hover:translate-x-0.5 transition-transform"}>
                {link.name}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 pt-3 border-t border-black/[0.07] dark:border-white/[0.08]">
        <button 
          onClick={() => {
            setMobileOpen(false);
            setShowLogoutModal(true);
          }} 
          className="inline-flex items-center gap-2.5 w-full text-left py-2 pl-3 border-l-2 border-transparent hover:border-black/25 dark:hover:border-white/25 text-xs lg:text-[13px] font-heading uppercase tracking-[0.09em] font-bold text-neutral-600 dark:text-neutral-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4 lg:w-5 lg:h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d={linkLogoutIcon || "M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"} />
          </svg>
          <span>{t("Account.logout", "Cerrar sesión")}</span>
        </button>
      </div>
    </>
  );

  const linkLogoutIcon = "M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1";

  return (
    <>
      {/* ─── SIDEBAR ESCRITORIO (visible md+) ─────────────────────── */}
      <aside className="hidden md:flex w-60 lg:w-72 flex-shrink-0 surface-fluid-glass border-r border-black/[0.06] dark:border-white/[0.07] min-h-[calc(100vh-64px)] p-4 sm:p-5 flex-col">
        <div className="mb-4 pb-3 border-b border-black/[0.07] dark:border-white/[0.08]">
          <Link href={`/${locale}`} className="inline-block hover:opacity-90 transition-opacity">
            <PuroResetLogo size="sm" />
          </Link>
        </div>
        <Link 
          href={`/${locale}`}
          className="inline-flex items-center py-1.5 text-xs lg:text-sm font-heading font-bold uppercase tracking-[0.09em] text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white mb-5 transition-colors group"
        >
          <svg className="w-3.5 h-3.5 mr-2 text-current transition-transform group-hover:-translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span className="border-b border-transparent group-hover:border-neutral-950 dark:group-hover:border-white pb-0.5">{t("Account.back_to_home", "Volver a la tienda")}</span>
        </Link>
        <NavLinks />
      </aside>

      {/* ─── BARRA SUPERIOR MÓVIL (visible solo en móvil) ─────────── */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-40 surface-fluid-glass text-gray-900 dark:text-white flex items-center justify-between px-4 h-12 border-b border-black/[0.06] dark:border-white/[0.08]">
        <Link 
          href={`/${locale}`} 
          className="inline-flex items-center gap-1.5"
          aria-label={t("Account.back_to_home", "Volver al inicio")}
        >
          <PuroResetLogo size="sm" />
        </Link>
        <button
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-1.5 py-1 text-neutral-800 dark:text-neutral-100 hover:text-neutral-950 dark:hover:text-white transition-colors text-xs font-heading uppercase tracking-wider font-bold cursor-pointer"
          aria-label="Abrir menú de cuenta"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span>{t("Account.my_account", "Mi Cuenta")}</span>
        </button>
      </div>

      {/* ─── DRAWER MÓVIL ──────────────────────────────────────────── */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/35 backdrop-blur-xl"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div
        className={`md:hidden fixed top-0 right-0 z-50 h-full w-64 bg-white/70 dark:bg-[#060913]/75 backdrop-blur-3xl backdrop-saturate-150 text-gray-900 dark:text-white flex flex-col p-4 sm:p-5 border-l border-black/[0.07] dark:border-white/[0.08] shadow-2xl transition-transform duration-300 ease-in-out ${
          mobileOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <span className="font-heading font-black uppercase tracking-wider text-base">{t("Account.my_account", "Mi Cuenta")}</span>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1 text-neutral-500 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Cerrar menú"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Enlace directo para volver al inicio desde el menú drawer móvil */}
        <Link
          href={`/${locale}`}
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2 py-1.5 mb-4 text-xs font-heading font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors group"
        >
          <svg className="w-3.5 h-3.5 text-current group-hover:-translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span className="border-b border-transparent group-hover:border-neutral-950 dark:group-hover:border-white pb-0.5">{t("Account.back_to_home", "Volver al inicio")}</span>
        </Link>

        <NavLinks />
      </div>

      {/* ─── POPUP CONFIRMACIÓN CERRAR SESIÓN ───────────────────────── */}
      {showLogoutModal && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowLogoutModal(false)}
        >
          <div 
            className="bg-white rounded-none max-w-sm w-full p-6 shadow-2xl border-2 border-neutral-950 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-none border border-red-200 bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="text-lg font-heading font-black uppercase tracking-tight text-gray-900">
                {locale === 'es-ES' ? '¿Cerrar sesión?' : locale === 'fr-FR' ? 'Se déconnecter ?' : 'Sign out?'}
              </h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                {locale === 'es-ES' 
                  ? '¿Estás seguro de que quieres cerrar la sesión de tu cuenta?' 
                  : locale === 'fr-FR' 
                  ? 'Êtes-vous sûr de vouloir vous déconnecter de votre compte ?' 
                  : 'Are you sure you want to sign out of your account?'}
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="flex-1 px-4 py-2.5 rounded-none border border-neutral-950/25 text-xs font-heading font-bold uppercase tracking-wider text-gray-800 hover:bg-neutral-100 active:scale-95 transition-all cursor-pointer"
              >
                {locale === 'es-ES' ? 'Cancelar' : locale === 'fr-FR' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLogoutModal(false);
                  logout();
                }}
                className="flex-1 px-4 py-2.5 rounded-none bg-red-600 text-white text-xs font-heading font-bold uppercase tracking-wider hover:bg-red-700 active:scale-95 transition-all cursor-pointer"
              >
                {locale === 'es-ES' ? 'Sí, cerrar sesión' : locale === 'fr-FR' ? 'Oui, se déconnecter' : 'Yes, sign out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
