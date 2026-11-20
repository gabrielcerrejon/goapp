"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import Link from "@/components/shared/LocalizedLink";
import { getReturnsPolicy } from "@/lib/settings/returnsPolicy";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";

export default function ShippingInfoPage() {
  const router = useRouter();
  const storeConfig = useStoreConfig();
  const { locale } = useI18n();
  const policy = getReturnsPolicy(storeConfig);

  useEffect(() => {
    router.replace(`/${locale || "es-ES"}`);
  }, [router, locale]);

  if (true) return null;

  const storeName = storeConfig?.storeName || "PURO RESET";
  const legalName = !isMissingLegalValue(storeConfig?.legalName) ? storeConfig.legalName : null;
  const legalEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@puroreset.com";
  const contactPhone = storeConfig?.contactPhone ? String(storeConfig.contactPhone).trim() : "";

  const freeShippingThreshold = Number(storeConfig?.freeShippingThreshold ?? 95);
  const deliveryTimeframe = storeConfig?.deliveryTimeframe || "24-48 horas laborables";
  const withdrawalDays = policy.withdrawalDays || 14;

  const updatedDateFormatted = formatLegalDate(
    storeConfig?.legalUpdatedAt || storeConfig?.updatedAt || new Date(),
    locale
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-gray-800 dark:text-gray-200">
      <AdminMissingLegalBanner storeConfig={storeConfig} />

      <div className="border-b border-gray-200 dark:border-gray-800 pb-6 mb-10">
        <span className="text-xs font-mono uppercase tracking-widest text-[#FF5E00] font-bold">
          Logística Transparente · LSSI-CE &amp; TRLGDCU
        </span>
        <h1 className="text-3xl sm:text-4xl font-black mt-2 text-gray-900 dark:text-white">
          Información de Envíos y Entregas
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
          Última actualización: {updatedDateFormatted}
        </p>
      </div>

      <div className="space-y-8 text-sm sm:text-base leading-relaxed">
        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            1. Ámbito Geográfico de Envío
          </h2>
          <p>
            <strong>{storeName}</strong>
            {legalName ? ` (operado por ${legalName})` : ""} realiza envíos a toda España Peninsular e Islas Baleares. Para envíos a Islas Canarias, Ceuta, Melilla o resto de países de la Unión Europea, puedes consultar disponibilidad y tarifas escribiendo a{" "}
            <a href={`mailto:${legalEmail}`} className="text-[#FF5E00] underline font-mono">{legalEmail}</a>
            {contactPhone ? ` o en el teléfono ${contactPhone}` : ""}.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            2. Modalidades de Envío, Tarifas y Plazos Estimados
          </h2>
          <p className="mb-3">
            Los gastos de envío se muestran siempre desglosados antes de confirmar el pago en el Checkout y se calculan conforme a la siguiente tabla oficial:
          </p>
          <div className="overflow-x-auto border border-gray-200 dark:border-gray-800 rounded-xl mt-3">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-white uppercase font-mono">
                <tr>
                  <th className="p-3.5 border-b border-gray-200 dark:border-gray-800">Modalidad / Transportista</th>
                  <th className="p-3.5 border-b border-gray-200 dark:border-gray-800">Plazo de Entrega Estimado</th>
                  <th className="p-3.5 border-b border-gray-200 dark:border-gray-800">Coste (IVA 21% incl.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                <tr>
                  <td className="p-3.5 font-semibold">Recogida en Punto Pack / Locker (InPost)</td>
                  <td className="p-3.5">{deliveryTimeframe}</td>
                  <td className="p-3.5 font-mono">3,89 € (Gratis en pedidos &ge; {freeShippingThreshold} €)</td>
                </tr>
                <tr>
                  <td className="p-3.5 font-semibold">Entrega a Domicilio (Correos Express / Correos)</td>
                  <td className="p-3.5">{deliveryTimeframe}</td>
                  <td className="p-3.5 font-mono">3,99 € (Gratis en pedidos &ge; {freeShippingThreshold} €)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-gray-500">
            * Todos los importes incluyen el 21% de IVA. El plazo estándar configurado ({deliveryTimeframe}) se computa en días hábiles desde la salida de almacén.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            3. Preparación del Pedido y Seguimiento en Tiempo Real
          </h2>
          <p>
            Los pedidos confirmados antes de las 14:00h (hora peninsular) se preparan y expiden dentro de las siguientes 24 horas laborables. Tan pronto como el paquete sale de nuestro almacén, recibirás un correo electrónico con el número de seguimiento (tracking) y podrás consultar su estado en vivo desde{" "}
            <Link href="/account/orders" className="text-[#FF5E00] underline">Mi Cuenta &rarr; Mis Pedidos</Link>.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            4. Incidencias en la Entrega, Desistimiento y Devoluciones
          </h2>
          <p>
            Si en el momento de la entrega observas que el embalaje presenta daños externos visibles, te recomendamos hacerlo constar en el albarán del transportista y notificárnoslo en{" "}
            <a href={`mailto:${legalEmail}`} className="text-[#FF5E00] underline font-mono">{legalEmail}</a>. Asimismo, dispones de <strong>{withdrawalDays} días naturales</strong> desde la entrega para ejercer tu derecho de desistimiento conforme a nuestra{" "}
            <Link href="/returns" className="text-[#FF5E00] underline">Política de Devoluciones y Reembolsos</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
