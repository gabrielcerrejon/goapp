"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import ProductForm from '@/components/admin/ProductForm';
import LoadingState from '@/components/shared/LoadingState';
import toast from 'react-hot-toast';
import { getProductById, updateAdminProduct } from '@/services/products';

export default function EditProductPage() {
  const { productId } = useParams();
  const { user } = useAuth();
  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    try {
      const prodData = await getProductById(productId, user);
      if (!prodData) {
        toast.error('Función o plan no encontrado en la base de datos');
        setProduct(null);
        return;
      }
      setProduct(prodData);
    } catch (e) {
      console.error('Error loading product details:', e);
      toast.error('Error al cargar datos: ' + (e.message || ''));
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
      toast.success('Precio y configuración guardados y sincronizados con Stripe');
      fetchData();
    } catch (e) {
      console.error('Error updating product:', e);
      toast.error('Error al actualizar: ' + (e.message || ''));
    }
  };

  if (isLoading) return <LoadingState />;

  return (
    <div className="w-full max-w-4xl min-w-0 space-y-6 sm:space-y-8 pb-16">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 mb-1">Editar Precio y Función Freemium</h1>
        <p className="text-xs text-gray-500 mb-4">
          Ajusta el precio, la recurrencia de cobro en Stripe y los detalles de esta función freemium.
        </p>
        <div className="bg-white p-3 sm:p-6 rounded-2xl sm:rounded-lg shadow-xs border border-gray-100">
          <ProductForm 
            product={product} 
            onSubmit={handleUpdateProduct} 
            isEditing 
          />
        </div>
      </div>
    </div>
  );
}
