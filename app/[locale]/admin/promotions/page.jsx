"use client";

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  subscribeFreeShippingConfig,
  saveFreeShippingConfig,
  subscribeFirstOrderDiscount,
  saveFirstOrderDiscountConfig,
  getAllPromotionsRealtime,
  getAdminPromotions,
  saveAdminPromotion,
  deleteAdminPromotion,
  togglePromotionActive,
  DEFAULT_FREE_SHIPPING_CONFIG,
  DEFAULT_FIRST_ORDER_DISCOUNT,
} from '@/services/promotions';
import toast from 'react-hot-toast';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import {
  Truck,
  Tag,
  Gift,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Copy,
  Trash2,
  Edit2,
  Sparkles,
  Save,
  RotateCcw,
  Sliders,
  DollarSign,
  Percent,
  Calendar,
  Layers,
  HelpCircle,
  Check,
  ShoppingBag,
  ArrowRight,
  RefreshCw,
  Clock,
  UserCheck,
  Mail,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

const PRESET_THRESHOLDS = [0, 30, 50, 75, 100, 120];

export default function AdminPromotionsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('coupons'); // 'coupons' | 'first_order'
  const [isLoading, setIsLoading] = useState(true);

  // 1. Configuración de Envío Gratuito
  const [shippingConfig, setShippingConfig] = useState(DEFAULT_FREE_SHIPPING_CONFIG);
  const [shippingForm, setShippingForm] = useState({
    enabled: false,
    minAmount: 0,
    title: '',
    description: '',
  });
  const [isSavingShipping, setIsSavingShipping] = useState(false);
  const [simulatorAmount, setSimulatorAmount] = useState(65);

  // 2. Configuración de Descuento de Primer Pedido
  const [firstOrderConfig, setFirstOrderConfig] = useState(DEFAULT_FIRST_ORDER_DISCOUNT);
  const [firstOrderForm, setFirstOrderForm] = useState({
    enabled: false,
    percentage: 0,
    code: '',
    title: '',
    description: '',
  });
  const [isSavingFirstOrder, setIsSavingFirstOrder] = useState(false);

  // 3. Cupones de Descuento
  const [coupons, setCoupons] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal de Cupón
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState(null);
  const [isSavingCoupon, setIsSavingCoupon] = useState(false);
  const [couponForm, setCouponForm] = useState({
    title: '',
    code: '',
    type: 'percentage', // 'percentage' | 'fixed_amount' | 'free_shipping'
    value: 10,
    minSpend: 0,
    startDate: '',
    expiryDate: '',
    firstOrderOnly: false,
    oncePerUser: false,
    customerEmail: '',
    usageLimit: '',
    description: '',
    active: true,
  });

  // Cargar cupones vivos validados desde Stripe API
  const loadCoupons = async () => {
    setIsLoading(true);
    try {
      const list = await getAdminPromotions(user);
      setCoupons(list || []);
    } catch (err) {
      console.warn('[AdminPromotions] Error cargando cupones de Stripe:', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadCoupons();
    }
  }, [user]);

  // Suscripciones en tiempo real
  useEffect(() => {
    setIsLoading(true);

    const unsubShipping = subscribeFreeShippingConfig((cfg) => {
      if (cfg) {
        setShippingConfig(cfg);
        setShippingForm({
          enabled: cfg.enabled === true,
          minAmount: typeof cfg.minAmount === 'number' ? cfg.minAmount : 0,
          title: cfg.title || '',
          description: cfg.description || '',
        });
      }
    });

    const unsubFirstOrder = subscribeFirstOrderDiscount((cfg) => {
      if (cfg) {
        setFirstOrderConfig(cfg);
        setFirstOrderForm({
          enabled: cfg.enabled === true,
          percentage: typeof cfg.percentage === 'number' ? cfg.percentage : 0,
          code: cfg.code || '',
          title: cfg.title || '',
          description: cfg.description || '',
        });
      }
    });

    const unsubCoupons = getAllPromotionsRealtime(() => {
      loadCoupons();
    }, (err) => {
      console.error('[AdminPromotions] Error cargando cupones:', err);
      setIsLoading(false);
    });

    return () => {
      if (typeof unsubShipping === 'function') unsubShipping();
      if (typeof unsubFirstOrder === 'function') unsubFirstOrder();
      if (typeof unsubCoupons === 'function') unsubCoupons();
    };
  }, []);

  // Guardar Envío Gratuito
  const handleSaveShipping = async (e) => {
    e?.preventDefault?.();
    setIsSavingShipping(true);
    try {
      const minAmount = Math.max(0, Number(shippingForm.minAmount || 0));
      await saveFreeShippingConfig({
        enabled: shippingForm.enabled,
        minAmount,
        minAmountCents: Math.round(minAmount * 100),
        title: shippingForm.title.trim() || 'Envío Gratuito',
        description: shippingForm.description.trim(),
      }, user);
      toast.success('¡Configuración de envío gratuito guardada y sincronizada en Firestore!');
    } catch (err) {
      console.error('Error guardando envío gratuito:', err);
      toast.error('Error al guardar la configuración de envío.');
    } finally {
      setIsSavingShipping(false);
    }
  };

  // Guardar Descuento de Primer Pedido
  const handleSaveFirstOrder = async (e) => {
    e?.preventDefault?.();
    setIsSavingFirstOrder(true);
    try {
      const code = firstOrderForm.code.trim().toUpperCase();
      const percentage = Math.min(100, Math.max(1, Number(firstOrderForm.percentage || 10)));
      await saveFirstOrderDiscountConfig({
        enabled: firstOrderForm.enabled,
        code: code || '',
        percentage,
        title: firstOrderForm.title.trim() || 'Descuento de Primer Pedido',
        description: firstOrderForm.description.trim(),
      }, user);
      toast.success('¡Descuento de primer pedido guardado con éxito!');
    } catch (err) {
      console.error('Error guardando primer pedido:', err);
      toast.error('Error al guardar el descuento de primer pedido.');
    } finally {
      setIsSavingFirstOrder(false);
    }
  };

  // Abrir Modal de Creación
  const handleOpenCreateModal = () => {
    setEditingCouponId(null);
    setCouponForm({
      title: '',
      code: '',
      type: 'percentage',
      value: 15,
      minSpend: 0,
      startDate: '',
      expiryDate: '',
      firstOrderOnly: false,
      oncePerUser: false,
      customerEmail: '',
      usageLimit: '',
      description: '',
      active: true,
    });
    setIsModalOpen(true);
  };

  // Abrir Modal de Edición
  const handleOpenEditModal = (coupon) => {
    setEditingCouponId(coupon.id);
    setCouponForm({
      title: coupon.title || '',
      code: coupon.code || coupon.id || '',
      type: coupon.type || (coupon.percentage ? 'percentage' : 'fixed_amount'),
      value: coupon.value || coupon.percentage || 0,
      minSpend: coupon.minSpend || (coupon.minSpendCents ? coupon.minSpendCents / 100 : 0),
      startDate: coupon.startDate ? coupon.startDate.split('T')[0] : '',
      expiryDate: coupon.expiryDate ? coupon.expiryDate.split('T')[0] : '',
      firstOrderOnly: Boolean(coupon.firstOrderOnly || coupon.isFirstOrderOnly),
      oncePerUser: Boolean(coupon.oncePerUser),
      customerEmail: coupon.customerEmail || '',
      usageLimit: coupon.usageLimit || '',
      description: coupon.description || '',
      active: coupon.active !== false,
    });
    setIsModalOpen(true);
  };

  // Generar Código Aleatorio
  const handleGenerateRandomCode = () => {
    const prefixes = ['PROMO', 'REBAJA', 'DESCUENTO', 'VIP', 'FLASH', 'CORUX'];
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const num = Math.floor(10 + Math.random() * 90);
    setCouponForm(prev => ({ ...prev, code: `${prefix}${num}` }));
  };

  // Guardar Cupón (Crear o Actualizar)
  const handleSaveCoupon = async (e) => {
    e?.preventDefault?.();
    const cleanCode = couponForm.code.trim().toUpperCase();
    if (!cleanCode) {
      toast.error('Introduce un código de cupón');
      return;
    }

    setIsSavingCoupon(true);
    try {
      const rawVal = String(couponForm.value).replace(',', '.');
      const numericVal = parseFloat(rawVal) || 0;
      const cleanValue = couponForm.type === 'percentage' 
        ? Math.min(100, Math.max(1, numericVal)) 
        : numericVal;

      const payload = {
        title: couponForm.title.trim(),
        code: cleanCode,
        type: couponForm.type,
        value: cleanValue,
        valueCents: couponForm.type === 'fixed_amount' ? Math.round(cleanValue * 100) : undefined,
        percentage: couponForm.type === 'percentage' ? cleanValue : undefined,
        minSpend: Number(String(couponForm.minSpend).replace(',', '.')) || 0,
        minSpendCents: Math.round((Number(String(couponForm.minSpend).replace(',', '.')) || 0) * 100),
        startDate: couponForm.startDate ? new Date(couponForm.startDate).toISOString() : null,
        expiryDate: couponForm.expiryDate ? new Date(couponForm.expiryDate).toISOString() : null,
        firstOrderOnly: Boolean(couponForm.firstOrderOnly),
        oncePerUser: Boolean(couponForm.oncePerUser),
        customerEmail: couponForm.customerEmail.trim().toLowerCase() || null,
        usageLimit: couponForm.usageLimit ? Number(couponForm.usageLimit) : null,
        description: couponForm.description.trim(),
        active: Boolean(couponForm.active),
      };

      await saveAdminPromotion(payload, editingCouponId, user);
      await loadCoupons();
      toast.success(editingCouponId ? `¡Cupón ${cleanCode} actualizado!` : `¡Cupón ${cleanCode} creado con éxito!`);
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error guardando cupón:', err);
      toast.error(err.message || 'Error al guardar el cupón.');
    } finally {
      setIsSavingCoupon(false);
    }
  };

  // Duplicar Cupón
  const handleDuplicateCoupon = async (coupon) => {
    try {
      const newCode = `${coupon.code || 'COUPON'}_COPIA`;
      const payload = {
        ...coupon,
        code: newCode,
        active: false,
        createdAt: new Date().toISOString(),
      };
      delete payload.id;
      await saveAdminPromotion(payload, null, user);
      await loadCoupons();
      toast.success(`Cupón duplicado como ${newCode} (inactivo).`);
    } catch (err) {
      toast.error('Error al duplicar el cupón');
    }
  };

  // Eliminar Cupón
  const handleDeleteCoupon = async (id, code) => {
    const ok = window.confirm(`¿Estás seguro de que deseas eliminar permanentemente el cupón ${code || id}?`);
    if (!ok) return;

    try {
      await deleteAdminPromotion(id, user);
      await loadCoupons();
      toast.success(`Cupón ${code || id} eliminado correctamente.`);
    } catch (err) {
      toast.error('Error al eliminar el cupón');
    }
  };

  // Alternar Activo Cupón
  const handleToggleCoupon = async (coupon) => {
    try {
      await togglePromotionActive(coupon.id, coupon.active, user);
      await loadCoupons();
      toast.success(`Cupón ${coupon.code || coupon.id} ${coupon.active ? 'desactivado' : 'activado'}`);
    } catch (err) {
      toast.error('Error al cambiar el estado del cupón');
    }
  };

  // Copiar código al portapapeles
  const handleCopyCode = (code) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      toast.success(`Código "${code}" copiado al portapapeles`);
    }
  };

  // Filtrado de cupones
  const filteredCoupons = useMemo(() => {
    return coupons.filter(item => {
      const matchesSearch = !searchQuery || 
        (item.code && item.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesType = typeFilter === 'all' || 
        (typeFilter === 'percentage' && (item.type === 'percentage' || (!item.type && item.percentage))) ||
        (typeFilter === 'fixed_amount' && (item.type === 'fixed_amount' || item.valueCents)) ||
        (typeFilter === 'free_shipping' && (item.type === 'free_shipping' || item.freeShipping));

      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'active' && item.active !== false) ||
        (statusFilter === 'inactive' && item.active === false);

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [coupons, searchQuery, typeFilter, statusFilter]);

  // Cálculos del Simulador de Carrito
  const simulatorThreshold = Number(shippingForm.minAmount || 0);
  const simulatorRemaining = Math.max(0, simulatorThreshold - simulatorAmount);
  const simulatorProgress = simulatorThreshold <= 0 
    ? 100 
    : Math.min(100, Math.round((simulatorAmount / simulatorThreshold) * 100));

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-12">
      {/* 1. Header con métricas de alta precisión */}
      <div className="liquid-glass-bezel">
      <div className="liquid-glass-panel rounded-[20px] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/60">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Promociones y Cupones
            </h1>
            <AdminInfoButton
              title="Integración Stripe Promociones"
              subtitle="Administra los cupones y descuentos sincronizados con Stripe."
              statusTone="ok"
              items={[
                { label: "Portal", value: "Stripe Oficial (En vivo)", tone: "ok" },
              ]}
              align="left"
              ariaLabel="Ver sincronización de promociones con Stripe"
            >
              <button
                onClick={loadCoupons}
                disabled={isLoading}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-purple-600 ${isLoading ? 'animate-spin' : ''}`} />
                Sincronizar Stripe
              </button>
            </AdminInfoButton>
          </div>

          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-950 text-white hover:bg-neutral-800 font-semibold text-xs rounded-md transition-colors cursor-pointer corux-tactile"
          >
            <Plus className="w-4 h-4" />
            Nuevo Cupón
          </button>
        </div>

        {/* Tarjetas resumen KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5">
          {/* KPI 1: Envío Gratis (Desactivado) */}
          {false && (
          <div 
            onClick={() => setActiveTab('shipping')}
            className={`p-4 rounded-xl border transition-all duration-200 cursor-pointer liquid-glass-interactive ${
              activeTab === 'shipping'
                ? 'bg-white/75 border-slate-900/25'
                : 'bg-white/40 border-black/[0.06] hover:bg-white/65'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-1">
              <span className="flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-slate-400" />
                Umbral Envío Gratis
              </span>
              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                shippingConfig.enabled === true ? 'text-emerald-700' : 'text-rose-600'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${shippingConfig.enabled === true ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                {shippingConfig.enabled === true ? 'Activo' : 'Desactivado'}
              </span>
            </div>
            <div className="text-xl font-black text-slate-900 mt-1">
              {!shippingConfig.enabled ? (
                'Desactivado'
              ) : shippingConfig.minAmount === 0 ? (
                'Gratis en Todo (0 €)'
              ) : (
                `${shippingConfig.minAmount.toFixed(2)} €`
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {!shippingConfig.enabled
                ? 'Se cobra tarifa fija estándar en todos los pedidos'
                : `Envío gratis a partir de ${shippingConfig.minAmount} €`}
            </p>
          </div>
          )}

          {/* KPI 2: Cupones Activos */}
          <div 
            onClick={() => setActiveTab('coupons')}
            className={`p-4 rounded-xl border transition-all duration-200 cursor-pointer liquid-glass-interactive ${
              activeTab === 'coupons'
                ? 'bg-white/75 border-slate-900/25'
                : 'bg-white/40 border-black/[0.06] hover:bg-white/65'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-1">
              <span className="flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-slate-400" />
                Cupones Activos
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-500">
                {coupons.filter(c => c.active !== false).length} / {coupons.length}
              </span>
            </div>
            <div className="text-xl font-black text-slate-900 mt-1">
              {coupons.filter(c => c.active !== false).length} Códigos
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Aplicables en carrito y pasarela de pago oficial
            </p>
          </div>

          {/* KPI 3: Descuento 1.er Pedido */}
          <div 
            onClick={() => setActiveTab('first_order')}
            className={`p-4 rounded-xl border transition-all duration-200 cursor-pointer liquid-glass-interactive ${
              activeTab === 'first_order'
                ? 'bg-white/75 border-slate-900/25'
                : 'bg-white/40 border-black/[0.06] hover:bg-white/65'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-1">
              <span className="flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-slate-400" />
                Descuento 1.er Pedido
              </span>
              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                firstOrderConfig.enabled === true ? 'text-emerald-700' : 'text-slate-400'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${firstOrderConfig.enabled === true ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                {firstOrderConfig.enabled === true ? 'Activo' : 'Desactivado'}
              </span>
            </div>
            <div className="text-xl font-black text-slate-900 mt-1 flex items-center gap-2">
              <span>{Number(firstOrderConfig.percentage ?? 0)}%</span>
              <code className="text-xs text-slate-600 font-mono font-semibold">
                {firstOrderConfig?.code || 'Sin código'}
              </code>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Validado automáticamente contra historial del cliente
            </p>
          </div>
        </div>
      </div>
      </div>

      {/* 2. Barra de pestañas sin cápsulas */}
      <div className="flex flex-wrap items-center gap-6 border-b border-black/[0.08] pb-0">
        {false && (
        <button
          onClick={() => setActiveTab('shipping')}
          className={`flex items-center gap-2 pb-2.5 border-b-2 text-xs md:text-sm transition-colors cursor-pointer ${
            activeTab === 'shipping'
              ? 'border-slate-950 text-slate-950 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Envío Gratuito (Variable)</span>
        </button>
        )}

        <button
          onClick={() => setActiveTab('coupons')}
          className={`flex items-center gap-2 pb-2.5 border-b-2 text-xs md:text-sm transition-colors cursor-pointer ${
            activeTab === 'coupons'
              ? 'border-slate-950 text-slate-950 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span>Cupones y Descuentos</span>
          <span className="text-[11px] font-mono opacity-70">
            ({coupons.length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab('first_order')}
          className={`flex items-center gap-2 pb-2.5 border-b-2 text-xs md:text-sm transition-colors cursor-pointer ${
            activeTab === 'first_order'
              ? 'border-slate-950 text-slate-950 font-bold'
              : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
          }`}
        >
          <Gift className="w-4 h-4" />
          <span>Primer Pedido</span>
        </button>
      </div>

      {/* 3. Contenido de las pestañas */}
      <div className="liquid-glass-bezel">
      <div className="liquid-glass-panel rounded-[20px] p-5 md:p-8">

        {/* =========================================================================
            TAB 1: ENVÍO GRATUITO (VARIABLE EDITABLE)
        ========================================================================= */}
        {activeTab === 'shipping' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Formulario de Configuración (7 cols) */}
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Truck className="w-5 h-5 text-blue-600" />
                      Configuración del Umbral de Envío Gratuito
                    </h2>
                    {/* Toggle Activar/Desactivar */}
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shippingForm.enabled}
                        onChange={(e) => setShippingForm(prev => ({ ...prev, enabled: e.target.checked }))}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      <span className="ml-2.5 text-xs font-semibold text-gray-700">
                        {shippingForm.enabled ? 'Habilitado' : 'Deshabilitado'}
                      </span>
                    </label>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Define la cantidad mínima en euros que el carrito de un cliente debe alcanzar para optar al envío 100% gratuito. Se propaga al Carrito y Checkout al instante.
                  </p>
                </div>

                <form onSubmit={handleSaveShipping} className="space-y-5">
                  {/* Campo Numérico del Umbral */}
                  <div className="p-5 rounded-2xl bg-gray-50/70 border border-gray-200 space-y-4">
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                      Importe Mínimo de Compra para Envío Gratis
                    </label>

                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={shippingForm.minAmount}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setShippingForm(prev => ({ ...prev, minAmount: isNaN(val) ? '' : Math.max(0, val) }));
                        }}
                        disabled={!shippingForm.enabled}
                        className="w-full text-3xl font-extrabold tracking-tight px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 disabled:bg-gray-100"
                        placeholder="100.00"
                      />
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-gray-400 pointer-events-none">
                        €
                      </div>
                    </div>

                    {/* Presets rápidos */}
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] font-semibold text-gray-500">
                        Accesos rápidos populares:
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {PRESET_THRESHOLDS.map(preset => (
                          <button
                            key={preset}
                            type="button"
                            disabled={!shippingForm.enabled}
                            onClick={() => setShippingForm(prev => ({ ...prev, minAmount: preset }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              shippingForm.minAmount === preset
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-50'
                            }`}
                          >
                            {preset === 0 ? '🎉 Gratis en Todo (0 €)' : `${preset} €`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Textos Informativos */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                        Título de la Promoción
                      </label>
                      <input
                        type="text"
                        value={shippingForm.title}
                        onChange={(e) => setShippingForm(prev => ({ ...prev, title: e.target.value }))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500"
                        placeholder="Envío Gratuito"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                        Descripción o Nota Interna
                      </label>
                      <textarea
                        rows={2}
                        value={shippingForm.description}
                        onChange={(e) => setShippingForm(prev => ({ ...prev, description: e.target.value }))}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500"
                        placeholder="Ej: Campaña de fidelización para incentivar pedidos de ticket medio alto."
                      />
                    </div>
                  </div>

                  {/* Botón de Guardado */}
                  <div className="pt-2 flex items-center justify-between">
                    <span className="text-xs text-gray-400 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      Guarda directo en <code className="bg-gray-100 px-1 py-0.5 rounded text-[10px]">promotions/shipping_free</code>
                    </span>

                    <button
                      type="submit"
                      disabled={isSavingShipping}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isSavingShipping ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Guardando...
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          Guardar Cambios
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              {/* Simulador Interactivo en Vivo (5 cols) */}
              <div className="lg:col-span-5 bg-gradient-to-b from-gray-50 to-white rounded-2xl border border-gray-200 p-5 space-y-5">
                <div className="flex items-center justify-between border-b border-gray-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Simulador en Vivo para el Cliente
                    </h3>
                    <p className="text-[11px] text-gray-500">
                      Así reacciona la barra del Carrito y Checkout al importe configurado.
                    </p>
                  </div>
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">
                    Previsualización
                  </span>
                </div>

                {/* Controles de la simulación */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-gray-700">
                    <span>Importe de prueba en la cesta:</span>
                    <span className="text-blue-600 font-bold">{simulatorAmount.toFixed(2)} €</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={Math.max(150, simulatorThreshold * 1.5 || 150)}
                    step="5"
                    value={simulatorAmount}
                    onChange={(e) => setSimulatorAmount(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <span className="text-[10px] text-gray-400">Pruebas rápidas:</span>
                    {[20, 50, 80, 110, 150].map(val => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSimulatorAmount(val)}
                        className={`text-[10px] px-2 py-0.5 rounded font-medium border cursor-pointer ${
                          simulatorAmount === val
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        {val} €
                      </button>
                    ))}
                  </div>
                </div>

                {/* Réplica visual de la tarjeta de envío de CartDrawer */}
                <div className="p-4 rounded-xl border border-gray-200 bg-white shadow-xs space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4 text-gray-500" />
                      Cesta de Compra
                    </span>
                    <span className="text-[11px] font-mono text-gray-500">
                      Subtotal: {simulatorAmount.toFixed(2)} €
                    </span>
                  </div>

                  {/* Barra de progreso */}
                  {shippingForm.enabled ? (
                    <div className="space-y-2">
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                          style={{ width: `${simulatorProgress}%` }}
                        />
                      </div>
                      <div className="text-xs">
                        {simulatorRemaining <= 0 || simulatorThreshold === 0 ? (
                          <div className="flex items-center gap-1.5 text-emerald-700 font-bold bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                            <span>🎉</span>
                            <span>¡Enhorabuena! Tienes <strong>envío gratuito</strong> garantizado.</span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-gray-600 bg-gray-50 p-2 rounded-lg border border-gray-100">
                            <span>
                              Te faltan <strong className="text-gray-900">{simulatorRemaining.toFixed(2)} €</strong> para envío gratis
                            </span>
                            <span className="text-[11px] font-bold text-gray-400">
                              {simulatorProgress}%
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-gray-500 bg-gray-50 p-2.5 rounded-lg border border-gray-200 text-center">
                      Envío gratuito desactivado. Se aplica tarifa estándar.
                    </div>
                  )}
                </div>

                {/* Explicación de impacto */}
                <div className="text-[11px] text-gray-500 bg-blue-50/50 p-3 rounded-xl border border-blue-100 space-y-1">
                  <p className="font-bold text-blue-900 flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" /> ¿Dónde se refleja esta variable?
                  </p>
                  <ul className="list-disc list-inside space-y-0.5 text-blue-800">
                    <li>Barra de progreso animada en el carrito lateral (<code>CartDrawer</code>).</li>
                    <li>Cálculo oficial de tarifas en el <code>Checkout</code>.</li>
                    <li>Cálculo de checkout en Stripe y servicios de InPost y entrega a domicilio.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: CUPONES Y CÓDIGOS DE DESCUENTO
        ========================================================================= */}
        {activeTab === 'coupons' && (
          <div className="space-y-6">
            {/* Barra de herramientas / Búsqueda y Filtros */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-gray-50/80 p-3 rounded-xl border border-gray-200">
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <div className="relative w-full">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar código o descripción..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Filtro por Tipo */}
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="text-xs bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 font-medium"
                >
                  <option value="all">Todos los Tipos</option>
                  <option value="percentage">Porcentaje (%)</option>
                  <option value="fixed_amount">Importe Fijo (€)</option>
                  <option value="free_shipping">Envío Gratuito</option>
                </select>

                {/* Filtro por Estado */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-xs bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 font-medium"
                >
                  <option value="all">Todos los Estados</option>
                  <option value="active">Solo Activos</option>
                  <option value="inactive">Solo Inactivos</option>
                </select>

                {/* Botón Crear */}
                <button
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Crear Cupón
                </button>
              </div>
            </div>

            {/* Listado de Cupones */}
            {isLoading ? (
              <div className="text-center py-12 text-sm text-gray-500">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-purple-600 mb-2" />
                Cargando promociones de Firestore...
              </div>
            ) : filteredCoupons.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50/50">
                <Tag className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-gray-800">No se encontraron cupones</h3>
                <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                  {searchQuery || typeFilter !== 'all' || statusFilter !== 'all'
                    ? 'No hay resultados que coincidan con los filtros seleccionados.'
                    : 'Aún no has creado ningún código promocional. Pulsa en "Crear Cupón" para comenzar.'}
                </p>
                <button
                  onClick={handleOpenCreateModal}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-purple-600 text-white text-xs font-bold rounded-xl hover:bg-purple-700 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Crear mi primer cupón
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCoupons.map((coupon) => {
                  const isPct = coupon.type === 'percentage' || (!coupon.type && coupon.percentage);
                  const isFixed = coupon.type === 'fixed_amount';
                  const isFree = coupon.type === 'free_shipping';
                  const isScheduled = coupon.startDate && new Date(coupon.startDate).getTime() > Date.now();

                  return (
                    <div
                      key={coupon.id}
                      className={`relative flex flex-col justify-between p-4 rounded-xl border transition-all ${
                        coupon.active !== false
                          ? 'bg-white border-gray-200 shadow-xs hover:border-purple-300'
                          : 'bg-gray-50/70 border-gray-200 opacity-60'
                      }`}
                    >
                      <div>
                        {/* Cabecera de la tarjeta */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-black text-sm bg-gray-100 text-gray-900 px-2 py-0.5 rounded border border-gray-200">
                              {coupon.code || coupon.id}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCode(coupon.code || coupon.id)}
                              title="Copiar código"
                              className="text-gray-400 hover:text-gray-700 cursor-pointer p-1"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {coupon.stripePromotionCodeId && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                                title={`Sincronizado con Stripe (ID: ${coupon.stripePromotionCodeId})`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                                Stripe
                              </span>
                            )}
                            {isScheduled && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
                                title="Promoción programada para fecha futura"
                              >
                                <Clock className="w-3 h-3 text-amber-500" />
                                Programado
                              </span>
                            )}
                          </div>

                          {/* Toggle Activo inline */}
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={coupon.active !== false}
                              onChange={() => handleToggleCoupon(coupon)}
                              className="sr-only peer"
                            />
                            <div className="w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-600"></div>
                          </label>
                        </div>

                        {/* Título de campaña si existe */}
                        {coupon.title && (
                          <div className="text-xs font-semibold text-gray-800 mb-1 line-clamp-1">
                            {coupon.title}
                          </div>
                        )}

                        {/* Valor del descuento */}
                        <div className="flex items-baseline gap-2 mb-2">
                          <span className="text-xl font-black text-purple-700">
                            {isPct && `-${Number(coupon.value || coupon.percentage || 0)}%`}
                            {isFixed && `-${coupon.value || ((coupon.valueCents || 0) / 100)} €`}
                            {isFree && 'Envío Gratis'}
                          </span>
                          <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                            {isPct ? 'Descuento %' : isFixed ? 'Descuento Fijo' : 'Transporte'}
                          </span>
                        </div>

                        {/* Descripción si existe */}
                        {coupon.description && (
                          <p className="text-xs text-gray-600 mb-3 line-clamp-2">
                            {coupon.description}
                          </p>
                        )}

                        {/* Condiciones / Restricciones */}
                        <div className="space-y-1 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
                          {coupon.minSpend > 0 && (
                            <div className="flex items-center gap-1">
                              <span className="text-gray-400">·</span>
                              <span>Gasto mín.: <strong>{coupon.minSpend} €</strong></span>
                            </div>
                          )}
                          {coupon.firstOrderOnly && (
                            <div className="flex items-center gap-1 text-amber-700 font-semibold">
                              <span className="text-amber-500">·</span>
                              <span>Exclusivo 1.er pedido</span>
                            </div>
                          )}
                          {coupon.oncePerUser && (
                            <div className="flex items-center gap-1 text-purple-700 font-semibold">
                              <UserCheck className="w-3 h-3 text-purple-600" />
                              <span>1 uso por cliente</span>
                            </div>
                          )}
                          {coupon.customerEmail && (
                            <div className="flex items-center gap-1 text-blue-700">
                              <Mail className="w-3 h-3 text-blue-600" />
                              <span className="truncate max-w-[200px]" title={coupon.customerEmail}>
                                {coupon.customerEmail}
                              </span>
                            </div>
                          )}
                          {coupon.startDate && (
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-gray-400" />
                              <span>Inicio: {new Date(coupon.startDate).toLocaleDateString()}</span>
                            </div>
                          )}
                          {coupon.expiryDate && (
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-gray-400" />
                              <span>Expira: {new Date(coupon.expiryDate).toLocaleDateString()}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-gray-500">
                            <Clock className="w-3 h-3 text-gray-400" />
                            <span>
                              Usos: <strong>{coupon.usageCount || 0}</strong>
                              {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ' (Ilimitado)'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Botones de acción al pie */}
                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => handleDuplicateCoupon(coupon)}
                          className="text-[11px] text-gray-500 hover:text-gray-800 font-semibold cursor-pointer"
                        >
                          Duplicar
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(coupon)}
                            className="p-1.5 text-gray-500 hover:text-purple-600 rounded-md hover:bg-purple-50 transition-colors cursor-pointer"
                            title="Editar cupón"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(coupon.id, coupon.code)}
                            className="p-1.5 text-gray-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Eliminar cupón"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 3: DESCUENTO DE PRIMER PEDIDO (BIENVENIDA)
        ========================================================================= */}
        {activeTab === 'first_order' && (
          <div className="max-w-3xl space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Gift className="w-5 h-5 text-amber-600" />
                  Descuento de Primer Pedido (Club de Nuevos Clientes)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Recompensa a nuevos compradores de forma automática en su primera compra verificada.
                </p>
              </div>

              {/* Switch Activar */}
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={firstOrderForm.enabled}
                  onChange={(e) => setFirstOrderForm(prev => ({ ...prev, enabled: e.target.checked }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                <span className="ml-2.5 text-xs font-semibold text-gray-700">
                  {firstOrderForm.enabled ? 'Activo' : 'Desactivado'}
                </span>
              </label>
            </div>

            <form onSubmit={handleSaveFirstOrder} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Código */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Código Promocional
                  </label>
                  <input
                    type="text"
                    value={firstOrderForm.code}
                    onChange={(e) => setFirstOrderForm(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500 uppercase"
                    placeholder="Ej: BIENVENIDA10"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">El código que los clientes teclean o ven sugerido.</p>
                </div>

                {/* Porcentaje */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Porcentaje de Descuento (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      max="100"
                      step="any"
                      value={firstOrderForm.percentage}
                      onChange={(e) => setFirstOrderForm(prev => ({ ...prev, percentage: e.target.value === '' ? '' : Number(e.target.value) }))}
                      className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500"
                      placeholder="10"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">%</span>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">Porcentaje aplicado sobre el subtotal de artículos.</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Título Visible
                </label>
                <input
                  type="text"
                  value={firstOrderForm.title}
                  onChange={(e) => setFirstOrderForm(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500"
                  placeholder="Descuento de Primer Pedido"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Descripción o Condiciones
                </label>
                <textarea
                  rows={2}
                  value={firstOrderForm.description}
                  onChange={(e) => setFirstOrderForm(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-amber-500"
                  placeholder="Descuento exclusivo para nuevos clientes en su primer pedido."
                />
              </div>

              {/* Botón de Guardado */}
              <div className="pt-2 flex items-center justify-between">
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  Persistencia en Firestore: <code className="bg-gray-100 px-1 py-0.5 rounded text-[10px]">promotions/first_order_discount</code>
                </span>

                <button
                  type="submit"
                  disabled={isSavingFirstOrder}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingFirstOrder ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Guardar Primer Pedido
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

      </div>
      </div>

      {/* =========================================================================
          MODAL: CREAR / EDITAR CUPÓN
      ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-md">
          <div className="liquid-glass-bezel max-w-lg w-full animate-in fade-in zoom-in-95 duration-150">
          <div className="liquid-glass-panel rounded-[20px] max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/60 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {editingCouponId ? 'Editar Cupón de Descuento' : 'Crear Nuevo Cupón de Descuento'}
                </h3>
                <p className="text-xs text-gray-500">
                  Configura las reglas comerciales y condiciones del código.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="space-y-4">
              {/* Título / Campaña */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Nombre de Campaña / Título Descriptivo (Opcional)
                </label>
                <input
                  type="text"
                  value={couponForm.title}
                  onChange={(e) => setCouponForm(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                  placeholder="Ej: Rebajas de Primavera, Descuento VIP..."
                />
              </div>

              {/* Código + Generar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Código del Cupón *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateRandomCode}
                    className="text-[11px] text-purple-600 hover:text-purple-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    Generar aleatorio
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={couponForm.code}
                  onChange={(e) => setCouponForm(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                  className="w-full px-3 py-2 text-sm font-mono font-black uppercase rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                  placeholder="VERANO20"
                />
              </div>

              {/* Tipo de Descuento */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Tipo de Descuento
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setCouponForm(prev => ({ ...prev, type: 'percentage' }))}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      couponForm.type === 'percentage'
                        ? 'border-purple-600 bg-purple-50 text-purple-900 font-bold'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Percent className="w-4 h-4 mx-auto mb-1 text-purple-600" />
                    <span className="text-xs block">Porcentaje %</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCouponForm(prev => ({ ...prev, type: 'fixed_amount' }))}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      couponForm.type === 'fixed_amount'
                        ? 'border-purple-600 bg-purple-50 text-purple-900 font-bold'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <DollarSign className="w-4 h-4 mx-auto mb-1 text-purple-600" />
                    <span className="text-xs block">Importe Fijo €</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCouponForm(prev => ({ ...prev, type: 'free_shipping' }))}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      couponForm.type === 'free_shipping'
                        ? 'border-purple-600 bg-purple-50 text-purple-900 font-bold'
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Truck className="w-4 h-4 mx-auto mb-1 text-purple-600" />
                    <span className="text-xs block">Envío Gratis</span>
                  </button>
                </div>
              </div>

              {/* Valor del descuento (si no es envío gratis) */}
              {couponForm.type !== 'free_shipping' && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    {couponForm.type === 'percentage' ? 'Porcentaje de Descuento (%)' : 'Importe a Descontar (€)'}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="any"
                      min={couponForm.type === 'percentage' ? '1' : '0.01'}
                      max={couponForm.type === 'percentage' ? '100' : undefined}
                      required
                      value={couponForm.value}
                      onChange={(e) => setCouponForm(prev => ({ ...prev, value: e.target.value }))}
                      className="w-full px-3 py-2 text-sm font-bold rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                      placeholder={couponForm.type === 'percentage' ? '10' : '10.00'}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">
                      {couponForm.type === 'percentage' ? '%' : '€'}
                    </span>
                  </div>
                </div>
              )}

              {/* Gasto Mínimo y Límite de Usos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Gasto Mínimo (€)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={couponForm.minSpend}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, minSpend: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                    placeholder="0 = Sin mínimo"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Límite Total de Usos
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={couponForm.usageLimit}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, usageLimit: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                    placeholder="Vacío = Ilimitado"
                  />
                </div>
              </div>

              {/* Fechas: Inicio (Programación) y Fin (Caducidad) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Fecha de Inicio (Opcional)
                  </label>
                  <input
                    type="date"
                    value={couponForm.startDate}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, startDate: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Fecha de Caducidad (Opcional)
                  </label>
                  <input
                    type="date"
                    value={couponForm.expiryDate}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, expiryDate: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Restricción por Email de Cliente Específico */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Restringir a Cliente Específico (Email, Opcional)
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={couponForm.customerEmail}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, customerEmail: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500 pl-8"
                    placeholder="cliente@ejemplo.com (Dejar vacío para cualquier cliente)"
                  />
                  <Mail className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Checkboxes de configuración */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={couponForm.firstOrderOnly}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, firstOrderOnly: e.target.checked }))}
                    className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span className="font-medium">Exclusivo para el primer pedido del cliente (#1)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={couponForm.oncePerUser}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, oncePerUser: e.target.checked }))}
                    className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span className="font-medium">Limitar a 1 solo uso por cliente (email/cuenta)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={couponForm.active}
                    onChange={(e) => setCouponForm(prev => ({ ...prev, active: e.target.checked }))}
                    className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span className="font-medium">Activar cupón inmediatamente</span>
                </label>
              </div>

              {/* Cuadro resumen de sincronización Stripe + Firebase */}
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-gray-800">
                  <span className="flex items-center gap-1.5 text-purple-700">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Sincronización Stripe API + Firestore
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    Idempotente JIT
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-gray-200/60">
                  <div>
                    <span className="text-gray-400 block">Stripe Object:</span>
                    <strong className="text-gray-700">
                      Coupon ({couponForm.type === 'percentage' ? `${couponForm.value || 0}%` : couponForm.type === 'fixed_amount' ? `${couponForm.value || 0} €` : 'Envío Gratis'})
                    </strong>
                  </div>
                  <div>
                    <span className="text-gray-400 block">Restricciones Stripe:</span>
                    <strong className="text-gray-700">
                      {couponForm.firstOrderOnly ? 'first_time_transaction' : 'global'}
                      {couponForm.minSpend > 0 ? ` + mín. ${couponForm.minSpend}€` : ''}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Descripción */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Descripción / Nota Interna
                </label>
                <textarea
                  rows={2}
                  value={couponForm.description}
                  onChange={(e) => setCouponForm(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-purple-500"
                  placeholder="Ej: Cupón enviado en newsletter o campaña promocional."
                />
              </div>

              {/* Botones del Modal */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-100">
                <span className="text-[11px] text-gray-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Sincronización en vivo: Stripe API + Firestore
                </span>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-gray-600 hover:text-gray-900 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingCoupon}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSavingCoupon ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        Guardar Cupón
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
