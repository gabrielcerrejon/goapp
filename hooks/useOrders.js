"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getOrdersRealtime, isOrderStripeConfirmed } from '@/services/orders';

export default function useOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let unsubscribe;

    if (user?.uid) {
      if (!orders || orders.length === 0) {
        let cachedOrders = null;
        if (typeof window !== 'undefined') {
          try {
            const raw = sessionStorage.getItem(`user_orders_cache_${user.uid}`);
            if (raw) cachedOrders = JSON.parse(raw);
          } catch (e) {}
        }
        if (cachedOrders && Array.isArray(cachedOrders) && cachedOrders.length > 0) {
          const confirmed = cachedOrders.filter(isOrderStripeConfirmed);
          setOrders(confirmed);
          setIsLoading(false);
        } else {
          setIsLoading(true);
        }
      }
      unsubscribe = getOrdersRealtime(
        user.uid,
        (data) => {
          const confirmed = Array.isArray(data) ? data.filter(isOrderStripeConfirmed) : [];
          setOrders(confirmed);
          setIsLoading(false);
          setError(null);
          if (typeof window !== 'undefined') {
            try {
              sessionStorage.setItem(`user_orders_cache_${user.uid}`, JSON.stringify(confirmed));
            } catch (e) {}
          }
        },
        (err) => {
          console.error("Error fetching orders:", err);
          setError(err);
          setIsLoading(false);
        }
      );
    } else {
      setOrders([]);
      setIsLoading(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  return { orders, isLoading, error };
}
