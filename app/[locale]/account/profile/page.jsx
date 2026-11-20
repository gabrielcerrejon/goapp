"use client";

import { useAuth } from '@/contexts/AuthContext';
import useUser from "@/hooks/useUser";
import { updateUserProfile } from '@/services/users';
import ProfileForm from '@/components/account/ProfileForm';
import toast from 'react-hot-toast';
import { useCurrency } from '@/contexts/CurrencyContext';
import useI18n from '@/hooks/useI18n';

export default function ProfilePage() {
  const { user } = useAuth();
  const { changeCurrency } = useCurrency();
  const { userData, isLoading } = useUser(user?.uid);
  const { t, locale, changeLocale } = useI18n();

  const handleSubmit = async (data) => {
    try {
      await updateUserProfile(user.uid, data, user);
      if (data.currency) {
        await changeCurrency(data.currency);
      }
      toast.success(t("Account.profile_updated", "Perfil actualizado correctamente"));
      
      // Si el usuario cambió de idioma, redirigir inmediatamente a la versión traducida
      if (data.language && data.language !== locale) {
        changeLocale(data.language);
      }
    } catch (error) {
      toast.error('Error al actualizar el perfil');
      console.error(error);
    }
  };

  if (isLoading && !userData && !user) {
    return (
      <div className="w-full max-w-4xl mx-auto bg-white/80 dark:bg-neutral-900/60 backdrop-blur-xl p-6 sm:p-10 shadow-sm border border-neutral-200/80 dark:border-white/10 rounded-3xl animate-pulse space-y-6">
        <div className="h-7 w-48 bg-neutral-200 dark:bg-white/10 rounded-md" />
        <div className="h-20 w-full bg-neutral-100 dark:bg-white/5 rounded-2xl" />
        <div className="h-10 w-full bg-neutral-100 dark:bg-white/5 rounded-xl" />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-xl" />
          <div className="h-10 bg-neutral-100 dark:bg-white/5 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto bg-white/80 dark:bg-neutral-900/60 backdrop-blur-xl p-6 sm:p-10 shadow-sm border border-neutral-200/80 dark:border-white/10 rounded-3xl">
      <div className="mb-6 sm:mb-8 pb-5 border-b border-neutral-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-black tracking-tight text-neutral-900 dark:text-white uppercase">
            {t("Account.profile_details", "Detalles del Perfil")}
          </h1>
          <p className="text-xs text-neutral-500 font-sans mt-1">
            Configuración personal e identidad de tu cuenta You got this
          </p>
        </div>
      </div>
      <ProfileForm
        user={user}
        initialData={
          userData || (!isLoading && user ? { email: user.email, displayName: user.displayName } : null)
        }
        onSubmit={handleSubmit}
      />
    </div>
  );
}
