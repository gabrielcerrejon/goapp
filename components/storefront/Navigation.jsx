"use client";

import Link from "@/components/shared/LocalizedLink";

export default function Navigation({ categories }) {
  if (!categories || categories.length === 0) return null;

  return (
    <nav className="flex md:flex-wrap space-x-4 overflow-x-auto md:overflow-visible py-3 no-scrollbar border-b">
      {categories.map((cat) => (
        <Link key={cat.id || cat.slug} href={`/categories/${cat.slug}`} className="whitespace-nowrap px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-full transition-colors">
          {cat.name}
        </Link>
      ))}
    </nav>
  );
}
