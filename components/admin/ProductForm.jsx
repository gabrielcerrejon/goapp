"use client";
import { useState, useEffect, useRef } from "react";
import { slugify, resolveUniqueProductSlug } from "@/lib/utils/slugify";
import CategoryForm from "./CategoryForm";
import OptionsGenerator from "./OptionsGenerator";
import { useAuth } from "@/contexts/AuthContext";
import { getAdminCategories, createAdminCategory } from "@/services/categories";
import { getAdminBrands } from "@/services/brands";
import { getAdminProducts } from "@/services/products";
import { processAndUploadProductImage, MAX_PRODUCT_IMAGES } from "@/lib/utils/imageOptimizer";
import ProductImageCropperModal, { getCroppedImageBlob } from "./ProductImageCropperModal";
import { PRODUCT_SPEC_PRESETS, detectProductSpecPreset } from "@/lib/constants/productSpecPresets";
import { Upload, Image as ImageIcon, Trash2, ArrowLeft, ArrowRight, Star, Loader2, Link as LinkIcon, Plus, CheckCircle2, GripVertical, RefreshCw, Crop, Truck, ExternalLink, ShieldCheck, Info, Lock, Sparkles, ChevronDown } from "lucide-react";
import toast from "react-hot-toast";

const RESERVED_SPEC_KEYS = new Set([
  'material',
  'material y composicion',
  'material y composición',
  'composicion',
  'composición',
  'corte',
  'corte y silueta',
  'temporada',
  'temporada o coleccion',
  'temporada o colección',
  'cuidados',
  'cuidados y lavado',
  'sku',
  'peso',
  'pais de origen',
  'país de origen',
]);

function normalizeSpecKey(key) {
  return String(key || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractCustomSpecs(chars) {
  if (!chars || typeof chars !== 'object') return [];
  const seenNormalized = new Set();
  const custom = [];
  Object.entries(chars).forEach(([k, v]) => {
    const norm = normalizeSpecKey(k);
    if (
      norm &&
      !RESERVED_SPEC_KEYS.has(norm) &&
      !seenNormalized.has(norm) &&
      v !== undefined &&
      v !== null &&
      String(v).trim().length > 0
    ) {
      seenNormalized.add(norm);
      custom.push({ key: k, value: String(v) });
    }
  });
  return custom;
}

export default function ProductForm({ product, categories: initialCategories, onSubmit, isLoading, isEditing, onAddVariantClick }) {
  const { user } = useAuth();
  
  const [categories, setCategories] = useState(initialCategories || []);
  const [brandsList, setBrandsList] = useState([]);

  useEffect(() => {
    let isMounted = true;
    getAdminBrands(user)
      .then((list) => {
        if (isMounted) setBrandsList(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (isMounted) setBrandsList([]);
      });
    return () => { isMounted = false; };
  }, [user]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [existingSkusMap, setExistingSkusMap] = useState({});
  const hasManualSkuEditRef = useRef(Boolean(product?.sku || product?.sendcloudSku));
  const [existingProductsList, setExistingProductsList] = useState([]);
  const hasManualSlugEditRef = useRef(Boolean(product?.slug));

  // Un producto ya existente tiene su SKU bloqueado de forma inmutable
  const isSkuLocked = Boolean(
    isEditing || (product && (product.id || product.sku || product.sendcloudSku))
  );

  const initialOptions = Array.isArray(product?.options) 
    ? product.options 
    : product?.options 
      ? Object.entries(product.options).map(([k,v]) => ({ name: k, value: v, stock: product.stock || 0 }))
      : [];

  const hasInitialOptions = initialOptions && initialOptions.length > 0;
  const [stockMode, setStockMode] = useState(hasInitialOptions ? "sizes" : "general"); // 'general' | 'sizes'

  const [newImageUrl, setNewImageUrl] = useState("");
  const [imageInputMode, setImageInputMode] = useState("file"); // 'file' | 'url'
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const fileInputRef = useRef(null);
  const replaceFileInputRef = useRef(null);
  const replaceTargetIndexRef = useRef(null);

  // Estados de recorte previo a la subida
  const [cropQueue, setCropQueue] = useState([]);
  const [cropQueueIndex, setCropQueueIndex] = useState(0);
  const [isCropperModalOpen, setIsCropperModalOpen] = useState(false);
  const [isProcessingCrop, setIsProcessingCrop] = useState(false);

  // Estados de reordenación por Arrastrar y Soltar (Drag and Drop)
  const [draggedImgIdx, setDraggedImgIdx] = useState(null);
  const [dragOverImgIdx, setDragOverImgIdx] = useState(null);

  const [formData, setFormData] = useState({
    name: product?.name || "",
    slug: product?.slug || "",
    description: product?.description || "",
    brand: product?.brand || "",
    categoryId: product?.categoryId || "",
    images: product?.images || [],
    aspectRatio: product?.aspectRatio || null,
    active: product?.active !== false,
    featured: Boolean(product?.featured === true || product?.featured === 'true' || product?.featured === 1),
    hasVariants: product?.hasVariants ?? false,
    stock: product?.stock ?? 15,
    badge: product?.badge || "",
    isCustomOrder: Boolean(product?.isCustomOrder || product?.orderType === "custom"),
    orderType: product?.orderType || (product?.isCustomOrder ? "custom" : "generic"),
    
    // Solo se usan si hasVariants es false
    sku: product?.sku || product?.sendcloudSku || "",
    price: product?.price ?? "",
    compareAtPrice: product?.originalPrice ?? product?.compareAtPrice ?? "",
    originalPrice: product?.originalPrice ?? product?.compareAtPrice ?? "",
    isRecurring: Boolean(product?.isRecurring),
    recurringInterval: product?.recurringInterval || "month",
    options: initialOptions,

    // Especificaciones Oficiales Sendcloud & Aduanas (14 campos)
    sendcloudSku: product?.sendcloudSku || product?.sku || "",
    sendcloudEan: product?.sendcloudEan || product?.eanCode || "",
    sendcloudName: product?.sendcloudName || (product?.name ? product.name.slice(0, 50) : ""),
    itemLocation: product?.itemLocation || "",
    weightKg: product?.weightKg ?? (product?.weightGrams ? (product.weightGrams / 1000).toFixed(3) : (product?.weight ? Number(product.weight) : "0.350")),
    hsCode: product?.hsCode || product?.hs_code || "620520",
    originCountry: product?.originCountry || product?.countryCode || "ES",
    valueEur: product?.valueEur ?? (product?.price ? (Number(product.price) / 100).toFixed(2) : ""),
    sendcloudMaterial: product?.sendcloudMaterial || product?.material || product?.characteristics?.material || "",
    intendedUse: product?.intendedUse || "",
    midCode: product?.midCode || "",
    manufacturerIdentifierType: product?.manufacturerIdentifier?.type || product?.manufacturerIdentifierType || "UPC",
    manufacturerIdentifierValue: product?.manufacturerIdentifier?.value || product?.manufacturerIdentifierValue || "",
    eudrSubject: Boolean(product?.eudrSubject ?? false),
    cpscSubject: Boolean(product?.cpscSubject ?? false),
  });

  // Estado para especificaciones y características de la prenda
  const [generalSpecs, setGeneralSpecs] = useState({
    material: product?.characteristics?.material || product?.characteristics?.Material || "",
    corte: product?.characteristics?.corte || product?.characteristics?.Corte || "",
    temporada: product?.characteristics?.temporada || product?.characteristics?.Temporada || "",
    cuidados: product?.characteristics?.cuidados || product?.characteristics?.Cuidados || "",
  });

  const [customSpecs, setCustomSpecs] = useState(() => extractCustomSpecs(product?.characteristics));
  const [selectedSpecPresetId, setSelectedSpecPresetId] = useState(null);
  const [isAutoMatchedPreset, setIsAutoMatchedPreset] = useState(false);
  const hasManualSpecsEditRef = useRef(
    Boolean(
      isEditing ||
      (product?.characteristics && Object.keys(product.characteristics).some((k) => String(product.characteristics[k] || '').trim().length > 0))
    )
  );

  // Control de secciones desplegables para aligerar la densidad visual y agilizar la creación
  const [isSpecsOpen, setIsSpecsOpen] = useState(() => {
    return Boolean(
      product?.characteristics?.material ||
      product?.characteristics?.corte ||
      product?.characteristics?.temporada ||
      product?.characteristics?.cuidados
    );
  });
  const [isShippingOpen, setIsShippingOpen] = useState(false);

  // Sincronizar formulario si cambia el producto cargado
  useEffect(() => {
    if (product) {
      const opts = Array.isArray(product.options) 
        ? product.options 
        : product.options 
          ? Object.entries(product.options).map(([k,v]) => ({ name: k, value: v, stock: product.stock || 0 }))
          : [];

      setFormData(prev => ({
        ...prev,
        name: product.name || "",
        slug: product.slug || "",
        description: product.description || "",
        brand: product.brand || "",
        categoryId: product.categoryId || "",
        images: Array.isArray(product.images) ? product.images : [],
        active: product.active !== false,
        featured: Boolean(product.featured === true || product.featured === 'true' || product.featured === 1),
        hasVariants: product.hasVariants ?? false,
        stock: product.stock ?? 15,
        badge: product.badge || "",
        isCustomOrder: Boolean(product.isCustomOrder || product.orderType === "custom"),
        orderType: product.orderType || (product.isCustomOrder ? "custom" : "generic"),
        sku: product.sku || product.sendcloudSku || "",
        price: product.price ?? "",
        compareAtPrice: product.originalPrice ?? product.compareAtPrice ?? "",
        originalPrice: product.originalPrice ?? product.compareAtPrice ?? "",
        isRecurring: Boolean(product.isRecurring),
        recurringInterval: product.recurringInterval || "month",
        options: opts,
        sendcloudSku: product.sendcloudSku || product.sku || "",
        sendcloudEan: product.sendcloudEan || product.eanCode || "",
        sendcloudName: product.sendcloudName || (product.name ? product.name.slice(0, 50) : ""),
        itemLocation: product.itemLocation || "",
        weightKg: product.weightKg ?? (product.weightGrams ? (product.weightGrams / 1000).toFixed(3) : (product.weight ? Number(product.weight) : "0.350")),
        hsCode: product.hsCode || product.hs_code || "620520",
        originCountry: product.originCountry || product.countryCode || "ES",
        valueEur: product.valueEur ?? (product.price ? (Number(product.price) / 100).toFixed(2) : ""),
        sendcloudMaterial: product.sendcloudMaterial || product.material || product.characteristics?.material || "",
        intendedUse: product.intendedUse || "",
        midCode: product.midCode || "",
        manufacturerIdentifierType: product.manufacturerIdentifier?.type || product.manufacturerIdentifierType || "UPC",
        manufacturerIdentifierValue: product.manufacturerIdentifier?.value || product.manufacturerIdentifierValue || "",
        eudrSubject: Boolean(product.eudrSubject ?? false),
        cpscSubject: Boolean(product.cpscSubject ?? false),
      }));
      if (opts.length > 1) {
        setStockMode('sizes');
      }

      setGeneralSpecs({
        material: product?.characteristics?.material || product?.characteristics?.Material || "",
        corte: product?.characteristics?.corte || product?.characteristics?.Corte || "",
        temporada: product?.characteristics?.temporada || product?.characteristics?.Temporada || "",
        cuidados: product?.characteristics?.cuidados || product?.characteristics?.Cuidados || "",
      });
      setCustomSpecs(extractCustomSpecs(product?.characteristics));
      const hasExistingChars = Boolean(
        product?.characteristics &&
        Object.keys(product.characteristics).some((k) => String(product.characteristics[k] || "").trim().length > 0)
      );
      if (hasExistingChars) {
        hasManualSpecsEditRef.current = true;
      }
    }
  }, [product]);

  const applySpecPreset = (preset, { auto = false, showToast = true } = {}) => {
    if (!preset) return;
    setGeneralSpecs({
      material: preset.general?.material || "",
      corte: preset.general?.corte || "",
      temporada: preset.general?.temporada || "",
      cuidados: preset.general?.cuidados || "",
    });
    setCustomSpecs(
      Array.isArray(preset.custom) ? preset.custom.map((item) => ({ key: item.key, value: item.value })) : []
    );
    setSelectedSpecPresetId(preset.id);
    setIsAutoMatchedPreset(Boolean(auto));
    if (!auto) {
      // Selección explícita del usuario: fijar preset para que cambios de título no lo sobreescriban accidentalmente
      hasManualSpecsEditRef.current = true;
      if (showToast) {
        toast.success(`Especificaciones base de "${preset.label}" aplicadas (editables)`);
      }
    }
  };

  // Detección automática del preset según el nombre del producto o categoría mientras no haya edición manual
  const selectedCategoryObjForPreset = (categories || []).find(
    (c) => String(c.id) === String(formData.categoryId) || String(c.slug) === String(formData.categoryId)
  );
  const detectedPresetByText = detectProductSpecPreset(
    formData.name,
    selectedCategoryObjForPreset?.name || ""
  );

  useEffect(() => {
    if (product || isEditing) return;
    if (hasManualSpecsEditRef.current) return;

    if (detectedPresetByText) {
      if (detectedPresetByText.id !== selectedSpecPresetId) {
        applySpecPreset(detectedPresetByText, { auto: true, showToast: false });
      }
    } else if (isAutoMatchedPreset && selectedSpecPresetId) {
      setGeneralSpecs({ material: "", corte: "", temporada: "", cuidados: "" });
      setCustomSpecs([]);
      setSelectedSpecPresetId(null);
      setIsAutoMatchedPreset(false);
    }
  }, [detectedPresetByText?.id, product, isEditing, selectedSpecPresetId, isAutoMatchedPreset]);

  const handleUpdateGeneralSpec = (field, val) => {
    hasManualSpecsEditRef.current = true;
    setIsAutoMatchedPreset(false);
    setGeneralSpecs(prev => ({ ...prev, [field]: val }));
  };

  const handleAddCustomSpec = () => {
    hasManualSpecsEditRef.current = true;
    setIsAutoMatchedPreset(false);
    setCustomSpecs(prev => [...prev, { key: "", value: "" }]);
  };

  const handleUpdateCustomSpec = (index, field, val) => {
    hasManualSpecsEditRef.current = true;
    setIsAutoMatchedPreset(false);
    setCustomSpecs(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleRemoveCustomSpec = (index) => {
    hasManualSpecsEditRef.current = true;
    setIsAutoMatchedPreset(false);
    setCustomSpecs(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleClearAllSpecs = () => {
    hasManualSpecsEditRef.current = true;
    setSelectedSpecPresetId(null);
    setIsAutoMatchedPreset(false);
    setGeneralSpecs({
      material: "",
      corte: "",
      temporada: "",
      cuidados: "",
    });
    setCustomSpecs([]);
    toast.success("Especificaciones limpiadas");
  };

  const handleAddImageUrl = () => {
    if (!newImageUrl.trim()) return;
    const currentImgs = formData.images || [];
    if (currentImgs.length >= MAX_PRODUCT_IMAGES) {
      toast.error(`Límite alcanzado: máximo ${MAX_PRODUCT_IMAGES} fotos por producto.`);
      return;
    }
    setFormData(prev => ({ ...prev, images: [...(prev.images || []), newImageUrl.trim()].slice(0, MAX_PRODUCT_IMAGES) }));
    setNewImageUrl("");
    toast.success("Foto añadida a la galería");
  };

  // Limpieza de URLs temporales si se desmonta el componente
  useEffect(() => {
    return () => {
      cropQueue.forEach((item) => {
        if (item?.objectUrl) {
          try {
            URL.revokeObjectURL(item.objectUrl);
          } catch (_) {}
        }
      });
    };
  }, [cropQueue]);

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const currentImgs = formData.images || [];
    const availableSlots = MAX_PRODUCT_IMAGES - currentImgs.length;

    if (availableSlots <= 0) {
      toast.error(`Ya has alcanzado el límite máximo de ${MAX_PRODUCT_IMAGES} fotos.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (files.length > availableSlots) {
      toast(`Solo se pueden añadir ${availableSlots} foto${availableSlots > 1 ? "s" : ""} más (máximo ${MAX_PRODUCT_IMAGES}).`, {
        icon: "⚠️",
      });
    }

    const filesToCrop = files.slice(0, availableSlots);
    const queue = filesToCrop.map((file) => ({
      file,
      objectUrl: URL.createObjectURL(file),
      name: file.name,
      isReplacement: false,
    }));

    setCropQueue(queue);
    setCropQueueIndex(0);
    setIsCropperModalOpen(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleTriggerReplace = (idx) => {
    replaceTargetIndexRef.current = idx;
    if (replaceFileInputRef.current) {
      replaceFileInputRef.current.value = "";
      replaceFileInputRef.current.click();
    }
  };

  const handleReplaceFileSelect = (e) => {
    const file = e.target.files?.[0];
    const targetIdx = replaceTargetIndexRef.current;
    if (!file || targetIdx === null || targetIdx === undefined) return;

    const queue = [
      {
        file,
        objectUrl: URL.createObjectURL(file),
        name: file.name,
        isReplacement: true,
        replaceIndex: targetIdx,
      },
    ];

    setCropQueue(queue);
    setCropQueueIndex(0);
    setIsCropperModalOpen(true);
    if (replaceFileInputRef.current) {
      replaceFileInputRef.current.value = "";
    }
  };

  const handleCropModalCancel = () => {
    cropQueue.forEach((item) => {
      if (item?.objectUrl) {
        try {
          URL.revokeObjectURL(item.objectUrl);
        } catch (_) {}
      }
    });
    setCropQueue([]);
    setCropQueueIndex(0);
    setIsCropperModalOpen(false);
    replaceTargetIndexRef.current = null;
  };

  const handleCropModalApply = async (cropPixels) => {
    const currentItem = cropQueue[cropQueueIndex];
    if (!currentItem) return;

    setIsProcessingCrop(true);
    try {
      // 1. Recortar la imagen en el canvas a partir de cropPixels
      const croppedBlob = await getCroppedImageBlob(currentItem.objectUrl, cropPixels);
      const croppedFile = new File([croppedBlob], currentItem.name || "producto.jpg", {
        type: "image/jpeg",
      });

      const cropRatio = cropPixels?.width && cropPixels?.height
        ? Number((cropPixels.width / cropPixels.height).toFixed(4))
        : null;

      // 2. Procesar y optimizar con el pipeline de compresión existente (WebP 82% retina)
      const result = await processAndUploadProductImage(croppedFile, user, { slug: formData.slug || formData.name });

      if (result?.url) {
        if (currentItem.isReplacement && typeof currentItem.replaceIndex === "number") {
          setFormData((prev) => {
            const list = [...(prev.images || [])];
            list[currentItem.replaceIndex] = result.url;
            return {
              ...prev,
              images: list,
              aspectRatio: currentItem.replaceIndex === 0 && cropRatio ? cropRatio : prev.aspectRatio,
            };
          });
          toast.success("Foto sustituida y optimizada con éxito");
        } else {
          setFormData((prev) => ({
            ...prev,
            images: [...(prev.images || []), result.url].slice(0, MAX_PRODUCT_IMAGES),
            aspectRatio: (!prev.images || prev.images.length === 0) && cropRatio ? cropRatio : (prev.aspectRatio || cropRatio),
          }));
          toast.success("Foto recortada y optimizada con éxito");
        }
      }

      // Liberar URL temporal del objeto actual
      if (currentItem.objectUrl) {
        try {
          URL.revokeObjectURL(currentItem.objectUrl);
        } catch (_) {}
      }

      // Pasar a la siguiente foto de la cola o cerrar si terminamos
      if (cropQueueIndex + 1 < cropQueue.length) {
        setCropQueueIndex((prev) => prev + 1);
      } else {
        setCropQueue([]);
        setCropQueueIndex(0);
        setIsCropperModalOpen(false);
        replaceTargetIndexRef.current = null;
      }
    } catch (err) {
      console.error("Error cropping and uploading product image:", err);
      toast.error("Error al procesar la foto: " + (err.message || ""));
    } finally {
      setIsProcessingCrop(false);
    }
  };

  const handleCropModalSkip = async () => {
    const currentItem = cropQueue[cropQueueIndex];
    if (!currentItem) return;

    setIsProcessingCrop(true);
    try {
      const result = await processAndUploadProductImage(currentItem.file, user, { slug: formData.slug || formData.name });

      if (result?.url) {
        if (currentItem.isReplacement && typeof currentItem.replaceIndex === "number") {
          setFormData((prev) => {
            const list = [...(prev.images || [])];
            list[currentItem.replaceIndex] = result.url;
            return { ...prev, images: list };
          });
          toast.success("Foto sustituida con éxito");
        } else {
          setFormData((prev) => ({
            ...prev,
            images: [...(prev.images || []), result.url].slice(0, MAX_PRODUCT_IMAGES),
          }));
          toast.success("Foto subida y optimizada con éxito");
        }
      }

      if (currentItem.objectUrl) {
        try {
          URL.revokeObjectURL(currentItem.objectUrl);
        } catch (_) {}
      }

      if (cropQueueIndex + 1 < cropQueue.length) {
        setCropQueueIndex((prev) => prev + 1);
      } else {
        setCropQueue([]);
        setCropQueueIndex(0);
        setIsCropperModalOpen(false);
        replaceTargetIndexRef.current = null;
      }
    } catch (err) {
      console.error("Error uploading uncropped product image:", err);
      toast.error("Error al subir la foto: " + (err.message || ""));
    } finally {
      setIsProcessingCrop(false);
    }
  };

  // Reordenación interactiva de fotos mediante Arrastrar y Soltar (Drag & Drop)
  const handleDragStart = (e, idx) => {
    setDraggedImgIdx(idx);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(idx));
  };

  const handleDragOver = (e, idx) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverImgIdx !== idx) {
      setDragOverImgIdx(idx);
    }
  };

  const handleDragLeave = (e, idx) => {
    if (dragOverImgIdx === idx) {
      setDragOverImgIdx(null);
    }
  };

  const handleDrop = (e, targetIdx) => {
    e.preventDefault();
    setDragOverImgIdx(null);
    const fromIdx = draggedImgIdx !== null ? draggedImgIdx : parseInt(e.dataTransfer.getData("text/plain"), 10);
    setDraggedImgIdx(null);

    if (isNaN(fromIdx) || fromIdx === targetIdx || fromIdx < 0) return;

    setFormData((prev) => {
      const list = [...(prev.images || [])];
      if (fromIdx >= list.length || targetIdx >= list.length) return prev;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(targetIdx, 0, moved);
      return { ...prev, images: list };
    });

    toast.success("Orden de fotos actualizado");
  };

  const handleDragEnd = () => {
    setDraggedImgIdx(null);
    setDragOverImgIdx(null);
  };

  const handleRemoveImage = (idx) => {
    setFormData(prev => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }));
  };

  const handleSetPrimaryImage = (idx) => {
    if (idx === 0) return;
    setFormData(prev => {
      const imgs = [...(prev.images || [])];
      const [target] = imgs.splice(idx, 1);
      imgs.unshift(target);
      return { ...prev, images: imgs };
    });
    toast.success("Foto establecida como principal");
  };

  const handleMoveImage = (idx, direction) => {
    const targetIdx = idx + direction;
    const imgs = [...(formData.images || [])];
    if (targetIdx < 0 || targetIdx >= imgs.length) return;
    const temp = imgs[idx];
    imgs[idx] = imgs[targetIdx];
    imgs[targetIdx] = temp;
    setFormData(prev => ({ ...prev, images: imgs }));
  };

  const loadCategories = async () => {
    try {
      const data = await getAdminCategories(user);
      setCategories(data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const buildUniqueCandidateSku = (baseName = "", occupiedMap = existingSkusMap) => {
    let prefix = "PROD";
    const clean = String(baseName || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (clean.length >= 2) {
      prefix = clean.substring(0, 4);
    }
    for (let i = 0; i < 40; i++) {
      const rand = Math.random().toString(36).substring(2, 6).toUpperCase().padEnd(4, "X");
      const candidate = `${prefix}-${rand}`;
      const owner = occupiedMap[candidate];
      if (!owner || (product?.id && String(owner.id) === String(product.id))) {
        return candidate;
      }
    }
    return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  };

  useEffect(() => {
    if (!initialCategories || initialCategories.length === 0) {
      loadCategories();
    }
  }, [initialCategories, user]);

  // Cargar SKUs existentes en el catálogo para garantizar unicidad en tiempo real
  useEffect(() => {
    let active = true;
    getAdminProducts(user)
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setExistingProductsList(list);
        const map = {};
        list.forEach((p) => {
          const s = String(p.sku || p.sendcloudSku || "").trim().toUpperCase();
          if (s && (!product?.id || String(p.id) !== String(product.id))) {
            map[s] = { id: p.id, name: p.name || p.id };
          }
        });
        setExistingSkusMap(map);

        // Si es un producto nuevo y aún no tiene SKU, generar uno único automáticamente
        if (!isSkuLocked) {
          setFormData((prev) => {
            if (prev.sku && prev.sku.trim()) return prev;
            const autoSku = buildUniqueCandidateSku(prev.name, map);
            return { ...prev, sku: autoSku, sendcloudSku: autoSku };
          });
        }

        // Si el usuario introdujo un slug personalizado, validar unicidad
        if (!product) {
          setFormData((prev) => {
            if (!prev.slug || !prev.slug.trim()) return prev;
            const autoSlug = resolveUniqueProductSlug({
              candidateSlug: prev.slug,
              productName: prev.name,
              sku: prev.sku || prev.sendcloudSku,
              existingProducts: list,
              currentProductId: null,
            });
            if (autoSlug && autoSlug !== prev.slug) {
              return { ...prev, slug: autoSlug };
            }
            return prev;
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, product?.id, isSkuLocked]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    
    if (name === 'categoryId' && value === 'CREATE_NEW_CATEGORY') {
      setShowCategoryModal(true);
      return;
    }

    if (name === 'slug') {
      hasManualSlugEditRef.current = true;
      setFormData((prev) => ({ ...prev, slug: value }));
      return;
    }

    if (name === 'sku' || name === 'sendcloudSku') {
      if (isSkuLocked) return; // Bloqueo estricto si el producto ya fue creado
      hasManualSkuEditRef.current = true;
      const cleanSku = String(value || '')
        .replace(/[^a-zA-Z0-9_\-\.]/g, '-')
        .toUpperCase()
        .slice(0, 75);
      setFormData((prev) => ({
        ...prev,
        sku: cleanSku,
        sendcloudSku: cleanSku,
      }));
      return;
    }

    setFormData(prev => {
      const parsedValue = type === 'checkbox' 
        ? checked 
        : (type === 'number' && value !== '') 
          ? Number(value) 
          : value;
      const newData = { ...prev, [name]: parsedValue };
      if (name === 'name' && !product) {
        if (!isSkuLocked && !hasManualSkuEditRef.current) {
          const autoSku = buildUniqueCandidateSku(value, existingSkusMap);
          newData.sku = autoSku;
          newData.sendcloudSku = autoSku;
        }
      }
      return newData;
    });
  };

  const handleOptionsChange = (newOptions) => {
    setFormData(prev => ({ ...prev, options: newOptions }));
  };

  const handleCreateCategory = async (categoryData) => {
    setIsSavingCategory(true);
    try {
      const newCat = await createAdminCategory(categoryData, user);
      toast.success('Categoría creada con éxito');
      await loadCategories();
      setFormData(prev => ({ ...prev, categoryId: newCat.id }));
      setShowCategoryModal(false);
    } catch (err) {
      toast.error('Error al crear la categoría');
    } finally {
      setIsSavingCategory(false);
    }
  };

  const generateSKU = () => {
    if (isSkuLocked) {
      toast.error('El SKU no puede modificarse una vez creado el producto.');
      return;
    }
    const uniqueSku = buildUniqueCandidateSku(formData.name, existingSkusMap);
    hasManualSkuEditRef.current = false;
    setFormData(prev => ({ ...prev, sku: uniqueSku, sendcloudSku: uniqueSku }));
  };

  const currentNormalizedSku = String(formData.sku || formData.sendcloudSku || "").trim().toUpperCase();
  const conflictingSkuOwner = !isSkuLocked && currentNormalizedSku ? existingSkusMap[currentNormalizedSku] : null;

  // Asignación automática de Código Arancelario HS en función de la Categoría seleccionada
  const getAutoHsFromCategory = (catId = formData.categoryId, prodName = formData.name) => {
    const matchedCat = (categories || []).find(
      (c) => String(c.id) === String(catId) || String(c.slug) === String(catId) || String(c.name) === String(catId)
    );
    const rawText = `${matchedCat?.name || ""} ${matchedCat?.slug || ""} ${catId || ""} ${prodName || ""}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    if (
      rawText.includes("calzado") ||
      rawText.includes("zapatilla") ||
      rawText.includes("botin") ||
      rawText.includes("bota") ||
      rawText.includes("zapato") ||
      rawText.includes("sneaker")
    ) {
      return { code: "640399", label: "Calzado" };
    }
    if (
      rawText.includes("accesorio") ||
      rawText.includes("gorra") ||
      rawText.includes("bolso") ||
      rawText.includes("mochila") ||
      rawText.includes("cartera")
    ) {
      return { code: "420292", label: "Bolsos y Accesorios" };
    }
    if (
      rawText.includes("sudadera") ||
      rawText.includes("hoodie") ||
      rawText.includes("jersey") ||
      rawText.includes("punto")
    ) {
      return { code: "611020", label: "Sudaderas y Punto" };
    }
    if (
      rawText.includes("chaqueta") ||
      rawText.includes("abrigo") ||
      rawText.includes("cazadora") ||
      rawText.includes("parka")
    ) {
      return { code: "620140", label: "Chaquetas y Abrigos" };
    }
    if (
      rawText.includes("pantalon") ||
      rawText.includes("vaquero") ||
      rawText.includes("jean") ||
      rawText.includes("denim") ||
      rawText.includes("bermuda") ||
      rawText.includes("short")
    ) {
      return { code: "620342", label: "Pantalones y Denim" };
    }
    if (rawText.includes("vestido") || rawText.includes("falda")) {
      return { code: "620442", label: "Vestidos y Faldas" };
    }
    return { code: "620520", label: "Confección Textil" };
  };

  const autoHsInfo = getAutoHsFromCategory(formData.categoryId, formData.name);

  // Detección de marca y estado bajo pedido (si la marca es 'custom', toda prenda es por encargo obligatorio)
  const selectedBrandObj = brandsList.find(
    (b) => b.name?.toLowerCase() === formData.brand?.toLowerCase() || b.slug?.toLowerCase() === formData.brand?.toLowerCase()
  );
  const isBrandCustomOnly = selectedBrandObj?.orderType === "custom";
  const isCustomOrderEffective = isBrandCustomOnly || Boolean(formData.isCustomOrder);

  useEffect(() => {
    if (autoHsInfo.code && formData.hsCode !== autoHsInfo.code) {
      setFormData((prev) => ({ ...prev, hsCode: autoHsInfo.code }));
    }
  }, [autoHsInfo.code, formData.categoryId]);

  // Validación en tiempo real de todos los aspectos importantes para permitir guardar el producto
  const missingImportantFields = [];
  if (!formData.name || String(formData.name).trim().length < 2) {
    missingImportantFields.push("Nombre del producto");
  }
  if (!formData.description || String(formData.description).trim().length < 5) {
    missingImportantFields.push("Descripción del producto");
  }
  if (!formData.categoryId || !String(formData.categoryId).trim()) {
    missingImportantFields.push("Categoría");
  }
  if (!Array.isArray(formData.images) || formData.images.filter(Boolean).length === 0) {
    missingImportantFields.push("Al menos 1 foto en la galería");
  }
  if (!generalSpecs.material || !String(generalSpecs.material).trim()) {
    missingImportantFields.push("Material y Composición");
  }
  if (!currentNormalizedSku) {
    missingImportantFields.push("SKU único del producto");
  }
  if (!formData.hasVariants) {
    if (formData.price === "" || formData.price === null || formData.price === undefined || Number(formData.price) <= 0) {
      missingImportantFields.push("Precio (mayor que 0)");
    }
    if (!isCustomOrderEffective) {
      if (stockMode === "sizes") {
        const validSizes = (formData.options || []).filter((opt) => opt.name && opt.value);
        if (validSizes.length === 0) {
          missingImportantFields.push("Al menos 1 talla configurada en el desglose de tallas");
        }
      } else {
        if (formData.stock === "" || formData.stock === null || formData.stock === undefined || Number(formData.stock) < 0) {
          missingImportantFields.push("Stock disponible");
        }
      }
    }
  }
  if (!formData.weightKg || isNaN(Number(formData.weightKg)) || Number(formData.weightKg) <= 0) {
    missingImportantFields.push("Peso por unidad (kg)");
  }
  if (!formData.originCountry || !String(formData.originCountry).trim()) {
    missingImportantFields.push("País de origen");
  }

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validar que el SKU no esté repetido en otro producto
    if (!isSkuLocked && conflictingSkuOwner) {
      toast.error(`El SKU "${currentNormalizedSku}" ya está asignado a "${conflictingSkuOwner.name}". El SKU no puede estar repetido.`);
      return;
    }

    // Impedir guardar si faltan aspectos importantes del producto
    if (missingImportantFields.length > 0) {
      if (missingImportantFields.includes("Material y Composición")) {
        setIsSpecsOpen(true);
      }
      if (missingImportantFields.includes("Peso por unidad (kg)") || missingImportantFields.includes("País de origen")) {
        setIsShippingOpen(true);
      }
      toast.error(`Completa los campos obligatorios antes de guardar: ${missingImportantFields.join(", ")}.`);
      return;
    }
    
    let submissionData = { ...formData };
    // El enlace público del producto corresponde siempre a su SKU (normales y por encargo)
    submissionData.slug = slugify(submissionData.sku || submissionData.sendcloudSku || submissionData.slug || '');
    
    if (!submissionData.hasVariants) {
      if (isCustomOrderEffective) {
        submissionData.isCustomOrder = true;
        submissionData.orderType = 'custom';
        submissionData.stockType = 'made_to_order';
        submissionData.stock = 9999;
        const validOpts = (submissionData.options || []).filter(opt => opt.name && opt.value);
        submissionData.options = validOpts.map(opt => ({
          ...opt,
          stock: 9999,
        }));
      } else if (stockMode === 'sizes') {
        const formattedOptions = (submissionData.options || []).filter(opt => opt.name && opt.value);
        const totalStock = formattedOptions.reduce((sum, opt) => sum + (Number(opt.stock) || 0), 0);
        submissionData.options = formattedOptions;
        submissionData.stock = totalStock;
        submissionData.stockType = 'sizes';
        submissionData.isCustomOrder = false;
        submissionData.orderType = 'generic';
      } else {
        // Stock general: Sin tallas
        submissionData.options = [];
        submissionData.stock = submissionData.stock !== undefined && submissionData.stock !== "" ? Number(submissionData.stock) : 10;
        submissionData.stockType = 'general';
        submissionData.isCustomOrder = false;
        submissionData.orderType = 'generic';
      }
      
      submissionData.price = submissionData.price === "" ? 0 : Number(submissionData.price);
      const origPrice = formData.originalPrice !== undefined && formData.originalPrice !== ""
        ? Number(formData.originalPrice)
        : (formData.compareAtPrice !== undefined && formData.compareAtPrice !== "" ? Number(formData.compareAtPrice) : 0);
      submissionData.compareAtPrice = origPrice;
      submissionData.originalPrice = origPrice;
    } else {
      // Si tiene variantes, borramos los datos simples de precio/stock por talla para que no choquen,
      // pero conservamos siempre el SKU maestro único e inmutable del producto para Sendcloud.
      delete submissionData.price;
      delete submissionData.compareAtPrice;
      delete submissionData.originalPrice;
      delete submissionData.options;
      delete submissionData.stock;
    }

    submissionData.featured = Boolean(formData.featured);
    submissionData.active = Boolean(formData.active !== false);
    submissionData.aspectRatio = formData.aspectRatio || null;
    submissionData.isRecurring = Boolean(formData.isRecurring);
    submissionData.recurringInterval = formData.isRecurring ? (formData.recurringInterval || "month") : null;

    // Construir mapa limpio de características y especificaciones de la prenda (sin duplicados)
    const cleanCharacteristics = {};
    if (generalSpecs.material && generalSpecs.material.trim()) {
      cleanCharacteristics.material = generalSpecs.material.trim();
    }
    if (generalSpecs.corte && generalSpecs.corte.trim()) {
      cleanCharacteristics.corte = generalSpecs.corte.trim();
    }
    if (generalSpecs.temporada && generalSpecs.temporada.trim()) {
      cleanCharacteristics.temporada = generalSpecs.temporada.trim();
    }
    if (generalSpecs.cuidados && generalSpecs.cuidados.trim()) {
      cleanCharacteristics.cuidados = generalSpecs.cuidados.trim();
    }

    const usedSpecNorms = new Set(Object.keys(cleanCharacteristics).map(normalizeSpecKey));
    customSpecs.forEach(({ key, value }) => {
      const k = (key || '').trim();
      const v = (value || '').trim();
      const normK = normalizeSpecKey(k);
      if (k && v && !RESERVED_SPEC_KEYS.has(normK) && !usedSpecNorms.has(normK)) {
        usedSpecNorms.add(normK);
        cleanCharacteristics[k] = v;
      }
    });

    submissionData.characteristics = cleanCharacteristics;

    // Unificación de SKU único e inmutable y derivación automática de campos para Sendcloud
    const lockedOriginalSku = isSkuLocked
      ? String(product?.sku || product?.sendcloudSku || '').trim().toUpperCase()
      : '';
    const resolvedSku = lockedOriginalSku || currentNormalizedSku || buildUniqueCandidateSku(formData.name, existingSkusMap);
    submissionData.sku = resolvedSku;
    submissionData.sendcloudSku = resolvedSku;

    const cleanEan = String(formData.sendcloudEan || formData.eanCode || '').trim();
    submissionData.eanCode = cleanEan;
    submissionData.sendcloudEan = cleanEan;

    // Nombre Sendcloud derivado automáticamente del Nombre del Producto (máx 50 caracteres)
    submissionData.sendcloudName = String(formData.name || '').slice(0, 50).trim();
    submissionData.itemLocation = String(formData.itemLocation || '').trim();

    const parsedWeightKg = Number(formData.weightKg);
    submissionData.weightKg = !isNaN(parsedWeightKg) && parsedWeightKg > 0 ? parsedWeightKg : 0.350;
    submissionData.weightGrams = Math.max(100, Math.round(submissionData.weightKg * 1000));

    submissionData.hsCode = autoHsInfo.code;
    submissionData.originCountry = String(formData.originCountry || 'ES').slice(0, 2).toUpperCase();

    // Valor unitario (€) derivado automáticamente del precio del producto
    const effectivePriceCents = submissionData.price !== undefined ? Number(submissionData.price) : Number(formData.price || 0);
    submissionData.valueEur = !isNaN(effectivePriceCents) && effectivePriceCents > 0
      ? Number((effectivePriceCents / 100).toFixed(2))
      : 0;

    // Material derivado automáticamente del campo único Material y Composición
    const cleanMat = String(generalSpecs.material || formData.sendcloudMaterial || '').trim();
    submissionData.material = cleanMat;
    submissionData.sendcloudMaterial = cleanMat;

    submissionData.intendedUse = String(formData.intendedUse || '').trim();
    submissionData.midCode = String(formData.midCode || '').trim();
    submissionData.manufacturerIdentifier = {
      type: String(formData.manufacturerIdentifierType || '').trim(),
      value: String(formData.manufacturerIdentifierValue || '').trim(),
    };
    submissionData.manufacturerIdentifierType = String(formData.manufacturerIdentifierType || '').trim();
    submissionData.manufacturerIdentifierValue = String(formData.manufacturerIdentifierValue || '').trim();
    submissionData.eudrSubject = Boolean(formData.eudrSubject);
    submissionData.cpscSubject = Boolean(formData.cpscSubject);

    // Garantizar slug único en el catálogo para evitar colisiones:
    // Si no se introduce un slug personalizado en el campo opcional, el slug es automáticamente el SKU del producto.
    const customSlug = String(formData.slug || '').trim();
    const finalSlug = resolveUniqueProductSlug({
      candidateSlug: customSlug || '',
      sku: resolvedSku,
      productName: customSlug ? formData.name : resolvedSku,
      existingProducts: existingProductsList,
      currentProductId: product?.id || null,
    });
    submissionData.slug = finalSlug;

    onSubmit(submissionData);
  };

  if (showCategoryModal) {
    return (
      <div className="space-y-4 border p-6 rounded-lg bg-gray-50">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">Crear Nueva Categoría</h2>
          <button onClick={() => setShowCategoryModal(false)} className="text-gray-500 hover:text-gray-700">✕ Cerrar</button>
        </div>
        <CategoryForm 
          onSubmit={handleCreateCategory} 
          isLoading={isSavingCategory} 
          onCancel={() => setShowCategoryModal(false)} 
        />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-full min-w-0 space-y-6 sm:space-y-8 bg-white p-4 sm:p-6 rounded-2xl sm:rounded-lg border border-gray-200">
      {/* DATOS BÁSICOS DEL PRODUCTO */}
      <div className="space-y-6">
        <h3 className="text-lg font-bold border-b pb-2">Datos Generales</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Nombre del Producto</label>
            <input required type="text" name="name" value={formData.name} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-gray-700">
                Enlace / Slug del Producto (SKU)
              </label>
              <span className="text-[11px] font-mono text-gray-500 font-semibold">
                /products/{slugify(formData.sku || formData.sendcloudSku || formData.slug || 'SKU')}
              </span>
            </div>
            <input 
              type="text" 
              name="slug" 
              value={slugify(formData.sku || formData.sendcloudSku || formData.slug || '')} 
              readOnly
              className="mt-1 block w-full rounded-md border-gray-200 bg-gray-50 text-gray-600 font-mono text-xs px-3 py-2 cursor-not-allowed" 
            />
            <p className="mt-1 text-[11px] text-gray-500">
              El enlace público se genera y vincula automáticamente al SKU de la prenda (tanto para artículos normales como por encargo).
            </p>
          </div>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700">Descripción</label>
          <textarea required name="description" rows="3" value={formData.description} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-gray-700">Marca</label>
              {selectedBrandObj && (
                <span className={`text-[10px] font-mono uppercase font-bold px-1.5 py-0.5 rounded ${
                  isBrandCustomOnly ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-gray-100 text-gray-700'
                }`}>
                  {isBrandCustomOnly ? 'Bajo Pedido' : 'Genérica'}
                </span>
              )}
            </div>
            <select
              value={brandsList.some(b => b.name?.toLowerCase() === formData.brand?.toLowerCase()) ? formData.brand : (formData.brand ? '__CUSTOM__' : '')}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__CUSTOM__') {
                  // Admin enters custom brand name
                  setFormData(prev => ({ ...prev, brand: prev.brand || '' }));
                } else {
                  const bObj = brandsList.find(b => b.name?.toLowerCase() === val?.toLowerCase());
                  const isCustom = bObj?.orderType === 'custom';
                  setFormData(prev => ({
                    ...prev,
                    brand: val,
                    isCustomOrder: isCustom ? true : prev.isCustomOrder,
                    orderType: isCustom ? 'custom' : (prev.isCustomOrder ? 'custom' : 'generic'),
                  }));
                }
              }}
              className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white"
            >
              <option value="">Selecciona una firma de la tienda...</option>
              {brandsList.map(b => (
                <option key={b.id || b.slug} value={b.name}>
                  {b.name} ({b.orderType === 'custom' ? '100% Bajo Pedido' : 'Genérica'})
                </option>
              ))}
              <option value="__CUSTOM__">Otra marca (escribir abajo)...</option>
            </select>
            {(!formData.brand || !brandsList.some(b => b.name?.toLowerCase() === formData.brand?.toLowerCase())) && (
              <input
                type="text"
                name="brand"
                placeholder="Escribe el nombre de la marca..."
                value={formData.brand}
                onChange={handleChange}
                className="mt-2 block w-full rounded-md border-gray-300 border px-3 py-1.5 text-xs focus:border-gray-900 focus:outline-none"
              />
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Categoría</label>
            <select required name="categoryId" value={formData.categoryId} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white">
              <option value="" disabled>Seleccione una categoría</option>
              {categories?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="CREATE_NEW_CATEGORY" className="font-bold text-blue-600">+ Crear categoría nueva...</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Etiqueta / Badge (Opcional)</label>
            <input type="text" name="badge" placeholder="Ej: Bestseller, Nuevo, Oferta" value={formData.badge} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
              {['Oferta', 'Novedad', 'Edición Limitada', 'Exclusivo', 'Bestseller'].map((badgeTag) => (
                <button
                  key={badgeTag}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, badge: prev.badge === badgeTag ? '' : badgeTag }))}
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition cursor-pointer ${
                    formData.badge === badgeTag
                      ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400 hover:text-gray-900'
                  }`}
                >
                  {badgeTag}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* MODALIDAD DE PEDIDO / PRENDA BAJO ENCARGO */}
        <div className={`p-4 rounded-xl border transition-all ${
          isCustomOrderEffective 
            ? 'bg-amber-50/80 border-amber-300 text-amber-950' 
            : 'bg-gray-50 border-gray-200 text-gray-800'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                isCustomOrderEffective ? 'bg-amber-500 text-white shadow-xs' : 'bg-gray-200 text-gray-600'
              }`}>
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold">
                    {isBrandCustomOnly 
                      ? 'Prenda de Marca Bajo Pedido (Confección por Encargo)'
                      : 'Modalidad de Pedido: Prenda Bajo Encargo'}
                  </h4>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${
                    isCustomOrderEffective ? 'bg-amber-200 text-amber-900' : 'bg-gray-200 text-gray-700'
                  }`}>
                    {isCustomOrderEffective ? 'Bajo Pedido' : 'Inventario Estándar'}
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-1 max-w-2xl">
                  {isBrandCustomOnly
                    ? `La firma seleccionada (${selectedBrandObj?.name}) es una marca "Bajo Pedido". Todas sus prendas son confeccionadas exclusivamente bajo encargo sin control de stock físico.`
                    : 'Activa esta opción si esta prenda se realiza bajo encargo. Las prendas bajo pedido no requieren stock físico en almacén ni por tallas.'}
                </p>
              </div>
            </div>

            {!isBrandCustomOnly && (
              <label className="inline-flex items-center gap-2.5 cursor-pointer self-start sm:self-auto shrink-0 bg-white px-3.5 py-2 rounded-lg border border-gray-300 hover:border-gray-400">
                <input
                  type="checkbox"
                  name="isCustomOrder"
                  checked={Boolean(formData.isCustomOrder)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData(prev => ({
                      ...prev,
                      isCustomOrder: checked,
                      orderType: checked ? 'custom' : 'generic',
                    }));
                  }}
                  className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 border-gray-300 cursor-pointer"
                />
                <span className="text-xs font-bold text-gray-900 select-none">
                  ¿Prenda bajo pedido?
                </span>
              </label>
            )}
          </div>
        </div>

        {/* GESTOR DE IMÁGENES (HASTA 5 FOTOS CON OPTIMIZACIÓN Y REORDENACIÓN) */}
        <div className="pt-4 border-t space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <label className="text-sm font-bold text-gray-900">Galería de Fotos del Producto</label>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                  (formData.images || []).length >= MAX_PRODUCT_IMAGES 
                    ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                    : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                }`}>
                  {(formData.images || []).length} de {MAX_PRODUCT_IMAGES} fotos
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Sube hasta 5 fotos deslizables. La primera foto será la portada visible en el catálogo.
              </p>
            </div>

            {/* Selector de modo: Subir desde PC o URL */}
            <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-xs font-medium self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setImageInputMode("file")}
                className={`px-3 py-1 rounded-md transition flex items-center gap-1.5 ${
                  imageInputMode === "file" 
                    ? "bg-white text-gray-900 shadow-xs font-semibold" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Subir de PC</span>
              </button>
              <button
                type="button"
                onClick={() => setImageInputMode("url")}
                className={`px-3 py-1 rounded-md transition flex items-center gap-1.5 ${
                  imageInputMode === "url" 
                    ? "bg-white text-gray-900 shadow-xs font-semibold" 
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <LinkIcon className="w-3.5 h-3.5" />
                <span>Por URL</span>
              </button>
            </div>
          </div>

          {/* Zona de entrada de imagen según el modo */}
          {(formData.images || []).length >= MAX_PRODUCT_IMAGES ? (
            <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-lg flex items-center gap-2 text-xs text-amber-900">
              <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Límite alcanzado:</strong> Ya tienes 5 fotos asignadas a este producto. Elimina alguna si deseas sustituirla por otra.
              </span>
            </div>
          ) : isUploadingImages ? (
            <div className="p-6 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-6 h-6 animate-spin text-black mb-2" />
              <p className="text-sm font-semibold text-gray-800">Optimizando y procesando imágenes...</p>
              <p className="text-xs text-gray-500 mt-0.5">Comprimiendo a WebP retina para máxima velocidad y sincronizando con la nube.</p>
            </div>
          ) : imageInputMode === "file" ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileSelect}
                className="hidden"
                id="product-images-input"
              />
              <label
                htmlFor="product-images-input"
                className="cursor-pointer border-2 border-dashed border-gray-300 hover:border-black rounded-lg p-5 flex flex-col items-center justify-center text-center bg-gray-50/50 hover:bg-gray-50 transition group"
              >
                <div className="w-10 h-10 rounded-full bg-white shadow-xs border border-gray-200 flex items-center justify-center text-gray-700 group-hover:scale-105 transition-transform mb-2">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-gray-800">
                  Haz clic para seleccionar fotos de tu ordenador
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Puedes seleccionar hasta {MAX_PRODUCT_IMAGES - (formData.images || []).length} foto(s) más. Se optimizan automáticamente.
                </p>
              </label>
            </div>
          ) : (
            <div className="flex gap-2">
              <input 
                type="url" 
                placeholder="https://... o /uploads/producto.webp" 
                value={newImageUrl} 
                onChange={(e) => setNewImageUrl(e.target.value)} 
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddImageUrl(); } }}
                className="flex-1 rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" 
              />
              <button 
                type="button" 
                onClick={handleAddImageUrl} 
                className="px-4 py-2 bg-black text-white text-sm font-semibold rounded-md hover:bg-gray-800 transition flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir</span>
              </button>
            </div>
          )}

          {/* Input oculto para sustituir una foto específica */}
          <input
            ref={replaceFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleReplaceFileSelect}
            className="hidden"
            id="product-image-replace-input"
          />

          {/* Grilla visual de fotos asignadas con soporte Drag & Drop y Cambio de foto */}
          {formData.images && formData.images.length > 0 ? (
            <div className="space-y-2 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-gray-500 pb-1 border-b border-gray-100">
                <span className="flex items-center gap-1.5 font-medium text-gray-700">
                  <GripVertical className="w-3.5 h-3.5 text-gray-400" />
                  Arrastra y suelta las fotos para ordenarlas. La primera foto (#1) será la portada principal.
                </span>
                <span className="text-gray-400 text-[10px]">
                  Recortadas y comprimidas en WebP • Usa el botón sustituir para cambiarlas
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {formData.images.map((img, i) => {
                  const isBeingDragged = draggedImgIdx === i;
                  const isDragTarget = dragOverImgIdx === i && draggedImgIdx !== i;

                  return (
                    <div 
                      key={i}
                      draggable={!isUploadingImages && !isProcessingCrop}
                      onDragStart={(e) => handleDragStart(e, i)}
                      onDragOver={(e) => handleDragOver(e, i)}
                      onDragEnter={(e) => handleDragOver(e, i)}
                      onDragLeave={(e) => handleDragLeave(e, i)}
                      onDrop={(e) => handleDrop(e, i)}
                      onDragEnd={handleDragEnd}
                      className={`relative group border-2 rounded-xl overflow-hidden bg-gray-100 aspect-square shadow-2xs flex flex-col justify-between transition-all select-none cursor-grab active:cursor-grabbing ${
                        isBeingDragged
                          ? "opacity-30 scale-95 border-dashed border-blue-500 ring-2 ring-blue-300"
                          : isDragTarget
                          ? "border-blue-600 ring-2 ring-blue-600 scale-[1.03] shadow-lg bg-blue-50/20"
                          : i === 0
                          ? "border-black ring-2 ring-black/10"
                          : "border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      <img src={img} alt={`Foto ${i + 1}`} className="w-full h-full object-cover pointer-events-none" />
                      
                      {/* Badge de Portada o Número + Asa de arrastre */}
                      <div className="absolute top-1.5 left-1.5 flex items-center gap-1 z-10">
                        <div 
                          className="w-5 h-5 rounded bg-black/60 backdrop-blur-xs text-white/90 flex items-center justify-center cursor-grab active:cursor-grabbing hover:bg-black transition-colors" 
                          title="Arrastra para mover la posición de esta foto"
                        >
                          <GripVertical className="w-3 h-3" />
                        </div>
                        {i === 0 ? (
                          <span className="bg-black text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs flex items-center gap-1">
                            <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
                            <span>Portada</span>
                          </span>
                        ) : (
                          <span className="bg-black/60 backdrop-blur-xs text-white text-[10px] font-medium px-1.5 py-0.5 rounded">
                            #{i + 1}
                          </span>
                        )}
                      </div>

                      {/* Botonera superior derecha: Cambiar foto (reemplazar) y Eliminar */}
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
                        <button 
                          type="button" 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTriggerReplace(i);
                          }} 
                          className="bg-black/70 hover:bg-black text-white rounded-full w-6 h-6 flex items-center justify-center text-xs opacity-90 hover:opacity-100 shadow transition cursor-pointer"
                          title="Cambiar esta foto por otra (recortar y sustituir)"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                        <button 
                          type="button" 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveImage(i);
                          }} 
                          className="bg-red-600 hover:bg-red-700 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs opacity-90 hover:opacity-100 shadow transition cursor-pointer"
                          title="Eliminar foto"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Barra de control inferior en hover */}
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-1.5 flex items-center justify-between text-white text-xs opacity-90 group-hover:opacity-100 transition z-10">
                        <div className="flex items-center gap-1">
                          {i > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveImage(i, -1);
                              }}
                              className="p-1 rounded bg-white/20 hover:bg-white/40 transition cursor-pointer"
                              title="Mover a la izquierda"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                          )}
                          {i < (formData.images.length - 1) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveImage(i, 1);
                              }}
                              className="p-1 rounded bg-white/20 hover:bg-white/40 transition cursor-pointer"
                              title="Mover a la derecha"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {i > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSetPrimaryImage(i);
                            }}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-white/20 hover:bg-white/40 font-semibold flex items-center gap-1 transition cursor-pointer"
                            title="Poner como foto de portada principal"
                          >
                            <Star className="w-2.5 h-2.5" />
                            <span>Hacer Portada</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-xs text-gray-500 bg-gray-50 p-4 rounded-lg border border-dashed border-gray-300 text-center flex flex-col items-center justify-center gap-1">
              <ImageIcon className="w-6 h-6 text-gray-400" />
              <p className="font-medium text-gray-700">No hay fotos asignadas a este producto.</p>
              <p className="text-gray-400">Sube hasta 5 fotos para activar el carrusel deslizable en la tienda.</p>
            </div>
          )}

          {/* Modal de recorte de fotos de producto antes de subirlas */}
          {isCropperModalOpen && cropQueue.length > 0 && (
            <ProductImageCropperModal
              isOpen={isCropperModalOpen}
              item={cropQueue[cropQueueIndex]}
              queueIndex={cropQueueIndex}
              queueTotal={cropQueue.length}
              isProcessing={isProcessingCrop}
              onApply={handleCropModalApply}
              onSkip={handleCropModalSkip}
              onCancel={handleCropModalCancel}
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b">
          {/* Tarjeta Destacar en portada */}
          <div 
            onClick={() => setFormData(prev => ({ ...prev, featured: !prev.featured }))}
            className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 select-none ${
              formData.featured 
                ? 'bg-amber-50/80 border-amber-400 shadow-xs' 
                : 'bg-gray-50/60 border-gray-200 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                formData.featured ? 'bg-amber-500 text-white shadow-xs' : 'bg-gray-200 text-gray-500'
              }`}>
                <Star className={`w-4 h-4 ${formData.featured ? 'fill-white stroke-white' : ''}`} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs sm:text-sm text-gray-900">Destacar en portada</span>
                  <span className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${
                    formData.featured ? 'bg-amber-200/80 text-amber-900 border border-amber-300' : 'bg-gray-200 text-gray-600'
                  }`}>
                    {formData.featured ? 'Activado' : 'Desactivado'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                  {formData.featured ? 'Se muestra en la portada y editor' : 'Pulsa para destacar este producto'}
                </p>
              </div>
            </div>
            {/* Toggle switch visual */}
            <div className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              formData.featured ? 'bg-amber-500' : 'bg-gray-300'
            }`}>
              <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                formData.featured ? 'translate-x-4' : 'translate-x-0'
              }`} />
            </div>
          </div>

          {/* Tarjeta Visible en tienda */}
          <div 
            onClick={() => setFormData(prev => ({ ...prev, active: !prev.active }))}
            className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 select-none ${
              formData.active 
                ? 'bg-emerald-50/80 border-emerald-400 shadow-xs' 
                : 'bg-gray-50/60 border-gray-200 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                formData.active ? 'bg-emerald-500 text-white shadow-xs' : 'bg-gray-200 text-gray-500'
              }`}>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs sm:text-sm text-gray-900">Visible en la tienda</span>
                  <span className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${
                    formData.active ? 'bg-emerald-200/80 text-emerald-900 border border-emerald-300' : 'bg-gray-200 text-gray-600'
                  }`}>
                    {formData.active ? 'Activo' : 'Oculto'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                  {formData.active ? 'Visible en catálogo y búsquedas' : 'Oculto para los clientes'}
                </p>
              </div>
            </div>
            {/* Toggle switch visual */}
            <div className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              formData.active ? 'bg-emerald-600' : 'bg-gray-300'
            }`}>
              <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                formData.active ? 'translate-x-4' : 'translate-x-0'
              }`} />
            </div>
          </div>
        </div>
      </div>

      {/* ESPECIFICACIONES Y CARACTERÍSTICAS TÉCNICAS DE LA PRENDA */}
      <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setIsSpecsOpen(!isSpecsOpen)}
          aria-expanded={isSpecsOpen}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-gray-50/70 transition-colors select-none cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-50 text-purple-700 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-gray-900">
                  Especificaciones y Atributos de la Prenda
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                  Ficha Técnica
                </span>
                {selectedSpecPresetId && (
                  <span className="inline-flex md:hidden items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Sparkles className="w-2.5 h-2.5 text-emerald-600" />
                    {PRODUCT_SPEC_PRESETS.find((p) => p.id === selectedSpecPresetId)?.label}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                Material, composición, corte, silueta, cuidados y atributos a medida.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-3">
            {selectedSpecPresetId && (
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Sparkles className="w-3 h-3 text-emerald-600" />
                {PRODUCT_SPEC_PRESETS.find((p) => p.id === selectedSpecPresetId)?.label}
              </span>
            )}
            <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
              {generalSpecs.material ? `${generalSpecs.material.slice(0, 24)}...` : "Ficha Técnica"}
            </span>
            <div className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${isSpecsOpen ? "rotate-180 text-gray-900" : ""}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        </button>

        {isSpecsOpen && (
          <div className="p-4 sm:p-6 border-t border-gray-100 space-y-6 animate-in fade-in duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2">
              <div>
                <p className="text-xs text-gray-500">
                  Define los materiales, corte y características técnicas. Puedes partir de una plantilla predefinida y editar cualquier campo libremente.
                </p>
              </div>
              {(Object.values(generalSpecs).some(v => v && v.trim()) || customSpecs.some(c => (c.key && c.key.trim()) || (c.value && c.value.trim()))) && (
                <button
                  type="button"
                  onClick={handleClearAllSpecs}
                  className="text-xs text-red-600 hover:text-red-700 font-semibold underline self-start sm:self-auto cursor-pointer"
                >
                  Limpiar todas las especificaciones
                </button>
              )}
            </div>

            {/* 0. Selector de Presets Rápidos por Tipo de Producto (Editable y Re-seleccionable) */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-slate-700" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Plantillas de material por defecto
                  </span>
                  {detectedPresetByText && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {isAutoMatchedPreset && selectedSpecPresetId === detectedPresetByText.id
                        ? `Detectado: ${detectedPresetByText.label}`
                        : `Sugerido: ${detectedPresetByText.label}`}
                    </span>
                  )}
                </div>
                {detectedPresetByText && selectedSpecPresetId !== detectedPresetByText.id && (
                  <button
                    type="button"
                    onClick={() => {
                      hasManualSpecsEditRef.current = false;
                      applySpecPreset(detectedPresetByText, { auto: false, showToast: true });
                    }}
                    className="text-[11px] font-semibold text-slate-800 hover:text-black underline cursor-pointer"
                  >
                    Reaplicar sugerencia ({detectedPresetByText.label})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PRODUCT_SPEC_PRESETS.map((preset) => {
                  const isActive = selectedSpecPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applySpecPreset(preset, { auto: false, showToast: true })}
                      title={`Material: ${preset.general.material} · Corte: ${preset.general.corte}`}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                        isActive
                          ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-400 hover:bg-white"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                Haz clic en una plantilla para rellenar o restaurar sus valores por defecto. Todos los campos inferiores son editables antes de guardar.
              </p>
            </div>

            {/* 1. Formulario general con campos habituales de prendas */}
            <div className="bg-gray-50/70 p-4 sm:p-5 rounded-xl border border-gray-200 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  Atributos Generales (Rellena los que apliquen)
                </span>
                <span className="text-[11px] text-gray-400">Opcional</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700">
                    Material y Composición <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Ej: 100% Algodón peinado 280 GSM, Lana merino..."
                    value={generalSpecs.material}
                    onChange={(e) => handleUpdateGeneralSpec("material", e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white placeholder:text-gray-400"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Tejido principal y composición (usado también en aduanas de Sendcloud).</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700">Corte y Silueta</label>
                  <input
                    type="text"
                    placeholder="Ej: Oversize elegante, Regular fit, Boxy cropped..."
                    value={generalSpecs.corte}
                    onChange={(e) => handleUpdateGeneralSpec("corte", e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white placeholder:text-gray-400"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Tipo de patronaje y ajuste en el cuerpo.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700">Temporada o Colección</label>
                  <input
                    type="text"
                    placeholder="Ej: Atemporal, Primavera / Verano, Drop 01..."
                    value={generalSpecs.temporada}
                    onChange={(e) => handleUpdateGeneralSpec("temporada", e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white placeholder:text-gray-400"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Época recomendada o edición.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700">Cuidados y Lavado</label>
                  <input
                    type="text"
                    placeholder="Ej: Lavar a máquina a 30°C, no usar secadora..."
                    value={generalSpecs.cuidados}
                    onChange={(e) => handleUpdateGeneralSpec("cuidados", e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white placeholder:text-gray-400"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Instrucciones de conservación.</p>
                </div>
              </div>
            </div>

            {/* 2. Atributos específicos personalizados (Pregunta : Respuesta) */}
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-700 block">
                    Atributos Adicionales a Medida / Etiquetado y GPSR
                  </span>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Añade solo especificaciones adicionales que no estén arriba (ej: <strong>Gramaje: 320 GSM</strong>, <strong>Acabado: Lavado a la piedra</strong>, <strong>Responsable UE (GPSR): Puro Reset S.L.</strong>). No repitas Material, Corte, Temporada ni Cuidados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomSpec}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 text-white rounded-lg text-xs font-semibold hover:bg-black transition-colors self-start sm:self-auto shrink-0 shadow-2xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir atributo adicional</span>
                </button>
              </div>

              {customSpecs.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-gray-300 bg-gray-50/50 text-center text-xs text-gray-500">
                  No hay atributos adicionales. Haz clic en <strong>"+ Añadir atributo adicional"</strong> si deseas especificar detalles extra como Gramaje, Acabado o Certificación.
                </div>
              ) : (
                <div className="space-y-3">
                  {customSpecs.map((item, idx) => {
                    const normKey = normalizeSpecKey(item.key);
                    const isReservedDup = normKey && RESERVED_SPEC_KEYS.has(normKey);
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center gap-2 sm:gap-3 p-2.5 sm:p-3 bg-gray-50/80 rounded-xl border border-gray-200">
                          <div className="flex-1 min-w-0">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                              Característica / Pregunta
                            </label>
                            <input
                              type="text"
                              placeholder="Ej: Gramaje"
                              value={item.key}
                              onChange={(e) => handleUpdateCustomSpec(idx, "key", e.target.value)}
                              className={`w-full rounded-md border px-3 py-1.5 text-xs sm:text-sm font-medium focus:outline-none bg-white ${
                                isReservedDup ? "border-amber-400 focus:border-amber-600" : "border-gray-300 focus:border-gray-900"
                              }`}
                            />
                          </div>
                          <div className="flex-[1.5] min-w-0">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                              Detalle / Respuesta
                            </label>
                            <input
                              type="text"
                              placeholder="Ej: 320 GSM"
                              value={item.value}
                              onChange={(e) => handleUpdateCustomSpec(idx, "value", e.target.value)}
                              className="w-full rounded-md border-gray-300 border px-3 py-1.5 text-xs sm:text-sm focus:border-gray-900 focus:outline-none bg-white"
                            />
                          </div>
                          <div className="pt-4">
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomSpec(idx)}
                              title="Eliminar este atributo"
                              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {isReservedDup && (
                          <p className="text-[11px] text-amber-700 font-medium px-1">
                            ⚠️ "{item.key}" ya existe como campo fijo del producto y se omitirá para no duplicarse.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ARQUITECTURA DE VARIANTES VS PRODUCTO SIMPLE */}
      <div className="space-y-6">
        <h3 className="text-lg font-bold border-b pb-2">SKU Único, Precio, Inventario y Variantes</h3>

        {/* CAMPO ÚNICO DE SKU (COMPARTIDO POR CATÁLOGO Y SENDCLOUD, ÚNICO E INMUTABLE TRAS CREARSE) */}
        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-bold text-gray-900">
              SKU Único del Producto (Tienda & Sendcloud) <span className="text-red-500">*</span>
            </label>
            {isSkuLocked ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-200 text-neutral-800 border border-neutral-300">
                <Lock className="w-3 h-3 text-neutral-700" />
                <span>SKU Bloqueado (Inmutable tras su creación)</span>
              </span>
            ) : (
              <span className="text-[11px] text-gray-500 font-mono">
                Único en todo el catálogo · Máx. 75 caracteres
              </span>
            )}
          </div>

          <div className="flex rounded-lg shadow-2xs max-w-xl">
            <input
              required
              type="text"
              name="sku"
              maxLength={75}
              readOnly={isSkuLocked}
              disabled={isSkuLocked}
              value={formData.sku || formData.sendcloudSku || ""}
              onChange={handleChange}
              placeholder="Ej: CAMI-8F2A"
              className={`flex-1 min-w-0 block w-full px-3 py-2 text-sm font-mono uppercase focus:outline-none ${
                isSkuLocked
                  ? "rounded-lg border border-gray-300 bg-gray-100 text-gray-600 cursor-not-allowed select-all"
                  : conflictingSkuOwner
                  ? "rounded-l-lg border border-red-500 bg-red-50/40 text-red-900 focus:border-red-600"
                  : "rounded-l-lg border border-gray-300 bg-white text-gray-900 focus:border-gray-900"
              }`}
            />
            {!isSkuLocked && (
              <button
                type="button"
                onClick={generateSKU}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-l-0 border-gray-300 rounded-r-lg bg-gray-900 text-white text-xs font-semibold hover:bg-black transition cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Generar SKU único</span>
              </button>
            )}
          </div>

          {conflictingSkuOwner ? (
            <p className="text-xs text-red-600 font-semibold">
              ⚠️ El SKU "{currentNormalizedSku}" ya está asignado al producto «{conflictingSkuOwner.name}». No puede haber dos productos con el mismo SKU.
            </p>
          ) : (
            <p className="text-[11px] text-gray-500">
              {isSkuLocked
                ? "El SKU identifica de forma permanente este producto en el inventario y en Sendcloud. No puede cambiarse una vez creado."
                : "Este código único identifica el producto tanto en tu tienda como en Sendcloud. Una vez creado el producto, no podrá modificarse."}
            </p>
          )}
        </div>
        
        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-semibold text-gray-800 text-sm sm:text-base">¿Este producto tiene diferentes colores o modelos?</h4>
            <p className="text-xs sm:text-sm text-gray-500">Si lo activas, podrás crear un "Sistema de Variantes". Cada variante (color, modelo) tendrá su propio precio, fotos y URL.</p>
          </div>
          <label className="flex items-center cursor-pointer shrink-0 self-start sm:self-auto">
            <div className="relative">
              <input type="checkbox" className="sr-only" checked={formData.hasVariants} onChange={(e) => setFormData(prev => ({...prev, hasVariants: e.target.checked}))} />
              <div className={`block w-14 h-8 rounded-full transition-colors ${formData.hasVariants ? 'bg-blue-600' : 'bg-gray-300'}`}></div>
              <div className={`dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition-transform ${formData.hasVariants ? 'transform translate-x-6' : ''}`}></div>
            </div>
            <span className="ml-3 font-medium text-xs sm:text-sm">{formData.hasVariants ? 'Sí, usar variantes' : 'No, producto simple'}</span>
          </label>
        </div>

        {!formData.hasVariants ? (
          <div className="space-y-6 animate-fade-in">
            {/* MODALIDAD DE PAGO Y TRAZABILIDAD STRIPE */}
            <div className="bg-neutral-50 p-4 sm:p-5 rounded-2xl border border-neutral-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-neutral-900 uppercase tracking-wider">
                    Modalidad de Pago y Trazabilidad en Stripe
                  </label>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Define si se trata de una compra puntual o un servicio recurrente. Se reflejará automáticamente en Stripe y Firebase.
                  </p>
                </div>
                {product?.stripeProductId ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    <span>Enlazado con Stripe</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                    <span>⚡ Sincronización automática</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, isRecurring: false }))}
                  className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 cursor-pointer ${
                    !formData.isRecurring
                      ? "border-neutral-900 bg-white ring-2 ring-black/10 shadow-xs"
                      : "border-neutral-200 bg-white/70 hover:bg-white text-neutral-600"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                    !formData.isRecurring ? "border-black bg-black text-white" : "border-gray-300"
                  }`}>
                    {!formData.isRecurring && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-neutral-900">Pago Único (Producto Estándar)</div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">El cliente abona el importe una sola vez al tramitar el pedido.</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, isRecurring: true }))}
                  className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 cursor-pointer ${
                    formData.isRecurring
                      ? "border-neutral-900 bg-white ring-2 ring-black/10 shadow-xs"
                      : "border-neutral-200 bg-white/70 hover:bg-white text-neutral-600"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                    formData.isRecurring ? "border-black bg-black text-white" : "border-gray-300"
                  }`}>
                    {formData.isRecurring && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-neutral-900">Servicio / Pago Recurrente (Suscripción)</div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">Cobro recurrente gestionado mediante Stripe Subscriptions.</div>
                  </div>
                </button>
              </div>

              {formData.isRecurring && (
                <div className="p-3.5 rounded-xl bg-white border border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fadeIn">
                  <div>
                    <label className="block text-xs font-bold text-neutral-900">Intervalo de facturación recurrente</label>
                    <p className="text-[11px] text-neutral-500">Frecuencia con la que Stripe cargará automáticamente la cuota al cliente.</p>
                  </div>
                  <select
                    name="recurringInterval"
                    value={formData.recurringInterval || "month"}
                    onChange={handleChange}
                    className="w-full sm:w-auto text-xs font-semibold px-3 py-2 rounded-lg border border-neutral-300 bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900"
                  >
                    <option value="month">Mensual (Cada mes)</option>
                    <option value="year">Anual (Cada año)</option>
                    <option value="week">Semanal (Cada semana)</option>
                    <option value="day">Diario (Cada día)</option>
                  </select>
                </div>
              )}

              {product?.stripeProductId && (
                <div className="p-3 rounded-xl bg-white border border-neutral-200 text-[11px] text-neutral-600 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-medium">Stripe Product ID: <strong className="text-neutral-900">{product.stripeProductId}</strong></span>
                    {product.stripePriceId && (
                      <span className="font-mono font-medium">Price ID: <strong className="text-neutral-900">{product.stripePriceId}</strong></span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-sm font-medium text-gray-700">Precio (en céntimos, ej: 4900 = 49€)</label>
                  {formData.price !== "" && formData.price !== null && Number(formData.price) > 0 && (
                    <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {(Number(formData.price) / 100).toFixed(2)} €
                    </span>
                  )}
                </div>
                <input required={!formData.hasVariants} type="number" name="price" min="0" value={formData.price} onChange={handleChange} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
                {formData.price !== "" && Number(formData.price) > 0 && Number(formData.price) < 100 && (
                  <p className="mt-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                    ⚠️ Has introducido {formData.price} céntimos ({(Number(formData.price) / 100).toFixed(2)} €). Si quieres cobrar {formData.price} €, escribe <strong>{Number(formData.price) * 100}</strong>.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Precio habitual / de referencia tachado (en céntimos, opcional)</label>
                <input type="number" name="originalPrice" min="0" value={formData.originalPrice ?? formData.compareAtPrice} onChange={(e) => {
                  handleChange(e);
                  setFormData(prev => ({ ...prev, compareAtPrice: e.target.value, originalPrice: e.target.value }));
                }} className="mt-1 block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none" />
                <p className="text-[11px] text-gray-500 mt-1">
                  <span className="font-semibold text-gray-700">Aviso informativo sobre reducción de precios (Art. 20 LOCM reformado / Directiva 98/6/CE):</span> Si se indica un precio anterior tachado, la normativa exige que corresponda al precio más bajo aplicado por la tienda durante al menos los 30 días precedentes.
                </p>
              </div>
            </div>

            {/* CONTROL DE STOCK E INVENTARIO */}
            {isCustomOrderEffective ? (
              <div className="bg-amber-50/80 p-4 sm:p-5 rounded-xl border border-amber-300 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-amber-950">Prenda Confeccionada Bajo Pedido (Sin stock físico)</h4>
                    <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                      Esta prenda se elabora bajo encargo. Por tanto, no se especifica stock físico ni cantidades límite por talla. Si deseas ofrecer opciones de tallas o medidas, añádelas a continuación sin introducir existencias.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-amber-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      Tallas / Medidas disponibles para el encargo
                    </label>
                    <span className="text-[11px] font-mono text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-200">
                      Modo sin inventario físico
                    </span>
                  </div>
                  <OptionsGenerator 
                    options={formData.options} 
                    onChange={handleOptionsChange} 
                    hideStock={true} 
                  />
                </div>
              </div>
            ) : (
              <div className="bg-gray-50/80 p-4 rounded-xl border border-gray-200 space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-900">Control de Stock e Inventario</label>
                  <p className="text-xs text-gray-500 mt-0.5">Elige cómo vas a gestionar las existencias de este producto.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setStockMode("general")}
                    className={`p-3 rounded-lg border text-left transition flex items-start gap-3 cursor-pointer ${
                      stockMode === "general"
                        ? "border-black bg-white ring-2 ring-black/10 shadow-xs"
                        : "border-gray-200 bg-white/60 hover:bg-white text-gray-600"
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      stockMode === "general" ? "border-black bg-black text-white" : "border-gray-300"
                    }`}>
                      {stockMode === "general" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-gray-900">Stock General Único</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Para prendas de talla única o con inventario global simple.</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStockMode("sizes")}
                    className={`p-3 rounded-lg border text-left transition flex items-start gap-3 cursor-pointer ${
                      stockMode === "sizes"
                        ? "border-black bg-white ring-2 ring-black/10 shadow-xs"
                        : "border-gray-200 bg-white/60 hover:bg-white text-gray-600"
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      stockMode === "sizes" ? "border-black bg-black text-white" : "border-gray-300"
                    }`}>
                      {stockMode === "sizes" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-gray-900">Stock por Tallas</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Cada talla (S, M, L, etc.) tiene su propio stock individual. Sin stock general.</div>
                    </div>
                  </button>
                </div>

                {stockMode === "general" ? (
                  <div className="pt-3 border-t border-gray-200 space-y-1">
                    <label className="block text-sm font-medium text-gray-700">Stock General del Producto</label>
                    <input 
                      type="number" 
                      name="stock" 
                      min="0" 
                      value={formData.stock} 
                      onChange={handleChange} 
                      className="mt-1 block w-full sm:w-48 rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white" 
                    />
                    <p className="text-xs text-gray-500 mt-1">Unidades totales disponibles en el almacén si no usas tallas.</p>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-gray-200 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900">
                      <div>
                        <span className="font-bold">Stock por tallas seleccionado:</span> El stock se gestiona exclusivamente por cada talla individual (sin stock general).
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-600 text-white rounded-full font-bold text-xs shrink-0 self-start sm:self-auto">
                        <span>Stock Total:</span>
                        <span>{(formData.options || []).reduce((sum, opt) => sum + (Number(opt.stock) || 0), 0)} uds</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-gray-800 mb-2">Desglose de Tallas y sus Existencias</label>
                      <OptionsGenerator options={formData.options} onChange={handleOptionsChange} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-blue-50 p-4 sm:p-6 rounded-xl border border-blue-100 text-center animate-fade-in">
            <svg className="mx-auto h-12 w-12 text-blue-400 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <h4 className="text-base sm:text-lg font-medium text-blue-900 mb-1">Has activado el Sistema de Variantes</h4>
            <p className="text-xs sm:text-sm text-blue-700 max-w-lg mx-auto">
              Guarda este producto principal. Al guardarlo, se habilitará el panel inferior para crear cada variante (color/modelo) con su propio precio, fotos y stock.
            </p>
          </div>
        )}
      </div>

      {/* ESPECIFICACIONES LOGÍSTICAS Y ADUANERAS PARA SENDCLOUD (SIN CAMPOS REPETIDOS) */}
      <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setIsShippingOpen(!isShippingOpen)}
          aria-expanded={isShippingOpen}
          className="w-full flex items-center justify-between p-4 sm:p-5 text-left hover:bg-gray-50/70 transition-colors select-none cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-sky-50 text-sky-700 rounded-xl shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-gray-900">
                  Logística y Aduanas (Sendcloud)
                </h3>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full border border-sky-200">
                  Auto-Sync API
                </span>
                {product?.sendcloudProductId && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>Sincronizado</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                Peso por unidad ({formData.weightKg || "0.35"} kg), país ({formData.originCountry || "ES"}) y código arancelario HS.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-3">
            <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
              {formData.weightKg || "0.35"} kg • {formData.originCountry || "ES"}
            </span>
            <div className={`p-1.5 rounded-lg text-gray-400 bg-gray-100/70 transition-transform duration-200 ${isShippingOpen ? "rotate-180 text-gray-900" : ""}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        </button>

        {isShippingOpen && (
          <div className="p-4 sm:p-6 border-t border-gray-100 space-y-5 animate-in fade-in duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-sky-50/80 border border-sky-200 rounded-2xl shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-sky-100 rounded-xl text-sky-700 mt-0.5 shrink-0">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Al guardar el producto, se sincroniza automáticamente con Sendcloud sin necesidad de subir CSV. El <strong>SKU</strong>, <strong>Nombre</strong>, <strong>Valor (€)</strong> y <strong>Material</strong> se toman directamente de los datos del producto para evitar duplicidades.
                  </p>
                </div>
              </div>
              {product?.sendcloudProductId ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 self-start sm:self-auto shrink-0 shadow-2xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Sincronizado en Sendcloud</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-sky-100 text-sky-900 border border-sky-300 self-start sm:self-auto shrink-0 shadow-2xs">
                  <span>⚡ Se sincronizará al guardar</span>
                </span>
              )}
            </div>

            <div className="bg-gray-50/50 p-4 sm:p-5 rounded-2xl border border-gray-200 space-y-5">
          {/* Resumen de campos heredados y calculados automáticamente (sin volver a pedirlos) */}
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">SKU Vinculado</span>
              <span className="font-mono font-bold text-gray-900 truncate block mt-0.5">
                {formData.sku || formData.sendcloudSku || "Autogenerado"}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Código HS (Por Categoría)</span>
              <span className="font-mono font-bold text-sky-800 truncate block mt-0.5" title={`Asignado automáticamente según la categoría: ${autoHsInfo.label}`}>
                {autoHsInfo.code} · {autoHsInfo.label}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Nombre Etiqueta</span>
              <span className="font-semibold text-gray-800 truncate block mt-0.5">
                {formData.name ? formData.name.slice(0, 50) : "—"}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Valor Unitario (€)</span>
              <span className="font-semibold text-gray-800 block mt-0.5">
                {formData.price ? `${(Number(formData.price) / 100).toFixed(2)} €` : "Según precio"}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Composición</span>
              <span className="font-semibold text-gray-800 truncate block mt-0.5">
                {generalSpecs.material || "Según ficha"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Peso por unidad en kg */}
            <div>
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Peso por unidad (kg) <span className="text-red-500">*</span>
              </label>
              <input
                required
                type="number"
                step="0.001"
                min="0.01"
                name="weightKg"
                value={formData.weightKg || ""}
                onChange={(e) => setFormData((prev) => ({ ...prev, weightKg: e.target.value }))}
                placeholder="Ej: 0.350"
                className="mt-1 block w-full rounded-lg border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white font-medium"
              />
              <p className="text-[11px] text-gray-500 mt-1">Peso de un artículo en kilogramos (por defecto 0.350 kg).</p>
            </div>

            {/* País de origen */}
            <div>
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                País de origen <span className="text-red-500">*</span>
              </label>
              <select
                required
                name="originCountry"
                value={formData.originCountry || "ES"}
                onChange={(e) => setFormData((prev) => ({ ...prev, originCountry: e.target.value }))}
                className="mt-1 block w-full rounded-lg border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white font-medium"
              >
                <option value="ES">ES - España</option>
                <option value="PT">PT - Portugal</option>
                <option value="IT">IT - Italia</option>
                <option value="FR">FR - Francia</option>
                <option value="DE">DE - Alemania</option>
                <option value="TR">TR - Turquía</option>
                <option value="CN">CN - China</option>
                <option value="GB">GB - Reino Unido</option>
                <option value="US">US - Estados Unidos</option>
                <option value="MA">MA - Marruecos</option>
                <option value="IN">IN - India</option>
              </select>
              <p className="text-[11px] text-gray-500 mt-1">País donde se confeccionó originalmente el artículo.</p>
            </div>

            {/* Código EAN (Opcional) */}
            <div>
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Código EAN <span className="text-gray-400 text-[11px] font-normal">(Opcional)</span>
              </label>
              <input
                type="text"
                name="sendcloudEan"
                value={formData.sendcloudEan || ""}
                onChange={(e) => setFormData((prev) => ({ ...prev, sendcloudEan: e.target.value }))}
                placeholder="Ej: 8412345678905"
                className="mt-1 block w-full rounded-lg border-gray-300 border px-3 py-2 text-sm font-mono focus:border-gray-900 focus:outline-none bg-white"
              />
              <p className="text-[11px] text-gray-500 mt-1">Código de barras comercial internacional.</p>
            </div>

            {/* Ubicación en almacén */}
            <div>
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Ubicación Almacén <span className="text-gray-400 text-[11px] font-normal">(Opcional)</span>
              </label>
              <input
                type="text"
                name="itemLocation"
                value={formData.itemLocation || ""}
                onChange={(e) => setFormData((prev) => ({ ...prev, itemLocation: e.target.value }))}
                placeholder="Ej: Pasillo 2, Estante B-4"
                className="mt-1 block w-full rounded-lg border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white"
              />
              <p className="text-[11px] text-gray-500 mt-1">Pasillo o estantería para picking logístico.</p>
            </div>

            {/* 10. Uso previsto */}
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Uso previsto <span className="text-gray-400 text-[11px] font-normal">(Opcional)</span>
                </label>
                <a
                  href="https://www.cbp.gov/sites/default/files/assets/documents/2016-Dec/Appendix%20R%20-December%202016.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-sky-600 hover:text-sky-800 font-semibold underline"
                >
                  <span>Códigos ACE</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <input
                type="text"
                name="intendedUse"
                value={formData.intendedUse || ""}
                onChange={(e) => setFormData((prev) => ({ ...prev, intendedUse: e.target.value }))}
                placeholder="Ej: For retail clothing sale / For commercial resale"
                className="mt-1 block w-full rounded-lg border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 focus:outline-none bg-white"
              />
              <p className="text-[11px] text-gray-500 mt-1">El código que indica el uso previsto del producto para aduanas.</p>
            </div>

            {/* 11. Código medio (MID code) */}
            <div>
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Código medio (MID) <span className="text-gray-400 text-[11px] font-normal">(Opcional)</span>
              </label>
              <input
                type="text"
                name="midCode"
                value={formData.midCode || ""}
                onChange={(e) => setFormData((prev) => ({ ...prev, midCode: e.target.value }))}
                placeholder="Ej: ESMAD1234COR"
                className="mt-1 block w-full rounded-lg border-gray-300 border px-3 py-2 text-sm font-mono focus:border-gray-900 focus:outline-none bg-white"
              />
              <p className="text-[11px] text-gray-500 mt-1">Manufacturer Identification Code para aduanas de EE.UU.</p>
            </div>

            {/* 12. Identificador de producto del fabricante */}
            <div>
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Identificador Fabricante <span className="text-gray-400 text-[11px] font-normal">(Opcional)</span>
              </label>
              <div className="grid grid-cols-3 gap-1 mt-1">
                <select
                  name="manufacturerIdentifierType"
                  value={formData.manufacturerIdentifierType || "UPC"}
                  onChange={(e) => setFormData((prev) => ({ ...prev, manufacturerIdentifierType: e.target.value }))}
                  className="col-span-1 rounded-lg border-gray-300 border px-2 py-2 text-xs focus:border-gray-900 focus:outline-none bg-white font-medium"
                >
                  <option value="UPC">UPC</option>
                  <option value="EAN">EAN</option>
                  <option value="GTIN">GTIN</option>
                  <option value="MPN">MPN</option>
                  <option value="ASIN">ASIN</option>
                </select>
                <input
                  type="text"
                  name="manufacturerIdentifierValue"
                  value={formData.manufacturerIdentifierValue || ""}
                  onChange={(e) => setFormData((prev) => ({ ...prev, manufacturerIdentifierValue: e.target.value }))}
                  placeholder="Valor..."
                  className="col-span-2 rounded-lg border-gray-300 border px-3 py-2 text-sm font-mono focus:border-gray-900 focus:outline-none bg-white"
                />
              </div>
              <p className="text-[11px] text-gray-500 mt-1">Tipo y valor del identificador asignado por el fabricante.</p>
            </div>
          </div>

          {/* 13 y 14. Casillas de Normativas Especiales (EUDR y CPSC) */}
          <div className="pt-3 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="p-3 rounded-xl border border-gray-200 bg-gray-50/70 hover:bg-white flex items-start gap-3 cursor-pointer transition">
              <input
                type="checkbox"
                name="eudrSubject"
                checked={Boolean(formData.eudrSubject)}
                onChange={(e) => setFormData((prev) => ({ ...prev, eudrSubject: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
              />
              <div>
                <span className="text-xs font-bold text-gray-900 block">
                  Sujeto al Reglamento sobre deforestación de la UE (EUDR)
                </span>
                <span className="text-[11px] text-gray-500 block mt-0.5">
                  Marca si el producto o sus materias primas (madera, cuero, caucho) están regulados por la normativa europea EUDR.
                </span>
              </div>
            </label>

            <label className="p-3 rounded-xl border border-gray-200 bg-gray-50/70 hover:bg-white flex items-start gap-3 cursor-pointer transition">
              <input
                type="checkbox"
                name="cpscSubject"
                checked={Boolean(formData.cpscSubject)}
                onChange={(e) => setFormData((prev) => ({ ...prev, cpscSubject: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
              />
              <div>
                <span className="text-xs font-bold text-gray-900 block">
                  Sujeto a la Ley de Seguridad de Productos de Consumo (CPSC)
                </span>
                <span className="text-[11px] text-gray-500 block mt-0.5">
                  Marca si el producto está sujeto a las directrices de seguridad para consumidores de Estados Unidos.
                </span>
              </div>
            </label>
          </div>
        </div>
      </div>
    )}
  </div>

      {missingImportantFields.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1.5">
          <div className="font-bold flex items-center gap-1.5 text-amber-900">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Completa los aspectos importantes antes de poder guardar el producto:</span>
          </div>
          <ul className="list-disc list-inside text-amber-800 space-y-0.5 pl-1">
            {missingImportantFields.map((field) => (
              <li key={field}>{field}</li>
            ))}
          </ul>
        </div>
      )}

      <button
        disabled={isLoading || missingImportantFields.length > 0 || Boolean(conflictingSkuOwner)}
        type="submit"
        className="w-full md:w-auto px-8 py-3.5 sm:py-3 bg-gray-900 text-white rounded-xl sm:rounded-md text-sm sm:text-base font-bold hover:bg-black disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition"
      >
        {isLoading ? 'Guardando y sincronizando con Stripe...' : (isEditing ? 'Guardar Cambios' : 'Guardar Producto')}
      </button>
    </form>
  );
}
