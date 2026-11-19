"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthContext";
import { getUserRealtime, updateUserProfile } from "@/services/users";
import * as devAdapter from "@/lib/dev/adapter";
import { useStoreConfig } from "./StoreConfigContext";

const ThemeContext = createContext();

export function ThemeProvider({ children, initialTheme = "system" }) {
  const authContext = useAuth();
  const user = authContext?.user;
  const storeConfig = useStoreConfig();
  const pathname = usePathname();

  const lightTone = storeConfig?.themeLightTone || "#ffffff";
  const darkTone = storeConfig?.themeDarkTone || "#09090b";

  // 1. Estado inicial del tema ('light' | 'dark' | 'system')
  const [theme, setThemeState] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("store_theme");
      if (saved && ["light", "dark", "system"].includes(saved)) {
        return saved;
      }
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768;
      if (isMobile) {
        return "dark";
      }
    }
    return initialTheme;
  });

  // 2. Estado resuelto del tema ('light' | 'dark')
  const [resolvedTheme, setResolvedTheme] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("store_theme");
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768;
      if (!saved && isMobile) return "dark";
      if (saved === "dark") return "dark";
      if (saved === "light") return "light";
      if (theme === "dark") return "dark";
      if (theme === "light") return "light";
      if (isMobile) return "dark";
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return initialTheme === "dark" ? "dark" : "light";
  });

  // 3. Función auxiliar para aplicar las clases CSS y variables del tema al documento
  const applyThemeToDOM = useCallback((effectiveResolved) => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const isCurrentAdmin = typeof window !== "undefined" && (window.location.pathname.includes('/admin') || Boolean(pathname?.includes('/admin')));

    // El área de administración siempre debe mantenerse en tema claro
    if (isCurrentAdmin) {
      root.classList.remove("dark");
      root.style.setProperty("--main-bg", lightTone);
      root.style.setProperty("--main-fg", "#09090b");
      root.style.colorScheme = "light";
      return;
    }

    if (effectiveResolved === "dark") {
      root.classList.add("dark");
      root.style.setProperty("--main-bg", darkTone);
      root.style.setProperty("--main-fg", "#f4f4f5");
      root.style.colorScheme = "dark";
    } else {
      root.classList.remove("dark");
      root.style.setProperty("--main-bg", lightTone);
      root.style.setProperty("--main-fg", "#09090b");
      root.style.colorScheme = "light";
    }
  }, [darkTone, lightTone, pathname]);

  // Re-aplicar cuando cambie de ruta (ej. entrar o salir del área de administración)
  useEffect(() => {
    applyThemeToDOM(resolvedTheme);
  }, [pathname, resolvedTheme, applyThemeToDOM]);

  // 4. Cambiar y persistir el tema
  const setTheme = useCallback(async (newTheme) => {
    if (!["light", "dark", "system"].includes(newTheme)) return;
    setThemeState(newTheme);

    let effectiveResolved = newTheme;
    if (newTheme === "system") {
      effectiveResolved = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    setResolvedTheme(effectiveResolved);
    applyThemeToDOM(effectiveResolved);

    if (typeof window !== "undefined") {
      localStorage.setItem("store_theme", newTheme);
      document.cookie = `store_theme=${newTheme}; path=/; max-age=31536000; SameSite=Lax`;
      window.dispatchEvent(new CustomEvent("theme_changed", { detail: { theme: newTheme, resolvedTheme: effectiveResolved } }));
    }

    if (user?.uid) {
      try {
        await updateUserProfile(user.uid, { theme: newTheme });
      } catch (err) {
        console.warn("[ThemeContext] Error syncing user theme preference:", err);
      }
    }
  }, [user, applyThemeToDOM]);

  // 5. Alternador rápido entre claro y oscuro con animación de onda circular View Transition
  const toggleTheme = useCallback((event) => {
    const next = resolvedTheme === "dark" ? "light" : "dark";

    // Fallback estándar si el navegador no soporta View Transitions o si el usuario prefiere movimiento reducido
    if (
      typeof document === "undefined" ||
      !document.startViewTransition ||
      (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      setTheme(next);
      return;
    }

    // Coordenadas del origen de la animación (el botón presionado)
    let x = typeof window !== "undefined" ? window.innerWidth / 2 : 0;
    let y = 0;

    if (event) {
      if (typeof event.clientX === "number" && typeof event.clientY === "number" && (event.clientX !== 0 || event.clientY !== 0)) {
        x = event.clientX;
        y = event.clientY;
      } else if (event.currentTarget && typeof event.currentTarget.getBoundingClientRect === "function") {
        const rect = event.currentTarget.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      } else if (event.target && typeof event.target.getBoundingClientRect === "function") {
        const rect = event.target.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
    }

    const endRadius = Math.hypot(
      Math.max(x, (typeof window !== "undefined" ? window.innerWidth : 1000) - x),
      Math.max(y, (typeof window !== "undefined" ? window.innerHeight : 1000) - y)
    );

    const transition = document.startViewTransition(() => {
      flushSync(() => {
        setTheme(next);
      });
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`
          ],
        },
        {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    }).catch(() => {});
  }, [resolvedTheme, setTheme]);

  // 6. Efecto para escuchar cambios en la preferencia del sistema operativo si theme === 'system'
  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = (e) => {
      if (theme === "system") {
        const effective = e.matches ? "dark" : "light";
        setResolvedTheme(effective);
        applyThemeToDOM(effective);
      }
    };

    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [theme, applyThemeToDOM]);

  // 7. Efecto inicial y al cambiar `theme` para asegurar que el DOM coincide
  useEffect(() => {
    let effective = theme;
    if (theme === "system") {
      effective = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    setResolvedTheme(effective);
    applyThemeToDOM(effective);
  }, [theme, applyThemeToDOM]);

  // 8. Escuchar eventos externos de cambio de tema (ej. otras pestañas o componentes)
  useEffect(() => {
    const handleCustomChange = (e) => {
      if (e.detail?.theme) {
        setThemeState(e.detail.theme);
        if (e.detail.resolvedTheme) {
          setResolvedTheme(e.detail.resolvedTheme);
          applyThemeToDOM(e.detail.resolvedTheme);
        }
      }
    };
    window.addEventListener("theme_changed", handleCustomChange);
    return () => window.removeEventListener("theme_changed", handleCustomChange);
  }, [applyThemeToDOM]);

  // 9. Sincronizar preferencia guardada del perfil del usuario si existe
  useEffect(() => {
    if (!user?.uid) return;

    let unsubscribe;
    try {
      unsubscribe = getUserRealtime(user.uid, (userData) => {
        if (userData?.theme && ["light", "dark", "system"].includes(userData.theme)) {
          setThemeState(userData.theme);
          let effective = userData.theme;
          if (userData.theme === "system") {
            effective = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
          }
          setResolvedTheme(effective);
          applyThemeToDOM(effective);
        }
      });
    } catch (_) {}

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid, applyThemeToDOM]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

export default ThemeContext;
