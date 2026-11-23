"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import { resolveAvatarUrl } from "@/lib/constants/avatars";
import {
  LayoutGrid,
  Layers,
  Calendar,
  Camera,
  Ear,
  Timer,
  User,
  LogOut,
  CheckCircle2,
  ArrowUpRight,
} from "lucide-react";
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { BrandFlatDot } from "@/components/shared/Vector3DShapes";
import FacetNotificationInbox from "@/components/account/FacetNotificationInbox";

export default function AccountTopNav() {
  const pathname = usePathname();
  const locale = useLocale() || "es-ES";
  const { user, logout } = useAuth();
  const { userData } = useUser(user?.uid);
  const avatarUrl = resolveAvatarUrl(userData?.avatarUrl);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const navRef = useRef(null);
  const tabRefs = useRef({});
  const [clipInset, setClipInset] = useState("inset(4px 100% 4px 0px round 9999px)");
  const [indicatorReady, setIndicatorReady] = useState(false);

  const isOverviewActive =
    pathname === `/${locale}/account` ||
    pathname === "/account" ||
    pathname === `/${locale}/account/`;
  const isFacetsActive = pathname?.includes("/account/facets");
  const isCalendarActive = pathname?.includes("/account/calendar");
  const isMomentsActive = pathname?.includes("/account/moments");
  const isLockInActive = pathname?.includes("/account/lock-in");
  const isEarActive = pathname?.includes("/account/ear");
  const isProfileActive = pathname?.includes("/account/profile");

  const activeModuleId = isFacetsActive
    ? "facets"
    : isCalendarActive
    ? "calendar"
    : isMomentsActive
    ? "moments"
    : isLockInActive
    ? "lockin"
    : isEarActive
    ? "ear"
    : isOverviewActive
    ? "overview"
    : null;

  const updateClipIndicator = useCallback(() => {
    const container = navRef.current;
    if (!container || !activeModuleId) {
      setClipInset("inset(4px 100% 4px 0px round 9999px)");
      return;
    }
    const activeEl = tabRefs.current[activeModuleId];
    if (!activeEl) return;

    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    if (cRect.width <= 0) return;

    const left = Math.max(4, Math.round(aRect.left - cRect.left));
    const right = Math.max(4, Math.round(cRect.right - aRect.right));
    setClipInset(`inset(4px ${right}px 4px ${left}px round 9999px)`);
    setIndicatorReady(true);
  }, [activeModuleId]);

  useLayoutEffect(() => {
    updateClipIndicator();
  }, [updateClipIndicator, pathname]);

  useEffect(() => {
    const container = navRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      updateClipIndicator();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [updateClipIndicator]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const activeMobileTitle = isProfileActive
    ? "Perfil"
    : isEarActive
    ? "Ear"
    : isLockInActive
    ? "Lock in"
    : isMomentsActive
    ? "Galería de Momentos"
    : isCalendarActive
    ? "Calendario"
    : isFacetsActive
    ? "Mi Progreso"
    : "Resumen";

  const appModules = [
    {
      id: "overview",
      label: "Resumen",
      desc: "Progreso general y avance",
      href: `/${locale}/account`,
      icon: LayoutGrid,
      active: isOverviewActive,
    },
    {
      id: "facets",
      label: "Mi Progreso",
      desc: "Dimensiones, niveles y tareas",
      href: `/${locale}/account/facets`,
      icon: Layers,
      active: isFacetsActive,
    },
    {
      id: "calendar",
      label: "Calendario",
      desc: "Agenda y Google Calendar",
      href: `/${locale}/account/calendar`,
      icon: Calendar,
      active: isCalendarActive,
    },
    {
      id: "moments",
      label: "Galería de Momentos",
      desc: "Hazañas propuestas (máx. 15/mes)",
      href: `/${locale}/account/moments`,
      icon: Camera,
      active: isMomentsActive,
    },
    {
      id: "lockin",
      label: "Lock in",
      desc: "Crono, Tempo y Pomodoro",
      href: `/${locale}/account/lock-in`,
      icon: Timer,
      active: isLockInActive,
    },
    {
      id: "ear",
      label: "Ear",
      desc: "Escucha continua y transcripción .txt",
      href: `/${locale}/account/ear`,
      icon: Ear,
      active: isEarActive,
    },
  ];

  const mobileNavItems = [
    ...appModules.map((mod) => ({ ...mod, type: "link" })),
    {
      id: "profile",
      label: "Perfil y Preferencias",
      desc: "Tema, idioma y datos personales",
      href: `/${locale}/account/profile`,
      icon: User,
      active: isProfileActive,
    },
  ];

  return (
    <>
      {/* ═══════════════════════════════════════════════════════════════════════
          1. DESKTOP APP HUD (Liquid Glass control layer + dual clip-path pill)
          - Sin selectores rápidos de tema ni idioma (viven en Perfil)
          - Sin botón web de "Inicio"
         ═══════════════════════════════════════════════════════════════════════ */}
      <header className="hidden md:block w-full border-b border-neutral-200/80 dark:border-white/10 bg-white/85 dark:bg-neutral-950/85 backdrop-blur-xl sticky top-0 z-40 transition-colors duration-200">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 h-[72px] flex items-center justify-between gap-6">
          {/* Izquierda: Identidad del Punto de Foco (abre la pantalla principal incluso con sesión iniciada) */}
          <Link
            href={`/${locale}?home=1`}
            className="flex items-center gap-3 shrink-0 group focus:outline-none active:scale-[0.98]"
            style={{ transition: "transform 160ms var(--ease-out)" }}
            aria-label="Ir a la pantalla principal de YOU GOT THIS"
          >
            <BrandFlatDot size={18} className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="font-heading font-black text-base tracking-[-0.03em] uppercase text-neutral-950 dark:text-white">
              YOU GOT THIS
            </span>
          </Link>

          {/* Centro: Dual-layer clip-path sliding tab navigation */}
          <div className="relative inline-flex items-center">
            <nav
              ref={navRef}
              aria-label="Módulos de la aplicación"
              className="relative inline-flex items-center p-1 rounded-full bg-neutral-100/90 dark:bg-neutral-900/90 ring-1 ring-black/[0.06] dark:ring-white/[0.09]"
            >
              {appModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.id}
                    ref={(el) => {
                      tabRefs.current[mod.id] = el;
                    }}
                    href={mod.href}
                    className={`no-tactile-transform relative flex items-center gap-2 px-3 lg:px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider whitespace-nowrap ${
                      !indicatorReady && mod.active
                        ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950"
                        : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
                    }`}
                    style={{ transition: "color 180ms ease" }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{mod.label}</span>
                  </Link>
                );
              })}

              {/* Clipped inverted copy for synchronized text + pill sweep */}
              {activeModuleId && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none select-none absolute inset-0 flex items-center p-1 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 ${
                    indicatorReady ? "ygt-clip-indicator" : "opacity-0"
                  }`}
                  style={{ clipPath: clipInset }}
                >
                  {appModules.map((mod) => {
                    const Icon = mod.icon;
                    return (
                      <span
                        key={`clip-${mod.id}`}
                        className="flex items-center gap-2 px-3 lg:px-4 py-2 rounded-full text-xs font-heading font-bold uppercase tracking-wider whitespace-nowrap"
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{mod.label}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </nav>
          </div>

          {/* Derecha: Buzón IA + Acceso a Perfil (donde están Tema e Idioma) + Cerrar Sesión */}
          <div className="flex items-center gap-2.5 shrink-0">
            <FacetNotificationInbox />
            <Link
              href={`/${locale}/account/profile`}
              className={`group flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full ring-1 active:scale-[0.97] ${
                isProfileActive
                  ? "ring-neutral-950 dark:ring-white bg-neutral-950/5 dark:bg-neutral-800/70"
                  : "ring-neutral-200/80 dark:ring-white/10 hover:ring-neutral-400 dark:hover:ring-white/25 bg-white/70 dark:bg-neutral-900/50"
              }`}
              style={{
                transition:
                  "transform 160ms var(--ease-out), background-color 200ms ease, box-shadow 200ms ease",
              }}
              title="Perfil, tema e idioma"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Avatar"
                  className="w-6 h-6 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center">
                  <User className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
                </span>
              )}
              <span className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-900 dark:text-white max-w-[110px] truncate">
                {userData?.firstName || user?.displayName?.split(" ")[0] || "Perfil"}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              className="group p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 active:scale-[0.97] cursor-pointer"
              style={{ transition: "transform 160ms var(--ease-out), color 180ms ease, background-color 180ms ease" }}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════════════════════════════
          2. MOBILE APP HUD (Interfaz de App Nativa Desacoplada, SIN "Inicio")
         ═══════════════════════════════════════════════════════════════════════ */}
      <header className="md:hidden w-full border-b border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-neutral-950/90 backdrop-blur-xl sticky top-0 z-50 transition-colors duration-200">
        <div className="w-full px-3 h-14 flex items-center justify-between">
          {/* Izquierda: Punto de foco + Título del módulo activo de la app */}
          <Link
            href={`/${locale}?home=1`}
            aria-label="Ir a la pantalla principal de YOU GOT THIS"
            className="flex items-center gap-2.5 pl-1 min-w-0 min-h-[44px] focus:outline-none active:scale-[0.98]"
            style={{ transition: "transform 160ms var(--ease-out)" }}
          >
            <BrandFlatDot size={16} className="w-4 h-4" />
            <span className="font-heading font-black text-sm tracking-tight uppercase text-neutral-950 dark:text-white truncate">
              {activeMobileTitle}
            </span>
          </Link>

          {/* Derecha: Buzón IA + Acceso rápido a Perfil (44x44) + Botón Menú Hamburguesa (44x44) */}
          <div className="flex items-center gap-1 shrink-0">
            <FacetNotificationInbox />
            <Link
              href={`/${locale}/account/profile`}
              aria-label="Perfil y Preferencias"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full active:scale-[0.95]"
              style={{ transition: "transform 160ms var(--ease-out)" }}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Perfil"
                  className={`w-7 h-7 rounded-full object-cover ${
                    isProfileActive ? "ring-2 ring-neutral-950 dark:ring-white" : ""
                  }`}
                />
              ) : (
                <span
                  className={`w-7 h-7 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center ${
                    isProfileActive ? "ring-2 ring-neutral-950 dark:ring-white" : ""
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Cerrar menú de app" : "Abrir menú de app"}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-[0.95] cursor-pointer"
              style={{ transition: "transform 160ms var(--ease-out), background-color 180ms ease" }}
            >
              <div className="w-5 h-3.5 relative flex flex-col justify-center gap-1.5">
                <span
                  className={`w-full h-[1.75px] rounded-full bg-current origin-center ${
                    mobileMenuOpen ? "rotate-45 translate-y-[4px]" : ""
                  }`}
                  style={{ transition: "transform 240ms var(--ease-drawer)" }}
                />
                <span
                  className={`w-full h-[1.75px] rounded-full bg-current origin-center ${
                    mobileMenuOpen ? "-rotate-45 -translate-y-[3.5px]" : ""
                  }`}
                  style={{ transition: "transform 240ms var(--ease-drawer)" }}
                />
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Backdrop del menú hamburguesa móvil */}
      <div
        onClick={() => setMobileMenuOpen(false)}
        className={`md:hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-40 ${
          mobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        style={{ transition: "opacity 220ms var(--ease-out)" }}
        aria-hidden="true"
      />

      {/* Panel Desplegable del Menú Hamburguesa Móvil (origin-top-right, >=0.96 scale) */}
      <aside
        aria-label="Menú de la aplicación móvil"
        className={`md:hidden fixed inset-x-3 top-16 z-50 rounded-[1.5rem] p-1.5 bg-neutral-200/70 dark:bg-white/[0.08] ring-1 ring-black/[0.08] dark:ring-white/[0.12] shadow-lg origin-top-right overflow-hidden ${
          mobileMenuOpen
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 -translate-y-1.5 scale-[0.96] pointer-events-none"
        }`}
        style={{
          transition: "opacity 240ms var(--ease-drawer), transform 240ms var(--ease-drawer)",
        }}
      >
        <div className="rounded-[calc(1.5rem-0.375rem)] bg-white dark:bg-neutral-950 p-4 space-y-4 max-h-[calc(100dvh-5.5rem)] overflow-y-auto">
          {/* Identidad YOU GOT THIS + Usuario */}
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200/70 dark:border-white/10">
            <Link
              href={`/${locale}?home=1`}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 focus:outline-none active:scale-[0.98]"
            >
              <BrandFlatDot size={14} className="w-3.5 h-3.5" />
              <span className="font-heading font-black text-xs tracking-[-0.02em] uppercase text-neutral-950 dark:text-white">
                YOU GOT THIS
              </span>
            </Link>
            <span className="text-[11px] font-sans text-neutral-500 truncate max-w-[140px]">
              {userData?.firstName || user?.displayName || user?.email}
            </span>
          </div>

          {/* Módulos de Navegación App Móvil (stagger 35ms on open, SIN selector tema/idioma y SIN "Inicio" web) */}
          <nav className="space-y-1.5">
            {mobileNavItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  style={{
                    transition:
                      "opacity 240ms var(--ease-out), transform 240ms var(--ease-out), background-color 180ms ease",
                    transitionDelay: mobileMenuOpen ? `${idx * 35}ms` : "0ms",
                  }}
                  className={`flex items-center justify-between p-3 rounded-xl active:scale-[0.985] ${
                    mobileMenuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5"
                  } ${
                    item.active
                      ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-sm"
                      : "bg-neutral-50/80 dark:bg-neutral-900/50 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        item.active
                          ? "bg-white/15 dark:bg-neutral-950/10"
                          : "bg-white dark:bg-neutral-800 border border-neutral-200/70 dark:border-white/10"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-heading font-bold text-xs uppercase tracking-wider truncate">
                        {item.label}
                      </p>
                      <p
                        className={`text-[11px] font-sans truncate ${
                          item.active
                            ? "text-white/75 dark:text-neutral-950/70"
                            : "text-neutral-500 dark:text-neutral-400"
                        }`}
                      >
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 shrink-0 opacity-60" />
                </Link>
              );
            })}
          </nav>

          {/* Pie del drawer: Cerrar sesión */}
          <div className="pt-2 border-t border-neutral-200/70 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowLogoutConfirm(true);
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-heading font-bold uppercase tracking-wider text-red-600 dark:text-red-400 bg-red-50/80 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 active:scale-[0.98] cursor-pointer"
              style={{ transition: "transform 160ms var(--ease-out), background-color 180ms ease" }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar Sesión</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Modal de Confirmación de Cierre de Sesión (Double-Bezel + .ygt-modal-enter) */}
      {showLogoutConfirm && (
        <div className="ygt-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="ygt-modal-enter p-1.5 rounded-[1.75rem] bg-neutral-200/70 dark:bg-white/10 ring-1 ring-black/10 dark:ring-white/15 max-w-sm w-full shadow-lg">
            <div className="rounded-[calc(1.75rem-0.375rem)] bg-white dark:bg-neutral-950 p-6 sm:p-7 space-y-5">
              <div className="space-y-2 text-center">
                <h3 className="text-lg font-heading font-black uppercase text-neutral-950 dark:text-white">
                  ¿Cerrar sesión?
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 font-sans leading-relaxed">
                  Tu progreso y dimensiones están guardados en tu cuenta privada. Puedes volver a entrar cuando quieras.
                </p>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-heading font-bold uppercase text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-[0.97] cursor-pointer"
                  style={{ transition: "transform 160ms var(--ease-out), background-color 180ms ease" }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-red-600 text-white text-xs font-heading font-bold uppercase hover:bg-red-700 active:scale-[0.97] flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  style={{ transition: "transform 160ms var(--ease-out), background-color 180ms ease" }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Salir</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
