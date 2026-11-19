"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  getWishlistRealtime,
  addToWishlist as addToWishlistService,
  removeFromWishlist as removeFromWishlistService
} from '@/services/wishlist';

export default function useWishlist() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const getUid = () => user?.uid || 'guest';

  useEffect(() => {
    let unsubscribe;
    setIsLoading(true);

    unsubscribe = getWishlistRealtime(
      getUid(),
      (data) => {
        setItems(data);
        setIsLoading(false);
      },
      (err) => {
        console.error("Error fetching wishlist items:", err);
        setIsLoading(false);
      }
    );

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  const addItem = async (productId) => {
    return addToWishlistService(getUid(), productId);
  };

  const removeItem = async (productId) => {
    return removeFromWishlistService(getUid(), productId);
  };

  const toggleItem = async (productId) => {
    if (isInWishlist(productId)) {
      return removeItem(productId);
    } else {
      return addItem(productId);
    }
  };

  const isInWishlist = (productId) => {
    return items.some(item => item.id === productId);
  };

  return { items, addItem, removeItem, toggleItem, isInWishlist, isLoading };
}
