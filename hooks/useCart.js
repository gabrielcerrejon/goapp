"use client";

import { useCartContext } from '@/contexts/CartContext';

// Funciones utilitarias globales mantenidas para compatibilidad
export function openCart(autoCloseSeconds = null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('open_cart', { detail: { autoCloseSeconds } }));
  }
}

export function closeCart() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('close_cart'));
  }
}

export function toggleCart() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('toggle_cart'));
  }
}

export default function useCart() {
  const context = useCartContext();
  if (context) return context;

  // Fallback seguro si se usa fuera de CartProvider
  return {
    items: [],
    selectedItems: [],
    unselectedItems: [],
    selectedItemCount: 0,
    selectedSubtotal: 0,
    allAvailableSelected: false,
    toggleItemSelection: () => {},
    selectAll: () => {},
    removePurchased: () => {},
    addItem: async () => ({ success: false }),
    updateQuantity: async () => {},
    removeItem: async () => {},
    removeUnavailableItems: async () => {},
    hasUnavailableItems: false,
    clear: async () => {},
    isLoading: false,
    itemCount: 0,
    isCartOpen: false,
    isOpen: false,
    openCart: () => {},
    closeCart: () => {},
    toggleCart: () => {},
  };
}
