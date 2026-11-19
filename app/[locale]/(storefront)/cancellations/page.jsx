"use client";

import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import Link from "@/components/shared/LocalizedLink";
import { getReturnsPolicy } from "@/lib/settings/returnsPolicy";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";

export default function CancellationsPage() {
  const storeConfig = useStoreConfig();
  const { locale } = useI18n();
  const policy = getReturnsPolicy(storeConfig);

  const storeName = storeConfig?.storeName || "YOU GOT THIS";
  const legalName = !isMissingLegalValue(storeConfig?.legalName) ? storeConfig.legalName : null;
  const cif = !isMissingLegalValue(storeConfig?.cif) ? storeConfig.cif : null;
  const fiscalAddress = !isMissingLegalValue(storeConfig?.fiscalAddress) ? storeConfig.fiscalAddress : null;
  const legalEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@yougotthis.app";
  const contactPhone = storeConfig?.contactPhone ? String(storeConfig.contactPhone).trim() : "";

  const withdrawalDays = policy.withdrawalDays || 14;
  const refundTimeframeDays = policy.refundTimeframeDays || 14;
  const refundMethod = policy.refundMethod || "Mismo medio de pago utilizado en la transacción original (Stripe)";
  const customOrdersExcluded = policy.customOrdersExcluded !== false;

  const updatedDateFormatted = formatLegalDate(
    storeConfig?.legalUpdatedAt || storeConfig?.updatedAt || new Date(),
    locale
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-gray-800 dark:text-gray-200">
      <AdminMissingLegalBanner storeConfig={storeConfig} />

      <div className="border-b border-gray-200 dark:border-gray-800 pb-6 mb-10">
        <span className="text-xs font-mono uppercase tracking-widest text-[#FF5E00] font-bold">
          Gestión de Pedidos · TRLGDCU
        </span>
        <h1 className="text-3xl sm:text-4xl font-black mt-2 text-gray-900 dark:text-white">
          Política de Cancelaciones
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
          Última actualización: {updatedDateFormatted}
        </p>
      </div>

      <div className="space-y-8 text-sm sm:text-base leading-relaxed">
        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            1. Cancelación de Pedidos Antes de su Expedición
          </h2>
          <p>
            En <strong>{storeName}</strong>
            {legalName ? ` (titularidad de ${legalName}${cif ? `, NIF/CIF ${cif}` : ""}${fiscalAddress ? `, domicilio fiscal en ${fiscalAddress}` : ""})` : ""}, el cliente tiene derecho a cancelar su pedido de forma <strong>totalmente gratuita y sin penalización</strong> siempre que este aún no haya sido entregado al transportista (estados <em>Pendiente de pago</em>, <em>Pagado</em> o <em>Preparando envío</em>).
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            2. Cómo Cancelar un Pedido en Curso
          </h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>
              <strong>Desde tu cuenta de usuario:</strong> Accede a <Link href="/account/orders" className="text-[#FF5E00] underline">Mi Cuenta &rarr; Mis Pedidos</Link>, selecciona el pedido y pulsa el botón <strong>&ldquo;Cancelar Pedido&rdquo;</strong> si aún no ha salido de almacén.
            </li>
            <li>
              <strong>Por correo electrónico:</strong> Escríbenos a <a href={`mailto:${legalEmail}`} className="text-[#FF5E00] underline font-mono">{legalEmail}</a>
              {contactPhone ? ` o llámanos al ${contactPhone}` : ""} indicando en el asunto <em>&ldquo;URGENTE: Cancelación Pedido #[Número]&rdquo;</em>.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            3. Pedidos Ya Enviados (En Tránsito o Entregados)
          </h2>
          <p>
            Si el pedido ya ha sido expedido y entregado a la agencia de transporte, no es técnicamente posible detener el tránsito. En este caso, una vez recibido el paquete, el cliente dispone del plazo legal de <strong>{withdrawalDays} días naturales</strong> para acogerse a su derecho de desistimiento conforme a nuestra{" "}
            <Link href="/returns" className="text-[#FF5E00] underline">Política de Devoluciones y Reembolsos</Link>.
          </p>
          {customOrdersExcluded && (
            <p className="mt-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
              <strong>Nota sobre encargos a medida (Art. 103.c TRLGDCU):</strong> Las solicitudes de prendas por encargo pueden cancelarse sin coste antes de abonar el presupuesto. Una vez abonado el presupuesto e iniciada la confección a medida, aplica la excepción legal del artículo 103.c del TRLGDCU.
            </p>
          )}
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            4. Reembolso por Cancelación
          </h2>
          <p>
            Una vez confirmada la cancelación previa al envío, se ordena de forma automática la devolución del <strong>100% del importe abonado</strong> (incluidos los gastos de envío) a través de <strong>{refundMethod}</strong> en un plazo máximo legal de <strong>{refundTimeframeDays} días naturales</strong> (habitualmente visible en el extracto bancario entre 2 y 5 días hábiles según la entidad emisora).
          </p>
        </section>
      </div>
    </div>
  );
}
