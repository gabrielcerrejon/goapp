"use client";

import { useAuth } from '@/contexts/AuthContext';
import useCart from "@/hooks/useCart";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useI18n } from "@/hooks/useI18n";
import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { getUserOrderCount } from '@/services/orders';
import {
  subscribeFirstOrderDiscount,
  DEFAULT_FIRST_ORDER_DISCOUNT,
  subscribeFreeShippingConfig,
  getCachedFreeShippingConfig,
  validateCoupon,
} from '@/services/promotions';
import PickupPointSelector from '@/components/storefront/PickupPointSelector';
import AddressSelector from '@/components/checkout/AddressSelector';
import PaymentMethodSelector from '@/components/checkout/PaymentMethodSelector';
import { SHIPPING_RATES, getAvailableShippingMethods, SENDCLOUD_HOME_SHIPPING_OPTIONS, SENDCLOUD_PICKUP_SHIPPING_OPTIONS } from '@/services/shipping';
import { calculatePaymentProcessingFee, getPaymentProcessingFeeLabel } from '@/lib/utils/orderPricing';
import useStoreConfig from '@/hooks/useStoreConfig';
import { getReturnsPolicy } from '@/lib/settings/returnsPolicy';

function CorreosCarrierLogo({ className = "h-10 w-20" }) {
  return (
    <div className={`inline-flex items-center justify-center rounded-lg bg-[#F7C701] border border-amber-400/60 overflow-hidden shadow-2xs shrink-0 p-0.5 ${className}`}>
      <img
        src="/images/carriers/correos-logo.png"
        alt="Correos"
        className="h-full w-full object-contain"
      />
    </div>
  );
}

function CorreosTraditionalLogo({ className = "h-10 w-20" }) {
  return <CorreosCarrierLogo className={className} />;
}

function CorreosExpressLogo({ className = "h-10 w-20" }) {
  return <CorreosCarrierLogo className={className} />;
}

function InPostCarrierLogo({ className = "h-10 w-20" }) {
  return (
    <div className={`inline-flex items-center justify-center rounded-lg bg-white border border-neutral-200 shadow-2xs overflow-hidden shrink-0 p-1 ${className}`}>
      <img
        src="/images/carriers/inpost-logo.png"
        alt="InPost"
        className="h-full w-full object-contain"
      />
    </div>
  );
}

export default function CheckoutPage() {
  const storeConfig = useStoreConfig();
  const returnsPolicy = getReturnsPolicy(storeConfig);
  const withdrawalDays = returnsPolicy.withdrawalDays || 14;
  const returnCostPolicy = returnsPolicy.returnCostPolicy || 'customer';
  const { formatCurrency } = useCurrency();
  const { t, translate, locale } = useI18n('Checkout');
  const { user, isLoading: authLoading } = useAuth();
  const { 
    items: cartItems, 
    selectedItems, 
    unselectedItems, 
    selectedItemCount, 
    selectedSubtotal, 
    removePurchased, 
    clear, 
    isLoading: isCartLoading, 
    hasUnavailableItems 
  } = useCart();
  const router = useRouter();

  // Refleja si hay un pago en curso (desde el botón de pagar hasta la confirmación final).
  // Mientras sea true, ninguna redirección automática (login/carrito) ni pantalla intermedia
  // (cesta vacía, etc.) puede reemplazar la pantalla de carga.
  const paymentInFlightRef = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') return;
    if (paymentInFlightRef.current) return;
    if (!authLoading && !user) {
      toast('Debes iniciar sesión para finalizar tu compra', { icon: '🔒' });
      router.push(`/${locale}/login?redirect=checkout`);
    }
  }, [user, authLoading, router, locale]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [successOrder, setSuccessOrder] = useState(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const stripeSubmitRef = useRef(null);
  const [isStripeDirectComplete, setIsStripeDirectComplete] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [isPaymentSubmitting, setIsPaymentSubmitting] = useState(false);
  const searchParams = useSearchParams();
  const customOrderId = searchParams?.get('customOrderId') || null;
  const [customOrder, setCustomOrder] = useState(null);
  const [isLoadingCustomOrder, setIsLoadingCustomOrder] = useState(!!customOrderId);
  const [customOrderError, setCustomOrderError] = useState(null);

  useEffect(() => {
    if (!customOrderId) return;
    let isMounted = true;
    setIsLoadingCustomOrder(true);
    setCustomOrderError(null);

    async function fetchCustomOrder() {
      try {
        const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
        const res = await fetch(`/api/custom-orders/${encodeURIComponent(customOrderId)}`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'No se pudo cargar el encargo.');
        }
        if (isMounted) {
          setCustomOrder(data.customOrder);
        }
      } catch (err) {
        if (isMounted) {
          setCustomOrderError(err.message || 'Error al cargar el encargo.');
        }
      } finally {
        if (isMounted) {
          setIsLoadingCustomOrder(false);
        }
      }
    }

    fetchCustomOrder();
    return () => {
      isMounted = false;
    };
  }, [customOrderId, user]);
  const paymentInFlight = isProcessing || isPaymentSubmitting;
  paymentInFlightRef.current = paymentInFlight;

  // Si el usuario vuelve atrás desde la pasarela externa (bfcache), liberar el estado de carga
  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) {
        isSubmittingPaymentRef.current = false;
        setIsProcessing(false);
        setIsPaymentSubmitting(false);
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);
  
  // Shipping method & pickup point state
  const [shippingMethod, setShippingMethod] = useState("correos:standard");
  const [availableShippingMethods, setAvailableShippingMethods] = useState([]);
  const [isLoadingShippingMethods, setIsLoadingShippingMethods] = useState(false);
  const [selectedPickupPoint, setSelectedPickupPoint] = useState(null);
  const [expandedDetails, setExpandedDetails] = useState({
    home: false,
    inpost: false,
  });

  const toggleShippingDetails = (key, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setExpandedDetails((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState("stripe_direct");
  const isSubmittingPaymentRef = useRef(false);

  // Factura oficial para empresa o autónomo (Opcional - solo si se solicita)
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [invoiceTaxId, setInvoiceTaxId] = useState('');
  const [invoiceLegalName, setInvoiceLegalName] = useState('');
  const [sameBillingAddress, setSameBillingAddress] = useState(true);
  const [customBillingAddress, setCustomBillingAddress] = useState({
    street: '',
    city: '',
    postalCode: '',
    province: '',
    country: 'España'
  });

  // Estados de cupón y numeración de pedidos
  const [firstOrderConfig, setFirstOrderConfig] = useState(DEFAULT_FIRST_ORDER_DISCOUNT);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [userOrderCount, setUserOrderCount] = useState(null);
  const [isOrderCountLoading, setIsOrderCountLoading] = useState(true);

  // Cargar historial de pedidos para saber qué número de pedido es este
  useEffect(() => {
    let isMounted = true;
    if (user?.uid) {
      setIsOrderCountLoading(true);
      getUserOrderCount(user).then(count => {
        if (isMounted) {
          setUserOrderCount(typeof count === 'number' ? count : 0);
          setIsOrderCountLoading(false);
        }
      }).catch(() => {
        if (isMounted) {
          setUserOrderCount(0);
          setIsOrderCountLoading(false);
        }
      });
    } else if (user === null) {
      setUserOrderCount(0);
      setIsOrderCountLoading(false);
    }
    return () => { isMounted = false; };
  }, [user]);

  // Suscribirse en tiempo real a la configuración de descuento de primer pedido
  useEffect(() => {
    const unsub = subscribeFirstOrderDiscount(cfg => {
      if (cfg) setFirstOrderConfig(cfg);
    });
    return () => unsub();
  }, []);

  // Suscribirse en tiempo real a la configuración de envío gratuito
  const [freeShippingConfig, setFreeShippingConfig] = useState(getCachedFreeShippingConfig());
  useEffect(() => {
    const unsub = subscribeFreeShippingConfig(cfg => {
      if (cfg) setFreeShippingConfig(cfg);
    });
    return () => unsub();
  }, []);

  // Consulta dinámica en tiempo real de métodos de envío disponibles desde Sendcloud API
  useEffect(() => {
    let isMounted = true;
    const loadSendcloudMethods = async () => {
      const cleanZip = String(selectedAddress?.postalCode || '').trim();
      if (!cleanZip) return;

      setIsLoadingShippingMethods(true);
      try {
        const methods = await getAvailableShippingMethods({
          postalCode: cleanZip,
          country: selectedAddress?.country || "ES",
        });
        if (isMounted && Array.isArray(methods) && methods.length > 0) {
          setAvailableShippingMethods(methods);
        }
      } catch (err) {
        console.warn("[Checkout] Error cargando métodos dinámicos de Sendcloud:", err);
      } finally {
        if (isMounted) setIsLoadingShippingMethods(false);
      }
    };
    loadSendcloudMethods();
    return () => {
      isMounted = false;
    };
  }, [selectedAddress?.postalCode, selectedAddress?.country]);

  // Número que tendrá el pedido actual
  const nextOrderNumber = (userOrderCount ?? 0) + 1;

  // Asegurar aislamiento total: resetear selecciones cuando cambie de usuario
  useEffect(() => {
    setSelectedAddressId(null);
    setSelectedAddress(null);
    setSelectedPaymentMethodId(null);
    setAppliedCoupon(null);
    setCouponInput('');
    setWantsInvoice(false);
    setInvoiceTaxId('');
    setInvoiceLegalName('');
    setSameBillingAddress(true);
  }, [user?.uid]);

  // Si el usuario ya tiene pedidos anteriores (pedido #2 en adelante), anular cupón si era exclusivo para primer pedido
  useEffect(() => {
    if (!isOrderCountLoading && userOrderCount !== null && userOrderCount > 0) {
      if (appliedCoupon?.isFirstOrderOnly || appliedCoupon?.firstOrderOnly) {
        setAppliedCoupon(null);
        setCouponInput('');
        toast.error('El cupón aplicado es exclusivo para el primer pedido.');
      }
    }
  }, [isOrderCountLoading, userOrderCount, appliedCoupon]);

  const isFirstOrder = !isOrderCountLoading && userOrderCount === 0;

  const customOrderItem = customOrder ? {
    id: customOrder.id,
    variantId: `custom_${customOrder.id}`,
    productId: customOrder.productId || 'custom_tailored',
    name: customOrder.productTitle ? `[Encargo] ${customOrder.productTitle}` : 'Prenda por encargo',
    price: Math.round(Number(customOrder.quoteAmount || customOrder.productPrice || 0) * 100),
    quantity: 1,
    image: customOrder.productImage || null,
    size: customOrder.size || null,
    color: customOrder.color || null,
    isCustomOrder: true,
    customOrderId: customOrder.id,
    isAvailable: true,
    selectedForCheckout: true,
  } : null;

  // Usar estrictamente los artículos seleccionados para comprar (respetando selectedForCheckout o encargo)
  const liveItemsToBuy = customOrderId
    ? (customOrderItem ? [customOrderItem] : [])
    : ((selectedItems && selectedItems.length > 0)
        ? selectedItems
        : (cartItems || []).filter(item => item.isAvailable !== false && item.selectedForCheckout !== false));

  // Congelar los artículos durante el pago: si el servidor vacía/reserva la cesta al confirmar,
  // la página no debe mostrar "cesta vacía" ni redirigir; solo la pantalla de carga.
  const frozenItemsRef = useRef(null);
  if (paymentInFlight) {
    if (!frozenItemsRef.current && liveItemsToBuy.length > 0) frozenItemsRef.current = liveItemsToBuy;
  } else {
    frozenItemsRef.current = null;
  }
  const itemsToBuy = paymentInFlight && frozenItemsRef.current ? frozenItemsRef.current : liveItemsToBuy;

  const subtotal = itemsToBuy.reduce(
    (acc, item) => acc + (Number(item.price || 0) * (Number(item.quantity) || 1)),
    0
  );

  // Si cambia el subtotal de la cesta y deja de cumplir el gasto mínimo del cupón aplicado, retirarlo automáticamente
  useEffect(() => {
    if (appliedCoupon && subtotal > 0) {
      const minRequiredCents = Number(
        appliedCoupon.minSpendCents ?? Math.round(Number(appliedCoupon.minSpend || 0) * 100)
      );
      if (minRequiredCents > 0 && subtotal < minRequiredCents) {
        setAppliedCoupon(null);
        toast.error(
          `El cupón ${appliedCoupon.code} requiere una compra mínima de ${formatCurrency(minRequiredCents)}.`
        );
      }
    }
  }, [subtotal, appliedCoupon, formatCurrency]);

  // Cálculo dinámico de envío gratuito editable desde configuración de tienda / promociones (admin)
  const resolvedStoreThresholdEur = typeof storeConfig?.freeShippingThreshold === 'number' && !isNaN(storeConfig.freeShippingThreshold)
    ? storeConfig.freeShippingThreshold
    : null;
  const freeShippingThreshold = resolvedStoreThresholdEur !== null
    ? Math.round(resolvedStoreThresholdEur * 100)
    : Number(
        freeShippingConfig?.minAmountCents ?? 
        (Number(freeShippingConfig?.minAmount ?? 95) * 100)
      );
  const isFreeShippingByAmount = freeShippingConfig?.enabled !== false && subtotal >= freeShippingThreshold;
  const isFreeShippingByCoupon = appliedCoupon?.freeShipping === true || appliedCoupon?.type === 'free_shipping';
  const isFreeShipping = isFreeShippingByAmount || isFreeShippingByCoupon;

  const homeDeliveryCode = storeConfig?.defaultHomeShippingMethod || 'correos:standard';
  const inpostMethodCode = storeConfig?.defaultPickupShippingMethod || 'inpost_es:service_point,national_c2c';

  const activeHomeOptionMeta =
    SENDCLOUD_HOME_SHIPPING_OPTIONS.find((opt) => opt.code === homeDeliveryCode) ||
    SENDCLOUD_HOME_SHIPPING_OPTIONS[0];
  const activePickupOptionMeta =
    SENDCLOUD_PICKUP_SHIPPING_OPTIONS.find((opt) => opt.code === inpostMethodCode) ||
    SENDCLOUD_PICKUP_SHIPPING_OPTIONS[0];

  // Sincronizar automáticamente el código de envío a domicilio o punto de recogida con la configuración de tienda
  useEffect(() => {
    setShippingMethod((prev) => {
      if (prev === 'sendcloud:letter') return prev;
      const isPrevPickup =
        prev === 'inpost_pudo' ||
        prev.includes('inpost') ||
        prev.includes('service_point') ||
        prev.includes('pudo');
      if (isPrevPickup) {
        return inpostMethodCode;
      }
      return homeDeliveryCode;
    });
  }, [isFreeShipping, homeDeliveryCode, inpostMethodCode]);

  const isPickupPoint = Boolean(
    shippingMethod === inpostMethodCode ||
    shippingMethod === 'inpost_pudo' ||
    shippingMethod.includes('inpost') ||
    shippingMethod.includes('service_point') ||
    shippingMethod.includes('pudo')
  );
  const isHomeDelivery = !isPickupPoint && shippingMethod !== 'sendcloud:letter';

  const selectedMethodObj = availableShippingMethods.find((m) => m.id === shippingMethod) ||
    (SHIPPING_RATES[shippingMethod] ? {
      price: SHIPPING_RATES[shippingMethod].price,
      isPickupPoint: SHIPPING_RATES[shippingMethod].isPickupPoint,
      name: SHIPPING_RATES[shippingMethod].name
    } : null);

  const isUnstamped = shippingMethod === 'sendcloud:letter' || String(shippingMethod || '').includes('unstamped');
  const baseShippingRate = isUnstamped ? 0 : (isPickupPoint ? 389 : 399);
  const shippingCost = (isFreeShipping || isUnstamped) ? 0 : baseShippingRate;

  // Cálculo dinámico del descuento según el tipo de cupón
  let currentDiscountAmount = 0;
  if (appliedCoupon) {
    if (appliedCoupon.type === 'percentage' || appliedCoupon.percentage) {
      const pct = Number(appliedCoupon.value || appliedCoupon.percentage || 0);
      currentDiscountAmount = Math.round((subtotal * pct) / 100);
    } else if (appliedCoupon.type === 'fixed_amount') {
      const fixedCents = Number(appliedCoupon.valueCents ?? (Number(appliedCoupon.value || 0) * 100));
      currentDiscountAmount = Math.min(subtotal, fixedCents);
    }
  }

  const netSubtotal = Math.max(0, subtotal - currentDiscountAmount);
  // Gastos de gestión eliminados a petición del usuario (0 €)
  const paymentFee = 0;
  const totalWithShipping = netSubtotal + shippingCost;

  // Validación estricta según el método de entrega seleccionado:
  // - A domicilio: se exige una dirección física válida
  // - A punto InPost: SOLO se exige haber seleccionado la taquilla o punto InPost (NO se pide dirección de casa)
  const isAddressValid = Boolean(
    selectedAddress &&
    (selectedAddress.street || selectedAddress.address) &&
    selectedAddress.city &&
    selectedAddress.postalCode
  );
  const isPickupValid = Boolean(selectedPickupPoint?.pointId);
  const isDeliveryDestinationValid = isPickupPoint ? isPickupValid : isAddressValid;
  const isShippingValid = isDeliveryDestinationValid;

  const isInvoiceReady = !wantsInvoice || (
    Boolean(invoiceTaxId.trim()) && 
    Boolean(invoiceLegalName.trim()) && 
    (sameBillingAddress || Boolean(customBillingAddress.street && customBillingAddress.city && customBillingAddress.postalCode))
  );
  const isPaymentMethodValid = Boolean(selectedPaymentMethodId);
  const isPaymentDataComplete = selectedPaymentMethodId === 'stripe_direct' ? isStripeDirectComplete : isPaymentMethodValid;
  const isCheckoutReady = isPaymentMethodValid && isPaymentDataComplete && isDeliveryDestinationValid && isInvoiceReady && !hasUnavailableItems && itemsToBuy.length > 0 && acceptedTerms;

  const invoiceData = wantsInvoice ? {
    required: true,
    taxId: invoiceTaxId.trim().toUpperCase(),
    legalName: invoiceLegalName.trim(),
    sameBillingAddress,
    billingAddress: sameBillingAddress ? selectedAddress : customBillingAddress
  } : {
    required: false
  };

  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

  const handleApplyCoupon = async (e, explicitCode = null) => {
    e?.preventDefault?.();
    const clean = String(explicitCode ?? couponInput ?? '').trim().toUpperCase();
    if (!clean) {
      toast.error('Introduce un código de descuento');
      return;
    }

    setCouponInput(clean);
    setIsValidatingCoupon(true);
    try {
      const res = await validateCoupon(clean, {
        subtotalCents: subtotal,
        userOrderCount,
        uid: user?.uid || null,
      });
      if (!res.valid) {
        toast.error(res.error || 'El código promocional no es válido.');
        return;
      }

      setAppliedCoupon(res.coupon);
      toast.success(res.message || `¡Cupón ${clean} aplicado con éxito!`);
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    toast('Cupón retirado');
  };
  
  // Si el carrito está vacío después de cargar y no hay pedido exitoso, volver a tienda
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') return;
    if (paymentInFlightRef.current) return;
    if (!isCartLoading && (!cartItems || cartItems.length === 0) && !successOrder) {
      router.push(`/${locale}/cart`);
    }
  }, [cartItems, isCartLoading, router, successOrder, locale]);

  // Si hay prendas eliminadas o no disponibles, avisar y redirigir al carrito para sanearlo
  useEffect(() => {
    if (paymentInFlightRef.current) return;
    if (!isCartLoading && hasUnavailableItems && !successOrder) {
      toast.error('Tienes prendas en el carrito que ya no están disponibles o cuya reserva ha caducado. Elimínalas para continuar.', {
        id: 'cart-unavailable-warning',
        duration: 5000,
      });
      router.push(`/${locale}/cart`);
    }
  }, [hasUnavailableItems, isCartLoading, router, successOrder, locale]);

  const handlePayment = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (isSubmittingPaymentRef.current || isProcessing) return;

    if (hasUnavailableItems || cartItems?.some(item => item.isAvailable === false || item.isExpired === true)) {
      toast.error('Hay prendas no disponibles o eliminadas en tu cesta. Por favor, elimínalas en el carrito para continuar.');
      router.push(`/${locale}/cart`);
      return;
    }

    if (!selectedPaymentMethodId) {
      toast.error(locale === 'es-ES' ? 'Por favor, selecciona un método de pago antes de continuar.' : 'Please select a payment method before continuing.');
      return;
    }

    if (!isPickupPoint && !selectedAddress) {
      toast.error(locale === 'es-ES' ? "Por favor selecciona o añade una dirección de entrega a domicilio." : "Please select or add a shipping address.");
      return;
    }

    // Validar punto de recogida si el método seleccionado es InPost
    if (isPickupPoint && !selectedPickupPoint) {
      toast.error(
        locale === "es-ES"
          ? "Selecciona un punto de entrega o taquilla InPost para continuar."
          : "Please select an InPost pickup point or locker to continue."
      );
      return;
    }

    if (!acceptedTerms) {
      toast.error(
        locale === "es-ES"
          ? "Debes marcar la casilla aceptando las Condiciones Generales de Venta y la Política de Devoluciones antes de pagar."
          : "Please accept the Terms of Sale and Return Policy before proceeding."
      );
      return;
    }

    const effectiveShippingAddress = isPickupPoint
      ? (selectedAddress || {
          recipientName: user?.displayName || user?.name || user?.email || 'Cliente',
          street: selectedPickupPoint?.pointAddress || 'Punto InPost',
          city: selectedPickupPoint?.pointCity || '',
          postalCode: selectedPickupPoint?.pointPostalCode || '',
          province: selectedPickupPoint?.pointCity || '',
          country: 'ES',
          isPickupPoint: true,
        })
      : selectedAddress;

    // Validar datos de factura si ha sido solicitada
    if (wantsInvoice) {
      if (!invoiceTaxId.trim()) {
        toast.error("Introduce el NIF / CIF / NIE para la factura oficial.");
        return;
      }
      if (!invoiceLegalName.trim()) {
        toast.error("Introduce la Razón Social o Nombre fiscal para la factura.");
        return;
      }
      if (!sameBillingAddress) {
        if (!customBillingAddress.street || !customBillingAddress.city || !customBillingAddress.postalCode) {
          toast.error("Por favor completa los datos de la dirección fiscal.");
          return;
        }
      }
    }

    // Validar disponibilidad y stock estricto antes de iniciar cualquier cobro o pedido
    const unavailableItems = itemsToBuy.filter(i => i.isAvailable === false || i.isOutOfStock);
    if (unavailableItems.length > 0) {
      toast.error(`"${unavailableItems[0].name}" no está disponible. Retíralo de tu cesta para continuar.`);
      return;
    }

    const itemsExceedingStock = itemsToBuy.filter(i => {
      const max = typeof i.maxStock === 'number' ? i.maxStock : (typeof i.stock === 'number' ? i.stock : null);
      return max !== null && i.quantity > max;
    });

    if (itemsExceedingStock.length > 0) {
      const first = itemsExceedingStock[0];
      const max = first.maxStock ?? first.stock;
      toast.error(`"${first.name}" supera el stock disponible (${max} unidades). Ajusta la cantidad para pagar.`);
      return;
    }

    if (!selectedPaymentMethodId) {
      toast.error(locale === 'es-ES' ? 'Por favor, selecciona un método de pago antes de continuar.' : 'Please select a payment method before continuing.');
      return;
    }

    isSubmittingPaymentRef.current = true;
    setIsProcessing(true);
    setPaymentError(null);

    try {
      // 1. Si se ha seleccionado una tarjeta guardada en la cuenta (pm_*), procesar el cobro seguro directo
      if (selectedPaymentMethodId.startsWith('pm_')) {
        const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
        const res = await fetch('/api/stripe/payment-intent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            shippingAddress: effectiveShippingAddress,
            shippingMethod,
            shippingCost,
            pickupPoint: isPickupPoint ? selectedPickupPoint : null,
            invoiceData,
            discountCode: appliedCoupon ? appliedCoupon.code : null,
            paymentMethodId: selectedPaymentMethodId,
            selectedItemIds: itemsToBuy.map(item => item.variantId || item.id),
            customOrderId: customOrderId || null,
          })
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Error al procesar el pago con la tarjeta seleccionada');
        }

        if (data.status === 'succeeded' || data.status === 'requires_action') {
          if (data.status === 'requires_action') {
            const { getStripe } = await import('@/lib/stripe/client');
            const stripe = await getStripe();
            if (stripe && data.clientSecret) {
              const { error } = await stripe.handleNextAction({ clientSecret: data.clientSecret });
              if (error) {
                throw new Error(error.message || 'Verificación bancaria cancelada o fallida en Stripe');
              }
            }
          }

          // Confirmar y cumplir pedido de inmediato en el servidor
          if (data.orderId && user) {
            await fetch('/api/stripe/payment-intent', {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                orderId: data.orderId,
                paymentIntentId: data.paymentIntentId || data.id,
                verifyPayment: true,
                shippingAddress: effectiveShippingAddress,
                pickupPoint: isPickupPoint ? selectedPickupPoint : null,
                shippingMethod,
                invoiceData,
              }),
            }).catch(() => {});
          }

          if (typeof window !== 'undefined' && user?.uid) {
            try {
              sessionStorage.removeItem(`user_orders_cache_${user.uid}`);
            } catch {}
          }

          toast.success(locale === 'es-ES' ? '¡Pago realizado con éxito!' : 'Payment succeeded!');
          window.location.href = `/${locale}/checkout/success?order_id=${data.orderId}&payment_intent=${data.paymentIntentId || data.id}`;
          return;
        }
      }

      // 2. Pasarela Stripe Checkout estándar / Redirección segura
      const token = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : null;
      const res = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          shippingAddress: effectiveShippingAddress,
          shippingMethod,
          shippingCost,
          pickupPoint: isPickupPoint ? selectedPickupPoint : null,
          invoiceData,
          discount: appliedCoupon ? currentDiscountAmount : 0,
          discountCode: appliedCoupon ? appliedCoupon.code : null,
          selectedItemIds: itemsToBuy.map(item => item.variantId || item.id),
          customOrderId: customOrderId || null,
          success_url: `${window.location.origin}/${locale}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${window.location.origin}/${locale}/checkout`,
          locale: locale || 'es-ES',
        })
      });

      const data = await res.json();
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }

      throw new Error(
        data?.error ||
        (locale === 'es-ES'
          ? 'No se pudo conectar con la pasarela de pago seguro. Comprueba tus datos e inténtalo de nuevo.'
          : 'Could not connect to secure payment gateway. Please check your details and try again.')
      );

    } catch (error) {
      isSubmittingPaymentRef.current = false;
      console.error("Checkout error:", error);
      const msg = error?.message || (locale === 'es-ES' ? 'Error al procesar el pago' : 'Error processing payment');
      setPaymentError(msg);
      toast.error(msg);
      setIsProcessing(false);
    }
  };

  if (successOrder) {
    return (
      <div className="min-h-[80vh] bg-neutral-50/50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="mx-auto flex items-center justify-center h-20 w-20 rounded-full bg-emerald-50 border border-emerald-200 mb-6 shadow-xs">
            <svg className="h-10 w-10 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          
          <h2 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">{t('order_success', '¡Enhorabuena por tu compra!')}</h2>
          <p className="mt-3 text-base text-neutral-500">
            {t('order_number', 'Tu pedido')} <span className="font-bold text-neutral-900">#{successOrder}</span> {t('status_confirmed', 'ha sido confirmado.')}
          </p>

          <div className="mt-2.5 inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 bg-white border border-neutral-200 rounded-full text-xs font-semibold text-neutral-800 shadow-2xs">
            <span>🛍️ Pedido #{nextOrderNumber} del usuario</span>
            {appliedCoupon && (
              <span className="text-emerald-700 font-bold">• Cupón {appliedCoupon.code} (-{formatCurrency(currentDiscountAmount)})</span>
            )}
          </div>

          {isPickupPoint && selectedPickupPoint && (
            <div className="mt-5 p-4 bg-white rounded-xl border border-neutral-200 text-left text-xs text-neutral-700 max-w-sm mx-auto shadow-2xs">
              <p className="font-bold text-neutral-900 mb-1 flex items-center gap-1.5">
                <span>📍</span> Recogida en Punto / Taquilla InPost (24-48h):
              </p>
              <p className="font-semibold text-neutral-800">{selectedPickupPoint.pointName}</p>
              <p className="text-neutral-500 mt-0.5">{selectedPickupPoint.pointAddress}, {selectedPickupPoint.pointPostalCode} {selectedPickupPoint.pointCity}</p>
              <p className="text-neutral-400 mt-2 text-[11px] pt-1.5 border-t border-neutral-100 italic">
                Te enviaremos el código PIN / QR cuando el paquete esté disponible para recoger.
              </p>
            </div>
          )}

          {!isPickupPoint && selectedAddress && (
            <div className="mt-5 p-4 bg-white rounded-xl border border-neutral-200 text-left text-xs text-neutral-700 max-w-sm mx-auto shadow-2xs">
              <p className="font-bold text-neutral-900 mb-1 flex items-center gap-1.5">
                <span>🏠</span>{' '}
                {isFreeShipping
                  ? 'Envío a tu casa · Correos Tradicional (48-72h):'
                  : 'Envío a tu casa · Correos (24-48h):'}
              </p>
              <p className="font-semibold text-neutral-800">{selectedAddress.name || `${selectedAddress.firstName || ''} ${selectedAddress.lastName || ''}`.trim() || 'Destinatario'}</p>
              <p className="text-neutral-600 mt-0.5">{selectedAddress.street || selectedAddress.address}</p>
              <p className="text-neutral-500">{selectedAddress.postalCode} {selectedAddress.city}, {selectedAddress.country}</p>
              <p className="text-neutral-400 mt-2 text-[11px] pt-1.5 border-t border-neutral-100 italic">
                El repartidor te entregará el paquete directamente en tu puerta.
              </p>
            </div>
          )}

          {wantsInvoice && invoiceTaxId && (
            <div className="mt-4 p-4 bg-amber-50/70 rounded-xl border border-amber-200 text-left text-xs text-amber-900 max-w-sm mx-auto shadow-2xs">
              <p className="font-bold mb-1 flex items-center gap-1.5">
                <span>📄</span> Factura Oficial Ordinaria Solicitada:
              </p>
              <p className="font-semibold text-neutral-800">{invoiceLegalName} ({invoiceTaxId})</p>
              <p className="text-neutral-500 mt-0.5">
                Te remitiremos la factura oficial desglosada a tu correo electrónico una vez expedido el pedido.
              </p>
            </div>
          )}

          <p className="mt-3 text-xs text-neutral-400">
            La etiqueta logística oficial ha sido registrada con el transportista.
          </p>
          
          <div className="mt-6 flex flex-col space-y-3">
            <button 
              onClick={() => router.push(`/${locale}/account/orders/${successOrder}`)} 
              className="w-full flex justify-center py-3.5 px-4 border border-transparent rounded-xl shadow-xs text-sm font-bold text-white bg-neutral-900 hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              {t('view_orders', 'Ver Rastreo de Pedido en Tiempo Real →')}
            </button>
            <Link 
              href={`/${locale}/categories`} 
              className="w-full flex justify-center py-3 px-4 border border-neutral-300 rounded-xl shadow-2xs text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-50 transition-colors"
            >
              {t('back_to_store', 'Seguir explorando la tienda')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (authLoading && !paymentInFlight) {
    return null;
  }

  if (!paymentInFlight && (
    customOrderId
      ? (isLoadingCustomOrder || !itemsToBuy?.length)
      : (isCartLoading || !cartItems?.length || !itemsToBuy?.length)
  )) {
    if (customOrderId) {
      if (isLoadingCustomOrder) {
        return (
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin" />
          </div>
        );
      }
      if (customOrder?.status === 'pagada') {
        return (
          <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-neutral-900 mb-2">Encargo ya abonado</h2>
            <p className="text-sm text-neutral-500 mb-6 max-w-md">
              Este encargo ya fue pagado con éxito y se encuentra en fase de taller y confección.
            </p>
            <Link
              href={`/${locale}/account/custom-orders`}
              className="px-5 py-2.5 bg-neutral-900 text-white rounded-lg text-sm font-medium hover:bg-neutral-800 transition-colors"
            >
              Ver mis encargos
            </Link>
          </div>
        );
      }
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
          <h2 className="text-xl font-bold text-neutral-900 mb-2">No se pudo cargar el encargo</h2>
          <p className="text-sm text-neutral-500 mb-6 max-w-md">
            {customOrderError || 'El encargo no está disponible para pago o ha sido cancelado.'}
          </p>
          <Link
            href={`/${locale}/account/custom-orders`}
            className="px-5 py-2.5 bg-neutral-900 text-white rounded-lg text-sm font-medium hover:bg-neutral-800 transition-colors"
          >
            Ver mis encargos
          </Link>
        </div>
      );
    }

    if (!isCartLoading && (!cartItems?.length || !itemsToBuy?.length)) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center text-3xl mb-4">🛒</div>
          <h2 className="text-xl font-bold text-neutral-900 mb-2">
            {!cartItems?.length ? 'Tu cesta está vacía' : 'No has seleccionado ningún artículo para pagar'}
          </h2>
          <p className="text-xs text-neutral-500 max-w-sm mb-6">
            {!cartItems?.length 
              ? 'Parece que aún no tienes artículos en tu cesta de la compra.' 
              : 'Selecciona las prendas que deseas tramitar ahora desde tu cesta para proceder al pago.'}
          </p>
          <Link
            href={`/${locale}/cart`}
            className="px-6 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold shadow-xs transition-colors"
          >
            Ir a mi cesta &rarr;
          </Link>
        </div>
      );
    }
    return <div className="py-20 text-center font-medium text-gray-500">{t('processing_payment', 'Cargando pasarela segura...')}</div>;
  }

  return (
    <div className={`bg-gray-50 min-h-screen py-12 ${isProcessing ? 'pointer-events-none select-none' : ''}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="lg:grid lg:grid-cols-12 lg:gap-x-12 xl:gap-x-16">
          
          {/* Lado Izquierdo: Formularios */}
          <div className="lg:col-span-7">
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-8">{t('title', 'Pago Seguro')}</h1>
            {/* Contenedor principal de pasos de checkout */}
            <div id="checkout-main-content">

              {/* 1. Método de Pago (En primer lugar) */}
              <div className="bg-white p-6 shadow-sm rounded-lg border border-gray-200 mb-6">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <h2 className="text-lg font-medium text-gray-900">{t('payment_method', '1. Método de Pago')}</h2>
                </div>
                <p className="text-xs text-gray-500 mb-5 leading-relaxed">
                  {translate('Selecciona la pasarela segura para pagar con tarjeta bancaria, Apple Pay o Google Pay, o utiliza un método guardado.')}
                </p>

                <PaymentMethodSelector 
                  selectedMethodId={selectedPaymentMethodId}
                  onSelect={(id) => {
                    setSelectedPaymentMethodId(id);
                    setPaymentError(null);
                  }}
                  shippingAddress={isPickupPoint ? null : selectedAddress}
                  shippingMethod={shippingMethod}
                  pickupPoint={isPickupPoint ? selectedPickupPoint : null}
                  invoiceData={invoiceData}
                  appliedCoupon={appliedCoupon}
                  subtotal={subtotal}
                  shippingCost={shippingCost}
                  paymentFee={paymentFee}
                  selectedItemIds={itemsToBuy.map(item => item.variantId || item.id)}
                  customOrderId={customOrderId}
                  stripeSubmitRef={stripeSubmitRef}
                  onValidityChange={(valid) => {
                    setIsStripeDirectComplete(valid);
                    if (valid) setPaymentError(null);
                  }}
                  onPaymentError={(err) => setPaymentError(err)}
                  onSubmittingChange={(submitting) => setIsPaymentSubmitting(submitting)}
                  onPaymentSuccess={async (orderId, paymentIntent) => {
                    if (typeof window !== 'undefined' && user?.uid) {
                      try {
                        sessionStorage.removeItem(`user_orders_cache_${user.uid}`);
                      } catch {}
                    }
                    const piParam = paymentIntent?.id ? `&payment_intent=${paymentIntent.id}` : '';
                    window.location.href = `/${locale}/checkout/success?order_id=${orderId}${piParam}`;
                  }}
                  isProcessing={isProcessing}
                  setIsProcessing={setIsProcessing}
                />
              </div>

              {/* 2. Método de Envío (En primera fila después del pago) */}
              <div className="bg-white p-6 shadow-sm rounded-lg border border-gray-200 mb-6">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                  <h2 className="text-lg font-medium text-gray-900">{t('shipping_method', '2. Método de Envío')}</h2>
                  <span className="text-xs font-semibold">
                    {isFreeShipping ? (
                      <span className="text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        {isFreeShippingByCoupon
                          ? '🎉 ¡Envío Gratuito por cupón aplicado!'
                          : freeShippingThreshold === 0
                          ? '🎉 ¡Envío Gratuito activado en la tienda!'
                          : `🎉 ¡Envío Gratuito por pedido ≥ ${formatCurrency(freeShippingThreshold)}!`}
                      </span>
                    ) : (
                      <span className="text-gray-500">
                        {locale === 'es-ES' ? `Añade ${formatCurrency(Math.max(0, freeShippingThreshold - subtotal))} más para Envío Gratis` : `Free shipping on orders over ${formatCurrency(freeShippingThreshold)}`}
                      </span>
                    )}
                  </span>
                </div>

                {isFreeShipping && (
                  <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200/90 text-xs text-emerald-900 flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <span className="text-base">🎉</span>
                      <span>
                        {isFreeShippingByCoupon ? (
                          <>Has activado un cupón de <strong>Envío Gratis</strong> en tu pedido.</>
                        ) : freeShippingThreshold === 0 ? (
                          <>¡Disfrutas de <strong>Envío Gratis</strong> promocional en tu pedido!</>
                        ) : (
                          <>Tu compra cumple el mínimo de <strong>{formatCurrency(freeShippingThreshold)}</strong>. ¡Disfrutas de <strong>Envío Gratis</strong>!</>
                        )}
                      </span>
                    </div>
                    <span className="text-xs font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded shrink-0">0,00 €</span>
                  </div>
                )}

                <div className="space-y-3">
                  {/* ─── OPCIÓN 1: ENVÍO A TU CASA (Correos Tradicional si es gratis / Correos Express si es pagado) ─── */}
                  <div
                    onClick={() => setShippingMethod(homeDeliveryCode)}
                    className={`rounded-xl border transition-all cursor-pointer ${
                      isHomeDelivery
                        ? "bg-gray-50/90 border-black ring-1 ring-black shadow-2xs"
                        : "bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/40"
                    }`}
                  >
                    <div className="p-4 flex items-start justify-between gap-3">
                      <div className="flex items-start space-x-3">
                        <input
                          type="radio"
                          name="shippingMethod"
                          checked={isHomeDelivery}
                          onChange={() => setShippingMethod(homeDeliveryCode)}
                          className="mt-1 text-black focus:ring-black cursor-pointer"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-gray-900">
                              Envío a tu casa
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Entrega directamente en tu domicilio con el transportista oficial.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div>
                          {isFreeShipping ? (
                            <div className="flex items-center gap-1.5">
                              <span className="line-through text-gray-400 font-medium text-xs">
                                {formatCurrency(399)}
                              </span>
                              <span className="font-black text-emerald-700 text-sm bg-emerald-100/80 px-2 py-0.5 rounded border border-emerald-300">
                                GRATIS
                              </span>
                            </div>
                          ) : (
                            <span className="font-bold text-gray-900 text-sm">
                              {formatCurrency(399)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => toggleShippingDetails('home', e)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-700 hover:text-black bg-neutral-100 hover:bg-neutral-200/80 px-2.5 py-1 rounded-lg border border-neutral-200 transition-colors cursor-pointer"
                        >
                          <span>{expandedDetails.home ? 'Ocultar detalles' : 'Detalles'}</span>
                          <svg
                            className={`w-3.5 h-3.5 transition-transform duration-200 ${expandedDetails.home ? 'rotate-180' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {expandedDetails.home && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="px-4 pb-4 pt-3 border-t border-gray-200/80 bg-white rounded-b-xl cursor-default"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                          {activeHomeOptionMeta?.carrier?.toLowerCase().includes('express') ? (
                            <CorreosExpressLogo />
                          ) : (
                            <CorreosTraditionalLogo />
                          )}
                          <div className="space-y-1 text-xs text-gray-600 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-gray-900 text-xs">
                                {activeHomeOptionMeta?.name || 'Correos · Envío Estándar Oficial'}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                ⏱️ Entrega: {activeHomeOptionMeta?.estimatedDays || '48 - 72 horas'} laborables
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 leading-relaxed">
                              {activeHomeOptionMeta?.description || (
                                <>
                                  Envío oficial a domicilio operado por <strong>{activeHomeOptionMeta?.carrier || 'Correos'}</strong> con número de seguimiento oficial, aviso de entrega por SMS y email y dos intentos de entrega incluidos.
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ─── OPCIÓN 2: ENVIAR A UN PUNTO DE RECOGIDA / TAQUILLA ─── */}
                  <div
                    onClick={() => setShippingMethod(inpostMethodCode)}
                    className={`rounded-xl border transition-all cursor-pointer ${
                      isPickupPoint
                        ? "bg-gray-50/90 border-black ring-1 ring-black shadow-2xs"
                        : "bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/40"
                    }`}
                  >
                    <div className="p-4 flex items-start justify-between gap-3">
                      <div className="flex items-start space-x-3">
                        <input
                          type="radio"
                          name="shippingMethod"
                          checked={isPickupPoint}
                          onChange={() => setShippingMethod(inpostMethodCode)}
                          className="mt-1 text-black focus:ring-black cursor-pointer"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-gray-900">
                              {activePickupOptionMeta?.carrier?.toLowerCase().includes('inpost')
                                ? 'Enviar a un punto InPost'
                                : `Enviar a un punto de recogida (${activePickupOptionMeta?.carrier || 'Oficina / Taquilla'})`}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {activePickupOptionMeta?.carrier?.toLowerCase().includes('inpost')
                              ? 'Recogida en Taquilla inteligente 24/7 o Punto Pack cercano (sin requerir dirección de tu casa).'
                              : `Recogida en oficina o punto de servicio oficial de ${activePickupOptionMeta?.carrier || 'Correos'} cercano a tu código postal.`}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div>
                          {isFreeShipping ? (
                            <div className="flex items-center gap-1.5">
                              <span className="line-through text-gray-400 font-medium text-xs">
                                {formatCurrency(389)}
                              </span>
                              <span className="font-black text-emerald-700 text-sm bg-emerald-100/80 px-2 py-0.5 rounded border border-emerald-300">
                                GRATIS
                              </span>
                            </div>
                          ) : (
                            <span className="font-bold text-gray-900 text-sm">
                              {formatCurrency(389)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => toggleShippingDetails('inpost', e)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-700 hover:text-black bg-neutral-100 hover:bg-neutral-200/80 px-2.5 py-1 rounded-lg border border-neutral-200 transition-colors cursor-pointer"
                        >
                          <span>{expandedDetails.inpost ? 'Ocultar detalles' : 'Detalles'}</span>
                          <svg
                            className={`w-3.5 h-3.5 transition-transform duration-200 ${expandedDetails.inpost ? 'rotate-180' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {expandedDetails.inpost && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="px-4 pb-4 pt-3 border-t border-gray-200/80 bg-white rounded-b-xl cursor-default"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                          {activePickupOptionMeta?.carrier?.toLowerCase().includes('inpost') ? (
                            <InPostCarrierLogo />
                          ) : (
                            <CorreosTraditionalLogo />
                          )}
                          <div className="space-y-1 text-xs text-gray-600 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-gray-900 text-xs">
                                {activePickupOptionMeta?.name || 'InPost · Punto Pack & Lockers 24/7'}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-900 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-full">
                                ⏱️ Entrega: {activePickupOptionMeta?.estimatedDays || '24 - 48 horas'} laborables
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 leading-relaxed">
                              {activePickupOptionMeta?.description ||
                                'Recoge tu pedido a tu ritmo en taquillas inteligentes abiertas las 24 horas o puntos de recogida cercanos. Recibirás un código PIN / QR en tu móvil en cuanto llegue tu paquete.'}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ─── OPCIÓN 3: MODO PRUEBAS SENDCLOUD (UNSTAMPED POST) ─── */}
                  {Boolean(storeConfig?.enableUnstampedShipping) && (
                    <div
                      onClick={() => setShippingMethod('sendcloud:letter')}
                      className={`rounded-xl border transition-all cursor-pointer ${
                        shippingMethod === 'sendcloud:letter'
                          ? "bg-amber-50/90 border-amber-600 ring-1 ring-amber-600 shadow-2xs"
                          : "bg-white border-amber-200/90 hover:border-amber-400 hover:bg-amber-50/30"
                      }`}
                    >
                      <div className="p-4 flex items-start justify-between gap-3">
                        <div className="flex items-start space-x-3">
                          <input
                            type="radio"
                            name="shippingMethod"
                            checked={shippingMethod === 'sendcloud:letter'}
                            onChange={() => setShippingMethod('sendcloud:letter')}
                            className="mt-1 text-amber-600 focus:ring-amber-600 cursor-pointer"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-gray-900">
                                Unstamped post (Carta no franqueada)
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                                🧪 Modo Prueba Sendcloud
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                              Envío de prueba gratuito sin cobro de portes. Permite generar la etiqueta en Sendcloud sin tarjeta de facturación ni saldo en la cuenta.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <span className="font-black text-amber-700 text-sm bg-amber-100/90 px-2.5 py-0.5 rounded border border-amber-300">
                            GRATIS
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Destino de Entrega (Aparece Dirección O Punto de recogida, uno u otro) */}
              {!isPickupPoint ? (
                /* Caso 1: Envío a tu casa -> Pide Dirección de entrega */
                <div className="bg-white p-6 shadow-sm rounded-lg border border-gray-200 mb-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-lg font-medium text-gray-900 flex items-center gap-2">
                      <span>🏠</span> {t('shipping_address', '3. Dirección de Entrega a Domicilio')}
                    </h2>
                    <span className="text-[11px] font-semibold text-neutral-600 bg-neutral-100 px-2.5 py-0.5 rounded border border-neutral-200">
                      Entrega en mano
                    </span>
                  </div>
                  <AddressSelector 
                    selectedAddressId={selectedAddressId}
                    onSelect={(id, address) => {
                      setSelectedAddressId(id);
                      setSelectedAddress(address);
                    }}
                    onNewAddress={(address) => {
                      setSelectedAddress(address);
                    }}
                  />
                </div>
              ) : (
                /* Caso 2: Enviar a un punto InPost -> Pide Selector de Punto InPost (SIN pedir dirección a casa) */
                <div className="bg-white p-6 shadow-sm rounded-lg border border-gray-200 mb-6">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="text-lg font-medium text-gray-900 flex items-center gap-2">
                      <span>📍</span> {locale === 'es-ES' ? '3. Punto de Recogida o Taquilla InPost' : '3. InPost Pickup Point or Locker'}
                    </h2>
                    <span className="text-[11px] font-semibold text-amber-900 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-300">
                      Sin dirección de casa
                    </span>
                  </div>
                  <div className="mb-3 p-3 bg-amber-50/80 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-neutral-900">
                    <span className="text-base shrink-0">📍</span>
                    <span>Has seleccionado <strong>Enviar a un punto InPost</strong>. Tu pedido se entregará directamente en la taquilla 24/7 o comercio que elijas a continuación (no necesitas indicar tu dirección de casa):</span>
                  </div>
                  <PickupPointSelector
                    selectedPoint={selectedPickupPoint}
                    onSelectPoint={setSelectedPickupPoint}
                    initialPostalCode={selectedAddress?.postalCode || ""}
                  />
                </div>
              )}

              {/* 4. Facturación y Factura Oficial (Opcional - Normativa AEAT y LSSI-CE) */}
              <div className="bg-white p-6 shadow-sm rounded-lg border border-gray-200 mb-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="wantsInvoiceCheckbox"
                      checked={wantsInvoice}
                      onChange={(e) => setWantsInvoice(e.target.checked)}
                      className="mt-1 h-4 w-4 text-neutral-900 border-gray-300 rounded focus:ring-neutral-900 cursor-pointer"
                    />
                    <div>
                      <label htmlFor="wantsInvoiceCheckbox" className="text-sm font-bold text-gray-900 cursor-pointer select-none">
                        ¿Deseas factura oficial con NIF/CIF para empresa o autónomo?
                      </label>
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                        {wantsInvoice 
                          ? "Cumplimenta los datos fiscales de tu empresa o actividad económica para emitir la factura ordinaria."
                          : "Por defecto emitimos factura simplificada con arreglo a la normativa tributaria española (sin requerir DNI). Marca esta casilla si eres autónomo o empresa y necesitas deducirte el IVA."}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded border border-neutral-200 shrink-0">
                    Opcional
                  </span>
                </div>

                {wantsInvoice && (
                  <div className="mt-5 pt-4 border-t border-gray-100 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          NIF / CIF / NIE <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={invoiceTaxId}
                          onChange={(e) => setInvoiceTaxId(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                          placeholder="Ej. B12345678 o 12345678Z"
                          className="w-full px-3 py-2 text-xs font-mono font-bold uppercase rounded-lg border border-gray-300 focus:border-black focus:ring-1 focus:ring-black"
                          required={wantsInvoice}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Razón Social o Nombre Fiscal <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={invoiceLegalName}
                          onChange={(e) => setInvoiceLegalName(e.target.value)}
                          placeholder="Ej. Mi Empresa S.L. o Nombre y Apellidos"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 focus:border-black focus:ring-1 focus:ring-black"
                          required={wantsInvoice}
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-neutral-100">
                      <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={sameBillingAddress}
                          onChange={(e) => setSameBillingAddress(e.target.checked)}
                          className="h-3.5 w-3.5 text-neutral-900 border-gray-300 rounded focus:ring-neutral-900 cursor-pointer"
                        />
                        <span>El domicilio fiscal es el mismo que la dirección de envío seleccionada</span>
                      </label>
                    </div>

                    {!sameBillingAddress && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 bg-neutral-50/70 p-3.5 rounded-xl border border-neutral-200 text-xs">
                        <div className="sm:col-span-3">
                          <label className="block font-medium text-gray-700 mb-1">Calle y número fiscal *</label>
                          <input
                            type="text"
                            value={customBillingAddress.street}
                            onChange={(e) => setCustomBillingAddress(prev => ({ ...prev, street: e.target.value }))}
                            placeholder="Calle, número, piso..."
                            className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-gray-700 mb-1">Código Postal *</label>
                          <input
                            type="text"
                            value={customBillingAddress.postalCode}
                            onChange={(e) => setCustomBillingAddress(prev => ({ ...prev, postalCode: e.target.value }))}
                            placeholder="28013"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-gray-700 mb-1">Ciudad *</label>
                          <input
                            type="text"
                            value={customBillingAddress.city}
                            onChange={(e) => setCustomBillingAddress(prev => ({ ...prev, city: e.target.value }))}
                            placeholder="Madrid"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-gray-700 mb-1">País</label>
                          <input
                            type="text"
                            value={customBillingAddress.country}
                            onChange={(e) => setCustomBillingAddress(prev => ({ ...prev, country: e.target.value }))}
                            placeholder="España"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

            </div>
          </div>

          {/* Lado Derecho: Resumen del Pedido con Envío Desglosado */}
          <div className="mt-10 lg:mt-0 lg:col-span-5">
            <div className="bg-white shadow-sm border border-gray-200 rounded-lg sticky top-8">
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-medium text-gray-900">{translate('Resumen de tu pedido')}</h2>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-200 font-mono">
                    {itemsToBuy.length} {itemsToBuy.length === 1 ? 'artículo' : 'artículos'}
                  </span>
                </div>
                
                <ul className="divide-y divide-gray-200 mb-4 max-h-[40vh] overflow-y-auto pr-2">
                  {itemsToBuy.map((item) => (
                    <li key={item.variantId || item.id} className={`py-4 flex ${item.isAvailable === false ? 'opacity-60 bg-rose-50/50 p-2 rounded-lg' : ''}`}>
                      <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-md border border-gray-200">
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="h-full w-full object-cover object-center" />
                        ) : (
                          <div className="h-full w-full bg-gray-100 flex items-center justify-center">
                            <span className="text-xs text-gray-400">{locale === 'es-ES' ? 'Sin foto' : locale === 'fr-FR' ? 'Sans photo' : 'No photo'}</span>
                          </div>
                        )}
                      </div>
                      <div className="ml-4 flex flex-1 flex-col justify-center">
                        <div className="flex justify-between text-sm font-medium text-gray-900">
                          <h3 className="line-clamp-1">{translate(item.name)}</h3>
                          <p className="ml-4">{formatCurrency(item.price * item.quantity)}</p>
                        </div>
                        {item.isCustomOrder && (
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-900 text-white uppercase tracking-wider">
                              Prenda por encargo
                            </span>
                            {item.size && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-100 text-neutral-800 border border-neutral-200">
                                Talla: <strong className="ml-1">{item.size}</strong>
                              </span>
                            )}
                          </div>
                        )}
                        {item.options && item.options.length > 0 && !item.isCustomOrder && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.options.map((opt, idx) => (
                              <span key={idx} className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-800 border border-gray-200">
                                {opt.name}: <span className="font-bold ml-1">{opt.value}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {item.isAvailable === false && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                              ⚠️ {item.unavailableReason || 'No disponible'}
                            </span>
                          </div>
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          {locale === 'es-ES' ? 'Cant' : locale === 'fr-FR' ? 'Qté' : 'Qty'}: {item.quantity}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                {!customOrderId && unselectedItems.length > 0 && (
                  <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 mb-4 flex items-center gap-2 text-xs text-neutral-600">
                    <span className="text-base">📦</span>
                    <span>
                      <strong className="text-neutral-900 font-bold">{unselectedItems.length} {unselectedItems.length === 1 ? 'artículo' : 'artículos'}</strong> se quedan en tu cesta para un próximo pedido.
                    </span>
                  </div>
                )}

                {/* 4. Bloque de Cupón Promocional (siempre visible; sugerencia de 1.er pedido solo en pedido #1) */}
                <div className="border-t border-gray-200 pt-4 mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                      {translate('Código Promocional')}
                    </label>
                    {!isOrderCountLoading && isFirstOrder && firstOrderConfig?.enabled === true && Boolean(firstOrderConfig?.code) && Boolean(firstOrderConfig?.connectedToStripe === true || firstOrderConfig?.stripePromotionCodeId || firstOrderConfig?.stripeCouponId) && (
                      <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 border border-amber-200/60 px-2 py-0.5 rounded-full">
                        Primer pedido
                      </span>
                    )}
                  </div>

                  {!appliedCoupon ? (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleApplyCoupon(e); } }}
                          placeholder="Introduce tu código"
                          className="flex-1 px-3 py-2 rounded-lg border border-gray-300 text-xs font-mono font-bold tracking-wider uppercase focus:border-black focus:ring-1 focus:ring-black"
                        />
                        <button
                          type="button"
                          disabled={isValidatingCoupon}
                          onClick={(e) => handleApplyCoupon(e)}
                          className="px-4 py-2 bg-neutral-900 hover:bg-black disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer"
                        >
                          {isValidatingCoupon ? 'Validando...' : translate('Aplicar')}
                        </button>
                      </div>

                      {/* Notificación proactiva para el primer pedido */}
                      {!isOrderCountLoading && isFirstOrder && firstOrderConfig?.enabled === true && Boolean(firstOrderConfig?.code) && Boolean(firstOrderConfig?.connectedToStripe === true || firstOrderConfig?.stripePromotionCodeId || firstOrderConfig?.stripeCouponId) && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                          <span>
                            🎉 Tienes un <strong>{firstOrderConfig.percentage}% de descuento</strong> para tu primer pedido.
                          </span>
                          <button
                            type="button"
                            disabled={isValidatingCoupon}
                            onClick={(e) => {
                              const code = firstOrderConfig.code || '';
                              handleApplyCoupon(e, code);
                            }}
                            className="font-bold underline text-amber-900 hover:text-black shrink-0 cursor-pointer"
                          >
                            Aplicar {firstOrderConfig.code}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-300 flex items-center justify-between text-xs shadow-2xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-emerald-800 font-black font-mono text-sm">
                            ✅ {appliedCoupon.code}
                          </span>
                          <span className="text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                            {appliedCoupon.type === 'percentage' || appliedCoupon.percentage
                              ? `-${Number(appliedCoupon.value || appliedCoupon.percentage || 0)}% APLICADO`
                              : appliedCoupon.type === 'fixed_amount'
                              ? `-${formatCurrency(appliedCoupon.valueCents || (appliedCoupon.value * 100))} APLICADO`
                              : '🚚 ENVÍO GRATIS APLICADO'}
                            {(appliedCoupon.firstOrderOnly || appliedCoupon.isFirstOrderOnly) ? ' · 1.er pedido' : ''}
                          </span>
                        </div>
                        {appliedCoupon.title && (
                          <p className="text-[11px] text-emerald-700 font-medium">
                            {appliedCoupon.title}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-xs text-rose-600 hover:text-rose-800 font-bold underline cursor-pointer shrink-0 ml-2"
                      >
                        {translate('Quitar')}
                      </button>
                    </div>
                  )}
                </div>

                <dl className="space-y-3 text-sm text-gray-600 border-t border-gray-200 pt-4 mb-6">
                  <div className="flex justify-between">
                    <dt>{translate('Subtotal')}</dt>
                    <dd className="font-medium text-gray-900">{formatCurrency(subtotal)}</dd>
                  </div>

                  {/* Descuento o cupón aplicado si existe */}
                  {appliedCoupon && (
                    <div className="flex justify-between items-center text-emerald-700 font-medium bg-emerald-50/80 p-2.5 rounded-lg border border-emerald-200">
                      <dt className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold">🏷️ Cupón aplicado ({appliedCoupon.code})</span>
                        {(appliedCoupon.firstOrderOnly || appliedCoupon.isFirstOrderOnly) && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold">1.er pedido</span>
                        )}
                      </dt>
                      <dd className="font-black text-emerald-800">
                        {currentDiscountAmount > 0
                          ? `-${formatCurrency(currentDiscountAmount)}`
                          : 'Envío Gratis'}
                      </dd>
                    </div>
                  )}

                  {/* Línea de envío desglosada */}
                  <div className="flex justify-between items-center bg-gray-50 p-2.5 rounded border border-gray-200">
                    <div>
                      <dt className="font-medium text-gray-900">
                        {translate('Envío')} ({isPickupPoint ? "Punto InPost" : (locale === 'es-ES' ? "Envío a tu casa" : locale === 'fr-FR' ? "À Domicile" : "Home Delivery")})
                      </dt>
                      {isPickupPoint && selectedPickupPoint && (
                        <dd className="text-[11px] text-gray-500 truncate max-w-[200px]">{selectedPickupPoint.pointName}</dd>
                      )}
                      {isFreeShipping && (
                        <dd className="text-[11px] text-emerald-600 font-semibold">
                          {isFreeShippingByCoupon
                            ? '🎉 Envío gratuito por cupón promocional'
                            : freeShippingThreshold === 0
                            ? '🎉 ¡Envío gratuito en todos los pedidos!'
                            : `🎉 Envío gratuito por pedido ≥ ${formatCurrency(freeShippingThreshold)}`}
                        </dd>
                      )}
                    </div>
                    <dd className="font-bold text-gray-900">
                      {isFreeShipping ? (
                        <div className="flex items-center gap-1.5">
                          {baseShippingRate > 0 && (
                            <span className="line-through text-gray-400 font-normal text-xs">{formatCurrency(baseShippingRate)}</span>
                          )}
                          <span className="text-emerald-600 font-black text-sm">GRATIS</span>
                        </div>
                      ) : (
                        <span>{formatCurrency(shippingCost)}</span>
                      )}
                    </dd>
                  </div>

                  <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-bold text-gray-900">
                    <dt>{translate('Total a pagar')}</dt>
                    <dd className="text-lg font-black">{formatCurrency(totalWithShipping)}</dd>
                  </div>

                  {/* Desglose informativo de IVA incluido */}
                  <div className="flex justify-between text-[11px] text-gray-500 pt-1">
                    <span>{locale === 'es-ES' ? 'Impuestos incluidos:' : locale === 'fr-FR' ? 'Taxes incluses:' : 'Taxes included:'}</span>
                    <span className="font-mono">IVA (21%) ~ {formatCurrency(Math.round((totalWithShipping - (totalWithShipping / 1.21)) * 100) / 100)}</span>
                  </div>
                </dl>

                {/* Casilla de aceptación explícita de condiciones contractuales de compraventa */}
                <div className="pt-3 pb-2 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs text-gray-700 select-none p-3 rounded-xl bg-gray-50 border border-gray-200 hover:bg-gray-100/70 transition-colors">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 text-black focus:ring-black cursor-pointer shrink-0"
                    />
                    <span className="leading-relaxed text-[11px] sm:text-xs">
                      {locale === 'es-ES' ? (
                        <>
                          He leído y acepto expresamente las{' '}
                          <Link href={`/${locale}/terms`} target="_blank" className="underline font-bold text-gray-900 hover:text-black">
                            Condiciones Generales de Venta
                          </Link>{' '}
                          y la{' '}
                          <Link href={`/${locale}/returns`} target="_blank" className="underline font-bold text-gray-900 hover:text-black">
                            Información sobre el Derecho de Desistimiento y Devoluciones
                          </Link>.*
                        </>
                      ) : locale === 'fr-FR' ? (
                        <>
                          J'ai lu et j'accepte les{' '}
                          <Link href={`/${locale}/terms`} target="_blank" className="underline font-bold text-gray-900">
                            Conditions Générales de Vente
                          </Link>{' '}
                          et la{' '}
                          <Link href={`/${locale}/returns`} target="_blank" className="underline font-bold text-gray-900">
                            Politique de Droit de Rétractation et Retours
                          </Link>.*
                        </>
                      ) : (
                        <>
                          I have read and agree to the{' '}
                          <Link href={`/${locale}/terms`} target="_blank" className="underline font-bold text-gray-900">
                            Terms and Conditions of Sale
                          </Link>{' '}
                          and the{' '}
                          <Link href={`/${locale}/returns`} target="_blank" className="underline font-bold text-gray-900">
                            Right of Withdrawal & Returns Policy
                          </Link>.*
                        </>
                      )}
                    </span>
                  </label>

                  {/* Cláusula informativa de Protección de Datos (Art. 13 RGPD / Base: Ejecución Contractual Art. 6.1.b) */}
                  <div className="px-3 py-2 rounded-lg bg-gray-50/60 border border-gray-200/60 text-[10.5px] text-gray-500 leading-relaxed">
                    <span className="font-semibold text-gray-700">Información básica sobre protección de datos:</span>{' '}
                    El responsable tratará tus datos identificativos y de entrega para la tramitación, facturación y envío de tu pedido sobre la base legal de la ejecución del contrato de compraventa (Art. 6.1.b RGPD). Puedes consultar el detalle de los tratamientos y el ejercicio de tus derechos en nuestra{' '}
                    <Link href={`/${locale}/privacy`} target="_blank" className="underline text-gray-700 hover:text-black font-medium">
                      Política de Privacidad
                    </Link>.
                  </div>
                </div>

                {/* Banner de error visible en pantalla con causa exacta */}
                {paymentError && (
                  <div
                    id="payment-error-banner"
                    role="alert"
                    className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-950 space-y-1.5 shadow-xs mb-3 animate-in fade-in duration-200"
                  >
                    <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-rose-800">
                      <span className="text-sm">⚠️</span>
                      <span>{locale === 'es-ES' ? 'No se ha podido procesar el pago' : 'Payment could not be processed'}</span>
                    </div>
                    <p className="text-xs text-rose-800 font-semibold leading-relaxed">
                      {paymentError}
                    </p>
                    <p className="text-[11px] text-rose-600 leading-relaxed">
                      {locale === 'es-ES'
                        ? 'No se ha realizado ningún cobro en tu cuenta. Por favor, revisa los datos de tu tarjeta o autoriza la operación en la app de tu entidad bancaria.'
                        : 'No charge has been made to your account. Please check your card details or authorize the transaction in your bank app.'}
                    </p>
                  </div>
                )}

                <button 
                  type="button"
                  onClick={(e) => {
                    if (e?.preventDefault) e.preventDefault();
                    if (e?.stopPropagation) e.stopPropagation();
                    if (isProcessing || isSubmittingPaymentRef.current) return;

                    // Si no se han introducido correctamente los datos de pago, bloquear de inmediato
                    if (selectedPaymentMethodId === 'stripe_direct' && !isPaymentDataComplete) {
                      const msg = locale === 'es-ES'
                        ? 'Por favor, introduce correctamente todos los datos de tu tarjeta (número, fecha de caducidad y CVC) antes de pagar.'
                        : 'Please enter all your card details (card number, expiry date and CVC) correctly before paying.';
                      setPaymentError(msg);
                      toast.error(msg);
                      return;
                    }

                    if (selectedPaymentMethodId === 'stripe_direct') {
                      if (typeof stripeSubmitRef.current === 'function') {
                        stripeSubmitRef.current();
                      } else {
                        const form = document.getElementById('stripe-checkout-form');
                        if (form) {
                          form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: false }));
                        } else {
                          toast.error(
                            locale === 'es-ES'
                              ? 'La pasarela de pago seguro todavía se está preparando o faltan datos de entrega. Por favor, revisa los pasos anteriores.'
                              : 'Payment gateway is loading. Please check previous steps.'
                          );
                        }
                      }
                    } else {
                      handlePayment(e);
                    }
                  }}
                  disabled={isProcessing || isPaymentSubmitting || !isCheckoutReady}
                  className={`w-full bg-black text-white px-6 py-4 rounded-xl font-bold text-base hover:bg-neutral-800 disabled:opacity-50 disabled:bg-neutral-300 disabled:text-neutral-600 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 shadow-sm ${isProcessing || isPaymentSubmitting ? 'pointer-events-none cursor-wait select-none' : 'cursor-pointer'}`}
                >
                  {hasUnavailableItems ? (
                    <span>⚠️ Elimina prendas no disponibles</span>
                  ) : isProcessing || isPaymentSubmitting ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      <span>{t('processing_payment', 'Generando Pedido y Etiqueta...')}</span>
                    </>
                  ) : !isPaymentMethodValid ? (
                    <span className="flex items-center gap-1.5">
                      <span>💳</span>
                      <span>{locale === 'es-ES' ? 'Paso 1: Selecciona un método de pago' : 'Step 1: Select a payment method'}</span>
                    </span>
                  ) : selectedPaymentMethodId === 'stripe_direct' && !isPaymentDataComplete ? (
                    <span className="flex items-center gap-1.5">
                      <span>💳</span>
                      <span>{locale === 'es-ES' ? 'Completa los datos de tu tarjeta' : 'Complete card details'}</span>
                    </span>
                  ) : isPickupPoint && !isPickupValid ? (
                    <span className="flex items-center gap-1.5">
                      <span>📦</span>
                      <span>{locale === 'es-ES' ? 'Paso 3: Elige tu punto o taquilla InPost' : 'Step 3: Choose InPost locker or point'}</span>
                    </span>
                  ) : !isPickupPoint && !isAddressValid ? (
                    <span className="flex items-center gap-1.5">
                      <span>🏠</span>
                      <span>{locale === 'es-ES' ? 'Paso 3: Selecciona una dirección de entrega' : 'Step 3: Select delivery address'}</span>
                    </span>
                  ) : !acceptedTerms ? (
                    <span className="flex items-center gap-1.5">
                      <span>✍️</span>
                      <span>{locale === 'es-ES' ? 'Acepta los términos de venta' : 'Accept terms of sale'}</span>
                    </span>
                  ) : (
                    <span>{locale === 'es-ES' ? 'Pagar ahora' : locale === 'fr-FR' ? 'Payer maintenant' : 'Pay now'} · {formatCurrency(totalWithShipping)}</span>
                  )}
                </button>

                {isPaymentMethodValid && selectedPaymentMethodId === 'stripe_direct' && !isPaymentDataComplete && (
                  <p className="text-center text-xs text-amber-700 font-semibold mt-2.5">
                    {locale === 'es-ES' ? 'Introduce los datos de tu tarjeta bancaria arriba para habilitar el pago.' : 'Enter your card details above to enable payment.'}
                  </p>
                )}

                {!isPaymentMethodValid && (
                  <p className="text-center text-xs text-amber-700 font-semibold mt-2.5">
                    {locale === 'es-ES' ? 'Paso 1: Selecciona un método de pago arriba para proceder.' : 'Step 1: Select a payment method above to proceed.'}
                  </p>
                )}
                {isPaymentMethodValid && isPickupPoint && !isPickupValid && (
                  <p className="text-center text-xs text-amber-700 font-semibold mt-2.5">
                    {locale === 'es-ES' ? 'Paso 3: Elige una taquilla o punto InPost en el buscador arriba.' : 'Step 3: Choose an InPost locker or pickup point above.'}
                  </p>
                )}
                {isPaymentMethodValid && !isPickupPoint && !isAddressValid && (
                  <p className="text-center text-xs text-amber-700 font-semibold mt-2.5">
                    {locale === 'es-ES' ? 'Paso 3: Selecciona o añade una dirección de entrega a domicilio.' : 'Step 3: Please select or add a shipping address above.'}
                  </p>
                )}
                {isPaymentMethodValid && isDeliveryDestinationValid && !acceptedTerms && (
                  <p className="text-center text-xs text-amber-700 font-semibold mt-2.5">
                    {locale === 'es-ES' ? 'Marca la casilla de aceptación de Condiciones y Devoluciones para habilitar el pago.' : 'Check the terms agreement box to enable payment.'}
                  </p>
                )}
                {hasUnavailableItems && (
                  <p className="text-center text-xs text-rose-600 font-medium mt-2">
                    Tu cesta contiene prendas no disponibles o eliminadas. Regresa a la cesta para limpiarla.
                  </p>
                )}
                
                <p className="text-center text-xs text-gray-500 mt-4 flex items-center justify-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                  {translate('Pago 100% seguro. Tus datos están cifrados y protegidos.')}
                </p>
                <div className="mt-3 p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-center text-[11px] text-gray-500 leading-relaxed">
                  <span>ℹ️ </span>
                  <span>
                    {returnCostPolicy === 'store'
                      ? (locale === 'es-ES'
                          ? `En devoluciones por desistimiento (${withdrawalDays} días), los gastos de envío son gratuitos y asumidos por la tienda.`
                          : locale === 'fr-FR'
                          ? `En cas de retour (${withdrawalDays} jours), les frais d'expédition sont gratuits et pris en charge par la boutique.`
                          : `In case of returns (${withdrawalDays} days), shipping costs are free and covered by the store.`)
                      : (locale === 'es-ES'
                          ? `En devoluciones por desistimiento (${withdrawalDays} días), los gastos de envío corren a cuenta del comprador (art. 108.1 TRLGDCU).`
                          : locale === 'fr-FR'
                          ? `En cas de retour (${withdrawalDays} jours), les frais de retour sont à la charge de l'acheteur.`
                          : `In case of returns (${withdrawalDays} days), return shipping costs are borne by the buyer.`)}
                  </span>
                </div>

                <p className="text-center text-[11px] text-gray-400 mt-2.5 leading-relaxed">
                  {locale === 'es-ES' ? (
                    <>
                      Al pulsar Pagar confirmas haber leído y aceptas nuestros{' '}
                      <Link href={`/${locale}/terms`} target="_blank" className="underline hover:text-gray-900 transition-colors">
                        Términos de Compra
                      </Link>{' '}
                      y nuestra{' '}
                      <Link href={`/${locale}/privacy`} target="_blank" className="underline hover:text-gray-900 transition-colors">
                        Política de Privacidad
                      </Link>.
                    </>
                  ) : locale === 'fr-FR' ? (
                    <>
                      En payant, vous acceptez nos{' '}
                      <Link href={`/${locale}/terms`} target="_blank" className="underline hover:text-gray-900 transition-colors">
                        Conditions Générales
                      </Link>{' '}
                      et notre{' '}
                      <Link href={`/${locale}/privacy`} target="_blank" className="underline hover:text-gray-900 transition-colors">
                        Politique de Confidentialité
                      </Link>.
                    </>
                  ) : (
                    <>
                      By paying you agree to our{' '}
                      <Link href={`/${locale}/terms`} target="_blank" className="underline hover:text-gray-900 transition-colors">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link href={`/${locale}/privacy`} target="_blank" className="underline hover:text-gray-900 transition-colors">
                        Privacy Policy
                      </Link>.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* PANTALLA COMPLETA DE PROCESANDO PAGO SUPERPUESTA */}
      {(isProcessing || isPaymentSubmitting) && (
        <div 
          className="fixed inset-0 z-[99999] pointer-events-auto bg-white flex flex-col items-center justify-center p-6 text-center select-none cursor-wait transition-all duration-300"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onTouchStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
        >
          <div className="max-w-md w-full text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="mx-auto w-16 h-16 rounded-full bg-neutral-900 flex items-center justify-center text-white shadow-xl">
              <svg className="animate-spin h-8 w-8 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold text-neutral-900 tracking-tight">
                {locale === 'es-ES' ? 'Procesando pago...' : locale === 'fr-FR' ? 'Paiement en cours...' : 'Processing payment...'}
              </h2>
              <p className="text-sm text-neutral-500 max-w-sm mx-auto leading-relaxed">
                {locale === 'es-ES'
                  ? 'Conectando con tu entidad bancaria. Por favor, no cierres ni recargues esta ventana hasta que se confirme tu pedido.'
                  : locale === 'fr-FR'
                  ? 'Connexion avec votre banque. Veuillez ne pas fermer ni actualiser cette page.'
                  : 'Connecting to your bank. Please do not close or refresh this page until your order is confirmed.'}
              </p>
            </div>
            <div className="pt-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-700 bg-neutral-100 py-2 px-4 rounded-full border border-neutral-200/80">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>{locale === 'es-ES' ? 'Pasarela de pago cifrada · Transacción en curso' : 'Encrypted payment gateway · Transaction in progress'}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
