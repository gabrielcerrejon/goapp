"use client";

import { BOT_NAME } from "@/config/store.config";
import {
  SENDCLOUD_HOME_SHIPPING_OPTIONS,
  SENDCLOUD_PICKUP_SHIPPING_OPTIONS,
} from "@/config/store.config";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCurrency } from "@/contexts/CurrencyContext";
import { getAdminSettings, updateAdminSettings, fetchStoreSettings, fetchAdminSettings } from "@/services/settings";
import { getLegalDataStatus, validateNIF, validateLegalEmail, validateLegalPhone } from "@/lib/utils/legalValidation";
import LoadingState from "@/components/shared/LoadingState";
import AdminInfoButton from "@/components/admin/AdminInfoButton";
import toast from "react-hot-toast";
import useI18n from "@/hooks/useI18n";
import {
  Store,
  Globe,
  Coins,
  Palette,
  Sun,
  Moon,
  Monitor,
  Save,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Building,
  FileText,
  UserCheck,
  Image as ImageIcon,
  Trash2,
  Plus,
  Upload,
  Lock,
  Check,
  Pencil,
  X,
  RotateCcw,
  Mail,
  Phone,
  Bot,
  Sliders,
  Smile,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Share2,
  AtSign,
  ExternalLink,
  Truck,
  MapPin,
  ShieldAlert,
} from "lucide-react";
import { DEFAULT_AI_ASSISTANT_CONFIG, PERSONALITY_PRESETS } from "@/lib/settings/aiAssistant";
import {
  PRESET_AVATARS,
  DEFAULT_AVATAR_SETTINGS,
  getAvatarSettingsRealtime,
  updateAvatarSettings,
  compressImageToSquare,
  uploadAvatarImage,
} from "@/services/avatars";
import {
  THEME_LIGHT_TONES,
  THEME_DARK_TONES,
} from "@/config/themePresets";
import {
  SOCIAL_NETWORKS_META,
  getSocialUrl,
  getSocialDisplayHandle,
  cleanSocialHandle,
} from "@/lib/utils/socialMedia";
import SocialIcon from "@/components/shared/SocialIcons";
import NoxaLogo from "@/components/brand/NoxaLogo";

export default function AdminSettingsPage() {
  const { user } = useAuth();
  const { currency, changeCurrency } = useCurrency();
  const { t, locale, changeLocale } = useI18n();

  const [formData, setFormData] = useState({
    storeName: "",
    botName: BOT_NAME,
    aiAssistant: DEFAULT_AI_ASSISTANT_CONFIG,
    legalName: "",
    cif: "",
    fiscalAddress: "",
    legalEmail: "",
    contactPhone: "",
    useAlternativeWhatsApp: false,
    alternativeWhatsApp: "",
    logoUrl: "",
    registryData: "",
    returnAddress: "",
    freeShippingThreshold: 95,
    deliveryTimeframe: "24-48 horas laborables",
    defaultHomeShippingMethod: "correos:standard",
    defaultPickupShippingMethod: "inpost_es:service_point,national_c2c",
    enableUnstampedShipping: false,
    returnCostPolicy: "customer",
    footerLocationText: "Loeches, Madrid, 28890",
    withdrawalDays: 14,
    itemConditions: "Prendas no lavadas ni usadas más allá de la comprobación de talla, con etiquetas y precintos originales intactos, preferiblemente en su embalaje protector.",
    refundTimeframeDays: 14,
    refundMethod: "Mismo medio de pago utilizado en la transacción original (Stripe)",
    customOrdersExcluded: true,
    returnsRequestProcess: "A través de la función en línea en el Historial de Pedidos de tu cuenta o enviando un correo con el formulario modelo normalizado.",
    currency: "EUR",
    language: "es-ES",
    socialMedia: {
      instagram: "puroreset.atelier",
      tiktok: "",
      x: "",
      facebook: "",
      youtube: "",
      threads: "",
    },
    defaultTheme: "light",
    mainBgColor: "#ffffff",
    themeLightTone: "#ffffff",
    themeDarkTone: "#09090b",
    showParentProjectFootprint: true,
  });

  const [isSaving, setIsSaving] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);

  // Estados de Avatares (settings/avatars)
  const [avatarSettings, setAvatarSettings] = useState(DEFAULT_AVATAR_SETTINGS);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showPresetsPreview, setShowPresetsPreview] = useState(false);
  const [editingAvatarId, setEditingAvatarId] = useState(null);
  const [editingAvatarName, setEditingAvatarName] = useState("");

  // Estados de Asistente IA y Personajes
  const [showPrimaryAvatarPicker, setShowPrimaryAvatarPicker] = useState(false);
  const [showSecondaryAvatarPicker, setShowSecondaryAvatarPicker] = useState(false);
  const [isUploadingAssistantAvatar, setIsUploadingAssistantAvatar] = useState(null);

  // ─── ESTADOS DE DESPLEGABLES (ACCORDION / DISCLOSURE) ───────────
  // Reduce la densidad visual para que el panel no sature al usuario
  const [openSections, setOpenSections] = useState({
    identity: true, // primera sección abierta por defecto
    shippingCarriers: true, // transportistas Sendcloud abierta por defecto
    socialMedia: false,
    aiAssistant: false,
    legalData: false,
    returnsPolicy: false,
    userAvatars: false,
  });

  // Sub-desplegables internos para módulos densos
  const [openSubSections, setOpenSubSections] = useState({
    aiPrimary: true,
    aiSecondary: false,
    officialDocs: false,
    customAvatars: false,
    presetAvatars: false,
  });

  const toggleSection = (sectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  const toggleSubSection = (subKey) => {
    setOpenSubSections((prev) => ({
      ...prev,
      [subKey]: !prev[subKey],
    }));
  };

  const expandAllSections = () => {
    setOpenSections({
      identity: true,
      shippingCarriers: true,
      socialMedia: true,
      aiAssistant: true,
      legalData: true,
      returnsPolicy: true,
      userAvatars: true,
    });
    setOpenSubSections({
      aiPrimary: true,
      aiSecondary: true,
      officialDocs: true,
      customAvatars: true,
      presetAvatars: true,
    });
  };

  const collapseAllSections = () => {
    setOpenSections({
      identity: false,
      shippingCarriers: false,
      socialMedia: false,
      aiAssistant: false,
      legalData: false,
      returnsPolicy: false,
      userAvatars: false,
    });
    setOpenSubSections({
      aiPrimary: false,
      aiSecondary: false,
      officialDocs: false,
      customAvatars: false,
      presetAvatars: false,
    });
  };

  const handleSocialMediaChange = (network, value) => {
    setFormData((prev) => ({
      ...prev,
      socialMedia: {
        ...(prev.socialMedia || {}),
        [network]: value,
      },
    }));
  };

  const handleAiAssistantChange = (character, field, value) => {
    setFormData((prev) => {
      const nextAi = {
        ...prev.aiAssistant,
        [character]: {
          ...prev.aiAssistant?.[character],
          [field]: value,
        },
      };
      return {
        ...prev,
        aiAssistant: nextAi,
        ...(character === "primary" && field === "name" ? { botName: value } : {}),
      };
    });
  };

  const handleAssistantAvatarUpload = async (character, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploadingAssistantAvatar(character);
      const storageUrl = await uploadAvatarImage(file, `assistant-${character}`, user);
      handleAiAssistantChange(character, "avatar", storageUrl);
      toast.success(`Avatar de ${character === 'primary' ? 'asistente principal' : 'personaje secundario'} subido a Firebase Storage.`);
    } catch (err) {
      toast.error(err.message || 'Error al procesar y subir el avatar a Firebase Storage.');
    } finally {
      setIsUploadingAssistantAvatar(null);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const populate = (s) => {
      if (!isMounted || !s) return;
      setFormData({
        storeName: s.storeName || "",
        botName: s.botName || s.aiAssistant?.primary?.name || "",
        aiAssistant: s.aiAssistant ? {
          primary: {
            name: s.aiAssistant.primary?.name || s.botName || "",
            avatar: s.aiAssistant.primary?.avatar || "",
            personalityPreset: s.aiAssistant.primary?.personalityPreset || "friendly",
            personalityCustom: s.aiAssistant.primary?.personalityCustom || "",
          },
          secondary: {
            enabled: Boolean(s.aiAssistant.secondary?.enabled),
            name: s.aiAssistant.secondary?.name || "",
            avatar: s.aiAssistant.secondary?.avatar || "",
            personalityPreset: s.aiAssistant.secondary?.personalityPreset || "mysterious",
            personalityCustom: s.aiAssistant.secondary?.personalityCustom || "",
          },
        } : {
          primary: {
            name: s.botName || "",
            avatar: "",
            personalityPreset: "friendly",
            personalityCustom: "",
          },
          secondary: {
            enabled: false,
            name: "",
            avatar: "",
            personalityPreset: "mysterious",
            personalityCustom: "",
          },
        },
        legalName: s.legalName || "",
        cif: s.cif || "",
        fiscalAddress: s.fiscalAddress || "",
        legalEmail: s.legalEmail || "",
        contactPhone: s.contactPhone || "",
        useAlternativeWhatsApp: Boolean(s.useAlternativeWhatsApp),
        alternativeWhatsApp: s.alternativeWhatsApp || "",
        logoUrl: s.logoUrl || "https://puroreset-ty.vercel.app/brand/puro-reset-logo.png",
        registryData: s.registryData || "",
        returnAddress: s.returnAddress || s.returnsPolicy?.returnAddress || "",
        freeShippingThreshold: typeof s.freeShippingThreshold === "number" ? s.freeShippingThreshold : 95,
        deliveryTimeframe: s.deliveryTimeframe || "24-48 horas laborables",
        defaultHomeShippingMethod: s.defaultHomeShippingMethod || "correos:standard",
        defaultPickupShippingMethod: s.defaultPickupShippingMethod || "inpost_es:service_point,national_c2c",
        enableUnstampedShipping: s.enableUnstampedShipping !== undefined ? Boolean(s.enableUnstampedShipping) : false,
        returnCostPolicy: s.returnCostPolicy || "customer",
        footerLocationText: s.footerLocationText || "Loeches, Madrid, 28890",
        withdrawalDays: s.returnsPolicy?.withdrawalDays ?? s.withdrawalDays ?? 14,
        returnCostPolicy: s.returnsPolicy?.returnCostPolicy ?? s.returnCostPolicy ?? "customer",
        itemConditions: s.returnsPolicy?.itemConditions ?? s.itemConditions ?? "Prendas no lavadas ni usadas más allá de la comprobación de talla, con etiquetas y precintos originales intactos, preferiblemente en su embalaje protector.",
        refundTimeframeDays: s.returnsPolicy?.refundTimeframeDays ?? s.refundTimeframeDays ?? 14,
        refundMethod: s.returnsPolicy?.refundMethod ?? s.refundMethod ?? "Mismo medio de pago utilizado en la transacción original (Stripe)",
        customOrdersExcluded: s.returnsPolicy?.customOrdersExcluded !== undefined ? Boolean(s.returnsPolicy.customOrdersExcluded) : (s.customOrdersExcluded !== undefined ? Boolean(s.customOrdersExcluded) : true),
        returnsRequestProcess: s.returnsPolicy?.requestProcess ?? s.returnsRequestProcess ?? "A través de la función en línea en el Historial de Pedidos de tu cuenta o enviando un correo con el formulario modelo normalizado.",
        currency: (s.currency || currency || "EUR").toUpperCase(),
        language: s.locale || s.language || locale || "es-ES",
        socialMedia: {
          instagram: s.socialMedia?.instagram ?? "puroreset.atelier",
          tiktok: s.socialMedia?.tiktok ?? "",
          x: s.socialMedia?.x ?? "",
          facebook: s.socialMedia?.facebook ?? "",
          youtube: s.socialMedia?.youtube ?? "",
          threads: s.socialMedia?.threads ?? "",
        },
        defaultTheme: s.defaultTheme || "light",
        mainBgColor: s.mainBgColor || "#ffffff",
        themeLightTone: s.themeLightTone || "#ffffff",
        themeDarkTone: s.themeDarkTone || "#09090b",
        showParentProjectFootprint: s.showParentProjectFootprint !== undefined ? Boolean(s.showParentProjectFootprint) : (s.showByNoxa !== undefined ? Boolean(s.showByNoxa) : true),
      });
      setInitialLoaded(true);
    };

    setIsLoadingSettings(true);
    setConnectionError(null);

    // Consulta estricta con ámbito admin (Fuente de verdad: Cloud Firestore settings/store_config)
    fetchAdminSettings(user)
      .then((fresh) => {
        if (fresh && isMounted) {
          populate(fresh);
          setConnectionError(null);
        }
      })
      .catch((err) => {
        console.error("[Admin Settings] Error al conectar con Firestore:", err);
        if (isMounted) {
          setConnectionError(err.message || "No hay conexión con Firebase / Firestore.");
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingSettings(false);
          setInitialLoaded(true);
        }
      });

    // 3. Suscripción a settings/avatars en tiempo real
    const unsubAvatars = getAvatarSettingsRealtime((s) => {
      if (isMounted && s) {
        setAvatarSettings(s);
      }
    });

    return () => {
      isMounted = false;
      if (unsubAvatars) unsubAvatars();
    };
  }, [currency, locale, user]);

  // Auto-apertura inteligente de la sección de Datos Legales si faltan campos obligatorios
  useEffect(() => {
    if (initialLoaded && formData) {
      const status = getLegalDataStatus(formData);
      if (status.hasMissing) {
        setOpenSections((prev) => ({ ...prev, legalData: true }));
      }
    }
  }, [initialLoaded]);

  // Soporte de navegación por hash (#datos-legales, #asistente-ia, etc.)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const hash = window.location.hash;
      if (hash === "#datos-legales") {
        setOpenSections((prev) => ({ ...prev, legalData: true }));
      } else if (hash === "#redes-sociales") {
        setOpenSections((prev) => ({ ...prev, socialMedia: true }));
      } else if (hash === "#asistente-ia") {
        setOpenSections((prev) => ({ ...prev, aiAssistant: true }));
      } else if (hash === "#politica-devoluciones") {
        setOpenSections((prev) => ({ ...prev, returnsPolicy: true }));
      } else if (hash === "#avatares-usuarios") {
        setOpenSections((prev) => ({ ...prev, userAvatars: true }));
      } else if (hash === "#identidad-sitio") {
        setOpenSections((prev) => ({ ...prev, identity: true }));
      }
    }
  }, []);

  const handleToggleAllowCustomUpload = async () => {
    const updated = {
      ...avatarSettings,
      allowCustomUpload: !avatarSettings.allowCustomUpload,
    };
    setAvatarSettings(updated);
    try {
      await updateAvatarSettings(updated, user);
      toast.success(
        updated.allowCustomUpload
          ? "Permitido: los usuarios pueden subir sus propias fotos"
          : "Modo estricto: usuarios restringidos a avatares oficiales"
      );
    } catch (e) {
      toast.error("Error al actualizar política de avatares");
    }
  };

  const handleAdminAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const currentCount = (avatarSettings.customAvatars || []).length;
    if (currentCount >= 20) {
      toast.error("Límite alcanzado: máximo 20 imágenes de avatar");
      e.target.value = "";
      return;
    }

    setIsUploadingAvatar(true);
    try {
      // Subida obligatoria a Firebase Storage (formato cuadrado 1:1 optimizado)
      const storageUrl = await uploadAvatarImage(file, 'custom-avatars', user);
      const newAvatar = {
        id: `store-avatar-${Date.now()}`,
        name: `Avatar ${currentCount + 1}`,
        url: storageUrl,
        createdAt: Date.now(),
      };

      const updatedList = [...(avatarSettings.customAvatars || []), newAvatar];
      const updated = {
        ...avatarSettings,
        customAvatars: updatedList,
      };
      setAvatarSettings(updated);
      await updateAvatarSettings(updated, user);
      toast.success(`Avatar ${currentCount + 1} subido a Firebase Storage y guardado`);
    } catch (err) {
      toast.error(err.message || "Error al subir avatar");
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const handleStartRenameAvatar = (id, currentName) => {
    setEditingAvatarId(id);
    setEditingAvatarName(currentName || "");
  };

  const handleCancelRenameAvatar = () => {
    setEditingAvatarId(null);
    setEditingAvatarName("");
  };

  const handleSaveRenameAvatar = async (id, isPreset = false) => {
    const trimmed = editingAvatarName.trim();
    if (!trimmed) {
      toast.error("El nombre del avatar no puede estar vacío");
      return;
    }

    if (isPreset) {
      const updatedPresetNames = {
        ...(avatarSettings.presetNames || {}),
        [id]: trimmed,
      };
      const updated = {
        ...avatarSettings,
        presetNames: updatedPresetNames,
      };
      setAvatarSettings(updated);
      setEditingAvatarId(null);
      setEditingAvatarName("");
      try {
        await updateAvatarSettings(updated, user);
        toast.success(`Nombre cambiado a "${trimmed}"`);
      } catch (e) {
        toast.error("Error al actualizar el nombre del avatar");
      }
    } else {
      const updatedList = (avatarSettings.customAvatars || []).map((av) =>
        av.id === id ? { ...av, name: trimmed } : av
      );
      const updated = {
        ...avatarSettings,
        customAvatars: updatedList,
      };
      setAvatarSettings(updated);
      setEditingAvatarId(null);
      setEditingAvatarName("");
      try {
        await updateAvatarSettings(updated, user);
        toast.success(`Nombre cambiado a "${trimmed}"`);
      } catch (e) {
        toast.error("Error al actualizar el nombre del avatar");
      }
    }
  };

  const handleDeleteAdminAvatar = async (avatarId) => {
    const avatarToDelete = (avatarSettings.customAvatars || []).find((a) => a.id === avatarId);
    const updatedList = (avatarSettings.customAvatars || []).filter((a) => a.id !== avatarId);
    const updated = {
      ...avatarSettings,
      customAvatars: updatedList,
    };
    setAvatarSettings(updated);
    if (editingAvatarId === avatarId) {
      setEditingAvatarId(null);
      setEditingAvatarName("");
    }
    try {
      await updateAvatarSettings(updated, user);
      toast.success(
        `Avatar "${avatarToDelete?.name || "Avatar"}" eliminado de la biblioteca`
      );
    } catch (e) {
      toast.error("Error al eliminar avatar");
    }
  };

  const handleToggleDeletePreset = async (presetId) => {
    const currentDeleted = new Set(avatarSettings.deletedPresetIds || []);
    const isCurrentlyDeleted = currentDeleted.has(presetId);
    let nextDeleted;
    if (isCurrentlyDeleted) {
      nextDeleted = (avatarSettings.deletedPresetIds || []).filter((id) => id !== presetId);
    } else {
      nextDeleted = [...(avatarSettings.deletedPresetIds || []), presetId];
    }

    const updated = {
      ...avatarSettings,
      deletedPresetIds: nextDeleted,
    };
    setAvatarSettings(updated);
    try {
      await updateAvatarSettings(updated, user);
      toast.success(
        isCurrentlyDeleted
          ? "Avatar predeterminado restaurado en el selector"
          : "Avatar predeterminado eliminado / ocultado del selector"
      );
    } catch (e) {
      toast.error("Error al actualizar estado del avatar");
    }
  };

  const handleResetPresetName = async (presetId) => {
    const newPresetNames = { ...(avatarSettings.presetNames || {}) };
    delete newPresetNames[presetId];
    const updated = {
      ...avatarSettings,
      presetNames: newPresetNames,
    };
    setAvatarSettings(updated);
    try {
      await updateAvatarSettings(updated, user);
      toast.success("Nombre original de fábrica restaurado");
    } catch (e) {
      toast.error("Error al restablecer nombre");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleOpenOfficialPdf = async (docId, filename, download = false) => {
    try {
      let headers = {};
      if (user && typeof user.getIdToken === "function") {
        const token = await user.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(
        `/api/admin/legal-documents/${docId}${download ? "?download=1" : ""}`,
        { headers }
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "No se pudo acceder al documento oficial");
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      } else {
        window.open(blobUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      toast.error(err.message || "Error al abrir el documento oficial");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.storeName.trim()) {
      setOpenSections((prev) => ({ ...prev, identity: true }));
      toast.error("El nombre de la tienda no puede estar vacío");
      return;
    }

    const parsedWithdrawalDays = Number(formData.withdrawalDays);
    if (isNaN(parsedWithdrawalDays) || parsedWithdrawalDays < 14) {
      setOpenSections((prev) => ({ ...prev, returnsPolicy: true }));
      toast.error("El plazo de desistimiento no puede ser inferior al mínimo legal de 14 días naturales (Art. 102 TRLGDCU)");
      return;
    }

    const parsedRefundDays = Number(formData.refundTimeframeDays);
    if (isNaN(parsedRefundDays) || parsedRefundDays > 14 || parsedRefundDays < 1) {
      setOpenSections((prev) => ({ ...prev, returnsPolicy: true }));
      toast.error("El plazo máximo de reembolso debe situarse entre 1 y 14 días naturales (Art. 107.1 TRLGDCU)");
      return;
    }

    setIsSaving(true);
    try {
      // Guardar exclusivamente en settings/store_config
      await updateAdminSettings(
        {
          storeName: formData.storeName.trim(),
          botName: (formData.aiAssistant?.primary?.name || formData.botName || "").trim(),
          aiAssistant: {
            primary: {
              name: (formData.aiAssistant?.primary?.name || formData.botName || "").trim(),
              avatar: (formData.aiAssistant?.primary?.avatar || "").trim(),
              personalityPreset: formData.aiAssistant?.primary?.personalityPreset || "friendly",
              personalityCustom: (formData.aiAssistant?.primary?.personalityCustom || "").trim().slice(0, 500),
            },
            secondary: {
              enabled: Boolean(formData.aiAssistant?.secondary?.enabled),
              name: (formData.aiAssistant?.secondary?.name || "").trim(),
              avatar: (formData.aiAssistant?.secondary?.avatar || "").trim(),
              personalityPreset: formData.aiAssistant?.secondary?.personalityPreset || "mysterious",
              personalityCustom: (formData.aiAssistant?.secondary?.personalityCustom || "").trim().slice(0, 500),
            },
          },
          legalName: formData.legalName.trim(),
          cif: formData.cif.trim(),
          fiscalAddress: formData.fiscalAddress.trim(),
          legalEmail: formData.legalEmail.trim(),
          contactPhone: formData.contactPhone.trim(),
          useAlternativeWhatsApp: Boolean(formData.useAlternativeWhatsApp),
          alternativeWhatsApp: (formData.alternativeWhatsApp || "").trim(),
          logoUrl: formData.logoUrl.trim(),
          registryData: formData.registryData.trim(),
          returnAddress: formData.returnAddress.trim(),
          freeShippingThreshold: Number(formData.freeShippingThreshold) || 95,
          deliveryTimeframe: formData.deliveryTimeframe.trim(),
          defaultHomeShippingMethod: formData.defaultHomeShippingMethod || "correos:standard",
          defaultPickupShippingMethod: formData.defaultPickupShippingMethod || "inpost_es:service_point,national_c2c",
          enableUnstampedShipping: Boolean(formData.enableUnstampedShipping),
          returnCostPolicy: formData.returnCostPolicy,
          footerLocationText: formData.footerLocationText.trim() || "Loeches, Madrid, 28890",
          withdrawalDays: parsedWithdrawalDays,
          itemConditions: (formData.itemConditions || "").trim(),
          refundTimeframeDays: parsedRefundDays,
          refundMethod: (formData.refundMethod || "").trim(),
          customOrdersExcluded: Boolean(formData.customOrdersExcluded),
          returnsRequestProcess: (formData.returnsRequestProcess || "").trim(),
          returnsPolicy: {
            withdrawalDays: parsedWithdrawalDays,
            returnCostPolicy: formData.returnCostPolicy,
            itemConditions: (formData.itemConditions || "").trim(),
            refundTimeframeDays: parsedRefundDays,
            refundMethod: (formData.refundMethod || "").trim(),
            returnAddress: formData.returnAddress.trim(),
            contactEmail: formData.legalEmail.trim(),
            contactPhone: formData.contactPhone.trim(),
            customOrdersExcluded: Boolean(formData.customOrdersExcluded),
            requestProcess: (formData.returnsRequestProcess || "").trim(),
            legalUpdatedAt: new Date().toISOString(),
          },
          currency: formData.currency.toLowerCase(),
          locale: formData.language,
          socialMedia: {
            instagram: (formData.socialMedia?.instagram || "").trim(),
            tiktok: (formData.socialMedia?.tiktok || "").trim(),
            x: (formData.socialMedia?.x || "").trim(),
            facebook: (formData.socialMedia?.facebook || "").trim(),
            youtube: (formData.socialMedia?.youtube || "").trim(),
            threads: (formData.socialMedia?.threads || "").trim(),
          },
          defaultTheme: formData.defaultTheme || "light",
          mainBgColor: formData.mainBgColor || "#ffffff",
          themeLightTone: formData.themeLightTone || "#ffffff",
          themeDarkTone: formData.themeDarkTone || "#09090b",
          showParentProjectFootprint: formData.showParentProjectFootprint !== false,
        },
        user
      );

      // Aplicar moneda si cambió
      if (formData.currency) {
        await changeCurrency(formData.currency);
      }

      toast.success("Ajustes de la tienda actualizados con éxito", {
        icon: "✓",
        duration: 2500,
      });

      // Si cambió el idioma del sitio, cambiar locale
      if (formData.language && formData.language !== locale) {
        changeLocale(formData.language);
      }
    } catch (error) {
      console.error("Error guardando ajustes de la tienda:", error);
      toast.error("Error al persistir en Firestore: " + (error.message || "Sin conexión"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRetryConnection = () => {
    setIsLoadingSettings(true);
    setConnectionError(null);
    fetchAdminSettings(user)
      .then((fresh) => {
        if (fresh) {
          populate(fresh);
          setConnectionError(null);
        }
      })
      .catch((err) => {
        console.error("[Admin Settings] Reintento de conexión fallido:", err);
        setConnectionError(err.message || "No hay conexión con Firebase / Firestore.");
      })
      .finally(() => {
        setIsLoadingSettings(false);
      });
  };

  if (!initialLoaded || isLoadingSettings) {
    return <LoadingState />;
  }

  if (connectionError) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-6 pb-16">
        <div className="p-6 sm:p-8 rounded-2xl bg-amber-50/70 border border-amber-300/80 text-amber-950 space-y-4 shadow-sm backdrop-blur-md">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-100 text-amber-800 shrink-0 border border-amber-200">
              <ShieldAlert className="w-6 h-6 text-amber-700" />
            </div>
            <div className="space-y-1.5 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-amber-950">
                Conexión con Firebase no disponible · Edición Bloqueada
              </h2>
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                No se pueden cargar ni modificar los ajustes de la tienda porque no se ha podido establecer una conexión verificada con <strong>Cloud Firestore</strong>. Por seguridad y para evitar sobrescribir datos existentes o trabajar sobre estados sin persistencia real, la edición ha sido bloqueada.
              </p>
              <div className="p-3 bg-white/80 rounded-xl border border-amber-200/80 text-xs font-mono text-amber-900 mt-2">
                <strong>Diagnóstico:</strong> {connectionError}
              </div>
            </div>
          </div>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleRetryConnection}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-[0.98]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reintentar conexión con Firestore</span>
            </button>
            <span className="text-[11px] text-amber-800">
              Comprueba que tu archivo <code>.env.local</code> contiene las variables de Firebase y reinicia el servidor.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const legalStatus = getLegalDataStatus(formData);
  const activeSocialCount = Object.values(formData.socialMedia || {}).filter(
    (val) => typeof val === "string" && val.trim().length > 0
  ).length;

  return (
    <div className="w-full max-w-full min-w-0 space-y-6 sm:space-y-8 pb-16">
      {/* ─── ENCABEZADO ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Configuración
          </h1>
          <AdminInfoButton
            title="Configuración Global"
            subtitle="Ajustes globales de la tienda: marca comercial, moneda, idioma, estética y cumplimiento legal."
            statusTone={legalStatus.hasMissing || legalStatus.warnings.length > 0 ? "warn" : "ok"}
            items={[
              { label: "Ámbito", value: "Sitio Web" },
              {
                label: "Estado Legal LSSI-CE / RGPD",
                value: legalStatus.hasMissing || legalStatus.warnings.length > 0 ? "Datos pendientes" : "Completo",
                tone: legalStatus.hasMissing || legalStatus.warnings.length > 0 ? "warn" : "ok",
              },
            ]}
            align="left"
            widthClass="w-[92vw] sm:w-[440px]"
            ariaLabel="Ver estado general y legal de la tienda"
          >
            {(legalStatus.hasMissing || legalStatus.warnings.length > 0) && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Configuración Legal Incompleta (LSSI-CE y RGPD). Cumplimenta los datos en{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSections((prev) => ({ ...prev, legalData: true }));
                      const el = document.getElementById("datos-legales");
                      if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="font-bold underline text-amber-950 hover:text-black cursor-pointer"
                  >
                    "Datos Fiscales y Legales del Titular"
                  </button>.
                </p>
                {legalStatus.missingFields.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {legalStatus.missingFields.map((f) => (
                      <span
                        key={f.field}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-950 border border-amber-400/50"
                      >
                        {f.label}
                      </span>
                    ))}
                  </div>
                )}
                {legalStatus.warnings.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {legalStatus.warnings.map((w) => (
                      <span
                        key={w.field}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-900 border border-rose-400/40"
                      >
                        {w.label}: {w.error}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </AdminInfoButton>
        </div>

        {(legalStatus.hasMissing || legalStatus.warnings.length > 0) && (
          <button
            type="button"
            onClick={() => {
              setOpenSections((prev) => ({ ...prev, legalData: true }));
              const el = document.getElementById("datos-legales");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-900 border border-amber-400/40 hover:bg-amber-500/25 transition cursor-pointer"
          >
            <span>⚠️ Revisar datos legales</span>
          </button>
        )}
      </div>

      {/* ─── PANEL FLOTANTE CONJUNTO: CONTROL DE MÓDULOS ─── */}
      <div className="sticky top-16 z-20 -mx-1 sm:mx-0 rounded-[22px] bg-[#0A1128]/85 backdrop-blur-2xl text-slate-100 border border-white/15 shadow-[0_20px_50px_-15px_rgba(7,13,31,0.5),inset_0_1px_0_rgba(255,255,255,0.2)] overflow-hidden transition-all duration-300">
        {/* Barra de Control Global de Módulos de Configuración */}
        <div className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 bg-white/[0.03]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <ChevronsUpDown className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold text-white leading-tight">
                  Módulos de Configuración
                </span>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-md">
                  {Object.values(openSections).filter(Boolean).length} de 7 abiertos
                </span>
                <AdminInfoButton
                  size="xs"
                  variant="dark"
                  statusTone="ok"
                  title="Custodia Oficial LOPD / RGPD"
                  subtitle="Modificar los datos fiscales actualiza todos los textos legales dinámicos de la tienda y correos, pero no modifica los PDFs de gestoría en protecciondatosPuroReset/."
                  items={[
                    { label: "Documentación", value: "Oficial LOPD Inmutable", tone: "ok" },
                  ]}
                  align="left"
                  widthClass="w-80 sm:w-96"
                  ariaLabel="Ver aviso legal de custodia LOPD/RGPD"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={expandAllSections}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all duration-300 flex items-center gap-1.5 border border-white/20 cursor-pointer shadow-[0_2px_8px_-2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.2)] active:scale-[0.98]"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Expandir todo</span>
            </button>
            <button
              type="button"
              onClick={collapseAllSections}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all duration-300 flex items-center gap-1.5 border border-white/20 cursor-pointer shadow-[0_2px_8px_-2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.2)] active:scale-[0.98]"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Colapsar todo</span>
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ─── TARJETA DESTACADA: EMPRESAS DE ENVÍO Y ETIQUETAS SENDCLOUD (DESACTIVADA) ─── */}
        {false && (
        <div
          id="transportistas-sendcloud"
          className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
            openSections.shippingCarriers ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
          }`}
        >
          <button
            type="button"
            onClick={() => toggleSection("shippingCarriers")}
            aria-expanded={openSections.shippingCarriers}
            className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-50 text-amber-700 rounded-xl shrink-0 border border-amber-200/60">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">
                    Empresas de Transporte y Etiquetas (Sendcloud Plan Básico)
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Sincronizado con Checkout y Etiquetas PDF
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                  Elige qué empresa y servicio oficial imprime las etiquetas de envíos a domicilio y de pedidos a punto de recogida.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 ml-3">
              {formData.enableUnstampedShipping && (
                <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                  🧪 Modo Pruebas Activo
                </span>
              )}
              <span className="hidden md:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                {(SENDCLOUD_HOME_SHIPPING_OPTIONS.find((o) => o.code === formData.defaultHomeShippingMethod)?.shortLabel) || "Correos Estándar"} • {(SENDCLOUD_PICKUP_SHIPPING_OPTIONS.find((o) => o.code === formData.defaultPickupShippingMethod)?.shortLabel) || "InPost"}
              </span>
              <div
                className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                  openSections.shippingCarriers ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {openSections.shippingCarriers && (
            <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-5 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Selector 1: Envíos a Domicilio */}
                <div className="p-4 rounded-xl bg-gray-50/70 border border-gray-200/90 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-amber-100/80 text-amber-900 border border-amber-200">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-900 uppercase tracking-wider">
                          Empresa de Envíos a Domicilio
                        </label>
                        <span className="text-[11px] text-gray-500">
                          Entrega en dirección del cliente (<code>home_delivery</code>)
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white text-gray-700 border border-gray-200">
                      {formData.defaultHomeShippingMethod}
                    </span>
                  </div>

                  <select
                    name="defaultHomeShippingMethod"
                    value={formData.defaultHomeShippingMethod || "correos:standard"}
                    onChange={handleChange}
                    className="w-full text-xs sm:text-sm font-semibold text-gray-900 px-3.5 py-2.5 bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all cursor-pointer shadow-2xs"
                  >
                    {SENDCLOUD_HOME_SHIPPING_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.name} ({opt.carrier} · {opt.estimatedDays})
                      </option>
                    ))}
                  </select>

                  {(() => {
                    const selectedHome =
                      SENDCLOUD_HOME_SHIPPING_OPTIONS.find((o) => o.code === formData.defaultHomeShippingMethod) ||
                      SENDCLOUD_HOME_SHIPPING_OPTIONS[0];
                    return (
                      <div className="p-3 rounded-lg bg-white border border-gray-200/80 text-[11px] text-gray-600 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-gray-900">
                            {selectedHome.carrier} · {selectedHome.shortLabel}
                          </span>
                          <span className="font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            ⏱️ {selectedHome.estimatedDays}
                          </span>
                        </div>
                        <p className="text-gray-500 leading-relaxed">
                          {selectedHome.description}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                {/* Selector 2: Envíos a Punto de Recogida */}
                <div className="p-4 rounded-xl bg-gray-50/70 border border-gray-200/90 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-indigo-100/80 text-indigo-900 border border-indigo-200">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-900 uppercase tracking-wider">
                          Empresa de Punto de Recogida
                        </label>
                        <span className="text-[11px] text-gray-500">
                          Taquillas Locker y oficinas (<code>service_point</code>)
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white text-gray-700 border border-gray-200">
                      {formData.defaultPickupShippingMethod}
                    </span>
                  </div>

                  <select
                    name="defaultPickupShippingMethod"
                    value={formData.defaultPickupShippingMethod || "inpost_es:service_point,national_c2c"}
                    onChange={handleChange}
                    className="w-full text-xs sm:text-sm font-semibold text-gray-900 px-3.5 py-2.5 bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all cursor-pointer shadow-2xs"
                  >
                    {SENDCLOUD_PICKUP_SHIPPING_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.name} ({opt.carrier} · {opt.estimatedDays})
                      </option>
                    ))}
                  </select>

                  {(() => {
                    const selectedPickup =
                      SENDCLOUD_PICKUP_SHIPPING_OPTIONS.find((o) => o.code === formData.defaultPickupShippingMethod) ||
                      SENDCLOUD_PICKUP_SHIPPING_OPTIONS[0];
                    return (
                      <div className="p-3 rounded-lg bg-white border border-gray-200/80 text-[11px] text-gray-600 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-gray-900">
                            {selectedPickup.carrier} · {selectedPickup.shortLabel}
                          </span>
                          <span className="font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            ⏱️ {selectedPickup.estimatedDays}
                          </span>
                        </div>
                        <p className="text-gray-500 leading-relaxed">
                          {selectedPickup.description}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Modo de Pruebas Sendcloud: Unstamped Post (Carta no franqueada) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-amber-50/70 border border-amber-200/90 shadow-2xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-gray-900">
                      Modo Pruebas Sendcloud: Unstamped Post
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${formData.enableUnstampedShipping ? "bg-amber-200 text-amber-900 border border-amber-300" : "bg-gray-100 text-gray-600 border border-gray-200"}`}>
                      {formData.enableUnstampedShipping ? "🧪 Activo en Checkout y Devoluciones" : "Inactivo"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed max-w-xl">
                    Habilita la opción de envío y devolución gratuita <strong>Unstamped post (Carta no franqueada · <code>sendcloud:letter</code>)</strong>. Permite hacer compras de prueba completas y tramitar devoluciones en Sendcloud sin cobrar portes al cliente y sin requerir saldo ni tarjeta de facturación en Sendcloud.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    name="enableUnstampedShipping"
                    checked={Boolean(formData.enableUnstampedShipping)}
                    onChange={(e) => setFormData((prev) => ({ ...prev, enableUnstampedShipping: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-gray-100">
                <p className="text-[11px] text-gray-500">
                  Al guardar, todas las etiquetas nuevas (automáticas en Checkout o generadas desde el panel de pedidos) usarán el código Sendcloud seleccionado.
                </p>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? "Guardando..." : "Guardar Transportistas"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
        )}

        {/* ─── TARJETA 1: IDENTIDAD Y CARACTERÍSTICAS DEL SITIO ─── */}
        <div
          id="identidad-sitio"
          className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
            openSections.identity ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
          }`}
        >
          {/* Cabecera Desplegable Interactiva */}
          <button
            type="button"
            onClick={() => toggleSection("identity")}
            aria-expanded={openSections.identity}
            className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-gray-900">
                  Identidad y Características del Sitio
                </h2>
                <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                  Nombre de la tienda, eslogan, contacto, moneda e idioma principal.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 ml-3">
              <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                {formData.storeName || "PURO RESET"} • {formData.currency?.toUpperCase() || "EUR"}
              </span>
              <div
                className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                  openSections.identity ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {/* Cuerpo desplegado */}
          {openSections.identity && (
            <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-5 sm:space-y-6 animate-in fade-in duration-150">

          <div className="space-y-5">
            {/* Nombre de la Tienda */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Nombre de la Tienda (Sitio Web) *
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-rose-100 text-rose-800">
                    Obligatorio
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
                    Público
                  </span>
                </div>
              </div>
              <input
                type="text"
                name="storeName"
                value={formData.storeName}
                onChange={handleChange}
                required
                placeholder="Ej: PURO RESET"
                className="w-full text-sm font-semibold text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all"
              />
              <p className="text-[11px] text-gray-400 mt-1.5">
                Se muestra en la barra de navegación, pie de página, emails y título de la pestaña del navegador.
              </p>
            </div>

            {/* Canales Oficiales de Contacto y Asistencia (Referencia Vinculada a Datos Legales) */}
            <div className="p-3.5 bg-gray-50/80 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-gray-900 flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-orange-500" />
                  <span>Atención al Cliente y Plantillas de Resend</span>
                </span>
                <p className="text-[11px] text-gray-500">
                  Email activo: <strong>{formData.legalEmail || "Pendiente de configurar"}</strong>
                  {formData.contactPhone ? (
                    <span> · Tel: <strong>{formData.contactPhone}</strong></span>
                  ) : (
                    <span> · Tel: <em>No configurado (opcional)</em></span>
                  )}
                </p>
              </div>
              <a
                href="#datos-legales"
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Configurar en Datos Fiscales y Legales</span>
                <span>↓</span>
              </a>
            </div>

            {/* Logotipo Oficial y Esencia de Marca (Google Image Address / Resend Email Header) */}
            <div className="pt-1">
              <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
                <span>Dirección de imagen en Google / URL del Logotipo Oficial</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                <input
                  type="url"
                  name="logoUrl"
                  value={formData.logoUrl}
                  onChange={handleChange}
                  placeholder="https://drive.google.com/file/d/... o https://.../brand/puro-reset-logo.png"
                  className="w-full text-xs font-mono text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                {formData.logoUrl && (
                  <div className="shrink-0 px-3 py-1.5 bg-[#0A0E17] border border-gray-800 rounded-xl flex items-center gap-2">
                    <span className="text-[10px] uppercase font-mono text-gray-400">Vista previa:</span>
                    <img
                      src={
                        formData.logoUrl.includes('drive.google.com')
                          ? formData.logoUrl.replace(/\/file\/d\/([a-zA-Z0-9_-]+).*/, 'https://lh3.googleusercontent.com/d/$1')
                          : formData.logoUrl
                      }
                      alt="Logo Tienda"
                      className="max-h-7 max-w-[130px] object-contain"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  </div>
                )}
              </div>
              <p className="text-[11px] text-gray-400 mt-1.5">
                Admite enlaces directos de Google (Google Drive, Cloud Storage, Firebase) o URLs HTTPS públicas. Se utiliza como cabecera oficial en los correos automáticos de Resend para que el logotipo y la esencia de marca se vean nítidos en Gmail y Outlook sin bloqueos de SVG.
              </p>
            </div>

            {/* Grid Moneda e Idioma */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {/* Moneda */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-amber-500" />
                  <span>Moneda Principal</span>
                </label>
                <select
                  name="currency"
                  value={formData.currency}
                  onChange={handleChange}
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all cursor-pointer shadow-2xs"
                >
                  <option value="EUR">Euro (€ - EUR)</option>
                  <option value="USD">Dólar ($ - USD)</option>
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Divisa oficial para los precios, checkout y estadísticas de ventas.
                </p>
              </div>

              {/* Idioma */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-500" />
                  <span>Idioma Predeterminado</span>
                </label>
                <select
                  name="language"
                  value={formData.language}
                  onChange={handleChange}
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all cursor-pointer shadow-2xs"
                >
                  <option value="es-ES">🇪🇸 Castellano (Español)</option>
                  <option value="en-US">🇬🇧 English (Inglés)</option>
                  <option value="fr-FR">🇫🇷 Français (Francés)</option>
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Idioma principal de la interfaz y catálogo de productos.
                </p>
              </div>
            </div>

            {/* Tema Predeterminado de la Web (Light / Dark / System) */}
            <div className="pt-3 border-t border-gray-100">
              <label className="block text-xs font-bold text-gray-700 mb-2 uppercase tracking-wider flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Tema Predeterminado de la Web</span>
                </span>
                <span className="font-mono text-xs font-semibold text-gray-600 uppercase">
                  {formData.defaultTheme === "dark" ? "Oscuro" : formData.defaultTheme === "system" ? "Automático" : "Claro"}
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: "light",
                    title: "Tema Claro",
                    desc: "Fondos blancos, estética editorial luminosa y contrastes nítidos",
                    icon: Sun,
                    iconColor: "text-amber-500",
                  },
                  {
                    id: "dark",
                    title: "Tema Oscuro",
                    desc: "Obsidian #09090b, estética de lujo nocturno y tipografía blanca",
                    icon: Moon,
                    iconColor: "text-indigo-400",
                  },
                  {
                    id: "system",
                    title: "Automático (Sistema)",
                    desc: "Respeta el modo claro u oscuro configurado en el dispositivo del usuario",
                    icon: Monitor,
                    iconColor: "text-blue-500",
                  },
                ].map((opt) => {
                  const isSelected = (formData.defaultTheme || "light") === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, defaultTheme: opt.id }))}
                      className={`p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-2.5 cursor-pointer ${
                        isSelected
                          ? "border-neutral-900 bg-neutral-900/5 ring-1 ring-neutral-900 shadow-2xs"
                          : "border-gray-200 hover:border-gray-300 hover:bg-gray-50/70"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-bold text-xs text-gray-900">
                          <Icon className={`w-4 h-4 ${opt.iconColor}`} />
                          <span>{opt.title}</span>
                        </span>
                        {isSelected && (
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-gray-400 mt-2">
                Define el tema de partida con el que se renderizan todas las secciones de la tienda para nuevos visitantes. Los usuarios también pueden alternarlo libremente desde la cabecera.
              </p>

              {/* Tono Claro Principal de la Tienda */}
              <div className="pt-4 border-t border-gray-100 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5 uppercase tracking-wider">
                    <Sun className="w-3.5 h-3.5 text-amber-500" />
                    <span>Tono Claro Principal de la Web</span>
                  </label>
                  <span className="text-[10px] font-bold text-gray-500 font-mono">
                    {formData.themeLightTone}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {THEME_LIGHT_TONES.map((tone) => {
                    const isSelected = (formData.themeLightTone || "#ffffff").toLowerCase() === tone.hex.toLowerCase();
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, themeLightTone: tone.hex }))}
                        className={`p-2.5 rounded-xl border text-left transition-all relative flex flex-col gap-1.5 cursor-pointer ${
                          isSelected
                            ? "border-neutral-900 bg-neutral-900/5 ring-1 ring-neutral-900 shadow-2xs"
                            : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            style={{ backgroundColor: tone.hex, borderColor: tone.borderHex || "#d4d4d8" }}
                            className="w-5 h-5 rounded-md border shadow-2xs flex items-center justify-center shrink-0"
                          >
                            {isSelected && <Check className="w-3 h-3 text-gray-900 stroke-[3]" />}
                          </div>
                          <span className="text-[9px] font-bold text-gray-500">{tone.badge}</span>
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-gray-900 truncate">{tone.name}</p>
                          <p className="text-[9px] text-gray-400 font-mono">{tone.hex}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tono Oscuro Principal de la Tienda */}
              <div className="pt-4 border-t border-gray-100 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5 uppercase tracking-wider">
                    <Moon className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Tono Oscuro Principal de la Web</span>
                  </label>
                  <span className="text-[10px] font-bold text-gray-500 font-mono">
                    {formData.themeDarkTone}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {THEME_DARK_TONES.map((tone) => {
                    const isSelected = (formData.themeDarkTone || "#09090b").toLowerCase() === tone.hex.toLowerCase();
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, themeDarkTone: tone.hex }))}
                        className={`p-2.5 rounded-xl border text-left transition-all relative flex flex-col gap-1.5 cursor-pointer ${
                          isSelected
                            ? "border-neutral-900 bg-neutral-900/5 ring-1 ring-neutral-900 shadow-2xs"
                            : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            style={{ backgroundColor: tone.hex, borderColor: tone.borderHex || "#27272a" }}
                            className="w-5 h-5 rounded-md border shadow-2xs flex items-center justify-center shrink-0"
                          >
                            {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                          </div>
                          <span className="text-[9px] font-bold text-gray-500">{tone.badge}</span>
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-gray-900 truncate">{tone.name}</p>
                          <p className="text-[9px] text-gray-400 font-mono">{tone.hex}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Huella de Proyecto Superior (Firma "BY NOXA") */}
              <div className="pt-4 border-t border-gray-100 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5 uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5 text-[#FF5E00]" />
                      <span>Huella de Proyecto Superior (Firma "BY NOXA")</span>
                    </label>
                    <p className="text-[11px] text-gray-500">
                      Activa o desactiva la firma de marca superior en la cabecera (menú móvil), pie de página, login y portadas de toda la web.
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                      formData.showParentProjectFootprint !== false
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-gray-100 text-gray-600 border-gray-200"
                    }`}
                  >
                    {formData.showParentProjectFootprint !== false ? "Visible / Activa" : "Oculta / Desactivada"}
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-gray-200/90 bg-gray-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#0A1128] border border-gray-800 flex items-center justify-center shrink-0">
                      <NoxaLogo className="h-3.5 w-auto" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">
                          Firma de autor "· BY NOXA"
                        </span>
                        <span className="text-[10px] font-mono text-gray-400">
                          {formData.showParentProjectFootprint !== false ? "Visible en toda la web" : "Oculta en toda la web"}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {formData.showParentProjectFootprint !== false
                          ? "La tienda muestra la huella de respaldo del atelier '· BY NOXA' en el menú de navegación, cabeceras, portadas editoriales y footer."
                          : "La tienda opera de forma 100% independiente mostrando exclusivamente la identidad 'PURO RESET' sin referencias a proyectos superiores."}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={formData.showParentProjectFootprint !== false}
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        showParentProjectFootprint: prev.showParentProjectFootprint === false ? true : false,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#FF5E00] focus:ring-offset-2 ${
                      formData.showParentProjectFootprint !== false ? "bg-[#FF5E00]" : "bg-gray-300"
                    }`}
                  >
                    <span className="sr-only">Activar o desactivar huella de proyecto superior</span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        formData.showParentProjectFootprint !== false ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

      {/* ─── TARJETA 2: REDES SOCIALES Y COMUNIDAD DIGITAL ─── */}
      <div
        id="redes-sociales"
        className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
          openSections.socialMedia ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
        }`}
      >
        {/* Cabecera Desplegable Interactiva */}
        <button
          type="button"
          onClick={() => toggleSection("socialMedia")}
          aria-expanded={openSections.socialMedia}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-pink-50 text-pink-600 rounded-xl shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-gray-900">
                Redes Sociales y Comunidad Digital
              </h2>
              <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                Perfiles oficiales para el footer de la web, correos electrónicos (Resend) y llamadas a la acción.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-3">
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                activeSocialCount > 0
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-gray-100 text-gray-700 border-gray-200"
              }`}
            >
              {activeSocialCount} {activeSocialCount === 1 ? "red conectada" : "redes conectadas"}
            </span>
            <div
              className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                openSections.socialMedia ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        </button>

        {/* Cuerpo desplegado */}
        {openSections.socialMedia && (
          <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-6 animate-in fade-in duration-150">
            {/* Banner informativo editorial */}
            <div className="p-4 bg-gradient-to-r from-gray-900 to-slate-900 rounded-xl text-white text-xs space-y-2 border border-gray-800 shadow-sm">
              <div className="flex items-center gap-2 text-[#FF5E00] font-bold uppercase tracking-wider text-[11px]">
                <AtSign className="w-3.5 h-3.5" />
                <span>Sincronización Automática en Toda la Plataforma</span>
              </div>
              <p className="text-gray-300 leading-relaxed text-[11px]">
                Configura los usuarios de tus redes sociales oficiales (puedes escribir el usuario con o sin <code>@</code> o la dirección web completa). Cualquier cambio guardado sustituye los identificadores por defecto (como <code>@puroreset.atelier</code>) y se sincroniza en vivo en:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-[11px]">
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                  <span className="font-bold text-white block mb-0.5">1. Pie de Página (Footer)</span>
                  <span className="text-gray-400">Logotipos oficiales de cada red que tenga usuario añadido, enlazando directo a tu perfil.</span>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                  <span className="font-bold text-white block mb-0.5">2. Emails de Resend</span>
                  <span className="text-gray-400">Mención dinámica en los correos de pedidos entregados y solicitud de valoraciones.</span>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                  <span className="font-bold text-white block mb-0.5">3. Llamadas a la Acción</span>
                  <span className="text-gray-400">Etiqueta oficial para que los clientes etiqueten y muestren sus fits en redes.</span>
                </div>
              </div>
            </div>

            {/* Grid de Redes Sociales */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SOCIAL_NETWORKS_META.map((net) => {
                const val = formData.socialMedia?.[net.id] || "";
                const hasVal = Boolean(val && val.trim().length > 0);
                const fullUrl = hasVal ? getSocialUrl(net.id, val) : "";

                return (
                  <div
                    key={net.id}
                    className={`p-4 rounded-xl border transition-all duration-200 ${
                      hasVal
                        ? "bg-white border-gray-300 shadow-xs ring-1 ring-gray-950/5"
                        : "bg-gray-50/60 border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-gray-900 text-white flex items-center justify-center shrink-0">
                          <SocialIcon network={net.id} className="w-3.5 h-3.5" />
                        </div>
                        <label className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                          {net.name}
                        </label>
                      </div>
                      {hasVal ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Activo
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                          Opcional
                        </span>
                      )}
                    </div>

                    <div className="relative flex items-center">
                      <span className="absolute left-3 text-xs font-mono text-gray-400 select-none">
                        @
                      </span>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => handleSocialMediaChange(net.id, e.target.value)}
                        placeholder={net.placeholder}
                        className="w-full text-xs font-mono text-gray-900 pl-7 pr-3 py-2 bg-white rounded-lg border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-[10px] text-gray-400 line-clamp-1">
                        {net.description}
                      </p>
                      {hasVal && fullUrl && (
                        <a
                          href={fullUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                          title={`Abrir perfil: ${fullUrl}`}
                        >
                          <span>Probar</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Vista Previa en Vivo del Footer y Emails */}
            <div className="p-4 bg-[#0A1128] rounded-xl border border-[#1F2937] text-white space-y-3">
              <div className="flex items-center justify-between border-b border-[#1F2937] pb-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E00] animate-pulse" />
                  <span>Vista previa en vivo del Footer</span>
                </span>
                <span className="text-[10px] font-mono text-gray-400">
                  Estilo Editorial Minimalista
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-gray-400 block mb-1.5 font-bold">
                    Comunidad &amp; Redes
                  </span>
                  {activeSocialCount > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {SOCIAL_NETWORKS_META.filter((m) => Boolean(formData.socialMedia?.[m.id]?.trim())).map((m) => (
                        <div
                          key={m.id}
                          className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-gray-300"
                          title={`${m.name}: ${getSocialDisplayHandle(m.id, formData.socialMedia[m.id])}`}
                        >
                          <SocialIcon network={m.id} className="w-4 h-4" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-400 italic">
                      No hay redes configuradas. El bloque no se mostrará en el footer hasta que introduzcas al menos un usuario.
                    </p>
                  )}
                </div>

                {Boolean(formData.socialMedia?.instagram?.trim()) && (
                  <div className="sm:border-l sm:border-[#1F2937] sm:pl-4 text-[11px] text-gray-400 space-y-1">
                    <span className="font-mono text-[10px] uppercase text-[#FF5E00] block font-bold">
                      Llamada a la Acción (Emails &amp; Reseñas)
                    </span>
                    <p className="font-sans text-gray-300">
                      &quot;Menciónanos en Instagram: <strong className="text-[#FF5E00]">@{cleanSocialHandle('instagram', formData.socialMedia.instagram)}</strong> para salir en el feed oficial.&quot;
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── TARJETA 3: ASISTENTE VIRTUAL DE IA Y PERSONAJES (EASTER EGG) ─── */}
      <div
        id="asistente-ia"
        className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
          openSections.aiAssistant ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
        }`}
      >
        {/* Cabecera Desplegable Interactiva */}
        <button
          type="button"
          onClick={() => toggleSection("aiAssistant")}
          aria-expanded={openSections.aiAssistant}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-50 text-purple-700 rounded-xl shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-gray-900">
                  Asistente Virtual de IA y Personajes
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                  Easter Egg
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                Personaliza la identidad, avatar y personalidad del asistente principal y del personaje secreto.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-3">
            <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
              {formData.aiAssistant?.primary?.name || formData.botName || "Pant"} • {formData.aiAssistant?.secondary?.enabled ? "Easter Egg Activo" : "1 Personaje"}
            </span>
            <div
              className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                openSections.aiAssistant ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        </button>

        {/* Cuerpo desplegado */}
        {openSections.aiAssistant && (
          <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-6 animate-in fade-in duration-150">
            {/* Banner de Reglas Supremas Inquebrantables */}
            <div className="p-3.5 bg-neutral-900 text-neutral-200 rounded-xl border border-neutral-800 text-xs space-y-1 shadow-xs">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Reglas Fijas del Sistema (Inalterables por cualquier personalidad)</span>
              </p>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Sea cual sea la personalidad configurada, la IA siempre: <strong>1)</strong> avisará con transparencia de que es un modelo de IA; <strong>2)</strong> nunca solicitará contraseñas ni datos bancarios; <strong>3)</strong> responderá sobre devoluciones única y exclusivamente con la política oficial configurada; <strong>4)</strong> no inventará precios ni promesas de stock; y <strong>5)</strong> responderá en el idioma del usuario.
              </p>
            </div>

            {/* ── SUB-DESPLEGABLE: PERSONAJE PRINCIPAL ── */}
            <div className="rounded-2xl bg-gray-50/60 border border-gray-200/90 overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSubSection("aiPrimary")}
                aria-expanded={openSubSections.aiPrimary}
                className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left hover:bg-gray-100/70 transition-colors cursor-pointer select-none"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-xs sm:text-sm font-bold text-gray-900 uppercase tracking-wider">
                    Personaje Principal (Público en toda la web)
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800">
                    Siempre Activo
                  </span>
                  <div className={`p-1 rounded-md text-gray-400 transition-transform duration-150 ${openSubSections.aiPrimary ? "rotate-180 text-gray-800" : ""}`}>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </button>

              {openSubSections.aiPrimary && (
                <div className="p-4 sm:p-5 pt-3 border-t border-gray-200/70 space-y-4 animate-in fade-in duration-100">

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Nombre Principal */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                  Nombre del Asistente Principal *
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={formData.aiAssistant?.primary?.name || ""}
                  onChange={(e) => handleAiAssistantChange("primary", "name", e.target.value)}
                  placeholder="Ej: Pant"
                  className="w-full text-sm font-semibold text-gray-900 px-3.5 py-2.5 bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                  required
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Se usa en el widget flotante, mensaje de bienvenida, cabecera y aria-labels de toda la tienda.
                </p>
              </div>

              {/* Avatar Principal */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                  Avatar / Icono del Asistente Principal
                </label>
                <div className="flex items-center gap-3">
                  <div className="relative w-12 h-12 rounded-full overflow-hidden border border-gray-300 bg-neutral-900 shrink-0 shadow-xs flex items-center justify-center">
                    {formData.aiAssistant?.primary?.avatar ? (
                      <img
                        src={formData.aiAssistant.primary.avatar}
                        alt="Avatar Principal"
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <Bot className="w-6 h-6 text-gray-400" />
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 flex-1">
                    <button
                      type="button"
                      onClick={() => setShowPrimaryAvatarPicker(!showPrimaryAvatarPicker)}
                      className="px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 rounded-lg border border-gray-200 transition-all flex items-center gap-1.5"
                    >
                      <Smile className="w-3.5 h-3.5 text-purple-600" />
                      <span>Elegir Preset</span>
                    </button>
                    <label className="px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 rounded-lg border border-gray-200 transition-all cursor-pointer flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{isUploadingAssistantAvatar === 'primary' ? "Comprimiendo..." : "Subir Imagen"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={isUploadingAssistantAvatar === 'primary'}
                        onChange={(e) => handleAssistantAvatarUpload("primary", e)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleAiAssistantChange("primary", "avatar", "")}
                      className="px-2 py-1.5 text-[11px] font-medium text-gray-500 hover:text-gray-900 transition-colors"
                      title="Quitar avatar"
                    >
                      Quitar
                    </button>
                  </div>
                </div>

                {/* Selector Desplegable de Avatares Predefinidos */}
                {showPrimaryAvatarPicker && (
                  <div className="mt-3 p-3 bg-white rounded-xl border border-gray-200 shadow-md space-y-2">
                    <p className="text-[11px] font-bold text-gray-700">Elige un avatar vectorial o la pantera:</p>
                    <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleAiAssistantChange("primary", "avatar", "/pantera-avatar.webp");
                          setShowPrimaryAvatarPicker(false);
                        }}
                        className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-emerald-500 bg-neutral-900 hover:scale-110 transition-transform"
                        title="Pantera Oficial"
                      >
                        <img src="/pantera-avatar.webp" alt="Pantera" className="w-full h-full object-cover" />
                      </button>
                      {PRESET_AVATARS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            handleAiAssistantChange("primary", "avatar", p.url);
                            setShowPrimaryAvatarPicker(false);
                          }}
                          className="relative w-9 h-9 rounded-full overflow-hidden border border-gray-200 hover:border-purple-500 hover:scale-110 transition-transform bg-white"
                          title={p.name}
                        >
                          <img src={p.url} alt={p.name} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Selector de Presets de Personalidad */}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                Preset de Personalidad (Tono de Conversación)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {Object.entries(PERSONALITY_PRESETS.primary).filter(([k]) => k !== 'custom').map(([key, item]) => {
                  const isSelected = (formData.aiAssistant?.primary?.personalityPreset || 'friendly') === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleAiAssistantChange("primary", "personalityPreset", key)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-purple-50/70 border-purple-300 ring-2 ring-purple-500/20"
                          : "bg-white border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-gray-900">{item.label.split('(')[0]}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-purple-600" />}
                      </div>
                      <p className="text-[11px] text-gray-500 line-clamp-2">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Texto Libre de Personalidad */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Instrucciones adicionales de personalidad (Texto libre)
                </label>
                <span className="text-[10px] text-gray-400">
                  {(formData.aiAssistant?.primary?.personalityCustom || "").length}/500 caracteres
                </span>
              </div>
              <textarea
                rows={2}
                maxLength={500}
                value={formData.aiAssistant?.primary?.personalityCustom || ""}
                onChange={(e) => handleAiAssistantChange("primary", "personalityCustom", e.target.value)}
                placeholder="Ej: Destaca que las prendas oversize sientan holgadas y sugiere siempre mirar la tabla de medidas..."
                className="w-full text-xs text-gray-900 p-3 bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs resize-none"
              />
            </div>

            {/* Canal WhatsApp de Pant */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs">
              <span className="text-gray-600">WhatsApp de derivación:</span>
              <span className="font-mono font-semibold text-gray-900">
                {formData.useAlternativeWhatsApp && formData.alternativeWhatsApp?.trim()
                  ? `${formData.alternativeWhatsApp.trim()} (WhatsApp alternativo)`
                  : (formData.contactPhone || "Mismo que teléfono de contacto")}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ── SUB-DESPLEGABLE: PERSONAJE SECUNDARIO (EASTER EGG) ── */}
      <div className="rounded-2xl bg-neutral-900 text-white border border-neutral-800 overflow-hidden shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 border-b border-neutral-800">
          <button
            type="button"
            onClick={() => toggleSubSection("aiSecondary")}
            aria-expanded={openSubSections.aiSecondary}
            className="flex items-center gap-2.5 text-left flex-1 cursor-pointer select-none group"
          >
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${formData.aiAssistant?.secondary?.enabled ? 'bg-purple-400 animate-pulse' : 'bg-neutral-600'}`} />
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span>Personaje Secundario (Easter Egg)</span>
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                </h3>
              </div>
              <p className="text-[11px] text-neutral-400">
                Se activa cuando el usuario le pide explícitamente en el chat hablar con él por su nombre.
              </p>
            </div>
            <div className={`ml-auto sm:ml-2 p-1 rounded-md text-neutral-400 group-hover:text-white transition-transform duration-150 ${openSubSections.aiSecondary ? "rotate-180" : ""}`}>
              <ChevronDown className="w-3.5 h-3.5" />
            </div>
          </button>

          {/* Interruptor ON/OFF */}
          <button
            type="button"
            onClick={() => handleAiAssistantChange("secondary", "enabled", !formData.aiAssistant?.secondary?.enabled)}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer self-start sm:self-center shrink-0 ${
              formData.aiAssistant?.secondary?.enabled
                ? "bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30"
                : "bg-neutral-800 hover:bg-neutral-700 text-neutral-400 border border-neutral-700"
            }`}
          >
            <span>{formData.aiAssistant?.secondary?.enabled ? "ACTIVADO" : "DESACTIVADO"}</span>
            <span className={`w-3.5 h-3.5 rounded-full ${formData.aiAssistant?.secondary?.enabled ? "bg-white" : "bg-neutral-500"}`} />
          </button>
        </div>

        {openSubSections.aiSecondary && (
          <div className="p-4 sm:p-5 pt-3 space-y-4 animate-in fade-in duration-100">
            {formData.aiAssistant?.secondary?.enabled ? (
              <div className="space-y-4 pt-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Nombre Secundario */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5 uppercase tracking-wider">
                      Nombre del Personaje Secundario *
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={formData.aiAssistant?.secondary?.name || ""}
                      onChange={(e) => handleAiAssistantChange("secondary", "name", e.target.value)}
                      placeholder="Ej: Noxa"
                      className="w-full text-sm font-semibold text-white px-3.5 py-2.5 bg-neutral-950 rounded-xl border border-neutral-700 focus:border-purple-500 focus:outline-none transition-all shadow-2xs"
                      required
                    />
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Palabra clave que disparará el cambio (ej: &quot;quiero hablar con {formData.aiAssistant?.secondary?.name || 'Noxa'}&quot;).
                    </p>
                  </div>

                  {/* Avatar Secundario */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5 uppercase tracking-wider">
                      Avatar del Personaje Secundario
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="relative w-12 h-12 rounded-full overflow-hidden border border-purple-500/50 bg-neutral-950 shrink-0 shadow-xs flex items-center justify-center">
                        {formData.aiAssistant?.secondary?.avatar ? (
                          <img
                            src={formData.aiAssistant.secondary.avatar}
                            alt="Avatar Secundario"
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <Bot className="w-6 h-6 text-purple-400" />
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 flex-1">
                        <button
                          type="button"
                          onClick={() => setShowSecondaryAvatarPicker(!showSecondaryAvatarPicker)}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg border border-neutral-700 transition-all flex items-center gap-1.5"
                        >
                          <Smile className="w-3.5 h-3.5 text-purple-400" />
                          <span>Elegir Preset</span>
                        </button>
                        <label className="px-2.5 py-1.5 text-xs font-medium text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg border border-neutral-700 transition-all cursor-pointer flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-purple-400" />
                          <span>{isUploadingAssistantAvatar === 'secondary' ? "Comprimiendo..." : "Subir Imagen"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isUploadingAssistantAvatar === 'secondary'}
                            onChange={(e) => handleAssistantAvatarUpload("secondary", e)}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleAiAssistantChange("secondary", "avatar", "")}
                          className="px-2 py-1.5 text-[11px] font-medium text-neutral-400 hover:text-white transition-colors"
                          title="Quitar avatar secundario"
                        >
                          Quitar
                        </button>
                      </div>
                    </div>

                    {/* Selector Desplegable de Avatares Secundario */}
                    {showSecondaryAvatarPicker && (
                      <div className="mt-3 p-3 bg-neutral-950 rounded-xl border border-neutral-800 shadow-xl space-y-2">
                        <p className="text-[11px] font-bold text-neutral-300">Elige un avatar para el secundario:</p>
                        <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              handleAiAssistantChange("secondary", "avatar", "/brand/pantera-mascota.png");
                              setShowSecondaryAvatarPicker(false);
                            }}
                            className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-purple-500 bg-neutral-900 hover:scale-110 transition-transform"
                            title="Mascota Sombra"
                          >
                            <img src="/brand/pantera-mascota.png" alt="Mascota" className="w-full h-full object-cover" />
                          </button>
                          {PRESET_AVATARS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                handleAiAssistantChange("secondary", "avatar", p.url);
                                setShowSecondaryAvatarPicker(false);
                              }}
                              className="relative w-9 h-9 rounded-full overflow-hidden border border-neutral-700 hover:border-purple-400 hover:scale-110 transition-transform bg-neutral-900"
                              title={p.name}
                            >
                              <img src={p.url} alt={p.name} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Presets de Personalidad Secundario */}
                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1.5 uppercase tracking-wider">
                    Preset de Personalidad (Secundario)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {Object.entries(PERSONALITY_PRESETS.secondary).filter(([k]) => k !== 'custom').map(([key, item]) => {
                      const isSelected = (formData.aiAssistant?.secondary?.personalityPreset || 'mysterious') === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleAiAssistantChange("secondary", "personalityPreset", key)}
                          className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? "bg-purple-950/60 border-purple-500 ring-2 ring-purple-500/30 text-white"
                              : "bg-neutral-950 border-neutral-800 hover:border-neutral-700 text-neutral-300"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold">{item.label.split('(')[0]}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-purple-400" />}
                          </div>
                          <p className="text-[11px] text-neutral-400 line-clamp-2">{item.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Texto Libre Secundario */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider">
                      Instrucciones de personalidad adicionales (Secundario)
                    </label>
                    <span className="text-[10px] text-neutral-500">
                      {(formData.aiAssistant?.secondary?.personalityCustom || "").length}/500 caracteres
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={formData.aiAssistant?.secondary?.personalityCustom || ""}
                    onChange={(e) => handleAiAssistantChange("secondary", "personalityCustom", e.target.value)}
                    placeholder="Ej: Actúa con secretismo total, utiliza metáforas de sombra y drop clasificado..."
                    className="w-full text-xs text-white p-3 bg-neutral-950 rounded-xl border border-neutral-700 focus:border-purple-500 focus:outline-none transition-all shadow-2xs resize-none"
                  />
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-neutral-950/70 border border-neutral-800 text-center text-xs text-neutral-400">
                🔒 El personaje secundario está desactivado. Pedir hablar con él no disparará ninguna acción y el asistente principal responderá como de costumbre sin confirmar su existencia.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )}
</div>

        {/* ─── TARJETA 3: DATOS FISCALES Y LEGALES DEL TITULAR (OBLIGATORIOS LSSI-CE) ─── */}
        <div
          id="datos-legales"
          className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
            openSections.legalData ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
          }`}
        >
          {/* Cabecera Desplegable Interactiva */}
          <button
            type="button"
            onClick={() => toggleSection("legalData")}
            aria-expanded={openSections.legalData}
            className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-neutral-900 text-white rounded-xl shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">
                    Datos Fiscales y Legales del Titular
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    100% Obligatorio LSSI-CE
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                  Razón social, CIF, domicilio fiscal, contacto y custodia oficial de documentos LOPD.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 ml-3">
              <span
                className={`hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  legalStatus.hasMissing
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {legalStatus.hasMissing ? "Incompleto LSSI ⚠️" : "Verificado LSSI-CE ✓"}
              </span>
              <div
                className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                  openSections.legalData ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {/* Cuerpo desplegable */}
          {openSections.legalData && (
            <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-5 sm:space-y-6 animate-in fade-in duration-150">
              {/* Banner explicativo de la normativa */}
              <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 text-xs text-neutral-600 space-y-1">
                <p className="font-semibold text-neutral-900 flex items-center gap-1.5">
                  <span>⚖️</span> Cumplimiento de la Ley 34/2002 (LSSI-CE), RGPD y Ley General de Consumo
                </p>
                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  Cualquier sitio web de comercio electrónico en España debe identificar fehacientemente al titular (persona física o jurídica). Estos datos se sincronizan automáticamente con las páginas legales, el pie de página, el checkout y las plantillas de email.
                </p>
              </div>

              <div className="space-y-4">
                {/* Razón Social y NIF/CIF */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-neutral-700" />
                    <span>Razón Social / Titular *</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                      Obligatorio
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-neutral-100 text-neutral-700">
                      Solo Legal
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  name="legalName"
                  value={formData.legalName}
                  onChange={handleChange}
                  placeholder="Ej: SILVIA DE VEGA ARRIAGA"
                  className="w-full text-sm font-semibold text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Nombre completo del profesional autónomo o denominación social de la empresa.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-neutral-700" />
                    <span>NIF / CIF del Negocio *</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                      Obligatorio
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-neutral-100 text-neutral-700">
                      Solo Legal
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  name="cif"
                  value={formData.cif}
                  onChange={handleChange}
                  placeholder="Ej: 50898353C"
                  className="w-full text-sm font-mono font-bold text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs uppercase"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Identificador fiscal de la empresa o profesional en España (DNI/NIE o CIF).
                </p>
              </div>
            </div>

            {/* Domicilio Fiscal */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Domicilio Fiscal Completo *
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                    Obligatorio
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-neutral-100 text-neutral-700">
                    Solo Legal
                  </span>
                </div>
              </div>
              <input
                type="text"
                name="fiscalAddress"
                value={formData.fiscalAddress}
                onChange={handleChange}
                placeholder="Ej: C/ Antonio Machado 33, 28890 Loeches, Madrid"
                className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Dirección física o sede registrada legalmente para notificaciones oficiales.
              </p>
            </div>

            {/* Email de contacto y Teléfono */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Email de Contacto Legal y Soporte *
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                      Obligatorio
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800">
                      Público + Legal
                    </span>
                  </div>
                </div>
                <input
                  type="email"
                  name="legalEmail"
                  value={formData.legalEmail}
                  onChange={handleChange}
                  placeholder="Ej: info@puroreset.com"
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Buzón de recepción de consultas de clientes, desistimientos y notificaciones oficiales. Se usa también en los correos de Resend.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Teléfono de Atención (Opcional)
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-gray-100 text-gray-700">
                      Opcional
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800">
                      Público + Legal
                    </span>
                  </div>
                </div>
                <input
                  type="tel"
                  name="contactPhone"
                  value={formData.contactPhone}
                  onChange={handleChange}
                  placeholder="Ej: +34 910 000 000"
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Línea telefónica informada a los clientes en los correos de confirmación y soporte.
                </p>
              </div>
            </div>

            {/* WhatsApp Alternativo */}
            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                      WhatsApp alternativo
                    </label>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        formData.useAlternativeWhatsApp
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : "bg-gray-100 text-gray-600 border border-gray-200"
                      }`}
                    >
                      {formData.useAlternativeWhatsApp ? "Activo" : "Por defecto"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {formData.useAlternativeWhatsApp
                      ? "Número personalizado para el chat de WhatsApp ofrecido por Pant y los accesos de la web."
                      : `Por defecto se utiliza el teléfono de contacto (${formData.contactPhone || "no configurado"}). Activa esta opción para definir otro número.`}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formData.useAlternativeWhatsApp}
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      useAlternativeWhatsApp: !prev.useAlternativeWhatsApp,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    formData.useAlternativeWhatsApp ? "bg-black" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      formData.useAlternativeWhatsApp ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {formData.useAlternativeWhatsApp && (
                <div className="pt-3 border-t border-gray-200">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Número de WhatsApp alternativo
                  </label>
                  <input
                    type="tel"
                    name="alternativeWhatsApp"
                    value={formData.alternativeWhatsApp}
                    onChange={handleChange}
                    placeholder="Ej: +34 612 345 678"
                    className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Este número sustituirá al teléfono de contacto en las derivaciones de WhatsApp de Pant y los enlaces directos.
                  </p>
                </div>
              )}
            </div>

            {/* Datos Registrales */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Datos Registrales Mercantiles (Solo Sociedades / SL / SA)
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-gray-100 text-gray-700">
                    Opcional si Autónomo
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-neutral-100 text-neutral-700">
                    Solo Legal
                  </span>
                </div>
              </div>
              <input
                type="text"
                name="registryData"
                value={formData.registryData}
                onChange={handleChange}
                placeholder="Ej: Tomo 1234, Folio 56, Hoja M-78901 (no aplica a personas físicas autónomas)"
                className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Datos de inscripción registral mercantil requeridos por el Art. 10 LSSI-CE solo si la titularidad es una sociedad mercantil.
              </p>
            </div>

            {/* Dirección de Devoluciones y Ubicación del Footer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Dirección para Envíos de Devoluciones
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-gray-100 text-gray-700">
                      Almacén
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-800">
                      Solo Devoluciones
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  name="returnAddress"
                  value={formData.returnAddress}
                  onChange={handleChange}
                  placeholder="Ej: C/ Antonio Machado 33, 28890 Loeches, Madrid"
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Dirección del almacén o recepción física de prendas devueltas por los clientes.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Ubicación Mostrada en Footer (Pública)
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                      Obligatorio
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
                      Público (Footer)
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  name="footerLocationText"
                  value={formData.footerLocationText}
                  onChange={handleChange}
                  placeholder="Ej: Loeches, Madrid, 28890"
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Texto municipal visible en el pie de página de la web (ej. "Loeches, Madrid, 28890").
                </p>
              </div>
            </div>

            {/* Envíos y Plazos de Entrega */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Umbral de Envío Gratuito (€)
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                      Obligatorio
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
                      Público / Checkout
                    </span>
                  </div>
                </div>
                <input
                  type="number"
                  name="freeShippingThreshold"
                  min="0"
                  step="1"
                  value={formData.freeShippingThreshold}
                  onChange={handleChange}
                  placeholder="95"
                  className="w-full text-sm font-mono font-bold text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Importe mínimo de subtotal para disfrutar de envío sin coste (ej. 95 €). Sincronizado con Stripe y Checkout.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Plazo de Entrega Estándar
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                      Obligatorio
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800">
                      Público / Legal
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  name="deliveryTimeframe"
                  value={formData.deliveryTimeframe}
                  onChange={handleChange}
                  placeholder="24-48 horas laborables"
                  className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Plazo informado al comprador en condiciones de envío y pantalla de pago.
                </p>
              </div>
            </div>

            {/* Sub-desplegable: Custodia Íntegra de Documentación Oficial RGPD / LOPDGDD */}
            <div className="pt-2">
              <div className="rounded-2xl bg-gray-50/70 border border-gray-200/90 overflow-hidden shadow-2xs">
                <button
                  type="button"
                  onClick={() => toggleSubSection("officialDocs")}
                  aria-expanded={openSubSections.officialDocs}
                  className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left hover:bg-gray-100/70 transition-colors cursor-pointer select-none group"
                >
                  <div className="flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-gray-900 uppercase tracking-wider">
                          Documentación Oficial RGPD / LOPDGDD
                        </h3>
                        <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          Originales Verificados · 23/10/2026
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Custodia íntegra byte por byte en <code>protecciondatosPuroReset/</code> (Consulpyme / SoftwareLOPD).
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                      3 Documentos
                    </span>
                    <div
                      className={`p-1 rounded-md text-gray-400 group-hover:text-gray-900 transition-transform duration-150 ${
                        openSubSections.officialDocs ? "rotate-180 text-gray-900" : ""
                      }`}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </button>

                {openSubSections.officialDocs && (
                  <div className="p-4 sm:p-5 pt-3 border-t border-gray-200/70 space-y-3 animate-in fade-in duration-100">
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      Archivos oficiales emitidos por <strong>Consulpyme / SoftwareLOPD</strong> para <strong>SILVIA DE VEGA ARRIAGA (50898353C)</strong>. Se conservan intactos byte por byte en <code>protecciondatosPuroReset/</code>. El Certificado informativo es consultable públicamente en Privacidad y Aviso Legal; el Contrato de Encargado (Art. 28 RGPD) y el Documento de Seguridad / R.A.T. tienen acceso estrictamente restringido a administración.
                    </p>

                    <div className="grid grid-cols-1 gap-2.5">
                      {[
                        {
                          id: "certificado",
                          filename: "Certificado_261023_121137.pdf",
                          title: "1. Certificado de Procedimientos Realizados (LOPD y RGPD)",
                          desc: "1 pág. · 35.102 bytes · Emitido por Consulpyme (CIF B95273116, Koldo Ochandiano Puelles, Consultor). Enlazado públicamente en /privacy y /aviso-legal.",
                          badge: "Público + Admin",
                          badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
                        },
                        {
                          id: "encargado-tratamiento",
                          filename: "Consulpyme - Encargado tratamiento_261023_121221.pdf",
                          title: "2. Contrato de Delegación del Tratamiento (Art. 28 RGPD — Consulpyme)",
                          desc: "1 pág. · 35.298 bytes · Contrato entre SILVIA DE VEGA ARRIAGA e INFORPYME SERVICIOS INFORMÁTICOS SL (CIF B95273116). Documento contractual interno.",
                          badge: "Restringido (Solo Admin)",
                          badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
                        },
                        {
                          id: "documento-seguridad",
                          filename: "Documento seguridad_261023_121741.pdf",
                          title: "3. Registro de Actividades de Tratamiento (R.A.T.) y Documento de Seguridad",
                          desc: "18 págs. · 116.016 bytes · Sistemas CLIENTES-PROVEEDORES y GENERAL DE ADMINISTRACIÓN, medidas de seguridad y Anexo V (CAFSA, S.L. · CIF B83845925).",
                          badge: "Confidencial (Solo Admin)",
                          badgeClass: "bg-rose-100 text-rose-900 border-rose-200",
                        },
                      ].map((docItem) => (
                        <div
                          key={docItem.id}
                          className="p-3.5 rounded-xl bg-white border border-gray-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-gray-900">{docItem.title}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${docItem.badgeClass}`}>
                                {docItem.badge}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500">{docItem.desc}</p>
                            <p className="text-[10px] font-mono text-gray-400">Archivo: {docItem.filename}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenOfficialPdf(docItem.id, docItem.filename, false)}
                              className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              Abrir PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenOfficialPdf(docItem.id, docItem.filename, true)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Descargar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

        {/* ─── TARJETA 4: POLÍTICA OFICIAL DE DEVOLUCIONES Y DESISTIMIENTO (DESACTIVADA) ──── */}
        {false && (
        <div
          id="politica-devoluciones"
          className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
            openSections.returnsPolicy ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
          }`}
        >
          {/* Cabecera Desplegable Interactiva */}
          <button
            type="button"
            onClick={() => toggleSection("returnsPolicy")}
            aria-expanded={openSections.returnsPolicy}
            className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-50 text-amber-700 rounded-xl shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">
                    Política Oficial de Devoluciones y Desistimiento
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Art. 102 a 108 TRLGDCU
                  </span>
                  <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    IA Pant Conectada
                  </span>
                  <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Única Fuente de Verdad
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                  Parámetros legales estructurados que alimentan automáticamente el documento de devoluciones (/returns), checkout y la IA.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 ml-3">
              <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                {formData.withdrawalDays || 14} días • {formData.returnCostPolicy === "store" ? "Envío Gratis" : "Cliente Paga"}
              </span>
              <div
                className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                  openSections.returnsPolicy ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {/* Cuerpo desplegable */}
          {openSections.returnsPolicy && (
            <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-4 animate-in fade-in duration-150">
              {/* Fila 1: Plazo y Pagador de portes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Plazo de Desistimiento (Días naturales)
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${Number(formData.withdrawalDays) < 14 ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                      {Number(formData.withdrawalDays) < 14 ? "⚠️ Menor al mínimo legal" : "Mínimo legal: 14 días"}
                    </span>
                  </div>
                  <input
                    type="number"
                    name="withdrawalDays"
                    min="14"
                    step="1"
                    value={formData.withdrawalDays}
                    onChange={handleChange}
                    className={`w-full text-sm font-mono font-bold px-3.5 py-2.5 rounded-xl border transition-all shadow-2xs ${
                      Number(formData.withdrawalDays) < 14
                        ? "bg-red-50/60 border-red-400 text-red-900 focus:border-red-600 focus:outline-none"
                        : "bg-gray-50/50 hover:bg-white focus:bg-white text-gray-900 border-gray-300 focus:border-gray-900 focus:outline-none"
                    }`}
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Mínimo imperativo de 14 días naturales según Art. 102 TRLGDCU. Puedes ampliarlo voluntariamente (ej. 30 días), pero el panel no permite bajar de 14.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                    Quién Paga los Gastos de Devolución
                  </label>
                  <select
                    name="returnCostPolicy"
                    value={formData.returnCostPolicy}
                    onChange={handleChange}
                    className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                  >
                    <option value="customer">A cargo del comprador (Art. 108.1 TRLGDCU)</option>
                    <option value="store">Gratuito, asumido íntegramente por la tienda</option>
                  </select>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Regula quién asume el porte físico de la prenda. Si la devolución es por tara o defecto, la tienda asume siempre el 100%.
                  </p>
                </div>
              </div>

              {/* Fila 2: Condiciones de la prenda */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                  Condiciones y Estado Exigido de la Prenda
                </label>
                <textarea
                  rows={2}
                  name="itemConditions"
                  value={formData.itemConditions}
                  onChange={handleChange}
                  placeholder="Prendas no lavadas ni usadas más allá de la comprobación de talla, con etiquetas y precintos originales intactos."
                  className="w-full text-xs font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Condiciones de higiene y conservación informadas al comprador antes de autorizar la devolución.
                </p>
              </div>

              {/* Fila 3: Plazo y Método de Reembolso */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Plazo Máximo de Reembolso (Días naturales)
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-gray-100 text-gray-700">
                      Máximo legal: 14 días
                    </span>
                  </div>
                  <input
                    type="number"
                    name="refundTimeframeDays"
                    min="1"
                    max="14"
                    step="1"
                    value={formData.refundTimeframeDays}
                    onChange={handleChange}
                    className="w-full text-sm font-mono font-bold text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Plazo máximo legal tras la recepción o comprobante para transferir el dinero al comprador (Art. 107.1 TRLGDCU).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                    Método de Reembolso
                  </label>
                  <input
                    type="text"
                    name="refundMethod"
                    value={formData.refundMethod}
                    onChange={handleChange}
                    placeholder="Mismo medio de pago utilizado en la transacción original (Stripe)"
                    className="w-full text-sm font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Por defecto: mismo medio de pago (Stripe) sin comisiones retenidas.
                  </p>
                </div>
              </div>

              {/* Fila 4: Cómo solicitar la devolución */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 uppercase tracking-wider">
                  Procedimiento para Solicitar la Devolución
                </label>
                <input
                  type="text"
                  name="returnsRequestProcess"
                  value={formData.returnsRequestProcess}
                  onChange={handleChange}
                  placeholder="A través de la función en línea en el Historial de Pedidos de tu cuenta o enviando un correo con el formulario modelo normalizado."
                  className="w-full text-xs font-medium text-gray-900 px-3.5 py-2.5 bg-gray-50/50 hover:bg-white focus:bg-white rounded-xl border border-gray-300 focus:border-gray-900 focus:outline-none transition-all shadow-2xs"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Instrucciones que la IA de Pant y las páginas legales facilitan al usuario para tramitar su derecho.
                </p>
              </div>

              {/* Fila 5: Excepción para encargos y prendas personalizadas */}
              <div className="p-4 rounded-xl bg-gray-50/80 border border-gray-200/90 flex items-start gap-3">
                <input
                  id="customOrdersExcluded"
                  type="checkbox"
                  name="customOrdersExcluded"
                  checked={formData.customOrdersExcluded}
                  onChange={(e) => setFormData((prev) => ({ ...prev, customOrdersExcluded: e.target.checked }))}
                  className="w-4 h-4 mt-0.5 rounded text-gray-900 focus:ring-gray-900 border-gray-300 cursor-pointer"
                />
                <label htmlFor="customOrdersExcluded" className="text-xs cursor-pointer select-none">
                  <span className="font-bold text-gray-900 block">
                    Excluir del desistimiento prendas por encargo o personalizadas (Art. 103.c TRLGDCU)
                  </span>
                  <span className="text-gray-500 block mt-0.5">
                    Conforme a la ley de consumo, los bienes confeccionados según especificaciones del consumidor o claramente personalizados carecen de derecho de desistimiento una vez fabricados.
                  </span>
                </label>
              </div>

              {/* Fila 6: Información vinculada de Contacto y Dirección */}
              <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200/60 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold">📍 Dirección de entrega:</span>
                  <span className="font-mono text-[11px]">{formData.returnAddress || "Pendiente de configurar en Datos Legales"}</span>
                </div>
                <div className="flex items-center gap-3 text-blue-700 text-[11px]">
                  <span>✉️ {formData.legalEmail || "Email pendiente"}</span>
                  <span>📞 {formData.contactPhone || "Teléfono pendiente"}</span>
                </div>
              </div>
            </div>
          )}
        </div>
        )}

        {/* ─── TARJETA 5: GESTIÓN DE AVATARES Y FOTOS DE PERFIL ───────────────── */}
        <div
          id="avatares-usuarios"
          className={`bg-white rounded-2xl border transition-all duration-200 shadow-xs overflow-hidden ${
            openSections.userAvatars ? "border-gray-300 ring-1 ring-gray-950/5" : "border-gray-200/80 hover:border-gray-300"
          }`}
        >
          {/* Cabecera Desplegable Interactiva */}
          <button
            type="button"
            onClick={() => toggleSection("userAvatars")}
            aria-expanded={openSections.userAvatars}
            className="w-full flex items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-gray-50/70 select-none cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">
                    Avatares y Fotos de Perfil de Usuarios
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Firestore: settings/avatars
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                  Política de fotos de perfil, avatares personalizados de marca y catálogo oficial de fábrica.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 ml-3">
              <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {avatarSettings.allowCustomUpload ? "Modo Abierto 🔓" : "Modo Estricto 🔒"} • {(avatarSettings.customAvatars || []).length}/20 personalizados
              </span>
              <div
                className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${
                  openSections.userAvatars ? "rotate-180 text-gray-900 bg-gray-200/80" : ""
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {/* Cuerpo desplegable */}
          {openSections.userAvatars && (
            <div className="px-4 sm:px-6 pb-6 pt-3 border-t border-gray-100 space-y-6 animate-in fade-in duration-150">
              {/* Selector de Política / Interruptor */}
              <div className="p-4 rounded-2xl bg-gray-50/70 border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5 max-w-md">
                  <p className="text-xs font-bold text-gray-900 flex items-center gap-2">
                    <span>{avatarSettings.allowCustomUpload ? "🔓 Modo Abierto" : "🔒 Modo Estricto"}</span>
                    <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold ${avatarSettings.allowCustomUpload ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                      {avatarSettings.allowCustomUpload ? "Permite fotos propias" : "Solo selector de avatares"}
                    </span>
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {avatarSettings.allowCustomUpload
                      ? "Los clientes pueden subir su propia foto de perfil desde su cuenta o elegir uno de los avatares disponibles."
                      : "Los clientes no pueden subir fotos propias. Solo pueden elegir entre los 15 avatares del sistema o los que tú subas aquí."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleToggleAllowCustomUpload}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    avatarSettings.allowCustomUpload ? "bg-emerald-600" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      avatarSettings.allowCustomUpload ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Subida y Biblioteca de Avatares Oficiales de la Tienda (Máx 20) */}
              <div className="space-y-3.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-gray-500" />
                      <span>Avatares Personalizados de la Tienda (1:1)</span>
                    </h3>
                    <p className="text-[11px] text-gray-400">
                      Imágenes adicionales que aparecerán en el selector de avatares para todos los usuarios.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 border">
                      {(avatarSettings.customAvatars || []).length} / 20 imágenes
                    </span>

                    <label
                      className={`px-3 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 ${
                        (avatarSettings.customAvatars || []).length >= 20 || isUploadingAvatar
                          ? "opacity-50 cursor-not-allowed"
                          : "cursor-pointer"
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploadingAvatar ? "Comprimiendo..." : "+ Subir Avatar 1:1"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={(avatarSettings.customAvatars || []).length >= 20 || isUploadingAvatar}
                        onChange={handleAdminAvatarUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Cuadrícula de Avatares Subidos por la Tienda */}
                {(avatarSettings.customAvatars || []).length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 p-3 bg-gray-50/60 rounded-2xl border border-gray-200">
                    {(avatarSettings.customAvatars || []).map((av, index) => {
                      const isEditing = editingAvatarId === av.id;
                      const avatarName = av.name || `Avatar ${index + 1}`;

                      return (
                        <div
                          key={av.id || index}
                          className={`group relative bg-white p-3 rounded-xl border transition-all flex flex-col items-center justify-between text-center ${
                            isEditing
                              ? "border-black ring-2 ring-black/10 shadow-sm"
                              : "border-gray-200/90 shadow-2xs hover:border-gray-400"
                          }`}
                        >
                          {/* Acciones superiores: Editar y Eliminar */}
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
                            {!isEditing && (
                              <button
                                type="button"
                                onClick={() => handleStartRenameAvatar(av.id, avatarName)}
                                className="p-1 rounded-md bg-gray-100 hover:bg-black hover:text-white text-gray-600 transition-all shadow-2xs cursor-pointer opacity-70 group-hover:opacity-100"
                                title="Cambiar nombre de este avatar"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar definitivamente el avatar "${avatarName}"?`)) {
                                  handleDeleteAdminAvatar(av.id);
                                }
                              }}
                              className="p-1 rounded-md bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 transition-all shadow-2xs cursor-pointer opacity-70 group-hover:opacity-100"
                              title="Eliminar este avatar de la biblioteca"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Imagen */}
                          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-100 ring-2 ring-black/5 shadow-2xs my-1 relative shrink-0">
                            <img
                              src={av.url}
                              alt={avatarName}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          {/* Nombre y Editor Inline */}
                          <div className="w-full mt-2">
                            {isEditing ? (
                              <div className="space-y-1.5">
                                <input
                                  type="text"
                                  value={editingAvatarName}
                                  onChange={(e) => setEditingAvatarName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleSaveRenameAvatar(av.id, false);
                                    } else if (e.key === "Escape") {
                                      e.preventDefault();
                                      handleCancelRenameAvatar();
                                    }
                                  }}
                                  autoFocus
                                  maxLength={40}
                                  className="w-full text-center text-xs font-semibold px-2 py-1 rounded-lg border border-gray-300 bg-white focus:outline-hidden focus:border-black focus:ring-1 focus:ring-black"
                                  placeholder="Nombre"
                                />
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveRenameAvatar(av.id, false)}
                                    className="px-2 py-0.5 rounded-md bg-black text-white text-[10px] font-bold hover:bg-neutral-800 transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Guardar nombre"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Guardar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCancelRenameAvatar}
                                    className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-semibold hover:bg-gray-200 transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Cancelar"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>Cancelar</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                className="group/name flex items-center justify-center gap-1 cursor-pointer py-0.5"
                                onClick={() => handleStartRenameAvatar(av.id, avatarName)}
                                title="Haz clic para cambiar el nombre"
                              >
                                <span className="text-xs font-bold text-gray-800 truncate max-w-[100px]">
                                  {avatarName}
                                </span>
                                <Pencil className="w-2.5 h-2.5 text-gray-400 opacity-0 group-hover/name:opacity-100 transition-opacity" />
                              </div>
                            )}
                            <span className="text-[10px] font-medium text-gray-400 block mt-0.5">
                              Personalizado
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl border-2 border-dashed border-gray-200 text-center bg-gray-50/30">
                    <p className="text-xs font-semibold text-gray-500">
                      Aún no has subido avatares personalizados para tu tienda.
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Los usuarios podrán elegir entre los 15 avatares incluidos por defecto en el sistema. Puedes subir hasta 20 imágenes cuadradas (1:1).
                    </p>
                  </div>
                )}
              </div>

              {/* Gestión de los 15 avatares oficiales base del sistema */}
              <div className="pt-3 border-t border-gray-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPresetsPreview(!showPresetsPreview)}
                    className="text-xs font-bold text-gray-700 hover:text-black flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>{showPresetsPreview ? "Ocultar" : "Gestionar"} los 15 avatares oficiales de fábrica</span>
                    <span className="text-[10px] text-gray-400">
                      ({PRESET_AVATARS.length - (avatarSettings.deletedPresetIds || []).length} activos, {(avatarSettings.deletedPresetIds || []).length} eliminados)
                    </span>
                  </button>

                  {(avatarSettings.deletedPresetIds?.length > 0 || Object.keys(avatarSettings.presetNames || {}).length > 0) && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (window.confirm("¿Restablecer todos los avatares de fábrica a sus nombres originales y reactivarlos todos?")) {
                          const updated = {
                            ...avatarSettings,
                            deletedPresetIds: [],
                            presetNames: {},
                          };
                          setAvatarSettings(updated);
                          await updateAvatarSettings(updated, user);
                          toast.success("Avatares de fábrica restablecidos por completo");
                        }
                      }}
                      className="text-[11px] font-semibold text-gray-500 hover:text-black flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restablecer valores de fábrica</span>
                    </button>
                  )}
                </div>

                {showPresetsPreview && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 p-3 bg-gray-50/60 rounded-2xl border border-gray-200">
                    {PRESET_AVATARS.map((p) => {
                      const isDeleted = (avatarSettings.deletedPresetIds || []).includes(p.id);
                      const customName = avatarSettings.presetNames?.[p.id];
                      const displayName = customName || p.name;
                      const isEditing = editingAvatarId === p.id;

                      return (
                        <div
                          key={p.id}
                          className={`relative flex flex-col items-center justify-between p-3 bg-white rounded-xl border transition-all text-center ${
                            isDeleted
                              ? "opacity-45 border-dashed border-gray-300 bg-gray-50/80"
                              : isEditing
                              ? "border-black ring-2 ring-black/10 shadow-sm"
                              : "border-gray-200/90 shadow-2xs hover:border-gray-400"
                          }`}
                        >
                          {/* Botones de acción: Renombrar y Eliminar/Restaurar */}
                          <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
                            {!isEditing && !isDeleted && (
                              <button
                                type="button"
                                onClick={() => handleStartRenameAvatar(p.id, displayName)}
                                className="p-1 rounded-md bg-gray-100 hover:bg-black hover:text-white text-gray-600 transition-all shadow-2xs cursor-pointer"
                                title="Cambiar nombre de este avatar"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleDeletePreset(p.id)}
                              className={`p-1 rounded-md transition-all shadow-2xs cursor-pointer ${
                                isDeleted
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                                  : "bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white"
                              }`}
                              title={isDeleted ? "Reactivar / Restaurar este avatar" : "Eliminar / Ocultar este avatar del selector"}
                            >
                              {isDeleted ? <RotateCcw className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                            </button>
                          </div>

                          {/* Imagen */}
                          <div className="w-14 h-14 rounded-full overflow-hidden shadow-2xs ring-1 ring-black/5 relative my-1">
                            <img
                              src={p.url}
                              alt={displayName}
                              className={`w-full h-full object-cover ${isDeleted ? "grayscale" : ""}`}
                            />
                          </div>

                          {/* Nombre y Editor Inline */}
                          <div className="w-full mt-2">
                            {isEditing ? (
                              <div className="space-y-1.5">
                                <input
                                  type="text"
                                  value={editingAvatarName}
                                  onChange={(e) => setEditingAvatarName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleSaveRenameAvatar(p.id, true);
                                    } else if (e.key === "Escape") {
                                      e.preventDefault();
                                      handleCancelRenameAvatar();
                                    }
                                  }}
                                  autoFocus
                                  maxLength={40}
                                  className="w-full text-center text-xs font-semibold px-2 py-1 rounded-lg border border-gray-300 bg-white focus:outline-hidden focus:border-black focus:ring-1 focus:ring-black"
                                  placeholder="Nombre"
                                />
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveRenameAvatar(p.id, true)}
                                    className="px-2 py-0.5 rounded-md bg-black text-white text-[10px] font-bold hover:bg-neutral-800 flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Guardar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCancelRenameAvatar}
                                    className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-semibold hover:bg-gray-200 flex items-center gap-1 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>Cancelar</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                className={`group/name flex items-center justify-center gap-1 ${!isDeleted ? "cursor-pointer" : ""}`}
                                onClick={() => !isDeleted && handleStartRenameAvatar(p.id, displayName)}
                                title={!isDeleted ? "Haz clic para cambiar el nombre" : undefined}
                              >
                                <span className="text-xs font-bold text-gray-800 truncate max-w-[95px]">
                                  {displayName}
                                </span>
                                {!isDeleted && (
                                  <Pencil className="w-2.5 h-2.5 text-gray-400 opacity-0 group-hover/name:opacity-100 transition-opacity" />
                                )}
                              </div>
                            )}

                            <div className="flex items-center justify-center gap-1 mt-0.5">
                              {isDeleted ? (
                                <span className="text-[9px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded-full">
                                  Eliminado
                                </span>
                              ) : customName ? (
                                <button
                                  type="button"
                                  onClick={() => handleResetPresetName(p.id)}
                                  className="text-[9px] text-indigo-600 hover:underline flex items-center gap-0.5"
                                  title="Restablecer nombre de fábrica"
                                >
                                  <span>Editado</span>
                                  <RotateCcw className="w-2 h-2" />
                                </button>
                              ) : (
                                <span className="text-[10px] text-gray-400 font-medium">
                                  {p.category}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
          <p className="text-xs text-gray-400">
            Los ajustes se guardan en la configuración global de la tienda (Firestore: settings/store_config).
          </p>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto justify-center px-6 py-3 sm:py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-sm sm:text-xs rounded-xl flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Guardando..." : "Guardar Configuración"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
