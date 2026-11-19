"use client";

import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";

export default function ClaimsPage() {
  const storeConfig = useStoreConfig();
  const { locale } = useI18n();

  const storeName = storeConfig?.storeName || "PURO RESET";
  const legalName = !isMissingLegalValue(storeConfig?.legalName) ? storeConfig.legalName : null;
  const cif = !isMissingLegalValue(storeConfig?.cif) ? storeConfig.cif : null;
  const fiscalAddress = !isMissingLegalValue(storeConfig?.fiscalAddress) ? storeConfig.fiscalAddress : null;
  const legalEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@puroreset.com";
  const contactPhone = storeConfig?.contactPhone ? String(storeConfig.contactPhone).trim() : "";

  const updatedDateFormatted = formatLegalDate(
    storeConfig?.legalUpdatedAt || storeConfig?.updatedAt || new Date(),
    locale
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-gray-800 dark:text-gray-200">
      <AdminMissingLegalBanner storeConfig={storeConfig} />

      <div className="border-b border-gray-200 dark:border-gray-800 pb-6 mb-10">
        <span className="text-xs font-mono uppercase tracking-widest text-[#FF5E00] font-bold">
          Defensa del Consumidor · RDL 1/2007 &amp; Ley 7/2017
        </span>
        <h1 className="text-3xl sm:text-4xl font-black mt-2 text-gray-900 dark:text-white">
          Hojas de Reclamaciones y Resolución de Litigios
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
          Última actualización: {updatedDateFormatted}
        </p>
      </div>

      <div className="space-y-8 text-sm sm:text-base leading-relaxed">
        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            1. Servicio de Atención al Cliente y Gestión de Incidencias
          </h2>
          <p>
            En <strong>{storeName}</strong> nos comprometemos a resolver cualquier incidencia relacionada con pedidos, envíos, tallas o calidad de forma rápida y directa. Puedes presentar una queja o reclamación ante nuestro Servicio de Atención al Cliente a través de:
          </p>
          <div className="bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-xl p-5 mt-3 space-y-2 text-sm">
            <p><strong>Nombre comercial:</strong> {storeName}</p>
            <p>
              <strong>Titular legal:</strong>{" "}
              {legalName || <span className="italic text-gray-500">Disponible previa consulta en el correo oficial de contacto</span>}
              {cif ? ` (NIF/CIF: ${cif})` : ""}
            </p>
            <p>
              <strong>Dirección postal para notificaciones y reclamaciones:</strong>{" "}
              {fiscalAddress || <span className="italic text-gray-500">Disponible previa consulta en el correo oficial de contacto</span>}
            </p>
            <p>
              <strong>Correo electrónico oficial de reclamaciones:</strong>{" "}
              <a href={`mailto:${legalEmail}?subject=Reclamaci%C3%B3n%20Oficial`} className="text-[#FF5E00] font-mono underline">{legalEmail}</a>
            </p>
            {contactPhone && (
              <p>
                <strong>Teléfono de Atención al Cliente:</strong>{" "}
                <a href={`tel:${contactPhone.replace(/\s+/g, "")}`} className="text-[#FF5E00] font-mono underline">{contactPhone}</a>
              </p>
            )}
            <p><strong>Plazo máximo legal de respuesta:</strong> 30 días naturales desde la recepción de la reclamación (Art. 21.2 TRLGDCU).</p>
          </div>
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
            Al recibir tu comunicación te facilitaremos una clave identificativa y un justificante por escrito (por correo electrónico en soporte duradero) para que tengas constancia de la fecha y contenido de tu reclamación.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            2. Hojas Oficiales de Reclamaciones
          </h2>
          <p>
            De conformidad con la normativa autonómica y estatal de defensa de los consumidores y usuarios, existen <strong>Hojas Oficiales de Reclamaciones</strong> a disposición de los clientes que las soliciten.
          </p>
          <p className="mt-2">
            Puedes solicitar el envío inmediato del modelo oficial de Hoja de Reclamaciones en formato electrónico escribiendo a{" "}
            <a href={`mailto:${legalEmail}?subject=Solicitud%20Hoja%20Oficial%20de%20Reclamaciones`} className="text-[#FF5E00] underline">{legalEmail}</a>, o bien presentar tu reclamación directamente ante la Oficina Municipal de Información al Consumidor (OMIC) o la Dirección General de Comercio y Consumo de tu Comunidad Autónoma:
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <a
              href="https://www.comunidad.madrid/servicios/consumo/reclamaciones-denuncias-consumidores"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-black font-bold text-xs uppercase tracking-wider rounded-lg hover:opacity-90 transition-opacity"
            >
              Portal Oficial de Consumo (Comunidad de Madrid) &rarr;
            </a>
            <a
              href="https://sede.comunidad.madrid/tramites-servicios/reclamaciones-consumo"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white border border-neutral-300 dark:border-neutral-700 font-bold text-xs uppercase tracking-wider rounded-lg hover:opacity-90 transition-opacity"
            >
              Tramitación en Sede Electrónica &rarr;
            </a>
            <a
              href="https://www.comunidad.madrid/servicios/consumo/oficinas-municipales-informacion-consumidor-omic"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white border border-neutral-300 dark:border-neutral-700 font-bold text-xs uppercase tracking-wider rounded-lg hover:opacity-90 transition-opacity"
            >
              Directorio de Oficinas OMIC &rarr;
            </a>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            3. Resolución Alternativa de Litigios en Línea (Ley 7/2017 y Reglamento UE)
          </h2>
          <p>
            En cumplimiento del artículo 40 de la Ley 7/2017, de 2 de noviembre, por la que se incorpora al ordenamiento jurídico español la Directiva 2013/11/UE sobre resolución alternativa de litigios en materia de consumo, informamos a los consumidores de la existencia de organismos acreditados de resolución extrajudicial de litigios de consumo en la Unión Europea:
          </p>
          <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-xl p-4 mt-3">
            <p className="font-semibold text-gray-900 dark:text-white">Autoridades y Organismos de Consumo en la UE:</p>
            <a
              href="https://consumer-redress.ec.europa.eu/index_es"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FF5E00] font-mono text-xs sm:text-sm underline break-all mt-1 inline-block"
            >
              https://consumer-redress.ec.europa.eu/index_es
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
