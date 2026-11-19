/**
 * Registro Controlado de Elementos y Secciones Complejas de Código
 * Arquitectura Tipo B: Elementos no reproducibles mediante primitivas nativas.
 *
 * Previene ejecución de código arbitrario o imports dinámicos de cadenas de BD.
 */

const registry = new Map();

/**
 * Registra un componente complejo en el sistema.
 * @param {string} complexType - Identificador único del tipo complejo
 * @param {object} config - Configuración del componente
 * @param {string} config.name - Nombre descriptivo legible
 * @param {string} [config.description] - Descripción de propósito técnico
 * @param {React.ComponentType} config.component - Componente React
 * @param {string} [config.category] - 'element' | 'section' | 'background'
 * @param {object} [config.defaultMetadata] - Metadatos inertes iniciales
 */
export function registerComplexComponent(complexType, config) {
  if (!complexType || typeof complexType !== "string") {
    throw new Error("[ComplexRegistry] complexType must be a non-empty string");
  }
  if (!config || !config.component) {
    throw new Error(`[ComplexRegistry] Component reference missing for "${complexType}"`);
  }

  registry.set(complexType, {
    complexType,
    name: config.name || complexType,
    description: config.description || "Componente programado con comportamiento por código.",
    component: config.component,
    category: config.category || "element",
    defaultMetadata: config.defaultMetadata || {},
  });
}

/**
 * Obtiene la definición de un componente registrado.
 */
export function getComplexComponent(complexType) {
  return registry.get(complexType) || null;
}

/**
 * Comprueba si un tipo complejo está registrado de forma segura.
 */
export function isComplexRegistered(complexType) {
  return registry.has(complexType);
}

/**
 * Lista todos los componentes complejos registrados.
 */
export function listComplexComponents() {
  return Array.from(registry.values());
}

/**
 * Helper para crear el nodo canónico de un elemento complejo para el schema.
 */
export function createComplexElementNode(complexType, overrides = {}) {
  const registered = getComplexComponent(complexType);
  const name = overrides.name || registered?.name || complexType;

  return {
    id: overrides.id || `el_comp_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
    type: "complex",
    complexType,
    category: "complex",
    name,
    content: {
      title: name,
      ...overrides.content,
    },
    style: {
      ...overrides.style,
    },
    visibility: {
      active: true,
      desktop: true,
      tablet: true,
      mobile: true,
      ...(overrides.visibility || {}),
    },
    responsive: {
      hideOnDesktop: false,
      hideOnTablet: false,
      hideOnMobile: false,
      ...(overrides.responsive || {}),
    },
    viewports: {
      desktop: { hidden: false },
      tablet: { hidden: false },
      mobile: { hidden: false },
      ...(overrides.viewports || {}),
    },
    metadata: {
      ...(registered?.defaultMetadata || {}),
      ...(overrides.metadata || {}),
    },
  };
}
