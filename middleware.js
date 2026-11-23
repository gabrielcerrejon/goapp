import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';

const intlMiddleware = createMiddleware({
  locales: ['es-ES', 'en-US', 'fr-FR'],
  defaultLocale: 'es-ES'
});

export function resolveNormalizedLocalePath(pathname) {
  if (!pathname || typeof pathname !== 'string') return null;
  if (pathname === '/es' || pathname.startsWith('/es/')) {
    return pathname === '/es' ? '/es-ES' : pathname.replace(/^\/es\//, '/es-ES/');
  }
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    return pathname === '/en' ? '/en-US' : pathname.replace(/^\/en\//, '/en-US/');
  }
  if (pathname === '/fr' || pathname.startsWith('/fr/')) {
    return pathname === '/fr' ? '/fr-FR' : pathname.replace(/^\/fr\//, '/fr-FR/');
  }
  return null;
}

export default function middleware(request) {
  const { pathname } = request.nextUrl;

  // 1. Excluir expresamente archivos estáticos, descargas (.zip), favicon y manifiestos para no tocarlos ni añadirles prefijo /[locale]/
  if (
    pathname === '/favicon.ico' ||
    pathname === '/site.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/downloads') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/_vercel') ||
    pathname.startsWith('/.well-known') ||
    /\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf|otf|mp4|webm|webmanifest|json|xml|txt|pdf|zip)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 2. Aliases de idioma corto (/es -> /es-ES, /en -> /en-US, /fr -> /fr-FR) para prevenir 404
  const redirectPath = resolveNormalizedLocalePath(pathname);
  if (redirectPath) {
    const url = request.nextUrl.clone();
    url.pathname = redirectPath;
    return NextResponse.redirect(url, 307);
  }

  const response = intlMiddleware(request);

  // Aplicar cabeceras de seguridad estrictas en middleware
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=(self "https://js.stripe.com")');

  return response;
}

export const config = {
  // Ignora rutas internas de Next.js y todos los archivos estáticos comunes
  matcher: [
    '/((?!api|downloads|_next/static|_next/image|_next|_vercel|\\.well-known|favicon\\.ico|site\\.webmanifest|sw\\.js|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf|otf|mp4|webm|webmanifest|json|xml|txt|pdf|zip)$).*)',
  ],
};

