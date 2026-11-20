"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import ProductForm from '@/components/admin/ProductForm';
import toast from 'react-hot-toast';
import { createAdminProduct } from '@/services/products';

export default function NewProductPage() {
  const { user } = useAuth();
  const router = useRouter();

  const handleSubmit = async (data) => {
    try {
      const newProduct = await createAdminProduct(data, user);
      toast.success('Función freemium creada y sincronizada con Stripe');
      router.push(`/admin/products/${newProduct.id}`);
    } catch (e) {
      toast.error(e.message || 'Error al crear la función freemium');
      console.error(e);
    }
  };

  return (
    <div className="w-full max-w-4xl min-w-0 space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Nueva Función Freemium / Plan</h1>
        <p className="text-xs text-gray-500 mt-1">
          Establece el nombre, descripción, modalidad de pago y el precio que tendrá esta función en la plataforma.
        </p>
      </div>
      <div className="bg-white p-3 sm:p-6 rounded-2xl sm:rounded-lg shadow-xs border border-gray-100">
        <ProductForm onSubmit={handleSubmit} />
      </div>
    </div>
  );
}
