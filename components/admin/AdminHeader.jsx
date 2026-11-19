"use client";
import { useAuth } from "@/contexts/AuthContext";
import { getAuth, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useI18n from "@/hooks/useI18n";
import { Store, ArrowUpRight } from "lucide-react";

export default function AdminHeader({ title }) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();

  const handleSignOut = async () => {
    const auth = getAuth();
    if (auth.app) {
      try {
        await signOut(auth);
      } catch (e) {}
    }
    router.push(`/${locale}/login`);
  };

  return (
    <header className="sticky top-0 z-20 surface-fluid-glass border-b border-black/[0.06] px-6 py-3.5 flex items-center justify-between font-sans transition-all">
      <div className="flex items-center gap-3 min-w-0">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-heading font-bold text-slate-900 tracking-tight truncate">
            {title || t("Admin.title", "Panel de Administración")}
          </h2>
        </div>
      </div>

      <div className="flex items-center gap-5 shrink-0">
        <Link 
          href={`/${locale}`} 
          className="group corux-nav-link text-xs font-semibold text-slate-600 hover:text-slate-950 inline-flex items-center gap-1.5 py-0.5 transition-colors duration-200 corux-tactile"
        >
          <Store className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-950 transition-colors" strokeWidth={1.75} />
          <span>{t("Admin.go_to_store", "Ir a la tienda")}</span>
          <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-slate-950 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-300" />
        </Link>

        <span className="w-px h-3.5 bg-black/10" aria-hidden="true" />

        <Link 
          href={`/${locale}/admin/profile`} 
          className="corux-nav-link text-xs font-mono font-medium text-slate-600 hover:text-slate-950 inline-flex items-center gap-2 py-0.5 min-w-0 transition-colors duration-200 corux-tactile"
          title={t("Admin.profile", "Mi Perfil")}
        >
          <span className="max-w-[160px] sm:max-w-[220px] truncate">{user?.email}</span>
        </Link>
      </div>
    </header>
  );
}
