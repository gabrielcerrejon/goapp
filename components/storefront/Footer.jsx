"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import useI18n from "@/hooks/useI18n";
import { ArrowUpRight, Shield, Sparkles, Calendar, Layers } from "lucide-react";

export default function Footer({ isHomepageEmbedded = false }) {
  const year = new Date().getFullYear();
  const locale = useLocale() || "es-ES";
  const { translate } = useI18n();
  const pathname = usePathname();
  const isHome = pathname === `/${locale}` || pathname === "/" || pathname === `/${locale}/`;

  // On the homepage, the footer is embedded right below the last section
  if (isHome && !isHomepageEmbedded) {
    return null;
  }

  return (
    <footer
      id="sec_footer"
      className="w-full border-t border-neutral-200/80 dark:border-white/10 bg-neutral-50/90 dark:bg-[#06080F] text-neutral-600 dark:text-neutral-400 py-8 sm:py-10 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        {/* Fila Principal Compacta */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 pb-6 sm:pb-8 border-b border-neutral-200/60 dark:border-white/5">
          {/* Columna Marca & Manifiesto (5 cols) */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/3d-cyan-sphere.png"
                alt=""
                className="w-4 h-4 object-contain shrink-0"
              />
              <span className="font-heading font-black text-sm tracking-tight uppercase text-neutral-950 dark:text-white">
                YOU GOT THIS
              </span>
            </div>

            <p className="text-xs sm:text-sm font-sans text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-sm">
              {translate("El videojuego de tu vida. Tú eliges en qué niveles subes. Solo para ti: tú sabes la verdad, tú ves el progreso.")}
            </p>

            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-white/5 border border-neutral-200/70 dark:border-white/10 text-[10px] font-sans font-medium uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              <Shield className="w-3 h-3 text-emerald-500" />
              <span>{translate("100% Privado · Datos Soberanos")}</span>
            </div>
          </div>

          {/* Columna 2: Capacidades del Sistema (4 cols) */}
          <div className="md:col-span-4 space-y-2.5">
            <h4 className="text-[11px] font-heading font-bold uppercase tracking-wider text-neutral-950 dark:text-white">
              {translate("Capacidades")}
            </h4>
            <ul className="space-y-1.5 text-xs">
              <li className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <Layers className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
                <span>{translate("Dimensiones & Áreas de Vida")}</span>
              </li>
              <li className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <Calendar className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
                <span>{translate("Sincronización con Google Calendar")}</span>
              </li>
              <li className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <Sparkles className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
                <span>{translate("Auditoría Semántica con Groq AI")}</span>
              </li>
            </ul>
          </div>

          {/* Columna 3: Tu Espacio (3 cols) */}
          <div className="md:col-span-3 space-y-2.5">
            <h4 className="text-[11px] font-heading font-bold uppercase tracking-wider text-neutral-950 dark:text-white">
              {translate("Tu Espacio")}
            </h4>
            <ul className="space-y-1.5 text-xs">
              <li>
                <Link
                  href={`/${locale}/account/facets`}
                  className="group inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  <span>{translate("Área Personal")}</span>
                  <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </li>
              <li>
                <Link
                  href={`/${locale}/account/profile`}
                  className="group inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  <span>{translate("Mi Perfil")}</span>
                  <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </li>
              <li>
                <Link
                  href={`/${locale}/login`}
                  className="group inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors"
                >
                  <span>{translate("Acceso con Google")}</span>
                  <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Fila Inferior Compacta: Copyright & Manifiesto final */}
        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-sans text-neutral-500">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/3d-cyan-sphere.png"
              alt=""
              className="w-3 h-3 object-contain shrink-0"
            />
            <span className="font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
              YOU GOT THIS
            </span>
            <span>·</span>
            <span>Be better, you got this.</span>
          </div>

          <p suppressHydrationWarning className="text-neutral-400 dark:text-neutral-500 text-[11px]">
            &copy; {year} YOU GOT THIS. {translate("Todos los derechos reservados.")}
          </p>
        </div>
      </div>
    </footer>
  );
}
