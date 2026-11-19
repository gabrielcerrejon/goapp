"use client";

import { useState, useEffect } from "react";
import {
  PRESET_AVATARS,
  getAvatarSettingsRealtime,
  compressImageToSquare,
} from "@/services/avatars";
import {
  X,
  Upload,
  Check,
  Sparkles,
  ShieldCheck,
  Lock,
  Camera,
  RotateCcw,
} from "lucide-react";
import toast from "react-hot-toast";

export default function AvatarSelectorModal({
  isOpen,
  onClose,
  currentAvatarUrl,
  currentAvatarId,
  onSaveAvatar,
  userName = "Usuario",
}) {
  const [avatarSettings, setAvatarSettings] = useState({
    allowCustomUpload: false,
    customAvatars: [],
  });
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState(currentAvatarUrl || "");
  const [selectedAvatarId, setSelectedAvatarId] = useState(currentAvatarId || "");
  const [isUploadingCustom, setIsUploadingCustom] = useState(false);
  const [activeTab, setActiveTab] = useState("presets"); // 'presets' | 'upload'
  const [isSaving, setIsSaving] = useState(false);

  // Cargar configuración de avatares en tiempo real
  useEffect(() => {
    if (!isOpen) return;
    const unsub = getAvatarSettingsRealtime((s) => {
      setAvatarSettings(s);
    });
    return () => unsub();
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setSelectedAvatarUrl(currentAvatarUrl || PRESET_AVATARS[0].url);
      setSelectedAvatarId(currentAvatarId || PRESET_AVATARS[0].id);
      setActiveTab("presets");
    }
  }, [isOpen, currentAvatarUrl, currentAvatarId]);

  if (!isOpen) return null;

  const deletedPresetIds = new Set(avatarSettings?.deletedPresetIds || []);
  const presetNames = avatarSettings?.presetNames || {};

  // Lista de predeterminados activos con sus nombres personalizados aplicados
  const activePresets = PRESET_AVATARS.filter((p) => !deletedPresetIds.has(p.id)).map((p) => ({
    ...p,
    name: presetNames[p.id] || p.name,
  }));

  // Lista combinada de avatares oficiales: de fábrica activos + los personalizados de la tienda
  const allOfficialAvatars = [
    ...activePresets,
    ...(avatarSettings?.customAvatars || []).map((ca) => ({
      id: ca.id,
      name: ca.name || "Avatar Oficial",
      category: "Tienda",
      url: ca.url,
      isStoreExclusive: true,
    })),
  ];

  const handleSelectOfficial = (avatar) => {
    setSelectedAvatarUrl(avatar.url);
    setSelectedAvatarId(avatar.id);
  };

  const handleCustomFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!avatarSettings.allowCustomUpload) {
      toast.error("El administrador solo permite elegir avatares oficiales.");
      return;
    }

    setIsUploadingCustom(true);
    try {
      // Compresión 1:1 en el cliente (<25KB)
      const compressedDataUrl = await compressImageToSquare(file, 256, 0.84);
      setSelectedAvatarUrl(compressedDataUrl);
      setSelectedAvatarId("custom-upload");
      toast.success("Foto recortada y lista para aplicar");
    } catch (err) {
      toast.error(err.message || "Error al procesar la foto");
    } finally {
      setIsUploadingCustom(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedAvatarUrl) {
      toast.error("Por favor selecciona un avatar");
      return;
    }
    setIsSaving(true);
    try {
      await onSaveAvatar(selectedAvatarUrl, selectedAvatarId);
      toast.success("¡Avatar actualizado con éxito!");
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Error al guardar el avatar");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Cabecera del modal */}
        <div className="p-5 sm:p-6 border-b flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-black text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-gray-900">
                Elige tu Avatar de Perfil
              </h2>
              <p className="text-xs text-gray-500">
                Personaliza la apariencia de tu cuenta en la tienda
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-gray-200 text-gray-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de estado: Avatar seleccionado en vivo */}
        <div className="p-3.5 sm:p-5 bg-white border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <img
                src={selectedAvatarUrl}
                alt="Avatar previo"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full ring-4 ring-black/5 object-cover shadow-sm bg-gray-100"
              />
              <span className="absolute -bottom-1 -right-1 bg-emerald-500 text-white rounded-full p-0.5 ring-2 ring-white">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Avatar Seleccionado
              </p>
              <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                {selectedAvatarId === "custom-upload"
                  ? "Foto propia personalizada"
                  : allOfficialAvatars.find((a) => a.id === selectedAvatarId)?.name || "Avatar Oficial"}
              </p>
            </div>
          </div>

          {/* Selector de Pestaña (si el admin permite subida propia) */}
          <div className="flex items-center bg-gray-100 p-1 rounded-xl border text-xs w-full sm:w-auto justify-center">
            <button
              type="button"
              onClick={() => setActiveTab("presets")}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg font-bold transition-all text-center ${
                activeTab === "presets"
                  ? "bg-white text-gray-900 shadow-xs"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              Colección Oficial ({allOfficialAvatars.length})
            </button>
            {avatarSettings.allowCustomUpload ? (
              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === "upload"
                    ? "bg-white text-gray-900 shadow-xs"
                    : "text-gray-500 hover:text-gray-900"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Subir Foto</span>
              </button>
            ) : (
              <div
                title="El administrador ha restringido la foto de perfil exclusivamente al selector de avatares oficiales"
                className="px-2.5 py-1 text-[11px] text-gray-400 flex items-center gap-1 cursor-not-allowed"
              >
                <Lock className="w-3 h-3" />
                <span className="hidden sm:inline">Subida bloqueada</span>
              </div>
            )}
          </div>
        </div>

        {/* Contenido principal */}
        <div className="p-3.5 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
          {activeTab === "presets" ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Avatares Oficiales de la Tienda
                </p>
                <span className="text-xs text-gray-400">
                  {allOfficialAvatars.length} opciones disponibles
                </span>
              </div>

              {/* Cuadrícula de avatares oficiales */}
              <div className="grid grid-cols-3 xs:grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2.5 sm:gap-4">
                {allOfficialAvatars.map((avatar) => {
                  const isSelected = selectedAvatarId === avatar.id;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      onClick={() => handleSelectOfficial(avatar)}
                      className={`group relative flex flex-col items-center p-2 rounded-2xl transition-all ${
                        isSelected
                          ? "bg-black/5 ring-2 ring-black scale-105 shadow-sm"
                          : "hover:bg-gray-100 hover:scale-102"
                      }`}
                    >
                      <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden shadow-xs border border-black/5">
                        <img
                          src={avatar.url}
                          alt={avatar.name}
                          className="w-full h-full object-cover transition-transform group-hover:scale-108"
                        />
                        {isSelected && (
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                            <span className="bg-white text-black rounded-full p-1 shadow-sm">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </span>
                          </div>
                        )}
                      </div>

                      <span className="mt-1.5 text-[10px] sm:text-[11px] font-semibold text-gray-700 truncate w-full text-center">
                        {avatar.name}
                      </span>

                      {avatar.isStoreExclusive && (
                        <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded-full mt-0.5">
                          Tienda
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {!avatarSettings.allowCustomUpload && (
                <div className="mt-6 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-800 leading-relaxed">
                    <strong>Política de la tienda:</strong> El administrador ha activado el selector de avatares oficial para mantener la uniformidad estética del catálogo y comunidad.
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* Pestaña: Subir foto propia (Solo si permitida por admin) */
            <div className="space-y-4">
              <div className="border-2 border-dashed border-gray-300 rounded-3xl p-6 sm:p-8 text-center bg-gray-50/50 hover:bg-gray-50 transition-colors flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-sm border border-gray-200 flex items-center justify-center text-gray-700 mb-3">
                  <Upload className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">
                  Sube tu foto de perfil cuadrada (1:1)
                </h3>
                <p className="text-xs text-gray-500 max-w-sm mb-4">
                  Se recortará y optimizará automáticamente para cargar a la máxima velocidad sin ralentizar la web.
                </p>

                <label className="px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-2">
                  <Camera className="w-4 h-4" />
                  <span>{isUploadingCustom ? "Procesando..." : "Elegir archivo del dispositivo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCustomFileUpload}
                    disabled={isUploadingCustom}
                    className="hidden"
                  />
                </label>
              </div>

              {selectedAvatarId === "custom-upload" && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedAvatarUrl}
                      alt="Previsualización personalizada"
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-emerald-500 shadow-xs"
                    />
                    <div>
                      <p className="text-xs font-bold text-emerald-950">Foto lista para guardar</p>
                      <p className="text-[11px] text-emerald-700">Comprimida en formato ligero 1:1</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAvatarUrl(PRESET_AVATARS[0].url);
                      setSelectedAvatarId(PRESET_AVATARS[0].id);
                    }}
                    className="text-xs font-semibold text-gray-500 hover:text-black flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Descartar</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pie de acción */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{isSaving ? "Guardando..." : "Aplicar este avatar"}</span>
          </button>
        </div>

      </div>
    </div>
  );
}
