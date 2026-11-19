"use client";

import { useState, useEffect } from 'react';
import { getCategoriesRealtime } from '@/services/categories';

export default function useCategories(enabled = true) {
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }

    let unsubscribe;
    setIsLoading(true);

    unsubscribe = getCategoriesRealtime(
      (data) => {
        if (Array.isArray(data)) {
          setCategories(data);
        }
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        console.error("Error fetching categories:", err);
        setError(err);
        setIsLoading(false);
      }
    );

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [enabled]);

  return { categories, isLoading, error };
}
