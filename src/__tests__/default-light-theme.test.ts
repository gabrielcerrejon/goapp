import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import defaultStoreConfig from "../../config/store.config.js";

const ROOT = path.resolve(__dirname, "../..");

function runZeroFoucScript({
  pathname = "/es-ES",
  storedTheme = null,
  cookieTheme = null,
  prefersDark = true,
  isMobileUA = false,
  innerWidth = 1280,
}: {
  pathname?: string;
  storedTheme?: string | null;
  cookieTheme?: string | null;
  prefersDark?: boolean;
  isMobileUA?: boolean;
  innerWidth?: number;
}) {
  const layoutSrc = fs.readFileSync(path.join(ROOT, "app/[locale]/layout.js"), "utf8");
  const scriptMatch = layoutSrc.match(/Zero-FOUC Theme Script[\s\S]*?__html:\s*`([\s\S]*?)`\s*,?\s*\}\}/);
  expect(scriptMatch).toBeTruthy();

  const rawScript = scriptMatch![1]
    .replace(/\$\{initialStoreConfig\.themeLightTone \|\| "#ffffff"\}/g, "#ffffff")
    .replace(/\$\{initialStoreConfig\.themeDarkTone \|\| "#09090b"\}/g, "#09090b")
    .replace(/\$\{savedTheme\}/g, "light");

  const classSet = new Set<string>();
  const styleProps: Record<string, string> = {};
  const documentMock = {
    cookie: cookieTheme ? `store_theme=${encodeURIComponent(cookieTheme)}` : "",
    documentElement: {
      classList: {
        add: (c: string) => classSet.add(c),
        remove: (c: string) => classSet.delete(c),
      },
      style: {
        colorScheme: "",
        setProperty: (k: string, v: string) => {
          styleProps[k] = v;
        },
      },
    },
  };

  const windowMock = {
    location: { pathname, search: "" },
    innerWidth,
    matchMedia: (q: string) => ({
      matches: q.includes("prefers-color-scheme: dark") ? prefersDark : false,
    }),
  };

  const localStorageMock = {
    getItem: (k: string) => (k === "store_theme" ? storedTheme : null),
  };

  const navigatorMock = {
    userAgent: isMobileUA ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile" : "Mozilla/5.0 (X11; Linux x86_64)",
  };

  const fn = new Function("window", "document", "localStorage", "navigator", rawScript);
  fn(windowMock, documentMock, localStorageMock, navigatorMock);

  return {
    hasDarkClass: classSet.has("dark"),
    colorScheme: documentMock.documentElement.style.colorScheme,
    mainBg: styleProps["--main-bg"],
  };
}

describe("Default light theme preset for visitors and users", () => {
  it("config/store.config.js presets defaultTheme to 'light'", () => {
    expect(defaultStoreConfig.defaultTheme).toBe("light");
  });

  it("app/[locale]/layout.js sets SSR preset to 'light' and removes mobile dark override from Zero-FOUC script", () => {
    const layoutSrc = fs.readFileSync(path.join(ROOT, "app/[locale]/layout.js"), "utf8");

    expect(layoutSrc).toContain("const savedTheme = 'light';");
    expect(layoutSrc).toContain("const isDarkInitial = false;");
    expect(layoutSrc).not.toContain("isMobile ? 'dark'");
    expect(layoutSrc).not.toContain("isMobile && !userExplicitChoice");
  });

  it("Zero-FOUC script renders light mode for visitors on both desktop and mobile even if OS prefers dark", () => {
    const desktopVisitor = runZeroFoucScript({ isMobileUA: false, innerWidth: 1440, prefersDark: true });
    expect(desktopVisitor.hasDarkClass).toBe(false);
    expect(desktopVisitor.colorScheme).toBe("light");

    const mobileVisitor = runZeroFoucScript({ isMobileUA: true, innerWidth: 390, prefersDark: true });
    expect(mobileVisitor.hasDarkClass).toBe(false);
    expect(mobileVisitor.colorScheme).toBe("light");
  });

  it("Zero-FOUC script applies dark mode ONLY when explicitly saved as 'dark' or 'system' (with dark OS)", () => {
    const explicitDark = runZeroFoucScript({ storedTheme: "dark", isMobileUA: true, prefersDark: false });
    expect(explicitDark.hasDarkClass).toBe(true);
    expect(explicitDark.colorScheme).toBe("dark");

    const explicitCookieDark = runZeroFoucScript({ cookieTheme: "dark", isMobileUA: false, prefersDark: false });
    expect(explicitCookieDark.hasDarkClass).toBe(true);
    expect(explicitCookieDark.colorScheme).toBe("dark");

    const explicitSystemDarkOS = runZeroFoucScript({ storedTheme: "system", prefersDark: true });
    expect(explicitSystemDarkOS.hasDarkClass).toBe(true);

    const explicitSystemLightOS = runZeroFoucScript({ storedTheme: "system", prefersDark: false });
    expect(explicitSystemLightOS.hasDarkClass).toBe(false);

    const explicitLight = runZeroFoucScript({ storedTheme: "light", prefersDark: true });
    expect(explicitLight.hasDarkClass).toBe(false);
  });

  it("contexts/ThemeContext.jsx defaults to 'light' for visitors/users and syncs explicit profile preferences cleanly", () => {
    const ctxSrc = fs.readFileSync(path.join(ROOT, "contexts/ThemeContext.jsx"), "utf8");

    expect(ctxSrc).toContain('initialTheme = "light"');
    expect(ctxSrc).not.toContain('if (isMobile) {\n        return "dark";');
    expect(ctxSrc).not.toContain('if (!saved && isMobile) return "dark"');
    expect(ctxSrc).toContain("hasExplicitProfileTheme");
    expect(ctxSrc).toContain('const profileTheme = hasExplicitProfileTheme ? userData.theme : "light";');
    expect(ctxSrc).toContain('localStorage.setItem("store_theme", userData.theme)');
    expect(ctxSrc).toContain('localStorage.removeItem("store_theme")');
  });

  it("app/[locale]/admin/layout.jsx restores 'light' fallback when leaving admin without explicit choice", () => {
    const adminLayoutSrc = fs.readFileSync(path.join(ROOT, "app/[locale]/admin/layout.jsx"), "utf8");
    expect(adminLayoutSrc).toContain("localStorage.getItem('store_theme') || 'light'");
  });
});
