const LEGACY_FISCAL_PATTERNS = [
  /Gran V[ií]a\s*28/i,
  /28013\s*Madrid/i,
  /B-?88991122/i,
  /Tomo\s*42100/i,
  /Hoja\s*M-?745210/i,
  /PURO RESET\s*·\s*BY NOXA/i,
  /^\[?PENDIENTE\]?$/i,
  /^por\s+establecer$/i,
];

export function isLegacyFiscalValue(val) {
  if (!val || typeof val !== "string") return false;
  const trimmed = val.trim();
  if (trimmed.toUpperCase() === "[PENDIENTE]" || trimmed.toLowerCase() === "por establecer") return true;
  return LEGACY_FISCAL_PATTERNS.some((rx) => rx.test(trimmed));
}

export function sanitizeLegacyFiscalData(cfg) {
  if (!cfg || typeof cfg !== "object") return cfg;
  const next = { ...cfg };
  if (!next.legalName || isLegacyFiscalValue(next.legalName)) {
    next.legalName = "SILVIA DE VEGA ARRIAGA";
  }
  if (!next.cif || isLegacyFiscalValue(next.cif)) {
    next.cif = "50898353C";
  }
  if (!next.fiscalAddress || isLegacyFiscalValue(next.fiscalAddress)) {
    next.fiscalAddress = "C/ ROBLE, 15, LOECHES, 28890, Madrid";
  }
  if (!next.returnAddress || isLegacyFiscalValue(next.returnAddress)) {
    next.returnAddress = next.fiscalAddress || "C/ ROBLE, 15, LOECHES, 28890, Madrid";
  }
  if (!next.registryData || isLegacyFiscalValue(next.registryData)) {
    next.registryData = "Persona física / Empresaria individual (No sujeta a inscripción obligatoria en el Registro Mercantil)";
  }
  if (isLegacyFiscalValue(next.footerLocationText)) {
    next.footerLocationText = "Loeches, Madrid, 28890";
  }
  if (next.returnsPolicy && typeof next.returnsPolicy === "object") {
    next.returnsPolicy = {
      ...next.returnsPolicy,
      returnAddress: (!next.returnsPolicy.returnAddress || isLegacyFiscalValue(next.returnsPolicy.returnAddress))
        ? (next.returnAddress || "C/ ROBLE, 15, LOECHES, 28890, Madrid")
        : next.returnsPolicy.returnAddress,
    };
  }
  return next;
}

export const BOT_NAME = "";

export function isParentProjectFootprintActive(cfg) {
  if (!cfg || typeof cfg !== "object") return true;
  if (cfg.showParentProjectFootprint !== undefined) return Boolean(cfg.showParentProjectFootprint);
  if (cfg.showByNoxa !== undefined) return Boolean(cfg.showByNoxa);
  return true;
}

export function getEffectiveWhatsApp(cfg) {
  if (cfg?.useAlternativeWhatsApp && cfg?.alternativeWhatsApp?.trim()) {
    return cfg.alternativeWhatsApp.trim();
  }
  return cfg?.contactPhone?.trim() || "";
}

export const DEFAULT_AI_ASSISTANT_CONFIG = {
  primary: {
    name: "",
    avatar: "",
    personalityPreset: "friendly",
    personalityCustom: "",
  },
  secondary: {
    enabled: false,
    name: "",
    avatar: "",
    personalityPreset: "mysterious",
    personalityCustom: "",
  },
};

export const SENDCLOUD_HOME_SHIPPING_OPTIONS = [
  {
    code: "correos:standard",
    carrier: "Correos",
    carrierCode: "correos",
    name: "Correos Estándar Entrega a Domicilio",
    shortLabel: "Correos · Paq Estándar (Domicilio)",
    estimatedDays: "48 - 72 horas laborables",
    badge: "Estándar Oficial",
    description: "Entrega estándar a domicilio con seguimiento oficial de Correos y dos intentos de entrega.",
  },
  {
    code: "correos:premium",
    carrier: "Correos",
    carrierCode: "correos",
    name: "Correos Premium Entrega a Domicilio",
    shortLabel: "Correos · Paq Premium (Domicilio)",
    estimatedDays: "24 - 48 horas laborables",
    badge: "Prioritario",
    description: "Entrega prioritaria a domicilio operada por Correos con plazos preferentes.",
  },
  {
    code: "correos:light/domestic",
    carrier: "Correos",
    carrierCode: "correos",
    name: "Correos Paq Ligero Nacional",
    shortLabel: "Correos · Paq Ligero Nacional",
    estimatedDays: "48 - 72 horas laborables",
    badge: "Paq Ligero",
    description: "Envío ligero nacional operado por Correos con entrega en domicilio/buzón y seguimiento.",
  },
  {
    code: "correos_express:paq24",
    carrier: "Correos Express",
    carrierCode: "correos_express",
    name: "Correos Express Paq24",
    shortLabel: "Correos Express · Paq24 (Urgente 24h)",
    estimatedDays: "24 horas laborables",
    badge: "Urgente 24h",
    description: "Entrega urgente en 24 horas laborables a domicilio con aviso predictivo de franja horaria.",
  },
  {
    code: "correos_express:epaq24",
    carrier: "Correos Express",
    carrierCode: "correos_express",
    name: "Correos Express ePaq24",
    shortLabel: "Correos Express · ePaq24 (E-Commerce 24h)",
    estimatedDays: "24 horas laborables",
    badge: "ePaq 24h",
    description: "Modalidad e-commerce urgente en 24 horas laborables directamente en domicilio.",
  },
  {
    code: "correos_express:ecommerce",
    carrier: "Correos Express",
    carrierCode: "correos_express",
    name: "Correos Express Paq E-Commerce",
    shortLabel: "Correos Express · Paq E-Commerce",
    estimatedDays: "24 - 48 horas laborables",
    badge: "E-Commerce",
    description: "Servicio e-commerce a domicilio operado por Correos Express con seguimiento activo.",
  },
];

export const SENDCLOUD_PICKUP_SHIPPING_OPTIONS = [
  {
    code: "inpost_es:service_point,national_c2c",
    carrier: "InPost",
    carrierCode: "inpost_es",
    name: "InPost Punto de Servicio Nacional C2C",
    shortLabel: "InPost · Punto Pack y Taquillas Lockers 24/7",
    estimatedDays: "24 - 48 horas laborables",
    badge: "Económico · 24/7",
    description: "Recogida en taquillas inteligentes Lockers 24/7 y comercios Punto Pack cercanos.",
  },
  {
    code: "correos:standard/service_point",
    carrier: "Correos",
    carrierCode: "correos",
    name: "Correos Estándar Pudo Delivery",
    shortLabel: "Correos · Paq Estándar en Oficina / Citypaq",
    estimatedDays: "48 - 72 horas laborables",
    badge: "Oficina / Citypaq",
    description: "Recogida en la red oficial de oficinas de Correos y terminales automatizados Citypaq.",
  },
  {
    code: "correos:premium/service_point",
    carrier: "Correos",
    carrierCode: "correos",
    name: "Correos Premium Pudo Delivery",
    shortLabel: "Correos · Paq Premium en Oficina / Citypaq",
    estimatedDays: "24 - 48 horas laborables",
    badge: "Prioritario · Oficina",
    description: "Recogida prioritaria (24-48h) en oficinas de Correos y taquillas inteligentes Citypaq.",
  },
  {
    code: "correos_express:paq24/service_point",
    carrier: "Correos Express",
    carrierCode: "correos_express",
    name: "Correos Express Paq24 Entrega en Puntos de Servicio",
    shortLabel: "Correos Express · Paq24 en Puntos de Servicio",
    estimatedDays: "24 horas laborables",
    badge: "Urgente 24h · Punto",
    description: "Recogida urgente en 24h en puntos de servicio concertados de Correos Express.",
  },
];

const defaultStoreConfig = {
  storeName: "You got this",
  showParentProjectFootprint: false, // Huella de proyecto superior desactivada
  botName: BOT_NAME,
  aiAssistant: DEFAULT_AI_ASSISTANT_CONFIG,
  legalName: "",
  cif: "",
  fiscalAddress: "",
  legalEmail: "",
  contactEmail: "",
  contactPhone: "",
  useAlternativeWhatsApp: false,
  alternativeWhatsApp: "",
  logoUrl: "",
  registryData: "Persona física / Empresaria individual (No sujeta a inscripción obligatoria en el Registro Mercantil)",
  returnAddress: "C/ ROBLE, 15, LOECHES, 28890, Madrid",
  legalUpdatedAt: "2026-10-23T00:00:00.000Z",
  freeShippingThreshold: 95,
  deliveryTimeframe: "24-48 horas laborables",
  defaultHomeShippingMethod: "correos:standard",
  defaultPickupShippingMethod: "inpost_es:service_point,national_c2c",
  enableUnstampedShipping: false,
  withdrawalDays: 14,
  returnCostPolicy: "customer", // 'customer' (comprador según art. 108.1 TRLGDCU) o 'store' (asumido por la tienda)
  itemConditions: "Prendas no lavadas ni usadas más allá de la mera comprobación de talla, con todas sus etiquetas y precintos originales intactos, preferiblemente en su embalaje protector.",
  refundTimeframeDays: 14,
  refundMethod: "Mismo medio de pago utilizado en la transacción original (Stripe)",
  customOrdersExcluded: true,
  returnsRequestProcess: "A través de la función en línea en el Historial de Pedidos de tu cuenta o enviando un correo con el formulario modelo normalizado.",
  returnsPolicy: {
    withdrawalDays: 14,
    returnCostPolicy: "customer",
    itemConditions: "Prendas no lavadas ni usadas más allá de la mera comprobación de talla, con todas sus etiquetas y precintos originales intactos, preferiblemente en su embalaje protector.",
    refundTimeframeDays: 14,
    refundMethod: "Mismo medio de pago utilizado en la transacción original (Stripe)",
    returnAddress: "C/ ROBLE, 15, LOECHES, 28890, Madrid",
    contactEmail: "info@puroreset.com",
    contactPhone: "+34 910 000 000",
    customOrdersExcluded: true,
    requestProcess: "A través de la función en línea en el Historial de Pedidos de tu cuenta o enviando un correo con el formulario modelo normalizado.",
    legalUpdatedAt: "2026-10-23T00:00:00.000Z",
  },
  customOrdersPolicy: "no_withdrawal_custom", // art. 103.c TRLGDCU
  footerLocationText: "Loeches, Madrid, 28890",
  socialMedia: {
    instagram: "puroreset.atelier",
    tiktok: "",
    x: "",
    facebook: "",
    youtube: "",
    threads: "",
  },
  currency: "eur",
  locale: "es-ES",
  country: "ES",
  defaultTheme: "light",
  mainBgColor: "#0A0E17",
  themeLightTone: "#F3F4F6",
  themeDarkTone: "#0A0E17",
  features: {
    wishlist: true,
    reviews: true,
    addresses: true,
    promotions: true,
    coupons: false
  },
  catalogOptions: {
    showOutOfStock: true
  },
  cartReservationDays: 7
};

const storeConfig = { ...defaultStoreConfig };

if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('cached_store_config');
  } catch (e) {}

  try {
    // 2. Check dev adapter database
    const raw = localStorage.getItem('dev_db');
    if (raw) {
      const parsed = JSON.parse(raw);
      const savedCfg = sanitizeLegacyFiscalData(parsed?.settings?.store_config || {});
      if (savedCfg.botName) {
        storeConfig.botName = savedCfg.botName;
      }
      if (savedCfg.storeName) {
        storeConfig.storeName = savedCfg.storeName;
      }
      if (savedCfg.legalName) {
        storeConfig.legalName = savedCfg.legalName;
      }
      if (savedCfg.cif) {
        storeConfig.cif = savedCfg.cif;
      }
      if (savedCfg.fiscalAddress) {
        storeConfig.fiscalAddress = savedCfg.fiscalAddress;
      }
      if (savedCfg.legalEmail) {
        storeConfig.legalEmail = savedCfg.legalEmail;
      }
      if (savedCfg.contactPhone) {
        storeConfig.contactPhone = savedCfg.contactPhone;
      }
      if (typeof savedCfg.useAlternativeWhatsApp === 'boolean') {
        storeConfig.useAlternativeWhatsApp = savedCfg.useAlternativeWhatsApp;
      }
      if (typeof savedCfg.alternativeWhatsApp === 'string') {
        storeConfig.alternativeWhatsApp = savedCfg.alternativeWhatsApp;
      }
      if (savedCfg.logoUrl) {
        storeConfig.logoUrl = savedCfg.logoUrl;
      }
      if (savedCfg.registryData) {
        storeConfig.registryData = savedCfg.registryData;
      }
      if (savedCfg.withdrawalDays) {
        storeConfig.withdrawalDays = savedCfg.withdrawalDays;
      }
      if (savedCfg.returnCostPolicy) {
        storeConfig.returnCostPolicy = savedCfg.returnCostPolicy;
      }
      if (savedCfg.returnsPolicy) {
        storeConfig.returnsPolicy = { ...storeConfig.returnsPolicy, ...savedCfg.returnsPolicy };
      }
      if (savedCfg.socialMedia && typeof savedCfg.socialMedia === 'object') {
        storeConfig.socialMedia = { ...storeConfig.socialMedia, ...savedCfg.socialMedia };
      }
      if (savedCfg.currency) {
        storeConfig.currency = savedCfg.currency;
      }
      if (savedCfg.locale) {
        storeConfig.locale = savedCfg.locale;
      }
      if (savedCfg.defaultTheme) {
        storeConfig.defaultTheme = savedCfg.defaultTheme;
      }
      if (savedCfg.mainBgColor) {
        storeConfig.mainBgColor = savedCfg.mainBgColor;
      }
      if (savedCfg.themeLightTone) {
        storeConfig.themeLightTone = savedCfg.themeLightTone;
      }
      if (savedCfg.themeDarkTone) {
        storeConfig.themeDarkTone = savedCfg.themeDarkTone;
      }
    }
  } catch (e) {}
}

export * from './themePresets.js';
export { defaultStoreConfig };
export default storeConfig;
