"use client";

import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import Link from "@/components/shared/LocalizedLink";
import { getReturnsPolicy } from "@/lib/settings/returnsPolicy";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";

export default function TermsPage() {
  const storeConfig = useStoreConfig();
  const { locale } = useI18n();
  const policy = getReturnsPolicy(storeConfig);

  const storeName = storeConfig?.storeName || "PURO RESET";
  const legalName = !isMissingLegalValue(storeConfig?.legalName) ? storeConfig.legalName : null;
  const cif = !isMissingLegalValue(storeConfig?.cif) ? storeConfig.cif : null;
  const fiscalAddress = !isMissingLegalValue(storeConfig?.fiscalAddress) ? storeConfig.fiscalAddress : null;
  const registryData = !isMissingLegalValue(storeConfig?.registryData) ? storeConfig.registryData : null;
  const legalEmail = !isMissingLegalValue(storeConfig?.legalEmail)
    ? storeConfig.legalEmail
    : storeConfig?.contactEmail || "info@puroreset.com";
  const contactPhone = storeConfig?.contactPhone ? String(storeConfig.contactPhone).trim() : "";

  const freeShippingThreshold = Number(storeConfig?.freeShippingThreshold ?? 95);
  const deliveryTimeframe = storeConfig?.deliveryTimeframe || "24-48 horas laborables";
  const withdrawalDays = policy.withdrawalDays || 14;
  const refundTimeframeDays = policy.refundTimeframeDays || 14;
  const refundMethod = policy.refundMethod || "Mismo medio de pago utilizado en la transacción original (Stripe)";
  const returnCostIsStore = policy.returnCostPolicy === "store";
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
          Condiciones Generales de Contratación · LSSI-CE &amp; TRLGDCU
        </span>
        <h1 className="text-3xl sm:text-4xl font-black mt-2 text-gray-900 dark:text-white">
          Términos y Condiciones de Compra
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
          Última actualización: {updatedDateFormatted}
        </p>
      </div>

      <div className="space-y-8 text-sm sm:text-base leading-relaxed">
        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            1. Identificación del Titular y Objeto
          </h2>
          <p>
            Las presentes Condiciones Generales de Contratación regulan la adquisición de productos ofrecidos a través de la tienda online bajo la marca comercial <strong>{storeName}</strong>, conforme a la Ley 34/2002 (LSSI-CE) y al Real Decreto Legislativo 1/2007 (TRLGDCU):
          </p>
          <div className="bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-xl p-5 mt-3 space-y-2 text-sm">
            <p><strong>Nombre comercial / Marca:</strong> {storeName}</p>
            <p>
              <strong>Titular legal / Razón Social:</strong>{" "}
              {legalName || <span className="italic text-gray-500">Disponible previa consulta en el correo oficial de contacto</span>}
            </p>
            <p>
              <strong>NIF / CIF:</strong>{" "}
              {cif || <span className="italic text-gray-500">Disponible previa consulta en el correo oficial de contacto</span>}
            </p>
            <p>
              <strong>Domicilio Fiscal:</strong>{" "}
              {fiscalAddress || <span className="italic text-gray-500">Disponible previa consulta en el correo oficial de contacto</span>}
            </p>
            {registryData && (
              <p><strong>Datos Registrales / Régimen Jurídico:</strong> {registryData}</p>
            )}
            <p>
              <strong>Correo electrónico de contacto y soporte legal:</strong>{" "}
              <a href={`mailto:${legalEmail}`} className="text-[#FF5E00] underline font-mono">{legalEmail}</a>
            </p>
            {contactPhone && (
              <p>
                <strong>Teléfono de Atención al Cliente:</strong>{" "}
                <a href={`tel:${contactPhone.replace(/\s+/g, "")}`} className="text-[#FF5E00] underline font-mono">{contactPhone}</a>
              </p>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            2. Proceso de Compra, Precios e Impuestos
          </h2>
          <p>
            Todos los precios mostrados en el catálogo de <strong>{storeName}</strong> están expresados en Euros (€) e <strong>incluyen el Impuesto sobre el Valor Añadido (IVA)</strong> legalmente aplicable en España (21%).
          </p>
          <p className="mt-2">
            Los gastos de envío (o la gratuidad del envío para pedidos que alcancen o superen el umbral configurado de <strong>{freeShippingThreshold} €</strong>) y, en su caso, el coste de gestión del pago electrónico se desglosan de forma transparente y explícita en la pantalla de resumen antes de que el usuario confirme y autorice el pago.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            3. Disponibilidad de Stock y Reserva Temporal de Carrito
          </h2>
          <p>
            Al añadir una prenda al carrito, el sistema realiza una reserva temporal de inventario vinculada a la sesión del usuario para garantizar su disponibilidad durante el proceso de compra. Si el pedido no se formaliza dentro del periodo de validez de la reserva, las unidades vuelven a liberarse automáticamente al catálogo general.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            4. Medios de Pago Seguros
          </h2>
          <p>
            Los pagos se procesan íntegramente a través de la pasarela certificada <strong>Stripe</strong> (PCI-DSS Nivel 1) bajo cifrado TLS y autenticación reforzada SCA / 3D Secure. Ni <strong>{storeName}</strong> ni su titular almacenan números completos de tarjeta ni códigos CVV en sus servidores.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            5. Envíos, Plazos de Entrega y Transmisión del Riesgo
          </h2>
          <p>
            El plazo estimado de entrega estándar es de <strong>{deliveryTimeframe}</strong> desde la salida de almacén para envíos a España peninsular, ofreciéndose modalidades de entrega a domicilio y recogida en red Punto Pack / Locker. Los pedidos cuyo subtotal alcance o supere <strong>{freeShippingThreshold} €</strong> disfrutan de envío estándar gratuito.
          </p>
          <p className="mt-2">
            Puedes consultar el detalle completo de tarifas y transportistas en la página de{" "}
            <Link href="/shipping" className="text-[#FF5E00] underline">Información de Envíos y Entregas</Link>.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            6. Suscripciones Freemium y Cancelación
          </h2>
          <p>
            El usuario puede gestionar o cancelar sus funciones freemium y suscripciones en cualquier momento conforme a las condiciones del servicio digital a través de su Área Personal o soporte oficial.
          </p>
          <p className="mt-2">
            Consulta los detalles adicionales en nuestra{" "}
            <Link href="/cancellations" className="text-[#FF5E00] underline">Política de Cancelaciones</Link>.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            7. Conformidad del Servicio Digital
          </h2>
          <p>
            De conformidad con la normativa vigente sobre suministro de contenidos y servicios digitales, todos los planes y funcionalidades de <strong>{storeName}</strong> mantienen soporte continuo y disponibilidad garantizada durante todo el periodo de suscripción activo.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 text-gray-900 dark:text-white">
            8. Atención al Cliente, Reclamaciones y Jurisdicción
          </h2>
          <p>
            Para cualquier consulta, incidencia o reclamación, el cliente puede dirigirse a{" "}
            <a href={`mailto:${legalEmail}`} className="text-[#FF5E00] underline">{legalEmail}</a>
            {contactPhone ? ` o al teléfono ${contactPhone}` : ""}, así como consultar el procedimiento oficial en nuestra sección de{" "}
            <Link href="/claims" className="text-[#FF5E00] underline">Hojas de Reclamaciones y Resolución de Litigios</Link>.
          </p>
          <p className="mt-2">
            Las presentes condiciones se rigen por la legislación española. En caso de controversia, serán competentes los Juzgados y Tribunales del domicilio del consumidor y usuario conforme al artículo 90.2 del TRLGDCU.
          </p>
        </section>
      </div>
    </div>
  );
}
