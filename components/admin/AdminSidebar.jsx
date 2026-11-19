"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useAuth } from '@/contexts/AuthContext';
import useI18n from '@/hooks/useI18n';
import useUser from '@/hooks/useUser';
import PuroResetLogo from '@/components/brand/PuroResetLogo';
import NoxaLogo from '@/components/brand/NoxaLogo';
import useStoreConfig from '@/hooks/useStoreConfig';
import { isParentProjectFootprintActive } from '@/config/store.config';
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from '@/lib/constants/avatars';
import { ArrowUpRight } from 'lucide-react';

export default function AdminSidebar({ activeRoute, isEditor = false }) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const { user, logout } = useAuth();
  const { userData } = useUser(user?.uid);
  const { t, locale } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const avatarUrl = resolveAvatarUrl(userData?.avatarUrl);
  const isEditorMode = Boolean(isEditor || activeRoute?.includes('/admin/homepage'));

  // Cerrar el menu al cambiar de ruta
  useEffect(() => {
    setMobileOpen(false);
  }, [activeRoute]);

  // Bloquear scroll del body cuando el menu esta abierto
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const links = [
    { name: t("Admin.dashboard", "Panel Principal"), path: `/${locale}/admin`, rawPath: "/admin", icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
    { name: t("Admin.products", "Productos"), path: `/${locale}/admin/products`, rawPath: "/admin/products", icon: "M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" },
    { name: t("Admin.reviews", "Reseñas"), path: `/${locale}/admin/reviews`, rawPath: "/admin/reviews", icon: "M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" },
    { name: t("Admin.categories", "Categorías"), path: `/${locale}/admin/categories`, rawPath: "/admin/categories", icon: "M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" },
    { name: t("Admin.brands", "Marcas"), path: `/${locale}/admin/brands`, rawPath: "/admin/brands", icon: "M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" },
    { name: t("Admin.inventory", "Inventario"), path: `/${locale}/admin/inventory`, rawPath: "/admin/inventory", icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" },
    { name: t("Admin.orders", "Pedidos"), path: `/${locale}/admin/orders`, rawPath: "/admin/orders", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" },
    { name: t("Admin.returns", "Devoluciones"), path: `/${locale}/admin/returns`, rawPath: "/admin/returns", icon: "M16 15v-1a4 4 0 00-4-4H4m0 0l4-4m-4 4l4 4m6 5v1a3 3 0 003 3h2a3 3 0 003-3V7a3 3 0 00-3-3h-2a3 3 0 00-3 3v1" },
    { name: t("Admin.custom_orders", "Encargos"), path: `/${locale}/admin/custom-orders`, rawPath: "/admin/custom-orders", icon: "M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879a3 3 0 11-4.242-4.242L10.757 8.757m3.364 5.364l-3.364-3.364" },
    { name: t("Admin.revenue", "Ingresos"), path: `/${locale}/admin/revenue`, rawPath: "/admin/revenue", icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
    { name: t("Admin.users", "Usuarios"), path: `/${locale}/admin/users`, rawPath: "/admin/users", icon: "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" },
    { name: t("Admin.promotions", "Promociones"), path: `/${locale}/admin/promotions`, rawPath: "/admin/promotions", icon: "M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" },
    { name: t("Admin.editor", "Editor"), path: `/${locale}/admin/homepage`, rawPath: "/admin/homepage", icon: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" },
    { name: t("Admin.translations", "Traducciones"), path: `/${locale}/admin/translations`, rawPath: "/admin/translations", icon: "M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" },
    { name: t("Admin.settings", "Configuración"), path: `/${locale}/admin/settings`, rawPath: "/admin/settings", icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z" },
    { name: t("Admin.profile", "Mi Perfil"), path: `/${locale}/admin/profile`, rawPath: "/admin/profile", icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" },
  ];

  const isActive = (link) =>
    activeRoute === link.path || activeRoute === link.rawPath || (link.rawPath !== '/admin' && (activeRoute?.startsWith(link.path + '/') || activeRoute?.startsWith(link.rawPath + '/')));

  const NavLinks = () => (
    <>
      <nav className="flex-1 space-y-0.5 overflow-y-auto pr-0.5">
        {links.map((link) => {
          const active = isActive(link);
          return (
            <Link
              key={link.path}
              href={link.path}
              onClick={() => setMobileOpen(false)}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center justify-between px-3 py-2.5 text-xs uppercase tracking-[0.07em] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] corux-tactile font-heading border-l-2 ${
                active
                  ? "border-neutral-950 text-neutral-950 bg-black/[0.045] font-bold"
                  : "border-transparent text-slate-500 hover:bg-black/[0.025] hover:text-slate-950 font-semibold"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <svg
                  className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                    active ? "text-neutral-950" : "text-slate-400 group-hover:text-slate-900"
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={active ? "2" : "1.6"} d={link.icon} />
                </svg>
                <span className="truncate">{link.name}</span>
              </div>
              <ArrowUpRight className={`w-3.5 h-3.5 transition-all shrink-0 ${active ? "opacity-70 text-neutral-950" : "opacity-0 group-hover:opacity-50 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 text-slate-400"}`} />
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 pt-3.5 border-t border-black/[0.06] space-y-1">
        <Link
          href={`/${locale}`}
          onClick={() => setMobileOpen(false)}
          className="group flex items-center justify-between gap-2.5 w-full px-2.5 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-600 hover:text-slate-950 transition-colors corux-tactile font-heading"
        >
          <span className="corux-nav-link flex items-center gap-2">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span>{t("Admin.go_to_store", "Ir a la tienda")}</span>
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
        </Link>
        <button
          onClick={() => {
            setMobileOpen(false);
            logout();
          }}
          className="group flex items-center gap-2.5 w-full px-2.5 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500 hover:text-rose-600 transition-colors corux-tactile cursor-pointer font-heading text-left"
        >
          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          <span className="corux-nav-link">{t("Admin.logout", "Cerrar sesión")}</span>
        </button>
      </div>
    </>
  );

  const currentLink = links.find(l => isActive(l));
  const currentTitle = currentLink ? currentLink.name : t("Admin.title", "Panel de Administración");

  return (
    <>
      {/* ─── SIDEBAR ESCRITORIO (visible md+ solo cuando NO está en modo editor) ─── */}
      {!isEditorMode && (
        <aside className="admin-navy-sidebar surface-fluid-glass relative z-20 hidden md:flex w-64 lg:w-[272px] text-slate-800 flex-col p-5 flex-shrink-0 min-h-screen border-r border-black/[0.06] font-sans">
          <div className="mb-4 pb-3.5 border-b border-black/[0.06] space-y-1.5">
            <div className="flex items-center justify-between">
              <PuroResetLogo theme="auto" size="sm" className="h-6 w-auto" />
              {showFootprint && (
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider inline-flex items-center gap-1 font-mono">
                  <span>BY</span>
                  <NoxaLogo className="h-2.5 w-auto" />
                </span>
              )}
            </div>
            <h1 className="text-sm font-heading font-black uppercase tracking-[0.06em] text-slate-900">{t("Admin.title", "Panel de Administración")}</h1>
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-medium">{t("Admin.subtitle", "Gestión de la tienda")}</p>
          </div>

          {/* Acceso editorial al perfil del administrador */}
          <Link
            href={`/${locale}/admin/profile`}
            className={`group flex items-center gap-3 pb-3.5 mb-3 border-b border-black/[0.06] transition-opacity hover:opacity-85 corux-tactile ${
              activeRoute?.includes('/admin/profile') ? 'text-slate-950' : 'text-slate-700'
            }`}
            title={t("Admin.profile", "Mi Perfil")}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-black/10 shrink-0 bg-slate-100" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-bold font-heading shrink-0">
                {user?.email?.charAt(0).toUpperCase() || 'A'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 truncate font-heading">{user?.email}</p>
              <span className="text-[10px] text-slate-500 group-hover:text-slate-900 font-semibold uppercase tracking-wider flex items-center gap-1 font-mono transition-colors">
                <span>{t("Admin.profile", "Mi Perfil")}</span>
                <ArrowUpRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
          </Link>

          <NavLinks />
        </aside>
      )}

      {/* ─── BOTÓN HAMBURGUESA COMPRIMIDO EN MODO EDITOR ─── */}
      {isEditorMode && (
        <div className="fixed top-2.5 left-3 z-50">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 surface-fluid-glass text-slate-900 border border-black/10 hover:bg-neutral-950 hover:text-white corux-tactile cursor-pointer font-heading text-xs font-bold uppercase tracking-[0.1em] transition-colors"
            title={t("Admin.title", "Panel de Administración")}
            aria-label="Abrir menú de administración"
          >
            <div className="w-3.5 h-2.5 relative flex flex-col justify-between">
              <span className="w-full h-[1.5px] bg-current" />
              <span className="w-full h-[1.5px] bg-current opacity-60" />
            </div>
            <span>Admin</span>
          </button>
        </div>
      )}

      {/* ─── BARRA SUPERIOR MÓVIL (visible solo en ventana reducida / móvil fuera del editor) ─── */}
      {!isEditorMode && (
        <div className="admin-navy-sidebar surface-fluid-glass md:hidden fixed top-0 left-0 right-0 z-40 text-slate-900 flex items-center justify-between px-4 h-14 border-b border-black/[0.06]">
          <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
            <Link 
              href={`/${locale}`} 
              className="corux-nav-link text-[11px] font-bold uppercase tracking-wider text-slate-600 hover:text-slate-950 py-0.5 transition-colors flex items-center gap-1 shrink-0 font-heading corux-tactile"
              title="Volver a la tienda pública"
            >
              <span>← Tienda</span>
            </Link>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs text-slate-300 font-mono">/</span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800 truncate font-heading" title={currentTitle}>
                {currentTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href={`/${locale}/admin/profile`}
              className={`py-1 transition-colors flex items-center gap-1.5 ${
                activeRoute?.includes('/admin/profile') ? 'text-slate-950' : 'text-slate-600 hover:text-slate-950'
              }`}
              title={t("Admin.profile", "Mi Perfil")}
              aria-label={t("Admin.profile", "Mi Perfil")}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-7 h-7 rounded-full object-cover border border-black/10 shrink-0 bg-gray-100" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-neutral-900 text-white flex items-center justify-center text-[10px] font-bold">
                  {user?.email?.charAt(0).toUpperCase() || 'A'}
                </div>
              )}
              <span className="text-[11px] font-mono uppercase font-semibold hidden xs:inline max-w-[90px] truncate">
                {t("Admin.profile", "Perfil")}
              </span>
            </Link>

            <span className="w-px h-3.5 bg-black/10" aria-hidden="true" />

            <button
              onClick={() => setMobileOpen(true)}
              className="py-1.5 text-slate-700 hover:text-slate-950 transition-colors cursor-pointer flex items-center gap-1.5 corux-tactile"
              aria-label="Abrir menú de administración"
            >
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider">Menú</span>
              <div className="w-4 h-2.5 relative flex flex-col justify-between">
                <span className={`w-full h-[1.5px] transition-all duration-300 ${mobileOpen ? "rotate-45 translate-y-[4px] bg-neutral-950" : "bg-current"}`} />
                <span className={`w-full h-[1.5px] transition-all duration-300 ${mobileOpen ? "-rotate-45 -translate-y-[4px] bg-neutral-950" : "bg-current"}`} />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ─── DRAWER DESLIZANTE (móvil y hamburguesa de escritorio en editor) ──────────── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[99] bg-black/35 backdrop-blur-sm transition-opacity duration-300"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div
        className={`admin-navy-sidebar surface-fluid-glass fixed top-0 left-0 z-[100] h-full w-72 text-slate-800 flex flex-col p-5 shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] border-r border-black/[0.06] font-sans ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Cabecera del drawer */}
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-black/[0.06]">
          <div className="space-y-1">
            <PuroResetLogo theme="auto" size="sm" className="h-5 w-auto" />
            <h1 className="text-xs font-heading font-black uppercase tracking-wider text-slate-900">{t("Admin.title", "Panel de Administración")}</h1>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 text-slate-500 hover:text-slate-950 transition-colors cursor-pointer flex items-center justify-center corux-tactile"
            aria-label="Cerrar menú"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Acceso destacado de Perfil de Administrador en el Drawer */}
        <Link
          href={`/${locale}/admin/profile`}
          onClick={() => setMobileOpen(false)}
          className="group flex items-center gap-3 pb-3.5 mb-3 border-b border-black/[0.06] text-slate-800 hover:opacity-85 transition-opacity corux-tactile"
          title={t("Admin.profile", "Mi Perfil")}
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-black/10 shrink-0 bg-gray-100" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-neutral-900 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {user?.email?.charAt(0).toUpperCase() || 'A'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate font-heading">{user?.email}</p>
            <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider flex items-center gap-1 font-mono">
              <span>{t("Admin.profile", "Mi Perfil")}</span>
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
        </Link>

        <NavLinks />
      </div>
    </>
  );
}
