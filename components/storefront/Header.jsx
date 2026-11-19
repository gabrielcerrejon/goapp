"use client";

import Link from "@/components/shared/LocalizedLink";
import { useAuth } from "@/contexts/AuthContext";
import useI18n from "@/hooks/useI18n";
import useTheme from "@/hooks/useTheme";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import useStoreConfig from "@/hooks/useStoreConfig";
import useUser from "@/hooks/useUser";
import { Sun, Moon, ArrowUpRight, ChevronDown, User } from "lucide-react";
import PuroResetLogo from "@/components/brand/PuroResetLogo";
import NoxaLogo from "@/components/brand/NoxaLogo";
import { isParentProjectFootprintActive } from "@/config/store.config";
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from "@/lib/constants/avatars";

export default function Header({ isMobileViewport = false, isEditMode = false }) {
  const storeConfig = useStoreConfig();
  const showFootprint = isParentProjectFootprintActive(storeConfig);
  const { user, isAdmin } = useAuth();
  const { userData } = useUser(user?.uid);
  const avatarUrl = user ? resolveAvatarUrl(userData?.avatarUrl) : null;
  const { t, translate, locale, changeLocale } = useI18n('Header');
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();
  
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [time, setTime] = useState("");
  const pathname = usePathname();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Telemetría de reloj en vivo estilo CoruxWeb (Madrid)
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("es-ES", {
          timeZone: "Europe/Madrid",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Bloqueo de scroll de fondo y cierre con Escape cuando el menú móvil está abierto
  useEffect(() => {
    if (!mobileMenuOpen) {
      document.body.style.overflow = "";
      return;
    }
    document.body.style.overflow = "hidden";
    const handleEsc = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleEsc);
    };
  }, [mobileMenuOpen]);

  // Auto-close mobile hamburger menu whenever section or route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Sync document title with store name
  useEffect(() => {
    if (storeConfig?.storeName && typeof document !== 'undefined') {
      document.title = storeConfig.storeName;
    }
  }, [storeConfig?.storeName]);

  const isHomeActive = pathname === `/${locale}` || pathname === "/";
  const isCategoriesActive = Boolean(pathname?.includes('/categories'));
  const isBrandsActive = Boolean(pathname?.includes('/marcas'));
  const isAboutActive = Boolean(pathname?.includes('/about'));

  return (
    <>
      <header className={`w-full surface-fluid-glass sticky top-0 transition-all duration-300 overflow-visible border-b border-black/[0.06] dark:border-white/[0.07] shadow-[0_8px_32px_-14px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_32px_-14px_rgba(0,0,0,0.5)] ${mobileMenuOpen ? "z-[85]" : "z-30"}`}>
        {/* Línea especular neutra en el borde superior */}
        <div className="corux-specular-line pointer-events-none" aria-hidden="true" />

        <div className="w-full max-w-[1440px] mx-auto flex items-center justify-between gap-6 lg:gap-10 xl:gap-14 px-4 sm:px-8 lg:px-12 h-16 sm:h-20 relative overflow-visible">
          {/* Logo Minimalista Editorial "YOU GOT THIS" */}
          <Link 
            href="/" 
            suppressHydrationWarning 
            onClick={isEditMode ? (e) => e.preventDefault() : undefined}
            className="flex items-center py-1.5 focus:outline-none shrink-0 group"
            aria-label="You got this"
          >
            <div className="flex items-center gap-3 sm:gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/3d-cyan-sphere.png"
                alt=""
                className="w-4 h-4 sm:w-5 sm:h-5 object-contain group-hover:scale-110 transition-transform duration-300 shrink-0"
              />
              <span className="font-heading font-black text-base sm:text-lg tracking-[-0.03em] uppercase text-neutral-950 dark:text-white">
                YOU GOT THIS
              </span>
            </div>
          </Link>

          {/* Controles Desktop & Barra Móvil (Sin "Inicio" ni Icono de Perfil antes de iniciar sesión) */}
          <div className="flex items-center gap-3.5 sm:gap-5 lg:gap-6 shrink-0 whitespace-nowrap">
            {/* Selector Desplegable de Idioma (Castellano, Inglés, Francés) - Solo Desktop */}
            <div className={`${isMobileViewport ? "!hidden" : "hidden md:inline-flex"} items-center relative`}>
              <label htmlFor="header-lang-select" className="sr-only">{t('language', 'Idioma')}</label>
              <div className="relative inline-flex items-center">
                <span className="absolute left-1 pointer-events-none text-xs" aria-hidden="true">
                  {locale === "es-ES" ? "🇪🇸" : locale === "en-US" ? "🇬🇧" : locale === "fr-FR" ? "🇫🇷" : "🌐"}
                </span>
                <select
                  id="header-lang-select"
                  value={locale}
                  onChange={(e) => changeLocale(e.target.value)}
                  className="pl-6 pr-5 py-1 text-xs font-heading font-bold uppercase tracking-[0.08em] bg-transparent border-b border-transparent hover:border-black/25 dark:hover:border-white/25 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white cursor-pointer appearance-none transition-colors duration-200 corux-tactile"
                  aria-label={t('select_language', 'Seleccionar idioma')}
                >
                  <option value="es-ES" className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">ES · Español</option>
                  <option value="en-US" className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">EN · English</option>
                  <option value="fr-FR" className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">FR · Français</option>
                </select>
                <ChevronDown className="w-3 h-3 absolute right-0 pointer-events-none text-neutral-400 dark:text-neutral-500" />
              </div>
            </div>

            <span className={`${isMobileViewport ? "!hidden" : "hidden md:inline-block"} w-px h-4 bg-black/10 dark:bg-white/15`} aria-hidden="true" />

            {/* Botón Minimalista de Tema (Sol / Luna) - Solo Desktop */}
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className={`${isMobileViewport ? "!hidden" : "hidden md:flex"} relative p-2 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors duration-200 cursor-pointer items-center justify-center group corux-tactile rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800`}
              aria-label={mounted && resolvedTheme === "dark" ? t('switch_to_light', 'Cambiar a modo claro') : t('switch_to_dark', 'Cambiar a modo oscuro')}
              title={mounted && resolvedTheme === "dark" ? t('switch_to_light', 'Cambiar a modo claro') : t('switch_to_dark', 'Cambiar a modo oscuro')}
            >
              {mounted ? (
                resolvedTheme === "dark" ? (
                  <Sun className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:rotate-45 text-neutral-200 group-hover:text-white" strokeWidth={1.8} />
                ) : (
                  <Moon className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:-rotate-12 text-current" strokeWidth={1.8} />
                )
              ) : (
                <span className="w-4 h-4 inline-block" />
              )}
            </button>

            <span className={`${isMobileViewport ? "!hidden" : "hidden md:inline-block"} w-px h-3.5 bg-black/10 dark:bg-white/15`} aria-hidden="true" />

            {/* Botón Iniciar Sesión (Reemplaza icono de perfil antes de autenticarse) */}
            <Link
              href="/login?redirect=/account"
              onClick={isEditMode ? (e) => e.preventDefault() : undefined}
              className="group relative inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-heading font-bold text-[11px] sm:text-xs uppercase tracking-wider hover:opacity-90 active:scale-[0.98] transition-all duration-200 corux-tactile"
            >
              <span>{t('login', 'Iniciar Sesión')}</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            {/* Botón Barra de Menú Móvil (Para ajustar idioma/tema en móvil antes de entrar) */}
            <button 
              type="button"
              className={`${isMobileViewport ? "!flex" : "flex md:hidden"} relative z-50 py-1.5 px-1 transition-colors duration-200 items-center justify-center gap-2 cursor-pointer group corux-tactile`}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-choreographed-menu"
              aria-label={mobileMenuOpen ? t('close_menu', 'Cerrar menú') : t('open_menu', 'Abrir menú')}
            >
              <div className="w-4 h-3 relative flex flex-col justify-center gap-1.5">
                <span
                  className={`w-full h-[1.5px] transition-all duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] origin-center ${
                    mobileMenuOpen
                      ? "rotate-45 translate-y-[3.75px] bg-neutral-950 dark:bg-white"
                      : "bg-neutral-800 dark:bg-white"
                  }`}
                />
                <span
                  className={`w-full h-[1.5px] transition-all duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] origin-center ${
                    mobileMenuOpen
                      ? "-rotate-45 -translate-y-[3.75px] bg-neutral-950 dark:bg-white"
                      : "bg-neutral-800 dark:bg-white"
                  }`}
                />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Overlay oscuro difuminado fuera del header */}
      <div
        className={`fixed inset-0 z-[75] bg-black/55 dark:bg-black/75 backdrop-blur-md transition-opacity duration-300 md:hidden ${
          mobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Menú Hamburguesa Minimalista y Redondeado con alto contraste Light / Dark */}
      <div
        id="mobile-choreographed-menu"
        role="dialog"
        aria-modal={mobileMenuOpen ? "true" : undefined}
        aria-hidden={!mobileMenuOpen}
        aria-label="Menú de navegación"
        className={`fixed inset-x-3 sm:inset-x-4 top-[74px] sm:top-[90px] max-h-[calc(100dvh-92px)] z-[90] md:hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-neutral-950/95 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.28)] dark:shadow-[0_28px_72px_-14px_rgba(0,0,0,0.85)] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] overflow-y-auto overflow-x-hidden ${
          mobileMenuOpen
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 -translate-y-2 scale-[0.985] pointer-events-none"
        }`}
      >
        <div className="relative p-4 sm:p-5 space-y-4">
          {/* Cabecera minimalista */}
          <div className="flex items-center justify-between px-1 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08] text-[11px] font-sans font-semibold tracking-wider uppercase">
            <span className="flex items-center gap-2.5 text-neutral-500 dark:text-neutral-400">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/3d-cyan-sphere.png" alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
              <span className="font-heading font-black tracking-tight text-neutral-900 dark:text-neutral-100 text-xs sm:text-sm">YOU GOT THIS</span>
            </span>
            <span className="text-neutral-500 dark:text-neutral-400 font-medium tabular-nums">
              {time || "12:00"}
            </span>
          </div>

          {/* Preferencias de idioma y tema (Únicas opciones antes de iniciar sesión) */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-xl bg-neutral-100/80 dark:bg-neutral-900/80 px-3 py-2">
              <label className="block text-[9px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-0.5 font-mono">
                {t('language', 'Idioma')}
              </label>
              <div className="relative flex items-center">
                <select
                  value={locale}
                  onChange={(e) => changeLocale(e.target.value)}
                  className="w-full appearance-none bg-transparent border-0 p-0 pr-4 text-xs font-semibold text-neutral-950 dark:text-white cursor-pointer focus:outline-none"
                  aria-label={t('select_language', 'Seleccionar idioma')}
                >
                  <option value="es-ES" className="bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white">ES · Español</option>
                  <option value="en-US" className="bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white">EN · English</option>
                  <option value="fr-FR" className="bg-white text-neutral-950 dark:bg-neutral-900 dark:text-white">FR · Français</option>
                </select>
                <ChevronDown className="w-3 h-3 text-neutral-500 dark:text-neutral-400 pointer-events-none absolute right-0" />
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className="rounded-xl bg-neutral-100/80 dark:bg-neutral-900/80 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 px-3 py-2 text-left transition-colors corux-tactile cursor-pointer"
              aria-label={mounted && resolvedTheme === "dark" ? t('switch_to_light', 'Cambiar a modo claro') : t('switch_to_dark', 'Cambiar a modo oscuro')}
            >
              <span className="block text-[9px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-0.5 font-mono">
                {t('theme', 'Tema')}
              </span>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
                {mounted ? (
                  resolvedTheme === "dark" ? (
                    <Sun className="w-3.5 h-3.5 text-neutral-200 shrink-0" strokeWidth={1.8} />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-neutral-700 shrink-0" strokeWidth={1.8} />
                  )
                ) : (
                  <span className="w-3.5 h-3.5 shrink-0 inline-block" />
                )}
                <span className="truncate">{mounted ? (resolvedTheme === "dark" ? t("light", "Claro") : t("dark", "Oscuro")) : t("dark", "Oscuro")}</span>
              </span>
            </button>
          </div>

          {/* Botón Iniciar Sesión */}
          <div className="pt-2">
            <Link 
              href="/login?redirect=/account" 
              onClick={() => setMobileMenuOpen(false)} 
              className="group flex items-center justify-between px-4 py-3 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 font-heading tracking-wide font-bold uppercase transition-all text-xs corux-tactile"
            >
              <span>{t('login', 'Iniciar Sesión')}</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </Link>
          </div>

          {/* Footer minimalista */}
          <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-[10px] font-mono text-neutral-400 dark:text-neutral-500 uppercase tracking-widest">
            <span className="inline-flex items-center gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/3d-cyan-sphere.png" alt="" className="w-2.5 h-2.5 object-contain shrink-0" />
              <span>YOU GOT THIS</span>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
