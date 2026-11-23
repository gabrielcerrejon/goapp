"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";
import useTheme from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { resolveAvatarUrl, resolveAvatarId } from "@/lib/constants/avatars";
import { compressImageToSquare } from "@/services/avatars";
import { ACCENT_COLORS, DEFAULT_ACCENT_COLOR } from "@/lib/constants/accentColors";
import { Camera, Trash2, RotateCcw, Download, ShieldCheck, AlertTriangle, Sun, Moon, Monitor, Globe, Palette, Check, User } from "lucide-react";
import toast from "react-hot-toast";
import ProfilePushAndOutlookSection from "@/components/account/ProfilePushAndOutlookSection";

export default function ProfileForm({ user: propUser, initialData, onSubmit }) {
  const { user: authUser, claimAdminRole } = useAuth();
  const user = propUser || authUser;
  const profile = initialData || user || {};
  const { currency, changeCurrency } = useCurrency();
  const { t, locale, changeLocale } = useI18n();
  const { theme, setTheme, accentColor, setAccentColor } = useTheme();
  const router = useRouter();

  const [formData, setFormData] = useState({
    firstName: profile.firstName || "",
    lastName: profile.lastName || "",
    phone: profile.phone || "",
    country: profile.country || "",
    currency: profile.currency || currency || "EUR",
    language: profile.language || locale || "es-ES",
    accentColor: profile.accentColor || accentColor || DEFAULT_ACCENT_COLOR,
    avatarUrl: resolveAvatarUrl(profile.avatarUrl),
    avatarId: resolveAvatarId(profile.avatarId, profile.avatarUrl),
    notificaciones_email: profile.notificaciones_email ?? profile.preferences?.notificaciones_email ?? profile.preferences?.notifications ?? true,
    preferences: {
      newsletter: profile.preferences?.newsletter ?? false,
      notifications: profile.notificaciones_email ?? profile.preferences?.notificaciones_email ?? profile.preferences?.notifications ?? true,
    }
  });

  const [isSaving, setIsSaving] = useState(false);
  const isDirtyRef = useRef(false);
  const lastHydratedSigRef = useRef("");
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const photoInputRef = useRef(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminCodes, setAdminCodes] = useState(["", "", "", ""]);
  const [showSecretWords, setShowSecretWords] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [adminMsg, setAdminMsg] = useState({ error: "", success: "" });
  const [isExporting, setIsExporting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      if (!user || typeof user.getIdToken !== 'function') return;
      const token = await user.getIdToken();
      const res = await fetch('/api/user/profile?export=true', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Error al generar la exportación');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data.exportData || data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mis-datos-puro-reset-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Datos personales exportados en formato JSON (Art. 20 RGPD)');
    } catch (err) {
      toast.error('No se pudo exportar la información');
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      if (!user || typeof user.getIdToken !== 'function') return;
      const token = await user.getIdToken();
      const res = await fetch('/api/user/profile', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Error al tramitar la eliminación');
      toast.success('Cuenta eliminada conforme al Art. 17 RGPD');
      setTimeout(() => {
        window.location.href = `/${locale || 'es-ES'}`;
      }, 1500);
    } catch (err) {
      toast.error(err.message || 'Error al eliminar la cuenta');
      setIsDeleting(false);
    }
  };

  const handleAdminCodeChange = (index, value) => {
    const newCodes = [...adminCodes];
    newCodes[index] = value;
    setAdminCodes(newCodes);
  };

  const handleClaimAdmin = async () => {
    setAdminMsg({ error: "", success: "" });
    if (adminCodes.some(c => !c.trim())) {
      setAdminMsg({ error: t("Admin.words_required", "Debes completar las 4 palabras secretas.") });
      return;
    }
    setIsClaiming(true);
    try {
      await claimAdminRole(adminCodes.map(c => c.trim()));
      setAdminMsg({ success: t("Admin.claim_success", "¡Permisos de Administrador activados con éxito! Redirigiendo al panel...") });
      setTimeout(() => {
        setShowAdminModal(false);
        router.push(`/${locale}/admin`);
      }, 1500);
    } catch (err) {
      setAdminMsg({ error: err.message || t("Admin.claim_error", "Error al verificar las claves secretas") });
    } finally {
      setIsClaiming(false);
    }
  };

  const handleOpenAdminModal = async () => {
    setShowAdminModal(true);
    setAdminMsg({ error: "", success: "" });
    try {
      if (user && typeof user.getIdToken === 'function') {
        const token = await user.getIdToken();
        fetch('/api/auth/init-admin-keys', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          }
        }).catch((err) => console.warn("Init keys notice:", err));
      }
    } catch (e) {
      console.warn("Error executing init-admin-keys:", e);
    }
  };

  useEffect(() => {
    const source = initialData || (user ? { email: user.email, displayName: user.displayName } : null);
    if (!source) return;

    const derivedFirst =
      source.firstName !== undefined
        ? source.firstName
        : source.displayName?.split(" ")[0] || "";
    const derivedLast =
      source.lastName !== undefined
        ? source.lastName
        : source.displayName?.split(" ").slice(1).join(" ") || "";

    const sig = JSON.stringify({
      uid: source.uid || source.id || "",
      firstName: derivedFirst,
      lastName: derivedLast,
      phone: source.phone ?? "",
      country: source.country ?? "",
      currency: source.currency || "",
      language: source.language || "",
      accentColor: source.accentColor || "",
      avatarId: source.avatarId || "",
      updatedAtMs: source.updatedAtMs || "",
    });

    if (sig === lastHydratedSigRef.current || isDirtyRef.current) return;

    lastHydratedSigRef.current = sig;
    setFormData((prev) => ({
      ...prev,
      firstName: derivedFirst ?? "",
      lastName: derivedLast ?? "",
      phone: source.phone ?? prev.phone ?? "",
      country: source.country ?? prev.country ?? "",
      currency: source.currency || currency || "EUR",
      language: source.language || locale || "es-ES",
      accentColor: source.accentColor || accentColor || DEFAULT_ACCENT_COLOR,
      avatarUrl: resolveAvatarUrl(source.avatarUrl),
      avatarId: resolveAvatarId(source.avatarId, source.avatarUrl),
      notificaciones_email:
        source.notificaciones_email ??
        source.preferences?.notificaciones_email ??
        source.preferences?.notifications ??
        true,
      preferences: {
        newsletter: source.preferences?.newsletter ?? false,
        notifications:
          source.notificaciones_email ??
          source.preferences?.notificaciones_email ??
          source.preferences?.notifications ??
          true,
      },
    }));
  }, [initialData, user, currency, locale, accentColor]);

  const handleSaveAvatar = async (url, id) => {
    const updated = {
      ...formData,
      avatarUrl: url,
      avatarId: id,
    };
    setFormData(updated);
    isDirtyRef.current = false;
    if (onSubmit) {
      await onSubmit(updated);
    }
  };

  const handlePhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const compressedDataUrl = await compressImageToSquare(file, 256, 0.85);
      await handleSaveAvatar(compressedDataUrl, "custom-upload");
    } catch (err) {
      toast.error(err?.message || "No se pudo procesar la foto de perfil.");
    } finally {
      setIsUploadingPhoto(false);
      if (e.target) e.target.value = "";
    }
  };

  const handleRemovePhoto = async () => {
    await handleSaveAvatar("", "");
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    isDirtyRef.current = true;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Si cambia la moneda en el desplegable, aplicar de inmediato a la web
    if (name === "currency") {
      changeCurrency(value);
    }
  };

  const handleTogglePreference = (key) => {
    isDirtyRef.current = true;
    setFormData((prev) => {
      const newVal = !prev.preferences?.[key];
      const updated = {
        ...prev,
        preferences: {
          ...prev.preferences,
          [key]: newVal,
        },
      };
      if (key === 'notifications') {
        updated.notificaciones_email = newVal;
        updated.preferences.notificaciones_email = newVal;
      }
      return updated;
    });
  };

  const handleSubmitInternal = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSubmit(formData);
      isDirtyRef.current = false;
      lastHydratedSigRef.current = "";
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmitInternal} className="w-full max-w-4xl space-y-6">
        {/* Sección: Foto de Perfil */}
        <div className="p-4 sm:p-5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] backdrop-blur-xl border border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4 font-sans">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoFileChange}
            disabled={isUploadingPhoto}
            className="hidden"
            aria-label="Seleccionar foto de perfil desde tu dispositivo"
          />
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isUploadingPhoto}
              className="relative group shrink-0 focus:outline-hidden cursor-pointer rounded-full"
              title="Haz clic para subir o cambiar tu foto de perfil"
            >
              {formData.avatarUrl ? (
                <img
                  src={formData.avatarUrl}
                  alt="Foto de perfil"
                  className="w-16 h-16 rounded-full object-cover border border-black/15 dark:border-white/20 transition-transform group-hover:scale-105 bg-white dark:bg-neutral-900"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/80 dark:border-white/15 flex items-center justify-center text-neutral-500 dark:text-neutral-300 transition-transform group-hover:scale-105">
                  <User className="w-7 h-7" strokeWidth={1.6} />
                </div>
              )}
              <div className="absolute inset-0 rounded-full bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-5 h-5 drop-shadow-sm" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 p-1 shadow-xs">
                <Camera className="w-3 h-3" />
              </span>
            </button>

            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-bold text-neutral-900 dark:text-white">
                  {formData.firstName || user?.displayName || "Tu Cuenta"}
                </span>
                <span className="ygt-glass-pill text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
                  {formData.avatarUrl ? "Foto de perfil" : "Sin foto"}
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {user?.email || ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            {formData.avatarUrl && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                disabled={isUploadingPhoto}
                className="ygt-glass-btn min-h-[34px] px-3 py-1.5 text-xs font-sans font-semibold text-neutral-600 dark:text-neutral-300 gap-1.5"
                title="Quitar tu foto de perfil"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Quitar foto</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isUploadingPhoto}
              className="ygt-glass-btn min-h-[34px] px-3.5 py-1.5 text-xs font-heading uppercase tracking-wider font-bold gap-1.5"
            >
              <Camera className="w-3.5 h-3.5 opacity-80" />
              <span>
                {isUploadingPhoto
                  ? "Procesando..."
                  : formData.avatarUrl
                  ? "Cambiar foto"
                  : "Subir foto"}
              </span>
            </button>
          </div>
        </div>

        {/* Información Básica */}
        <div className="space-y-4">
          <div>
          <label className="block text-sm font-medium text-gray-700">
            {t("Account.email", "Correo Electrónico")}
          </label>
          <input 
            type="email" 
            value={profile.email || user?.email || ""} 
            readOnly 
            className="mt-1 block w-full rounded-md border-gray-300 bg-gray-50 border px-3 py-2 text-sm text-gray-500 cursor-not-allowed" 
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t("Account.first_name", "Nombre")}
            </label>
            <input 
              type="text" 
              name="firstName" 
              value={formData.firstName} 
              onChange={handleChange} 
              className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t("Account.last_name", "Apellidos")}
            </label>
            <input 
              type="text" 
              name="lastName" 
              value={formData.lastName} 
              onChange={handleChange} 
              className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" 
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">
            {t("Account.phone", "Teléfono")}
          </label>
          <input 
            type="tel" 
            name="phone" 
            value={formData.phone} 
            onChange={handleChange} 
            className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" 
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-neutral-300">
              {t("Account.country", "País")}
            </label>
            <input 
              type="text" 
              name="country" 
              value={formData.country} 
              onChange={handleChange} 
              className="mt-1 block w-full rounded-xl border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white border px-3.5 py-2.5 text-sm focus:border-neutral-900 dark:focus:border-white focus:outline-none transition-colors" 
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-neutral-300">
              {t("Account.language", "Idioma")}
            </label>
            <select 
              name="language" 
              value={formData.language} 
              onChange={(e) => {
                handleChange(e);
                if (e.target.value && e.target.value !== locale) {
                  changeLocale(e.target.value);
                }
              }} 
              className="mt-1 block w-full rounded-xl border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white border px-3.5 py-2.5 text-sm font-medium focus:border-neutral-900 dark:focus:border-white focus:outline-none cursor-pointer shadow-2xs transition-colors"
            >
              <option value="es-ES">🇪🇸 Castellano (Español)</option>
              <option value="en-US">🇬🇧 English (Inglés)</option>
              <option value="fr-FR">🇫🇷 Français (Francés)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Preferencias de Apariencia (Tema Claro / Oscuro) */}
      <div className="pt-6 border-t border-neutral-200/80 dark:border-white/10">
        <div className="flex items-center gap-2 mb-2">
          <Sun className="w-5 h-5 text-neutral-700 dark:text-neutral-300" />
          <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
            Apariencia y Tema de la App
          </h3>
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
          Elige el aspecto visual de tu aplicación (el tema solo se modifica desde aquí).
        </p>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {[
            { id: "light", label: "Claro", icon: Sun },
            { id: "dark", label: "Oscuro", icon: Moon },
            { id: "system", label: "Sistema", icon: Monitor },
          ].map((opt) => {
            const Icon = opt.icon;
            const isSelected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-xs font-heading font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  isSelected
                    ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-neutral-950 dark:border-white shadow-sm"
                    : "bg-neutral-50 dark:bg-neutral-900/60 text-neutral-600 dark:text-neutral-400 border-neutral-200/80 dark:border-white/10 hover:border-neutral-400 dark:hover:border-white/25 hover:text-neutral-950 dark:hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Preferencias de Color Favorito (6 colores globales: barras, logo, formas 3D y favicon) */}
      <div className="pt-6 border-t border-neutral-200/80 dark:border-white/10">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
              Color Favorito de Identidad
            </h3>
          </div>
          <span className="ygt-glass-pill ygt-glass-pill-accent text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5">
            {ACCENT_COLORS.find((c) => c.id === (accentColor || formData.accentColor))?.name || "Azul"}
          </span>
        </div>
        <p className="text-xs font-sans text-neutral-500 dark:text-neutral-400 mb-4">
          Personaliza las barras, las figuras geométricas, el logotipo minimalista, el favicon y todos los acentos visuales del portal.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {ACCENT_COLORS.map((colorOpt) => {
            const activeAccent = accentColor || formData.accentColor || DEFAULT_ACCENT_COLOR;
            const isSelected = activeAccent === colorOpt.id;
            return (
              <button
                key={colorOpt.id}
                type="button"
                onClick={() => {
                  setFormData((prev) => ({ ...prev, accentColor: colorOpt.id }));
                  setAccentColor(colorOpt.id);
                }}
                aria-pressed={isSelected}
                className={`group flex items-center justify-between gap-2.5 py-2.5 px-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-neutral-950 dark:border-white shadow-sm"
                    : "bg-neutral-50/90 dark:bg-neutral-900/60 text-neutral-800 dark:text-neutral-200 border-neutral-200/80 dark:border-white/10 hover:border-neutral-400 dark:hover:border-white/25"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full shrink-0 transition-transform duration-200 group-hover:scale-110"
                    style={{
                      backgroundColor: colorOpt.cyl.main,
                    }}
                  />
                  <div className="min-w-0">
                    <span className="block text-xs font-heading font-bold uppercase tracking-wider truncate">
                      {colorOpt.name}
                    </span>
                    {colorOpt.tag && (
                      <span
                        className={`block text-[10px] font-sans font-medium uppercase tracking-wider ${
                          isSelected
                            ? "text-white/75 dark:text-neutral-950/70"
                            : "text-neutral-400 dark:text-neutral-500"
                        }`}
                      >
                        {colorOpt.tag}
                      </span>
                    )}
                  </div>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0 opacity-90" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Suscripciones y Comunicaciones */}
      <div className="pt-6 border-t border-neutral-200/80 dark:border-white/10">
        <div className="flex items-center gap-2 mb-2">
          <svg className="w-5 h-5 text-neutral-700 dark:text-neutral-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
            {t("Account.subscriptions_title", "Notificaciones de Progreso y Hábitos")}
          </h3>
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
          {t("Account.subscriptions_subtitle", "Gestiona cómo y cuándo quieres recibir recordatorios de tus facetas y sincronizaciones.")}
        </p>

        <div className="space-y-3">
          {/* Toggle Newsletter / Alertas */}
          <div className="flex items-center justify-between p-4 bg-neutral-50/80 dark:bg-neutral-900/50 border border-neutral-200/80 dark:border-white/10 rounded-2xl transition-colors">
            <div className="pr-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                  {t("Account.newsletter_title", "Recordatorios de Objetivos & Hábitos")}
                </span>
                {formData.preferences?.newsletter && (
                  <span className="ygt-glass-pill ygt-glass-pill-success px-2.5 py-0.5 text-[11px] font-semibold">
                    {t("Common.active", "Activo")}
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                {t("Account.newsletter_desc", "Recibe alertas y recordatorios diarios sobre tus tareas pendientes y compromisos.")}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={formData.preferences?.newsletter}
              onClick={() => handleTogglePreference('newsletter')}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                formData.preferences?.newsletter ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white dark:bg-neutral-950 shadow-sm ring-0 transition duration-200 ease-in-out ${
                  formData.preferences?.newsletter ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Toggle Notificaciones de Progreso */}
          <div className="flex items-center justify-between p-4 bg-neutral-50/80 dark:bg-neutral-900/50 border border-neutral-200/80 dark:border-white/10 rounded-2xl transition-colors">
            <div className="pr-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                  {t("Account.order_notifications_title", "Auditoría Semanal de Progreso")}
                </span>
                {formData.preferences?.notifications && (
                  <span className="ygt-glass-pill ygt-glass-pill-accent px-2.5 py-0.5 text-[11px] font-semibold">
                    {t("Common.active", "Activo")}
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                {t("Account.order_notifications_desc", "Informe sintético semanal sobre niveles subidos, constancia y balance de vida.")}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={formData.preferences?.notifications}
              onClick={() => handleTogglePreference('notifications')}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                formData.preferences?.notifications ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white dark:bg-neutral-950 shadow-sm ring-0 transition duration-200 ease-in-out ${
                  formData.preferences?.notifications ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <ProfilePushAndOutlookSection />
      </div>

      {/* ─── DERECHOS RGPD Y GESTIÓN DE PRIVACIDAD (ART. 17 Y 20 RGPD) ─── */}
      <div id="privacidad" className="pt-6 border-t border-gray-200/90 space-y-4 scroll-mt-24">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-gray-900">
            Seguridad, Privacidad y Derechos RGPD
          </h3>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          Conforme al Reglamento General de Protección de Datos (RGPD UE 2016/679) y la LOPDGDD 3/2018, puedes descargar una copia estructurada de tus datos personales, consultar el certificado oficial de adecuación o solicitar la supresión de tu cuenta en cualquier momento.
        </p>

        {/* Medidas técnicas y de seguridad de la Galería de Momentos y Perfil */}
        <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 text-[11px] text-neutral-600 space-y-2">
          <p className="font-semibold text-neutral-800">
            🔒 Protección técnica de tus datos y fotos (Galería de Momentos):
          </p>
          <ul className="list-disc pl-4 space-y-1 text-neutral-600">
            <li>
              <strong>Almacenamiento privado aislado:</strong> Tus fotos personales se guardan en un contenedor privado con reglas de acceso estricto vinculadas a tu identificador (<code className="font-mono">uid</code>). No existen enlaces públicos ni acceso para administradores.
            </li>
            <li>
              <strong>Eliminación automática de metadatos EXIF:</strong> Antes de subirse, cada imagen se procesa en tu navegador eliminando coordenadas GPS, modelo de cámara y metadatos ocultos.
            </li>
            <li>
              <strong>Cifrado y supresión inmediata:</strong> Los datos identificativos sensibles del perfil se cifran con AES-256-GCM y cualquier foto o cuenta eliminada se borra de forma definitiva.
            </li>
          </ul>
        </div>

        {/* Certificado oficial de adecuación LOPD / RGPD (protecciondatosPuroReset) */}
        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-emerald-950">
              📄 Certificado Oficial de Adecuación a la LOPD y al RGPD
            </p>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              Emitido por <strong>Consulpyme</strong> (CIF B95273116) conforme al Documento de Seguridad y Registro de Actividades de Tratamiento (R.A.T.).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/api/legal-documents/certificado"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-[11px] font-bold transition-colors"
            >
              Ver Certificado PDF
            </a>
            <a
              href="/api/legal-documents/certificado?download=1"
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-semibold transition-colors"
            >
              Descargar
            </a>
          </div>
        </div>

        <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 text-[11px] text-neutral-600 space-y-1">
          <p className="font-semibold text-neutral-800">
            ⚖️ Edad mínima de consentimiento digital:
          </p>
          <p>
            En España, la edad mínima legal para consentir el tratamiento de datos personales es de 14 años (Art. 7 LOPDGDD). Las transacciones de compraventa exigen contar con mayoría de edad (18 años) o supervisión y consentimiento parental.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportData}
            disabled={isExporting}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-300 hover:border-gray-900 text-gray-800 rounded-xl text-xs font-semibold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? "Exportando datos..." : "Descargar mis datos en JSON (Art. 20 RGPD)"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteModal(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-50 border border-rose-200 hover:border-rose-300 text-rose-700 hover:text-rose-800 rounded-xl text-xs font-semibold transition-all shadow-2xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Eliminar mi cuenta (Art. 17 RGPD)</span>
          </button>
        </div>
      </div>

      <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
        <button 
          type="submit" 
          disabled={isSaving}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-gray-900 text-white rounded-lg text-sm font-semibold hover:bg-black transition-all shadow-xs disabled:opacity-50 active:scale-[0.98] cursor-pointer"
        >
          {isSaving ? (
            <>
              <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              {t("Common.saving", "Guardando...")}
            </>
          ) : (
            t("Account.save_changes", "Guardar Cambios")
          )}
        </button>
        <button
          type="button"
          onClick={handleOpenAdminModal}
          className="text-xs text-gray-400 hover:text-gray-700 transition-colors underline py-1 text-center sm:text-left cursor-pointer"
        >
          {t("Admin.open_claim", "¿Eres administrador?")}
        </button>
      </div>
    </form>
      {/* Admin claim modal */}
      {showAdminModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto">
            <button 
              type="button"
              onClick={() => {
                setShowAdminModal(false);
                setAdminCodes(["", "", "", ""]);
                setAdminMsg({ error: "", success: "" });
              }}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-900 transition-colors p-1"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            
            <div className="flex items-center gap-2 mb-2">
              <span className="p-2 bg-neutral-100 rounded-lg text-neutral-800">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </span>
              <h3 className="text-xl font-bold text-gray-900">
                {t("Admin.claim_title", "¿Eres administrador?")}
              </h3>
            </div>

            <p className="text-sm text-gray-500 mb-5 leading-relaxed">
              {t("Admin.claim_desc", "Introduce las 4 palabras secretas (clave1, clave2, clave3, clave4) para autenticarte y acceder al panel de control.")}
            </p>

            {adminMsg.error && (
              <div className="p-3 mb-4 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm font-medium flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{adminMsg.error}</span>
              </div>
            )}

            {adminMsg.success && (
              <div className="p-3 mb-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
                <span>{adminMsg.success}</span>
              </div>
            )}
            
            <div className="space-y-3 mb-4">
              {[
                { label: "Palabra secreta 1 (clave1)", placeholder: "Primera palabra clave" },
                { label: "Palabra secreta 2 (clave2)", placeholder: "Segunda palabra clave" },
                { label: "Palabra secreta 3 (clave3)", placeholder: "Tercera palabra clave" },
                { label: "Palabra secreta 4 (clave4)", placeholder: "Cuarta palabra clave" },
              ].map((item, idx) => (
                <div key={idx}>
                  <label htmlFor={`admin-word-${idx + 1}`} className="block text-xs font-semibold text-gray-700 mb-1">
                    {item.label}
                  </label>
                  <input
                    id={`admin-word-${idx + 1}`}
                    type={showSecretWords ? "text" : "password"}
                    value={adminCodes[idx]}
                    onChange={(e) => handleAdminCodeChange(idx, e.target.value)}
                    placeholder={item.placeholder}
                    autoComplete="off"
                    spellCheck="false"
                    className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:bg-white focus:border-black focus:ring-1 focus:ring-black transition-colors"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between mb-5">
              <button
                type="button"
                onClick={() => setShowSecretWords(!showSecretWords)}
                className="text-xs text-gray-500 hover:text-gray-900 transition-colors flex items-center gap-1.5"
              >
                {showSecretWords ? (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                    <span>Ocultar palabras</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    <span>Mostrar palabras</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleClaimAdmin}
              disabled={isClaiming || adminCodes.some(c => !c.trim())}
              className="w-full py-3 bg-black text-white font-medium text-sm rounded-lg hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm flex items-center justify-center gap-2"
            >
              {isClaiming ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{t("Common.loading", "Verificando...")}</span>
                </>
              ) : (
                <span>{t("Admin.claim_btn", "Verificar palabras secretas")}</span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Modal de confirmación de borrado de cuenta (Art. 17 RGPD) */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 border border-rose-100">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2 bg-rose-50 rounded-xl">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-gray-900">
                ¿Eliminar tu cuenta definitivamente?
              </h3>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed">
              Esta acción eliminará tus credenciales de acceso, perfil y direcciones guardadas de forma irreversible conforme al <strong>artículo 17 del RGPD (Derecho al Olvido)</strong>.
            </p>
            <p className="text-[11px] text-gray-500 leading-relaxed bg-gray-50 p-3 rounded-xl border border-gray-200">
              <em>Nota fiscal legal:</em> Las facturas y comprobantes de compras ya formalizadas se conservan bloqueados durante 5 años conforme a las obligaciones de la Ley General Tributaria y el Código de Comercio.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAccount}
                disabled={isDeleting}
                className="px-5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs transition-all flex items-center gap-2"
              >
                {isDeleting ? "Eliminando..." : "Sí, eliminar cuenta"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
