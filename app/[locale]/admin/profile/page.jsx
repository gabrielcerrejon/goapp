"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import useUser from "@/hooks/useUser";
import { updateUserProfile } from "@/services/users";
import LoadingState from "@/components/shared/LoadingState";
import toast from "react-hot-toast";
import useI18n from "@/hooks/useI18n";
import dynamic from "next/dynamic";
import { PRESET_AVATARS, DEFAULT_AVATAR_ID, DEFAULT_AVATAR_URL, resolveAvatarUrl, resolveAvatarId } from "@/lib/constants/avatars";

const AvatarSelectorModal = dynamic(() => import("@/components/account/AvatarSelectorModal"), { ssr: false });
import {
  getAuth,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from "firebase/auth";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Save,
  ShieldCheck,
  Camera,
  Sparkles,
  Lock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function AdminProfilePage() {
  const { user } = useAuth();
  const { userData, isLoading } = useUser(user?.uid);
  const { t } = useI18n();

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    country: "España",
    avatarUrl: "",
    avatarId: "",
  });

  const [isSaving, setIsSaving] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);

  // Estados para el cambio de contraseña
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState({ error: "", success: "" });

  useEffect(() => {
    if (user && !initialLoaded) {
      if (!isLoading || userData) {
        const p = userData || {};
        setFormData({
          firstName: p.firstName || user.displayName?.split(' ')[0] || "",
          lastName: p.lastName || user.displayName?.split(' ').slice(1).join(' ') || "",
          phone: p.phone || "",
          country: p.country || "España",
          avatarUrl: resolveAvatarUrl(p.avatarUrl || user.photoURL),
          avatarId: resolveAvatarId(p.avatarId, p.avatarUrl || user.photoURL),
        });
        setInitialLoaded(true);
      }
    }
  }, [isLoading, user, userData, initialLoaded]);

  // Desbloqueo de seguridad: nunca dejar la pantalla de perfil en spinner infinito
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!initialLoaded && user) {
        const p = userData || {};
        setFormData({
          firstName: p.firstName || user.displayName?.split(' ')[0] || "",
          lastName: p.lastName || user.displayName?.split(' ').slice(1).join(' ') || "",
          phone: p.phone || "",
          country: p.country || "España",
          avatarUrl: resolveAvatarUrl(p.avatarUrl || user.photoURL),
          avatarId: resolveAvatarId(p.avatarId, p.avatarUrl || user.photoURL),
        });
        setInitialLoaded(true);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [initialLoaded, user, userData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveAvatar = async (url, id) => {
    setFormData((prev) => ({ ...prev, avatarUrl: url, avatarId: id }));
    if (user?.uid) {
      try {
        await updateUserProfile(user.uid, {
          avatarUrl: url,
          avatarId: id,
        }, user);
      } catch (err) {
        console.error("Error al persistir avatar del admin:", err);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (user?.uid) {
        await updateUserProfile(user.uid, {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          phone: formData.phone.trim(),
          country: formData.country.trim(),
          avatarUrl: formData.avatarUrl,
          avatarId: formData.avatarId,
        }, user);
      }

      toast.success("Perfil de administrador actualizado con éxito", {
        icon: "✓",
        duration: 2500,
      });
    } catch (error) {
      console.error("Error guardando perfil del administrador:", error);
      toast.error("Error al actualizar el perfil");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPasswordStatus({ error: "", success: "" });

    if (!passwordData.currentPassword) {
      return setPasswordStatus({ error: "Introduce tu contraseña actual.", success: "" });
    }
    if (passwordData.newPassword.length < 6) {
      return setPasswordStatus({ error: "La nueva contraseña debe tener al menos 6 caracteres.", success: "" });
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      return setPasswordStatus({ error: "Las contraseñas no coinciden.", success: "" });
    }

    const auth = getAuth();
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      return setPasswordStatus({ error: "No se ha detectado sesión activa.", success: "" });
    }

    setPasswordLoading(true);
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, passwordData.currentPassword);
      await reauthenticateWithCredential(currentUser, credential);
      await updatePassword(currentUser, passwordData.newPassword);

      setPasswordStatus({
        error: "",
        success: "Contraseña actualizada con éxito.",
      });
      setPasswordData({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success("Contraseña actualizada con éxito");
    } catch (err) {
      console.error("Error actualizando contraseña:", err);
      let msg = "Error al actualizar la contraseña.";
      if (err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        msg = "La contraseña actual es incorrecta.";
      } else if (err.code === "auth/weak-password") {
        msg = "La contraseña debe tener al menos 6 caracteres.";
      }
      setPasswordStatus({ error: msg, success: "" });
    } finally {
      setPasswordLoading(false);
    }
  };

  if (isLoading && !initialLoaded) {
    return (
      <div className="w-full max-w-3xl space-y-6 sm:space-y-8 pb-16 min-w-0 animate-pulse">
        <div className="border-b border-slate-200/50 pb-4 space-y-2">
          <div className="h-7 w-64 bg-white/60 rounded-lg" />
          <div className="h-4 w-96 bg-white/40 rounded" />
        </div>

        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-6 space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-white/60 shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-4 w-36 bg-white/60 rounded" />
                <div className="h-3 w-64 bg-white/40 rounded" />
              </div>
            </div>
            <div className="space-y-4">
              <div className="h-10 w-full bg-white/50 rounded-xl" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-10 bg-white/50 rounded-xl" />
                <div className="h-10 bg-white/50 rounded-xl" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const effectiveAvatar = resolveAvatarUrl(formData.avatarUrl || userData?.avatarUrl);

  return (
    <div className="w-full max-w-3xl space-y-6 sm:space-y-7 pb-16 min-w-0">
      {/* ─── ENCABEZADO ──────────────────────────────────────────────── */}
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Área Personal de Administrador
            </h1>
            <span className="flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-slate-900/95 text-white shadow-[0_4px_12px_rgba(15,23,42,0.2)]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Administrador
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Gestiona tu foto de perfil, datos de contacto y credenciales de acceso seguras.
          </p>
        </div>
      </div>

      {/* ─── TARJETA DE AVATAR Y DATOS PERSONALES ───────────────────── */}
      <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-4 sm:p-6 space-y-6">
            <div className="flex items-center gap-2.5 pb-3 sm:pb-4 border-b border-slate-200/50">
              <div className="p-2 bg-emerald-50/15 text-emerald-800 border border-emerald-500/25 rounded-xl">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Información Personal & Avatar
                </h2>
                <p className="text-xs text-slate-500">
                  Tu identidad de administrador visible en el panel de control.
                </p>
              </div>
            </div>

            {/* Selector y Previsualización de Avatar */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-2xl bg-white/75 border border-white/90 shadow-2xs">
              <div className="relative group">
                <img
                  src={effectiveAvatar}
                  alt="Avatar de Administrador"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-4 ring-white shadow-md bg-white shrink-0"
                />
                <button
                  type="button"
                  onClick={() => setShowAvatarModal(true)}
                  className="absolute bottom-0 right-0 p-2 bg-slate-900/95 hover:bg-slate-800 text-white rounded-full shadow-md transition-all hover:scale-105 cursor-pointer"
                  title="Cambiar avatar"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-center sm:text-left space-y-1.5 flex-1 min-w-0">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <span className="font-bold text-sm text-slate-900 truncate">
                    {formData.firstName || formData.lastName
                      ? `${formData.firstName} ${formData.lastName}`.trim()
                      : user?.email}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-800 border border-emerald-500/30 uppercase tracking-wider">
                    Admin
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Personaliza tu avatar oficial eligiendo entre los avatares disponibles o subiendo una imagen propia 1:1.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAvatarModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white/85 hover:bg-white border border-white/95 text-slate-800 text-xs font-semibold rounded-full shadow-2xs transition-all cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Elegir Avatar</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {/* Correo Electrónico (Solo Lectura) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>Correo Electrónico de la Cuenta</span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={user?.email || ""}
                    readOnly
                    disabled
                    className="w-full text-sm font-medium text-slate-500 px-3.5 py-2.5 bg-white/55 rounded-xl border border-white/80 cursor-not-allowed select-none"
                  />
                  <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-emerald-800 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                    Verificado
                  </span>
                </div>
              </div>

              {/* Nombre y Apellidos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Nombre
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    placeholder="Ej: Marcos"
                    className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Apellidos
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    placeholder="Ej: Del Río"
                    className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* Teléfono y País */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>Teléfono de Contacto</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+34 600 000 000"
                    className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>País / Ubicación</span>
                  </label>
                  <input
                    type="text"
                    name="country"
                    value={formData.country}
                    onChange={handleChange}
                    placeholder="España"
                    className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <p className="text-xs text-slate-400 text-center sm:text-left">
            Tus datos personales están restringidos a tu cuenta administrativa.
          </p>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto px-6 py-3 sm:py-2.5 bg-slate-900/95 hover:bg-slate-800 text-white font-bold text-xs rounded-full flex items-center justify-center gap-2 shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Guardando..." : "Guardar Información"}</span>
          </button>
        </div>
      </form>

      {/* ─── TARJETA DE SEGURIDAD Y ACCESO ─────────────────────────── */}
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel p-4 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 sm:pb-4 border-b border-slate-200/50">
            <div className="p-2 bg-amber-50/15 text-amber-800 border border-amber-500/25 rounded-xl">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Seguridad & Contraseña
              </h2>
              <p className="text-xs text-slate-500">
                Actualiza tu clave de acceso al panel de control.
              </p>
            </div>
          </div>

          {passwordStatus.error && (
            <div className="flex items-center gap-2 p-3 bg-rose-50/15 text-rose-800 text-xs rounded-xl border border-rose-500/25">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordStatus.error}</span>
            </div>
          )}

          {passwordStatus.success && (
            <div className="flex items-center gap-2 p-3 bg-emerald-50/15 text-emerald-800 text-xs rounded-xl border border-emerald-500/25">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{passwordStatus.success}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                <span>Contraseña Actual</span>
              </label>
              <input
                type="password"
                value={passwordData.currentPassword}
                onChange={(e) => setPasswordData((prev) => ({ ...prev, currentPassword: e.target.value }))}
                placeholder="••••••••"
                className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={passwordData.newPassword}
                  onChange={(e) => setPasswordData((prev) => ({ ...prev, newPassword: e.target.value }))}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Confirmar Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={passwordData.confirmPassword}
                  onChange={(e) => setPasswordData((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  placeholder="Repite la nueva contraseña"
                  className="w-full text-sm font-medium text-slate-900 px-3.5 py-2.5 bg-white/80 hover:bg-white focus:bg-white rounded-xl border border-white/90 focus:border-slate-900 focus:outline-none transition-all"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={passwordLoading}
                className="w-full sm:w-auto px-5 py-2.5 bg-slate-900/95 hover:bg-slate-800 text-white font-bold text-xs rounded-full flex items-center justify-center gap-2 shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{passwordLoading ? "Actualizando..." : "Actualizar Contraseña"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ─── MODAL SELECTOR DE AVATARES ─────────────────────────────── */}
      <AvatarSelectorModal
        isOpen={showAvatarModal}
        onClose={() => setShowAvatarModal(false)}
        currentAvatarUrl={effectiveAvatar}
        currentAvatarId={formData.avatarId}
        onSaveAvatar={handleSaveAvatar}
        userName={formData.firstName || user?.email || "Admin"}
      />
    </div>
  );
}
