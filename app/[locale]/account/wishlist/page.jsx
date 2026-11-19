"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import useWishlist from "@/hooks/useWishlist";
import { getProductsByIds } from '@/services/products';
import WishlistGrid from '@/components/account/WishlistGrid';
import EmptyState from '@/components/shared/EmptyState';
import LoadingState from '@/components/shared/LoadingState';

export default function WishlistPage() {
  const router = useRouter();
  const { items, isLoading, removeItem } = useWishlist();
  const [products, setProducts] = useState([]);
  const [isFetchingProducts, setIsFetchingProducts] = useState(true);

  useEffect(() => {
    async function fetchProducts() {
      if (!items || items.length === 0) {
        setProducts([]);
        setIsFetchingProducts(false);
        return;
      }
      setIsFetchingProducts(true);
      try {
        const ids = items.map(item => item.id);
        const fetched = await getProductsByIds(ids);
        setProducts(fetched);
      } catch (err) {
        console.error("Error fetching wishlist products:", err);
      } finally {
        setIsFetchingProducts(false);
      }
    }
    
    if (!isLoading) {
      fetchProducts();
    }
  }, [items, isLoading]);

  if (isLoading || isFetchingProducts) return <LoadingState />;

  if (!products || products.length === 0) {
    return (
      <div className="bg-white p-6 shadow rounded-lg">
        <EmptyState title="Tu lista de deseos está vacía" description="Aún no has guardado ningún artículo." actionLabel="Explorar Productos" onAction={() => router.push('/categories')} />
      </div>
    );
  }

  return (
    <div className="bg-white p-6 shadow rounded-lg max-w-5xl mx-auto mt-8">
      <h1 className="text-2xl font-bold mb-6 text-gray-900">Mi Lista de Deseos</h1>
      <WishlistGrid products={products} onRemove={removeItem} />
    </div>
  );
}
