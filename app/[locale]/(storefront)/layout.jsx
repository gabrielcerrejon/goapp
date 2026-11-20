"use client";

import { useEffect } from 'react';
import Header from '@/components/storefront/Header';
import Footer from '@/components/storefront/Footer';
import { useStoreConfig } from '@/contexts/StoreConfigContext';

export default function StorefrontLayout({ children }) {
  const storeConfig = useStoreConfig();

  useEffect(() => {
    if (typeof document !== 'undefined' && storeConfig?.storeName) {
      document.title = storeConfig.storeName;
    }
  }, [storeConfig?.storeName]);

  return (
    <div className="ygt-interactive-typography flex flex-col w-full min-w-full min-h-screen bg-background text-foreground transition-colors duration-300">
      <Header />
      <main className="w-full flex-grow flex flex-col bg-background text-foreground transition-colors duration-300">
        {children}
      </main>
      <Footer />
    </div>
  );
}
