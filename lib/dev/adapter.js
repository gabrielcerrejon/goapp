import { createDefaultHomePage } from '@/lib/builder/schema';
import { DEFAULT_AVATAR_ID, DEFAULT_AVATAR_URL } from '@/lib/constants/avatars';
import { BRANDS } from '@/data/brands';

const IS_CLIENT = typeof window !== 'undefined';

export const DEV_USERS = {
  user1: {
    uid: 'dev-user1-static-id-12345',
    email: 'user1@local.dev',
    displayName: 'Carlos Martínez (User 1)',
    firstName: 'Carlos',
    lastName: 'Martínez',
    phone: '+34 612 345 678',
    currency: 'EUR',
    role: 'customer',
    avatarId: DEFAULT_AVATAR_ID,
    avatarUrl: DEFAULT_AVATAR_URL,
    isDev: true,
  },
  user2: {
    uid: 'dev-user2-static-id-12345',
    email: 'user2@local.dev',
    displayName: 'Elena Gómez (User 2)',
    firstName: 'Elena',
    lastName: 'Gómez',
    phone: '+34 698 765 432',
    currency: 'EUR',
    role: 'customer',
    avatarId: DEFAULT_AVATAR_ID,
    avatarUrl: DEFAULT_AVATAR_URL,
    isDev: true,
  },
  admin: {
    uid: 'dev-admin-static-id-12345',
    email: 'admin@local.dev',
    displayName: 'Administrador (Admin)',
    firstName: 'Admin',
    lastName: 'Master',
    currency: 'EUR',
    role: 'admin',
    avatarId: DEFAULT_AVATAR_ID,
    avatarUrl: DEFAULT_AVATAR_URL,
    isDev: true,
  },
};

function seedDevStore(store) {
  if (!store || typeof store !== 'object') store = {};

  // 1. Perfiles de usuario en la colección 'users'
  if (!store.users) store.users = {};
  if (!store.users[DEV_USERS.user1.uid]) {
    store.users[DEV_USERS.user1.uid] = { ...DEV_USERS.user1, id: DEV_USERS.user1.uid, createdAt: Date.now() - 86400000 * 30 };
  } else if (!store.users[DEV_USERS.user1.uid].currency) {
    store.users[DEV_USERS.user1.uid].currency = 'EUR';
  }
  if (!store.users[DEV_USERS.user2.uid]) {
    store.users[DEV_USERS.user2.uid] = { ...DEV_USERS.user2, id: DEV_USERS.user2.uid, createdAt: Date.now() - 86400000 * 15 };
  } else if (!store.users[DEV_USERS.user2.uid].currency) {
    store.users[DEV_USERS.user2.uid].currency = 'EUR';
  }
  if (!store.users[DEV_USERS.admin.uid]) {
    store.users[DEV_USERS.admin.uid] = { ...DEV_USERS.admin, id: DEV_USERS.admin.uid, createdAt: Date.now() - 86400000 * 60 };
  } else if (!store.users[DEV_USERS.admin.uid].currency) {
    store.users[DEV_USERS.admin.uid].currency = 'EUR';
  }

  [DEV_USERS.user1, DEV_USERS.user2, DEV_USERS.admin].forEach(u => {
    if (store.users[u.uid] && !store.users[u.uid].avatarUrl) {
      store.users[u.uid].avatarId = DEFAULT_AVATAR_ID;
      store.users[u.uid].avatarUrl = DEFAULT_AVATAR_URL;
    }
  });

  // 2. Direcciones de User 1 (Madrid)
  const u1AddrKey = `addresses_${DEV_USERS.user1.uid}`;
  if (!store[u1AddrKey] || Object.keys(store[u1AddrKey]).length === 0) {
    store[u1AddrKey] = {
      addr_u1_1: {
        id: 'addr_u1_1',
        firstName: 'Carlos',
        lastName: 'Martínez',
        address: 'Por establecer',
        city: 'Madrid',
        postalCode: '28046',
        country: 'ES',
        phone: '+34 612 345 678',
        isDefault: true
      },
      addr_u1_2: {
        id: 'addr_u1_2',
        firstName: 'Carlos',
        lastName: 'Martínez (Oficina)',
        address: 'Paseo de la Castellana 110, Planta 2',
        city: 'Madrid',
        postalCode: '28046',
        country: 'ES',
        phone: '+34 612 345 678',
        isDefault: false
      }
    };
  }

  // 3. Direcciones de User 2 (Barcelona) - NUNCA visibles para User 1
  const u2AddrKey = `addresses_${DEV_USERS.user2.uid}`;
  if (!store[u2AddrKey] || Object.keys(store[u2AddrKey]).length === 0) {
    store[u2AddrKey] = {
      addr_u2_1: {
        id: 'addr_u2_1',
        firstName: 'Elena',
        lastName: 'Gómez',
        address: 'Avinguda Diagonal 405, 1º 1ª',
        city: 'Barcelona',
        postalCode: '08008',
        country: 'ES',
        phone: '+34 698 765 432',
        isDefault: true
      },
      addr_u2_2: {
        id: 'addr_u2_2',
        firstName: 'Elena',
        lastName: 'Gómez (Estudio)',
        address: 'Carrer de Balmes 77, 3º',
        city: 'Barcelona',
        postalCode: '08007',
        country: 'ES',
        phone: '+34 698 765 432',
        isDefault: false
      }
    };
  }

  // 4. Métodos de Pago de User 1 (VISA y Mastercard de Carlos)
  const u1PmKey = `payment_methods_${DEV_USERS.user1.uid}`;
  if (!store[u1PmKey] || Object.keys(store[u1PmKey]).length === 0) {
    store[u1PmKey] = {
      pm_u1_1: {
        id: 'pm_u1_1',
        type: 'card',
        brand: 'visa',
        card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2028 },
        cardNumberMasked: '•••• •••• •••• 4242',
        cardHolder: 'Carlos Martínez',
        isDefault: true
      },
      pm_u1_2: {
        id: 'pm_u1_2',
        type: 'card',
        brand: 'mastercard',
        card: { brand: 'mastercard', last4: '8888', exp_month: 9, exp_year: 2027 },
        cardNumberMasked: '•••• •••• •••• 8888',
        cardHolder: 'Carlos Martínez',
        isDefault: false
      }
    };
  }

  // 5. Métodos de Pago de User 2 (Mastercard y VISA de Elena) - NUNCA visibles para User 1
  const u2PmKey = `payment_methods_${DEV_USERS.user2.uid}`;
  if (!store[u2PmKey] || Object.keys(store[u2PmKey]).length === 0) {
    store[u2PmKey] = {
      pm_u2_1: {
        id: 'pm_u2_1',
        type: 'card',
        brand: 'mastercard',
        card: { brand: 'mastercard', last4: '5555', exp_month: 6, exp_year: 2029 },
        cardNumberMasked: '•••• •••• •••• 5555',
        cardHolder: 'Elena Gómez',
        isDefault: true
      },
      pm_u2_2: {
        id: 'pm_u2_2',
        type: 'card',
        brand: 'visa',
        card: { brand: 'visa', last4: '1111', exp_month: 11, exp_year: 2026 },
        cardNumberMasked: '•••• •••• •••• 1111',
        cardHolder: 'Elena Gómez',
        isDefault: false
      }
    };
  }

  // 5.1 Colección intrínseca de Facetas de cada usuario (Universidad, Negocios, Gimnasio...)
  const u1FacetKey = `facetas_${DEV_USERS.user1.uid}`;
  if (!store[u1FacetKey] || Object.keys(store[u1FacetKey]).length === 0) {
    store[u1FacetKey] = {
      facet_u1_uni: {
        id: 'facet_u1_uni',
        userId: DEV_USERS.user1.uid,
        name: 'Universidad',
        description: 'Grado universitario, asignaturas y seguimiento académico',
        order: 0,
        elements: [
          {
            id: 'elem_uni_1',
            name: 'Álgebra Lineal y Geometría',
            photo: '',
            level: 3,
            characteristics: { creditos: 6, curso: '1º', semestre: '1' },
            notes: 'Examen final en enero',
            createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 10).toISOString(),
          },
          {
            id: 'elem_uni_2',
            name: 'Algoritmos y Estructuras de Datos',
            photo: '',
            level: 4,
            characteristics: { creditos: 6, curso: '2º', semestre: '1' },
            notes: 'Práctica evaluable sobre grafos',
            createdAt: new Date(Date.now() - 86400000 * 8).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 8).toISOString(),
          },
          {
            id: 'elem_uni_3',
            name: 'Sistemas Operativos y Redes',
            photo: '',
            level: 2,
            characteristics: { creditos: 6, curso: '2º', semestre: '2' },
            notes: 'Laboratorio de concurrencia y procesos',
            createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
          }
        ],
        createdAt: new Date(Date.now() - 86400000 * 15).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
      },
      facet_u1_biz: {
        id: 'facet_u1_biz',
        userId: DEV_USERS.user1.uid,
        name: 'Negocios',
        description: 'Proyectos empresariales, validación y estrategia comercial',
        order: 1,
        elements: [
          {
            id: 'elem_biz_1',
            name: 'Validación de Mercado y Producto',
            photo: '',
            level: 4,
            characteristics: { fase: 'Tracción', kpi: '10 clientes activos' },
            notes: 'Entrevistas de usuario semanales',
            createdAt: new Date(Date.now() - 86400000 * 12).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 12).toISOString(),
          },
          {
            id: 'elem_biz_2',
            name: 'Estrategia de Ventas y Cierre',
            photo: '',
            level: 2,
            characteristics: { embudo: 'B2B Outbound' },
            notes: 'Refinar propuesta de valor para directores',
            createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 7).toISOString(),
          }
        ],
        createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 7).toISOString(),
      },
      facet_u1_gym: {
        id: 'facet_u1_gym',
        userId: DEV_USERS.user1.uid,
        name: 'Gimnasio',
        description: 'Entrenamiento físico, rutinas y progresión de fuerza',
        order: 2,
        elements: [
          {
            id: 'elem_gym_1',
            name: 'Fuerza Tren Superior (Empuje / Tirón)',
            photo: '',
            level: 3,
            characteristics: { frecuencia: '4 días/semana', objetivo: 'Press banca 100kg' },
            notes: 'Subir 2.5kg progresivo cada semana',
            createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 10).toISOString(),
          },
          {
            id: 'elem_gym_2',
            name: 'Resistencia Cardiovascular y Movilidad',
            photo: '',
            level: 2,
            characteristics: { vo2max: 'Zona 2', sesion: '45 min' },
            notes: 'Carrera suave + estiramientos dinámicos',
            createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
          }
        ],
        createdAt: new Date(Date.now() - 86400000 * 13).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      }
    };
  }

  // Facetas independientes para User 2 (Elena)
  const u2FacetKey = `facetas_${DEV_USERS.user2.uid}`;
  if (!store[u2FacetKey] || Object.keys(store[u2FacetKey]).length === 0) {
    store[u2FacetKey] = {
      facet_u2_art: {
        id: 'facet_u2_art',
        userId: DEV_USERS.user2.uid,
        name: 'Estudio de Diseño y Arte',
        description: 'Portafolio, proyectos editoriales e investigación visual',
        order: 0,
        elements: [
          {
            id: 'elem_art_1',
            name: 'Identidad Visual & Tipografía Editorial',
            photo: '',
            level: 5,
            characteristics: { software: 'Glyphs / Illustrator' },
            notes: 'Terminar espaciado kerning familia sans',
            createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
            updatedAt: new Date(Date.now() - 86400000 * 6).toISOString(),
          }
        ],
        createdAt: new Date(Date.now() - 86400000 * 8).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 6).toISOString(),
      }
    };
  }

  // 5.2 Colección de Tareas y Progreso (Google Calendar + Groq AI Commitment Tracking)
  const u1TasksKey = `tasks_${DEV_USERS.user1.uid}`;
  if (!store[u1TasksKey] || Object.keys(store[u1TasksKey]).length === 0) {
    store[u1TasksKey] = {
      task_u1_1: {
        id: 'task_u1_1',
        userId: DEV_USERS.user1.uid,
        title: 'Práctica 2 de Algoritmos (Grafos y Árboles)',
        description: 'Implementación del algoritmo de Dijkstra y benchmarks',
        status: 'completed', // Tick (✓)
        facetId: 'facet_u1_uni',
        facetName: 'Universidad',
        elementId: 'elem_uni_2',
        elementName: 'Algoritmos y Estructuras de Datos',
        source: 'calendar',
        groqStatus: 'not_connected',
        groqMessage: 'No se ha conectado el agente de IA.',
        groqOutputRaw: null,
        associations: [],
        progressDelta: null,
        date: new Date(Date.now() - 86400000 * 1).toISOString(),
        createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 1).toISOString(),
      },
      task_u1_2: {
        id: 'task_u1_2',
        userId: DEV_USERS.user1.uid,
        title: 'Prospección B2B: 10 llamadas en frío',
        description: 'Contactar con directores de operaciones y validar propuesta de valor',
        status: 'half', // Línea horizontal naranja (➖)
        facetId: 'facet_u1_biz',
        facetName: 'Negocios',
        elementId: 'elem_biz_2',
        elementName: 'Estrategia de Ventas y Cierre',
        source: 'calendar',
        groqStatus: 'not_connected',
        groqMessage: 'No se ha conectado el agente de IA.',
        groqOutputRaw: null,
        associations: [],
        progressDelta: null,
        date: new Date().toISOString(),
        createdAt: new Date(Date.now() - 86400000 * 1).toISOString(),
        updatedAt: new Date().toISOString(),
      },
      task_u1_3: {
        id: 'task_u1_3',
        userId: DEV_USERS.user1.uid,
        title: 'Sesión de Fuerza: Sentadilla y Pierna',
        description: 'Entrenamiento programado en el gimnasio a las 18:00',
        status: 'missed', // X (✗)
        facetId: 'facet_u1_gym',
        facetName: 'Gimnasio',
        elementId: 'elem_gym_1',
        elementName: 'Fuerza Tren Superior (Empuje / Tirón)',
        source: 'calendar',
        groqStatus: 'not_connected',
        groqMessage: 'No se ha conectado el agente de IA.',
        groqOutputRaw: null,
        associations: [],
        progressDelta: null,
        date: new Date(Date.now() - 86400000 * 2).toISOString(),
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
      task_u1_4: {
        id: 'task_u1_4',
        userId: DEV_USERS.user1.uid,
        title: 'Repasar Álgebra Lineal: Diagonalización',
        description: 'Resolver ejercicios del tema 4 para el examen final',
        status: 'pending',
        facetId: 'facet_u1_uni',
        facetName: 'Universidad',
        elementId: 'elem_uni_1',
        elementName: 'Álgebra Lineal y Geometría',
        source: 'google_calendar',
        groqStatus: 'not_connected',
        groqMessage: 'No se ha conectado el agente de IA.',
        groqOutputRaw: null,
        associations: [],
        progressDelta: null,
        date: new Date(Date.now() + 86400000 * 1).toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    };
  }

  // 6. Pedidos independientes por UID
  if (!store.orders) store.orders = {};
  if (!store.deleted_order_ids) store.deleted_order_ids = [];

  if (!store.__seeded_orders) {
    if (!store.orders['ord_u1_sample'] && !store.deleted_order_ids.includes('ord_u1_sample')) {
      store.orders['ord_u1_sample'] = {
        id: 'ord_u1_sample',
        uid: DEV_USERS.user1.uid,
        total: 4999,
        subtotal: 4400,
        shippingCost: 599,
        shippingMethod: 'home_delivery',
        status: 'Entregado',
        paymentMode: 'simulation',
        shippingAddress: {
          firstName: 'Carlos',
          lastName: 'Martínez',
          address: 'Por establecer',
          city: 'Madrid',
          postalCode: '28046',
          country: 'ES'
        },
        items: [
          {
            productId: 'sample_prod_1',
            name: 'Camiseta Premium Algodón',
            price: 4400,
            quantity: 1,
            options: [{ name: 'Talla', value: 'L' }]
          }
        ],
        createdAt: Date.now() - 86400000 * 3
      };
    }
    if (!store.orders['ord_u2_sample'] && !store.deleted_order_ids.includes('ord_u2_sample')) {
      store.orders['ord_u2_sample'] = {
        id: 'ord_u2_sample',
        uid: DEV_USERS.user2.uid,
        total: 7999,
        subtotal: 7600,
        shippingCost: 399,
        shippingMethod: 'inpost_pudo',
        status: 'En tránsito',
        paymentMode: 'simulation',
        shippingAddress: {
          firstName: 'Elena',
          lastName: 'Gómez',
          address: 'Avinguda Diagonal 405, 1º 1ª',
          city: 'Barcelona',
          postalCode: '08008',
          country: 'ES'
        },
        items: [
          {
            productId: 'sample_prod_2',
            name: 'Zapatillas Urban Canvas',
            price: 7600,
            quantity: 1,
            options: [{ name: 'Talla', value: '38' }]
          }
        ],
        createdAt: Date.now() - 86400000
      };
    }
    store.__seeded_orders = true;
  }

  // Garantizar que cualquier pedido previamente eliminado jamás reaparezca
  if (Array.isArray(store.deleted_order_ids)) {
    store.deleted_order_ids.forEach(delId => {
      delete store.orders[delId];
    });
  }

  // 7. Categorías: se gestionan exclusivamente desde la base de datos (sin categorías preestablecidas)
  if (!store.categories) store.categories = {};

  // 7b. Marcas: se gestionan exclusivamente desde la base de datos
  if (!store.brands) store.brands = {};

  // 8. Productos iniciales garantizados (solo la primera vez si nunca se han sembrado)
  if (!store.__seeded_products && (!store.products || Object.keys(store.products).length === 0)) {
    store.products = {};
    const defaultProds = [
      {
        id: 'prod-1',
        name: 'Abrigo de Lana Premium',
        slug: 'abrigo-lana-premium',
        categoryId: '',
        category: '',
        price: 12900,
        compareAtPrice: 15900,
        originalPrice: 15900,
        rating: 0,
        reviewCount: 0,
        badge: 'Bestseller',
        brand: 'Atelier Nord',
        description: 'Confeccionado en mezcla de lana merino y cachemira con corte minimalista y forro térmico transpirable.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 35,
        sku: 'ABR-001',
        characteristics: {},
        features: [],
        sizes: ['XS', 'S', 'M', 'L', 'XL'],
        options: [
          { name: 'Talla', value: 'XS', stock: 5 },
          { name: 'Talla', value: 'S', stock: 8 },
          { name: 'Talla', value: 'M', stock: 12 },
          { name: 'Talla', value: 'L', stock: 6 },
          { name: 'Talla', value: 'XL', stock: 4 }
        ],
        createdAt: Date.now() - 1000000,
      },
      {
        id: 'prod-2',
        name: 'Jersey de Cachemira Cuello Alto',
        slug: 'jersey-cachemira-cuello-alto',
        categoryId: '',
        category: '',
        price: 8900,
        compareAtPrice: 0,
        originalPrice: 0,
        rating: 0,
        reviewCount: 0,
        badge: 'Exclusivo',
        brand: 'Atelier Nord',
        description: 'Tejido fino de cachemira 100% pura procedente de fuentes éticas, suave al tacto y máxima calidez.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 24,
        sku: 'JER-002',
        characteristics: {},
        features: [],
        sizes: ['S', 'M', 'L'],
        options: [
          { name: 'Talla', value: 'S', stock: 6 },
          { name: 'Talla', value: 'M', stock: 12 },
          { name: 'Talla', value: 'L', stock: 6 }
        ],
        createdAt: Date.now() - 900000,
      },
      {
        id: 'prod-3',
        name: 'Vestido Midi Satinado',
        slug: 'vestido-midi-satinado',
        categoryId: '',
        category: '',
        price: 7500,
        compareAtPrice: 9500,
        originalPrice: 9500,
        rating: 0,
        reviewCount: 0,
        badge: 'Oferta',
        brand: 'Aura Studio',
        description: 'Caída impecable en satén de seda sostenible con espalda descubierta y tirantes cruzados regulables.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: false,
        active: true,
        stock: 18,
        sku: 'VES-003',
        characteristics: {},
        features: [],
        sizes: ['XS', 'S', 'M', 'L'],
        options: [
          { name: 'Talla', value: 'XS', stock: 4 },
          { name: 'Talla', value: 'S', stock: 6 },
          { name: 'Talla', value: 'M', stock: 5 },
          { name: 'Talla', value: 'L', stock: 3 }
        ],
        createdAt: Date.now() - 800000,
      },
      {
        id: 'prod-4',
        name: 'Pantalón Chino Clásico Elástico',
        slug: 'pantalon-chino-clasico',
        categoryId: '',
        category: '',
        price: 5900,
        compareAtPrice: 0,
        originalPrice: 0,
        rating: 0,
        reviewCount: 0,
        badge: 'Nuevo',
        brand: 'Terra Goods',
        description: 'Algodón elástico peinado de alta densidad con acabado antipilling y costuras reforzadas de doble puntada.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 30,
        sku: 'PAN-004',
        characteristics: {},
        features: [],
        sizes: ['38', '40', '42', '44'],
        options: [
          { name: 'Talla', value: '38', stock: 6 },
          { name: 'Talla', value: '40', stock: 10 },
          { name: 'Talla', value: '42', stock: 8 },
          { name: 'Talla', value: '44', stock: 6 }
        ],
        createdAt: Date.now() - 700000,
      },
      {
        id: 'prod-5',
        name: 'Sobrecamisa de Pana Heavyweight',
        slug: 'sobrecamisa-pana-heavyweight',
        categoryId: '',
        category: '',
        price: 6900,
        compareAtPrice: 8500,
        originalPrice: 8500,
        rating: 0,
        reviewCount: 0,
        badge: 'Popular',
        brand: 'Terra Goods',
        description: 'Tejido de pana gruesa de 8 canales con tacto suave, estructura resistente y botones con efecto carey.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 20,
        sku: 'SOB-005',
        characteristics: {},
        features: [],
        sizes: ['S', 'M', 'L', 'XL'],
        options: [
          { name: 'Talla', value: 'S', stock: 4 },
          { name: 'Talla', value: 'M', stock: 8 },
          { name: 'Talla', value: 'L', stock: 6 },
          { name: 'Talla', value: 'XL', stock: 2 }
        ],
        createdAt: Date.now() - 600000,
      },
      {
        id: 'prod-6',
        name: 'Camiseta Básica Algodón Orgánico 240g',
        slug: 'camiseta-basica-algodon-organico',
        categoryId: '',
        category: '',
        price: 2900,
        compareAtPrice: 0,
        originalPrice: 0,
        rating: 0,
        reviewCount: 0,
        badge: 'Esencial',
        brand: 'Atelier Nord',
        description: 'Camiseta de gramaje pesado confeccionada en algodón orgánico peinado con certificación GOTS.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: false,
        active: true,
        stock: 40,
        sku: 'CAM-006',
        characteristics: {},
        features: [],
        sizes: ['XS', 'S', 'M', 'L', 'XL'],
        options: [
          { name: 'Talla', value: 'XS', stock: 5 },
          { name: 'Talla', value: 'S', stock: 10 },
          { name: 'Talla', value: 'M', stock: 12 },
          { name: 'Talla', value: 'L', stock: 10 },
          { name: 'Talla', value: 'XL', stock: 3 }
        ],
        createdAt: Date.now() - 500000,
      },
      {
        id: 'prod-7',
        name: 'Zapatillas de Cuero Minimalistas',
        slug: 'zapatillas-cuero-minimalistas',
        categoryId: '',
        category: '',
        price: 9500,
        compareAtPrice: 12000,
        originalPrice: 12000,
        rating: 0,
        reviewCount: 0,
        badge: 'Bestseller',
        brand: 'Vanguard Studio',
        description: 'Cuero napa vacuno de primera selección curtido en Italia con suela de caucho natural cosida a mano a 360 grados.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 24,
        sku: 'ZAP-007',
        characteristics: {},
        features: [],
        sizes: ['39', '40', '41', '42', '43'],
        options: [
          { name: 'Talla', value: '39', stock: 3 },
          { name: 'Talla', value: '40', stock: 5 },
          { name: 'Talla', value: '41', stock: 6 },
          { name: 'Talla', value: '42', stock: 6 },
          { name: 'Talla', value: '43', stock: 4 }
        ],
        createdAt: Date.now() - 400000,
      },
      {
        id: 'prod-8',
        name: 'Botines Chelsea de Ante Encerado',
        slug: 'botines-chelsea-ante',
        categoryId: '',
        category: '',
        price: 13900,
        compareAtPrice: 0,
        originalPrice: 0,
        rating: 0,
        reviewCount: 0,
        badge: 'Exclusivo',
        brand: 'Vanguard Studio',
        description: 'Botines de diseño inglés en ante repelente al agua, paneles elásticos de ajuste preciso y suela de crepé natural.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: false,
        active: true,
        stock: 15,
        sku: 'BOT-008',
        characteristics: {},
        features: [],
        sizes: ['40', '41', '42', '43'],
        options: [
          { name: 'Talla', value: '40', stock: 3 },
          { name: 'Talla', value: '41', stock: 4 },
          { name: 'Talla', value: '42', stock: 5 },
          { name: 'Talla', value: '43', stock: 3 }
        ],
        createdAt: Date.now() - 300000,
      },
      {
        id: 'prod-9',
        name: 'Gafas de Sol de Acetato Carey Polarizadas',
        slug: 'gafas-sol-acetato-carey',
        categoryId: '',
        category: '',
        price: 4900,
        compareAtPrice: 6500,
        originalPrice: 6500,
        rating: 0,
        reviewCount: 0,
        badge: 'Oferta',
        brand: 'Aura Studio',
        description: 'Montura geométrica en acetato orgánico italiano con lentes polarizadas de protección total UV400 categoría 3.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 35,
        sku: 'GAF-009',
        characteristics: {},
        features: [],
        sizes: ['Única'],
        options: [
          { name: 'Talla', value: 'Única', stock: 35 }
        ],
        createdAt: Date.now() - 200000,
      },
      {
        id: 'prod-10',
        name: 'Bolso Tote de Cuero Vegano Estructurado',
        slug: 'bolso-tote-cuero-vegano',
        categoryId: '',
        category: '',
        price: 11500,
        compareAtPrice: 0,
        originalPrice: 0,
        rating: 0,
        reviewCount: 0,
        badge: 'Bestseller',
        brand: 'Aura Studio',
        description: 'Diseño arquitectónico elaborado con piel vegetal biodegradable derivada de subproductos de manzana con compartimento para portátil.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: true,
        active: true,
        stock: 20,
        sku: 'BOL-010',
        characteristics: {},
        features: [],
        sizes: ['Única'],
        options: [
          { name: 'Talla', value: 'Única', stock: 20 }
        ],
        createdAt: Date.now() - 100000,
      },
      {
        id: 'prod-11',
        name: 'Gorro de Lana Merino Acanalado',
        slug: 'gorro-lana-merino-acanalado',
        categoryId: '',
        category: '',
        price: 3500,
        compareAtPrice: 0,
        originalPrice: 0,
        rating: 0,
        reviewCount: 0,
        badge: 'Nuevo',
        brand: 'Atelier Nord',
        description: 'Punto acanalado grueso de lana merino extrafina sin teñir con dobladillo ancho regulable y tacto sedoso sin picor.',
        images: ['/puro-reset-pantera-camiseta.jpg'],
        featured: false,
        active: true,
        stock: 28,
        sku: 'GOR-011',
        characteristics: {},
        features: [],
        sizes: ['Única'],
        options: [
          { name: 'Talla', value: 'Única', stock: 28 }
        ],
        createdAt: Date.now() - 50000,
      },
    ];
    defaultProds.forEach(p => {
      store.products[p.id] = p;
    });
    store.__seeded_products = true;
  }
  if (!store.products) store.products = {};

  // Asegurar categoryId y arrays de tallas en cualquier producto existente
  if (store.products) {
    Object.keys(store.products).forEach(id => {
      const p = store.products[id];
      if (p) {
        if (!p.categoryId && p.category) {
          p.categoryId = p.category;
        }
        if (!p.sizes && Array.isArray(p.options)) {
          p.sizes = p.options.filter(o => o.name && o.name.toLowerCase().includes('talla')).map(o => o.value);
        }
      }
    });
  }

  // Purgar de forma limpia cualquier mock antiguo de reseñas
  if (!store.__clean_reviews_zero_mock) {
    Object.keys(store).forEach(k => {
      if (k.startsWith('reviews_') || k === 'reviews') {
        delete store[k];
      }
    });
    if (store.products) {
      Object.keys(store.products).forEach(id => {
        if (store.products[id]) {
          store.products[id].rating = 0;
          store.products[id].reviewCount = 0;
        }
      });
    }
    store.__clean_reviews_zero_mock = true;
  }

  // 9. Página de inicio canónica You got this por defecto (idéntica a Firestore)
  if (!store.pages) store.pages = {};
  if (!store.__seeded_ygt_v1 || !store.pages.home) {
    const defaultHome = createDefaultHomePage();
    store.pages.home = {
      id: 'home',
      draft: defaultHome,
      published: defaultHome,
      updatedAt: new Date().toISOString(),
      __canonical_seed_ygt_v1: true,
    };
    store.__seeded_ygt_v1 = true;
  }

  // 10. Promociones: Sin promociones ficticias (gestionadas vía Stripe / Firestore)
  if (!store.promotions) store.promotions = {};

  return store;
}

let memoryStore = null;

export const getStore = () => {
  if (!memoryStore && typeof window === 'undefined' && typeof localStorage === 'undefined') memoryStore = seedDevStore({});
  if (!memoryStore) {
    try {
      const parsed = JSON.parse(localStorage.getItem('dev_db') || '{}');
      memoryStore = seedDevStore(parsed);
      localStorage.setItem('dev_db', JSON.stringify(memoryStore));
    } catch (e) {
      memoryStore = seedDevStore({});
    }
  }
  return memoryStore;
};

export const saveStore = (store) => {
  memoryStore = store;
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem('dev_db', JSON.stringify(store));
  } catch (e) {
    console.error("Error saving dev_db to localStorage:", e);
  }
};

const listeners = {};

export function emit(collection) {
  if (listeners[collection]) {
    listeners[collection].forEach(fn => fn());
  }
}

export function clearAllProducts() {
  const store = getStore();
  store.products = {};
  store.__seeded_products = true;
  saveStore(store);
  emit('products');
  return [];
}

export function clearAllReviews() {
  const store = getStore();
  Object.keys(store).forEach(k => {
    if (k.startsWith('reviews_') || k === 'reviews') {
      delete store[k];
      emit(k);
    }
  });
  if (store.products) {
    Object.keys(store.products).forEach(id => {
      if (store.products[id]) {
        store.products[id].rating = 0;
        store.products[id].reviewCount = 0;
      }
    });
    emit('products');
  }
  saveStore(store);
}

// Multi-tab synchronization support
if (IS_CLIENT) {
  window.addEventListener('storage', (e) => {
    if (e.key === 'dev_db') {
      try {
        memoryStore = JSON.parse(e.newValue || '{}');
        Object.keys(listeners).forEach(col => emit(col));
      } catch (err) {
        // ignore parse error
      }
    }
  });
}

export function subscribe(collection, callback) {
  if (!listeners[collection]) listeners[collection] = [];
  listeners[collection].push(callback);
  return () => {
    listeners[collection] = listeners[collection].filter(cb => cb !== callback);
  };
}

export function getCollection(col) {
  return getStore()[col] || {};
}

export function getCollectionArray(col) {
  const obj = getCollection(col);
  return Object.keys(obj).map(id => ({ id, ...obj[id] }));
}

export function getDoc(col, id) {
  return getCollection(col)[id] || null;
}

export function setDoc(col, id, data) {
  const store = getStore();
  if (!store[col]) store[col] = {};
  store[col][id] = { ...store[col][id], ...data, id };
  saveStore(store);
  emit(col);
  return store[col][id];
}

export function addDoc(col, data) {
  const id = Math.random().toString(36).substring(2, 15);
  return setDoc(col, id, data);
}

export function deleteDoc(col, id) {
  const store = getStore();
  if (store[col]) {
    let deleted = false;
    if (store[col][id]) {
      delete store[col][id];
      deleted = true;
    } else {
      const foundKey = Object.keys(store[col]).find(k => 
        k === id || 
        k.toLowerCase() === String(id).toLowerCase() || 
        store[col][k]?.id === id ||
        store[col][k]?.id?.toLowerCase() === String(id).toLowerCase()
      );
      if (foundKey) {
        delete store[col][foundKey];
        deleted = true;
      }
    }
    if (col === 'orders') {
      if (!store.deleted_order_ids) store.deleted_order_ids = [];
      if (!store.deleted_order_ids.includes(id)) {
        store.deleted_order_ids.push(id);
      }
    }
    saveStore(store);
    emit(col);
    return deleted;
  }
  return false;
}

// Dev Auth Methods
// Dev Auth Methods permanently disabled for security
export function setDevUser() {
  return null;
}

export function logoutDevUser() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('dev_user');
  }
}

export function getDevUser() {
  return null;
}
