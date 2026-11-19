"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import { fetchAvatarSettings } from "@/services/avatars";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";
import { FileText, Download, ExternalLink, ShieldCheck } from "lucide-react";

export default function PrivacyPolicyPage() {
  const storeConfig = useStoreConfig();
  const { locale } = useI18n();
  const [allowCustomAvatarUpload, setAllowCustomAvatarUpload] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAvatarSettings()
      .then((cfg) => {
        if (active && cfg && typeof cfg.allowCustomUpload === "boolean") {
          setAllowCustomAvatarUpload(cfg.allowCustomUpload);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const storeName = storeConfig?.storeName || "PURO RESET";
  const botName =
    storeConfig?.aiAssistant?.primary?.name ||
    storeConfig?.botName ||
    "Pant";
  const legalName = !isMissingLegalValue(storeConfig?.legalName)
    ? storeConfig.legalName
    : null;
  const cif = !isMissingLegalValue(storeConfig?.cif)
    ? storeConfig.cif
    : null;
  const fiscalAddress = !isMissingLegalValue(storeConfig?.fiscalAddress)
    ? storeConfig.fiscalAddress
    : null;
  const contactEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@puroreset.com";
  const contactPhone = storeConfig?.contactPhone
    ? String(storeConfig.contactPhone).trim()
    : "";

  return (
    <div className="min-h-screen bg-neutral-50/60 py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <AdminMissingLegalBanner storeConfig={storeConfig} />

        {/* Cabecera del documento legal */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs mb-8">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 uppercase tracking-widest mb-3">
            <span>🛡️</span>
            <span>Protección de Datos Personales (RGPD UE 2016/679 &amp; LOPDGDD 3/2018)</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 tracking-tight">
            Política de Privacidad y Tratamiento de Datos
          </h1>
          <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
            Transparencia, seguridad y control riguroso de tus datos personales en la plataforma de comercio electrónico <strong>{storeName}</strong>, conforme al <strong>Reglamento General de Protección de Datos (RGPD UE 2016/679)</strong> y la <strong>Ley Orgánica 3/2018 (LOPDGDD)</strong>.
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-neutral-400 border-t border-neutral-100 pt-4">
            <span>
              Última actualización: {formatLegalDate(storeConfig?.legalUpdatedAt || storeConfig?.updatedAt, locale)}
            </span>
            <span>•</span>
            <span>Ámbito: España y Unión Europea</span>
            {legalName && (
              <>
                <span>•</span>
                <span className="text-[11px] text-neutral-500 font-mono">
                  Responsable: {legalName}{cif ? ` · NIF: ${cif}` : ""}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Cuerpo del articulado legal */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs space-y-8 text-neutral-700 text-sm leading-relaxed">
          {/* 1. Responsable */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">1.</span>
              <span>Responsable del Tratamiento de tus Datos</span>
            </h2>
            <p>
              El responsable del tratamiento de los datos personales recabados y tratados a través de este portal de comercio electrónico es <strong>{legalName || storeName}</strong> (con nombre comercial <strong>{storeName}</strong>, en adelante «el Responsable» o «la Empresa»).
            </p>
            <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200 text-xs font-mono space-y-1.5">
              <div>
                <strong>Nombre Comercial / Marca:</strong> {storeName}
              </div>
              <div>
                <strong>Titular / Responsable del Tratamiento:</strong>{" "}
                {legalName || "Disponible previa consulta en el canal oficial de privacidad"}
              </div>
              <div className="text-[11px] text-neutral-600">
                <strong>NIF / Identificación Fiscal:</strong>{" "}
                {cif || "Disponible previa consulta en el canal oficial de privacidad"}
              </div>
              <div className="text-[11px] text-neutral-600">
                <strong>Domicilio Fiscal:</strong>{" "}
                {fiscalAddress || "Disponible previa consulta en el canal oficial de privacidad"}
              </div>
              <div>
                <strong>Canal de Privacidad y Ejercicio de Derechos:</strong> {contactEmail}
              </div>
              {contactPhone && (
                <div>
                  <strong>Teléfono de Atención:</strong> {contactPhone}
                </div>
              )}
              <div>
                <strong>Sistemas del Registro de Actividades de Tratamiento (R.A.T.):</strong> CLIENTES-PROVEEDORES (Mixto) y GENERAL DE ADMINISTRACIÓN (Mixto) — Gestión de clientes contable, fiscal, administrativa y de facturación
              </div>
              <div>
                <strong>Entidad de Asesoramiento y Soporte en Protección de Datos:</strong> Consulpyme / INFORPYME SERVICIOS INFORMÁTICOS SL (CIF B95273116 · Grupo Santo Domingo de Guzmán, 14 Lonja 8, 48006 Bilbao, Bizkaia · Tfno: 94 476 11 24)
              </div>
            </div>

            {/* Bloque de consulta del Certificado Oficial Íntegro (Byte por Byte) */}
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-emerald-950">
                  📄 Certificado Oficial de Procedimientos para la Adecuación a la LOPD y al RGPD
                </p>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Emitido el 23 de octubre de 2026 por <strong>Consulpyme</strong> (CIF B95273116, firmado por Koldo Ochandiano Puelles, Consultor). Disponible para consulta y descarga en su formato PDF original íntegro (byte por byte).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/api/legal-documents/certificado"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-950 text-white text-xs font-bold transition-colors shadow-2xs"
                >
                  Ver PDF Original
                </a>
                <a
                  href="/api/legal-documents/certificado?download=1"
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-semibold transition-colors"
                >
                  Descargar PDF
                </a>
              </div>
            </div>
          </section>

          {/* 2. Principios */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">2.</span>
              <span>Principios de Privacidad Aplicados (Art. 5 RGPD)</span>
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-neutral-600">
              <li>
                <strong>Licitud, lealtad y transparencia:</strong> Requerimos bases jurídicas válidas para todo tratamiento e informamos de forma clara y sin letra pequeña engañosa.
              </li>
              <li>
                <strong>Minimización de datos:</strong> Solicitamos exclusivamente los datos indispensables para procesar la compra, verificar el cobro bancario y despachar el paquete.
              </li>
              <li>
                <strong>Exactitud y actualización:</strong> Garantizamos que puedas modificar o corregir tus direcciones y datos de perfil en cualquier momento desde tu panel de usuario.
              </li>
              <li>
                <strong>Limitación del plazo:</strong> No conservamos datos personales durante más tiempo del estrictamente necesario según las exigencias fiscales y mercantiles aplicables.
              </li>
              <li>
                <strong>Integridad y confidencialidad:</strong> Datos sensibles de pago (tarjetas) se tokenizan directamente en Stripe bajo PCI-DSS Nivel 1. Los datos identificativos viajan cifrados bajo protocolo SSL/TLS de 256 bits.
              </li>
            </ul>
          </section>

          {/* 3. Cuadro de Tratamientos y Finalidades */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">3.</span>
              <span>Tratamientos, Datos Recabados y Base Jurídica</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2">
                <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                  A. Cuenta y Registro de Usuario
                </h3>
                <p className="text-xs text-neutral-600">
                  <strong>Datos:</strong> Email, contraseña cifrada (hash salt), nombre, apellidos, teléfono y direcciones guardadas.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Finalidad:</strong> Gestión del área de cliente, acceso a historial de pedidos, encargos, favoritos y autocompletado en el checkout.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica:</strong> Ejecución del contrato de alta de cuenta (Art. 6.1.b RGPD).
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2">
                <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                  B. Gestión de Pedidos y Cobro Seguro (Stripe)
                </h3>
                <p className="text-xs text-neutral-600">
                  <strong>Datos:</strong> Artículos adquiridos, desglose de precios, token seguro de pasarela bancaria, últimos 4 dígitos y marca de tarjeta.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Finalidad:</strong> Procesamiento del cobro, cumplimiento de autenticación reforzada SCA/3D Secure y prevención del fraude. <em>{storeName} nunca accede ni almacena el CVC o número completo de la tarjeta.</em>
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica:</strong> Ejecución del contrato de compraventa (Art. 6.1.b RGPD) e interés legítimo antifraude (Art. 6.1.f RGPD).
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2">
                <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                  C. Logística, Envíos y Taquillas (InPost / Correos)
                </h3>
                <p className="text-xs text-neutral-600">
                  <strong>Datos:</strong> Nombre del destinatario, dirección postal o identificador de Taquilla Locker InPost, teléfono y email.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Finalidad:</strong> Generación de etiquetas de transporte, entrega material del paquete y avisos por SMS/email de llegada o código de apertura.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica:</strong> Ejecución del contrato de entrega material (Art. 6.1.b RGPD).
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2">
                <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                  D. Gestión Contable, Fiscal y Administrativa (R.A.T.)
                </h3>
                <p className="text-xs text-neutral-600">
                  <strong>Datos:</strong> D.N.I./N.I.F., nombre y apellidos, dirección (postal y electrónica), firma / firma electrónica, teléfono, imagen/voz, características personales, detalles de empleo, información comercial, datos económicos/financieros y transacciones de bienes y servicios.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Finalidad:</strong> Gestión de clientes contable, fiscal, económica, administrativa y de facturación conforme a los sistemas <em>CLIENTES-PROVEEDORES</em> y <em>GENERAL DE ADMINISTRACIÓN</em> del R.A.T. (Origen: el propio interesado o su representante legal; Colectivos: clientes y usuarios, solicitantes, proveedores y personas de contacto).
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica:</strong> Cumplimiento de obligaciones legales aplicables (Art. 6.1.c RGPD, Ley General Tributaria y Código de Comercio).
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2">
                <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                  E. Asistente con Inteligencia Artificial («{botName}»)
                </h3>
                <p className="text-xs text-neutral-600">
                  <strong>Datos:</strong> Preguntas formuladas por el usuario, ruta navegada y texto público visible de la página activa. <em>Los textos se sanitizan físicamente para bloquear contraseñas o tokens.</em>
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Finalidad:</strong> Asistencia precontractual interactiva sobre tallas, características de prendas, envíos y preguntas frecuentes.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Conservación:</strong> <strong>Volátil en memoria (0 días)</strong>. El historial reside únicamente en el navegador durante la sesión activa y no se persiste en base de datos.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica:</strong> Medidas precontractuales a petición del usuario (Art. 6.1.b RGPD) e interés legítimo (Art. 6.1.f RGPD).
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2">
                <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                  F. Boletín Comercial y Novedades (Newsletter)
                </h3>
                <p className="text-xs text-neutral-600">
                  <strong>Datos:</strong> Correo electrónico, fecha/hora y registro del consentimiento.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Finalidad:</strong> Envío de promociones comerciales, drops exclusivos y descuentos especiales.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica:</strong> Consentimiento libre, específico, informado e inequívoco (Art. 6.1.a RGPD y Art. 21.1 LSSI-CE). El usuario puede darse de baja en cualquier momento con 1 clic en el pie de cada email o desde su perfil.
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 bg-neutral-50/50 space-y-2 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-xs uppercase tracking-wider text-neutral-900">
                    G. Avatares e Imagen de Perfil de Usuario (Categoría R.A.T.: «Imagen / Voz»)
                  </h3>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-white text-neutral-700 border-neutral-300">
                    Subida de foto personalizada: {allowCustomAvatarUpload ? "Habilitada (Opcional)" : "Deshabilitada (Solo catálogo predefinido)"}
                  </span>
                </div>
                <p className="text-xs text-neutral-600">
                  <strong>Modalidades y datos tratados:</strong> Los usuarios registrados pueden seleccionar un avatar vectorial predefinido del catálogo de <strong>{storeName}</strong> sin aportar ninguna imagen personal.{" "}
                  {allowCustomAvatarUpload
                    ? "Adicionalmente, dado que la opción de subida personalizada se encuentra habilitada, el usuario puede subir de forma estrictamente opcional una fotografía o imagen desde su dispositivo."
                    : "Actualmente la subida de fotografías propias está desactivada, por lo que únicamente se utilizan los avatares del catálogo oficial de la tienda."}
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Tratamiento técnico y minimización:</strong> Cuando el usuario sube una imagen personalizada, esta se recorta y comprime en el propio navegador del usuario a formato <strong>WebP (256×256 píxeles, máx. 180 KB)</strong>, eliminando metadatos EXIF innecesarios (como ubicación GPS del dispositivo), y se asocia a su perfil (<code>users/&#123;uid&#125;.avatarUrl</code>) con la única finalidad de mostrar su icono de perfil en su área privada y junto a las reseñas verificadas que publique.
                </p>
                <p className="text-xs text-neutral-600">
                  <strong>Base jurídica y supresión inmediata:</strong> Consentimiento expreso del usuario (Art. 6.1.a RGPD) al subir voluntariamente la imagen. El usuario puede retirar su foto o sustituirla por un avatar predefinido en cualquier instante desde <strong>Mi Cuenta &rarr; Perfil &rarr; Cambiar Avatar &rarr; Quitar avatar</strong>, o eliminar su cuenta completa desde la Zona de Privacidad RGPD.
                </p>
              </div>
            </div>
          </section>

          {/* 4. Encargados, Cesiones Legales y Transferencias Internacionales */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">4.</span>
              <span>Encargados del Tratamiento, Cesiones Legales y Transferencias Internacionales</span>
            </h2>
            <p>
              De acuerdo con el Registro de Actividades de Tratamiento (R.A.T.) del Responsable y con la arquitectura técnica de la plataforma online, intervienen los siguientes <strong>Encargados del Tratamiento</strong> (bajo contratos regulados por el <strong>artículo 28 del RGPD</strong>) y destinatarios por obligación legal:
            </p>
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-800 pt-1">
                4.1. Encargados de Gestión Contable, Fiscal y Protección de Datos (Documentación Oficial R.A.T.)
              </h3>
              <ul className="space-y-2.5 text-xs">
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>CAFSA, S.L. (CIF B83845925 · Calle Saiz de la Rueda, 1 Bajo, 28891 Velilla de San Antonio, Madrid):</strong> Encargado del tratamiento designado en el Anexo V del R.A.T. para los sistemas <em>CLIENTES-PROVEEDORES</em> y <em>GENERAL DE ADMINISTRACIÓN</em> (gestión contable, fiscal, administrativa y de facturación).
                </li>
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>INFORPYME SERVICIOS INFORMÁTICOS SL / Consulpyme (CIF B95273116 · Grupo Santo Domingo de Guzmán, 14 Lonja 8, 48006 Bilbao, Bizkaia · Tfno: 94 476 11 24):</strong> Encargado del tratamiento (Contrato de delegación del tratamiento de fecha 23/10/2026) para los servicios de adecuación normativa RGPD/LOPDGDD, soporte y asesoramiento en la atención de solicitudes de ejercicio de derechos de los interesados y gestión de incidencias de seguridad.
                </li>
              </ul>

              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-800 pt-2">
                4.2. Cesiones y Comunicaciones de Datos por Obligación Legal (Anexo I R.A.T.)
              </h3>
              <p className="text-xs text-neutral-600">
                En el sistema <em>CLIENTES-PROVEEDORES</em> no se realizan cesiones a terceros con fines comerciales. En el sistema <em>GENERAL DE ADMINISTRACIÓN</em> únicamente se realizan las cesiones legalmente previstas a: <strong>Administración Pública con competencia en la materia</strong>, <strong>Administración Tributaria</strong>, <strong>otros órganos de la Administración Pública</strong> y <strong>Bancos / Entidades financieras</strong> para la gestión de cobros y reembolsos. En el Registro de Actividades de Tratamiento (R.A.T.) oficial del Responsable consta que no se realizan transferencias internacionales de datos en dichos ficheros administrativos.
              </p>

              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-800 pt-2">
                4.3. Proveedores Tecnológicos y Operadores Logísticos del Canal E-Commerce
              </h3>
              <ul className="space-y-2.5 text-xs">
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>Stripe Payments Europe, Ltd. (Irlanda / UE):</strong> Procesador de pagos seguro y pasarela bancaria certificada PCI-DSS Level 1. Cumplimiento de PSD2 y autenticación reforzada SCA.
                </li>
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>Google Ireland Limited (Firebase / Google Cloud - UE):</strong> Autenticación cifrada de usuarios, alojamiento de bases de datos y seguridad de cuentas.
                </li>
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>InPost España / Correos Express / Sendcloud B.V. (UE):</strong> Operadores de logística, taquillas automatizadas y generación de etiquetas de transporte y devoluciones cuando el cliente formaliza un pedido físico.
                </li>
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>Resend Inc.:</strong> Envío de correos estrictamente transaccionales (confirmación de pedidos, seguimiento de envíos, devoluciones y presupuestos de encargos) bajo garantías estándar de protección de datos de la UE.
                </li>
                <li className="p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                  <strong>Groq Inc.:</strong> Motor de inferencia para el asistente de IA «{botName}». Las consultas se procesan de forma efímera (0 días de retención en la tienda) tras sanitizar cualquier dato sensible.
                </li>
              </ul>
            </div>
          </section>

          {/* 5. Edad Mínima */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">5.</span>
              <span>Edad Mínima de Consentimiento Digital y Capacidad Contractual</span>
            </h2>
            <p className="text-xs text-neutral-600 leading-relaxed">
              De conformidad con el <strong>artículo 7 de la Ley Orgánica 3/2018 (LOPDGDD)</strong>, la edad mínima legal para otorgar consentimiento para el tratamiento de datos personales en España es de <strong>14 años</strong>. Los menores de 14 años no pueden registrarse ni proporcionar datos personales sin el consentimiento fehaciente de sus padres o tutores legales.
            </p>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Asimismo, la formalización de compras y transacciones económicas en la tienda exige contar con la mayoría de edad (18 años) o disponer de la debida autorización y supervisión legal para contratar conforme al Código Civil español.
            </p>
          </section>

          {/* 6. Plazos de Conservación */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">6.</span>
              <span>Plazos de Conservación de los Datos</span>
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-neutral-600">
              <li>
                <strong>Datos de cuenta, direcciones y avatar de perfil:</strong> Mientras el usuario mantenga su cuenta abierta o hasta que solicite su supresión (o retire su avatar desde su perfil).
              </li>
              <li>
                <strong>Datos de pedidos, pagos y facturas:</strong> Se conservan bloqueados durante <strong>5 años</strong> (plazo mercantil, art. 30 del Código de Comercio) y <strong>4 años</strong> (plazo de prescripción tributaria, Ley General Tributaria) para atender posibles requerimientos legales o fiscales.
              </li>
              <li>
                <strong>Consultas al asistente de IA «{botName}»:</strong> <strong>0 días</strong> (volátil en memoria durante la sesión activa).
              </li>
              <li>
                <strong>Suscripción a Newsletter:</strong> Hasta que el usuario ejercite su derecho de baja o revocación.
              </li>
              <li>
                <strong>Consentimiento de cookies:</strong> Máximo <strong>12 meses</strong> conforme al criterio de la AEPD.
              </li>
            </ul>
          </section>

          {/* 7. Derechos del Usuario */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">7.</span>
              <span>Ejercicio de Derechos (Derechos ARCO-POL)</span>
            </h2>
            <p>
              Como titular de tus datos, puedes ejercer de forma completamente gratuita los derechos reconocidos en los artículos 15 a 22 del RGPD:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <strong>Acceso:</strong> Conocer con precisión qué datos tuyos estamos tratando.
              </div>
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <strong>Rectificación:</strong> Corregir datos incompletos o erróneos.
              </div>
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <strong>Supresión (Derecho al Olvido):</strong> Solicitar la eliminación de tu cuenta y datos cuando ya no sean requeridos.
              </div>
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <strong>Portabilidad:</strong> Descargar tus datos en un archivo JSON estructurado (Art. 20 RGPD).
              </div>
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <strong>Limitación del tratamiento:</strong> Congelar temporalmente el uso de datos en los casos legalmente tasados.
              </div>
              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                <strong>Oposición:</strong> Oponerte al tratamiento de tus datos para finalidades publicitarias o de interés legítimo.
              </div>
            </div>
            <p className="text-xs pt-2">
              Para ejercer cualquiera de estos derechos (acceso, rectificación, supresión, limitación del tratamiento, portabilidad y oposición), puedes dirigir tu solicitud al Responsable <strong>{legalName || storeName}</strong>
              {cif ? <> (NIF <strong>{cif}</strong>)</> : ""}
              {fiscalAddress ? <> en la dirección postal <strong>{fiscalAddress}</strong></> : ""} o mediante correo electrónico al buzón oficial <strong>{contactEmail}</strong>, o bien utilizar las herramientas directas de exportación JSON (Art. 20 RGPD) y supresión de cuenta (Art. 17 RGPD) disponibles en tu área personal de cliente. Asimismo, conforme al Certificado de Adecuación RGPD/LOPDGDD, el Responsable cuenta con el soporte y asesoramiento de <strong>Consulpyme (INFORPYME SERVICIOS INFORMÁTICOS SL)</strong> (Grupo Santo Domingo de Guzmán, 14 Lonja 8, 48006 Bilbao, Bizkaia · Tfno: 94 476 11 24) para la atención y gestión del ejercicio de derechos de los interesados. Responderemos sin dilación indebida en un plazo máximo de 30 días naturales.
            </p>
          </section>

          {/* 8. Medidas Técnicas y Organizativas de Seguridad (Documento de Seguridad R.A.T.) */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">8.</span>
              <span>Medidas Técnicas y Organizativas de Seguridad (Art. 32 RGPD y R.A.T.)</span>
            </h2>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Conforme al Documento de Seguridad y Registro de Actividades de Tratamiento (R.A.T.) del Responsable, se aplican las siguientes medidas técnicas y organizativas para garantizar la confidencialidad, integridad y disponibilidad de la información:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-neutral-600">
              <li>
                <strong>Identificación y autenticación personalizada:</strong> Acceso restringido mediante credenciales personales únicas y tokens criptográficos verificados en servidor, con limitación automática frente a intentos reiterados de acceso no autorizado (Rate Limiting).
              </li>
              <li>
                <strong>Control de acceso por perfiles (Zero-Trust):</strong> El acceso a los recursos administrativos y sistemas de tratamiento está estrictamente reservado al Responsable de Seguridad designado y aislado del entorno público mediante reglas de seguridad en servidor.
              </li>
              <li>
                <strong>Cifrado en redes de comunicaciones y en reposo:</strong> Toda transmisión de datos personales a través de redes públicas o inalámbricas se realiza cifrando previamente los datos mediante TLS/HTTPS, y los datos identificativos sensibles se almacenan protegidos mediante cifrado simétrico autenticado AES-256-GCM.
              </li>
              <li>
                <strong>Deber de secreto profesional y gestión de incidencias:</strong> Todo el personal y los encargados del tratamiento están sujetos a cláusula de deber de secreto profesional y confidencialidad indefinida, así como al procedimiento de notificación y registro de incidencias de seguridad.
              </li>
            </ul>
          </section>

          {/* 9. Reclamación ante la AEPD */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">9.</span>
              <span>Derecho a Reclamar ante la Autoridad de Control</span>
            </h2>
            <p className="text-xs text-neutral-600">
              Si consideras que el tratamiento de tus datos no se ajusta a la legalidad vigente, tienes derecho a interponer una reclamación ante la autoridad de control competente en España:
            </p>
            <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 text-xs space-y-1">
              <div>
                <strong>Organismo:</strong> Agencia Española de Protección de Datos (AEPD)
              </div>
              <div>
                <strong>Sede electrónica:</strong>{" "}
                <a
                  href="https://www.aepd.es"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-neutral-900 underline font-semibold"
                >
                  www.aepd.es
                </a>
              </div>
              <div>
                <strong>Dirección postal:</strong> C/ Jorge Juan, 6, 28001 - Madrid, España
              </div>
            </div>
          </section>

          {/* 10. Consulta y Descarga de Documentación Oficial Original (Gestoría LOPD / RGPD) */}
          <section id="documentos-oficiales" className="space-y-4 pt-4 border-t border-neutral-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                <span className="text-neutral-400">10.</span>
                <span>Documentación Oficial Original de Protección de Datos (Auditoría Gestoría)</span>
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Originales Íntegros Byte por Byte
              </span>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              En cumplimiento del principio de <strong>responsabilidad proactiva</strong> (art. 5.2 del RGPD) y para máxima transparencia frente a usuarios, clientes y autoridades de control, ponemos a disposición la consulta íntegra y descarga de los documentos oficiales emitidos por la consultora especializada <strong>Consulpyme (INFORPYME SERVICIOS INFORMÁTICOS SL)</strong> para la titular <strong>SILVIA DE VEGA ARRIAGA (50898353C)</strong>, conservados de forma exacta byte por byte en su formato PDF original:
            </p>

            <div className="grid grid-cols-1 gap-3">
              {[
                {
                  id: "certificado",
                  docId: "certificado",
                  filename: "Certificado_261023_121137.pdf",
                  title: "1. Certificado de Procedimientos Realizados para la Adecuación a la LOPD y al RGPD",
                  details: "1 pág. · 35.102 bytes · Emitido por Consulpyme (Koldo Ochandiano Puelles, Consultor LOPD).",
                  desc: "Acredita formalmente la implantación de los procedimientos organizativos y técnicos exigidos por el RGPD (UE 2016/679) y la LOPDGDD (LO 3/2018).",
                  badge: "Certificado Oficial Público",
                },
                {
                  id: "encargado-tratamiento",
                  docId: "encargado-tratamiento",
                  filename: "Consulpyme - Encargado tratamiento_261023_121221.pdf",
                  title: "2. Contrato de Delegación del Tratamiento de Datos (Art. 28 RGPD)",
                  details: "1 pág. · 35.298 bytes · Suscrito entre SILVIA DE VEGA ARRIAGA e INFORPYME SERVICIOS INFORMÁTICOS SL.",
                  desc: "Contrato vinculante de encargo del tratamiento para los servicios de consultoría, adecuación continua y soporte en ejercicio de derechos ARCO-POL.",
                  badge: "Contrato Art. 28 RGPD",
                },
                {
                  id: "documento-seguridad",
                  docId: "documento-seguridad",
                  filename: "Documento seguridad_261023_121741.pdf",
                  title: "3. Registro de Actividades de Tratamiento (R.A.T.) y Documento de Seguridad",
                  details: "18 págs. · 116.016 bytes · SoftwareLOPD / Consulpyme · Sistemas CLIENTES-PROVEEDORES y GENERAL DE ADMINISTRACIÓN.",
                  desc: "Inventario íntegro de actividades de tratamiento, categorías de datos, análisis de riesgos, medidas de seguridad y Anexo V de encargados.",
                  badge: "R.A.T. Oficial Completo",
                },
              ].map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 rounded-2xl bg-neutral-50/80 border border-neutral-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-neutral-300 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="w-4 h-4 text-neutral-700 shrink-0" />
                      <h3 className="text-xs font-bold text-neutral-900">{doc.title}</h3>
                      <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-white text-neutral-700 border border-neutral-300">
                        {doc.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-500 leading-relaxed">{doc.desc}</p>
                    <p className="text-[10px] font-mono text-neutral-400">
                      {doc.details} · Archivo: <code>{doc.filename}</code>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0">
                    <a
                      href={`/api/legal-documents/${doc.docId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Ver PDF</span>
                    </a>
                    <a
                      href={`/api/legal-documents/${doc.docId}?download=1`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Enlace de regreso */}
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
