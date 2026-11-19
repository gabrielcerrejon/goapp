"use client";

import React, { useState } from "react";
import { AlertTriangle, ShieldAlert, Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { clearAllProducts } from "@/services/products";
import toast from "react-hot-toast";

export default function ClearCatalogModal({ isOpen, onClose, onSuccess, productCount = 0 }) {
  const { user } = useAuth();
  const [adminCodes, setAdminCodes] = useState(["", "", "", ""]);
  const [showSecretWords, setShowSecretWords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (!isOpen) return null;

  const handleCodeChange = (index, value) => {
    setErrorMessage("");
    const newCodes = [...adminCodes];
    newCodes[index] = value;
    setAdminCodes(newCodes);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setAdminCodes(["", "", "", ""]);
    setErrorMessage("");
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    const cleanedCodes = adminCodes.map((c) => c.trim());
    if (cleanedCodes.some((c) => !c)) {
      setErrorMessage("Debes introducir las 4 palabras secretas de administrador.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Verificando claves y vaciando catálogo...");

    try {
      await clearAllProducts(user, cleanedCodes);
      toast.success("Catálogo vaciado por completo con autorización de administrador.", { id: toastId, duration: 4500 });
      setAdminCodes(["", "", "", ""]);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error("[ClearCatalogModal] Error al vaciar catálogo:", err);
      const msg = err.message || "Las 4 claves de administrador son incorrectas.";
      setErrorMessage(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isFormComplete = adminCodes.every((c) => c.trim().length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-rose-200/80 p-6 sm:p-7 space-y-5 relative"
        role="dialog"
        aria-modal="true"
      >
        {/* Encabezado de Advertencia */}
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Protección de Seguridad: Vaciar Catálogo
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Esta acción purgará los {productCount > 0 ? `${productCount} productos` : "productos"} de la base de datos y archivará sus artículos en Stripe. No es posible deshacer esta operación.
            </p>
          </div>
        </div>

        {/* Banner de protección contra missclicks */}
        <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-[11px] text-amber-900 leading-relaxed flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Para prevenir clics accidentales, introduce las <strong>4 claves maestras de administrador</strong> (clave1, clave2, clave3, clave4) configuradas en la colección de seguridad de Firestore.
          </span>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 leading-tight">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-2.5">
            {[
              { label: "Palabra secreta 1 (clave1)", placeholder: "Primera palabra clave" },
              { label: "Palabra secreta 2 (clave2)", placeholder: "Segunda palabra clave" },
              { label: "Palabra secreta 3 (clave3)", placeholder: "Tercera palabra clave" },
              { label: "Palabra secreta 4 (clave4)", placeholder: "Cuarta palabra clave" },
            ].map((item, idx) => (
              <div key={idx}>
                <label 
                  htmlFor={`clear-catalog-key-${idx + 1}`} 
                  className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1"
                >
                  {item.label}
                </label>
                <input
                  id={`clear-catalog-key-${idx + 1}`}
                  type={showSecretWords ? "text" : "password"}
                  value={adminCodes[idx]}
                  onChange={(e) => handleCodeChange(idx, e.target.value)}
                  placeholder={item.placeholder}
                  autoComplete="off"
                  spellCheck="false"
                  disabled={isSubmitting}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all font-mono"
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowSecretWords(!showSecretWords)}
              disabled={isSubmitting}
              className="text-xs text-slate-500 hover:text-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {showSecretWords ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Ocultar palabras</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Mostrar palabras</span>
                </>
              )}
            </button>
            <span className="text-[11px] text-slate-400">
              4/4 claves requeridas
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isFormComplete || isSubmitting}
              className="px-5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-full shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verificando y vaciando...</span>
                </>
              ) : (
                <span>Confirmar y Vaciar Catálogo</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
