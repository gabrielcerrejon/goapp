"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import PaymentMethods from "@/components/account/PaymentMethods";
import {
  getPaymentMethodsRealtime,
  deletePaymentMethod,
  setDefaultPaymentMethod,
} from "@/services/paymentMethods";
import toast from "react-hot-toast";
import useI18n from "@/hooks/useI18n";

export default function PaymentMethodsPage() {
  const { user } = useAuth();
  const { locale } = useI18n();
  const [methods, setMethods] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) {
      setMethods([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    // Sincronizar métodos de pago guardados directamente desde Stripe
    if (typeof user.getIdToken === "function") {
      user.getIdToken().then((token) => {
        fetch("/api/stripe/payment-methods", {
          headers: { Authorization: `Bearer ${token}` },
        }).catch((e) => console.warn("[PaymentMethodsPage] Stripe sync error:", e));
      }).catch(() => {});
    }

    const unsubscribe = getPaymentMethodsRealtime(
      user.uid,
      (data) => {
        setMethods(data || []);
        setIsLoading(false);
      },
      (error) => {
        console.error("[PaymentMethodsPage] Realtime error:", error);
        setIsLoading(false);
      }
    );

    return () => {
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [user?.uid]);

  const handleAdd = async (setupIntent) => {
    if (!user?.uid) return;
    try {
      // Sincronizar inmediatamente la nueva tarjeta desde Stripe
      if (typeof user.getIdToken === "function") {
        const token = await user.getIdToken();
        const res = await fetch("/api/stripe/payment-methods", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.paymentMethods)) {
            setMethods(data.paymentMethods);
          }
        }
      }
      toast.success(
        locale === "es-ES"
          ? "Método de pago guardado correctamente en Stripe"
          : locale === "fr-FR"
          ? "Carte enregistrée avec succès dans Stripe"
          : "Payment method saved securely in Stripe"
      );
    } catch (e) {
      console.error("[PaymentMethodsPage] Add error:", e);
      toast.error(
        locale === "es-ES"
          ? "Error al sincronizar el método de pago"
          : "Error syncing payment method"
      );
    }
  };

  const handleDelete = async (methodId) => {
    if (!user?.uid) return;
    const previousMethods = [...methods];
    // Optimistic update
    setMethods((prev) => prev.filter((m) => m.id !== methodId));

    try {
      await deletePaymentMethod(user.uid, methodId);
      toast.success(
        locale === "es-ES"
          ? "Método de pago eliminado de Stripe"
          : locale === "fr-FR"
          ? "Carte supprimée de Stripe"
          : "Payment method detached from Stripe"
      );
    } catch (e) {
      console.error("[PaymentMethodsPage] Delete error:", e);
      setMethods(previousMethods);
      toast.error(
        locale === "es-ES"
          ? "Error al eliminar el método de pago"
          : "Failed to delete payment method"
      );
    }
  };

  const handleSetDefault = async (methodId) => {
    if (!user?.uid) return;
    const previousMethods = [...methods];
    // Optimistic update
    setMethods((prev) =>
      prev.map((m) => ({
        ...m,
        isDefault: m.id === methodId,
      }))
    );

    try {
      await setDefaultPaymentMethod(user.uid, methodId);
      toast.success(
        locale === "es-ES"
          ? "Método de pago predeterminado actualizado"
          : locale === "fr-FR"
          ? "Moyen de paiement par défaut mis à jour"
          : "Default payment method updated"
      );
    } catch (e) {
      console.error("[PaymentMethodsPage] SetDefault error:", e);
      setMethods(previousMethods);
      toast.error(
        locale === "es-ES"
          ? "Error al cambiar el método predeterminado"
          : "Failed to update default payment method"
      );
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 p-6 md:p-8 shadow-xs border border-neutral-200/80 dark:border-neutral-800 rounded-3xl">
      <PaymentMethods
        methods={methods}
        isLoading={isLoading}
        onAdd={handleAdd}
        onDelete={handleDelete}
        onSetDefault={handleSetDefault}
      />
    </div>
  );
}
