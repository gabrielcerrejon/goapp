"use client";

import { useState, useEffect } from 'react';
import { subscribeCatalogSettings, DEFAULT_CATALOG_CONFIG } from '@/services/catalogSettings';

export default function useCatalogSettings(mode = 'published') {
  const [catalogConfig, setCatalogConfig] = useState(DEFAULT_CATALOG_CONFIG);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeCatalogSettings((config) => {
      setCatalogConfig(config || DEFAULT_CATALOG_CONFIG);
      setIsLoading(false);
    }, mode);

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [mode]);

  return { catalogConfig, isLoading };
}
