// components/admin/AdminCartBlockedModal.jsx
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import useI18n from "@/hooks/useI18n";

export default function AdminCartBlockedModal() {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const { locale } = useI18n();

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener("open-admin-cart-blocked", handleOpen);
    return () => window.removeEventListener("open-admin-cart-blocked", handleOpen);
  }, []);

  if (!isOpen) return null;

  const handleGoToAdmin = () => {
    setIsOpen(false);
    router.push(`/${locale || 'es-ES'}/admin`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-blocked-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/75 backdrop-blur-sm transition-all"
    >
      <div 
        className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-neutral-200 text-center space-y-5 relative overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra superior decorativa monochrome */}
        <div className="absolute top-0 inset-x-0 h-1.5 bg-neutral-900" />

        {/* Icono corporativo seguro */}
        <div className="w-16 h-16 rounded-2xl bg-neutral-100 border border-neutral-200 flex items-center justify-center mx-auto text-2xl shadow-inner">
          🛡️
        </div>

        {/* Badge identificador */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 border border-neutral-200 text-[11px] font-bold uppercase tracking-wider text-neutral-800">
          <span className="w-1.5 h-1.5 rounded-full bg-neutral-900" />
          <span>Modo Administrador</span>
        </div>

        {/* Título */}
        <div className="space-y-1.5">
          <h2 id="admin-blocked-title" className="text-lg sm:text-xl font-extrabold text-neutral-900 tracking-tight">
            Acción no disponible para administradores
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
            Como administrador de la tienda, tienes acceso completo a la gestión de productos, catálogo y pedidos.
            Para garantizar la integridad y trazabilidad comercial, <strong>no es posible añadir artículos a la cesta ni realizar pedidos</strong> desde una cuenta con privilegios de administrador.
          </p>
        </div>

        {/* Tarjeta informativa de prueba */}
        <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200/80 text-left text-xs text-neutral-700 space-y-1">
          <p className="font-semibold text-neutral-900 flex items-center gap-1.5">
            <span>💡</span> ¿Deseas probar el flujo de compra?
          </p>
          <p className="text-[11px] text-neutral-500 leading-normal">
            Utiliza una cuenta de usuario estándar o abre una ventana de incógnito para simular la experiencia completa de un cliente sin interferencias.
          </p>
        </div>

        {/* Botones de acción */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleGoToAdmin}
            className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs sm:text-sm font-bold shadow-xs transition-all active:scale-[0.98] cursor-pointer"
          >
            Ir al Panel Admin
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="w-full sm:w-auto py-3 px-5 rounded-xl border border-neutral-300 text-neutral-700 hover:bg-neutral-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
