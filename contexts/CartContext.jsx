"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase/client';
import { doc, getDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import {
  getCartItemsRealtime,
  addToCart as addToCartService,
  updateCartItemQuantity as updateCartItemQuantityService,
  removeFromCart as removeFromCartService,
  clearCart as clearCartService,
  updateCartItemSelection as updateCartItemSelectionService,
  selectAllCartItems as selectAllCartItemsService,
  removePurchasedItems as removePurchasedItemsService
} from '@/services/cart';
import toast from 'react-hot-toast';
import { savePostLoginReturn } from '@/lib/utils/postLoginRedirect';
import { getPublicProducts } from '@/services/products';

const CartContext = createContext(null);

// Caché en memoria para evitar llamadas redundantes a getDoc(products, id)
const productMemoryCache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora en memoria

async function fetchProductCached(productId) {
  if (!productId) return null;
  const now = Date.now();
  const cached = productMemoryCache.get(productId);
  if (cached && (now - cached.timestamp < CACHE_TTL_MS)) {
    return cached.data;
  }

  if (isDevMode()) {
    const p = devAdapter.getDoc('products', productId);
    if (p) productMemoryCache.set(productId, { data: p, timestamp: now });
    return p || null;
  }

  try {
    const publicList = await getPublicProducts().catch(() => []);
    if (Array.isArray(publicList) && publicList.length > 0) {
      const found = publicList.find((p) => p.id === productId);
      if (found) {
        productMemoryCache.set(productId, { data: found, timestamp: now });
        return found;
      }
    }
  } catch (err) {
    console.warn('[CartContext] Error finding product from public list:', productId, err.message);
  }

  if (!db) return null;

  try {
    const snap = await getDoc(doc(db, 'products', productId));
    if (snap.exists()) {
      const data = { id: snap.id, ...snap.data() };
      productMemoryCache.set(productId, { data, timestamp: now });
      return data;
    }
  } catch (err) {
    console.warn('[CartContext] Error fetching product for cart:', productId, err.message);
  }
  return null;
}

async function enrichCartItemsCached(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];

  const now = Date.now();
  const RESERVATION_DAYS = 7;
  const RESERVATION_MS = RESERVATION_DAYS * 24 * 60 * 60 * 1000;

  const productIds = [...new Set(rawItems.map(i => i.productId).filter(Boolean))];
  const productsMap = {};

  await Promise.all(
    productIds.map(async (id) => {
      const p = await fetchProductCached(id);
      if (p) productsMap[id] = p;
    })
  );

  return rawItems.map(item => {
    const product = productsMap[item.productId];

    if (!product) {
      return {
        ...item,
        isAvailable: false,
        isDeleted: true,
        errorReason: 'Prenda eliminada del catálogo',
        countdownText: null,
        canCheckout: false,
      };
    }

    if (product.active === false) {
      return {
        ...item,
        isAvailable: false,
        isInactive: true,
        errorReason: 'Prenda no disponible actualmente',
        countdownText: null,
        canCheckout: false,
      };
    }

    let isOutOfStock = false;
    let stockReason = null;
    let availableUnits = 99;
    const optVal = item.reservedOptionValue || item.options?.[0]?.value || null;

    if (Array.isArray(product.options) && product.options.length > 0 && optVal) {
      const option = product.options.find(o => o.value === optVal);
      if (!option) {
        isOutOfStock = true;
        stockReason = `Talla "${optVal}" agotada`;
        availableUnits = 0;
      } else {
        const optionStock = Math.max(0, typeof option.totalStock === 'number' ? option.totalStock : (typeof option.stock === 'number' ? option.stock : 99));
        availableUnits = Math.max(0, optionStock);
        if (availableUnits <= 0) {
          isOutOfStock = true;
          stockReason = `Talla "${optVal}" agotada`;
        }
      }
    } else {
      const productStock = Math.max(0, typeof product.totalStock === 'number' ? product.totalStock : (typeof product.stock === 'number' ? product.stock : 99));
      availableUnits = Math.max(0, productStock);
      if (availableUnits <= 0) {
        isOutOfStock = true;
        stockReason = 'Agotado';
      }
    }

    if (isOutOfStock) {
      return {
        ...item,
        quantity: item.quantity || 1,
        maxStock: 0,
        stock: 0,
        isAvailable: false,
        isOutOfStock: true,
        errorReason: stockReason || 'Agotado',
        countdownText: null,
        canCheckout: false,
      };
    }

    const currentQty = Number(item.quantity) || 1;
    const clampedQty = Math.max(1, Math.min(availableUnits, currentQty));
    const hasStockOverflow = currentQty > availableUnits;

    const expiresAt = item.expiresAt
      ? item.expiresAt
      : (item.updatedAt ? new Date(item.updatedAt).getTime() + RESERVATION_MS : now + RESERVATION_MS);

    const remainingMs = expiresAt - now;

    if (remainingMs <= 0) {
      return {
        ...item,
        quantity: clampedQty,
        maxStock: availableUnits,
        stock: availableUnits,
        isAvailable: false,
        isExpired: true,
        errorReason: 'Reserva caducada (máx. 7 días)',
        countdownText: 'Caducado',
        canCheckout: false,
      };
    }

    const days = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
    const hours = Math.floor((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 1000));
    const minutes = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));

    let countdownText = '';
    if (days > 0) {
      countdownText = `${days}d ${hours}h`;
    } else if (hours > 0) {
      countdownText = `${hours}h ${minutes}m`;
    } else {
      countdownText = `${Math.max(1, minutes)}m`;
    }

    const livePrice = typeof product.price === 'number' ? product.price : item.price;
    const liveImage = (product.images && product.images[0]) || item.image;
    const isSelected = item.selectedForCheckout !== false;

    return {
      ...item,
      quantity: clampedQty,
      maxStock: availableUnits,
      stock: availableUnits,
      price: livePrice,
      image: liveImage,
      name: product.name || item.name,
      isAvailable: true,
      hasStockOverflow,
      errorReason: hasStockOverflow ? `Cantidad ajustada al stock disponible (${availableUnits})` : null,
      countdownText,
      remainingMs,
      canCheckout: true,
      selectedForCheckout: isSelected,
    };
  });
}

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const autoCloseTimerRef = useRef(null);
  const pendingActionsRef = useRef(new Set());
  const actionQueueRef = useRef(new Map());
  const itemsRef = useRef([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const uid = user?.uid || 'guest';

  const openCart = useCallback((autoCloseSeconds = null) => {
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    setIsCartOpen(true);
    if (autoCloseSeconds && autoCloseSeconds > 0) {
      autoCloseTimerRef.current = setTimeout(() => {
        setIsCartOpen(false);
      }, autoCloseSeconds * 1000);
    }
  }, []);

  const closeCart = useCallback(() => {
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    setIsCartOpen(false);
  }, []);

  const toggleCart = useCallback(() => {
    setIsCartOpen(prev => !prev);
  }, []);

  // SINGLETON LISTENER: Un único listener para toda la aplicación
  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);

    const unsubscribe = getCartItemsRealtime(
      uid,
      async (rawData) => {
        if (isCancelled) return;
        try {
          const enriched = await enrichCartItemsCached(rawData);
          if (!isCancelled) {
            setItems(enriched);
            setIsLoading(false);
          }
        } catch (err) {
          console.error('[CartContext] Error enriqueciendo cesta:', err);
          if (!isCancelled) {
            setItems(rawData);
            setIsLoading(false);
          }
        }
      },
      (err) => {
        console.error('[CartContext] Error fetching cart items:', err);
        if (!isCancelled) setIsLoading(false);
      }
    );

    return () => {
      isCancelled = true;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [uid]);

  const itemCount = useMemo(() => items.reduce((sum, item) => sum + (item.quantity || 0), 0), [items]);
  const hasUnavailableItems = useMemo(() => items.some(item => item.isAvailable === false), [items]);
  const selectedItems = useMemo(() => items.filter(item => item.selectedForCheckout !== false && item.isAvailable !== false), [items]);
  const unselectedItems = useMemo(() => items.filter(item => item.selectedForCheckout === false && item.isAvailable !== false), [items]);
  const selectedItemCount = useMemo(() => selectedItems.reduce((sum, item) => sum + (item.quantity || 0), 0), [selectedItems]);
  const selectedSubtotal = useMemo(() => selectedItems.reduce(
    (acc, item) => acc + ((item.price || 0) * (item.quantity || 1)),
    0
  ), [selectedItems]);
  const availableItems = useMemo(() => items.filter(i => i.isAvailable !== false), [items]);
  const allAvailableSelected = useMemo(() => availableItems.length > 0 && availableItems.every(i => i.selectedForCheckout !== false), [availableItems]);

  const addItem = useCallback(async (productId, variantId, quantity = 1, productData = {}) => {
    // Si el usuario no ha iniciado sesión, bloquear adición y redirigir al login guardando ubicación y scroll
    if (!user) {
      if (typeof window !== 'undefined') {
        const loginUrl = savePostLoginReturn();
        toast('Inicia sesión para añadir prendas a tu cesta', { icon: '🔒' });
        window.location.href = loginUrl;
      }
      return { error: 'AUTH_REQUIRED' };
    }

    let cartItemId = variantId;
    if (!cartItemId) {
      if (productData.options && productData.options.length > 0) {
        const optionsHash = productData.options.map(o => o.value).join('-');
        cartItemId = `${productId}_${optionsHash}`;
      } else {
        cartItemId = productId;
      }
    }

    // Serializar peticiones por ítem para procesar clics rápidos sin perder ninguno ni desincronizar stock
    const previousPromise = actionQueueRef.current.get(cartItemId) || Promise.resolve();

    const currentTask = previousPromise.then(async () => {
      const now = Date.now();
      const currentItems = itemsRef.current || [];
      const existingItem = currentItems.find(i => (i.variantId === cartItemId || i.id === cartItemId));
      const currentQtyInCart = existingItem ? (existingItem.quantity || 0) : 0;

      // Determinar stock límite real físico estricto
      let stockLimit = 99;
      if (typeof productData.availableStock === 'number') {
        stockLimit = productData.availableStock;
      } else if (typeof productData.stock === 'number') {
        stockLimit = productData.stock;
      } else if (typeof productData.options?.[0]?.stock === 'number') {
        stockLimit = productData.options[0].stock;
      } else if (typeof existingItem?.maxStock === 'number') {
        stockLimit = existingItem.maxStock;
      }

      if (currentQtyInCart >= stockLimit) {
        toast.error(`Has alcanzado el stock disponible (${stockLimit} unidades máx.)`);
        return { error: 'STOCK_LIMIT_REACHED' };
      }

      const requestedTotal = currentQtyInCart + quantity;
      let quantityToAdd = quantity;
      if (requestedTotal > stockLimit) {
        quantityToAdd = Math.max(0, stockLimit - currentQtyInCart);
        if (quantityToAdd <= 0) {
          toast.error(`No hay más unidades en stock (${stockLimit} máx.)`);
          return { error: 'STOCK_LIMIT_REACHED' };
        }
        toast(`Solo se añadieron ${quantityToAdd} unidad(es) por límite de stock.`, { icon: '⚠️' });
      }

      const targetQty = currentQtyInCart + quantityToAdd;

      // Actualización inmediata en estado
      setItems((prev) => {
        const existingIndex = prev.findIndex(i => (i.variantId === cartItemId || i.id === cartItemId));
        let updated;
        if (existingIndex !== -1) {
          const copy = [...prev];
          const prevItem = copy[existingIndex];
          copy[existingIndex] = {
            ...prevItem,
            ...productData,
            quantity: targetQty,
            maxStock: stockLimit,
            selectedForCheckout: true,
            isAvailable: true,
            errorReason: null,
            updatedAt: new Date(now).toISOString(),
          };
          updated = copy;
        } else {
          updated = [
            ...prev,
            {
              id: cartItemId,
              productId,
              variantId: cartItemId,
              quantity: targetQty,
              maxStock: stockLimit,
              name: productData.name || 'Prenda',
              price: productData.price || 0,
              image: (productData.images && productData.images[0]) || productData.image || '',
              selectedForCheckout: true,
              isAvailable: true,
              errorReason: null,
              canCheckout: true,
              addedAt: now,
              updatedAt: new Date(now).toISOString(),
              ...productData,
            }
          ];
        }
        itemsRef.current = updated;
        return updated;
      });

      if (!productData?.skipAutoOpenCart) {
        openCart();
      }

      try {
        await addToCartService(uid, cartItemId, productId, quantityToAdd, {
          ...productData,
          availableStock: stockLimit,
          stock: stockLimit,
          selectedForCheckout: true,
        });
      } catch (err) {
        console.warn('[CartContext.addItem] Error guardando carrito:', err?.message);
        if (err?.message?.includes('Demasiadas solicitudes') || err?.message?.includes('Rate limit')) {
          toast.error('Has realizado muchas solicitudes seguidas. Espera un momento.');
        } else if (err?.message?.includes('stock') || err?.message?.includes('Agotado')) {
          toast.error(err.message || 'Stock insuficiente');
        }
      }
    }).catch(err => {
      console.warn('[CartContext.addItem] Error en cola de adición:', err);
    });

    actionQueueRef.current.set(cartItemId, currentTask);
    return currentTask;
  }, [openCart, uid]);

  const updateQuantity = useCallback(async (variantId, quantity) => {
    const targetItem = items.find(i => (i.variantId === variantId || i.id === variantId));
    const previousQuantity = targetItem ? targetItem.quantity : 1;
    const maxStock = typeof targetItem?.maxStock === 'number'
      ? targetItem.maxStock
      : (typeof targetItem?.stock === 'number' ? targetItem.stock : 99);
    const safeQty = Math.max(1, Math.min(maxStock, parseInt(quantity, 10) || 1));

    if (quantity > maxStock) {
      toast(`Stock máximo alcanzado (${maxStock} uds.)`, { icon: '⚠️' });
    }

    if (safeQty === previousQuantity && quantity === safeQty) {
      return;
    }

    // Actualización optimista inmediata en UI
    setItems((prev) => prev.map(item => {
      if (item.variantId === variantId || item.id === variantId) {
        return { ...item, quantity: safeQty };
      }
      return item;
    }));

    // Serializar peticiones por ítem para procesar clics rápidos sin colisiones ni desincronización
    const previousPromise = actionQueueRef.current.get(variantId) || Promise.resolve();

    const currentTask = previousPromise.then(async () => {
      try {
        const res = await updateCartItemQuantityService(uid, variantId, safeQty);
        if (res?.rateLimited) {
          toast.error('Operación demasiado rápida. Espera un momento.');
        } else if (res?.error) {
          toast.error(res.error);
          setItems(prev => prev.map(item => {
            if (item.variantId === variantId || item.id === variantId) {
              return { ...item, quantity: previousQuantity };
            }
            return item;
          }));
        }
      } catch (err) {
        console.warn('[CartContext.updateQuantity] Error actualizando cantidad:', err);
        if (err?.message?.includes('Demasiadas solicitudes') || err?.message?.includes('Rate limit')) {
          toast.error('Operación demasiado rápida. Espera un momento.');
        } else {
          toast.error(err.message || 'Error al actualizar cantidad');
        }
        setItems(prev => prev.map(item => {
          if (item.variantId === variantId || item.id === variantId) {
            return { ...item, quantity: previousQuantity };
          }
          return item;
        }));
      }
    }).catch(err => {
      console.warn('[CartContext.updateQuantity] Error en cola:', err);
    });

    actionQueueRef.current.set(variantId, currentTask);
    return currentTask;
  }, [items, uid]);

  const removeItem = useCallback(async (variantId) => {
    setItems((prev) => prev.filter(item => !(item.variantId === variantId || item.id === variantId)));
    return removeFromCartService(uid, variantId);
  }, [uid]);

  const removeUnavailableItems = useCallback(async () => {
    const unavailable = items.filter(i => i.isAvailable === false);
    for (const item of unavailable) {
      await removeFromCartService(uid, item.variantId || item.id);
    }
  }, [items, uid]);

  const toggleItemSelection = useCallback(async (variantId, isSelected) => {
    const selected = Boolean(isSelected);
    setItems(prev => prev.map(item => {
      if (item.variantId === variantId || item.id === variantId) {
        return { ...item, selectedForCheckout: selected };
      }
      return item;
    }));
    await updateCartItemSelectionService(uid, variantId, selected);
  }, [uid]);

  const selectAll = useCallback(async (isSelected) => {
    const selected = Boolean(isSelected);
    setItems(prev => prev.map(item => ({
      ...item,
      selectedForCheckout: item.isAvailable !== false ? selected : false
    })));
    await selectAllCartItemsService(uid, selected);
  }, [uid]);

  const removePurchased = useCallback(async (purchasedIds) => {
    if (Array.isArray(purchasedIds) && purchasedIds.length > 0) {
      const idSet = new Set(purchasedIds);
      setItems(prev => prev.filter(i => !(idSet.has(i.variantId) || idSet.has(i.id))));
    }
    await removePurchasedItemsService(uid, purchasedIds);
  }, [uid]);

  const clear = useCallback(async () => {
    return clearCartService(uid);
  }, [uid]);

  const value = useMemo(() => ({
    items,
    selectedItems,
    unselectedItems,
    selectedItemCount,
    selectedSubtotal,
    allAvailableSelected,
    toggleItemSelection,
    selectAll,
    removePurchased,
    addItem,
    updateQuantity,
    removeItem,
    removeUnavailableItems,
    hasUnavailableItems,
    clear,
    isLoading,
    itemCount,
    isCartOpen,
    isOpen: isCartOpen,
    openCart,
    closeCart,
    toggleCart,
  }), [
    items, selectedItems, unselectedItems, selectedItemCount,
    selectedSubtotal, allAvailableSelected, toggleItemSelection, selectAll,
    removePurchased, addItem, updateQuantity, removeItem, removeUnavailableItems,
    hasUnavailableItems, clear, isLoading, itemCount, isCartOpen, openCart,
    closeCart, toggleCart
  ]);

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCartContext() {
  return useContext(CartContext);
}
