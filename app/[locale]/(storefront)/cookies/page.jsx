"use client";

import Link from "next/link";
import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import useCookieConsent from "@/contexts/CookieConsentContext";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";

export default function CookiePolicyPage() {
  const storeConfig = useStoreConfig();
  const storeName = storeConfig?.storeName || "PURO RESET";
  const legalName = !isMissingLegalValue(storeConfig?.legalName) ? storeConfig.legalName : null;
  const cif = !isMissingLegalValue(storeConfig?.cif) ? storeConfig.cif : null;
  const legalEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@puroreset.com";
  const { locale } = useI18n();
  const { openSettings } = useCookieConsent();

  return (
    <div className="min-h-screen bg-neutral-50/60 py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <AdminMissingLegalBanner storeConfig={storeConfig} />

        {/* Cabecera */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs mb-8">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 uppercase tracking-widest mb-3">
            <span>🍪</span>
            <span>Segunda Capa de Información (Art. 22.2 LSSI-CE &amp; Guía AEPD)</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 tracking-tight">
            Política de Cookies y Almacenamiento Local
          </h1>
          <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
            Información transparente y detallada sobre el uso de cookies y tecnologías de almacenamiento local en el portal web de <strong>{storeName}</strong>
            {legalName ? <> (titularidad de <strong>{legalName}</strong>{cif ? `, NIF ${cif}` : ""})</> : ""}, en estricto cumplimiento del <strong>artículo 22.2 de la Ley 34/2002 (LSSI-CE)</strong> y las <strong>Directrices actualizadas de la Agencia Española de Protección de Datos (AEPD)</strong>.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={openSettings}
              className="px-5 py-2.5 rounded-xl bg-neutral-900 text-white font-bold text-xs hover:bg-black transition-all shadow-xs cursor-pointer flex items-center gap-2"
            >
              <span>⚙️</span>
              <span>Modificar mis preferencias de cookies</span>
            </button>
            <span className="text-xs text-neutral-400">Puedes retirar o modificar tu consentimiento en cualquier momento.</span>
            <span className="text-xs text-neutral-400">•</span>
            <span className="text-xs text-neutral-400 font-mono">Última actualización: {formatLegalDate(storeConfig?.legalUpdatedAt || storeConfig?.updatedAt, locale)}</span>
          </div>
        </div>

        {/* Articulado */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs space-y-8 text-neutral-700 text-sm leading-relaxed">

          {/* 1. ¿Qué es una cookie? */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">1.</span>
              <span>¿Qué son las cookies y qué tecnologías utilizamos?</span>
            </h2>
            <p>
              Una cookie es un pequeño fichero de texto que un sitio web descarga en tu ordenador, tableta o teléfono móvil al navegar por Internet. Además de cookies, utilizamos tecnologías equivalentes de almacenamiento local (como <code>localStorage</code> del navegador) para fines estrictamente operativos: recordar las prendas añadidas a tu carrito de compras, mantener tu sesión iniciada de forma cifrada y permitir pagos seguros con tarjeta bancaria.
            </p>
          </section>

          {/* 2. Clasificación */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">2.</span>
              <span>Tipos de cookies y base de legitimación</span>
            </h2>
            <div className="space-y-3 text-xs">
              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200">
                <strong className="text-neutral-900 block mb-1">A. Cookies Técnicas y Estrictamente Necesarias (Exentas de consentimiento previo)</strong>
                Son indispensables para que la tienda online funcione y te permita navegar, reservar stock temporalmente, acceder a tu perfil y procesar pagos con tarjeta bancaria mediante la pasarela segura de Stripe (autenticación PSD2 / SCA). No pueden desactivarse en nuestros sistemas, ya que la plataforma no podría operar sin ellas.
              </div>

              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200">
                <strong className="text-neutral-900 block mb-1">B. Cookies Analíticas y de Medición (Sujetas a consentimiento voluntario)</strong>
                Permiten cuantificar de forma estadística la afluencia de visitas y el uso que hacen los compradores de las distintas colecciones y páginas, con el único objetivo de mejorar la rapidez y experiencia de navegación. <em>En {storeName} estas cookies se encuentran desactivadas por defecto</em> y solo se activan si pulsas expresamente «Aceptar todas» o las habilitas en la configuración.
              </div>

              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200">
                <strong className="text-neutral-900 block mb-1">C. Cookies de Publicidad Comportamental y Marketing (Sujetas a consentimiento voluntario)</strong>
                Almacenan información de la navegación para mostrar ofertas relevantes en canales de terceros. <em>{storeName} no instala píxeles publicitarios invasivos</em> de forma predeterminada ni cede datos a redes sociales sin autorización expresa previa.
              </div>
            </div>
          </section>

          {/* 3. Tabla Real Auditada */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">3.</span>
              <span>Tabla de Cookies y Almacenamiento Utilizados</span>
            </h2>
            <p className="text-xs text-neutral-600">
              Inventario real de las cookies y elementos de almacenamiento local empleados en la tienda:
            </p>
            
            <div className="overflow-x-auto border border-neutral-200 rounded-2xl">
              <table className="min-w-full divide-y divide-neutral-200 text-xs">
                <thead className="bg-neutral-50 text-neutral-700 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left">Clave / Nombre</th>
                    <th scope="col" className="px-4 py-3 text-left">Emisor</th>
                    <th scope="col" className="px-4 py-3 text-left">Finalidad Específica</th>
                    <th scope="col" className="px-4 py-3 text-left">Duración</th>
                    <th scope="col" className="px-4 py-3 text-left">Categoría</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 bg-white">
                  <tr>
                    <td className="px-4 py-3 font-mono font-semibold text-neutral-900">cookie_consent_2026</td>
                    <td className="px-4 py-3">Propia ({storeName})</td>
                    <td className="px-4 py-3">Almacena el registro de consentimiento de cookies elegido por el usuario para no solicitarlo repetitivamente.</td>
                    <td className="px-4 py-3">12 meses (AEPD)</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Técnica (Obligatoria)</span></td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono font-semibold text-neutral-900">firebase-auth / __session</td>
                    <td className="px-4 py-3">Google Firebase</td>
                    <td className="px-4 py-3">Mantiene la sesión de usuario autenticada de manera segura para consultar pedidos, direcciones y perfil.</td>
                    <td className="px-4 py-3">Sesión / 30 días</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Técnica (Obligatoria)</span></td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono font-semibold text-neutral-900">cart_items (localStorage)</td>
                    <td className="px-4 py-3">Propia ({storeName})</td>
                    <td className="px-4 py-3">Conserva las prendas, tallas y cantidades seleccionadas en la cesta mientras el usuario navega por la tienda.</td>
                    <td className="px-4 py-3">Persistente (local)</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Técnica (Obligatoria)</span></td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono font-semibold text-neutral-900">__stripe_mid, __stripe_sid</td>
                    <td className="px-4 py-3">Stripe Payments Ltd.</td>
                    <td className="px-4 py-3">Prevención de fraude bancario, tokenización de tarjeta y cumplimiento de la Directiva PSD2 (SCA 3D Secure).</td>
                    <td className="px-4 py-3">1 año / 30 minutos</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Técnica (Obligatoria)</span></td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono font-semibold text-neutral-900">store_currency</td>
                    <td className="px-4 py-3">Propia ({storeName})</td>
                    <td className="px-4 py-3">Recuerda la moneda de visualización elegida por el comprador (EUR por defecto).</td>
                    <td className="px-4 py-3">12 meses</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Técnica (Obligatoria)</span></td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-mono font-semibold text-neutral-900">store_theme</td>
                    <td className="px-4 py-3">Propia ({storeName})</td>
                    <td className="px-4 py-3">Recuerda la preferencia visual de interfaz (modo claro u oscuro) seleccionada por el usuario.</td>
                    <td className="px-4 py-3">Persistente (local)</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Técnica (Obligatoria)</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Retirada de consentimiento */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">4.</span>
              <span>Cómo revocar el consentimiento o bloquear cookies</span>
            </h2>
            <p>
              Puedes revocar en cualquier momento tu consentimiento haciendo clic en el botón superior de esta página o en el enlace permanente <strong>«Preferencias de cookies»</strong> presente en el pie de página de todo el sitio web.
            </p>
            <p className="text-xs text-neutral-600">
              Asimismo, puedes deshabilitar o eliminar las cookies instaladas en tu dispositivo modificando la configuración de opciones de tu navegador de Internet (Chrome, Firefox, Safari, Edge). Para cualquier consulta sobre esta Política de Cookies o el ejercicio de tus derechos de protección de datos, puedes escribir a <a href={`mailto:${legalEmail}`} className="underline font-mono text-neutral-900">{legalEmail}</a> o consultar nuestra <Link href={`/${locale}/privacy`} className="underline text-neutral-900 font-semibold">Política de Privacidad</Link>.
            </p>
          </section>

        </div>

        {/* Volver */}
        <div className="mt-8 text-center text-xs text-neutral-500">
          <Link href={`/${locale}`} className="hover:text-neutral-900 underline underline-offset-4 transition-colors">
            ← Volver a la tienda
          </Link>
        </div>

      </div>
    </div>
  );
}
