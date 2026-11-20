"use client";

import { useState } from "react";
import Link from "next/link";
import useStoreConfig from "@/hooks/useStoreConfig";
import useI18n from "@/hooks/useI18n";
import { formatLegalDate, isMissingLegalValue } from "@/lib/utils/legalValidation";
import { getReturnsPolicy } from "@/lib/settings/returnsPolicy";
import AdminMissingLegalBanner from "@/components/legal/AdminMissingLegalBanner";
import toast from "react-hot-toast";

/* VERIFICAR CON ABOGADO: La plantilla de este documento y las condiciones de desistimiento deben ser validadas por un abogado especialista en Derecho de Consumo para confirmar que cumplen con exactitud la Directiva (UE) 2023/2673 y los Arts. 102 a 108 del TRLGDCU (Real Decreto Legislativo 1/2007). */

export default function ReturnsPolicyPage() {
  const storeConfig = useStoreConfig();
  const policy = getReturnsPolicy(storeConfig);
  const { locale } = useI18n();

  if (typeof window !== "undefined") {
    window.location.replace(`/${locale || "es-ES"}`);
    return null;
  }

  const isEn = locale === "en-US";
  const isFr = locale === "fr-FR";

  const storeName = storeConfig?.storeName || "PURO RESET";
  const legalName = !isMissingLegalValue(storeConfig?.legalName)
    ? storeConfig.legalName
    : storeName;
  const rawReturnAddress = policy.returnAddress || storeConfig?.returnAddress || "";
  const returnAddress = !isMissingLegalValue(rawReturnAddress)
    ? rawReturnAddress
    : isEn
    ? "Provided upon request via customer support email"
    : isFr
    ? "Communiquée sur demande via l'e-mail du service client"
    : "Facilitada en la confirmación de devolución o previa solicitud al correo oficial de soporte";
  const contactEmail = policy.contactEmail || storeConfig?.legalEmail || storeConfig?.contactEmail || "info@puroreset.com";
  const contactPhone = policy.contactPhone || storeConfig?.contactPhone || "";
  const withdrawalDays = policy.withdrawalDays || 14;
  const returnCostPolicy = policy.returnCostPolicy || "customer";
  const refundTimeframeDays = policy.refundTimeframeDays || 14;
  const refundMethod = policy.refundMethod || "Mismo medio de pago utilizado en la transacción original (Stripe)";
  const itemConditions = policy.itemConditions;
  const customOrdersExcluded = policy.customOrdersExcluded;
  const requestProcess = policy.requestProcess;

  const [copied, setCopied] = useState(false);

  const modelWithdrawalText = isEn
    ? `To: ${legalName} (${storeName})
Returns Address: ${returnAddress}
Email: ${contactEmail}

I hereby give notice that I withdraw from my contract of sale of the following goods:
- Order number: [Enter order number]
- Item(s) purchased: [Enter product name and size]
- Received on: [Date package received]
- Name of consumer: [Full name]
- Address of consumer: [Full postal address]
- Date: [Current date]`
    : isFr
    ? `À l'attention de : ${legalName} (${storeName})
Adresse de retour : ${returnAddress}
Email : ${contactEmail}

Je vous notifie par la présente ma rétractation du contrat portant sur la vente du bien ci-dessous :
- Numéro de commande : [Indiquer le numéro de commande]
- Article(s) acheté(s) : [Indiquer nom du produit et taille]
- Reçu le : [Date de réception du colis]
- Nom du consommateur : [Nom complet]
- Adresse du consommateur : [Adresse postale complète]
- Date : [Date du jour]`
    : `A la atención de: ${legalName} (${storeName})
Domicilio de devoluciones: ${returnAddress}
Correo electrónico: ${contactEmail}

Por la presente le comunico que desisto de mi contrato de compraventa del siguiente bien:
- Número de pedido: [Indicar número de pedido]
- Prenda(s) adquirida(s): [Indicar nombre del producto y talla]
- Pedido recibido el: [Fecha de recepción del paquete]
- Nombre del consumidor y usuario: [Nombre completo]
- Domicilio del consumidor: [Dirección completa]
- Fecha de la solicitud: [Fecha actual]`;

  const handleCopyForm = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(modelWithdrawalText).then(() => {
        setCopied(true);
        toast.success(isEn ? "Model withdrawal form copied" : isFr ? "Formulaire copié" : "Modelo de formulario copiado al portapapeles");
        setTimeout(() => setCopied(false), 3000);
      });
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50/60 py-12 sm:py-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <AdminMissingLegalBanner storeConfig={storeConfig} />

        {/* Cabecera */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs mb-8">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 uppercase tracking-widest mb-3">
            <span>🔄</span>
            <span>{isEn ? "Consumer Guarantees (EU Directive 2023/2673 & TRLGDCU)" : isFr ? "Garanties du Consommateur (Directive UE 2023/2673 & TRLGDCU)" : "Garantías del Consumidor (Art. 102 a 108 TRLGDCU)"}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 tracking-tight">
            {isEn ? "Returns Policy & Right of Withdrawal" : isFr ? "Politique de Retours et Droit de Rétractation" : "Política de Devoluciones y Derecho de Desistimiento"}
          </h1>
          <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
            {isEn
              ? `Learn your legal rights to return purchases, refund timeframes, warehouse delivery address, and return conditions in full compliance with European consumer protection legislation.`
              : isFr
              ? `Découvrez en toute transparence vos droits de retour, délais de remboursement, adresse de livraison de retour et conditions conformément à la réglementation européenne de protection des consommateurs.`
              : `Conoce con total claridad tus derechos legales para devolver prendas, plazos de reembolso, dirección de entrega física y condiciones conforme al Texto Refundido de la Ley General para la Defensa de los Consumidores y Usuarios (Real Decreto Legislativo 1/2007).`}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-neutral-400 border-t border-neutral-100 pt-4">
            <span>{isEn ? "Last updated" : isFr ? "Dernière mise à jour" : "Última actualización"}: {formatLegalDate(policy.legalUpdatedAt || storeConfig?.legalUpdatedAt, locale)}</span>
            <span>•</span>
            <span className="font-semibold text-neutral-800">{isEn ? `Statutory period: ${withdrawalDays} calendar days` : isFr ? `Délai légal : ${withdrawalDays} jours calendaires` : `Plazo legal: ${withdrawalDays} días naturales`}</span>
            <span>•</span>
            <span>{isEn ? `Refund: 100% via original payment method (${refundMethod})` : isFr ? `Remboursement : 100% via moyen de paiement d'origine (${refundMethod})` : `Reembolso: 100% por ${refundMethod}`}</span>
            <span>•</span>
            <span className="font-mono text-[11px]">{isEn ? "Entity" : isFr ? "Titulaire" : "Titular"}: {legalName}</span>
          </div>
        </div>

        {/* Articulado estructurado */}
        <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-10 shadow-xs space-y-8 text-neutral-700 text-sm leading-relaxed">

          {/* 1. Plazo de desistimiento */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">1.</span>
              <span>{isEn ? `Statutory Withdrawal Period (${withdrawalDays} Calendar Days)` : isFr ? `Délai Légal de Rétractation (${withdrawalDays} Jours Calendaires)` : `Plazo Legal de Desistimiento (${withdrawalDays} Días Naturales)`}</span>
            </h2>
            <p>
              {isEn
                ? `You have an unconditional right to withdraw from your purchase without penalty and without giving any reason within a period of ${withdrawalDays} calendar days from the date on which you or a third party indicated by you (other than the carrier) takes physical possession of the goods or collects the parcel from the selected InPost Locker / Point.`
                : isFr
                ? `Vous disposez d'un droit inconditionnel de vous rétracter de votre achat sans pénalité et sans motif dans un délai de ${withdrawalDays} jours calendaires à compter du jour où vous-même ou un tiers désigné par vous (autre que le transporteur) prend physiquement possession des biens.`
                : `Conforme al artículo 102 del Real Decreto Legislativo 1/2007, dispones de un derecho incondicional a desistir de tu compra sin necesidad de justificar tu decisión y sin penalización alguna, dentro de un plazo de ${withdrawalDays} días naturales a contar desde el día en que tú o un tercero indicado por ti (distinto del transportista) adquirió la posesión material del paquete o en que se retiró de la Taquilla InPost seleccionada.`}
            </p>
          </section>

          {/* 2. Procedimiento para ejercerlo */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">2.</span>
              <span>{isEn ? "How to Exercise Withdrawal (Online Function Directive EU 2023/2673)" : isFr ? "Comment Exercer la Rétractation (Fonction en Ligne Directive UE 2023/2673)" : "Cómo Ejercer el Desistimiento (Función en Línea Directiva UE 2023/2673)"}</span>
            </h2>
            <p>
              {isEn
                ? `Official procedure: ${requestProcess}. You can exercise your withdrawal through the following accessible channels:`
                : isFr
                ? `Procédure officielle : ${requestProcess}. Vous pouvez exercer votre rétractation via les canaux suivants :`
                : `Procedimiento oficial: ${requestProcess}. Para ejercer el derecho de desistimiento, basta con notificarnos tu decisión inequívoca a través de cualquiera de los siguientes canales accesibles:`}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-1.5">
                <strong className="text-neutral-900 block font-bold">{isEn ? "A. Online Function in User Profile" : isFr ? "A. Fonction en Ligne dans votre Profil" : "A. Función en Línea en tu Perfil de Usuario"}</strong>
                <p className="text-neutral-600">
                  {isEn
                    ? <>Go to your <Link href={`/${locale}/account/orders`} className="underline font-semibold text-neutral-900">Order History</Link>, select the delivered order and click <em>«Withdraw / Request Return»</em>.</>
                    : isFr
                    ? <>Rendez-vous dans votre <Link href={`/${locale}/account/orders`} className="underline font-semibold text-neutral-900">Historique des commandes</Link>, sélectionnez la commande livrée et cliquez sur <em>« Se rétracter / Demander un retour »</em>.</>
                    : <>En cumplimiento de la Directiva Europea (UE) 2023/2673, accede a tu <Link href={`/${locale}/account/orders`} className="underline font-semibold text-neutral-900">Historial de Pedidos</Link>, selecciona el pedido entregado y pulsa el botón <em>«Desistir / Solicitar Devolución»</em>.</>}
                </p>
              </div>
              <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-1.5">
                <strong className="text-neutral-900 block font-bold">{isEn ? "B. By Email" : isFr ? "B. Par Email" : "B. Por Correo Electrónico"}</strong>
                <p className="text-neutral-600">
                  {isEn
                    ? <>Send an email to <strong>{contactEmail}</strong> using the model form provided at the bottom of this page or mentioning your order number.</>
                    : isFr
                    ? <>Envoyez un email à <strong>{contactEmail}</strong> avec le formulaire type figurant au bas de cette page ou mentionnant votre numéro de commande.</>
                    : <>Enviando un correo a <strong>{contactEmail}</strong> con el formulario modelo normalizado que facilitamos al pie de esta página o indicando tu número de pedido y prenda a devolver.</>}
                </p>
              </div>
            </div>
            <p className="text-xs text-neutral-500 pt-1">
              {isEn
                ? "Upon receiving your withdrawal notice, we will immediately send you a formal acknowledgment of receipt by email with shipping instructions."
                : isFr
                ? "Dès réception de votre notification de rétractation, nous vous transmettrons un accusé de réception formel par email avec les instructions d'expédition."
                : "Tan pronto recibamos tu comunicación de desistimiento, te remitiremos sin demora por correo electrónico un acuse de recibo formal confirmando la solicitud y las instrucciones de envío."}
            </p>
          </section>

          {/* 3. Quién paga los gastos de envío */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">3.</span>
              <span>{isEn ? "Return Shipping Costs (Art. 108.1 TRLGDCU)" : isFr ? "Frais de Retour (Art. 108.1 TRLGDCU)" : "Costes de Envío de la Devolución (Art. 108.1 TRLGDCU)"}</span>
            </h2>
            <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200 text-xs space-y-2">
              {returnCostPolicy === "customer" ? (
                <>
                  <p className="font-semibold text-neutral-900">
                    {isEn
                      ? "In case of voluntary withdrawal, the customer bears the direct cost of returning the goods to our logistics facility (Art. 108.1 TRLGDCU)."
                      : isFr
                      ? "En cas de rétractation volontaire, l'acheteur prend en charge les frais directs de renvoi des biens vers notre centre logistique (Art. 108.1 TRLGDCU)."
                      : "Conforme a lo dispuesto en el artículo 108.1 del TRLGDCU, en caso de desistimiento voluntario, el comprador asumirá el coste directo de la devolución de los bienes a nuestro centro logístico."}
                  </p>
                  <p className="text-neutral-600">
                    {isEn
                      ? "You may arrange shipment with any insured courier of your choice or request a pre-paid InPost/Correos return label from support, the exact amount of which will be deducted from your final refund."
                      : isFr
                      ? "Vous pouvez affréter le transporteur assuré de votre choix ou demander une étiquette de retour prépayée auprès du support, dont le montant exact sera déduit du remboursement."
                      : "El cliente puede contratar el envío con la empresa de transporte de su elección debidamente asegurada, o bien solicitar una etiqueta de retorno prepagada de InPost/Correos a través de nuestro soporte, cuyo importe exacto se deducirá del reembolso final."}
                  </p>
                  <p className="text-neutral-600">
                    <em>{isEn ? "Essential exception:" : isFr ? "Exception fondamentale :" : "Excepción fundamental:"}</em> {isEn ? `If the return is due to a factory defect, flaw, or wrong item shipped, ${storeName} bears 100% of return shipping costs.` : isFr ? `Si le retour est dû à un défaut de fabrication ou à une erreur d'article, ${storeName} prend en charge 100% des frais de transport.` : `Si la devolución se debe a un defecto de fábrica, tara o error en la prenda enviada, ${storeName} asumirá el 100% de los gastos de transporte.`}
                  </p>
                </>
              ) : (
                <p className="font-semibold text-neutral-900">
                  {isEn
                    ? `${storeName} fully covers domestic return shipping costs for items returned within the statutory timeframe and condition.`
                    : isFr
                    ? `${storeName} prend intégralement en charge les frais de retour nationaux pour les retours effectués dans les délais et formes prescrits.`
                    : `${storeName} asume íntegramente los gastos de envío de devolución en territorio nacional para pedidos devueltos en plazo y forma.`}
                </p>
              )}
            </div>
          </section>

          {/* 4. Dirección de devolución */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">4.</span>
              <span>{isEn ? "Physical Warehouse Delivery Address" : isFr ? "Adresse Physique de Livraison des Retours" : "Dirección Física de Entrega de Paquetes Devueltos"}</span>
            </h2>
            <p>
              {isEn ? "Returned parcels must be sent directly to our inspection center:" : isFr ? "Les colis retournés doivent être expédiés à notre centre d'inspection :" : "Las prendas devueltas deben remitirse a nuestro centro de recepción e inspección:"}
            </p>
            <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-200 text-xs font-mono space-y-1">
              <div><strong>{isEn ? "Recipient:" : isFr ? "Destinataire :" : "Destinatario:"}</strong> {legalName} - Devoluciones {storeName}</div>
              <div><strong>{isEn ? "Physical delivery address:" : isFr ? "Adresse de livraison :" : "Dirección de entrega física:"}</strong> {returnAddress}</div>
              <div><strong>{isEn ? "Notification email:" : isFr ? "Email de notification :" : "Email de notificación:"}</strong> {contactEmail}</div>
              <div><strong>{isEn ? "Warehouse contact phone:" : isFr ? "Téléphone logistique :" : "Teléfono de contacto almacén:"}</strong> {contactPhone}</div>
            </div>
            <p className="text-xs text-neutral-500">
              {isEn
                ? `The customer must dispatch the goods no later than ${withdrawalDays} calendar days from informing us of the withdrawal decision.`
                : isFr
                ? `Le client doit renvoyer les biens au plus tard ${withdrawalDays} jours calendaires après avoir communiqué sa décision de rétractation.`
                : `El cliente deberá devolver los productos a más tardar en el plazo de ${withdrawalDays} días naturales a partir de la fecha en que nos comunique su decisión de desistimiento.`}
            </p>
          </section>

          {/* 5. Condiciones del producto y Reembolso */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">5.</span>
              <span>{isEn ? "Item Conditions & Refund Timeframe" : isFr ? "État des Articles et Délai de Remboursement" : "Estado de las Prendas y Plazo de Reembolso"}</span>
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-neutral-600">
              <li><strong>{isEn ? "Required item conditions:" : isFr ? "État requis de la pièce :" : "Condiciones de la prenda:"}</strong> {itemConditions}</li>
              <li>
                <strong>{isEn ? "Full refund:" : isFr ? "Remboursement intégral :" : "Reembolso íntegro:"}</strong>{" "}
                {isEn
                  ? `Reimbursement will be executed using the original payment method (${refundMethod}) within a maximum of ${refundTimeframeDays} calendar days upon receipt or proof of dispatch.`
                  : isFr
                  ? `Le remboursement sera effectué via le moyen de paiement d'origine (${refundMethod}) sous un délai maximal de ${refundTimeframeDays} jours calendaires.`
                  : `Se reintegrará el importe pagado por las prendas devueltas mediante el ${refundMethod} en un plazo máximo de ${refundTimeframeDays} días naturales.`}
              </li>
              <li>
                <strong>{isEn ? "Right of retention (Art. 107.3 TRLGDCU):" : isFr ? "Droit de rétention (Art. 107.3 TRLGDCU) :" : "Derecho de Retención (Art. 107.3 TRLGDCU):"}</strong>{" "}
                {isEn
                  ? `${storeName} reserves the right to withhold reimbursement until the goods have been received back at the warehouse or until the consumer supplies evidence of having sent back the goods.`
                  : isFr
                  ? `${storeName} se réserve le droit de différer le remboursement jusqu'à réception des biens ou jusqu'à fourniture d'une preuve de réexpédition.`
                  : `${storeName} se reserva el derecho legal a retener el reembolso hasta haber recibido efectivamente las prendas en el almacén o hasta que el comprador presente prueba fehaciente de la devolución (albarán sellado del transportista con número de seguimiento).`}
              </li>
            </ul>
          </section>

          {/* 6. Excepción: Encargos y Prendas Personalizadas */}
          {customOrdersExcluded && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                <span className="text-neutral-400">6.</span>
                <span>{isEn ? "Legal Exception: Custom Orders & Made-to-Measure Garments (Art. 103.c TRLGDCU)" : isFr ? "Exception Légale : Commandes sur Mesure et Articles Personnalisés (Art. 103.c TRLGDCU)" : "Excepción Legal: Encargos a Medida o Prendas Personalizadas (Art. 103.c TRLGDCU)"}</span>
              </h2>
              <div className="p-4 bg-amber-50/70 rounded-xl border border-amber-200/80 text-xs text-amber-950 space-y-1.5">
                <p className="font-bold uppercase tracking-wider">{isEn ? "Mandatory prior notice regarding custom orders:" : isFr ? "Information préalable obligatoire concernant les commandes personnalisées :" : "Aviso previo obligatorio sobre prendas por encargo:"}</p>
                <p>
                  {isEn
                    ? `Under Article 103.c of Royal Legislative Decree 1/2007 (and EU Directive 2011/83/EU), the right of withdrawal DOES NOT apply to the supply of goods made to consumer specifications or clearly personalized (such as made-to-measure tailoring, bespoke embroidery, or custom sizing).`
                    : isFr
                    ? `Conformément à l'article 103.c du Décret législatif royal 1/2007 (et Directive UE 2011/83/UE), le droit de rétractation NE S'APPLIQUE PAS aux biens confectionnés selon les spécifications du consommateur ou nettement personnalisés.`
                    : `De conformidad con el artículo 103.c del Real Decreto Legislativo 1/2007, el derecho de desistimiento NO será aplicable al suministro de bienes confeccionados conforme a las especificaciones del consumidor o claramente personalizados (tales como prendas con estampaciones o parches a medida, patronaje individual por encargo o modificaciones solicitadas expresamente por el cliente).`}
                </p>
                <p>
                  {isEn
                    ? `Whenever a custom order is placed, the customer is expressly notified prior to payment and must provide explicit affirmative consent acknowledging the loss of withdrawal rights.`
                    : isFr
                    ? `Pour toute commande personnalisée, le client en est expressément informé avant paiement et doit donner son accord explicite confirmant la renonciation au droit de rétractation.`
                    : `En caso de contratarse un producto por encargo o personalizado, el cliente será debidamente informado de esta circunstancia con carácter previo a la compra y deberá aceptarla de forma expresa antes de formalizar el pago.`}
                </p>
              </div>
            </section>
          )}

          {/* 7. Solicitud de Tallas Agotadas */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <span className="text-neutral-400">{customOrdersExcluded ? "7." : "6."}</span>
              <span>{isEn ? "Requests for Out of Stock Sizes" : isFr ? "Demandes de Tailles Épuisées" : "Solicitudes de Tallas No Disponibles"}</span>
            </h2>
            <p className="text-xs text-neutral-600">
              {isEn
                ? "Requesting restock notification for unavailable sizes is a free informational service. It creates no binding commitment, reservation, or pre-order charge. When the item restocks, an email notification is sent and the customer freely decides whether to place an order."
                : isFr
                ? "La demande de notification pour une taille épuisée est un service d'information gratuit sans aucun engagement financier ou pré-commande. Dès réapprovisionnement, un email informatif est envoyé."
                : "La solicitud de aviso de reposición para una talla agotada es un servicio gratuito de notificación. En ningún caso constituye un encargo en firme, un pedido precontractual o un compromiso de adquisición recíproco. No se realiza retención de fondos ni cargos bancarios. Cuando la prenda vuelve a estar disponible en almacén, se remite una notificación informativa y el cliente decide libremente si formaliza o no el pedido."}
            </p>
          </section>

          {/* 8. Modelo de Formulario Normalizado */}
          <section className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
                <span className="text-neutral-400">{customOrdersExcluded ? "8." : "7."}</span>
                <span>{isEn ? "Standard Model Withdrawal Form (Annex B TRLGDCU)" : isFr ? "Formulaire Type de Rétractation (Annexe B TRLGDCU)" : "Formulario Normalizado de Desistimiento (Anexo B TRLGDCU)"}</span>
              </h2>
              <button
                type="button"
                onClick={handleCopyForm}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-black transition-all cursor-pointer shadow-2xs"
              >
                {copied ? (isEn ? "✓ Copied" : isFr ? "✓ Copié" : "✓ Copiado") : (isEn ? "Copy template" : isFr ? "Copier le modèle" : "Copiar plantilla")}
              </button>
            </div>
            <p className="text-xs text-neutral-600">
              {isEn
                ? "(Complete and return this form only if you wish to withdraw from the contract by letter or email):"
                : isFr
                ? "(Veuillez compléter et renvoyer ce formulaire uniquement si vous souhaitez vous rétracter par courrier ou email) :"
                : "(Solo debes rellenar y enviar este formulario si deseas desistir del contrato por escrito o por correo electrónico):"}
            </p>
            <pre className="p-4 bg-neutral-900 text-neutral-100 rounded-2xl text-xs font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed border border-neutral-800">
              {modelWithdrawalText}
            </pre>
          </section>

        </div>

        {/* Volver */}
        <div className="mt-8 text-center text-xs text-neutral-500">
          <Link href={`/${locale}`} className="hover:text-neutral-900 underline underline-offset-4 transition-colors">
            ← {isEn ? "Back to shop" : isFr ? "Retour à la boutique" : "Volver a la tienda"}
          </Link>
        </div>

      </div>
    </div>
  );
}
