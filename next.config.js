require('./lib/utils/nodeCompat');
const createNextIntlPlugin = require('next-intl/plugin');
 
const withNextIntl = createNextIntlPlugin('./i18n.js');
 
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  compress: true,
  swcMinify: true,
  experimental: {
    serverComponentsExternalPackages: ['firebase-admin', 'handlebars'],
    optimizePackageImports: ['lucide-react', '@dnd-kit/core', '@dnd-kit/sortable', 'gsap'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
      { protocol: 'https', hostname: 'storage.googleapis.com' },
      { protocol: 'https', hostname: '**.googleusercontent.com' },
    ],
  },
  webpack: (config, { isServer, nextRuntime }) => {
    config.resolve.symlinks = false;
    if (!isServer) {
      config.resolve.fallback = {
        ...(config.resolve.fallback || {}),
        fs: false,
        net: false,
        tls: false,
        child_process: false,
      };
    }
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      handlebars: 'handlebars/dist/cjs/handlebars.js',
    };
    config.ignoreWarnings = [
      ...(config.ignoreWarnings || []),
      { module: /node_modules[\\/]handlebars/ },
    ];
    config.infrastructureLogging = {
      level: 'error',
    };
    if (nextRuntime === 'edge') {
      config.devtool = false;
    }
    return config;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=(), payment=(self "https://js.stripe.com")',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: process.env.NODE_ENV === 'production'
              ? 'public, max-age=31536000, immutable'
              : 'no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/(images|icons|fonts)/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/:locale(es-ES|en-US|fr-FR)/catalog',
        destination: '/:locale/categories',
        permanent: false,
      },
      {
        source: '/catalog',
        destination: '/categories',
        permanent: false,
      },
      {
        source: '/:locale(es-ES|en-US|fr-FR)/collections',
        destination: '/:locale/categories',
        permanent: false,
      },
      {
        source: '/collections',
        destination: '/categories',
        permanent: false,
      },
      {
        source: '/:locale(es-ES|en-US|fr-FR)/collections/:slug',
        destination: '/:locale/categories/:slug',
        permanent: false,
      },
      {
        source: '/collections/:slug',
        destination: '/categories/:slug',
        permanent: false,
      },
      {
        source: '/:locale(es-ES|en-US|fr-FR)/brands',
        destination: '/:locale/marcas',
        permanent: false,
      },
      {
        source: '/brands',
        destination: '/marcas',
        permanent: false,
      },
      {
        source: '/:locale(es-ES|en-US|fr-FR)/brands/:slug((?!.*\\.[^/]+$).*)',
        destination: '/:locale/marcas/:slug',
        permanent: false,
      },
      {
        source: '/brands/:slug((?!.*\\.[^/]+$).*)',
        destination: '/marcas/:slug',
        permanent: false,
      },
      {
        source: '/:locale(es-ES|en-US|fr-FR)/brand/:slug((?!.*\\.[^/]+$).*)',
        destination: '/:locale/marcas/:slug',
        permanent: false,
      },
      {
        source: '/brand/:slug((?!.*\\.[^/]+$).*)',
        destination: '/marcas/:slug',
        permanent: false,
      },
    ];
  },
};
 
module.exports = withNextIntl(nextConfig);
