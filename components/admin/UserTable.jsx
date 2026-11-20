"use client";
import EmptyState from "@/components/shared/EmptyState";
import { DEFAULT_AVATAR_URL, resolveAvatarUrl } from "@/lib/constants/avatars";

export default function UserTable({ users, onSetAdmin }) {
  if (!users || users.length === 0) return <EmptyState title="No Users" />;

  return (
    <div className="w-full">
      {/* VISTA MÓVIL (md:hidden): Tarjetas limpias de usuarios sin scroll horizontal */}
      <div className="md:hidden divide-y divide-slate-200/40 bg-transparent">
        {users.map(user => {
          const isAdmin = user.role === 'admin' || user.isAdmin === true;
          const targetId = user.uid || user.id;
          const fullName = user.firstName || user.lastName 
            ? `${user.firstName || ''} ${user.lastName || ''}`.trim() 
            : (user.displayName || 'Sin nombre registrado');
          const regDate = user.createdAt 
            ? new Date(user.createdAt?.seconds ? user.createdAt.seconds * 1000 : user.createdAt).toLocaleDateString() 
            : '-';
          const avatar = resolveAvatarUrl(user.avatarUrl);

          return (
            <div key={targetId} className="p-3.5 space-y-2.5 hover:bg-white/50 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={fullName}
                      className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-white/90 bg-white/80 shadow-xs"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full shrink-0 bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold">
                      {fullName.charAt(0).toUpperCase() || 'U'}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-slate-900 truncate">{fullName}</h4>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
                  </div>
                </div>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Administrador
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                    Usuario
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-black/[0.06]">
                <span>Alta: {regDate}</span>
                {onSetAdmin && (
                  <button
                    onClick={() => onSetAdmin(targetId, !isAdmin)}
                    className={`corux-nav-link text-xs py-0.5 font-semibold transition-colors cursor-pointer ${
                      isAdmin
                        ? 'text-rose-600 hover:text-rose-800'
                        : 'text-slate-950 hover:text-slate-700'
                    }`}
                  >
                    {isAdmin ? 'Quitar Admin' : 'Hacer Admin'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* VISTA ESCRITORIO (hidden md:block): Tabla original con avatar y diseño pulido */}
      <div className="hidden md:block overflow-x-auto bg-transparent">
        <table className="min-w-full divide-y divide-slate-200/50">
          <thead className="bg-white/45 backdrop-blur-md">
            <tr>
              <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">Usuario</th>
              <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">Correo Electrónico</th>
              <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">Rol</th>
              <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">Fecha Alta</th>
              <th className="px-6 py-3.5 text-right text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/40 bg-transparent">
            {users.map(user => {
              const isAdmin = user.role === 'admin' || user.isAdmin === true;
              const targetId = user.uid || user.id;
              const fullName = user.firstName || user.lastName 
                ? `${user.firstName || ''} ${user.lastName || ''}`.trim() 
                : (user.displayName || 'Sin nombre');
              const avatar = resolveAvatarUrl(user.avatarUrl);

              return (
                <tr key={targetId} className="hover:bg-white/55 transition-colors">
                  <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-slate-900">
                    <div className="flex items-center gap-3">
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={fullName}
                          className="w-9 h-9 rounded-full object-cover shrink-0 ring-2 ring-white/90 bg-white/80 shadow-xs"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full shrink-0 bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold">
                          {fullName.charAt(0).toUpperCase() || 'U'}
                        </div>
                      )}
                      <span className="font-semibold text-slate-900">{fullName}</span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-500">{user.email}</td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm">
                    {isAdmin ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Administrador
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                        Usuario
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-500">
                    {user.createdAt ? new Date(user.createdAt?.seconds ? user.createdAt.seconds * 1000 : user.createdAt).toLocaleDateString() : '-'}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-medium">
                    {onSetAdmin && (
                      <button
                        onClick={() => onSetAdmin(targetId, !isAdmin)}
                        className={`corux-nav-link text-xs py-0.5 font-semibold transition-colors cursor-pointer ${
                          isAdmin
                            ? 'text-rose-600 hover:text-rose-800'
                            : 'text-slate-950 hover:text-slate-700'
                        }`}
                      >
                        {isAdmin ? 'Quitar Admin' : 'Hacer Admin'}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
