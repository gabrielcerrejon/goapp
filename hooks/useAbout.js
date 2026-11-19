"use client";

import { useEffect, useState } from 'react';
import { subscribeAbout, getCachedAboutInMemory, DEFAULT_ABOUT_PAGE } from '@/services/about';

export default function useAbout(mode = 'published') {
  const cached = getCachedAboutInMemory(mode);
  const [aboutData, setAboutData] = useState(() => cached || DEFAULT_ABOUT_PAGE);
  const [isLoading, setIsLoading] = useState(() => !cached);

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = subscribeAbout((data) => {
      if (isMounted && data) {
        setAboutData(data);
        setIsLoading(false);
      }
    }, mode);

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [mode]);

  return { aboutData, isLoading };
}
