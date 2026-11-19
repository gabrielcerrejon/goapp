"use client";

import Link from "next/link";
import { useLocale } from "next-intl";

export default function LocalizedLink({ href, children, ...props }) {
  const locale = useLocale();
  
  const isInternal = typeof href === 'string' && href.startsWith('/');
  let localizedHref = href;
  
  if (isInternal) {
    // If the path already has the locale, don't double it
    const hasLocale = href.startsWith(`/${locale}/`) || href === `/${locale}`;
    if (!hasLocale) {
      localizedHref = `/${locale}${href === '/' ? '' : href}`;
    }
  }

  return (
    <Link href={localizedHref} {...props}>
      {children}
    </Link>
  );
}
