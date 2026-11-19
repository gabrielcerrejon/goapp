"use client";

import { useEffect, useState } from 'react';
import { getProductBySlug, subscribeProducts } from '@/services/products';
import { getVariantsByProductId } from '@/services/variants';
import { getReviewsRealtime } from '@/services/reviews';
import useCart from '@/hooks/useCart';
import useWishlist from '@/hooks/useWishlist';
import ProductDetail from '@/components/storefront/ProductDetail';
import toast from 'react-hot-toast';
import { savePostLoginReturn } from '@/lib/utils/postLoginRedirect';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { isDevMode } from '@/lib/dev/isDevMode';
import * as devAdapter from '@/lib/dev/adapter';

export default function ProductPage({ params }) {
  const { slug } = params;
  const router = useRouter();
  const { user } = useAuth();
  const [product, setProduct] = useState(null);
  const [variants, setVariants] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const { addItem } = useCart();
  const { toggleItem, isInWishlist } = useWishlist();

  useEffect(() => {
    let isMounted = true;
    async function fetchProductData() {
      setIsLoading(true);
      try {
        const prod = await getProductBySlug(slug);
        if (!isMounted) return;
        if (prod) {
          setProduct(prod);
          const embeddedVariants = Array.isArray(prod.variants) && prod.variants.length > 0
            ? prod.variants
            : Array.isArray(prod.options) && prod.options.length > 0
            ? prod.options
            : null;

          if (embeddedVariants) {
            if (isMounted) setVariants(embeddedVariants);
          } else {
            const vars = await getVariantsByProductId(prod.id);
            if (isMounted) setVariants(vars);
          }
        } else {
          setError('Product not found');
        }
      } catch (err) {
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    
    if (slug) {
      fetchProductData();
    }
    return () => {
      isMounted = false;
    };
  }, [slug]);

  // Sincronización reactiva del stock mediante el bus compartido (0 lecturas extra a Firestore)
  useEffect(() => {
    if (!product?.id) return;
    if (isDevMode()) {
      const unsub = devAdapter.subscribe('products', () => {
        const updated = devAdapter.getDoc('products', product.id);
        if (updated) setProduct(prev => ({ ...prev, ...updated }));
      });
      return () => unsub();
    }
    if (typeof subscribeProducts !== 'function') return;
    const unsub = subscribeProducts((allProducts) => {
      if (!Array.isArray(allProducts)) return;
      const updated = allProducts.find(
        (p) => p.id === product.id || (slug && p.slug === slug)
      );
      if (updated) {
        setProduct((prev) => (prev ? { ...prev, ...updated } : updated));
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [product?.id, slug]);

  useEffect(() => {
    if (!product?.id) return;
    const unsub = getReviewsRealtime(product.id, (revs) => {
      if (Array.isArray(revs)) {
        setReviews(revs);
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [product?.id]);

  const handleAddToCart = async (entityId, quantity, optionData, { isSimpleProduct }) => {
    const isCustom = Boolean(
      product?.isCustomOrder || 
      product?.isCustomOrder === 'true' ||
      product?.orderType === 'custom' || 
      product?.orderType === 'bajo_pedido' ||
      product?.orderType === 'custom_order' ||
      product?.bajoPedido === true ||
      product?.bajoPedido === 'true' ||
      (typeof product?.brand === 'string' && product?.brand.trim().toUpperCase() === 'NOXA')
    );
    if (isCustom) {
      toast.error('Las prendas bajo pedido se gestionan a través del formulario de encargo.');
      return;
    }

    if (!user) {
      const loginUrl = savePostLoginReturn();
      toast('Inicia sesión para añadir prendas a tu cesta', { icon: '🔒' });
      router.push(loginUrl);
      return;
    }

    try {
      const stockToUse = typeof optionData?.stock === 'number'
        ? optionData.stock
        : (typeof product.stock === 'number' ? product.stock : 99);
      const priceToUse = isSimpleProduct
        ? (product.price || 0)
        : ((variants.find(v => v.id === entityId)?.price) ?? product.price ?? 0);

      const addResult = await addItem(
        product.id, 
        isSimpleProduct ? null : entityId,
        quantity, 
        { 
          name: product.name, 
          image: product.images?.[0] || null, 
          price: priceToUse, 
          options: optionData ? [optionData] : null,
          stock: stockToUse,
          availableStock: stockToUse,
        }
      );
      if (addResult?.error) return;
      toast.success(`"${product.name}" añadido a tu cesta`);
    } catch(err) {
      console.error(err);
      toast.error(err.message || "Error al añadir al carrito");
    }
  };

  const handleAddToWishlist = async (productId) => {
    if (!user) {
      const loginUrl = savePostLoginReturn();
      toast('Debes iniciar sesión para añadir a deseos', { icon: '🔒' });
      router.push(loginUrl);
      return;
    }
    try {
      await toggleItem(productId);
    } catch (err) {
      toast.error("Error al actualizar deseos");
    }
  };

  if (isLoading) {
    return <div className="py-20 text-center text-gray-500 font-medium animate-pulse">Cargando producto...</div>;
  }

  if (error || !product) {
    return <div className="py-20 text-center text-red-500 font-medium">{error || 'Producto no encontrado'}</div>;
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <ProductDetail 
        product={product} 
        variants={variants} 
        reviews={reviews} 
        onAddToCart={handleAddToCart}
        onAddToWishlist={handleAddToWishlist}
        isWishlisted={isInWishlist(product.id)}
      />
    </div>
  );
}
