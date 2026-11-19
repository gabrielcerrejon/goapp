/**
 * ==============================================================================
 * CHATBOT MODULE - AUTO CONFIGURATION ENGINE (auto-config.js)
 * ==============================================================================
 * Motor autónomo de ingesta que escanea el proyecto anfitrión de Next.js para:
 * 1. Extraer el sistema de diseño (colores, tipografías, border-radius, estética visual)
 *    a partir de `config/designSystem.js`, `design.md`, `globals.css` o `tailwind.config.js`.
 * 2. Extraer o configurar los teléfonos de emergencia y soporte (`FALLBACK_PHONE`,
 *    `FALLBACK_WHATSAPP`) desde variables de entorno o analizando componentes de pie de página.
 * 3. Exportar un archivo unificado y tipado `theme-config.json` que el widget del chat
 *    aplica automáticamente mediante variables CSS dinámicas.
 *
 * Ejecutable directo:
 *   node chatbot-module/config/auto-config.js
 * ==============================================================================
 */

const fs = require('fs');
const path = require('path');

// Configuración por defecto adaptada a la estética técnica y luxury streetwear
const DEFAULT_THEME = {
  colors: {
    primary: '#0A1128',            // Midnight Navy
    primaryForeground: '#FFFFFF',  // Texto blanco
    secondary: '#121826',          // Superficie oscura de tarjetas
    secondaryForeground: '#FFFFFF',
    background: '#060A14',         // Fondo del contenedor del chat
    foreground: '#FFFFFF',         // Texto principal
    muted: '#94A3B8',              // Texto secundario
    accent: '#FF5E00',             // Naranja fuego característico
    accentYellow: '#FFCB42',       // Dorado / Speed Yellow
    border: 'rgba(255, 255, 255, 0.1)', // Borde sutil transparente
    chatBubbleUser: '#FF5E00',     // Burbuja usuario en acento
    chatBubbleBot: '#0E1626',      // Burbuja chatbot en azul marino atelier
  },
  typography: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    fontDisplay: "'Exo 2', sans-serif",
    baseSize: '14px',
  },
  borderRadius: {
    widget: '12px',                // Radio de la ventana flotante (estética brutalist / clean)
    bubble: '8px',                 // Radio de las burbujas
    button: '9999px',              // Radio del botón flotante
  },
  visualStyle: 'glassmorphism',    // 'modern' | 'minimal' | 'glassmorphism' | 'neo-brutalist'
  backdropBlur: true,
  boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.7), 0 0 20px rgba(255, 94, 0, 0.15)',
};

// Configuración de emergencia y fallback para derivación humana
const DEFAULT_EMERGENCY_CONTACT = {
  FALLBACK_PHONE: '+34 910 000 000',
  FALLBACK_WHATSAPP: '+34 910 000 000',
  SUPPORT_EMAIL: 'info@puroreset.com',
  HUMAN_SUPPORT_HOURS: 'Lunes a Viernes de 10:00 a 19:00 (GMT+1 · Madrid)',
  FALLBACK_MESSAGE: '¿Deseas hablar con un especialista del atelier? Puedes contactarnos de inmediato:',
};

/**
 * Encuentra la raíz del proyecto anfitrión subiendo recursivamente.
 * Soporta estar dentro de una carpeta 'chatbot' o en la raíz de cualquier web.
 */
function findProjectRoot(startDir = __dirname) {
  let currentDir = startDir;
  let candidateRoot = null;

  while (true) {
    const pkgPath = path.join(currentDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const isChatbotModuleFolder = currentDir.endsWith(path.sep + 'chatbot-module') || currentDir.endsWith('/chatbot-module');
      const isChatbotFolder = currentDir.endsWith(path.sep + 'chatbot') || currentDir.endsWith('/chatbot');

      if (!isChatbotModuleFolder) {
        if (!candidateRoot) candidateRoot = currentDir;
        // Si encontramos que el directorio padre tiene config/ o app/, preferimos el proyecto padre
        const parentDir = path.dirname(currentDir);
        const parentHasConfig = fs.existsSync(path.join(parentDir, 'config', 'designSystem.js')) || 
                                fs.existsSync(path.join(parentDir, 'config', 'store.config.js')) ||
                                fs.existsSync(path.join(parentDir, 'messages'));
        if (isChatbotFolder && parentHasConfig) {
          return parentDir;
        }
      }
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      return candidateRoot || path.resolve(__dirname, '../..');
    }
    currentDir = parentDir;
  }
}

/**
 * Escanea archivos en busca de `config/designSystem.js` o `designTokens`
 */
function scanDesignSystemJs(projectRoot) {
  const candidateFiles = [
    path.join(projectRoot, 'config', 'designSystem.js'),
    path.join(projectRoot, 'src', 'config', 'designSystem.js'),
    path.join(projectRoot, 'config', 'design-system.js'),
    path.join(projectRoot, 'designSystem.js'),
  ];

  for (const filePath of candidateFiles) {
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const extracted = {
          source: path.basename(filePath),
          colors: {},
          typography: {},
          borderRadius: {},
        };

        // Extraer colores canónicos de designTokens
        const primaryMatch = content.match(/primary:\s*['"](#?[a-zA-Z0-9]+)['"]/i);
        const accentFlameMatch = content.match(/accentFlame:\s*['"](#?[a-zA-Z0-9]+)['"]/i);
        const accentYellowMatch = content.match(/accentYellow:\s*['"](#?[a-zA-Z0-9]+)['"]/i);
        const bgDarkMatch = content.match(/backgroundDark:\s*['"](#?[a-zA-Z0-9]+)['"]/i);
        const surfaceDarkMatch = content.match(/surfaceDark:\s*['"](#?[a-zA-Z0-9]+)['"]/i);
        const borderDarkMatch = content.match(/borderDark:\s*['"](#?[a-zA-Z0-9]+)['"]/i);

        if (primaryMatch) extracted.colors.primary = primaryMatch[1];
        if (accentFlameMatch) extracted.colors.accent = accentFlameMatch[1];
        if (accentYellowMatch) extracted.colors.accentYellow = accentYellowMatch[1];
        if (bgDarkMatch) extracted.colors.background = bgDarkMatch[1];
        if (surfaceDarkMatch) extracted.colors.secondary = surfaceDarkMatch[1];
        if (borderDarkMatch) extracted.colors.border = borderDarkMatch[1];

        // Bubble colors adaptados
        extracted.colors.chatBubbleUser = extracted.colors.accent || '#FF5E00';
        extracted.colors.chatBubbleBot = extracted.colors.secondary || '#121826';
        extracted.colors.foreground = '#FFFFFF';

        return extracted;
      } catch (err) {
        console.warn(`[auto-config] Error leyendo ${filePath}:`, err.message);
      }
    }
  }
  return null;
}

/**
 * Escanea archivos en busca de `design.md` o documentación de estilo
 */
function scanDesignMarkdown(projectRoot) {
  const possiblePaths = [
    path.join(projectRoot, 'design.md'),
    path.join(projectRoot, 'DESIGN.md'),
    path.join(projectRoot, 'design-system.md'),
    path.join(projectRoot, 'docs', 'design.md'),
    path.join(projectRoot, 'public', 'design.md'),
  ];

  for (const filePath of possiblePaths) {
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        return parseDesignMarkdownContent(content, filePath);
      } catch (err) {
        console.warn(`[auto-config] Error leyendo ${filePath}:`, err.message);
      }
    }
  }
  return null;
}

/**
 * Parser inteligente de `design.md` usando expresiones regulares flexibles
 */
function parseDesignMarkdownContent(content, filePath) {
  const extracted = {
    source: path.basename(filePath),
    colors: {},
    typography: {},
    borderRadius: {},
  };

  const primaryMatch = content.match(/(?:primary|primario|brand)[\s:=*-]+(#(?:[0-9a-fA-F]{3}){1,2}\b)/i);
  if (primaryMatch) extracted.colors.primary = primaryMatch[1];

  const secondaryMatch = content.match(/(?:secondary|secundario)[\s:=*-]+(#(?:[0-9a-fA-F]{3}){1,2}\b)/i);
  if (secondaryMatch) extracted.colors.secondary = secondaryMatch[1];

  const accentMatch = content.match(/(?:accent|acento|highlight|flame)[\s:=*-]+(#(?:[0-9a-fA-F]{3}){1,2}\b)/i);
  if (accentMatch) extracted.colors.accent = accentMatch[1];

  const backgroundMatch = content.match(/(?:background|fondo)[\s:=*-]+(#(?:[0-9a-fA-F]{3}){1,2}\b)/i);
  if (backgroundMatch) extracted.colors.background = backgroundMatch[1];

  if (/glassmorphism|glass|vidrio/i.test(content)) extracted.visualStyle = 'glassmorphism';
  else if (/brutalis|neo-brutalist/i.test(content)) extracted.visualStyle = 'neo-brutalist';
  else if (/minimal|clean/i.test(content)) extracted.visualStyle = 'minimal';

  return extracted;
}

/**
 * Escanea archivos CSS globales de Next.js (globals.css, etc.)
 */
function scanGlobalCSS(projectRoot) {
  const possibleCssFiles = [
    path.join(projectRoot, 'app', 'globals.css'),
    path.join(projectRoot, 'src', 'app', 'globals.css'),
    path.join(projectRoot, 'styles', 'globals.css'),
    path.join(projectRoot, 'src', 'styles', 'globals.css'),
  ];

  for (const cssPath of possibleCssFiles) {
    if (fs.existsSync(cssPath)) {
      try {
        const cssContent = fs.readFileSync(cssPath, 'utf8');
        return parseCssVariables(cssContent, cssPath);
      } catch (err) {
        console.warn(`[auto-config] Error leyendo ${cssPath}:`, err.message);
      }
    }
  }
  return null;
}

/**
 * Parsea variables CSS de :root o @theme
 */
function parseCssVariables(cssContent, filePath) {
  const extracted = {
    source: path.basename(filePath),
    colors: {},
    borderRadius: {},
    typography: {},
  };

  const varRegex = /--([a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g;
  let match;
  const variables = {};

  while ((match = varRegex.exec(cssContent)) !== null) {
    variables[match[1].toLowerCase()] = match[2].trim();
  }

  if (variables['primary']) extracted.colors.primary = variables['primary'];
  if (variables['accent']) extracted.colors.accent = variables['accent'];
  if (variables['background']) extracted.colors.background = variables['background'];
  if (variables['foreground']) extracted.colors.foreground = variables['foreground'];
  if (variables['border']) extracted.colors.border = variables['border'];

  return extracted;
}

/**
 * Escanea la web/código en busca de teléfonos y WhatsApp de emergencia
 */
function scanEmergencyContacts(projectRoot) {
  const contacts = { ...DEFAULT_EMERGENCY_CONTACT };

  const envFiles = ['.env.local', '.env', '.env.production'];
  for (const envFile of envFiles) {
    const envPath = path.join(projectRoot, envFile);
    if (fs.existsSync(envPath)) {
      try {
        const envContent = fs.readFileSync(envPath, 'utf8');
        const phoneMatch = envContent.match(/(?:^|[\r\n])\s*(?:NEXT_PUBLIC_)?(?:FALLBACK_PHONE|CHATBOT_PHONE|STORE_PHONE)\s*=\s*["']?([^"'\r\n]+)["']?/i);
        const waMatch = envContent.match(/(?:^|[\r\n])\s*(?:NEXT_PUBLIC_)?(?:FALLBACK_WHATSAPP|CHATBOT_WHATSAPP|STORE_WHATSAPP)\s*=\s*["']?([^"'\r\n]+)["']?/i);
        const emailMatch = envContent.match(/(?:^|[\r\n])\s*(?:NEXT_PUBLIC_)?(?:SUPPORT_EMAIL|CHATBOT_EMAIL|STORE_EMAIL|CONTACT_EMAIL)\s*=\s*["']?([^"'\r\n]+)["']?/i);

        if (phoneMatch) contacts.FALLBACK_PHONE = phoneMatch[1].trim();
        if (waMatch) contacts.FALLBACK_WHATSAPP = waMatch[1].trim();
        if (emailMatch) {
          const val = emailMatch[1].trim();
          if (!val.includes('iam.gserviceaccount.com') && !val.includes('admin') && !val.includes('secret')) {
            contacts.SUPPORT_EMAIL = val;
          }
        }
      } catch (e) {}
    }
  }

  return contacts;
}

/**
 * Genera y guarda la configuración completa consolidada en theme-config.json
 */
function generateAutoConfig() {
  const projectRoot = findProjectRoot();
  console.log(`[auto-config] Analizando entorno en: ${projectRoot}`);

  const designSystemJs = scanDesignSystemJs(projectRoot);
  const designTokens = scanDesignMarkdown(projectRoot);
  const cssTokens = scanGlobalCSS(projectRoot);
  const emergencyContacts = scanEmergencyContacts(projectRoot);

  const mergedColors = {
    ...DEFAULT_THEME.colors,
    ...(cssTokens ? cssTokens.colors : {}),
    ...(designTokens ? designTokens.colors : {}),
    ...(designSystemJs ? designSystemJs.colors : {}),
  };

  const finalConfig = {
    generatedAt: new Date().toISOString(),
    theme: {
      colors: mergedColors,
      typography: DEFAULT_THEME.typography,
      borderRadius: DEFAULT_THEME.borderRadius,
      visualStyle: DEFAULT_THEME.visualStyle,
      boxShadow: DEFAULT_THEME.boxShadow,
      detectedSources: {
        designSystemJs: designSystemJs ? designSystemJs.source : null,
        designMarkdown: designTokens ? designTokens.source : null,
        globalCss: cssTokens ? cssTokens.source : null,
      },
    },
    emergencyContact: emergencyContacts,
    widgetSettings: {
      title: 'PURO RESET Concierge',
      subtitle: 'Asistente Oficial • En Línea',
      welcomeMessage: '¡Buenas! 👋 Soy el concierge digital de PURO RESET. Puedo resolver al instante tus dudas sobre envíos con InPost, pasarela de pago Stripe, política de privacidad, tallas o los productos que estás viendo en pantalla.',
      position: 'bottom-right',
      enableDomContext: true,
      suggestedQuestions: [
        '¿Con qué empresas de transporte enviáis?',
        '¿Qué pasarela de pago se utiliza?',
        '¿Cómo funciona la política de privacidad?',
        '¿Cuánto tardan los envíos y cómo devolver?',
        '¿Dónde ver las opiniones y reseñas?',
      ],
    },
  };

  const outputPath = path.join(__dirname, 'theme-config.json');
  fs.writeFileSync(outputPath, JSON.stringify(finalConfig, null, 2), 'utf8');
  console.log(`[auto-config] ✅ Configuración guardada en ${outputPath}`);

  return finalConfig;
}

function getActiveConfig() {
  const configPath = path.join(__dirname, 'theme-config.json');
  if (fs.existsSync(configPath)) {
    try {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (e) {}
  }
  return generateAutoConfig();
}

if (require.main === module) {
  try {
    const config = generateAutoConfig();
    console.log('[auto-config] Configuración generada:', JSON.stringify(config.theme.colors, null, 2));
  } catch (err) {
    console.error('[auto-config] Error al generar configuración:', err);
    process.exit(1);
  }
}

module.exports = {
  generateAutoConfig,
  getActiveConfig,
  scanDesignSystemJs,
  scanDesignMarkdown,
  scanGlobalCSS,
  scanEmergencyContacts,
  DEFAULT_THEME,
  DEFAULT_EMERGENCY_CONTACT,
};
