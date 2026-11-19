"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';
import UserTable from '@/components/admin/UserTable';
import LoadingState from '@/components/shared/LoadingState';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import toast from 'react-hot-toast';
import { getAllUsersRealtime, setAdminRole } from '@/services/users';

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let unsubscribe;
    if (user) {
      unsubscribe = getAllUsersRealtime((data) => {
        setUsers(data || []);
        setIsLoading(false);
      }, (e) => {
        toast.error('Failed to load users');
        setIsLoading(false);
      }, user);
    }
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  const handleSetAdmin = async (uid, isAdmin) => {
    try {
      await setAdminRole(user, uid, isAdmin);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === uid || u.id === uid
            ? { ...u, role: isAdmin ? 'admin' : 'user', isAdmin }
            : u
        )
      );
      toast.success(isAdmin ? 'Permisos de Administrador asignados' : 'Permisos de Administrador retirados');
    } catch (e) {
      toast.error('Error al actualizar el rol del usuario');
    }
  };

  if (isLoading && users.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="space-y-2">
          <div className="h-7 w-32 bg-white/60 rounded-lg" />
          <div className="h-4 w-48 bg-white/40 rounded" />
        </div>
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel p-6 space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 w-full bg-white/50 rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const adminCount = users.filter((u) => u.role === 'admin' || u.isAdmin === true).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Usuarios</h1>
          <AdminInfoButton
            title="Resumen de Usuarios"
            subtitle="Distribución de cuentas registradas y roles de administración."
            items={[
              { label: "Total cuentas", value: String(users.length) },
              { label: "Administradores", value: String(adminCount) },
              { label: "Estándar", value: String(Math.max(0, users.length - adminCount)) },
            ]}
            align="left"
            ariaLabel="Ver resumen de usuarios"
          />
        </div>
        <span className="px-3 py-1 rounded-full bg-white/80 text-slate-700 text-xs font-semibold border border-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          {users.length} total
        </span>
      </div>
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel overflow-hidden">
          <UserTable users={users} onSetAdmin={handleSetAdmin} />
        </div>
      </div>
    </div>
  );
}
