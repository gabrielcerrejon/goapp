"use client";
import EmptyState from "@/components/shared/EmptyState";
import Link from "next/link";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";

export default function WishlistGrid({ products, onRemove }) {
  const { formatCurrency } = useCurrency();
  const { t, translate, locale } = useI18n();

  if (!products || products.length === 0) {
    return (
      <EmptyState 
        title={locale === 'es-ES' ? 'Lista vacía' : locale === 'fr-FR' ? 'Liste vide' : 'Empty list'} 
        description={locale === 'es-ES' ? 'No tienes artículos guardados.' : locale === 'fr-FR' ? 'Vous n\'avez aucun article sauvegardé.' : 'You have no saved items.'} 
      />
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {products.map(product => (
        <div key={product.id} className="border rounded-lg p-4 relative bg-white group flex flex-col hover:shadow-md transition-shadow">
          <button onClick={() => onRemove(product.id)} className="absolute top-2 right-2 z-10 p-2 bg-white rounded-full shadow hover:bg-red-50 hover:scale-105 transition-all text-red-500">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
          <Link href={`/${locale}/products/${product.sku ? product.sku.toLowerCase() : product.slug}`} className="flex flex-col flex-1">
            <div className="aspect-square bg-gray-100 mb-2 overflow-hidden rounded">
              {product.images?.[0] ? (
                <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs">Sin imagen</div>
              )}
            </div>
            <h3 className="text-sm font-medium text-gray-900 truncate">{translate(product.name)}</h3>
            {product.price && <p className="text-sm text-gray-500 mt-auto pt-2">{formatCurrency(product.price)}</p>}
          </Link>
        </div>
      ))}
    </div>
  );
}
