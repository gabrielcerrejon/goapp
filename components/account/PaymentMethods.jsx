"use client";

import { useState, useEffect, useRef } from "react";
import useI18n from "@/hooks/useI18n";
import { PaymentMethodBadge } from "@/components/shared/PaymentLogos";
import StripeAddPaymentMethod from "@/components/stripe/StripeAddPaymentMethod";

const BRAND_GRADIENTS = {
  visa: "from-[#1a1f71] to-[#0a1128]",
  mastercard: "from-[#1f1f2e] to-[#0f111a]",
  amex: "from-[#006fcf] to-[#002f6c]",
  discover: "from-[#c2410c] to-[#7c2d12]",
  diners: "from-[#004a97] to-[#002244]",
  jcb: "from-[#0e428c] to-[#072146]",
  unionpay: "from-[#991b1b] to-[#450a0a]",
  apple: "from-[#000000] to-[#1a1a1a]",
  google: "from-[#202124] to-[#111111]",
  bizum: "from-[#007077] to-[#00484d]",
  card: "from-[#1f2937] to-[#111827]",
};

// ─── i18n helpers ──────────────────────────────────────────────────
const T = {
  "es-ES": {
    title: "Métodos de Pago",
    subtitle: "Gestiona tus tarjetas y métodos guardados para agilizar tus compras",
    emptyTitle: "No tienes tarjetas guardadas",
    emptyDesc: "Añade una tarjeta para agilizar tus compras. Tus datos se procesan de forma privada y con encriptación de extremo a extremo.",
    addFirst: "Añadir tarjeta",
    addNew: "Añadir nueva tarjeta",
    default: "Predeterminada",
    setDefault: "Hacer predeterminada",
    settingDefault: "Actualizando...",
    delete: "Eliminar",
    deleting: "Eliminando...",
    expires: "Caduca",
    confirmDelete: "¿Eliminar este método de pago?",
    confirmDeleteDesc: "Esta acción desvinculará la tarjeta de tu cuenta y no se podrá deshacer.",
    cancel: "Cancelar",
    confirm: "Sí, eliminar",
    secureNote: "Cifrado bancario de extremo a extremo",
    applePayInfoTitle: "Apple Pay & Google Pay",
    applePayInfoDesc: "Disponibles directamente en el checkout en dispositivos compatibles con Touch ID o Face ID. No requieren ser registrados previamente aquí.",
    securityNoticeTitle: "Protección Financiera Certificada",
    securityNoticeDesc: "Tus datos nunca tocan nuestros servidores. Están tokenizados directamente con certificación bancaria PCI-DSS Nivel 1.",
  },
  "en-US": {
    title: "Payment Methods",
    subtitle: "Manage your saved payment methods for faster checkout",
    emptyTitle: "No saved cards",
    emptyDesc: "Add a card to speed up your checkout. Your details are processed privately with end-to-end encryption.",
    addFirst: "Add card",
    addNew: "Add new card",
    default: "Default",
    setDefault: "Set as default",
    settingDefault: "Updating...",
    delete: "Delete",
    deleting: "Deleting...",
    expires: "Expires",
    confirmDelete: "Delete this payment method?",
    confirmDeleteDesc: "This will remove the payment method from your account and cannot be undone.",
    cancel: "Cancel",
    confirm: "Yes, delete",
    secureNote: "End-to-end encrypted banking",
    applePayInfoTitle: "Apple Pay & Google Pay",
    applePayInfoDesc: "Available directly during checkout on compatible devices using Touch ID or Face ID. No manual pre-registration required here.",
    securityNoticeTitle: "Certified Financial Security",
    securityNoticeDesc: "Your card details never touch our servers. They are tokenized directly with PCI-DSS Level 1 certification.",
  },
  "fr-FR": {
    title: "Moyens de Paiement",
    subtitle: "Gérez vos moyens de paiement enregistrés pour accélérer vos commandes",
    emptyTitle: "Aucune carte enregistrée",
    emptyDesc: "Ajoutez une carte pour accélérer vos commandes. Vos données sont chiffrées de bout en bout de façon privée.",
    addFirst: "Ajouter une carte",
    addNew: "Ajouter une nouvelle carte",
    default: "Par défaut",
    setDefault: "Définir par défaut",
    settingDefault: "Mise à jour...",
    delete: "Supprimer",
    deleting: "Suppression...",
    expires: "Expire",
    confirmDelete: "Supprimer ce moyen de paiement ?",
    confirmDeleteDesc: "Cette action dissociera la carte de votre compte et ne peut être annulée.",
    cancel: "Annuler",
    confirm: "Oui, supprimer",
    secureNote: "Chiffrement de bout en bout",
    applePayInfoTitle: "Apple Pay & Google Pay",
    applePayInfoDesc: "Disponibles directement lors du paiement sur les appareils compatibles avec Touch ID ou Face ID.",
    securityNoticeTitle: "Sécurité Financière Certifiée",
    securityNoticeDesc: "Vos coordonnées bancaires ne touchent jamais nos serveurs et sont tokenisées au standard PCI-DSS Niveau 1.",
  },
};

// ─── SECURITY SHIELD ICON ──────────────────────────────────────────
function SecurityShield() {
  return (
    <div className="relative w-16 h-16 mx-auto mb-4">
      <div className="absolute inset-0 rounded-full bg-emerald-500/10 animate-pulse" />
      <div className="absolute inset-1.5 rounded-full bg-white dark:bg-neutral-900 border border-emerald-500/20 flex items-center justify-center shadow-xs">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-600 dark:text-emerald-400">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      </div>
    </div>
  );
}

// ─── WALLET ILLUSTRATION ───────────────────────────────────────────
function WalletIllustration() {
  return (
    <div className="relative w-full max-w-[240px] mx-auto mb-6 h-[130px]">
      <div
        className="absolute top-2 left-1/2 -translate-x-[60%] w-[150px] h-[90px] rounded-xl bg-gradient-to-br from-neutral-300 to-neutral-400 dark:from-neutral-800 dark:to-neutral-700 opacity-40 shadow-sm"
        style={{ transform: "translate(-60%, 0) rotate(-6deg)" }}
      />
      <div
        className="absolute top-4 left-1/2 -translate-x-1/2 w-[170px] h-[100px] rounded-xl bg-gradient-to-br from-neutral-900 to-[#0a1128] border border-white/10 shadow-lg flex flex-col justify-between p-3.5"
      >
        <div className="flex justify-between items-start">
          <div className="w-7 h-5 rounded bg-amber-400/80 shadow-2xs" />
          <div className="h-5 w-auto">
            <PaymentMethodBadge brand="visa" className="h-4 w-auto brightness-200" />
          </div>
        </div>
        <div>
          <div className="text-white/60 text-[9px] font-mono tracking-widest mb-0.5">•••• •••• •••• 4242</div>
          <div className="text-[8px] text-white/40 uppercase tracking-wider font-semibold">MÉTODO GUARDADO</div>
        </div>
      </div>
    </div>
  );
}

// ─── DELETE CONFIRM MODAL ──────────────────────────────────────────
function DeleteConfirm({ t, onCancel, onConfirm, isDeleting }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      style={{ animation: "fadeOverlay 200ms cubic-bezier(0.23, 1, 0.32, 1)" }}
    >
      <div
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7 max-w-sm w-full shadow-2xl"
        style={{ animation: "scaleIn 250ms cubic-bezier(0.23, 1, 0.32, 1)" }}
      >
        <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center justify-center mx-auto mb-4 text-rose-600">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
          </svg>
        </div>
        <h3 className="text-center text-base sm:text-lg font-bold text-neutral-900 dark:text-white mb-1.5">
          {t.confirmDelete}
        </h3>
        <p className="text-center text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mb-6 leading-relaxed">
          {t.confirmDeleteDesc}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs sm:text-sm font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs sm:text-sm font-bold text-white transition-colors shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isDeleting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{t.deleting}</span>
              </>
            ) : (
              <span>{t.confirm}</span>
            )}
          </button>
        </div>
      </div>
      <style jsx>{`
        @keyframes fadeOverlay {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.96) translateY(6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}

// ─── PAYMENT CARD COMPONENT (OFFICIAL GRAPHICS & INTUITIVE CONTROLS) ───
function PaymentCard({ method, index, t, isDefault, onSetDefault, onDelete }) {
  const [isUpdating, setIsUpdating] = useState(false);
  const brand = String(method.displayBrand || method.wallet || method.brand || method.card?.brand || method.type || "card").toLowerCase();
  const gradient = BRAND_GRADIENTS[brand] || BRAND_GRADIENTS.card;

  const last4 = method.last4 || method.card?.last4 || (method.cardNumberMasked ? method.cardNumberMasked.slice(-4) : "••••");
  const expMonth = method.expMonth || method.card?.exp_month;
  const expYear = method.expYear || method.card?.exp_year;
  const isWallet = Boolean(method.wallet || brand.includes("apple") || brand.includes("google"));

  const handleMakeDefault = async () => {
    if (isDefault || isUpdating) return;
    setIsUpdating(true);
    try {
      await onSetDefault(method.id);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div
      className="group relative"
      style={{ animation: `cardEnter 400ms cubic-bezier(0.23, 1, 0.32, 1) ${index * 60}ms both` }}
    >
      <div className={`p-1 rounded-2xl ${isDefault ? "bg-neutral-900/10 dark:bg-white/15 ring-2 ring-neutral-900 dark:ring-white shadow-sm" : "bg-neutral-100 dark:bg-neutral-800/60 ring-1 ring-neutral-200 dark:ring-neutral-700/60"} transition-all duration-300 hover:shadow-md`}>
        <div className="relative overflow-hidden rounded-[calc(1rem-2px)] bg-white dark:bg-neutral-900">
          
          {/* Tarjeta Visual con el Logo Oficial */}
          <div className={`h-[130px] sm:h-[140px] bg-gradient-to-br ${gradient} relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between text-white select-none`}>
            {/* Trama sutil decorativa */}
            <div
              className="absolute inset-0 opacity-[0.07] pointer-events-none"
              style={{
                backgroundImage: "radial-gradient(circle at 25% 75%, white 1px, transparent 1px), radial-gradient(circle at 75% 25%, white 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
            />

            {/* Cabecera de la tarjeta: Logo Oficial + Badge Default */}
            <div className="relative z-10 flex justify-between items-start gap-2">
              <div className="p-1.5 bg-white/95 dark:bg-neutral-900/90 rounded-lg shadow-sm border border-white/20 inline-flex items-center justify-center shrink-0">
                <PaymentMethodBadge brand={brand} className="h-6 w-auto max-w-[50px] object-contain" />
              </div>

              {isDefault ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-bold bg-white/25 text-white backdrop-blur-xs border border-white/40 shadow-2xs flex items-center gap-1">
                  <span>★</span>
                  <span>{t.default}</span>
                </span>
              ) : isWallet ? (
                <span className="px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wider font-semibold bg-white/10 text-white/80 border border-white/20">
                  WALLET
                </span>
              ) : (
                <span className="text-[9px] text-white/50 uppercase tracking-widest font-mono">
                  MÉTODO GUARDADO
                </span>
              )}
            </div>

            {/* Cuerpo de la tarjeta: Número enmascarado y marca */}
            <div className="relative z-10">
              <p className="text-sm sm:text-base font-mono tracking-[0.2em] text-white/90 font-medium drop-shadow-xs">
                •••• •••• •••• {last4}
              </p>
              <div className="flex items-center justify-between mt-1">
                <span className="text-[10px] text-white/60 uppercase tracking-wider font-semibold">
                  {brand.toUpperCase()}
                </span>
                {expMonth && expYear && (
                  <span className="text-[10px] text-white/70 font-mono">
                    {String(expMonth).padStart(2, "0")}/{String(expYear).slice(-2)}
                  </span>
                )}
              </div>
            </div>

            {/* Brillo dinámico en hover */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-[cubic-bezier(0.23,1,0.32,1)] pointer-events-none" />
          </div>

          {/* Barra inferior de gestión intuitiva: Acciones directas y accesibles */}
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-neutral-50/80 dark:bg-neutral-900 border-t border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400 truncate">
                {expMonth && expYear ? `${t.expires}: ${String(expMonth).padStart(2, "0")}/${expYear}` : "Verificada"}
              </span>
            </div>

            {/* Acciones claras e intuitivas */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!isDefault && (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={handleMakeDefault}
                  className="px-2.5 py-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  title={t.setDefault}
                >
                  {isUpdating ? t.settingDefault : t.setDefault}
                </button>
              )}

              <button
                type="button"
                onClick={() => onDelete(method.id)}
                className="p-1.5 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                title={t.delete}
                aria-label={t.delete}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes cardEnter {
          from { opacity: 0; transform: translateY(12px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
}

// ─── MAIN EXPORT ───────────────────────────────────────────────────
export default function PaymentMethods({
  methods = [],
  isLoading,
  onAdd,
  onDelete,
  onSetDefault,
}) {
  const { locale } = useI18n();
  const t = T[locale] || T["en-US"];
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(deleteTarget);
    } catch (e) {
      console.error("[PaymentMethods] Delete error:", e);
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-3">
        <div className="w-8 h-8 border-2 border-neutral-900 dark:border-white border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-neutral-500 font-medium">Cargando métodos de pago...</p>
      </div>
    );
  }

  // ── ESTADO: FORMULARIO DE AÑADIR MÉTODO ABIERTO ────────────────────
  if (showForm) {
    return (
      <div className="max-w-xl mx-auto py-2">
        <StripeAddPaymentMethod
          onSuccess={async (setupIntent) => {
            setShowForm(false);
            if (typeof onAdd === "function") await onAdd(setupIntent);
          }}
          onCancel={() => setShowForm(false)}
        />
      </div>
    );
  }

  // ── ESTADO: BILLETERA VACÍA ──────────────────────────────────────
  if (!methods || methods.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-6 text-center" style={{ animation: "emptyIn 500ms cubic-bezier(0.23, 1, 0.32, 1)" }}>
        <WalletIllustration />
        <h3 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-white tracking-tight mb-2">
          {t.emptyTitle}
        </h3>
        <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 max-w-sm mb-6 leading-relaxed">
          {t.emptyDesc}
        </p>

        {/* Tarjeta informativa de Apple Pay & Google Pay */}
        <div className="w-full max-w-md p-4 mb-6 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/80 dark:border-neutral-700/80 text-left space-y-2">
          <div className="flex items-center gap-2">
            <span className="p-1 bg-white dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-700 inline-flex">
              <PaymentMethodBadge brand="apple" className="h-3.5 w-auto" />
            </span>
            <span className="p-1 bg-white dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-700 inline-flex">
              <PaymentMethodBadge brand="google" className="h-3.5 w-auto" />
            </span>
            <p className="text-xs font-bold text-neutral-900 dark:text-white">
              {t.applePayInfoTitle}
            </p>
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {t.applePayInfoDesc}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="group py-1.5 border-b border-black/25 dark:border-white/25 hover:border-neutral-950 dark:hover:border-white text-neutral-950 dark:text-white text-xs sm:text-sm font-heading uppercase tracking-wider font-bold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <span>{t.addFirst}</span>
          <svg className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>

        <style jsx>{`
          @keyframes emptyIn {
            from { opacity: 0; transform: translateY(16px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}</style>
      </div>
    );
  }

  // ── ESTADO: LISTA DE TARJETAS GUARDADAS ──────────────────────────
  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            <span className="border-l border-black/30 dark:border-white/30 pl-2 text-[10px] font-mono uppercase tracking-wider font-bold text-neutral-700 dark:text-neutral-300">
              {methods.length} {methods.length === 1 ? "tarjeta guardada" : "tarjetas guardadas"}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-neutral-500 dark:text-neutral-400">
              · Tarjetas verificadas
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-white tracking-tight">
            {t.title}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            {t.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="group self-start sm:self-auto py-1.5 border-b border-black/25 dark:border-white/25 hover:border-neutral-950 dark:hover:border-white text-neutral-950 dark:text-white text-xs sm:text-sm font-heading uppercase tracking-wider font-bold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <span>{t.addNew}</span>
          <svg className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      {/* Grid de Tarjetas Guardadas */}
      <div className="grid gap-4 sm:grid-cols-2">
        {methods.map((method, idx) => (
          <PaymentCard
            key={method.id}
            method={method}
            index={idx}
            t={t}
            isDefault={method.isDefault}
            onSetDefault={onSetDefault}
            onDelete={(id) => setDeleteTarget(id)}
          />
        ))}
      </div>

      {/* Tarjeta explicativa de Apple Pay & Google Pay y seguridad financiera */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-800 text-left space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="p-1 bg-white dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-700 inline-flex">
              <PaymentMethodBadge brand="apple" className="h-3.5 w-auto" />
            </span>
            <span className="p-1 bg-white dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-700 inline-flex">
              <PaymentMethodBadge brand="google" className="h-3.5 w-auto" />
            </span>
            <p className="text-xs font-bold text-neutral-900 dark:text-white">
              {t.applePayInfoTitle}
            </p>
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {t.applePayInfoDesc}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-800 text-left space-y-1.5">
          <p className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
            <span>🛡️</span>
            <span>{t.securityNoticeTitle}</span>
          </p>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {t.securityNoticeDesc}
          </p>
        </div>
      </div>

      {/* Modal de confirmación de eliminación */}
      {deleteTarget && (
        <DeleteConfirm
          t={t}
          isDeleting={isDeleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
        />
      )}
    </div>
  );
}
