"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getCustomOrdersRealtime } from '@/services/customOrders';

export default function useCustomOrders() {
  const { user } = useAuth();
  const [customOrders, setCustomOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let unsubscribe;

    if (user?.uid) {
      setIsLoading(true);
      unsubscribe = getCustomOrdersRealtime(
        user,
        (data) => {
          setCustomOrders(data || []);
          setIsLoading(false);
          setError(null);
        },
        (err) => {
          console.warn('[useCustomOrders] Listener warning:', err?.message);
          setError(err);
          setIsLoading(false);
        }
      );
    } else {
      setCustomOrders([]);
      setIsLoading(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  return { customOrders, isLoading, error };
}
