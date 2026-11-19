"use client";

import { createContext, useContext, useState, useEffect, useMemo } from "react";
import { usePathname } from "next/navigation";
import defaultStoreConfig from "@/config/store.config";
import { subscribeStoreSettings, filterStoreConfigByScope } from "@/services/settings";

const LEGAL_OR_ADMIN_PATH_SEGMENTS = [
  "/aviso-legal",
  "/privacy",
  "/terms",
  "/returns",
  "/cancellations",
  "/claims",
  "/shipping",
  "/cookies",
  "/admin",
  "/account/orders",
];

function resolveScopeFromPathname(pathname = "") {
  if (!pathname || typeof pathname !== "string") return "public";
  const lower = pathname.toLowerCase();
  return LEGAL_OR_ADMIN_PATH_SEGMENTS.some((seg) => lower.includes(seg)) ? "legal" : "public";
}

const StoreConfigContext = createContext(filterStoreConfigByScope(defaultStoreConfig, "public"));

export function StoreConfigProvider({ children, initialConfig }) {
  const pathname = usePathname();
  const activeScope = useMemo(() => resolveScopeFromPathname(pathname), [pathname]);

  const [rawConfig, setRawConfig] = useState(() => initialConfig || defaultStoreConfig);

  useEffect(() => {
    const unsub = subscribeStoreSettings(
      (updated) => {
        if (updated && typeof updated === "object") {
          setRawConfig((prev) => ({ ...prev, ...updated }));
          if (updated.storeName && typeof document !== "undefined") {
            document.title = updated.storeName;
          }
        }
      },
      { scope: activeScope }
    );

    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [activeScope]);

  const scopedConfig = useMemo(
    () => filterStoreConfigByScope(rawConfig, activeScope),
    [rawConfig, activeScope]
  );

  // Mantener document.title sincronizado con el nombre actual
  useEffect(() => {
    if (scopedConfig?.storeName && typeof document !== "undefined") {
      document.title = scopedConfig.storeName;
    }
  }, [scopedConfig?.storeName]);

  return (
    <StoreConfigContext.Provider value={scopedConfig}>
      {children}
    </StoreConfigContext.Provider>
  );
}

export function useStoreConfig() {
  const context = useContext(StoreConfigContext);
  const cfg = context || filterStoreConfigByScope(defaultStoreConfig, "public");
  if (cfg && typeof cfg === "object" && !("storeConfig" in cfg)) {
    try {
      Object.defineProperty(cfg, "storeConfig", {
        get() {
          return this;
        },
        configurable: true,
        enumerable: false,
      });
    } catch {
      // ignore
    }
  }
  return cfg;
}

export default StoreConfigContext;
