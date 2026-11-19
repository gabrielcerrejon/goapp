"use client";

import React, { useState, useEffect } from 'react';
import BrandsShowcase from '@/components/storefront/BrandsShowcase';
import { getBrandsSettings, DEFAULT_BRANDS_CONFIG } from '@/services/brandsPage';
import { getHomepage } from '@/services/homepage';
import { getCachedBrandBackgrounds } from '@/services/brandBackgrounds';

export default function MarcasHubPage() {
  const [config, setConfig] = useState(DEFAULT_BRANDS_CONFIG);

  useEffect(() => {
    getBrandsSettings('published')
      .then((brandsCfg) => {
        if (brandsCfg) {
          setConfig({
            ...DEFAULT_BRANDS_CONFIG,
            ...brandsCfg,
          });
        }
      })
      .catch(() => {});

    const handlePublished = (e) => {
      if (e.detail) setConfig(e.detail);
    };
    window.addEventListener('brands_page_published', handlePublished);
    return () => {
      window.removeEventListener('brands_page_published', handlePublished);
    };
  }, []);

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-[#060A14] text-neutral-900 dark:text-white transition-colors duration-300">
      {/* Main Brands Showcase */}
      <main>
        <BrandsShowcase 
          title={config.title}
          subtitle={config.subtitle}
          badge={config.badge}
          showSearch={config.showSearch !== false}
          showFilters={config.showFilters !== false}
          isStandalone={true}
        />
      </main>
    </div>
  );
}
