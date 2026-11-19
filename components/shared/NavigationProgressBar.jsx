"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export default function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, setIsNavigating] = useState(false);
  const [progress, setProgress] = useState(0);

  // Completar y desvanecer la barra cuando la nueva ruta se ha montado
  useEffect(() => {
    if (isNavigating) {
      setProgress(100);
      const timer = setTimeout(() => {
        setIsNavigating(false);
        setProgress(0);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [pathname, searchParams]);

  // Interceptar clics en enlaces internos para feedback táctil instantáneo (0ms)
  useEffect(() => {
    const handleLinkClick = (e) => {
      // Si el evento fue cancelado, ignorar
      if (e.defaultPrevented) return;

      const anchor = e.target.closest('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href) return;
      
      // Ignorar anclas internas (#), enlaces de email/tel, descargas o target=_blank
      if (
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('javascript:') ||
        anchor.target === '_blank' ||
        anchor.hasAttribute('download') ||
        e.ctrlKey || e.metaKey || e.shiftKey || e.altKey
      ) {
        return;
      }

      try {
        const targetUrl = new URL(anchor.href, window.location.href);
        if (targetUrl.origin === window.location.origin) {
          const isSamePage = targetUrl.pathname === window.location.pathname && targetUrl.search === window.location.search;
          if (!isSamePage) {
            setIsNavigating(true);
            setProgress(30);
            setTimeout(() => setProgress((p) => (p > 0 && p < 70 ? 70 : p)), 100);
            setTimeout(() => setProgress((p) => (p > 0 && p < 90 ? 90 : p)), 300);
          }
        }
      } catch (err) {}
    };

    document.addEventListener('click', handleLinkClick, { capture: true });
    return () => document.removeEventListener('click', handleLinkClick, { capture: true });
  }, []);

  if (!isNavigating && progress === 0) return null;

  return (
    <div 
      className="fixed top-0 left-0 right-0 z-[99999] pointer-events-none h-[2.5px] bg-transparent"
      aria-hidden="true"
    >
      <div 
        className="h-full bg-gradient-to-r from-neutral-900 via-neutral-600 to-neutral-900 dark:from-white dark:via-neutral-300 dark:to-white transition-all ease-out shadow-[0_0_10px_rgba(0,0,0,0.3)] dark:shadow-[0_0_12px_rgba(255,255,255,0.7)]"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
          transitionDuration: progress === 100 ? '180ms' : '280ms',
        }}
      />
    </div>
  );
}
