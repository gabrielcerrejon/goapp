"use client";

import Link from "@/components/shared/LocalizedLink";
import { useAuth } from "@/contexts/AuthContext";
import { getLegalDataStatus } from "@/lib/utils/legalValidation";

/**
 * Alerta exclusiva para administradores (nunca visible para clientes ni visitantes públicos).
 * Informa si algún dato fiscal o legal obligatorio está vacío en la configuración,
 * evitando publicar marcadores como "[PENDIENTE]" o "Por establecer" en la tienda pública.
 */
export default function AdminMissingLegalBanner({ storeConfig }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) return null;

  const status = getLegalDataStatus(storeConfig || {});
  if (!status.hasMissing && (!status.warnings || status.warnings.length === 0)) {
    return null;
  }

  return (
    <div
      role="alert"
      className="mb-8 rounded-xl border border-amber-500/40 bg-amber-950/80 p-4 text-xs text-amber-100 shadow-lg"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="font-mono font-bold uppercase tracking-wider text-amber-400">
            Aviso exclusivo para Administración — Datos legales por revisar
          </p>
          <p className="mt-1 text-amber-200/90 leading-relaxed">
            Esta alerta solo es visible para administradores. En la vista pública nunca se muestran marcadores como
            &ldquo;[PENDIENTE]&rdquo; ni &ldquo;Por establecer&rdquo;.
          </p>
          {status.missingFields?.length > 0 && (
            <ul className="mt-2 list-disc pl-5 space-y-0.5 text-amber-200">
              {status.missingFields.map((item) => (
                <li key={item.field}>
                  <strong>{item.label}:</strong> {item.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
        <Link
          href="/admin/settings"
          className="inline-flex items-center justify-center shrink-0 rounded-lg bg-amber-400 px-3.5 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-neutral-950 hover:bg-amber-300 transition-colors"
        >
          Completar en Configuración →
        </Link>
      </div>
    </div>
  );
}
