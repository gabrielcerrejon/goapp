"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useParams } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import ProductForm from '@/components/admin/ProductForm';
import VariantForm from '@/components/admin/VariantForm';
import LoadingState from '@/components/shared/LoadingState';
import toast from 'react-hot-toast';
import { getProductById, updateAdminProduct } from '@/services/products';
import { getVariantsByProductId, saveVariant } from '@/services/variants';

export default function EditProductPage() {
  const { productId } = useParams();
  const { user } = useAuth();
  const [product, setProduct] = useState(null);
  const [variants, setVariants] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showNewVariant, setShowNewVariant] = useState(false);

  const variantsRef = useRef(null);

  const fetchData = async () => {
    try {
      const prodData = await getProductById(productId, user);
      if (!prodData) {
        toast.error('Producto no encontrado en la base de datos');
        setProduct(null);
        return;
      }
      setProduct(prodData);
      const varData = await getVariantsByProductId(productId);
      setVariants(varData || []);
    } catch (e) {
      console.error('Error loading product details:', e);
      toast.error('Error al cargar datos del producto: ' + (e.message || ''));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (productId) fetchData();
  }, [user, productId]);

  const handleUpdateProduct = async (data) => {
    try {
      await updateAdminProduct(productId, data, user);
      toast.success('Producto guardado y sincronizado con Stripe');
      fetchData();
    } catch (e) {
      console.error('Error updating product:', e);
      toast.error('Error al actualizar producto: ' + (e.message || ''));
    }
  };

  const handleSaveVariant = async (data, variantId) => {
    try {
      await saveVariant(productId, variantId, data, user);
      toast.success('Variante guardada');
      setShowNewVariant(false);
      fetchData();
    } catch (e) {
      toast.error('Error al guardar variante');
    }
  };

  const openNewVariantForm = () => {
    setShowNewVariant(true);
    setTimeout(() => {
      variantsRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  if (isLoading) return <LoadingState />;

  return (
    <div className="w-full max-w-4xl min-w-0 space-y-6 sm:space-y-8 pb-16">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 mb-3 sm:mb-4">Editar Producto</h1>
        <div className="bg-white p-3 sm:p-6 rounded-2xl sm:rounded-lg shadow-xs border border-gray-100">
          <ProductForm 
            product={product} 
            onSubmit={handleUpdateProduct} 
            isEditing 
            onAddVariantClick={openNewVariantForm}
          />
        </div>
      </div>

      {product?.hasVariants && (
        <div ref={variantsRef}>
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-4">
            <h2 className="text-lg sm:text-xl font-bold text-gray-800">Sistema de Variantes</h2>
            {!showNewVariant && (
              <button onClick={openNewVariantForm} className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl sm:rounded hover:bg-blue-700 transition-colors">
                + Añadir Variante (Color/Modelo)
              </button>
            )}
          </div>
          
          {variants.length === 0 && !showNewVariant && (
            <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-lg shadow-xs border border-gray-100 text-gray-500 text-xs sm:text-sm text-center">
              Este producto está configurado para tener variantes, pero aún no has creado ninguna. Utiliza el botón "+ Añadir Variante" para empezar.
            </div>
          )}

          <div className="space-y-5 sm:space-y-6">
            {variants.map(variant => (
              <div key={variant.id} className="bg-white rounded-2xl sm:rounded-lg shadow-xs border border-gray-100 overflow-hidden">
                <div className="bg-gray-50 px-4 sm:px-6 py-3 border-b flex flex-wrap justify-between items-center gap-2">
                  <span className="font-semibold text-xs sm:text-sm text-gray-700">Variante: {variant.color || 'Sin color'} ({variant.sku})</span>
                </div>
                <div className="p-3 sm:p-6">
                  <VariantForm 
                    variant={variant} 
                    product={product}
                    variantsCount={variants.length}
                    onSubmit={(data) => handleSaveVariant(data, variant.id)} 
                  />
                </div>
              </div>
            ))}

            {showNewVariant && (
              <div className="bg-white rounded-2xl sm:rounded-lg shadow-xs overflow-hidden border-2 border-blue-100">
                <div className="bg-blue-50 px-4 sm:px-6 py-3 border-b flex justify-between items-center">
                  <span className="font-semibold text-xs sm:text-sm text-blue-800">Nueva Variante</span>
                  <button onClick={() => setShowNewVariant(false)} className="text-xs sm:text-sm text-blue-600 hover:underline">
                    Cancelar
                  </button>
                </div>
                <div className="p-3 sm:p-6">
                  <VariantForm 
                    product={product}
                    variantsCount={variants.length}
                    onSubmit={(data) => handleSaveVariant(data, null)} 
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
