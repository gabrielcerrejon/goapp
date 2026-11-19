#!/usr/bin/env node
/**
 * ==============================================================================
 * CHATBOT MODULE - AUTONOMOUS SETUP SCRIPT (setup.js)
 * ==============================================================================
 * Este script instala automáticamente las dependencias open-source esenciales
 * en el proyecto anfitrión de Next.js sin alterar el resto de dependencias ni
 * causar conflictos de versiones.
 * 
 * Dependencias gestionadas:
 * - groq-sdk: Cliente oficial de inferencia ultra-rápida (Groq Llama 3 / Mixtral)
 * - lucide-react: Iconos SVG ligeros para la interfaz del widget flotante
 * - clsx: Utilidad condicional para clases CSS
 * - tailwind-merge: Resolución limpia de conflictos de clases Tailwind CSS
 *
 * Modo de uso:
 *   node chatbot-module/setup.js
 * ==============================================================================
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Colores ANSI para terminal sin dependencias externas
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
};

function log(msg, color = colors.reset) {
  console.log(`${color}${msg}${colors.reset}`);
}

/**
 * Localiza la raíz del proyecto anfitrión navegando hacia arriba
 * hasta encontrar el package.json principal.
 */
function findProjectRoot(startDir = __dirname) {
  let currentDir = startDir;
  while (true) {
    const pkgPath = path.join(currentDir, 'package.json');
    // Asegurarnos de que no sea un package.json interno si existiera
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        // Si el package.json no está dentro de chatbot-module, es la raíz anfitriona
        if (!currentDir.endsWith(path.sep + 'chatbot-module') && !currentDir.endsWith('/chatbot-module')) {
          return currentDir;
        }
      } catch (e) {
        // Ignorar error de parsing y continuar
      }
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      // Llegamos al root del sistema de archivos, fallback al directorio superior de chatbot-module
      return path.resolve(__dirname, '..');
    }
    currentDir = parentDir;
  }
}

/**
 * Detecta el gestor de paquetes preferido en el proyecto anfitrión
 * analizando los archivos lockfile presentes.
 */
function detectPackageManager(projectRoot) {
  if (fs.existsSync(path.join(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(projectRoot, 'bun.lockb')) || fs.existsSync(path.join(projectRoot, 'bun.lock'))) return 'bun';
  if (fs.existsSync(path.join(projectRoot, 'yarn.lock'))) return 'yarn';
  return 'npm';
}

/**
 * Lista de paquetes estrictamente requeridos para el funcionamiento del chatbot
 */
const REQUIRED_DEPENDENCIES = {
  'groq-sdk': '^0.9.0',
  'lucide-react': '^0.400.0',
  'clsx': '^2.1.0',
  'tailwind-merge': '^2.3.0',
};

async function runSetup() {
  log('\n🤖 [CHATBOT-MODULE] Iniciando configuración de dependencias...', colors.bright + colors.cyan);

  const projectRoot = findProjectRoot();
  const packageJsonPath = path.join(projectRoot, 'package.json');

  log(`📂 Directorio raíz detectado: ${projectRoot}`, colors.cyan);

  let packageJson = {};
  let isNewPackageJson = false;

  if (fs.existsSync(packageJsonPath)) {
    try {
      packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    } catch (err) {
      log(`⚠️  Error al leer package.json existente: ${err.message}`, colors.yellow);
      packageJson = {};
    }
  } else {
    log('ℹ️  No se encontró package.json en el proyecto. Creando uno base...', colors.yellow);
    packageJson = {
      name: 'nextjs-app-with-chatbot',
      version: '0.1.0',
      private: true,
      dependencies: {},
    };
    isNewPackageJson = true;
    fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
  }

  const existingDeps = {
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {}),
  };

  // Filtrar solo las dependencias que aún no están instaladas
  const missingDeps = Object.keys(REQUIRED_DEPENDENCIES).filter((pkgName) => {
    return !existingDeps[pkgName];
  });

  const packageManager = detectPackageManager(projectRoot);
  log(`📦 Gestor de paquetes detectado: ${packageManager}`, colors.magenta);

  if (missingDeps.length === 0) {
    log('✅ Todas las dependencias requeridas ya están presentes en el proyecto.', colors.green);
  } else {
    log(`⬇️  Instalando dependencias faltantes: ${missingDeps.join(', ')}...`, colors.yellow);

    let installCmd = '';
    const depsString = missingDeps.map((pkg) => `${pkg}@${REQUIRED_DEPENDENCIES[pkg]}`).join(' ');

    switch (packageManager) {
      case 'pnpm':
        installCmd = `pnpm add ${depsString}`;
        break;
      case 'yarn':
        installCmd = `yarn add ${depsString}`;
        break;
      case 'bun':
        installCmd = `bun add ${depsString}`;
        break;
      case 'npm':
      default:
        // Se usa --no-audit y --save para evitar conflictos y no modificar dependencias ajenas
        installCmd = `npm install --save ${depsString} --no-audit`;
        break;
    }

    try {
      log(`⚡ Ejecutando: ${installCmd}`, colors.cyan);
      execSync(installCmd, {
        cwd: projectRoot,
        stdio: 'inherit',
        env: { ...process.env, CI: 'true' }, // Evita prompts interactivos de CLI
      });
      log('✅ Dependencias instaladas satisfactoriamente.', colors.green);
    } catch (error) {
      log(`❌ Error durante la instalación automática: ${error.message}`, colors.red);
      log(`👉 Por favor ejecuta manualmente en la raíz: ${installCmd}`, colors.yellow);
    }
  }

  // Ejecución encadenada opcional de autoconfiguración y knowledge builder
  log('\n🎨 Ejecutando análisis de estilos y contenido del anfitrión...', colors.cyan);
  try {
    const autoConfigPath = path.join(__dirname, 'config', 'auto-config.js');
    if (fs.existsSync(autoConfigPath)) {
      const { generateAutoConfig } = require('./config/auto-config');
      generateAutoConfig();
    }
  } catch (err) {
    log(`⚠️  Aviso en auto-config: ${err.message}`, colors.yellow);
  }

  try {
    const knowledgeBuilderPath = path.join(__dirname, 'context', 'knowledge-builder.js');
    if (fs.existsSync(knowledgeBuilderPath)) {
      const kbModule = require('./context/knowledge-builder');
      if (typeof kbModule.buildKnowledge === 'function') {
        kbModule.buildKnowledge();
      } else if (typeof kbModule.buildKnowledgeBase === 'function') {
        kbModule.buildKnowledgeBase();
      }
    }
  } catch (err) {
    log(`⚠️  Aviso en knowledge-builder: ${err.message}`, colors.yellow);
  }

  log('\n🎉 [CHATBOT-MODULE] Fase 1 inicializada correctamente.', colors.bright + colors.green);
  log('📌 Estructura lista en /chatbot-module. Puedes personalizar tus tokens en /chatbot-module/config/theme-config.json\n', colors.reset);
}

// Ejecución directa si se invoca con `node setup.js`
if (require.main === module) {
  runSetup().catch((err) => {
    log(`Fatal error en setup.js: ${err.message}`, colors.red);
    process.exit(1);
  });
}

module.exports = { runSetup, findProjectRoot, detectPackageManager };
