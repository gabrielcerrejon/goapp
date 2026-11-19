"use client";

import Link from "next/link";
import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";

export default function AvisoLegalPage() {
  const storeConfig = useStoreConfig();
  const storeName = storeConfig?.storeName || "YOU GOT THIS";
  const legalName = !isMissingLegalValue(storeConfig?.legalName)
    ? storeConfig.legalName
    : null;
  const cif = !isMissingLegalValue(storeConfig?.cif)
    ? storeConfig.cif
    : null;
  const fiscalAddress = !isMissingLegalValue(storeConfig?.fiscalAddress)
    ? storeConfig.fiscalAddress
    : null;
  const legalEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@yougotthis.app";
  const contactPhone = storeConfig?.contactPhone
    ? String(storeConfig.contactPhone).trim()
    : "";
  const registryData = !isMissingLegalValue(storeConfig?.registryData)
    ? storeConfig.registryData
    : null;
  const { locale } = useI18n();

  return (
    <div className="min-h-screen bg-neutral-50/60 py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <AdminMissingLegalBanner storeConfig={storeConfig} />

        {/* Cabecera del documento legal */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs mb-8">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 uppercase tracking-widest mb-3">
            <span>🏛️</span>
            <span>Información General Obligatoria (Art. 10 LSSI-CE)</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 tracking-tight">
            Aviso Legal e Información Corporativa
          </h1>
          <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
            En cumplimiento del artículo 10 de la <strong>Ley 34/2002, de 11 de julio, de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE)</strong> y la normativa europea de comercio digital, se ponen a disposición directa y accesible de los usuarios los datos identificativos y fiscales del titular de este portal web.
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-neutral-400 border-t border-neutral-100 pt-4">
            <span>
              Última actualización: {formatLegalDate(storeConfig?.legalUpdatedAt || storeConfig?.updatedAt, locale)}
            </span>
            {legalName && (
              <>
                <span>•</span>
                <span>Titular: {legalName}</span>
              </>
            )}
            {cif && (
              <>
                <span>•</span>
                <span>NIF: {cif}</span>
              </>
            )}
          </div>
        </div>

        {/* Cuerpo del articulado */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs space-y-8 text-neutral-700 text-sm leading-relaxed">
          {/* 1. Datos Identificativos */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">1.</span>
              <span>Identificación del Titular del Sitio Web (Art. 10 LSSI-CE)</span>
            </h2>
            <p>
              El presente sitio web y la plataforma de comercio electrónico vinculada son gestionados y operados por:
            </p>
            <div className="bg-neutral-50 p-5 rounded-2xl border border-neutral-200 text-xs space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <span className="font-semibold text-neutral-900">Titular / Responsable:</span>
                <span className="sm:col-span-2 text-neutral-700 font-medium">
                  {legalName || "Disponible previa consulta en el correo oficial de contacto"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <span className="font-semibold text-neutral-900">Nombre Comercial:</span>
                <span className="sm:col-span-2 text-neutral-700 font-medium">{storeName}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <span className="font-semibold text-neutral-900">NIF / Identificación Fiscal:</span>
                <span className="sm:col-span-2 font-mono text-neutral-900 font-bold">
                  {cif || "Disponible previa consulta en el correo oficial de contacto"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <span className="font-semibold text-neutral-900">Domicilio Fiscal:</span>
                <span className="sm:col-span-2 text-neutral-700">
                  {fiscalAddress || "Disponible previa consulta en el correo oficial de contacto"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                <span className="font-semibold text-neutral-900">Correo Electrónico de Contacto:</span>
                <span className="sm:col-span-2 text-neutral-700">
                  <a href={`mailto:${legalEmail}`} className="text-neutral-900 underline underline-offset-2">
                    {legalEmail}
                  </a>
                </span>
              </div>
              {contactPhone && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <span className="font-semibold text-neutral-900">Teléfono de Atención:</span>
                  <span className="sm:col-span-2 text-neutral-700 font-mono">{contactPhone}</span>
                </div>
              )}
              {registryData && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <span className="font-semibold text-neutral-900">Régimen Registral:</span>
                  <span className="sm:col-span-2 text-neutral-700">{registryData}</span>
                </div>
              )}
            </div>

            {/* Certificado de Adecuación LOPD / RGPD */}
            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-neutral-900">
                  🛡️ Adecuación a la Normativa de Protección de Datos (RGPD y LOPDGDD)
                </p>
                <p className="text-[11px] text-neutral-600 leading-relaxed">
                  Procedimientos de adecuación y Registro de Actividades de Tratamiento (R.A.T.) certificados por <strong>Consulpyme</strong> (CIF B95273116) con fecha 23 de octubre de 2026.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/api/legal-documents/certificado"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-bold transition-colors"
                >
                  Ver Certificado PDF
                </a>
                <Link
                  href={`/${locale}/privacy`}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-100 text-neutral-900 border border-neutral-300 text-xs font-semibold transition-colors"
                >
                  Política de Privacidad
                </Link>
              </div>
            </div>
          </section>

          {/* 2. Actividad */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">2.</span>
              <span>Actividad y Objeto de la Tienda Online</span>
            </h2>
            <p>
              <strong>{storeName}</strong> es un e-commerce especializado en moda urbana contemporánea, prendas técnicas, drop platform y streetwear de archivo. A través del sitio web, los usuarios pueden examinar las colecciones, consultar la disponibilidad de tallas en tiempo real, interactuar con el asistente de IA y tramitar compras a distancia con entrega a domicilio o en taquillas automáticas concertadas.
            </p>
          </section>

          {/* 3. Propiedad Intelectual y Marcas de Terceros */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">3.</span>
              <span>Propiedad Intelectual e Industrial y Marcas de Terceros</span>
            </h2>
            <p>
              Todos los elementos que forman parte de este sitio web (diseño gráfico, logotipos de {storeName}, software, selector visual, bases de datos y textos) son titularidad de <strong>{legalName || storeName}</strong> o cuentan con la debida licencia de explotación.
            </p>
            <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/80 text-xs text-amber-900 space-y-1.5">
              <p className="font-bold uppercase tracking-wider">
                Aviso expreso sobre marcas comerciales de terceros:
              </p>
              <p>
                Las marcas comerciales, logotipos, nombres de modelos y signos distintivos de terceros que aparecen en el catálogo (incluyendo enunciativamente: <em>Nike, Adidas, Puma, Lacoste, Converse, Under Armour, NOXA</em> y similares) son propiedad exclusiva de sus respectivos titulares y fabricantes.
              </p>
              <p>
                La mención de dichas marcas en esta plataforma se efectúa exclusivamente con fines identificativos de los productos genuinos comercializados, al amparo del principio de agotamiento del derecho de marca regulado en el <strong>artículo 36 de la Ley 17/2001 de Marcas</strong> y el Derecho de la Unión Europea. La presencia de estos productos o marcas en la web no implica patrocinio, asociación, representación oficial ni confiere a los usuarios ninguna licencia, derecho de uso o cesión sobre los mismos.
              </p>
            </div>
          </section>

          {/* 4. Condiciones de Uso */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">4.</span>
              <span>Condiciones de Acceso y Obligaciones del Usuario</span>
            </h2>
            <p>
              El acceso al portal atribuye la condición de Usuario y exige el uso diligente, correcto y lícito de las funciones disponibles. Queda estrictamente prohibido realizar cualquier acción que pueda dañar, sobrecargar, inutilizar o deteriorar los servidores o sistemas de {storeName}, así como la introducción de virus, intentos de inyección de código, scraping automatizado no autorizado o vulneración de las medidas de seguridad perimetral.
            </p>
          </section>

          {/* 5. Ley Aplicable */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">5.</span>
              <span>Legislación Aplicable y Fuero Jurisdiccional</span>
            </h2>
            <p className="text-xs text-neutral-600">
              Las relaciones entre el usuario y el titular de la web se regirán con carácter vinculante por la legislación española y comunitaria aplicable. En caso de litigio con consumidores finales, la competencia judicial corresponderá a los Juzgados y Tribunales del domicilio del consumidor de conformidad con la normativa imperativa de defensa de consumidores y usuarios.
            </p>
          </section>
        </div>

        {/* Volver */}
        <div className="mt-8 text-center text-xs text-neutral-500">
          <Link
            href={`/${locale}`}
            className="hover:text-neutral-900 underline underline-offset-4 transition-colors"
          >
            ← Volver a la tienda
          </Link>
        </div>
      </div>
    </div>
  );
}
