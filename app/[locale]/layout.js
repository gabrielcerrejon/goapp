import { Suspense } from 'react';
import AuthContextProvider from "@/contexts/AuthContext";
import { Toaster } from 'react-hot-toast';
import '../globals.css';

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0A0E17' },
  ],
};

import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { unstable_cache } from 'next/cache';
import { CurrencyProvider } from "@/contexts/CurrencyContext";
import { CartProvider } from "@/contexts/CartContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import SmoothScroll from "@/components/motion/SmoothScroll";
import { adminDB } from "@/lib/firebase/admin";
import defaultStoreConfig, { sanitizeLegacyFiscalData } from "@/config/store.config";
import { StoreConfigProvider } from "@/contexts/StoreConfigContext";
import { CookieConsentProvider } from "@/contexts/CookieConsentContext";
import CookieBanner from "@/components/cookies/CookieBanner";
import CookieSettingsModal from "@/components/cookies/CookieSettingsModal";
import FlyToCartOverlay from "@/components/motion/FlyToCartOverlay";
import AdminCartBlockedModal from "@/components/admin/AdminCartBlockedModal";
import NavigationProgressBar from "@/components/shared/NavigationProgressBar";
import BrandRouteLoader from "@/components/shared/BrandRouteLoader";
import VariableFontReactiveController from "@/components/motion/VariableFontReactiveController";
import MicroInteractionsController from "@/components/motion/MicroInteractionsController";
import LazyFloatingChatbot from '@/chatbot-module/components/LazyFloatingChatbot';
import WebSecurityShield from "@/components/security/WebSecurityShield";
import { PROJECT_FONTS_HREF } from '@/lib/editor/textStyle';

export function generateStaticParams() {
  return [
    { locale: 'es-ES' },
    { locale: 'en-US' },
    { locale: 'fr-FR' },
  ];
}

const fetchStoreConfigFromDB = async () => {
  try {
    if (!adminDB) return defaultStoreConfig;
    // Timeout resiliente de 2500ms para evitar falsos negativos en arranques en frío
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 2500));
    const firestorePromise = adminDB.collection('settings').doc('store_config').get();
    const snap = await Promise.race([firestorePromise, timeoutPromise]);
    if (snap && snap.exists) {
      const data = snap.data();
      return sanitizeLegacyFiscalData({
        ...defaultStoreConfig,
        ...data,
        updatedAt: data.updatedAt?._seconds ? data.updatedAt._seconds : (data.updatedAt || null),
      });
    }
  } catch (e) {
    console.warn("Failed to load initial store config:", e.message);
  }
  return defaultStoreConfig;
};

export const revalidate = 86400;

const getCachedStoreConfig = unstable_cache(
  fetchStoreConfigFromDB,
  ['store_config_cache_v6'],
  { revalidate: 86400, tags: ['store_config'] }
);

export async function generateMetadata({ params }) {
  const locale = params?.locale || 'es-ES';
  const config = await getCachedStoreConfig();
  const title = config.storeName || "YOU GOT THIS";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://yougotthis.app';
  const ogLocale = locale.replace('-', '_');

  const descByLocale = {
    'es-ES': `YOU GOT THIS - El videojuego de tu vida. Auditoría de hábitos y niveles reales.`,
    'en-US': `YOU GOT THIS - The game of your life. Habit audit and real progress levels.`,
    'fr-FR': `YOU GOT THIS - Le jeu de votre vie. Audit d'habitudes et niveaux réels.`
  };

  const ogDescByLocale = {
    'es-ES': `YOU GOT THIS - Gestión y seguimiento de niveles y hábitos personales.`,
    'en-US': `YOU GOT THIS - Personal habit levels and progress tracking.`,
    'fr-FR': `YOU GOT THIS - Suivi des niveaux et habitudes personnelles.`
  };

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: `%s | ${title}`,
    },
    description: descByLocale[locale] || descByLocale['es-ES'],
    icons: {
      icon: [
        { url: '/icon.svg', type: 'image/svg+xml', sizes: 'any' },
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
        { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
        { url: '/favicon-144x144.png', sizes: '144x144', type: 'image/png' },
        { url: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
      ],
      apple: [
        { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      ],
    },
    appleWebApp: {
      capable: true,
      title,
      statusBarStyle: 'default',
    },
    manifest: '/site.webmanifest',
    openGraph: {
      title: title,
      description: ogDescByLocale[locale] || ogDescByLocale['es-ES'],
      url: siteUrl,
      siteName: title,
      images: [
        {
          url: '/puro-reset-pantera-y-amigos.webp',
          width: 1200,
          height: 1200,
          alt: `${title} - La Pantera y Sus Amigos`,
        },
        {
          url: '/puro-reset-pantera-logo.jpg',
          width: 1000,
          height: 1000,
          alt: `${title} By Noxa Logotipo Oficial`,
        },
        {
          url: '/puro-reset-pantera.png',
          width: 921,
          height: 630,
          alt: `${title} Mascota Oficial`,
        },
      ],
      locale: ogLocale,
      type: 'website',
    },
  };
}

export default async function RootLayout({ children, params }) {
  const { locale } = params;
  // Sin llamada dinámica a cookies() para permitir SSG/ISR Edge Caching estático en Next.js.
  // La moneda y el tema se resuelven y sincronizan en el cliente (localStorage + Zero-FOUC script) sin saltos visuales.
  const initialCurrency = 'EUR';

  // Obtener la configuración de tienda de forma deduplicada y ultrarrápida
  const initialStoreConfig = await getCachedStoreConfig();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://puroreset.com';
  const storeName = initialStoreConfig.storeName || 'PURO RESET';

  // JSON-LD público general: usa únicamente identidad comercial, contacto y ubicación general,
  // sin exponer el DNI/NIF ni el domicilio fiscal privado en el HTML global ni mostrar marcadores "Por establecer".
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${siteUrl}/#organization`,
    name: storeName,
    url: siteUrl,
    logo: initialStoreConfig.logoUrl || `${siteUrl}/puro-reset-logo.png`,
    image: [
      `${siteUrl}/puro-reset-pantera-y-amigos.webp`,
      `${siteUrl}/puro-reset-pantera-logo.jpg`,
      `${siteUrl}/puro-reset-pantera-camiseta.jpg`,
      `${siteUrl}/puro-reset-pantera.png`,
    ],
    description: `${storeName} - Plataforma de comercio electrónico especializada en moda urbana, ropa técnica y streetwear de culto.`,
    ...(initialStoreConfig.contactPhone ? { telephone: initialStoreConfig.contactPhone } : {}),
    email: initialStoreConfig.legalEmail || 'info@puroreset.com',
    priceRange: '€€',
    address: {
      '@type': 'PostalAddress',
      addressLocality: initialStoreConfig.footerLocationText || 'Madrid',
      addressCountry: 'ES',
    },
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Catálogo de Moda Urbana & Streetwear',
      itemListElement: [
        {
          '@type': 'OfferCatalog',
          name: 'Hoodies & Sudaderas Heavyweight',
        },
        {
          '@type': 'OfferCatalog',
          name: 'Camisetas Gráficas & Vintage Wash',
        },
        {
          '@type': 'OfferCatalog',
          name: 'Marcas Oficiales (Nike, Adidas, Puma)',
        },
      ],
    },
  };

  // El tema claro es siempre el preset para visitantes y usuarios salvo cambio expreso en su perfil
  const savedTheme = 'light';
  const isDarkInitial = false;

  const messages = await getMessages();

  return (
    <html lang={locale} className={`w-full ${isDarkInitial ? 'dark' : ''}`} suppressHydrationWarning>
      <head>
        {/* Google Search Favicon & Logo Liso Specifications */}
        <link rel="icon" type="image/svg+xml" sizes="any" href="/icon.svg" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
        <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png" />
        <link rel="icon" type="image/png" sizes="144x144" href="/favicon-144x144.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content={storeName} />

        {/* Structured Data (Schema.org JSON-LD for Google & GEO) */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {/* Google Fonts preconnect & preload for Google Sans, Space Grotesk, Chivo, Inter, Exo 2 */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Chivo:ital,wght@0,400;0,700;0,900;1,700&family=Exo+2:ital,wght@0,600;0,700;0,800;0,900;1,700;1,800;1,900&family=Google+Sans:ital,wght@0,400..700;1,400..700&family=Inter:ital,wght@0,300..900;1,300..900&family=Space+Grotesk:wght@500;600;700&display=swap" />
        <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Chivo:ital,wght@0,400;0,700;0,900;1,700&family=Exo+2:ital,wght@0,600;0,700;0,800;0,900;1,700;1,800;1,900&family=Google+Sans:ital,wght@0,400..700;1,400..700&family=Inter:ital,wght@0,300..900;1,300..900&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
        {PROJECT_FONTS_HREF ? <link href={PROJECT_FONTS_HREF} rel="stylesheet" /> : null}
        {/* Stripe.js early loading & preconnect to minimize latency and avoid render blocking */}
        <link rel="preconnect" href="https://js.stripe.com" />
        <link rel="dns-prefetch" href="https://js.stripe.com" />
        <link rel="preconnect" href="https://api.stripe.com" />
        <link rel="dns-prefetch" href="https://api.stripe.com" />
        <script src="https://js.stripe.com/v3" async></script>
        {/* Script de prevención de flash de tema (Zero-FOUC Theme Script) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var path = window.location.pathname || '';
                  if (path.indexOf('/admin') !== -1) {
                    document.documentElement.classList.remove('dark');
                    document.documentElement.style.setProperty('--main-bg', '${initialStoreConfig.themeLightTone || "#ffffff"}');
                    document.documentElement.style.setProperty('--main-fg', '#09090b');
                    document.documentElement.style.colorScheme = 'light';
                    return;
                  }
                  var storedTheme = localStorage.getItem('store_theme');
                  var cookieMatch = document.cookie.match(/(?:^|; )store_theme=([^;]*)/);
                  var cookieTheme = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
                  var userExplicitChoice = storedTheme || cookieTheme;
                  var isValidChoice = userExplicitChoice === 'light' || userExplicitChoice === 'dark' || userExplicitChoice === 'system';
                  var saved = isValidChoice ? userExplicitChoice : '${savedTheme}';
                  var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
                  var isDark = saved === 'dark' || (saved === 'system' && prefersDark);
                  var lightTone = '${initialStoreConfig.themeLightTone || "#ffffff"}';
                  var darkTone = '${initialStoreConfig.themeDarkTone || "#09090b"}';
                  if (isDark) {
                    document.documentElement.classList.add('dark');
                    document.documentElement.style.setProperty('--main-bg', darkTone);
                    document.documentElement.style.setProperty('--main-fg', '#f4f4f5');
                    document.documentElement.style.colorScheme = 'dark';
                  } else {
                    document.documentElement.classList.remove('dark');
                    document.documentElement.style.setProperty('--main-bg', lightTone);
                    document.documentElement.style.setProperty('--main-fg', '#09090b');
                    document.documentElement.style.colorScheme = 'light';
                  }
                  var storedAccent = null;
                  try {
                    var acSearch = new URLSearchParams(window.location.search).get('accent');
                    if (acSearch) storedAccent = acSearch;
                  } catch(e) {}
                  if (!storedAccent) storedAccent = localStorage.getItem('ygt_accent_color');
                  if (!storedAccent) {
                    var acCookie = document.cookie.match(/(?:^|; )ygt_accent_color=([^;]*)/);
                    storedAccent = acCookie ? decodeURIComponent(acCookie[1]) : 'blue';
                  }
                  var accentFilters = {
                    blue: 'none',
                    emerald: 'hue-rotate(-40deg) saturate(0.96) brightness(0.98)',
                    violet: 'hue-rotate(64deg) saturate(1.06) brightness(0.98)',
                    rose: 'hue-rotate(148deg) saturate(1.1) brightness(0.98)',
                    gold: 'hue-rotate(-152deg) saturate(1.08) brightness(1.06)',
                    mono: 'grayscale(1) contrast(1.08) brightness(1.02)'
                  };
                  var accentMains = {
                    blue: '#0ea5e9',
                    emerald: '#10b981',
                    violet: '#8b5cf6',
                    rose: '#f43f5e',
                    gold: '#eab308',
                    mono: '#71717a'
                  };
                  var accentTokens = {
                    blue: ['#7dd3fc', '#38bdf8', '#0369a1', '#7dd3fc'],
                    emerald: ['#6ee7b7', '#34d399', '#047857', '#6ee7b7'],
                    violet: ['#c4b5fd', '#a78bfa', '#6d28d9', '#c4b5fd'],
                    rose: ['#fda4af', '#fb7185', '#be123c', '#fda4af'],
                    gold: ['#fde047', '#facc15', '#92400e', '#fde047'],
                    mono: ['#a1a1aa', '#71717a', '#3f3f46', '#d4d4d8']
                  };
                  if (storedAccent && accentFilters[storedAccent]) {
                    document.documentElement.dataset.accent = storedAccent;
                    document.documentElement.style.setProperty('--ygt-asset-filter', accentFilters[storedAccent]);
                    var tok = accentTokens[storedAccent];
                    if (tok) {
                      document.documentElement.style.setProperty('--ygt-accent-soft', tok[0]);
                      document.documentElement.style.setProperty('--ygt-accent-soft-end', tok[1]);
                      document.documentElement.style.setProperty('--ygt-accent-strong-light', tok[2]);
                      document.documentElement.style.setProperty('--ygt-accent-strong-dark', tok[3]);
                    }
                    var mainHex = accentMains[storedAccent];
                    if (mainHex) {
                      document.documentElement.style.setProperty('--ygt-cyl-main', mainHex);
                      var svgFav = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="' + mainHex + '"/></svg>';
                      var favHref = 'data:image/svg+xml,' + encodeURIComponent(svgFav);
                      var links = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
                      for (var i = 0; i < links.length; i++) {
                        links[i].setAttribute('type', 'image/svg+xml');
                        links[i].setAttribute('sizes', 'any');
                        links[i].setAttribute('href', favHref);
                      }
                    }
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="antialiased bg-background text-foreground w-full min-w-full min-h-screen overflow-x-hidden">
        <Suspense fallback={null}><NavigationProgressBar /></Suspense>
        <Suspense fallback={null}><BrandRouteLoader /></Suspense>
        <NextIntlClientProvider locale={locale} messages={messages}>
        <StoreConfigProvider initialConfig={initialStoreConfig}>
        <CookieConsentProvider>
        <AuthContextProvider>
        <ThemeProvider initialTheme={savedTheme}>
          <CurrencyProvider initialCurrency={initialCurrency}>
            <CartProvider>
              <SmoothScroll>
                {children}
              </SmoothScroll>
              <VariableFontReactiveController />
              <MicroInteractionsController />
              <CookieBanner />
              <CookieSettingsModal />
              <FlyToCartOverlay />
              <AdminCartBlockedModal />
              <WebSecurityShield />
              <Toaster position="bottom-right" />
              <LazyFloatingChatbot />
            </CartProvider>
          </CurrencyProvider>
        </ThemeProvider>
        </AuthContextProvider>
        </CookieConsentProvider>
        </StoreConfigProvider>
        </NextIntlClientProvider>
        </body>
    </html>
  );
}
