"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthContext";
import { getUserRealtime, updateUserProfile } from "@/services/users";
import * as devAdapter from "@/lib/dev/adapter";
import { useStoreConfig } from "./StoreConfigContext";
import {
  DEFAULT_ACCENT_COLOR,
  VALID_ACCENT_COLOR_IDS,
  getAccentCssVars,
  buildAccentFaviconDataUri,
} from "@/lib/constants/accentColors";

const ThemeContext = createContext();

export function ThemeProvider({ children, initialTheme = "light" }) {
  const authContext = useAuth();
  const user = authContext?.user;
  const storeConfig = useStoreConfig();
  const pathname = usePathname();
  const prevUidRef = useRef(null);

  const lightTone = storeConfig?.themeLightTone || "#ffffff";
  const darkTone = storeConfig?.themeDarkTone || "#09090b";

  // 1. Estado inicial del tema ('light' | 'dark' | 'system')
  // El tema claro es siempre el preset para visitantes y usuarios salvo cambio expreso en su perfil.
  const [theme, setThemeState] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("store_theme");
      if (saved && ["light", "dark", "system"].includes(saved)) {
        return saved;
      }
    }
    return initialTheme && ["light", "dark", "system"].includes(initialTheme) ? initialTheme : "light";
  });

  // 1b. Estado del color favorito / identidad visual (6 colores, azul como base)
  const [accentColor, setAccentColorState] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const paramAccent = new URLSearchParams(window.location.search).get("accent");
        if (paramAccent && VALID_ACCENT_COLOR_IDS.includes(paramAccent)) {
          return paramAccent;
        }
      } catch (_) {}
      const saved = localStorage.getItem("ygt_accent_color");
      if (saved && VALID_ACCENT_COLOR_IDS.includes(saved)) {
        return saved;
      }
    }
    return DEFAULT_ACCENT_COLOR;
  });

  // 2. Estado resuelto del tema ('light' | 'dark')
  const [resolvedTheme, setResolvedTheme] = useState(() => {
    const fallbackTheme = initialTheme && ["light", "dark", "system"].includes(initialTheme) ? initialTheme : "light";
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("store_theme");
      const effectiveChoice = (saved && ["light", "dark", "system"].includes(saved)) ? saved : fallbackTheme;
      if (effectiveChoice === "dark") return "dark";
      if (effectiveChoice === "light") return "light";
      if (effectiveChoice === "system") {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
    }
    return fallbackTheme === "dark" ? "dark" : "light";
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

  // 3b. Aplicar CSS variables del color favorito + favicon dinámico al documento
  const applyAccentToDOM = useCallback((accentId) => {
    if (typeof document === "undefined") return;
    const isCurrentAdmin = typeof window !== "undefined" && (window.location.pathname.includes('/admin') || Boolean(pathname?.includes('/admin')));
    const effectiveId = isCurrentAdmin || !VALID_ACCENT_COLOR_IDS.includes(accentId)
      ? DEFAULT_ACCENT_COLOR
      : accentId;

    const root = document.documentElement;
    root.dataset.accent = effectiveId;
    const vars = getAccentCssVars(effectiveId);
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }

    // Actualizar favicons dinámicamente para reflejar el logo liso en el color elegido
    try {
      const customHref = buildAccentFaviconDataUri(effectiveId);
      const iconLinks = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
      iconLinks.forEach((link) => {
        if (!link.dataset.baseHref) {
          link.dataset.baseHref = link.getAttribute("href") || "";
        }
        link.setAttribute("type", "image/svg+xml");
        link.setAttribute("sizes", "any");
        link.setAttribute("href", customHref);
      });

      const head = document.head;
      if (head) {
        const existingDynamic = document.getElementById("ygt-dynamic-favicon");
        if (existingDynamic) {
          existingDynamic.setAttribute("href", customHref);
        } else {
          const dynLink = document.createElement("link");
          dynLink.id = "ygt-dynamic-favicon";
          dynLink.rel = "icon";
          dynLink.type = "image/svg+xml";
          dynLink.sizes = "any";
          dynLink.href = customHref;
          head.appendChild(dynLink);
        }
      }
    } catch (_) {}
  }, [pathname]);

  // Re-aplicar cuando cambie de ruta (ej. entrar o salir del área de administración)
  useEffect(() => {
    applyThemeToDOM(resolvedTheme);
    applyAccentToDOM(accentColor);
  }, [pathname, resolvedTheme, accentColor, applyThemeToDOM, applyAccentToDOM]);

  // 4b. Cambiar y persistir color favorito global
  const setAccentColor = useCallback(async (newAccent) => {
    if (!VALID_ACCENT_COLOR_IDS.includes(newAccent)) return;
    setAccentColorState(newAccent);
    applyAccentToDOM(newAccent);

    if (typeof window !== "undefined") {
      localStorage.setItem("ygt_accent_color", newAccent);
      document.cookie = `ygt_accent_color=${newAccent}; path=/; max-age=31536000; SameSite=Lax`;
      window.dispatchEvent(new CustomEvent("accent_color_changed", { detail: { accentColor: newAccent } }));
    }

    if (user?.uid) {
      try {
        await updateUserProfile(user.uid, { accentColor: newAccent });
      } catch (err) {
        console.warn("[ThemeContext] Error syncing user accent color:", err);
      }
    }
  }, [user, applyAccentToDOM]);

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

  // 8. Escuchar eventos externos de cambio de tema/color (ej. otras pestañas o componentes)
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
    const handleAccentChange = (e) => {
      if (e.detail?.accentColor && VALID_ACCENT_COLOR_IDS.includes(e.detail.accentColor)) {
        setAccentColorState(e.detail.accentColor);
        applyAccentToDOM(e.detail.accentColor);
      }
    };
    window.addEventListener("theme_changed", handleCustomChange);
    window.addEventListener("accent_color_changed", handleAccentChange);
    return () => {
      window.removeEventListener("theme_changed", handleCustomChange);
      window.removeEventListener("accent_color_changed", handleAccentChange);
    };
  }, [applyThemeToDOM, applyAccentToDOM]);

  // 9. Sincronizar preferencia guardada del perfil del usuario si existe;
  //    si el usuario no tiene tema guardado en su perfil o cierra sesión, el preset es 'light'.
  useEffect(() => {
    if (!user?.uid) {
      if (prevUidRef.current) {
        prevUidRef.current = null;
        setThemeState("light");
        setResolvedTheme("light");
        applyThemeToDOM("light");
        if (typeof window !== "undefined") {
          localStorage.removeItem("store_theme");
          document.cookie = "store_theme=; path=/; max-age=0; SameSite=Lax";
        }
      }
      return;
    }

    prevUidRef.current = user.uid;
    let unsubscribe;
    try {
      unsubscribe = getUserRealtime(user.uid, (userData) => {
        if (!userData) return;

        const hasExplicitProfileTheme = userData.theme && ["light", "dark", "system"].includes(userData.theme);
        const profileTheme = hasExplicitProfileTheme ? userData.theme : "light";

        setThemeState(profileTheme);
        let effective = profileTheme;
        if (profileTheme === "system") {
          effective = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }
        setResolvedTheme(effective);
        applyThemeToDOM(effective);

        if (typeof window !== "undefined") {
          if (hasExplicitProfileTheme) {
            localStorage.setItem("store_theme", userData.theme);
            document.cookie = `store_theme=${userData.theme}; path=/; max-age=31536000; SameSite=Lax`;
          } else {
            localStorage.removeItem("store_theme");
            document.cookie = "store_theme=; path=/; max-age=0; SameSite=Lax";
          }
        }

        if (userData?.accentColor && VALID_ACCENT_COLOR_IDS.includes(userData.accentColor)) {
          setAccentColorState(userData.accentColor);
          applyAccentToDOM(userData.accentColor);
          if (typeof window !== "undefined") {
            localStorage.setItem("ygt_accent_color", userData.accentColor);
            document.cookie = `ygt_accent_color=${userData.accentColor}; path=/; max-age=31536000; SameSite=Lax`;
          }
        }
      });
    } catch (_) {}

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid, applyThemeToDOM, applyAccentToDOM]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme, accentColor, setAccentColor }}>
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
