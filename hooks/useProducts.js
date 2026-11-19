"use client";

import { useState, useEffect } from 'react';
import { 
  getProductsRealtime, 
  getProductsByCategory, 
  getFeaturedProductsRealtime, 
  getFeaturedProducts,
  getOnDemandProductsRealtime 
} from '@/services/products';

export default function useProducts(categoryId = null, type = 'all', options = {}) {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(type && type !== 'none'));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!type || type === 'none') {
      setIsLoading(false);
      return;
    }

    let unsubscribe;

    const handleSuccess = (data) => {
      if (Array.isArray(data)) {
        const result = options.limit && options.limit > 0 ? data.slice(0, options.limit) : data;
        setProducts(result);
      }
      setIsLoading(false);
      setError(null);
    };

    const handleError = (err) => {
      console.error("Error fetching products:", err);
      setError(err);
      setIsLoading(false);
    };

    if (type === 'all') {
      unsubscribe = getProductsRealtime(categoryId, handleSuccess, handleError);
    } else if (type === 'featured') {
      unsubscribe = getFeaturedProductsRealtime(handleSuccess, handleError);
    } else if (type === 'on_demand' || type === 'custom_order') {
      unsubscribe = getOnDemandProductsRealtime(handleSuccess, handleError);
    } else if (type === 'category' && categoryId) {
      const fetchCategory = async () => {
        try {
          const byCat = await getProductsByCategory(categoryId);
          setProducts(byCat);
        } catch(e) {
          setError(e);
        } finally {
          setIsLoading(false);
        }
      };
      fetchCategory();
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [categoryId, type, options.limit]);

  return { products, isLoading, error };
}
