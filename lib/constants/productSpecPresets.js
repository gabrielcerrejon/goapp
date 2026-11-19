/**
 * Plantillas predefinidas (presets) de especificaciones y materiales para agilizar
 * la creación de productos en el panel de administración.
 *
 * No alteran el formato guardado en Firestore: simplemente rellenan los campos
 * editables de `generalSpecs` (material, corte, temporada, cuidados) y `customSpecs`.
 */

export const PRODUCT_SPEC_PRESETS = [
  {
    id: 'camiseta-algodon',
    label: 'Camiseta de algodón',
    keywords: ['camiseta', 't-shirt', 'tshirt', 'tee', 'polo', 'manga corta', 'manga larga'],
    general: {
      material: '100% Algodón orgánico peinado (240 GSM)',
      corte: 'Relaxed / Boxy fit',
      temporada: 'Atemporal (Todo el año)',
      cuidados: 'Lavar a máquina a máx. 30°C del revés, no usar secadora',
    },
    custom: [
      { key: 'Gramaje', value: '240 GSM' },
      { key: 'Cuello', value: 'Canalé reforzado de alta recuperación' },
    ],
  },
  {
    id: 'sudadera-felpa',
    label: 'Sudadera / Hoodie',
    keywords: ['sudadera', 'hoodie', 'crewneck', 'felpa', 'jersey', 'sweater', 'pullover'],
    general: {
      material: '100% Algodón Heavyweight French Terry (400 GSM)',
      corte: 'Oversize estructurado',
      temporada: 'Otoño / Invierno',
      cuidados: 'Lavar en frío (30°C) con colores similares, secar en plano',
    },
    custom: [
      { key: 'Gramaje', value: '400 GSM' },
      { key: 'Interior', value: 'Felpa de alta densidad' },
    ],
  },
  {
    id: 'vaquero-denim',
    label: 'Vaquero / Denim',
    keywords: ['vaquero', 'vaqueros', 'jean', 'jeans', 'denim', 'selvedge'],
    general: {
      material: '100% Algodón Denim (13.5 oz)',
      corte: 'Straight / Baggy fit',
      temporada: 'Atemporal (Todo el año)',
      cuidados: 'Lavar a máquina a 30°C del revés, secar al aire sin secadora',
    },
    custom: [
      { key: 'Densidad del tejido', value: '13.5 oz' },
      { key: 'Acabado', value: 'Lavado enzimático sanforizado' },
    ],
  },
  {
    id: 'pantalon-cargo',
    label: 'Pantalón / Cargo',
    keywords: ['pantalon', 'pantalones', 'cargo', 'jogger', 'chino', 'trouser', 'pants', 'short', 'bermuda'],
    general: {
      material: '98% Algodón Twill de sarga, 2% Elastano',
      corte: 'Relaxed tapered',
      temporada: 'Atemporal (Todo el año)',
      cuidados: 'Lavar a máquina a 30°C, planchar a temperatura media',
    },
    custom: [
      { key: 'Cintura', value: 'Ergonómica con ajuste funcional' },
    ],
  },
  {
    id: 'zapatillas-calzado',
    label: 'Zapatillas',
    keywords: ['zapatilla', 'zapatillas', 'sneaker', 'sneakers', 'calzado', 'zapato', 'zapatos', 'bota', 'botin', 'runner'],
    general: {
      material: 'Exterior: Piel genuina y malla técnica · Suela: Goma vulcanizada',
      corte: 'Horma estándar (True to size)',
      temporada: 'Atemporal (Todo el año)',
      cuidados: 'Limpiar en seco con cepillo suave y paño húmedo; no usar lavadora',
    },
    custom: [
      { key: 'Suela', value: 'Goma de alta tracción antideslizante' },
      { key: 'Plantilla', value: 'Amortiguación ergonómica transpirable' },
    ],
  },
  {
    id: 'chaqueta-abrigo',
    label: 'Chaqueta / Abrigo',
    keywords: ['chaqueta', 'abrigo', 'cazadora', 'bomber', 'parka', 'puffer', 'chubasquero', 'jacket', 'coat', 'overshirt', 'sobrecamisa'],
    general: {
      material: 'Exterior: Poliamida técnica repelente al agua · Forro: Sarga transpirable',
      corte: 'Regular / Layering fit',
      temporada: 'Otoño / Invierno',
      cuidados: 'Lavar en ciclo delicado a 30°C o limpieza en seco; no planchar',
    },
    custom: [
      { key: 'Protección', value: 'Cortavientos y acabado repelente al agua' },
    ],
  },
  {
    id: 'accesorio-gorra',
    label: 'Gorra / Accesorio',
    keywords: ['gorra', 'gorro', 'beanie', 'cap', 'bolso', 'mochila', 'cartera', 'cinturon', 'calcetin', 'calcetines', 'accesorio'],
    general: {
      material: '100% Algodón Twill cepillado / Nylon técnico resistente',
      corte: 'Talla única ajustable',
      temporada: 'Atemporal (Todo el año)',
      cuidados: 'Limpieza localizada con paño húmedo y jabón neutro',
    },
    custom: [
      { key: 'Ajuste', value: 'Cierre trasero regulable' },
    ],
  },
];

function normalizeDetectText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detecta el preset de especificaciones más adecuado según el nombre del producto
 * (prioritario) y, de forma secundaria, la categoría seleccionada.
 */
export function detectProductSpecPreset(productName = '', categoryText = '') {
  const normName = normalizeDetectText(productName);
  const normCategory = normalizeDetectText(categoryText);

  if (!normName && !normCategory) return null;

  const findMatch = (haystack) => {
    if (!haystack) return null;
    for (const preset of PRODUCT_SPEC_PRESETS) {
      for (const kw of preset.keywords) {
        const normKw = normalizeDetectText(kw);
        if (!normKw) continue;
        // Coincidencia de palabra/frase completa o prefijo plural simple
        const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(^|\\s)${escaped}(s|es)?(\\s|$)`, 'i');
        if (regex.test(haystack)) {
          return preset;
        }
      }
    }
    return null;
  };

  return findMatch(normName) || findMatch(normCategory) || null;
}
