"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import useAddresses from "@/hooks/useAddresses";
import AddressManager from "@/components/account/AddressManager";
import AddressForm from "@/components/account/AddressForm";
import LoadingState from "@/components/shared/LoadingState";
import useI18n from "@/hooks/useI18n";
import toast from "react-hot-toast";

export default function AddressesPage() {
  const { user } = useAuth();
  const { addresses, isLoading, addAddress, updateAddress, deleteAddress, setDefaultAddress } = useAddresses();
  const { locale } = useI18n();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);

  if (isLoading) return <LoadingState />;

  const handleStartAdd = () => {
    setEditingAddress(null);
    setIsFormOpen(true);
  };

  const handleStartEdit = (addr) => {
    setEditingAddress(addr);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingAddress(null);
  };

  const handleFormSubmit = async (formData) => {
    try {
      if (editingAddress?.id) {
        await updateAddress(editingAddress.id, formData);
        toast.success(
          locale === "es-ES" ? "Dirección actualizada correctamente" :
          locale === "fr-FR" ? "Adresse mise à jour" :
          "Address updated successfully"
        );
      } else {
        await addAddress(formData);
        toast.success(
          locale === "es-ES" ? "Dirección añadida correctamente" :
          locale === "fr-FR" ? "Adresse ajoutée avec succès" :
          "Address added successfully"
        );
      }
      setIsFormOpen(false);
      setEditingAddress(null);
    } catch (e) {
      console.error("[AddressesPage] Error submitting address:", e);
      toast.error(
        locale === "es-ES" ? "Error al guardar la dirección" :
        locale === "fr-FR" ? "Échec de l'enregistrement de l'adresse" :
        "Failed to save address"
      );
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAddress(id);
      toast.success(
        locale === "es-ES" ? "Dirección eliminada" :
        locale === "fr-FR" ? "Adresse supprimée" :
        "Address deleted"
      );
    } catch (e) {
      console.error("[AddressesPage] Error deleting address:", e);
      toast.error(
        locale === "es-ES" ? "Error al eliminar la dirección" :
        "Failed to delete address"
      );
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await setDefaultAddress(id);
      toast.success(
        locale === "es-ES" ? "Dirección establecida como predeterminada" :
        locale === "fr-FR" ? "Définie comme adresse par défaut" :
        "Address set as default"
      );
    } catch (e) {
      console.error("[AddressesPage] Error setting default address:", e);
      toast.error(
        locale === "es-ES" ? "Error al cambiar la dirección predeterminada" :
        "Failed to set default address"
      );
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#0A1128] p-4 sm:p-6 md:p-8 shadow-xs border border-neutral-200/80 dark:border-white/10 rounded-2xl sm:rounded-3xl">
      {isFormOpen ? (
        <AddressForm
          address={editingAddress}
          onSubmit={handleFormSubmit}
          onCancel={handleCloseForm}
        />
      ) : (
        <AddressManager 
          addresses={addresses} 
          onAdd={handleStartAdd} 
          onEdit={handleStartEdit} 
          onDelete={handleDelete}
          onSetDefault={handleSetDefault}
        />
      )}
    </div>
  );
}
