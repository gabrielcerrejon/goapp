"use client";
import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useLocale } from "next-intl";
import { useAuth } from "./AuthContext";
import { formatCurrency as baseFormatCurrency, convertPrice, USD_EXCHANGE_RATE } from "@/lib/utils/formatCurrency";
import { getUserRealtime, updateUserProfile } from "@/services/users";
import * as devAdapter from "@/lib/dev/adapter";

const CurrencyContext = createContext();

export function CurrencyProvider({ children, initialCurrency = "EUR" }) {
  const { user, isAdmin } = useAuth();
  let currentLocale = "es-ES";
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    currentLocale = useLocale() || "es-ES";
  } catch (e) {
    currentLocale = "es-ES";
  }

  const [currency, setCurrencyState] = useState(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("store_currency");
      if (saved) return saved.toUpperCase() === "USD" ? "USD" : "EUR";
    }
    return initialCurrency === "USD" ? "USD" : "EUR";
  });

  // Escuchar evento personalizado de cambio de moneda
  useEffect(() => {
    const handleCustomChange = (e) => {
      if (e.detail) {
        setCurrencyState(e.detail.toUpperCase() === "USD" ? "USD" : "EUR");
      }
    };
    window.addEventListener("currency_changed", handleCustomChange);
    return () => window.removeEventListener("currency_changed", handleCustomChange);
  }, []);

  // Sincronizar moneda con el usuario activo o lectura local
  useEffect(() => {
    if (!user) {
      const saved = typeof window !== "undefined" ? localStorage.getItem("store_currency") : null;
      if (saved) {
        setCurrencyState(saved === "USD" ? "USD" : "EUR");
      }
      return;
    }

    // 1. Si el objeto user ya tiene moneda
    if (user.currency) {
      setCurrencyState(user.currency === "USD" ? "USD" : "EUR");
    }

    // 2. Escuchar cambios en tiempo real del perfil del usuario
    let unsubscribe;
    if (user.uid) {
      unsubscribe = getUserRealtime(user.uid, (userData) => {
        if (userData?.currency) {
          setCurrencyState(userData.currency === "USD" ? "USD" : "EUR");
        } else if (isAdmin) {
          const storeSettings = devAdapter.getDoc ? devAdapter.getDoc("settings", "store_config") : null;
          if (storeSettings?.currency) {
            setCurrencyState(storeSettings.currency.toUpperCase() === "USD" ? "USD" : "EUR");
          }
        }
      });
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid, isAdmin]);

  // Escuchar evento de cambio de usuario en dev
  useEffect(() => {
    const handleDevUserChanged = () => {
      const activeDev = devAdapter.getDevUser ? devAdapter.getDevUser() : null;
      if (activeDev?.currency) {
        setCurrencyState(activeDev.currency === "USD" ? "USD" : "EUR");
      }
    };

    window.addEventListener("dev_user_changed", handleDevUserChanged);
    return () => window.removeEventListener("dev_user_changed", handleDevUserChanged);
  }, []);

  const changeCurrency = useCallback(async (newCurrency) => {
    const validCurrency = (newCurrency || "EUR").toUpperCase() === "USD" ? "USD" : "EUR";
    setCurrencyState(validCurrency);

    if (typeof window !== "undefined") {
      localStorage.setItem("store_currency", validCurrency);
      document.cookie = `store_currency=${validCurrency}; path=/; max-age=31536000; SameSite=Lax`;
      window.dispatchEvent(new CustomEvent("currency_changed", { detail: validCurrency }));
    }

    if (user?.uid) {
      try {
        await updateUserProfile(user.uid, { currency: validCurrency });
      } catch (err) {
        console.error("Error updating user currency preference:", err);
      }
    }
  }, [user]);

  const formatCurrency = useCallback((amountCents, overrideLocale) => {
    return baseFormatCurrency(amountCents, currency, overrideLocale || currentLocale);
  }, [currency, currentLocale]);

  const convertAmount = useCallback((amountCents) => {
    return convertPrice(amountCents, currency);
  }, [currency]);

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        changeCurrency,
        formatCurrency,
        convertAmount,
        currencySymbol: currency === "USD" ? "$" : "€",
        exchangeRate: USD_EXCHANGE_RATE,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (!context) {
    return {
      currency: "EUR",
      changeCurrency: () => {},
      formatCurrency: (cents, overrideLocale) => baseFormatCurrency(cents, "EUR", overrideLocale || "es-ES"),
      convertAmount: (cents) => cents,
      currencySymbol: "€",
      exchangeRate: USD_EXCHANGE_RATE,
    };
  }
  return context;
}
